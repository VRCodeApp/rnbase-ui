"""Measure stock iOS page and menu scrolling in the pinned Menubar arrangements."""

import json
import os
from pathlib import Path
import runpy
import subprocess
import time

HERE = Path(__file__).resolve().parent
SHARED = runpy.run_path(str(HERE.parents[1] / "trigger-disabled-ios/capture.py"))
DRIVER = SHARED["DRIVER"]

CASES = (
    ("wide", "File-trigger", "File"),
    ("wide", "bar-cutout", None),
    ("wide-kept", "File-trigger", None),
    ("wide-kept", "bar-cutout", None),
    ("narrow", "File-trigger", None),
    ("narrow", "bar-cutout", None),
    ("narrow-kept", "File-trigger", None),
    ("handoff", "Edit-trigger", "Edit"),
    ("handoff-kept", "bar-cutout", None),
    ("nonmodal", "File-trigger", None),
    ("nonmodal", "bar-cutout", None),
    ("closed", "File-trigger", None),
    ("closed", "bar-cutout", None),
)
CONTROL_CASES = (CASES[0], CASES[3], CASES[4], CASES[11])


def shutdown(device, state, udid):
    if state() == "Booted":
        # The injected observer is in a process relaunched outside the agent-device runner.
        try:
            device("close")
        finally:
            if state() == "Booted":
                subprocess.run(["xcrun", "simctl", "shutdown", udid], check=True, timeout=45)
    deadline = time.monotonic() + 30
    while state() != "Shutdown" and time.monotonic() < deadline:
        time.sleep(0.2)


def measure(args, device, records, trials):
    path = args.run / "native-state.json"
    path.unlink(missing_ok=True)
    environment = dict(os.environ,
                       SIMCTL_CHILD_DYLD_INSERT_LIBRARIES=str(args.run / "menubar-probe.dylib"),
                       SIMCTL_CHILD_RNBASE_MENUBAR_MATRIX_PROBE=str(path))
    subprocess.run(["xcrun", "simctl", "launch", "--terminate-running-process", args.udid, args.app_id],
                   env=environment, check=True, timeout=45)

    def state(timeout=12):
        after = time.time() + 0.22
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if path.is_file() and path.stat().st_mtime >= after:
                return json.loads(path.read_text())
            time.sleep(0.08)
        raise TimeoutError("No current UIKit page sample")

    def action(kind, target, before):
        view = before["views"][target]
        x, y, width, height = view["frame"]
        point = [round(x + width / 2), round(y + height / 2)]
        assert view["visible"], (target, view)
        assert target in [hit[0] for hit in view["hit"]], (target, view["hit"])
        mark = len(records())
        if kind == "pan":
            dispatch = device("gesture", "pan", *point, 0, -105, 700)
        else:
            dispatch = device("press", *point)
        time.sleep(0.58)
        after = state()
        assert after["trial"] == before["trial"]
        events = [item for item in records()[mark:] if str(item["value"].get("trial")) == before["trial"]]
        phases = [item["event"] for item in events if not item["event"].startswith("touch-")]
        print(before["trial"], kind, target, point, "page", after["views"]["page"]["offset"], phases, flush=True)
        return {"action": kind, "target": target, "point": point, "dispatch": dispatch,
                "events": events, "after": after}

    def menu_item(state, name):
        for index in range(12):
            key = f"{name}-item-{index}"
            item = state["views"].get(key)
            if item and item["visible"] and key in [node[0] for node in item["hit"]]:
                return key
        raise AssertionError(f"No visible {name} item at its measured center")

    state(timeout=45)
    plan = CONTROL_CASES if os.environ.get("RNBASE_MENUBAR_MATRIX_FAULT") == "1" else CASES
    for scenario, target, inside in plan:
        prior = state()
        # The wide modal owns outside presses. Close it before addressing the reset controls.
        for owner in ("File", "Edit"):
            if prior["views"].get(f"{owner}-popup", {}).get("visible"):
                prior = action("press", f"{owner}-trigger", prior)["after"]
                assert not prior["views"].get(f"{owner}-popup", {}).get("visible"), prior
        device("press", f"id=setup-{scenario}")
        before = state()
        assert before["trial"] != prior["trial"] and before["views"]["page"]["offset"] == 0, before
        case = {"scenario": scenario, "target": target, "before": before, "steps": []}
        trials.append(case)

        def drive(kind, destination):
            current = case["steps"][-1]["after"] if case["steps"] else before
            step = action(kind, destination, current)
            case["steps"].append(step)
            return step["after"]

        if scenario != "closed":
            opened = drive("press", "File-trigger")
            assert opened["views"]["File-popup"]["visible"], opened
        if scenario.startswith("handoff"):
            drive("pan", "Edit-trigger")
            changed = drive("press", "Edit-trigger")
            assert changed["views"]["Edit-popup"]["visible"], changed
        drive("pan", target)
        if inside:
            menu = drive("pan", f"{inside}-scroll")
            drive("press", menu_item(menu, inside))
        (args.run / "events.json").write_text(json.dumps(records(), indent=2) + "\n")


if __name__ == "__main__":
    args = DRIVER["arguments"](__doc__)
    with SHARED["preserve_preferences"](args.run, args.udid):
        DRIVER["capture"](
            args, HERE, ("menubar", "menu", "host"), "trial-marker", "MENUBAR_MATRIX_IOS ",
            lambda device, records, trials: measure(args, device, records, trials),
            open_timeout=240_000, open_flags=("--no-post-gesture-stabilization",),
            shutdown=lambda device, state: shutdown(device, state, args.udid),
        )
