#!/usr/bin/env python3
"""Drive the staged fixture on an installed Fabric app and record what it reported.

Android contacts go through the injector in ./injector. iOS contacts go through agent-device.
"""

import argparse
import json
import pathlib
import subprocess
import sys
import time

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from cases import CASES, line  # noqa: E402

PREFIX = "DRAWER_CONTACT "
ANDROID_APP = "com.rnbaseui.hoveraudit"
IOS_APP = "org.reactjs.native.example.HelloWorld"


def run(*command, check=True, timeout=120):
    return subprocess.run(command, check=check, capture_output=True, text=True, timeout=timeout).stdout


def parse(text):
    events = []
    for row in text.splitlines():
        start = row.find(PREFIX)
        if start < 0:
            continue
        body = row[start + len(PREFIX) :]
        try:
            events.append(json.JSONDecoder().raw_decode(body)[0])
        except json.JSONDecodeError:
            continue
    return events


# Contact paths are written for the 411 x 914 point Android window. Bottom-anchored popups sit
# 70 points higher on the 390 x 844 point iPhone.
BOTTOM_ANCHORED = {
    "tap-content",
    "content-target",
    "legacy",
    "ignore-bare",
    "ignore-layout-only",
    "ignore-drawer-axis",
    "ignore-cross-axis",
    "ignore-nested",
    "nested-swipe",
    "event-target",
    "jitter",
    "mixed-axis",
    "page-scroll",
}


class Android:
    name = "android"

    def place(self, scene, samples):
        return samples

    def __init__(self, serial, injector):
        self.adb = ("adb", "-s", serial)
        run(*self.adb, "push", injector, "/data/local/tmp/contact.jar")
        self.scale = int(run(*self.adb, "shell", "wm", "density").split()[-1]) / 160

    def launch(self, scene):
        run(*self.adb, "shell", "am", "force-stop", ANDROID_APP)
        run(*self.adb, "logcat", "-c")
        run(
            *self.adb,
            "shell",
            "am",
            "start",
            "-W",
            "-a",
            "android.intent.action.VIEW",
            "-n",
            f"{ANDROID_APP}/.MainActivity",
            "-d",
            f"rnlane://scene/{scene}",
        )

    def events(self):
        return parse(run(*self.adb, "logcat", "-d", "-v", "raw", "-s", "ReactNativeJS:V"))

    def contact(self, tool, samples):
        args = " ".join(f"{t},{x * self.scale:.1f},{y * self.scale:.1f}" for t, x, y in samples)
        run(
            *self.adb,
            "shell",
            f"CLASSPATH=/data/local/tmp/contact.jar app_process / Contact {tool} {args}",
        )

    def key(self, name):
        run(*self.adb, "shell", "input", "keyevent", f"KEYCODE_{name}")

    def nodes(self):
        for _ in range(3):
            run(*self.adb, "shell", "uiautomator", "dump", "/data/local/tmp/window.xml", check=False)
            xml = run(*self.adb, "shell", "cat", "/data/local/tmp/window.xml", check=False)
            if "<hierarchy" in xml:
                import xml.etree.ElementTree as tree

                return list(tree.fromstring(xml).iter("node"))
            time.sleep(1)
        raise RuntimeError("No accessibility dump")

    def visible_text(self):
        return sorted(
            {
                value
                for node in self.nodes()
                for value in (node.get("text"), node.get("content-desc"))
                if value
            }
        )

    def focused(self):
        """The test ids of the nodes that Android reports as holding input focus."""
        return [n.get("resource-id", "") for n in self.nodes() if n.get("focused") == "true"]

    def center(self, test_id):
        import re

        node = next(n for n in self.nodes() if n.get("resource-id", "") == test_id)
        left, top, right, bottom = (int(v) / self.scale for v in re.findall(r"\d+", node.get("bounds")))
        return (left + right) / 2, (top + bottom) / 2

    def accessibility_click(self, label):
        run(*self.adb, "shell", f"CLASSPATH=/data/local/tmp/contact.jar app_process / Click '{label}'")

    def talkback_activate(self, test_id):
        width, height = 1080, 2400
        talkback = "com.google.android.marvin.talkback/com.google.android.marvin.talkback.TalkBackService"

        def send(*events):
            run(*self.adb, "emu", "event", "send", *events, "EV_SYN:0:0")

        def point(tx, ty):
            return (
                f"EV_ABS:ABS_MT_POSITION_X:{tx * 32767 // width}",
                f"EV_ABS:ABS_MT_POSITION_Y:{ty * 32767 // height}",
            )

        def down(tx, ty):
            send(
                "EV_ABS:ABS_MT_SLOT:0",
                "EV_ABS:ABS_MT_TRACKING_ID:1",
                *point(tx, ty),
                "EV_ABS:ABS_MT_PRESSURE:200",
                "EV_ABS:ABS_MT_TOUCH_MAJOR:100",
            )

        def up():
            send("EV_ABS:ABS_MT_PRESSURE:0", "EV_ABS:ABS_MT_TRACKING_ID:-1")

        def swipe(start, end):
            down(start, 1400)
            for index in range(1, 13):
                send(*point(start + (end - start) * index // 12, 1400))
            up()
            time.sleep(2.5)

        def double_tap():
            for _ in range(2):
                down(540, 1800)
                up()
            time.sleep(2.5)

        def set_tb(enabled):
            if enabled:
                run(*self.adb, "shell", "settings", "put", "secure", "enabled_accessibility_services", talkback)
            else:
                run(*self.adb, "shell", "settings", "delete", "secure", "enabled_accessibility_services")
            run(*self.adb, "shell", "settings", "put", "secure", "accessibility_enabled", "1" if enabled else "0")

        set_tb(False)
        run(
            *self.adb, "shell", "pm", "set-permission-flags", talkback.split("/")[0],
            "android.permission.POST_NOTIFICATIONS", "user-set", "user-fixed", check=False,
        )
        try:
            set_tb(True)
            time.sleep(7.0)
            swipe(150, 950)
            double_tap()
        finally:
            set_tb(False)
            time.sleep(1.0)

    def disable_ime(self):
        """Disable every enabled input method, and return them so they can be restored."""
        enabled = run(*self.adb, "shell", "ime", "list", "-s").split()
        for name in enabled:
            run(*self.adb, "shell", "ime", "disable", name)
        return enabled

    def restore_ime(self, enabled):
        for name in enabled:
            run(*self.adb, "shell", "ime", "enable", name)
        if enabled:
            run(*self.adb, "shell", "ime", "set", enabled[0])


class IOS:
    name = "ios"

    def place(self, scene, samples):
        if scene not in BOTTOM_ANCHORED:
            return samples
        return [(t, x, y - 70) for t, x, y in samples]

    def __init__(self, udid, session, logfile):
        self.udid = udid
        self.device = ("--platform", "ios", "--udid", udid, "--session", session)
        self.logfile = pathlib.Path(logfile)
        self.offset = 0

    def launch(self, scene):
        run("xcrun", "simctl", "terminate", self.udid, IOS_APP, check=False)
        time.sleep(0.5)
        self.offset = self.logfile.stat().st_size
        run(
            "xcrun", "simctl", "launch", self.udid, IOS_APP,
            "-scene", scene, "-RCT_jsLocation", "localhost:8191",
        )

    def events(self):
        time.sleep(0.5)
        with self.logfile.open("rb") as handle:
            handle.seek(self.offset)
            return parse(handle.read().decode(errors="replace"))

    def contact(self, tool, samples):
        if tool != "finger":
            raise ValueError("The iOS replay delivers finger contacts only")
        _, x, y = samples[0]
        end_time, end_x, end_y = samples[-1]
        if (x, y) == (end_x, end_y):
            run("agent-device", "press", str(round(x)), str(round(y)), *self.device)
        else:
            run(
                "agent-device", "gesture", "pan",
                str(round(x)), str(round(y)), str(round(end_x - x)), str(round(end_y - y)),
                str(end_time), *self.device,
            )

    def visible_text(self):
        data = json.loads(run("agent-device", "snapshot", "--json", *self.device))
        return sorted(
            {
                value
                for node in data["data"]["nodes"]
                for value in (node.get("label"), node.get("value"))
                if isinstance(value, str) and value
            }
        )


def wait_for(device, predicate, what, timeout=240):
    deadline = time.time() + timeout
    while time.time() < deadline:
        events = device.events()
        if any(predicate(event) for event in events):
            return events
        time.sleep(0.5)
    raise RuntimeError(f"Timed out waiting for {what}")


def scroll_list(device):
    """Drag inside the measured Combobox list from near its bottom to near its top."""
    if device.name == "android":
        import re
        import xml.etree.ElementTree as tree

        run(*device.adb, "shell", "uiautomator", "dump", "/data/local/tmp/window.xml")
        root = tree.fromstring(run(*device.adb, "shell", "cat", "/data/local/tmp/window.xml"))
        node = next(n for n in root.iter("node") if n.get("resource-id", "").endswith("combo-list"))
        left, top, right, bottom = (
            int(v) / device.scale for v in re.findall(r"\d+", node.get("bounds"))
        )
    else:
        data = json.loads(run("agent-device", "snapshot", "--json", *device.device))
        rect = next(n for n in data["data"]["nodes"] if n.get("identifier") == "combo-list")["rect"]
        left, top = rect["x"], rect["y"]
        right, bottom = left + rect["width"], top + rect["height"]
    x = (left + right) / 2
    device.contact("finger", line((x, bottom - 8), (x, top + 8), duration=300, steps=12))
    return {"left": left, "top": top, "right": right, "bottom": bottom}


def replay(device, case):
    device.launch(case["scene"])
    ready = "ready" if case["scene"] in ("focus-default", "focus-disabled", "focus-popover", "focus-menu", "keyboard-transfer") else "area" if case["scene"] in ("swipe-open", "swipe-open-content", "swipe-area-only", "swipe-virtual-click") else "popup-layout"
    wait_for(device, lambda e: e["type"] == ready, f"{case['key']} {ready}")
    time.sleep(1.5)
    record = {"key": case["key"], "file": case["file"], "line": case["line"], "scene": case["scene"]}
    marks = []
    ime = []
    for step in case["steps"]:
        if step[0] == "contact":
            samples = device.place(case["scene"], step[2])
            device.contact(step[1], samples)
            record.setdefault("contacts", []).append({"tool": step[1], "samples": samples})
            time.sleep(0.8)
        elif step[0] == "locate":
            located = device.center(step[1])
            record["located"] = {step[1]: located}
        elif step[0] == "press-located":
            x, y = located
            device.contact(step[1], [(0, x, y), (60, x, y)])
            record.setdefault("contacts", []).append({"tool": step[1], "samples": [(0, x, y), (60, x, y)]})
            time.sleep(1.5)
        elif step[0] == "drag-nodes":
            samples = line(device.center(step[2]), device.center(step[3]), duration=300, steps=12)
            device.contact(step[1], samples)
            record.setdefault("contacts", []).append({"tool": step[1], "samples": samples})
            time.sleep(1.5)
        elif step[0] == "click":
            device.accessibility_click(step[1])
            record["accessibilityClick"] = step[1]
            time.sleep(1.0)
        elif step[0] == "talkback-activate":
            device.talkback_activate(step[1])
            record["talkbackActivate"] = step[1]
            time.sleep(0.8)
        elif step[0] == "without-ime":
            ime = device.disable_ime()
            record["disabledInputMethods"] = ime
            time.sleep(1.0)
        elif step[0] == "press-node":
            x, y = device.center(step[2])
            samples = [(0, x, y), (60, x, y)]
            device.contact(step[1], samples)
            record.setdefault("contacts", []).append({"tool": step[1], "samples": samples})
            time.sleep(1.5)
        elif step[0] == "key":
            device.key(step[1])
            record.setdefault("keys", []).append(step[1])
            time.sleep(1.0)
        elif step[0] == "wait":
            time.sleep(step[1])
        elif step[0] == "scroll-list":
            record["list"] = scroll_list(device)
        else:
            events = device.events()
            mark = {"name": step[1], "after": events[-1]["n"], "visible": device.visible_text()}
            if case["file"].endswith(("DrawerPopup.test.tsx", "DrawerVirtualKeyboardProvider.test.tsx")):
                mark["focused"] = device.focused()
            marks.append(mark)
    time.sleep(0.8)
    if ime:
        device.restore_ime(ime)
    record["marks"] = marks
    record["visible"] = device.visible_text()
    record["events"] = device.events()
    return record



def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("platform", choices=("android", "ios"))
    parser.add_argument("output")
    parser.add_argument("cases", nargs="*")
    parser.add_argument("--serial")
    parser.add_argument("--injector")
    parser.add_argument("--udid")
    parser.add_argument("--session", default="rn-sonnet-drawer")
    parser.add_argument("--ios-log")
    options = parser.parse_args()
    device = (
        Android(options.serial, options.injector)
        if options.platform == "android"
        else IOS(options.udid, options.session, options.ios_log)
    )
    output = pathlib.Path(options.output)
    records = json.loads(output.read_text()) if output.exists() else {}
    for case in CASES:
        if options.platform not in case["platforms"]:
            continue
        if options.cases and case["key"] not in options.cases:
            continue
        records[case["key"]] = replay(device, case)
        output.write_text(json.dumps(records, indent=1) + "\n")
        print(case["key"], "recorded", flush=True)


if __name__ == "__main__":
    main()
