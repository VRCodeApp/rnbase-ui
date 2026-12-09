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

WHEEL_CASES = {
    "wheel-clamp-ltr": ("src/scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx", 789),
    "wheel-clamp-vertical": ("src/scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx", 825),
    "wheel-zero-delta": ("src/scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx", 856),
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


def wheel_replay(module, device, key):
    horizontal = key == "wheel-clamp-ltr"
    start_axis = "HSCROLL,-1" if horizontal else "VSCROLL,1"
    end_axis = "HSCROLL,1" if horizontal else "VSCROLL,-1"
    device.launch(key)
    module.wait_for(device, lambda e: e["type"] == "ready", f"{key} ready")
    module.wait_for(device, lambda e: e["type"] == "layout", f"{key} layout")
    time.sleep(0.5)

    def tap(rid):
        x, y = device.center(rid)
        module.run(*device.adb, "shell", "input", "touchscreen", "tap", str(round(x * device.scale)), str(round(y * device.scale)))
        time.sleep(0.5)

    def wheel(axis):
        x, y = device.center("scrollbar")
        px, py = round(x * device.scale), round(y * device.scale)
        module.run(*device.adb, "shell", "input", "mouse", "scroll", str(px), str(py), "--axis", axis)
        time.sleep(0.6)

    def read_status():
        node = next(n for n in device.nodes() if n.get("resource-id") == "status")
        parts = dict(item.split("=") for item in node.get("text", "").split())
        return {k: int(v) for k, v in parts.items()}

    tap("init-edge")
    s0 = read_status()
    file, line = WHEEL_CASES[key]
    if key == "wheel-zero-delta":
        wheel("VSCROLL,0")
        s_zero = read_status()
        after_zero = (device.events() or [{"n": 0}])[-1]["n"]
        wheel("VSCROLL,-1")
        s_tick = read_status()
        return {
            "file": file,
            "line": line,
            "scene": key,
            "afterZero": after_zero,
            "states": {"init": s0, "afterZero": s_zero, "afterTick": s_tick},
            "events": device.events(),
        }
    wheel(start_axis)
    s_start = read_status()
    tap("near-end")
    s_near = read_status()
    wheel(end_axis)
    s_clamp = read_status()
    wheel(end_axis)
    s_chain = read_status()

    return {
        "file": file,
        "line": line,
        "scene": key,
        "states": {
            "init": s0,
            "afterStartEdge": s_start,
            "nearEnd": s_near,
            "afterEndEdge": s_clamp,
            "afterChainEnd": s_chain,
        },
        "events": device.events(),
    }


def replay(module, device, key):
    if key in WHEEL_CASES:
        return wheel_replay(module, device, key)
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
    if key in WHEEL_CASES:
        st = record["states"]
        if key == "wheel-zero-delta":
            events = record["events"]
            after_zero = record["afterZero"]
            assert st["init"]["child"] == 400 and st["init"]["ancestor"] == 100, st
            assert st["afterZero"] == st["init"], st
            early_scroll = [e for e in events if e["type"] == "scrolling" and e["value"] and e["n"] <= after_zero]
            assert not early_scroll, early_scroll
            assert st["afterTick"]["child"] > 400 and st["afterTick"]["ancestor"] == 100, st
            late_scroll = [e for e in events if e["type"] == "scrolling" and e["value"] and e["n"] > after_zero]
            assert late_scroll, events
            return
        # Clamps at start (0) while ancestor scrolls backward from 100.
        assert st["init"]["child"] == 0 and st["init"]["ancestor"] == 100, st
        assert st["afterStartEdge"]["child"] == 0 and st["afterStartEdge"]["ancestor"] < 100, st
        # From 790, clamps child at 800 without chaining to ancestor.
        assert st["nearEnd"]["child"] == 790, st
        assert st["afterEndEdge"]["child"] == 800, st
        assert st["afterEndEdge"]["ancestor"] == st["nearEnd"]["ancestor"], st
        # At 800, another outward tick stays clamped at 800 and chains to ancestor.
        assert st["afterChainEnd"]["child"] == 800, st
        assert st["afterChainEnd"]["ancestor"] > st["afterEndEdge"]["ancestor"], st
        return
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
    parser.add_argument("--wheel", action="store_true")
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
    selected = WHEEL_CASES if options.wheel else CASES
    for key in selected:
        try:
            records[key] = replay(module, device, key)
        except Exception as error:
            records[key] = {"error": f"{type(error).__name__}: {error}"}
        output.write_text(json.dumps(records, indent=1) + "\n")
        print(key, "recorded", records[key].get("error", ""), flush=True)


if __name__ == "__main__":
    main()
