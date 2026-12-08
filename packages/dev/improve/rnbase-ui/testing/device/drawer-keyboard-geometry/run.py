#!/usr/bin/env python3
"""Replay two DrawerVirtualKeyboardProvider tests on installed Android and iOS Fabric apps.

run.py OUT.json --android SERIAL --injector contact.jar [scene...]
run.py OUT.json --ios UDID --log LOGSTREAM [scene...]
run.py OUT.json --check

LOGSTREAM is the file receiving `log stream --level info` lines that contain DRAWER_KB.
The rotation case runs on Android only.
"""

import argparse
import importlib.util
import json
import pathlib
import subprocess
import sys
import time

HERE = pathlib.Path(__file__).parent
spec = importlib.util.spec_from_file_location("dialog_completion_run", HERE.parent / "dialog-completion" / "run.py")
shared = importlib.util.module_from_spec(spec)
spec.loader.exec_module(shared)


def parse(text):
    rows = []
    for line in text.splitlines():
        start = line.find("DRAWER_KB {")
        if start >= 0:
            row = line[start + 10:].replace("\\134", "\\")
            rows.append(json.JSONDecoder().raw_decode(row)[0])
    return rows


shared.parse = parse
LINES = {"settle": 2794, "rotate": 4851}


def rotate(serial, value):
    adb = ["adb", "-s", serial, "shell", "settings", "put", "system"]
    subprocess.run([*adb, "accelerometer_rotation", "0"], check=True, timeout=60)
    subprocess.run([*adb, "user_rotation", str(value)], check=True, timeout=60)


def replay(device, scene, serial):
    if serial:
        rotate(serial, 0)
        time.sleep(2)
    device.launch(scene)
    shared.wait(device, lambda e: e["type"] == "frames", "65 frames", 120)
    marks = []
    if scene == "rotate":
        time.sleep(2)
        marks.append({"name": "before-rotation", "after": device.events()[-1]["n"]})
        rotate(serial, 1)
    time.sleep(5)
    events = device.events()
    if scene == "rotate":
        rotate(serial, 0)
    return {"scene": scene, "line": LINES[scene], "marks": marks, "events": events}


def check(scene, record):
    assert "error" not in record, record["error"]
    seen = record["events"]
    of = lambda kind: [e for e in seen if e["type"] == kind]
    assert of("ready")[0]["fabric"], "not Fabric"
    assert len(of("focused")) >= 1 and of("frames")[0]["focused"], "field not focused"
    calls = of("scrollTo")
    if scene == "settle":
        assert of("keyboard"), "no keyboard"
        samples = of("frames")[0]["samples"]
        moves = sum(a != b for a, b in zip(samples, samples[1:]))
        assert moves >= len(samples) * 3 // 4, ("geometry settled", samples)
        assert len(calls) == 1, calls
        assert max(e["y"] for e in of("offset")) > 0, "the command did not scroll"
    else:
        before = record["marks"][0]["after"]
        turned = [e["window"] for e in of("window") if e["n"] > before]
        first = of("focus")[0]["window"]
        assert turned and turned[-1]["width"] > first["width"] and turned[-1]["height"] < first["height"], turned
        assert not of("keyboard"), of("keyboard")
        assert calls == [], calls


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output")
    parser.add_argument("cases", nargs="*")
    for name in ("android", "injector", "ios", "log"):
        parser.add_argument("--" + name)
    parser.add_argument("--check", action="store_true")
    options = parser.parse_args()
    output = pathlib.Path(options.output)
    if options.check:
        failed = 0
        for key, record in json.loads(output.read_text()).items():
            try:
                check(key, record)
                print("pass", key)
            except (AssertionError, IndexError) as error:
                failed += 1
                print("FAIL", key, str(error)[:300])
        sys.exit(1 if failed else 0)
    device = (shared.Android(options.android, options.injector) if options.android
              else shared.IOS(options.ios, options.log, None))
    records = {}
    for scene in LINES:
        if (options.cases and scene not in options.cases) or (options.ios and scene == "rotate"):
            continue
        try:
            records[scene] = replay(device, scene, options.android)
        except Exception as error:
            records[scene] = {"error": f"{type(error).__name__}: {error}"}
        output.write_text(json.dumps(records, indent=1) + "\n")
        print(scene, "recorded", records[scene].get("error", ""), flush=True)


if __name__ == "__main__":
    main()
