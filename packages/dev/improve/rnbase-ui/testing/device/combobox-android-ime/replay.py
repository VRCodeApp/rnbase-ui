"""Replay the pinned Android Combobox composition assertion with stock Gboard."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import parse_qs, urlsplit

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "upstream-e2e"))
from replay import Replay, identified, label, require

APP = "com.helloworld"
APK = "54b7e3c8800101878fe3e4244c020b379be6290a8725472d5017d380e65fa2ae"
GBOARD = "com.google.android.inputmethod.latin"
IME = f"{GBOARD}/com.android.inputmethod.latin.LatinIME"
SNAPSHOT_HELPER = "com.callstack.agentdevice.snapshothelper"
MODULES = (
    "@exports/combobox/index.js",
    "combobox/input/ComboboxInput.native.js",
    "combobox/input/nativeComboboxInputProps.native.js",
    "combobox/root/ComboboxRoot.js",
    "combobox/root/AriaCombobox.native.js",
)
PREFS = ("ReactNativeDevPrefs.xml", f"{APP}_preferences.xml")
BASE_UI = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
DECLARATION = "packages/react/src/combobox/input/ComboboxInput.android.test.tsx"


class AndroidImeReplay(Replay):
    def command(self, *args, check=True, input_bytes=None, timeout=25):
        result = subprocess.run(args, env=self.env, capture_output=True, input=input_bytes,
                                timeout=timeout)
        decoded = result.stdout.decode(errors="replace")
        if args[0] == "agent-device":
            with (self.dir / "actions.ndjson").open("a") as log:
                print(json.dumps({"argv": args, "exitCode": result.returncode, "stdout": decoded,
                                  "stderr": result.stderr.decode(errors="replace")}), file=log)
        if check:
            require(result.returncode == 0, f"{args}: {decoded} {result.stderr.decode(errors='replace')}")
        return result

    def adb(self, *args, **options):
        return self.command("adb", "-s", self.args.serial, *args, **options)

    def android(self, *args, **options):
        return self.adb(*args, **options).stdout.decode().strip()

    def device(self, *args, **options):
        # Let agent-device return its own timeout and release the in-flight command.
        timeout = 60
        if "--timeout" in args:
            timeout = max(timeout, int(args[args.index("--timeout") + 1]) / 1000 + 30)
        reply = self.command("agent-device", *map(str, args), "--platform", "android",
                             "--serial", self.args.serial, "--session", self.args.session,
                             "--json", timeout=timeout, **options)
        return json.loads(reply.stdout)

    def act(self, *args):
        return self.device(*args)["data"]

    def claims(self):
        reply = self.command("agent-device", "device", "status", "--json")
        return [claim for claim in json.loads(reply.stdout)["data"]["claims"]
                if claim["device"]["id"] == self.args.serial]

    def pref(self, name):
        result = self.adb("exec-out", "run-as", APP, "cat", f"shared_prefs/{name}", check=False)
        if result.returncode == 0:
            return result.stdout
        require(b"No such file" in result.stderr, f"Could not read {name}: {result.stderr!r}")
        return None

    def apk(self):
        package = self.android("shell", "pm", "path", APP)
        path = next(line.removeprefix("package:") for line in package.splitlines()
                    if line.endswith("/base.apk"))
        return self.android("shell", "sha256sum", path).split()[0]

    def foreground(self):
        activities = self.android("shell", "dumpsys", "activity", "activities")
        match = re.search(r"topResumedActivity=ActivityRecord\{[^ ]+ u\d+ (\S+)", activities)
        return match[1] if match else None

    def state(self):
        return {
            "apk": self.apk(),
            "preferences": {name: self.pref(name) for name in PREFS},
            "reverse": self.android("reverse", "--list"),
            "secureSettings": sorted(self.android("shell", "settings", "list", "secure").splitlines()),
            "packages": sorted(self.android("shell", "pm", "list", "packages", "--show-versioncode").splitlines()),
            "foreground": self.foreground(),
            "appPid": self.android("shell", "pidof", APP, check=False),
            "claims": self.claims(),
        }

    def restore(self, before):
        closed = self.device("close", check=False)
        # A close foreground-probe timeout can occur after Android stopped the process.
        if self.android("shell", "pidof", APP, check=False):
            self.android("shell", "am", "force-stop", APP)
        if self.claims():
            self.command("agent-device", "daemon", "stop", "--state-dir",
                         self.env["AGENT_DEVICE_STATE_DIR"], "--json")
        stale = self.command("agent-device", "device", "status", "--stale", "--platform",
                             "android", "--serial", self.args.serial, "--json")
        for claim in json.loads(stale.stdout)["data"]["claims"]:
            if claim["device"]["id"] == self.args.serial and claim["owner"]["session"] == self.args.session:
                self.command("agent-device", "device", "release", "--stale", "--platform",
                             "android", "--serial", self.args.serial, "--json")
        for name, original in before["preferences"].items():
            if self.pref(name) == original:
                continue
            if original is None:
                self.android("shell", "run-as", APP, "rm", "-f", f"shared_prefs/{name}")
            else:
                self.adb("shell", "-T", f"run-as {APP} sh -c 'cat > shared_prefs/{name}'",
                         input_bytes=original)
        after = self.state()
        self.report["restoration"] = {
            "closeSuccessful": closed["success"],
            "closeError": closed.get("error", {}).get("details", {}).get("reason"),
            "matchedIntake": {key: before[key] == val for key, val in after.items()},
            "apkSha256": after["apk"],
        }
        self.save()
        require(before == after, f"Replay changed device state: {self.report['restoration']}")

    def capture(self, name, *, screenshot=False, monitor=True):
        snapshot = self.act("snapshot", "--timeout", 30000)
        editor = identified(snapshot, "ime-editor")
        trace = json.loads(label(identified(snapshot, "ime-trace")))
        require(editor.get("bundleId") == APP and trace["renderer"] == "Fabric",
                f"{name}: expected the Fabric Combobox")
        row = {
            "editor": {k: editor[k] for k in ("label", "value", "focused", "hintShowing", "rect")
                       if k in editor},
            "callbacks": trace["changes"],
        }
        if screenshot:
            self.act("screenshot", self.dir / f"{name}.png")
        if monitor:
            dump = self.android("shell", "dumpsys", "-t", "12", "input_method", timeout=20)
            (self.dir / f"{name}.input-method.txt").write_text("\n".join(
                line for line in dump.splitlines()
                if any(key in line for key in ("mServedView=", "mCursorCandStart=", "appMonitorInfo:",
                                               "Input method service state for", "VersionName = ",
                                               "initializedInputMethodEntry = ",
                                               "pref_enable_chinese_inline_composing_cn:"))
            ) + "\n")
            row["inputMethod"] = self.cursor_monitor(dump)
        self.report["cases"][name] = row
        self.save()
        return snapshot, trace, row

    @staticmethod
    def cursor_monitor(dump):
        service = re.search(r"Input method service state for (\S+):", dump)
        view = re.search(r"mServedView=(com\.facebook\.react\.views\.textinput\.ReactEditText\{[^\n]+\})", dump)
        editor = re.search(r"mInputEditorInfo:\s+inputType=(\S+).*?packageName=(\S+).*?fieldId=(\d+)",
                           dump, re.S)
        candidates = re.search(r"mCursorSelStart=(\d+) mCursorSelEnd=(\d+) mCursorCandStart=(-?\d+) mCursorCandEnd=(-?\d+)", dump)
        anchor = re.search(r"appMonitorInfo: kfn\{fingerprint=(\S+?), cursorAnchorInfo=CursorAnchorInfo\{.*?"
                           r"mSelection=(\d+),(\d+) mComposingTextStart=(-?\d+) mComposingText=(.*?) "
                           r"mInsertionMarkerFlags=.*?monitoring=(true|false)", dump)
        language = re.search(r"initializedInputMethodEntry = kek\{languageTag=([^,]+), variant=([^,]+)", dump)
        version = re.search(r"^VersionName = (\S+)", dump, re.M)
        inline = re.findall(r'pref_enable_chinese_inline_composing_cn: "(true|false)"', dump)
        require(service and service[1].startswith("com.android.inputmethod.latin.LatinIME@") and view
                and editor and editor[2] == APP and candidates and anchor and anchor[6] == "true"
                and anchor[1].startswith(f"{APP}/{editor[3]}/") and language and version,
                "Gboard's cursor monitor and the served ReactEditText are required")
        return {"service": service[1], "servedView": view[1].split()[0] + "}", "inputType": editor[1],
                "fieldId": int(editor[3]), "fingerprint": anchor[1],
                "language": language[1], "layout": language[2], "gboardVersion": version[1],
                "chineseInlineComposing": inline[-1] == "true" if inline else None,
                "selection": list(map(int, anchor.group(2, 3))),
                "composingStart": int(anchor[4]), "composingText": None if anchor[5] == "null" else anchor[5],
                "reportedCandidateRange": list(map(int, candidates.group(3, 4)))}

    def gboard_tap(self, snapshot, name, predicate):
        matches = [node for node in snapshot["nodes"] if node.get("bundleId") == GBOARD
                   and node.get("label") == name and node.get("hittable") and predicate(node)]
        require(len(matches) == 1, f"Expected one Gboard target for {name!r}: {matches}")
        target = matches[0]
        press = self.act("press", f"@{target['ref']}")
        self.report.setdefault("gboardTouches", []).append({
            "label": name, "identifier": target.get("identifier"),
            "owner": GBOARD, "rect": target["rect"], "point": [press["x"], press["y"]],
        })

    @staticmethod
    def verify_editor(row, value, callbacks):
        require(row["editor"].get("focused") is True, "The same native editor must stay focused")
        require(row["editor"].get("value", "") == value, f"Editor has {row['editor']}")
        expected = [{"value": text, "reason": "input-change"} for text in callbacks]
        require(row["callbacks"] == expected, f"Expected {expected}, received {row['callbacks']}")

    def trial(self, name, auto_correct):
        self.act("press", "id=ime-editor")
        self.act("wait", f"id={GBOARD}:id/key_pos_1_0", 20000)
        snapshot, trace, initial = self.capture(f"{name}-focused")
        require(trace["autoCorrect"] == auto_correct, f"{name}: incorrect editor configuration")
        self.verify_editor(initial, "", [])
        self.gboard_tap(snapshot, "a", lambda node: (node.get("identifier") or "").endswith("/key_pos_1_0"))
        self.act("wait", "text", 'Callbacks ["a"]', 10000)
        snapshot, _, first = self.capture(f"{name}-first-a", screenshot=True)
        self.verify_editor(first, "a", ["a"])
        self.gboard_tap(snapshot, "a", lambda node: not node.get("identifier"))
        snapshot, _, candidate = self.capture(f"{name}-candidate-a", screenshot=True)
        committed = candidate["editor"].get("value")
        require(committed in ("a", "a "), f"{name}: unexpected candidate value {committed!r}")
        callbacks = ["a", "a "] if committed == "a " else ["a"]
        self.verify_editor(candidate, committed, callbacks)
        self.gboard_tap(snapshot, "Symbol keyboard", lambda node: bool(node.get("identifier")))
        snapshot, _, symbols = self.capture(f"{name}-symbol-toggle")
        self.verify_editor(symbols, committed, callbacks)
        self.gboard_tap(snapshot, "1", lambda node: bool(node.get("identifier")))
        with_digit = committed + "1"
        self.act("wait", "text", f"Callbacks {json.dumps([*callbacks, with_digit], separators=(',', ':'))}",
                 10000)
        _, _, digit = self.capture(f"{name}-committed-digit", screenshot=True)
        self.verify_editor(digit, with_digit, [*callbacks, with_digit])
        checkpoints = (initial, first, candidate, symbols, digit)
        require(len({(row["inputMethod"]["servedView"], row["inputMethod"]["fieldId"])
                     for row in checkpoints}) == 1,
                f"{name}: Android changed the served editor")
        return first["inputMethod"]["composingStart"], first["inputMethod"]["composingText"]

    def pinyin_trial(self):
        self.act("press", "id=ime-editor")
        self.act("wait", f"id={GBOARD}:id/key_pos_1_0", 20000)
        snapshot, trace, initial = self.capture("pinyin-focused")
        monitor = initial["inputMethod"]
        require(not trace["autoCorrect"] and monitor["language"] == "zh-CN"
                and monitor["chineseInlineComposing"], "Select Simplified Chinese Pinyin with Inline composing")
        self.verify_editor(initial, "", [])
        self.gboard_tap(snapshot, "a", lambda node: (node.get("identifier") or "").endswith("/key_pos_1_0"))
        self.act("wait", "text", 'Callbacks ["a"]', 10000)
        _, _, first = self.capture("pinyin-first-a", screenshot=True)
        self.verify_editor(first, "a", ["a"])
        snapshot, _, idle = self.capture("pinyin-no-input")
        require(first == idle, "The preedit and callback history must survive a no-input checkpoint")
        self.gboard_tap(snapshot, "啊", lambda node: not node.get("identifier"))
        self.act("wait", "text", 'Callbacks ["a","啊"]', 10000)
        _, _, candidate = self.capture("pinyin-candidate", screenshot=True)
        self.verify_editor(candidate, "啊", ["a", "啊"])
        mark = first["inputMethod"]
        finished = candidate["inputMethod"]
        require(mark["servedView"] == finished["servedView"] and mark["fingerprint"] == finished["fingerprint"],
                "Composition and completion must reach the same editor")
        require((mark["composingStart"], mark["composingText"], mark["reportedCandidateRange"]) == (0, "a", [0, 1]),
                "The first literal a must carry the Gboard composing range")
        require((finished["composingStart"], finished["composingText"], finished["reportedCandidateRange"])
                == (-1, None, [-1, -1]), "Candidate acceptance must clear the composing range")
        self.report["firstA"] = {"pinyin": {"start": 0, "text": "a"}}

    def run(self):
        metro = json.loads(self.args.metro.read_text())
        workspace = parse_qs(urlsplit(metro["links"]["desktop"]).query)["path"][0]
        require(self.app == Path(workspace).resolve(), "Use the staged app's isolated Stim Metro")
        require((self.app / "App.jsx").read_bytes() == (HERE / "App.jsx.template").read_bytes(),
                "The staged fixture differs from the replay fixture")
        require(self.android("emu", "avd", "name").splitlines()[0] == "stim-app"
                and self.android("shell", "getprop", "ro.build.version.sdk") == "36"
                and self.android("shell", "settings", "get", "secure", "default_input_method") == IME,
                "Expected the retained API 36 emulator and stock Gboard")
        agent_version = self.command("agent-device", "--version").stdout.decode().strip()
        helper = re.search(r"versionName=(\S+)", self.android("shell", "dumpsys", "package", SNAPSHOT_HELPER))
        require(helper and helper[1] == agent_version,
                "The snapshot helper must already be installed and match agent-device")
        before = self.state()
        require(before["apk"] == APK and not before["appPid"] and not before["claims"],
                "Expected the stopped retained app and an unclaimed Android emulator")
        repo = self.command("git", "-C", str(HERE), "rev-parse", "--show-toplevel").stdout.decode().strip()
        original = self.command("git", "-C", str(Path(repo) / "repos/com/github/mui/base-ui"),
                                "show", f"{BASE_UI}:{DECLARATION}").stdout
        self.report["original"] = {"baseUi": BASE_UI, "file": DECLARATION, "line": 23,
                                   "sha256": hashlib.sha256(original).hexdigest()}
        self.report["device"] = {"serial": self.args.serial, "api": 36, "apkSha256": before["apk"],
                                 "ime": IME, "unclaimedAtIntake": True}
        try:
            opened = self.act("open", APP, "--activity", ".MainActivity", "--foreground", "--no-test-ime",
                              "--metro-host", "10.0.2.2", "--metro-port", self.port, "--timeout", 45000)
            alert = self.act("alert", "get").get("alert")
            if alert and alert["title"] == "System UI isn't responding":
                self.act("alert", "dismiss")
            self.act("wait", "text", "Gboard composition replay", 20000)
            _, trace, _ = self.capture("initial", monitor=False)
            self.verify_bundle(trace, MODULES, platform="android", metro_host="10.0.2.2",
                               utils_modules=("useStableCallback.js",))
            self.report["device"]["androidSnapshotHelperAtOpen"] = (
                opened.get("snapshot", {}).get("androidSnapshot", {}).get("installReason")
            )
            if self.args.pinyin:
                self.pinyin_trial()
            else:
                default = self.trial("default", False)
                self.act("press", "id=enable-autocorrect")
                comparison = self.trial("autocorrect", True)
                self.report["firstA"] = {
                    "default": {"start": default[0], "text": default[1]},
                    "autocorrect": {"start": comparison[0], "text": comparison[1]},
                }
            self.save()
        finally:
            self.restore(before)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--session", default="combobox-gboard-composition")
    parser.add_argument("--pinyin", action="store_true",
                        help="Replay Simplified Chinese Pinyin with Gboard Inline composing enabled")
    args = parser.parse_args()
    if not re.fullmatch(r"emulator-\d+", args.serial):
        parser.error("Use the serial of the assigned retained Android emulator")
    AndroidImeReplay(args).run()


if __name__ == "__main__":
    main()
