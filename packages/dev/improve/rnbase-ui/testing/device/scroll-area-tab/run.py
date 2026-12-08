#!/usr/bin/env python3
"""Tab through an installed Android ScrollArea and record every focus stop.

run.py OUT.json --serial SERIAL --injector contact.jar
verify with: run.py OUT.json --check
"""

import argparse
import importlib.util
import json
import pathlib
import sys
import time

HERE = pathlib.Path(__file__).parent

CASES = {
    "late-content": ("src/scroll-area/root/ScrollAreaRoot.test.tsx", 561),
    "tab-index": ("src/scroll-area/viewport/ScrollAreaViewport.test.tsx", 23),
}


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def driver():
    sys.path.insert(0, str(HERE.parent / "drawer-contacts"))
    module = load("drawer_run", HERE.parent / "drawer-contacts" / "run.py")
    module.PREFIX = "SCROLL_AREA_TAB "
    return module


def stop(device):
    """The one focused node: a button by its test id, or the stock scroll view by class."""
    focused = [n for n in device.nodes() if n.get("focused") == "true"]
    if not focused:
        return None
    name = focused[-1].get("class", "").rsplit(".", 1)[-1]
    return name if "ScrollView" in name else focused[-1].get("resource-id", "")


def tabs(device, total):
    stops = []
    for _ in range(total):
        device.key("TAB")
        time.sleep(0.6)
        stops.append(stop(device))
    return stops


def replay(module, device, key):
    # A key pressed before launch leaves touch mode, so the app starts keyboard driven.
    device.key("TAB")
    time.sleep(0.8)
    device.launch(key)
    module.wait_for(device, lambda e: e["type"] == "ready", f"{key} ready")
    module.wait_for(device, lambda e: e["type"] == "layout", f"{key} layout")
    time.sleep(2)
    file, line = CASES[key]
    record = {"file": file, "line": line, "scene": key, "initial": stop(device)}
    record["empty"] = tabs(device, 6)
    if key == "late-content":
        for _ in range(8):
            if stop(device) == "show":
                break
            device.key("TAB")
            time.sleep(0.6)
        assert stop(device) == "show", stop(device)
        device.key("ENTER")
        module.wait_for(device, lambda e: e["type"] == "show", "content mounted")
        time.sleep(1.5)
        record["overflowing"] = tabs(device, 8)
    record["events"] = device.events()
    return record


def check(key, record):
    assert "error" not in record, record["error"]
    empty = set(record["empty"])
    axes = [e["axes"] for e in record["events"] if e["type"] == "overflow"]
    if key == "late-content":
        # tabindex -1 while there is nothing to scroll, tabindex 0 once there is.
        assert empty == {"before", "show"}, record["empty"]
        assert axes[0] == "false,false" and axes[-1] == "true,true", axes
        overflowing = record["overflowing"]
        assert {"before", "show"} < set(overflowing), overflowing
        assert any(name and "ScrollView" in name for name in overflowing), overflowing
    else:
        assert {"before", "show"} < empty, record["empty"]
        assert any(name and "ScrollView" in name for name in empty), record["empty"]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output")
    parser.add_argument("--serial")
    parser.add_argument("--injector")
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
                print("FAIL", key, error)
        sys.exit(1 if failed else 0)
    module = driver()
    device = module.Android(options.serial, options.injector)
    records = {}
    for key in CASES:
        try:
            records[key] = replay(module, device, key)
        except Exception as error:
            records[key] = {"error": f"{type(error).__name__}: {error}"}
        output.write_text(json.dumps(records, indent=1) + "\n")
        print(key, "recorded", records[key].get("error", ""), flush=True)


if __name__ == "__main__":
    main()
