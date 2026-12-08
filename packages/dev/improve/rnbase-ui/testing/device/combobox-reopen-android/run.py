"""Replay Combobox reopen-during-close cases with Android key and mouse input."""
import argparse
import json
import subprocess
import sys
import time
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "upstream-e2e"))
from replay import Replay, require

APP = "com.rnbaseui.hoveraudit"
ALL = ["apple", "apricot", "banana"]


class ReopenReplay(Replay):
    def adb(self, *args):
        return subprocess.check_output(["adb", "-s", self.args.serial, *args], text=True, timeout=30)

    def device(self, *args):
        reply = subprocess.run(["agent-device", *args, "--platform", "android", "--serial", self.args.serial,
                                "--session", self.args.session, "--json"], cwd=self.app, capture_output=True,
                               env=self.env, text=True, timeout=125)
        require(reply.returncode == 0, f"{args}: {reply.stdout} {reply.stderr}")
        return json.loads(reply.stdout)["data"]

    def events(self):
        lines = self.adb("logcat", "-d", "--pid=" + self.pid, "-s", "ReactNativeJS:I").splitlines()
        return [json.loads(line.split("REOPEN_SAMPLE ", 1)[1]) for line in lines if "REOPEN_SAMPLE " in line]

    def nodes(self):
        return [n for n in self.device("snapshot")["nodes"] if n.get("bundleId") == APP]

    def view(self):
        nodes = self.nodes()
        editor = next((n for n in nodes if n.get("identifier") == "input"), None)
        popups = [e for e in self.events() if e["event"] == "popup"]
        return {
            "editor": None if editor is None else ("" if editor.get("hintShowing") else editor.get("text") or editor.get("label") or ""),
            "focused": bool(editor and editor.get("focused")),
            "options": [n["identifier"].removeprefix("option-") for n in nodes if n.get("identifier", "").startswith("option-")],
            "empty": next((n.get("text") or n.get("label") for n in nodes if n.get("identifier") == "empty"), None),
            "popup": popups[-1] if popups else None,
        }

    def expect(self, step, **wanted):
        """Wait for the visible state, then record it."""
        deadline = time.monotonic() + 12
        while True:
            state = self.view()
            popup = state["popup"] or {}
            actual = {**state, "phase": "ending" if popup.get("status") == "ending" and not popup.get("open")
                      else "open" if popup.get("open") and popup.get("status") != "ending" else "other"}
            wrong = {key: actual[key] for key, value in wanted.items() if actual[key] != value}
            if not wrong:
                self.steps.append({"step": step, **{key: actual[key] for key in wanted}})
                return
            require(time.monotonic() < deadline, f"{step}: expected {wanted}, observed {wrong}")
            time.sleep(.25)

    def settle(self):
        self.device("wait", "stable")

    def mouse(self, identifier):
        deadline = time.monotonic() + 10
        while True:
            node = next((n for n in self.nodes() if n.get("identifier") == identifier), None)
            if node:
                break
            require(time.monotonic() < deadline, f"No {identifier}")
        rect = node["rect"]
        self.adb("shell", "input", "mouse", "tap", str(int(rect["x"] + rect["width"] / 2)),
                 str(int(rect["y"] + rect["height"] / 2)))
        self.settle()

    def type(self, text):
        self.adb("shell", "input", "text", text)
        self.settle()

    def key(self, *keys):
        self.adb("shell", "input", "keyboard", "keyevent", *("KEYCODE_" + key for key in keys))
        self.settle()

    def escape(self):
        self.key("ESCAPE")
        self.expect("Escape", phase="ending")

    def click_input(self):
        self.mouse("input")
        self.key("MOVE_END")

    def mark(self):
        self.marked = len(self.events())

    def since_mark(self, name):
        return [e for e in self.events()[self.marked:] if e["event"] == name]

    def open_popup_editor(self):
        self.mouse("trigger")
        self.expect("open", phase="open", focused=True, editor="")

    # Each method follows the upstream test's steps and assertions.
    def typed_query(self):
        self.open_popup_editor()
        self.type("ap")
        self.expect("typed", editor="ap", options=["Apple"])
        self.escape()
        self.mouse("focus")
        self.expect("focused while ending", phase="ending", focused=True)
        self.type("b")
        self.expect("typing reopened", phase="open", editor="apb", options=[], empty="No matches")

    def mirrored_clear(self):
        self.mouse("open")
        self.expect("opened", phase="open", editor="")
        self.click_input()
        self.type("ap")
        self.mouse("option-apple")
        self.expect("selected", phase="ending")
        self.mouse("open")
        self.expect("controlled reopen", phase="open", editor="apple", options=ALL)

    def refetch(self):
        self.click_input()
        self.type("app")
        self.expect("typed", editor="app", options=["apple"])
        self.escape()
        self.mouse("trigger")
        self.expect("reopened", phase="open", editor="app")
        self.mark()
        self.mouse("refetch")
        require(self.since_mark("refetch"), "The refetch button did not run")
        self.expect("items replaced", editor="app")

    def typing_reopens(self):
        self.expect("initial", editor="apple")
        self.click_input()
        self.key("DEL")
        self.expect("deleted", editor="appl", options=["apple"])
        self.escape()
        self.type("e")
        self.expect("typing reopened", phase="open", editor="apple", options=["apple"])

    def multiple_reclose(self):
        self.click_input()
        self.type("app")
        self.escape()
        self.mouse("trigger")
        self.expect("reopened", phase="open", editor="")
        self.mark()
        self.escape()
        calls = self.since_mark("input")
        require(not calls, f"Second close emitted {calls}")
        self.steps.append({"step": "second close", "inputCalls": calls})

    def sync_refresh(self):
        self.expect("initial", editor="apple")
        self.click_input()
        self.key(*["DEL"] * 5)
        self.expect("emptied", editor="")
        self.escape()
        self.type("a")
        self.expect("typing reopened", phase="open", editor="a")

    def controlled_reopen(self):
        self.click_input()
        self.type("app")
        self.escape()
        self.mouse("reopen")
        self.expect("controlled reopen", phase="open", editor="", options=ALL)
        # Upstream's Escape follows the button click. A native key needs the focused editor.
        self.click_input()
        self.mark()
        self.escape()
        calls = self.since_mark("input")
        require(not calls, f"Second close emitted {calls}")
        self.steps.append({"step": "second close", "inputCalls": calls})

    def mirrored_blank(self):
        self.open_popup_editor()
        self.type("ap")
        self.expect("typed", options=["apple", "apricot"])
        self.mouse("option-apple")
        self.expect("selected", phase="ending")
        self.mouse("trigger")
        self.expect("reopened", phase="open", editor="", options=ALL)

    def preset(self):
        self.open_popup_editor()
        self.type("ap")
        self.expect("typed", options=["apple", "apricot"])
        self.escape()
        self.mark()
        self.mouse("preset")
        self.expect("preset reopen", phase="open", editor="banana")
        calls = self.since_mark("input")
        require(self.since_mark("preset") and not [e for e in calls if e["value"] == "" and e["reason"] == "input-clear"], str(calls))
        self.steps.append({"step": "preset calls", "inputCalls": calls})

    def selection_reopens(self):
        self.click_input()
        self.type("ap")
        self.mouse("option-apple")
        self.expect("selected", phase="ending")
        self.mouse("trigger")
        self.expect("reopened", phase="open", editor="apple", options=ALL)

    def pending_clear(self):
        self.open_popup_editor()
        self.type("app")
        self.escape()
        self.mark()
        self.mouse("trigger")
        self.expect("reopened", phase="open", editor="")
        calls = [e for e in self.since_mark("input") if e["value"] == ""]
        require([(e["reason"], e["isItemPress"], e["type"]) for e in calls] == [("input-clear", None, "base-ui")], str(calls))
        self.steps.append({"step": "cleanup call", "inputCalls": calls})

    def outside_release(self):
        self.click_input()
        self.type("app")
        self.escape()
        self.mouse("trigger")
        self.expect("reopened", phase="open", editor="", options=ALL)

    def stable_content(self):
        self.open_popup_editor()
        self.type("ap")
        self.expect("typed", options=["apple", "apricot"])
        self.escape()
        self.mouse("focus")
        self.expect("focused while ending", focused=True)
        self.adb("shell", "input", "keycombination", "113", "29")
        self.key("DEL")
        self.expect("cleared while ending", phase="ending", editor="", options=["apple", "apricot"])

    def deferred_clear(self):
        self.open_popup_editor()
        self.type("zz")
        self.expect("typed", empty="No matches")
        self.escape()
        self.mouse("trigger")
        self.expect("reopened", phase="open", editor="", options=ALL)

    def controlled_empty(self):
        self.open_popup_editor()
        self.type("zz")
        self.escape()
        self.expect("closed", editor="")
        self.mark()
        self.mouse("trigger")
        self.expect("reopened", phase="open", editor="")
        calls = self.since_mark("input")
        require(not calls, f"Reopen emitted {calls}")
        self.steps.append({"step": "reopen calls", "inputCalls": calls})

    def scene(self, scene):
        self.steps, self.marked = [], 0
        self.adb("shell", "am", "force-stop", APP)
        self.adb("logcat", "-c")
        self.device("open", APP, "--activity", ".MainActivity", "--metro-host", "10.0.2.2",
                    "--metro-port", str(self.port), "--no-test-ime", "--foreground")
        self.device("wait", "id=scene-" + scene, "90000")
        self.device("press", "id=scene-" + scene)
        self.device("wait", "id=focus", "30000")
        self.pid = self.adb("shell", "pidof", APP).strip()
        entry = self.report["cases"][scene] = {"steps": self.steps}
        try:
            getattr(self, scene.replace("-", "_"))()
            entry["status"] = "passed"
        except AssertionError as error:
            entry["status"], entry["failure"] = "failed", str(error)[:600]
        events = self.events()
        entry["callbacks"] = [e for e in events if e["event"] in ("open", "input", "value")]
        self.save()
        if "metro" not in self.report:
            self.verify_bundle(next(e for e in events if e["event"] == "ready"),
                               ["combobox/root/AriaCombobox.native.js", "combobox/input/ComboboxInput.native.js",
                                "combobox/popup/ComboboxPopup.native.js"],
                               platform="android", metro_host="10.0.2.2")
        print(scene, entry["status"], entry.get("failure", "")[:300], flush=True)
        return entry["status"] == "passed"


SCENES = ["typed-query", "mirrored-clear", "refetch", "typing-reopens", "multiple-reclose", "sync-refresh",
          "controlled-reopen", "mirrored-blank", "preset", "selection-reopens", "pending-clear",
          "outside-release", "stable-content", "deferred-clear", "controlled-empty"]

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("app", "metro", "evidence"):
        parser.add_argument("--" + flag, type=Path, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--session", default="rn-combobox-fill")
    parser.add_argument("scenes", nargs="*")
    args = parser.parse_args()
    runner = ReopenReplay(args)
    results = [runner.scene(scene) for scene in args.scenes or SCENES]
    sys.exit(0 if all(results) else 1)
