"""Drive a mouse out of an installed popup list, then send Android Enter."""

import argparse
import json
from pathlib import Path
import re
import subprocess
import sys
import time

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "upstream-e2e"))
from replay import Replay, require


class PopupLeaveReplay(Replay):
    def adb(self, *args):
        return subprocess.check_output(["adb", "-s", self.args.serial, *args], text=True, timeout=40)

    def agent(self, *args):
        reply = subprocess.check_output(
            ["agent-device", *args, "--platform", "android", "--serial", self.args.serial,
             "--session", self.args.session, "--json"], env=self.env, text=True, timeout=45
        )
        return json.loads(reply)["data"]

    def events(self):
        log = self.adb("logcat", "-d", "--pid=" + self.pid, "-s", "ReactNativeJS:I")
        marker = "POPUP_LEAVE "
        return [json.loads(line.split(marker, 1)[1]) for line in log.splitlines() if marker in line]

    def state(self, highlighted):
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            states = [e["data"] for e in self.events() if e["event"] == "state"]
            if states and states[-1]["highlighted"] == highlighted and "popup" in states[-1]["tags"]:
                return states[-1]
            time.sleep(.1)
        raise AssertionError(f"Expected highlighted {highlighted}, last state {states[-1:]}")

    def focus(self, tags):
        dump = self.adb("shell", "dumpsys", "activity", "-a", self.args.app_id)
        match = re.search(r"(React\w+)\{([0-9a-f]+) \S+ \.F\S+ [^}\n]*? #([0-9a-f]+)\b", dump)
        if match:
            tag = int(match[3], 16)
            return {"class": match[1], "identity": match[2], "tag": tag,
                    "host": next((name for name, value in tags.items() if value == tag), None)}
        return {"host": None}

    def center(self, test_id):
        self.agent("wait", "id=" + test_id, "15000")
        bounds = self.agent("get", "attrs", "id=" + test_id)["node"]["rect"]
        return [round(bounds["x"] + bounds["width"] / 2), round(bounds["y"] + bounds["height"] / 2)]

    def mouse(self, action, point):
        self.adb("shell", "CLASSPATH=" + self.args.jar, "app_process", "/data/local/tmp",
                 "MouseInput", action, *map(str, point))

    def editor(self):
        self.adb("shell", "am", "force-stop", "com.callstack.agentdevice.snapshothelper")
        log = self.adb("shell", "uiautomator", "runtest", "/system/framework/android.test.runner.jar",
                       "/system/framework/android.test.base.jar", self.args.jar, "-c",
                       "rnbase.audit.EditorStateTest#testRead", "-e", "app", self.args.app_id)
        require("OK (1 test)" in log, log)
        return json.loads(re.search(r"editorState=(\{[^\n]+\})", log)[1])

    def trial(self, family, layout, leave):
        self.agent("open", self.args.app_id, "--relaunch", "--metro-host", "10.0.2.2",
                   "--metro-port", str(self.port))
        self.agent("wait", "id=choose-" + family, "20000")
        self.agent("press", "id=choose-" + family)
        if layout != "scroller":
            self.agent("press", "id=layout-" + layout)
        self.pid = self.adb("shell", "pidof", self.args.app_id).strip()
        after = self.center("after")
        trigger = self.center("trigger")
        self.mouse("primary", trigger)
        row = self.center("row-1")
        self.mouse("hover", [row[0] - 2, row[1]])
        self.mouse("hover", row)
        hovered = self.state(["Item 1"])
        virtual = family == "Combobox"
        before = self.focus(hovered["tags"])
        report = {"coordinates": {"trigger": trigger, "item": row, "after": after},
                  "hover": {"focus": before, "highlighted": hovered["highlighted"]}}
        if virtual:
            report["hover"]["editor"] = self.editor()
        if leave:
            self.mouse("hover", after)
            cleared = self.state([])
            report["leave"] = {"focus": self.focus(cleared["tags"]), "highlighted": cleared["highlighted"]}
            if virtual:
                report["leave"]["editor"] = self.editor()
        self.adb("shell", "input", "keyboard", "keyevent", "KEYCODE_ENTER")
        # Let the release, onClick, and any close or value update complete before counting.
        time.sleep(.45)
        events = self.events()
        report["pointer"] = [e for e in events if e["event"] in ("move", "leave")]
        report["callbacks"] = [e for e in events if e["event"] in ("open", "item", "value", "outside")]
        ready = next(e["data"] for e in events if e["event"] == "ready")
        require(ready["fabric"] and ready["hermes"], "Expected installed Fabric and Hermes")
        if "metro" not in self.report:
            self.verify_bundle(ready, [
                "@exports/menu/index.js", "@exports/select/index.js", "@exports/combobox/index.js",
                "menu/root/MenuRoot.native.js", "menu/list/MenuList.native.js",
                "select/item/SelectItem.native.js", "combobox/input/ComboboxInput.native.js",
                "utils/popups/interactions/useListNavigation.native.js", "internals/NativeHardwareKeyScope.native.js",
            ], platform="android", metro_host="10.0.2.2", utils_modules=["shadowDom.js"])
        return report

    def run(self):
        self.report["androidApi"] = self.adb("shell", "getprop", "ro.build.version.sdk").strip()
        apk, = [p.removeprefix("package:") for p in self.adb("shell", "pm", "path", self.args.app_id).splitlines()
                if p.endswith("/base.apk")]
        self.report["apkSha256"] = self.adb("shell", "sha256sum", apk).split()[0]
        failures = []
        for family in self.args.families:
            layouts = ("scroller", "flat", "popup") if family == "Menu" else ("scroller",)
            for layout in layouts:
                for leave in (True, False):
                    name = f"{family}-{layout}-{'leave' if leave else 'stay'}"
                    try:
                        result = self.trial(family, layout, leave)
                        self.report["cases"][name] = result
                        self.validate(family, leave, result)
                        result["passed"] = True
                        print(name, "passed", flush=True)
                    except (AssertionError, subprocess.SubprocessError) as error:
                        self.report["cases"].setdefault(name, {})["error"] = str(error)
                        failures.append(name)
                        print(name, error, flush=True)
                    self.save()
        require(not failures, f"Failed trials: {failures}")

    @staticmethod
    def validate(family, leave, result):
        virtual = family == "Combobox"
        hovered = result["hover"]
        require(hovered["focus"]["host"] == ("trigger" if virtual else "Item 1"), str(hovered))
        if virtual:
            editor = hovered["editor"]
            require(editor["focused"] and editor["editable"] and editor["stateDescription"] == "Item 1", str(editor))
        if leave:
            cleared = result["leave"]
            require(cleared["focus"]["host"] in (("trigger",) if virtual else ("popup", "scroller")), str(cleared))
            require(any(e["event"] == "leave" and e["data"]["id"] == "Item 1" and
                        e["data"]["pointerType"] == "mouse" for e in result["pointer"]), "Missing mouse leave")
            if virtual:
                require(cleared["focus"] == hovered["focus"], "Focus left the original editor")
                require(cleared["editor"]["focused"] and cleared["editor"]["stateDescription"] is None,
                        str(cleared["editor"]))
        events = result["callbacks"]
        require([e["data"] for e in events if e["event"] == "item"] == ([] if leave else ["Item 1"]), str(events))
        require([e["data"] for e in events if e["event"] == "value"] ==
                ([] if leave or family == "Menu" else ["Item 1"]), str(events))
        require(not any(e["event"] == "outside" for e in events), str(events))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for option in ("app", "metro", "evidence"):
        parser.add_argument("--" + option, required=True, type=Path)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--app-id", required=True)
    parser.add_argument("--session", required=True)
    parser.add_argument("--jar", required=True, help="Absolute emulator path of the input and accessibility driver")
    parser.add_argument("--families", nargs="+", choices=("Menu", "Select", "Combobox"),
                        default=["Menu", "Select", "Combobox"])
    args = parser.parse_args()
    if not args.serial.startswith("emulator-"):
        parser.error("Choose an Android emulator")
    PopupLeaveReplay(args).run()
