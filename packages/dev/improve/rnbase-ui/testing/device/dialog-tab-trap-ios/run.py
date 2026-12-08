#!/usr/bin/env python3
"""Send hardware Tab and Shift+Tab to a trap-focus Dialog on an installed iOS Fabric app.

run.py OUT.json --udid UDID --log LOGSTREAM --socket IDB_COMPANION_SOCKET --idb-python PYTHON
run.py OUT.json --check

LOGSTREAM is the file receiving `log stream` lines that contain DIALOG_TAB.
"""

import argparse
import json
import pathlib
import subprocess
import sys
import time

HERE = pathlib.Path(__file__).parent
APP = "org.reactjs.native.example.HelloWorld"
HID = HERE.parent / "dialog-ios-trap-tab" / "hid.py"
CASES = ("button", "editors")
# The key sequence of the upstream test, after one seed character in the first editor.
STEPS = (("a", 4, False), ("tab-1", 43, False), ("tab-2", 43, False), ("shift-tab", 43, True))


def events(log, offset):
    rows = []
    with log.open("rb") as handle:
        handle.seek(offset)
        for line in handle.read().decode(errors="replace").splitlines():
            start = line.find("DIALOG_TAB {")
            if start >= 0:
                # The compact log style writes a backslash as \134.
                row = line[start + 11:].replace("\\134", "\\")
                rows.append(json.JSONDecoder().raw_decode(row)[0])
    return rows


def replay(options, scene):
    log = pathlib.Path(options.log)
    subprocess.run(["xcrun", "simctl", "terminate", options.udid, APP], capture_output=True)
    time.sleep(1)
    offset = log.stat().st_size
    subprocess.run(["xcrun", "simctl", "launch", options.udid, APP, "-scene", scene,
                    "-RCT_jsLocation", "localhost:8191"], check=True, capture_output=True, timeout=120)
    deadline = time.monotonic() + 300
    while not any(e["type"] == "focus" for e in events(log, offset)):
        if time.monotonic() > deadline:
            raise RuntimeError("No initial focus")
        time.sleep(1)
    time.sleep(3)
    marks = []

    def mark(name):
        seen = events(log, offset)
        marks.append({"name": name, "after": seen[-1]["n"] if seen else 0})

    mark("initial")
    for name, usage, shift in STEPS:
        command = [options.idb_python, str(HID), options.socket, options.udid, str(usage)]
        subprocess.run(command + (["--shift"] if shift else []), check=True, timeout=60)
        time.sleep(3)
        mark(name)
    return {"scene": scene, "marks": marks, "events": events(log, offset)}


def check(key, record):
    assert "error" not in record, record["error"]
    seen = record["events"]
    after = {m["name"]: m["after"] for m in record["marks"]}

    def focused(name):
        moves = [e["name"] for e in seen if e["type"] == "focus" and e["n"] <= after[name]]
        return moves[-1] if moves else None

    path = [focused(name) for name in ("initial", "a", "tab-1", "tab-2", "shift-tab")]
    assert path == ["first", "first", "second", "first", "second"], path
    assert not [e for e in seen if e["type"] == "focus" and e["name"].startswith("outside")], seen
    texts = [(e["name"], e["value"]) for e in seen if e["type"] == "text"]
    assert texts == [("first", "a")], texts


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output")
    for name in ("udid", "log", "socket", "idb-python"):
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
                print("FAIL", key, str(error)[:400])
        sys.exit(1 if failed else 0)
    records = {}
    for scene in CASES:
        try:
            records[scene] = replay(options, scene)
        except Exception as error:
            records[scene] = {"error": f"{type(error).__name__}: {error}"}
        output.write_text(json.dumps(records, indent=1) + "\n")
        print(scene, "recorded", records[scene].get("error", ""), flush=True)


if __name__ == "__main__":
    main()
