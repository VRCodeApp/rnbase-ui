#!/usr/bin/env python3
"""Dismiss the `virtual-click` Popover with TalkBack itself, on an emulator.

talkback.py OUT.json --serial emulator-5600 [--screens DIR]

`input tap` does not pass through TalkBack's touch explorer, so the gestures are sent to the
emulator's virtual touchscreen through its console. TalkBack's own focus ring is only visible in
the screenshots. The script turns TalkBack off again when it ends.
"""

import argparse
import json
import pathlib
import subprocess
import time

APP = "com.rnbaseui.hoveraudit"
TALKBACK = "com.google.android.marvin.talkback/com.google.android.marvin.talkback.TalkBackService"
PREFIX = "POPOVER_FOCUS "
WIDTH, HEIGHT = 1080, 2400


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output")
    parser.add_argument("--serial", required=True)
    parser.add_argument("--screens")
    options = parser.parse_args()
    adb = ["adb", "-s", options.serial]

    def run(*args):
        return subprocess.run(adb + list(args), check=True, capture_output=True).stdout

    def send(*events):
        run("emu", "event", "send", *events, "EV_SYN:0:0")

    def point(x, y):
        return (f"EV_ABS:ABS_MT_POSITION_X:{x * 32767 // WIDTH}",
                f"EV_ABS:ABS_MT_POSITION_Y:{y * 32767 // HEIGHT}")

    def down(x, y):
        send("EV_ABS:ABS_MT_SLOT:0", "EV_ABS:ABS_MT_TRACKING_ID:1", *point(x, y),
             "EV_ABS:ABS_MT_PRESSURE:200", "EV_ABS:ABS_MT_TOUCH_MAJOR:100")

    def up():
        send("EV_ABS:ABS_MT_PRESSURE:0", "EV_ABS:ABS_MT_TRACKING_ID:-1")

    def swipe(start, end):
        down(start, 1400)
        for index in range(1, 13):
            send(*point(start + (end - start) * index // 12, 1400))
        up()
        time.sleep(3)

    def double_tap():
        for _ in range(2):
            down(540, 1800)
            up()
        time.sleep(3)

    def events():
        lines = run("logcat", "-d", "-s", "ReactNativeJS").decode(errors="replace").splitlines()
        found = [json.loads(line.split(PREFIX, 1)[1].rstrip("' ")) for line in lines if PREFIX in line]
        return [{k: v for k, v in e.items() if k not in ("scene", "n")}
                for e in found if e["type"] in ("openChange", "click")]

    steps = []

    def step(name, action):
        run("logcat", "-c")
        action()
        steps.append({"gesture": name, "events": events()})
        if options.screens:
            path = pathlib.Path(options.screens) / f"{len(steps)}.png"
            path.write_bytes(run("exec-out", "screencap", "-p"))

    def talkback(enabled):
        if enabled:
            run("shell", "settings", "put", "secure", "enabled_accessibility_services", TALKBACK)
        else:
            run("shell", "settings", "delete", "secure", "enabled_accessibility_services")
        run("shell", "settings", "put", "secure", "accessibility_enabled", "1" if enabled else "0")

    try:
        talkback(False)
        # TalkBack asks for notification permission over the app the first time.
        run("shell", "pm", "set-permission-flags", TALKBACK.split("/")[0],
            "android.permission.POST_NOTIFICATIONS", "user-set", "user-fixed")
        run("shell", "am", "force-stop", APP)
        run("shell", "am", "start", "-W", "-a", "android.intent.action.VIEW", "-n", f"{APP}/.MainActivity",
            "-d", "rnlane://scene/virtual-click")
        time.sleep(8)
        # The fixture mounts its scene on the first touch.
        run("shell", "input", "tap", "540", "1500")
        time.sleep(2)
        talkback(True)
        time.sleep(8)
        step("two swipes right, to the trigger", lambda: (swipe(150, 950), swipe(150, 950)))
        step("double tap on empty space", double_tap)
        step("two swipes left, to the outside Button", lambda: (swipe(950, 150), swipe(950, 150)))
        step("double tap on empty space", double_tap)
        version = run("shell", "dumpsys", "package", TALKBACK.split("/")[0]).decode()
        version = version.split("versionName=")[1].split()[0]
    finally:
        talkback(False)
    json.dump({"talkBack": version, "steps": steps}, open(options.output, "w"), indent=1)
    print(json.dumps(steps, indent=1))


if __name__ == "__main__":
    main()
