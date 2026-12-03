"""Drive stock Android editors through the pinned Home and End sequences."""

import argparse
from hashlib import sha256
import importlib.util
import json
from pathlib import Path
import re
import subprocess
import sys
import time
from urllib.parse import parse_qs, urlsplit

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
FIXTURE = HERE.parent.parent / "native-conformance" / "combobox-android-overflow-fixture.tsx"

def load_replay(name):
    directory = HERE.parent / name
    spec = importlib.util.spec_from_file_location(name, directory / "replay.py")
    module = importlib.util.module_from_spec(spec)
    sys.path.insert(0, str(directory))
    spec.loader.exec_module(module)
    return module


ime = load_replay("combobox-android-ime")
controller = load_replay("drawer-android-selection")
APK, APP, BASE_UI, SNAPSHOT_HELPER = ime.APK, ime.APP, ime.BASE_UI, ime.SNAPSHOT_HELPER
identified, require = ime.identified, ime.require


TEXT = "this is a very long combobox value"
KEYS = {letter: code for row, start in (("qwertyuiop", 16), ("asdfghjkl", 30), ("zxcvbnm", 44))
        for code, letter in enumerate(row, start)}
KEYS.update({" ": 57, "Left": 105, "Right": 106})
EDITOR_KEYS = {"Home": "KEYCODE_MOVE_HOME", "End": "KEYCODE_MOVE_END"}
ORIGINAL = "packages/react/src/combobox/input/ComboboxInput.test.tsx"


class OverflowReplay(ime.AndroidImeReplay):
    fixture = FIXTURE
    source = ORIGINAL
    lines = (505, 524, 543)
    title = "Combobox hardware Home and End"
    log_marker = "COMBOBOX_OVERFLOW "
    modules = ime.MODULES

    def events(self):
        log = self.android("logcat", "-d", "--pid", self.pid, "-v", "raw", "ReactNativeJS:I", "*:S")
        marker = self.log_marker
        return [json.loads(line.split(marker, 1)[1].rstrip("'")) for line in log.splitlines() if marker in line]

    def key(self, name):
        if name in EDITOR_KEYS:
            # The retained qwerty2 layout routes evdev KEY_HOME to the launcher.
            # Inject the Android editor key through InputDispatcher instead.
            self.android("shell", "input", "keyboard", "keyevent", EDITOR_KEYS[name])
            self.report.setdefault("editorKeys", []).append({"key": name, "androidKey": EDITOR_KEYS[name]})
            return
        packet = controller.grpc_frame(controller.field(1, 1) + controller.field(2, 2)
                                       + controller.field(3, KEYS[name]))
        with self.keyboard.request("sendKey") as command:
            controller.run(*command, input_bytes=packet)

    def press(self, editor):
        self.act("press", f"id={editor}", "--settle")

    def enter(self, editor, value):
        self.press(editor)
        for letter in value:
            self.key(letter)

    def capture(self, name, editor, value, selection, *, focused=None):
        focus = focused or editor
        deadline = time.monotonic() + 15
        while True:
            snapshot = self.act("snapshot", "--force-full")
            editors = {key: identified(snapshot, key) for key in (editor, focus, "reference")}
            node = editors[editor]
            selection_range = [node.get("selectionStart"), node.get("selectionEnd")]
            if (editors[focus].get("focused") is True and node.get("value") == value
                    and node.get("bundleId") == APP and bool(node.get("focused")) == (editor == focus)
                    and selection_range == [selection, selection]):
                break
            require(time.monotonic() < deadline, f"{name}: expected focus on {focus} and caret {selection}: {node}")
            time.sleep(0.15)
        events = [row for row in self.events() if row["editor"] == editor]
        latest_selection = next(row for row in reversed(events) if row["event"] == "selection")
        require([latest_selection["start"], latest_selection["end"]] == [selection, selection],
                f"{name}: {latest_selection}")
        scrolls = [row for row in events if row["event"] == "scroll"]
        last_scroll = scrolls[-1] if scrolls else None
        row = {"editor": editor, "inputFocus": focus, "value": node["value"], "selection": selection_range,
               "nativeScrollEvent": last_scroll, "counts": {kind: sum(row["event"] == kind for row in events)
                   for kind in ("text", "selection", "scroll", "keyDown")},
               "boundsPx": node["rect"], "referenceBoundsPx": editors["reference"]["rect"]}
        self.act("screenshot", self.dir / f"{name}.png")
        self.report["cases"][name] = row
        self.save()
        print(name, row["selection"], row["nativeScrollEvent"], flush=True)
        return row

    def unchanged_text(self, *steps):
        cases = self.report["cases"]
        require(len({cases[name]["counts"]["text"] for name in steps}) == 1,
                f"Unexpected text changes during {steps}")

    def trial(self):
        end = len(TEXT)
        self.enter("overflow", TEXT)
        self.capture("overflow-typed", "overflow", TEXT, end)
        self.key("Home")
        self.capture("overflow-home", "overflow", TEXT, 0)
        self.key("End")
        self.capture("overflow-end", "overflow", TEXT, end)
        self.key("Left")
        self.capture("overflow-left", "overflow", TEXT, end - 1)
        self.key("Right")
        self.capture("overflow-right", "overflow", TEXT, end)
        self.unchanged_text("overflow-typed", "overflow-home", "overflow-end", "overflow-left", "overflow-right")

        self.enter("home", "banana")
        self.capture("banana-typed", "home", "banana", 6)
        self.key("Home")
        self.capture("banana-home", "home", "banana", 0)
        self.capture("overflow-after-other-home", "overflow", TEXT, end, focused="home")

        self.enter("end", "apple")
        self.capture("apple-typed", "end", "apple", 5)
        self.key("End")
        self.capture("apple-end", "end", "apple", 5)
        self.key("Left")
        self.capture("apple-left", "end", "apple", 4)
        self.key("End")
        self.capture("apple-end-from-interior", "end", "apple", 5)
        self.capture("overflow-after-other-end", "overflow", TEXT, end, focused="end")
        self.unchanged_text("banana-typed", "banana-home")
        self.unchanged_text("apple-typed", "apple-end", "apple-left", "apple-end-from-interior")
        self.unchanged_text("overflow-end", "overflow-after-other-home", "overflow-after-other-end")

        self.enter("stock", TEXT)
        self.capture("stock-typed", "stock", TEXT, end)
        self.key("Home")
        self.capture("stock-home", "stock", TEXT, 0)
        self.key("End")
        self.capture("stock-end", "stock", TEXT, end)
        self.unchanged_text("stock-typed", "stock-home", "stock-end")

    def run(self):
        metro = json.loads(self.args.metro.read_text())
        workspace = parse_qs(urlsplit(metro["links"]["desktop"]).query)["path"][0]
        require(self.app == Path(workspace).resolve(), "Use the staged app's isolated Stim Metro")
        require((self.app / "App.tsx").read_bytes() == self.fixture.read_bytes(), "Fixture differs")
        require(self.android("emu", "avd", "name").splitlines()[0] == "stim-app"
                and self.android("shell", "getprop", "ro.build.version.sdk") == "36", "Wrong retained emulator")
        version = self.command("agent-device", "--version").stdout.decode().strip()
        helper = re.search(r"versionName=(\S+)", self.android("shell", "dumpsys", "package", SNAPSHOT_HELPER))
        require(helper and helper[1] == version, "Matching snapshot helper must already be installed")
        before = self.state()
        require(before["apk"] == APK and not before["appPid"] and not before["claims"],
                "Expected the stopped retained app and an unclaimed Android emulator")
        repo = self.command("git", "-C", str(HERE), "rev-parse", "--show-toplevel").stdout.decode().strip()
        pinned = self.command("git", "-C", str(Path(repo) / "repos/com/github/mui/base-ui"),
                              "show", f"{BASE_UI}:{self.source}").stdout
        self.report["source"] = {"revision": BASE_UI, "file": self.source, "lines": self.lines,
                                 "sha256": sha256(pinned).hexdigest()}
        self.report["device"] = {"serial": self.args.serial, "api": 36, "apkSha256": APK,
                                 "snapshotHelperVersion": version}
        self.keyboard = controller.EmulatorController(self.args.serial)
        try:
            self.act("open", APP, "--activity", ".MainActivity", "--foreground", "--no-test-ime",
                     "--metro-host", "10.0.2.2", "--metro-port", self.port, "--timeout", 120000)
            for attempt in range(3):
                result = self.device("wait", "text", self.title, 25000, check=False)
                if result["success"]:
                    break
                alert = self.act("alert", "get").get("alert")
                require(attempt < 2 and alert and alert["title"] == "System UI isn't responding",
                        f"Fixture did not appear: {result}")
                self.act("alert", "dismiss")
            self.pid = self.android("shell", "pidof", APP)
            ready, = [row for row in self.events() if row["event"] == "ready"]
            require(ready["fabric"], "Expected Fabric")
            self.report["device"]["density"] = ready["density"]
            self.verify_bundle(ready, self.modules, platform="android", metro_host="10.0.2.2",
                               utils_modules=("useStableCallback.js",), fixture_name="App.tsx")
            devices = self.android("shell", "getevent", "-pl")
            keyboard = re.search(r'(/dev/input/event\d+)\n\s*name:\s*"qwerty2"', devices)[1]
            with (self.dir / "kernel-key-events.txt").open("w") as log:
                trace = subprocess.Popen(("adb", "-s", self.args.serial, "shell", "getevent", "-lt", keyboard),
                                         stdout=log)
                try:
                    self.trial()
                finally:
                    trace.terminate()
                    trace.wait(timeout=5)
            (self.dir / "native-events.json").write_text(json.dumps(self.events(), indent=2) + "\n")
            self.save()
        finally:
            self.restore(before)


class RtlCaretReplay(OverflowReplay):
    fixture = FIXTURE.with_name("combobox-android-rtl-caret-fixture.tsx")
    source = "packages/react/src/combobox/input/ComboboxInput.gecko.test.tsx"
    lines = (24,)
    title = "Combobox RTL Home and End"
    log_marker = "COMBOBOX_RTL "
    modules = (*ime.MODULES, "direction-provider/DirectionProvider.js")

    def caret(self, editor, value):
        node = identified(self.act("snapshot", "--force-full"), editor)
        require(node.get("focused") and node.get("bundleId") == APP and node.get("value") == value,
                f"Expected the focused unchanged editor: {node}")
        start, end = node.get("selectionStart"), node.get("selectionEnd")
        require(isinstance(start, int) and start == end and 0 <= start <= len(value), f"Invalid selection: {node}")
        return start

    def trial(self):
        for editor, value in (("rtl-combobox", "apple"), ("ltr-combobox", "apple"),
                              ("rtl-stock", "apple"), ("rtl-hebrew", "תפוח"), ("rtl-stock-hebrew", "תפוח")):
            self.press(editor)
            row = {"value": value, "focused": self.caret(editor, value)}
            for name, key in (("home", "Home"), ("end", "End"), ("homeAgain", "Home")):
                self.key(key)
                row[name] = self.caret(editor, value)
            require(row["home"] == row["homeAgain"] and {row["home"], row["end"]} == {0, len(value)},
                    f"{editor}: Home and End did not reach opposite text boundaries: {row}")
            events = [event for event in self.events() if event["editor"] == editor]
            row["selections"] = [[event["start"], event["end"]] for event in events if event["event"] == "selection"]
            row["textChanges"] = sum(event["event"] == "text" for event in events)
            row["keyCallbacks"] = [event["key"] for event in events if event["event"] == "keyDown"]
            require(row["textChanges"] == 0 and row["selections"][-1] == [row["homeAgain"]] * 2,
                    f"Editor event mismatch: {row}")
            self.report["cases"][editor] = row
            self.save()
            print(editor, row, flush=True)
        rows = self.report["cases"]
        for field, stock in (("rtl-combobox", "rtl-stock"), ("rtl-hebrew", "rtl-stock-hebrew")):
            require(all(rows[field][key] == rows[stock][key] for key in ("home", "end")),
                    f"Stock and public editors diverged for {field}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--session", default="combobox-overflow")
    parser.add_argument("--rtl", action="store_true", help="Replay the RTL input case and stock editor controls")
    args = parser.parse_args()
    if not re.fullmatch(r"emulator-\d+", args.serial):
        parser.error("Use the assigned retained Android emulator")
    (RtlCaretReplay if args.rtl else OverflowReplay)(args).run()


if __name__ == "__main__":
    main()
