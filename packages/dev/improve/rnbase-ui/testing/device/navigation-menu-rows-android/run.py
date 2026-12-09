"""Replay NavigationMenu focus, keyboard and hover cases on installed Android."""
import argparse
import importlib.util
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("rows", HERE.parent / "combobox-rows-android" / "run.py")
rows = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rows)
keys = rows.keys
require = rows.require
NODE_STATE = "/data/local/tmp/rnbase-node-state.jar"
keys.MODULES = ["navigation-menu/root/NavigationMenuRoot.native.js", "navigation-menu/trigger/NavigationMenuTrigger.native.js"]


class MenuReplay(rows.RowsReplay):
    def __init__(self, args):
        super().__init__(args)
        sdk = Path(os.environ.get("ANDROID_HOME", Path.home() / "Library/Android/sdk"))
        platform = sdk / "platforms/android-36/android.jar"
        with tempfile.TemporaryDirectory() as work:
            work = Path(work)
            self.run("javac", "--release", "8", "-cp", platform, "-d", work, HERE / "NodeState.java")
            self.run(sdk / "build-tools/36.0.0/d8", "--min-api", "31", "--lib", platform,
                     "--output", work / "node.jar", work / "NodeState.class")
            self.adb("push", str(work / "node.jar"), NODE_STATE)

    def expanded(self, step, identifier, wanted):
        """Android carries the expanded state as the node's Expand or Collapse action."""
        deadline = time.monotonic() + 30
        while True:
            # Android allows one UiAutomation client. The next snapshot restarts agent-device's.
            self.adb("shell", "am", "force-stop", "com.callstack.agentdevice.snapshothelper")
            try:
                text = self.adb("shell", "CLASSPATH=" + NODE_STATE, "app_process", "/data/local/tmp",
                                "NodeState", identifier)
            except subprocess.CalledProcessError:
                text = ""
            if f"{identifier} expanded={str(wanted).lower()} " in text:
                self.steps.append({"step": step, "node": text.strip()})
                return
            require(time.monotonic() < deadline, f"{step}: expected {identifier} expanded {wanted}, observed {text!r}")
            time.sleep(.5)

    def values(self, step, expected):
        time.sleep(1)
        observed = [record["value"] for record in self.records("value")]
        require(observed == expected, f"{step}: expected value changes {expected}, observed {observed}")
        self.steps.append({"step": step, "valueChanges": observed})

    def outside_1520(self):
        self.tap("trigger-1")
        self.present("a click opened the first item", "popup-1")
        self.expect_focus("the trigger takes focus", "trigger-1")
        self.tap("last")
        self.present("the outside click closed the menu", "popup-1", False)
        self.expect_focus("the clicked control keeps focus", "last")

    def hover_1545(self):
        trigger = self.center("trigger-1")
        away = (trigger[0] + 400, trigger[1] + 1200)
        self.gesture(away, trigger, kind="move")
        self.present("hover opened the first item", "popup-1")
        self.expanded("the trigger is expanded", "trigger-1", True)
        self.gesture(trigger, away, kind="move")
        self.present("leaving closed the menu", "popup-1", False)
        self.expanded("the trigger is collapsed", "trigger-1", False)
        require(not self.state().get("trigger-1Focused"), "The hover close focused the trigger")
        self.steps.append({"step": "the trigger has no focus", "focused": self.focused()})

    def keys_1725(self):
        self.tap("trigger-1")
        self.values("a click opened the first item", ["item-1"])
        self.expect_focus("the first trigger takes focus", "trigger-1")
        self.key("right")
        self.expect_focus("Right moves to the second trigger", "trigger-2")
        self.values("no change for the second item yet", ["item-1"])
        self.key("down")
        self.values("Down switches once", ["item-1", "item-2"])
        self.expect_focus("the second trigger keeps focus", "trigger-2")
        self.expanded("the second trigger is expanded", "trigger-2", True)

    def disabled_2031(self):
        self.expect_focus("the disabled trigger takes focus", "trigger-1")
        self.key("down")
        time.sleep(1.5)
        self.expanded("the trigger stays collapsed", "trigger-1", False)
        self.present("no content mounted", "popup-1", False)
        self.values("no value change", [])

    def exit_2184(self):
        self.expect_focus("the trigger takes focus", "trigger-1")
        self.value("closed", True, "actions closed the menu")
        self.expanded("the trigger is collapsed", "trigger-1", False)
        self.present("the popup is retained", "popup-root")
        self.tap("outside")
        self.expect_focus("the click blurred the trigger", "outside")
        self.present("the popup is still retained", "popup-root")
        require(not [r for r in self.records("complete") if not r["open"]], "Close completed before unmount")
        self.value("unmounted", True, "actions unmounted the popup")
        self.present("the popup is gone", "popup-root", False)
        completed = [r["open"] for r in self.records("complete") if not r["open"]]
        require(completed == [False], f"Close completions: {completed}")
        self.steps.append({"step": "one close completion", "completions": completed})

    def tab_2436(self):
        self.expect_focus("the trigger takes focus", "trigger-1")
        self.tap("trigger-1")
        self.present("a click opened the menu", "action")
        self.expect_focus("the trigger keeps focus", "trigger-1")
        self.key("tab")
        self.expect_focus("Tab reaches the content control", "action")
        self.key("tab")
        self.expect_focus("Tab leaves to the next control", "after")
        self.present("the popup is gone", "popup-root", False)
        self.expanded("the trigger is collapsed", "trigger-1", False)

    def tab_2474(self):
        self.tap("trigger-1")
        self.present("a click opened the menu", "popup-1")
        self.expect_focus("the trigger takes focus", "trigger-1")
        self.expanded("the trigger is expanded", "trigger-1", True)
        for press in ("first", "second"):
            self.key("tab")
            self.expect_focus(f"the {press} Tab leaves focus on the trigger", "trigger-1")
            self.present(f"the popup stays after the {press} Tab", "popup-1")
            self.expanded(f"the trigger stays expanded after the {press} Tab", "trigger-1", True)
        self.values("no value change beyond the open", ["item"])

    def tab_4216(self):
        self.tap("trigger-1")
        self.present("the nested panel is open", "nested-popup-2")
        self.expect_focus("the nested last link takes focus", "nested-last-link")
        self.key("tab")
        self.expect_focus("Tab reaches the next top-level trigger", "trigger-2")
        self.present("the nested panel stays", "nested-popup-2")
        self.expanded("the nested trigger stays expanded", "nested-trigger-2", True)


keys.ANDROID_KEYS.update({"right": "DPAD_RIGHT", "down": "DPAD_DOWN"})
SCENES = ["outside-1520", "hover-1545", "keys-1725", "disabled-2031", "exit-2184", "tab-2436", "tab-2474", "tab-4216"]

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("app", "metro", "evidence"):
        parser.add_argument("--" + flag, type=Path, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--session", default="rn-sonnet-combobox-number")
    parser.add_argument("scenes", nargs="*")
    args = parser.parse_args()
    args.platform, args.udid = "android", None
    runner = MenuReplay(args)
    results = [runner.scene(scene) for scene in args.scenes or SCENES]
    sys.exit(0 if all(results) else 1)
