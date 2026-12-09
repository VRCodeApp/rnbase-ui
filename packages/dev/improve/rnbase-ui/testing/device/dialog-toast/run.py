#!/usr/bin/env python3
"""Drive the Dialog and Toast fixture on an installed Android Fabric app.

run.py OUT.json [case-prefix...] --serial SERIAL --injector contact.jar
"""

import argparse
import importlib.util
import json
import pathlib
import sys
import time
from xml.etree import ElementTree

HERE = pathlib.Path(__file__).parent


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


sys.path.insert(0, str(HERE.parent / "drawer-contacts"))
device_run = load("drawer_run", HERE.parent / "drawer-contacts" / "run.py")
CASES = load("dialog_toast_cases", HERE / "cases.py").CASES
device_run.PREFIX = "DIALOG_TOAST "


def nodes(device):
    for _ in range(30):
        device_run.run(*device.adb, "shell", "rm", "-f", "/data/local/tmp/window.xml")
        device_run.run(
            *device.adb, "shell", "uiautomator", "dump", "/data/local/tmp/window.xml", check=False
        )
        xml = device_run.run(*device.adb, "shell", "cat", "/data/local/tmp/window.xml", check=False)
        if "<hierarchy" in xml:
            return list(ElementTree.fromstring(xml).iter("node"))
        time.sleep(1)
    raise RuntimeError("No accessibility dump")


def observe(device):
    found = device.nodes()
    # True when every focused node is the popup or one of its descendants.
    inside = [n for p in found if p.get("resource-id") == "popup" for n in p.iter("node")]
    focused = [n for n in found if n.get("focused") == "true"]
    return {
        "focusedInPopup": bool(focused) and all(n in inside for n in focused),
        "focused": [n.get("resource-id", "") for n in found if n.get("focused") == "true"],
        "focusedClasses": [n.get("class", "") for n in found if n.get("focused") == "true"],
        "present": sorted({n.get("resource-id", "") for n in found if n.get("resource-id", "")}),
    }


def replay(device, case):
    # An earlier case, or a busy emulator, can leave the notification shade over the app.
    device_run.run(*device.adb, "shell", "cmd", "statusbar", "collapse")
    default_focused = case["scene"].startswith(
        (
            "dialog-contents-trap",
            "dialog-remove",
            "dialog-scroll-trap",
            "floating-restore-removed",
            "floating-last-connected",
            "floating-use-focus",
        )
    )
    if default_focused:
        device.key("TAB")
        time.sleep(0.8)
    device.launch(case["scene"])
    device_run.wait_for(device, lambda e: e["type"] == "ready", f"{case['key']} ready")
    if not default_focused:
        device.contact("finger", [(0, 360, 760), (60, 360, 760)])
    time.sleep(4 if default_focused else 2.2)
    record = {
        "file": case["file"],
        "line": case["line"],
        "scene": case["scene"],
        "inputs": [],
        "marks": [],
    }
    ime = []
    blurred = False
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
            elif kind == "drag-to-point":
                x, y = device.center(step[1])
                end_x, end_y = step[2], step[3]
                device.contact(
                    "mouse",
                    [(0, x, y), (60, (x + end_x) / 2, (y + end_y) / 2), (120, end_x, end_y)],
                )
                record["inputs"].append(["mouse drag", step[1], [end_x, end_y]])
            elif kind == "drag-up-contact":
                contact_kind, target, dist = step[1], step[2], step[3]
                x, y = device.center(target)
                device.contact(
                    contact_kind,
                    [
                        (0, x, y),
                        (50, x, y - dist * 0.35),
                        (100, x, y - dist * 0.7),
                        (150, x, y - dist),
                        (190, x, y - dist),
                    ],
                )
                record["inputs"].append([f"{contact_kind} drag up", target, dist])
            elif kind in ("drag-up", "drag-up-if-present"):
                if kind == "drag-up-if-present" and not any(
                    node.get("resource-id") == step[1] for node in device.nodes()
                ):
                    record["inputs"].append(["missing", step[1]])
                    continue
                x, y = device.center(step[1])
                dist = step[2]
                device.contact(
                    "mouse",
                    [
                        (0, x, y),
                        (50, x, y - dist * 0.35),
                        (100, x, y - dist * 0.7),
                        (150, x, y - dist),
                        (190, x, y - dist),
                    ],
                )
                record["inputs"].append(["mouse drag up", step[1], dist])
            elif kind == "hover-over":
                x, y = device.center(step[1])
                pts = [(0, x - 10, y), (40, x + 10, y)]
                samples = [f"{t},{px * device.scale:.1f},{py * device.scale:.1f}" for t, px, py in pts]
                device_run.run(
                    *device.adb,
                    "shell",
                    f"CLASSPATH=/data/local/tmp/contact.jar app_process / Contact hover {' '.join(samples)}",
                )
                record["inputs"].append(["mouse hover", step[1]])
            elif kind == "hover":
                samples = []
                for offset, target, *button in step[1]:
                    x, y = device.center(target) if isinstance(target, str) else target
                    samples.append(
                        ",".join(
                            [str(offset), f"{x * device.scale:.1f}", f"{y * device.scale:.1f}", *button]
                        )
                    )
                device_run.run(
                    *device.adb,
                    "shell",
                    f"CLASSPATH=/data/local/tmp/contact.jar app_process / Contact hover {' '.join(samples)}",
                )
                record["inputs"].append(["mouse hover", [list(sample) for sample in step[1]]])
            elif kind in ("hover-minor", "hover-major"):
                x, y = device.center(step[1])
                delay_ms = step[2] if len(step) > 2 else 850
                dx, dy = (0.8, 0.0) if kind == "hover-minor" else (12.0, 12.0)
                pts = [(0, x, y), (delay_ms, x + dx, y + dy)]
                samples = [f"{t},{px * device.scale:.1f},{py * device.scale:.1f}" for t, px, py in pts]
                device_run.run(
                    *device.adb,
                    "shell",
                    f"CLASSPATH=/data/local/tmp/contact.jar app_process / Contact hover {' '.join(samples)}",
                )
                record["inputs"].append([f"mouse {kind}", step[1], delay_ms])
            elif kind == "hold-move-finger":
                x, y = device.center(step[1])
                dist = step[2]
                device.contact("finger", [(0, x, y), (500, x + dist, y), (950, x + dist, y)])
                record["inputs"].append(["finger hold move", step[1], dist])
            elif kind == "key":
                device.key(step[1])
                record["inputs"].append(["key", step[1]])
            elif kind == "keyboard-key":
                device_run.run(
                    *device.adb, "shell", "input", "keyboard", "keyevent", f"KEYCODE_{step[1]}"
                )
                record["inputs"].append(["keyboard key", step[1]])
            elif kind == "shift-tab":
                device_run.run(*device.adb, "shell", "input", "keycombination", "59", "61")
                record["inputs"].append(["key", "SHIFT+TAB"])
            elif kind == "tab-to":
                for count in range(1, 9):
                    device.key("TAB")
                    time.sleep(0.8)
                    if observe(device)["focused"] == [step[1]]:
                        break
                record["inputs"].append(["key", f"TAB x{count} to {step[1]}"])
            elif kind == "leave-window":
                device_run.run(*device.adb, "shell", "cmd", "statusbar", "expand-notifications")
                blurred = True
                time.sleep(1.5)
                device_run.run(*device.adb, "shell", "cmd", "statusbar", "collapse")
                blurred = False
                time.sleep(1.2)
                record["inputs"].append(["shell", "expand and collapse notification shade"])
            elif kind == "blur-window":
                device_run.run(*device.adb, "shell", "cmd", "statusbar", "expand-notifications")
                blurred = True
                record["inputs"].append(["shell", "expand notification shade"])
            elif kind == "focus-window":
                device_run.run(*device.adb, "shell", "cmd", "statusbar", "collapse")
                blurred = False
                record["inputs"].append(["shell", "collapse notification shade"])
            elif kind == "sleep":
                time.sleep(step[1])
                continue
            elif kind == "observe":
                events = device.events()
                record["marks"].append(
                    {"name": step[1], "after": events[-1]["n"] if events else 0, **observe(device)}
                )
                continue
            time.sleep(0.5)
        record["events"] = device.events()
    finally:
        if blurred:
            device_run.run(*device.adb, "shell", "cmd", "statusbar", "collapse", check=False)
            time.sleep(0.5)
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
        except Exception as error:
            records[case["key"]] = {"error": f"{type(error).__name__}: {error}"}
        output.write_text(json.dumps(records, indent=1) + "\n")
        print(case["key"], "recorded", records[case["key"]].get("error", ""), flush=True)


if __name__ == "__main__":
    main()
