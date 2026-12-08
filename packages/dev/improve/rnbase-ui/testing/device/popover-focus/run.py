#!/usr/bin/env python3
"""Drive the Popover fixture on an installed Android Fabric app and record what it reported.

run.py OUT.json [case...] --serial SERIAL --injector contact.jar

The device plumbing and the input injector come from ../drawer-contacts.
"""

import argparse
import importlib.util
import json
import pathlib
import time
from xml.etree import ElementTree

HERE = pathlib.Path(__file__).parent


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


import sys  # noqa: E402

sys.path.insert(0, str(HERE.parent / "drawer-contacts"))
device_run = load("drawer_run", HERE.parent / "drawer-contacts" / "run.py")
CASES = load("popover_cases", HERE / "cases.py").CASES
device_run.PREFIX = "POPOVER_FOCUS "


def nodes(device):
    """A fresh accessibility dump. A failed dump must not be answered from the previous file."""
    for _ in range(30):
        device_run.run(*device.adb, "shell", "rm", "-f", "/data/local/tmp/window.xml")
        device_run.run(*device.adb, "shell", "uiautomator", "dump", "/data/local/tmp/window.xml", check=False)
        xml = device_run.run(*device.adb, "shell", "cat", "/data/local/tmp/window.xml", check=False)
        if "<hierarchy" in xml:
            return list(ElementTree.fromstring(xml).iter("node"))
        time.sleep(1)
    raise RuntimeError("No accessibility dump")


def observe(device):
    """The focused test ids and every test id that Android's accessibility tree holds."""
    found = device.nodes()
    return {
        "focused": [n.get("resource-id", "") for n in found if n.get("focused") == "true"],
        "present": sorted({n.get("resource-id", "") for n in found if n.get("resource-id", "")}),
    }


def replay(device, case):
    # These scenes focus a button by default, so they start outside touch mode and without the tap.
    default_focused = case["scene"].startswith(("hidden-button", "pointer-removal"))
    if default_focused:
        # A button takes default focus only outside touch mode, which any earlier contact entered.
        # A navigation key leaves it before the app starts.
        device.key("TAB")
        time.sleep(1)
    device.launch(case["scene"])
    device_run.wait_for(device, lambda e: e["type"] == "ready", f"{case['key']} ready")
    if not default_focused:
        device.contact("finger", [(0, 360, 760), (60, 360, 760)])
    time.sleep(5 if default_focused else 3)
    record = {"file": case["file"], "line": case["line"], "scene": case["scene"], "inputs": [], "marks": []}
    ime = []
    try:
        for step in case["steps"]:
            kind = step[0]
            if kind == "without-ime":
                ime = device.disable_ime()
                record["disabledInputMethods"] = ime
            elif kind in ("press", "contact"):
                x, y = device.center(step[2]) if kind == "press" else step[2:4]
                device.contact(step[1], [(0, x, y), (60, x, y)])
                record["inputs"].append([step[1], step[2] if kind == "press" else [x, y]])
            elif kind == "key":
                device.key(step[1])
                record["inputs"].append(["key", step[1]])
            elif kind == "keyboard-key":
                # `input keyevent` sends no source. A hover popup listens for keys from a keyboard.
                device_run.run(*device.adb, "shell", "input", "keyboard", "keyevent", f"KEYCODE_{step[1]}")
                record["inputs"].append(["keyboard key", step[1]])
            elif kind == "hover":
                # (offset ms, test id or point[, "d" or "u"]), all resolved before the first sample.
                samples = []
                for offset, target, *button in step[1]:
                    x, y = device.center(target) if isinstance(target, str) else target
                    samples.append(",".join([str(offset), f"{x * device.scale:.1f}", f"{y * device.scale:.1f}", *button]))
                device_run.run(*device.adb, "shell",
                               f"CLASSPATH=/data/local/tmp/contact.jar app_process / Contact hover {' '.join(samples)}")
                record["inputs"].append(["mouse hover", [list(sample) for sample in step[1]]])
            elif kind == "drag":
                (x, y), (end_x, end_y) = device.center(step[1]), device.center(step[2])
                device.contact("mouse", [(0, x, y), (60, (x + end_x) / 2, (y + end_y) / 2), (120, end_x, end_y)])
                record["inputs"].append(["mouse drag", step[1], step[2]])
            elif kind == "a11y-click":
                # The accessibility service's click, which sends no pointer events.
                device.accessibility_click(step[1])
                record["inputs"].append(["accessibility click", step[1]])
            elif kind == "shift-tab":
                device_run.run(*device.adb, "shell", "input", "keycombination", "59", "61")
                record["inputs"].append(["key", "SHIFT+TAB"])
            elif kind == "hold":
                # A long contact, so the app can report what happened before the release.
                x, y = device.center(step[2])
                device.contact(step[1], [(0, x, y), (1500, x, y)])
                record["inputs"].append([step[1], "hold " + step[2]])
            elif kind == "tab-to":
                for count in range(1, 7):
                    device.key("TAB")
                    time.sleep(1.2)
                    if observe(device)["focused"] == [step[1]]:
                        break
                record["inputs"].append(["key", f"TAB x{count} to {step[1]}"])
            elif kind == "leave-window":
                device_run.run(*device.adb, "shell", "cmd", "statusbar", "expand-notifications")
                time.sleep(2.5)
                device_run.run(*device.adb, "shell", "cmd", "statusbar", "collapse")
                time.sleep(2.5)
                record["inputs"].append(["shell", "expand and collapse the notification shade"])
            elif kind == "wait":
                time.sleep(step[1])
            else:
                events = device.events()
                record["marks"].append({"name": step[1], "after": events[-1]["n"], **observe(device)})
                continue
            time.sleep(1.2)
        record["events"] = device.events()
    finally:
        if ime:
            device.restore_ime(ime)
    return record


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output")
    parser.add_argument("cases", nargs="*")
    parser.add_argument("--serial", required=True)
    parser.add_argument("--injector", required=True)
    options = parser.parse_args()
    device = device_run.Android(options.serial, options.injector)
    device.nodes = lambda: nodes(device)
    output = pathlib.Path(options.output)
    records = json.loads(output.read_text()) if output.exists() else {}
    for case in CASES:
        if options.cases and not any(case["key"].startswith(prefix) for prefix in options.cases):
            continue
        try:
            records[case["key"]] = replay(device, case)
        except Exception as error:  # A broken control may never show the node a step needs.
            records[case["key"]] = {"error": f"{type(error).__name__}: {error}"}
        output.write_text(json.dumps(records, indent=1) + "\n")
        print(case["key"], "recorded", records[case["key"]].get("error", ""), flush=True)


if __name__ == "__main__":
    main()
