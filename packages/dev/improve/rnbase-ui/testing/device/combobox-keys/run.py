"""Replay Combobox and Autocomplete keyboard cases on installed Android and iPhone apps."""
import argparse
import json
import os
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "upstream-e2e"))
from replay import Replay, require  # noqa: E402

ANDROID_APP = "com.rnbaseui.hoveraudit"
ANDROID_KEYS = {"enter": "ENTER", "tab": "TAB", "escape": "ESCAPE", "down": "DPAD_DOWN", "backspace": "DEL"}
# USB HID keyboard usages.
IOS_KEYS = {"enter": 40, "escape": 41, "backspace": 42, "tab": 43, "down": 81}
IOS_CHARACTERS = {**{chr(ord("a") + i): 4 + i for i in range(26)},
                  **{str(i): 29 + i for i in range(1, 10)}, "0": 39}
EXIT_MS = 60_000
MODULES = ["combobox/root/AriaCombobox.native.js", "combobox/input/ComboboxInput.native.js",
           "combobox/popup/ComboboxPopup.native.js",
           "utils/popups/focus/FloatingFocusManager.native.js"]


class Collector:
    """Receives the app's ordered records."""

    def __init__(self, port):
        self.events = []
        events = self.events

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                events.append(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
                self.send_response(204)
                self.end_headers()

            def log_message(self, *args):
                pass

        class Server(ThreadingHTTPServer):
            # A render sends many records at once.
            request_queue_size = 256

        server = Server(("127.0.0.1", port), Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()


class KeysReplay(Replay):
    def __init__(self, args):
        super().__init__(args)
        self.ios = args.platform == "ios"
        # Parallel replays on one host need their own collector. Stage the app with the same port.
        self.collector = Collector(int(os.environ.get("RNBASE_COLLECTOR_PORT", 8896)))
        self.report["platform"] = args.platform

    def run(self, *command):
        return subprocess.check_output([str(part) for part in command], text=True, timeout=60)

    def adb(self, *args):
        return self.run("adb", "-s", self.args.serial, *args)

    def device(self, *args):
        target = ["--platform", "ios", "--udid", self.args.udid] if self.ios else \
            ["--platform", "android", "--serial", self.args.serial]
        reply = subprocess.run(["agent-device", *map(str, args), *target, "--session", self.args.session, "--json"],
                               cwd=self.app, capture_output=True, env=self.env, text=True, timeout=180)
        require(reply.returncode == 0, f"{args}: {reply.stdout} {reply.stderr}")
        return json.loads(reply.stdout)["data"]

    def nodes(self):
        return self.device("snapshot")["nodes"]

    def node(self, identifier, nodes):
        return next((n for n in nodes if n.get("identifier") == identifier), None)

    # Input

    def tap(self, identifier):
        deadline = time.monotonic() + 12
        while (node := self.node(identifier, self.nodes())) is None:
            require(time.monotonic() < deadline, f"No {identifier} to tap")
        if self.ios:
            self.device("press", f"id={identifier}")
        else:
            rect = node["rect"]
            self.adb("shell", "input", "mouse", "tap", str(int(rect["x"] + rect["width"] / 2)),
                     str(int(rect["y"] + rect["height"] / 2)))
        self.note("tap " + identifier)
        time.sleep(1)

    def hid(self, usage):
        self.run(self.args.idb_python, HERE.parent / "dialog-ios-trap-tab" / "hid.py",
                 self.args.hid_socket, self.args.udid, usage)

    def type(self, text):
        if self.ios:
            for character in text:
                self.hid(IOS_CHARACTERS[character])
                time.sleep(.35)
        else:
            self.adb("shell", "input", "keyboard", "text", text)
        self.note("type " + text)
        time.sleep(.5)

    def shift_tab(self):
        if self.ios:
            self.run(self.args.idb_python, HERE.parent / "dialog-ios-trap-tab" / "hid.py",
                     self.args.hid_socket, self.args.udid, IOS_KEYS["tab"], "--shift")
        else:
            self.adb("shell", "input", "keyboard", "keycombination", "KEYCODE_SHIFT_LEFT", "KEYCODE_TAB")
        self.note("key shift+tab")
        time.sleep(.85)

    def key(self, *names):
        for name in names:
            if self.ios:
                self.hid(IOS_KEYS[name])
            else:
                self.adb("shell", "input", "keyboard", "keyevent", "KEYCODE_" + ANDROID_KEYS[name])
            time.sleep(.35)
        self.note("key " + " ".join(names))
        time.sleep(.5)

    def note(self, action):
        self.steps.append({"action": action, "afterRecord": len(self.collector.events) - self.start})

    # Observation

    def records(self, event=None, since=0):
        # A retried post can arrive twice.
        unique = {e["seq"]: e for e in self.collector.events[self.start:] if e["runtime"] == self.runtime}
        found = [unique[seq] for seq in sorted(unique)][since:]
        return [e for e in found if event is None or e["event"] == event]

    def state(self):
        state = {}
        for record in self.records("state"):
            state[record["name"]] = record["value"]
        return state

    def visible(self):
        nodes = self.nodes()
        editor = self.node("input", nodes)
        text = None
        if editor is not None:
            if self.ios:
                text = editor.get("value") or ""
            else:
                text = "" if editor.get("hintShowing") else editor.get("text") or editor.get("label") or ""
        trigger = self.node("trigger", nodes)
        empty = self.node("empty", nodes)
        return {
            "editor": text,
            "options": [n["identifier"].removeprefix("option-") for n in nodes
                        if n.get("identifier", "").startswith("option-")],
            "empty": None if empty is None else empty.get("label") or empty.get("text"),
            "trigger": None if trigger is None else trigger.get("label") or trigger.get("text"),
        }

    def highlighted(self, state):
        return sorted(name.removeprefix("item-") for name, value in state.items()
                      if name.startswith("item-") and value["highlighted"] and state.get("option-" + name[5:]))

    def snapshot_of(self, wanted):
        state = self.state()
        popup = state.get("popup")
        actual = {}
        if {"editor", "options", "empty", "trigger"} & wanted.keys():
            actual.update(self.visible())
        actual.update({
            "popup": None if popup is None else "closed" if not popup["open"] and popup["status"] != "ending"
            else "ending" if not popup["open"] else "open",
            "list": bool(state.get("list")),
            "highlighted": self.highlighted(state),
            "inputFocused": state.get("inputFocused", False),
            "triggerFocused": state.get("triggerFocused", False),
            "triggerText": state.get("triggerText"),
            "selectedIndex": state.get("selectedIndex"),
            "activeDescendant": state.get("activeDescendant"),
        })
        return {key: actual[key] for key in wanted}

    def expect(self, step, **wanted):
        deadline = time.monotonic() + 40
        while True:
            actual = self.snapshot_of(wanted)
            if actual == wanted:
                self.steps.append({"step": step, **actual})
                return
            require(time.monotonic() < deadline, f"{step}: expected {wanted}, observed {actual}")
            time.sleep(.25)

    def screenshot(self, name):
        path = self.dir / f"{self.args.platform}-{name}.png"
        self.device("screenshot", path)
        self.steps.append({"screenshot": path.name})

    # Opening an input that lives inside the popup. Upstream focuses it on a mouse click.
    def open_popup_editor(self, **wanted):
        self.tap("trigger")
        self.expect("opened", popup="open", **wanted)
        if self.ios:
            # Touch opening leaves the popup editor unfocused, as upstream does for touch.
            self.tap("input")
        self.expect("editor focused", inputFocused=True)

    def expect_trigger_focus(self):
        if self.ios:
            # iPhone has no keyboard focus on a View. Only the editor leaving focus is observable:
            # a retained editor blurs, and a removed one disappears without a blur event.
            deadline = time.monotonic() + 15
            while True:
                removed = self.node("input", self.nodes()) is None
                if removed or not self.state().get("inputFocused"):
                    break
                require(time.monotonic() < deadline, "The popup editor kept focus")
            self.steps.append({"step": "editor released", "removed": removed})
        else:
            self.expect("trigger focused", triggerFocused=True)

    def calls(self, name, since=0):
        return [{k: v for k, v in e.items() if k not in ("seq", "scene", "event", "runtime")}
                for e in self.records(name, since)]

    def check_calls(self, step, name, expected, since=0):
        actual = self.calls(name, since)
        require(actual == expected, f"{step}: expected {name} calls {expected}, observed {actual}")
        self.steps.append({"step": step, name + "Calls": actual})

    # Cases. Each follows the upstream test's steps and assertions.

    def tab_after_enter(self):
        self.tap("input")
        self.type("al")
        self.expect("typed", list=True, highlighted=["alpha"])
        self.key("enter")
        self.expect("Enter", editor="alpha", list=False)
        self.key(*["backspace"] * 5)
        self.expect("cleared", editor="")
        self.type("a")
        self.expect("typed again", editor="a", list=True)
        self.key("tab")
        self.expect("Tab", list=False)
        if self.ios:
            # UIKit would insert a tab character, as stock_tab shows. The binding leaves instead.
            self.expect("editor left", inputFocused=False)
            require("\t" not in self.calls("value")[-1]["value"], f"Tab calls: {self.calls('value')}")
            self.steps.append({"step": "value calls", "valueCalls": self.calls("value")})

    def stock_tab(self):
        self.tap("input")
        self.type("a")
        self.key("tab")
        time.sleep(1.5)
        self.expect("Tab", inputFocused=True)
        require(self.calls("text")[-1]["value"] == "a\t", f"Text calls: {self.calls('text')}")
        self.steps.append({"step": "Tab inserted", "value": "a\t"})

    def popup_enter(self):
        self.open_popup_editor()
        self.type("al")
        self.expect("typed", highlighted=["alpha"])
        self.key("enter")
        self.expect("Enter", popup="closed", options=[], triggerText="alpha")
        self.expect_trigger_focus()
        self.open_popup_editor(editor="alpha")
        self.expect("reopened", editor="alpha", options=["alpha"])
        self.key("escape")
        self.expect("Escape", popup="closed", options=[])

    def popup_escape(self):
        self.open_popup_editor()
        self.type("al")
        self.expect("typed", editor="al", options=["alpha", "alpine"])
        self.key("escape")
        self.expect("Escape", popup="closed", options=[], triggerText="al")
        require(self.calls("value")[-1]["value"] == "al", f"Last value call: {self.calls('value')}")
        self.steps.append({"step": "value calls", "valueCalls": self.calls("value")})
        self.expect_trigger_focus()
        self.open_popup_editor(editor="al")
        self.expect("reopened", editor="al", options=["alpha", "alpine"])
        self.key("escape")
        self.expect("second Escape", popup="closed", options=[])

    def select_restore(self):
        self.open_popup_editor()
        self.type("ban")
        self.expect("typed", options=["Banana"])
        self.key("down", "enter")
        self.expect("Enter", popup="closed", options=[], triggerText="Banana")
        self.expect_trigger_focus()
        self.tap("trigger")
        self.expect("reopened", popup="open", editor="", highlighted=["Banana"])
        item = self.state()["item-Banana"]
        require(item["selected"], f"Banana is not selected: {item}")
        self.steps.append({"step": "selected", "item": "Banana", "selected": True})

    def escape_query(self):
        self.open_popup_editor()
        self.type("ban")
        self.expect("typed", options=["Banana"])
        self.key("escape")
        self.expect("Escape", popup="closed", options=[], triggerText="Apple")
        self.expect_trigger_focus()
        self.check_calls("no change", "value", [])
        self.tap("trigger")
        self.expect("reopened", popup="open", editor="", options=["Apple", "Banana", "Cherry"])
        item = self.state()["item-Apple"]
        require(item["selected"], f"Apple is not selected: {item}")
        self.steps.append({"step": "selected", "item": "Apple", "selected": True})

    # A finger tap. The mouse tap above reports no pressed button.
    def touch(self, identifier):
        if self.ios:
            return self.tap(identifier)
        deadline = time.monotonic() + 12
        while (node := self.node(identifier, self.nodes())) is None:
            require(time.monotonic() < deadline, f"No {identifier} to tap")
        rect = node["rect"]
        self.adb("shell", "input", "tap", str(int(rect["x"] + rect["width"] / 2)),
                 str(int(rect["y"] + rect["height"] / 2)))
        self.note("touch " + identifier)
        time.sleep(1)

    def remove_focus(self):
        self.expect("before removal", inputFocused=False)
        self.touch("remove")
        self.expect("removed", inputFocused=True, list=False)
        self.check_calls("removal", "value", [{"value": [], "reason": "chip-remove-press"}])

    def remove_open(self):
        self.touch("trigger")
        self.expect("opened", popup="open", list=True)
        self.touch("remove")
        self.expect("removed", popup="open", list=True, inputFocused=True)
        self.check_calls("removal", "value", [{"value": [], "reason": "chip-remove-press"}])

    # Upstream Tab from an editor moves focus out and the popup closes. No upstream row.
    def leave_by_tab(self, shift):
        self.type("al")
        self.expect("typed", editor="al")
        self.shift_tab() if shift else self.key("tab")
        # The popup-editor portal stays mounted, so its closed state is what shows the close.
        closed = {"popup": "closed"} if self.state().get("popup") else {"list": False}
        self.expect("left", inputFocused=False, **closed)
        values = [call["value"] for call in self.calls("value")]
        require("\t" not in "".join(values), f"A tab character arrived: {values}")
        require(self.calls("open")[-1] == {"open": False, "reason": "focus-out"},
                f"Close calls: {self.calls('open')}")
        self.steps.append({"step": "open requests", "openCalls": self.calls("open")})

    def popup_tab(self):
        self.open_popup_editor()
        self.leave_by_tab(False)
        if not self.ios:
            # A browser moves on to the control after the trigger.
            deadline = time.monotonic() + 15
            while not self.state().get("afterFocused"):
                require(time.monotonic() < deadline, "Focus never reached the control after the trigger")
                time.sleep(.25)
            self.steps.append({"step": "next control focused", "afterFocused": True})

    def popup_shift_tab(self):
        self.open_popup_editor()
        self.leave_by_tab(True)
        if not self.ios:
            # A browser moves past the trigger to the control before it.
            deadline = time.monotonic() + 15
            while not self.state().get("beforeFocused"):
                require(time.monotonic() < deadline, "Focus never reached the control before the trigger")
                time.sleep(.25)
            require(not self.state().get("triggerFocused"), "The trigger kept focus")
            self.steps.append({"step": "previous control focused", "beforeFocused": True})

    def external_shift_tab(self):
        self.tap("input")
        self.leave_by_tab(True)
        if not self.ios:
            require(self.state().get("beforeFocused"), "Focus never reached the control before the editor")
            self.steps.append({"step": "previous control focused", "beforeFocused": True})

    def exit_ends(self, since):
        return [e for e in self.calls("exit", since) if e["phase"] == "end"]

    def expect_interrupted_exit(self, since):
        deadline = time.monotonic() + 20
        while not (ends := self.exit_ends(since)):
            require(time.monotonic() < deadline, "The reopen did not stop the exit")
            time.sleep(.25)
        require(len(ends) == 1 and ends[0]["finished"] is False and ends[0]["elapsed"] < EXIT_MS,
                f"The reopen did not interrupt the running exit: {ends}")
        self.steps.append({"step": "interrupted exit", "exit": ends[0]})

    def reopen_during_close(self):
        self.open_popup_editor(editor="")
        self.type("banana")
        self.expect("typed", editor="banana")
        self.key("escape")
        self.expect("Escape", popup="ending")
        mark = len(self.records())
        self.tap("trigger")
        self.expect("reopened", popup="open", editor="", options=["Apple", "Banana"],
                    highlighted=["Banana"], selectedIndex=1)
        banana = self.state()["item-Banana"]["id"]
        require(banana, "Banana has no id")
        self.expect("active descendant", activeDescendant=banana)
        self.expect_interrupted_exit(mark)

    def filtered_exit(self):
        self.open_popup_editor()
        self.type("zz")
        self.expect("typed", empty="No matches", options=[])
        mark = len(self.records())
        self.key("escape")
        self.expect("Escape", popup="ending")
        self.screenshot("filtered-exit-ending")
        self.expect("held while ending", popup="ending", editor="zz", empty="No matches", options=[])
        deadline = time.monotonic() + EXIT_MS / 1000 + 30
        while not self.exit_ends(mark):
            require(time.monotonic() < deadline, "The exit did not finish")
            time.sleep(.25)
        end = self.exit_ends(mark)[0]
        require(end["finished"] and end["elapsed"] >= EXIT_MS - 100, f"Exit end: {end}")
        self.steps.append({"step": "exit finished", "exit": end})
        deadline = time.monotonic() + 8
        while self.state().get("popupHost") or self.node("popup", self.nodes()):
            require(time.monotonic() < deadline, "The popup stayed mounted")
        self.steps.append({"step": "unmounted", "popupHost": False})
        self.tap("trigger")
        self.expect("reopened", popup="open", editor="", options=["apple", "apricot", "banana"])

    def async_interrupted(self):
        self.tap("input")
        self.type("32")
        self.expect("typed", editor="32", empty="No matches", options=[])
        mark = len(self.records())
        self.key("escape")
        self.expect("closing with 32", popup="ending", options=["32"], highlighted=[])
        self.tap("reopen")
        self.expect("reopened", popup="open", editor="32", options=["32"], highlighted=[])
        time.sleep(1.5)
        self.expect("still unhighlighted", editor="32", highlighted=[])
        highlights = [e for e in self.calls("highlight", mark) if e["value"] is not None]
        require(not highlights, f"Highlight calls: {highlights}")
        self.steps.append({"step": "highlight calls", "highlightCalls": highlights})
        self.expect_interrupted_exit(mark)

    def open_read_only(self):
        self.tap("input")
        self.expect("opened", list=True, highlighted=[])

    def read_only_browse(self):
        self.open_read_only()
        mark = len(self.records())
        self.key("down")
        self.expect("first Down", highlighted=["a"])
        self.check_calls("keyboard reason", "highlight", [{"value": "a", "reason": "keyboard"}], mark)
        self.key("down")
        self.expect("second Down", highlighted=["b"], editor="")

    def read_only_enter(self):
        self.open_read_only()
        self.key("down")
        self.expect("Down", highlighted=["a"])
        self.key("enter")
        time.sleep(1.5)
        self.expect("Enter", editor="", highlighted=["a"])
        self.check_calls("no commit", "value", [])

    # Lifecycle

    def launch(self, scene):
        if self.ios:
            subprocess.run(["xcrun", "simctl", "terminate", self.args.udid, self.args.bundle_id],
                           capture_output=True)
            self.run("xcrun", "simctl", "launch", self.args.udid, self.args.bundle_id,
                     "-RCT_jsLocation", f"localhost:{self.port}")
            self.device("open", self.args.bundle_id)
        else:
            self.adb("shell", "am", "force-stop", ANDROID_APP)
            self.device("open", ANDROID_APP, "--activity", ".MainActivity", "--metro-host", "10.0.2.2",
                        "--metro-port", str(self.port), "--no-test-ime", "--foreground")
        self.device("wait", "id=scene-" + scene, "120000")
        self.device("press", "id=scene-" + scene)
        deadline = time.monotonic() + 30
        while not (ready := [e for e in self.collector.events[self.start:]
                             if e["event"] == "ready" and e["scene"] == scene]):
            require(time.monotonic() < deadline, "The scene did not report")
            time.sleep(.25)
        self.runtime = ready[-1]["runtime"]
        time.sleep(1.5)

    def scene(self, name):
        scene = "read-only" if name.startswith("read-only") else name
        self.steps, self.start, self.runtime = [], len(self.collector.events), None
        entry = self.report["cases"][name] = {"steps": self.steps}
        try:
            self.launch(scene)
            getattr(self, name.replace("-", "_"))()
            entry["status"] = "passed"
        except AssertionError as error:
            entry["status"], entry["failure"] = "failed", str(error)[:900]
        records = self.records()
        entry["callbacks"] = [{k: v for k, v in e.items() if k not in ("seq", "scene", "runtime")}
                              for e in records if e["event"] in ("open", "input", "value", "complete", "submit", "exit")]
        (self.dir / f"{self.args.platform}-{name}.records.json").write_text(json.dumps(records))
        self.save()
        print(name, entry["status"], entry.get("failure", "")[:600], flush=True)
        if "metro" not in self.report and any(e["event"] == "ready" for e in records):
            self.verify_bundle(next(e for e in records if e["event"] == "ready"), MODULES,
                               platform=self.args.platform, metro_host=None if self.ios else "10.0.2.2")
        return entry["status"] == "passed"

    def save(self):
        (self.dir / "report.json").write_text(json.dumps(self.report, indent=2) + "\n")


SCENES = ["tab-after-enter", "popup-enter", "popup-escape", "select-restore", "reopen-during-close",
          "filtered-exit", "async-interrupted", "read-only-browse", "read-only-enter",
          "escape-query", "remove-focus", "remove-open",
          "popup-tab", "popup-shift-tab", "external-shift-tab"]
IOS_SCENES = ["stock-tab", *SCENES]

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("app", "metro", "evidence"):
        parser.add_argument("--" + flag, type=Path, required=True)
    parser.add_argument("--platform", choices=("android", "ios"), required=True)
    parser.add_argument("--serial")
    parser.add_argument("--udid")
    parser.add_argument("--bundle-id", default="org.reactjs.native.example.HelloWorld")
    parser.add_argument("--hid-socket")
    parser.add_argument("--idb-python")
    parser.add_argument("--session", default="rn-sonnet-combobox-keys")
    parser.add_argument("scenes", nargs="*")
    args = parser.parse_args()
    runner = KeysReplay(args)
    results = [runner.scene(scene) for scene in args.scenes or (IOS_SCENES if args.platform == "ios" else SCENES)]
    sys.exit(0 if all(results) else 1)
