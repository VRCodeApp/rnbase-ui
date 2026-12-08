#!/usr/bin/env python3
"""Replay three DialogRoot tests with finger contacts on installed Android and iOS Fabric apps.

run.py OUT.json --android SERIAL --injector contact.jar [case-prefix...]
run.py OUT.json --ios UDID --log LOGSTREAM --socket IDB_COMPANION_SOCKET [case-prefix...]
run.py OUT.json --check

LOGSTREAM is the file receiving `log stream --level info` lines that contain DIALOG_DONE.
"""

import argparse
import importlib.util
import json
import pathlib
import subprocess
import sys
import time

HERE = pathlib.Path(__file__).parent
LINES = {"drag": 705, "restart": 1267, "dismiss": 1338}
CASES = [f"{kind}:{arrangement}" for kind in LINES for arrangement in ("contained", "detached", "multi")]
OPEN, SWAP, OUTSIDE, INSIDE = (140, 144), (160, 364), (200, 700), (160, 440)
IOS_APP = "org.reactjs.native.example.HelloWorld"


def parse(text):
    rows = []
    for line in text.splitlines():
        start = line.find("DIALOG_DONE {")
        if start >= 0:
            # The compact log style writes a backslash as \134.
            row = line[start + 12:].replace("\\134", "\\")
            rows.append(json.JSONDecoder().raw_decode(row)[0])
    return rows


class Android:
    def __init__(self, serial, injector):
        spec = importlib.util.spec_from_file_location("drawer_run", HERE.parent / "drawer-contacts" / "run.py")
        sys.path.insert(0, str(HERE.parent / "drawer-contacts"))
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        self.device = module.Android(serial, injector)

    def launch(self, scene):
        self.device.launch(scene)

    def events(self):
        out = subprocess.run([*self.device.adb, "logcat", "-d", "-v", "raw", "-s", "ReactNativeJS:V"],
                             check=True, capture_output=True, text=True, timeout=60).stdout
        return parse(out)

    def tap(self, point):
        self.device.contact("finger", [(0, *point), (60, *point)])

    def drag(self, start, end):
        middle = tuple((a + b) / 2 for a, b in zip(start, end))
        self.device.contact("finger", [(0, *start), (100, *middle), (200, *end)])


class IOS:
    def __init__(self, udid, log, socket):
        self.udid, self.log, self.socket = udid, pathlib.Path(log), socket
        self.offset = 0

    def launch(self, scene):
        subprocess.run(["xcrun", "simctl", "terminate", self.udid, IOS_APP], capture_output=True)
        time.sleep(1)
        self.offset = self.log.stat().st_size
        subprocess.run(["xcrun", "simctl", "launch", self.udid, IOS_APP, "-scene", scene,
                        "-RCT_jsLocation", "localhost:8191"], check=True, capture_output=True, timeout=120)

    def events(self):
        time.sleep(0.5)
        with self.log.open("rb") as handle:
            handle.seek(self.offset)
            return parse(handle.read().decode(errors="replace"))

    def ui(self, *args):
        subprocess.run(["idb", "--companion", self.socket, "ui", *map(str, args), "--udid", self.udid],
                       check=True, capture_output=True, timeout=60)

    def tap(self, point):
        self.ui("tap", *point)

    def drag(self, start, end):
        self.ui("swipe", *start, *end, "--duration", "0.4")


def wait(device, predicate, what, timeout=300):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if any(predicate(e) for e in device.events()):
            return
        time.sleep(0.5)
    raise RuntimeError(f"Timed out waiting for {what}")


def replay(device, scene):
    kind = scene.split(":")[0]
    device.launch(scene)
    wait(device, lambda e: e["type"] == "ready", "ready")
    inputs, marks = [], []

    def mark(name):
        seen = device.events()
        marks.append({"name": name, "after": seen[-1]["n"] if seen else 0})

    def tap(name, point):
        device.tap(point)
        inputs.append(["finger tap", name, list(point)])

    if kind == "drag":
        wait(device, lambda e: e["type"] == "shown", "popup")
        time.sleep(3)
        device.drag(INSIDE, OUTSIDE)
        inputs.append(["finger drag", "popup to backdrop", [list(INSIDE), list(OUTSIDE)]])
        time.sleep(2)
        mark("after-drag")
        tap("backdrop", OUTSIDE)
        time.sleep(2)
    else:
        time.sleep(3)
        tap("open externally", OPEN)
        wait(device, lambda e: e["type"] == "start", "enter")
        time.sleep(1)
        if kind == "restart":
            mark("before-swap")
            tap("swap animation", SWAP)
            # A package that never restarts is recorded too, so the check can say why it fails.
            try:
                wait(device, lambda e: e["type"] == "start" and e["variant"] == "b", "restart", 30)
            except RuntimeError:
                pass
            mark("after-swap")
        else:
            tap("outside", OUTSIDE)
        time.sleep(9)
    return {"scene": scene, "line": LINES[kind], "inputs": inputs, "marks": marks, "events": device.events()}


def check(scene, record):
    assert "error" not in record, record["error"]
    seen = record["events"]
    after = {m["name"]: m["after"] for m in record["marks"]}
    kind = scene.split(":")[0]
    changes = [(e["open"], e["reason"]) for e in seen if e["type"] == "openChange"]
    completes = [e for e in seen if e["type"] == "complete"]
    ended = [(e["variant"], e["finished"]) for e in seen if e["type"] == "ended"]
    if kind == "drag":
        early = [e for e in seen if e["type"] == "openChange" and e["n"] <= after["after-drag"]]
        assert early == [], early
        assert changes == [(False, "outside-press")], changes
    elif kind == "restart":
        assert not [e for e in completes if e["n"] <= after["after-swap"]], completes
        assert ended == [("a", False), ("b", True)], ended
        assert [e["open"] for e in completes] == [True], completes
        last = [e for e in seen if e["type"] == "ended"][-1]
        assert completes[0]["n"] > last["n"], (completes, last)
    else:
        assert changes == [(False, "outside-press")], changes
        press = next(e for e in seen if e["type"] == "openChange")
        assert not [e for e in seen if e["type"] == "ended" and e["variant"] == "entry" and e["n"] < press["n"]], seen
        assert [e["open"] for e in completes] == [False], completes
        assert ("exit", True) in ended and ("entry", True) not in ended, ended


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output")
    parser.add_argument("cases", nargs="*")
    for name in ("android", "injector", "ios", "log", "socket"):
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
            except AssertionError as error:
                failed += 1
                print("FAIL", key, str(error)[:300])
        sys.exit(1 if failed else 0)
    device = (Android(options.android, options.injector) if options.android
              else IOS(options.ios, options.log, options.socket))
    records = {}
    for scene in CASES:
        if options.cases and not any(scene.startswith(prefix) for prefix in options.cases):
            continue
        try:
            records[scene] = replay(device, scene)
        except Exception as error:
            records[scene] = {"error": f"{type(error).__name__}: {error}"}
        output.write_text(json.dumps(records, indent=1) + "\n")
        print(scene, "recorded", records[scene].get("error", ""), flush=True)


if __name__ == "__main__":
    main()
