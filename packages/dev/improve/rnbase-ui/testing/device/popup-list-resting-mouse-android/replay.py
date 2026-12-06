"""Exercise keyboard scrolling with a stationary Android mouse over each public list."""
import argparse
import json
import os
import subprocess
import tempfile
import time
from pathlib import Path

FAMILIES = ("Menu", "Select", "Combobox")
FIXTURE = Path(__file__).resolve().parent


def run(*command):
    return subprocess.check_output(command, text=True, stderr=subprocess.STDOUT, timeout=90)


def mouse_tool(work):
    sdk = Path(os.environ["ANDROID_HOME"])
    platform = sdk / "platforms/android-36/android.jar"
    run("javac", "--release", "8", "-cp", platform, "-d", work,
        FIXTURE.parent / "slider-otp/MouseInput.java")
    jar = work / "mouse.jar"
    run(sdk / "build-tools/36.0.0/d8", "--min-api", "31", "--lib", platform,
        "--output", jar, work / "MouseInput.class")
    return jar


def replay(args, family, jar, trace):
    adb = ["adb", "-s", args.serial]
    device = ["--platform", "android", "--serial", args.serial, "--session", args.session, "--json"]

    def rect(node):
        run("agent-device", "wait", 'id="' + node + '"', "10000", *device)
        attrs = json.loads(run("agent-device", "get", "attrs", 'id="' + node + '"', *device))
        return attrs["data"]["node"]["rect"]

    def mouse(action, x, y):
        run(*adb, "shell", "CLASSPATH=" + jar, "app_process", "/data/local/tmp", "MouseInput",
            action, str(x), str(y))
        trace["actions"].append([action, x, y])

    def center(node):
        bounds = rect(node)
        trace["bounds"][node] = bounds
        return int(bounds["x"] + bounds["width"] / 2), int(bounds["y"] + bounds["height"] / 2)

    def records():
        log = run(*adb, "logcat", "-d", "--pid=" + pid, "-s", "ReactNativeJS:I")
        return [json.loads(line.split("RESTING_MOUSE ", 1)[1]) for line in log.splitlines()
                if "RESTING_MOUSE " in line]

    def wait_highlight(index, min_offset=0):
        deadline = time.monotonic() + 3
        while True:
            trace["events"] = records()
            states = [r["data"] for r in trace["events"] if r["event"] == "state"]
            if states and states[-1]["highlighted"] == [index] and states[-1]["offset"] >= min_offset:
                return states[-1]
            if time.monotonic() >= deadline:
                raise AssertionError(f"Expected Item {index} at offset >= {min_offset}, observed {states[-3:]}")
            time.sleep(.05)

    run("agent-device", "open", args.app, "--activity", ".MainActivity", "--relaunch",
        "--foreground", "--no-test-ime", "--metro-host", "10.0.2.2", "--metro-port",
        str(args.metro_port), *device)
    run("agent-device", "wait", 'id="choose-' + family + '"', "20000", *device)
    pid = run(*adb, "shell", "pidof", args.app).strip()
    run("agent-device", "press", 'id="choose-' + family + '"', *device)
    mouse("primary", *center("trigger"))
    x, y = center("row-1")
    mouse("hover", x - 3, y)
    mouse("hover", x, y)
    if args.stock:
        time.sleep(.4)
        trace["events"] = records()
        assert not any(r["event"] == "move" for r in trace["events"]), trace["events"]
        initial = [r["data"]["highlighted"] for r in trace["events"] if r["event"] == "state"][-1]
        assert initial == [], f"Mouse opening highlighted {initial} before the first key"
        first_key_target = 0
    else:
        wait_highlight(1)
        first_key_target = 2
    for i in range(first_key_target, 10):
        run(*adb, "shell", "input", "keyevent", "KEYCODE_DPAD_DOWN")
        trace["actions"].append("ArrowDown")
        wait_highlight(i)
    wait_highlight(9, 199)
    bounds = rect("row-8")
    trace["bounds"]["row-8-after-scroll"] = bounds
    assert bounds["x"] <= x < x + 4 < bounds["x"] + bounds["width"]
    assert bounds["y"] <= y < bounds["y"] + bounds["height"]
    # A stationary sample can cause Android to retarget the pointer after layout.
    mouse("hover", x, y)
    time.sleep(.3)
    settled = wait_highlight(9, 199)
    mouse("hover", x + 4, y)
    if args.stock:
        time.sleep(.3)
    moved = wait_highlight(9 if args.stock else 8, 199)
    if args.stock:
        assert not any(r["event"] == "move" for r in trace["events"]), trace["events"]
    assert abs(moved["offset"] - settled["offset"]) < 1, (settled, moved)
    assert all(r["event"] != "activate" for r in trace["events"])
    assert [r["data"]["next"] for r in trace["events"] if r["event"] == "open"] == [True]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--session", default="popup-list-resting-mouse")
    parser.add_argument("--app", default="com.rnbaseui.hoveraudit")
    parser.add_argument("--metro-port", required=True, type=int)
    parser.add_argument("--families", nargs="+", choices=FAMILIES, default=FAMILIES)
    parser.add_argument("--stock", action="store_true", help="Check stock idle-hover delivery and the separate keyboard control.")
    parser.add_argument("--evidence", type=Path, required=True)
    args = parser.parse_args()
    if not args.serial.startswith("emulator-"):
        parser.error("Select the Android emulator reserved for this run.")
    args.evidence.mkdir()
    adb = ["adb", "-s", args.serial]
    failures = []
    with tempfile.TemporaryDirectory(prefix="rnbase-resting-mouse-") as tmp:
        work = Path(tmp)
        jar = "/data/local/tmp/" + work.name + ".jar"
        run(*adb, "push", mouse_tool(work), jar)
        try:
            for name in args.families:
                trace = {"family": name, "actions": [], "bounds": {}, "events": []}
                try:
                    replay(args, name, jar, trace)
                except (AssertionError, subprocess.SubprocessError) as error:
                    trace["error"] = str(error) + (" " + (error.output or "") if isinstance(error, subprocess.CalledProcessError) else "")
                    failures.append(name)
                (args.evidence / (name + ".json")).write_text(json.dumps(trace, indent=2) + "\n")
                print(name, trace.get("error", "passed"), flush=True)
        finally:
            run(*adb, "shell", "rm", "-f", jar)
    if failures:
        raise SystemExit(1)
