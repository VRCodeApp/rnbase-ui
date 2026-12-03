"""Replay all pinned Menu Tab rows on a handed-off stock Android emulator."""

import argparse
import json
import os
from pathlib import Path
import subprocess
import time
import urllib.request


CASES = json.loads(Path(__file__).with_name("cases.json").read_text())
CASE_IDS = [case["id"] for case in CASES]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--events", type=Path, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--bundle-id", default="com.helloworld")
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--session", default="rn-menu-tab")
    parser.add_argument("--reuse-session", action="store_true")
    parser.add_argument("--leave-open", action="store_true")
    parser.add_argument("--mouse-open", action="store_true",
                        help="Use Android's stock mouse transport to activate the initial Menu trigger.")
    parser.add_argument("--probe-underlay", action="store_true",
                        help="After a failed forward Tab, separately focus the stock outside input.")
    parser.add_argument("--require-original", action="store_true",
                        help="Return failure if any stock snapshot expectation is absent or unreadable.")
    parser.add_argument("--case", choices=[
        "control", "control-input", "canceled-control", *CASE_IDS,
    ], action="append")
    options = parser.parse_args()
    if not options.serial.startswith("emulator-"):
        parser.error("Pass the exclusive Android emulator serial.")

    metro = json.loads(options.metro.read_text())
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
    origin = f"http://127.0.0.1:{metro['port']}/_rnbase/menu-tab/"
    options.evidence.mkdir()
    actions = options.evidence / "actions.ndjson"
    sequence = int(time.time() * 1000)
    case_id = "control"
    previous_event = 0
    failures = []

    def append(path, payload):
        with path.open("a") as log:
            print(json.dumps(payload), file=log)

    def run(command, timeout=125, required=True):
        try:
            result = subprocess.run(command, env=env, capture_output=True, text=True, timeout=timeout)
        except subprocess.TimeoutExpired:
            append(actions, {"command": command, "timeout": timeout})
            if required:
                raise
            return {}
        payload = json.loads(result.stdout) if result.stdout.startswith("{") else result.stdout
        append(actions, {
            "command": command, "status": result.returncode, "output": payload, "stderr": result.stderr,
        })
        if result.returncode and required:
            raise RuntimeError(f"{' '.join(command)} failed: {payload}")
        return payload

    def agent(*command, required=True):
        result = run([
            "agent-device", *command, "--platform", "android", "--serial", options.serial,
            "--session", options.session, "--json",
        ], required=required)
        return result.get("data", {}) if isinstance(result, dict) else {}

    def records():
        if not options.events.is_file():
            return []
        with options.events.open() as source:
            lines = source.read().splitlines()
        events = []
        for line in lines:
            try:
                events.append(json.loads(line))
            except json.JSONDecodeError:
                # Metro can append a record while this file is being read.
                continue
        return sorted(events, key=lambda item: item["seq"])

    def wait_event(predicate, timeout=12):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            for event in reversed(records()):
                if predicate(event):
                    return event
            time.sleep(0.1)
        return None

    def operator(action, value):
        nonlocal sequence
        sequence += 1
        command = {"sequence": sequence, "action": action, "value": value}
        append(actions, {"operator": command})
        url = urllib.request.Request(origin + "command", data=json.dumps(command).encode(), method="POST")
        with urllib.request.urlopen(url, timeout=4):
            pass
        if action == "case":
            if not wait_event(lambda item: item["event"] == "fixture-ready" and item.get("detail") == sequence):
                raise RuntimeError(f"No committed route for {value}")
        elif not wait_event(lambda item: item["event"] == "operator" and item["detail"]["sequence"] == sequence):
            raise RuntimeError(f"No acknowledged {action} for {value}")

    def capture(checkpoint, *, focus=None, visible=(), absent=(), changes=None):
        nonlocal previous_event
        snapshot = agent("snapshot", "--timeout", "22000", required=False)
        nodes = [node for node in snapshot.get("nodes", []) if node.get("bundleId") == options.bundle_id]
        ids = {node["identifier"] for node in nodes if node.get("identifier")}
        focused = {node.get("identifier") or node.get("label") for node in nodes if node.get("focused") is True}
        current = [item for item in records() if item["case"] == case_id]
        new = [item for item in current if item["seq"] > previous_event]
        if new:
            previous_event = new[-1]["seq"]
        observed_changes = [
            (event["event"], event["detail"]["reason"], event["detail"].get("canceled", False))
            for event in new if event["event"].endswith("-change") and not event["detail"]["open"]
        ]
        event_focus = None
        for event in current:
            if event["event"] == "focus":
                event_focus = event.get("detail")
            if event["event"] == "blur" and event_focus == event.get("detail"):
                event_focus = None
        summary = {
            "case": case_id, "step": checkpoint,
            "focus": sorted(item for item in focused if item), "lastDirectFocus": event_focus,
            "snapshotReadable": bool(nodes),
            "visible": sorted(ids), "events": new,
            "checks": {
                "focus": (focus in focused if nodes else None) if focus else None,
                "focusInTrace": (event_focus == focus) if focus else None,
                "visible": {id: (id in ids if nodes else None) for id in visible},
                "absent": {id: (id not in ids if nodes else None) for id in absent},
                "changes": observed_changes == changes if changes is not None else None,
            },
        }
        checks = summary["checks"]
        expected = [*checks["visible"].values(), *checks["absent"].values()]
        if focus:
            expected.extend([checks["focus"], checks["focusInTrace"]])
        if changes is not None:
            expected.append(checks["changes"])
        if any(value is not True for value in expected):
            failures.append((case_id, checkpoint))
        path = options.evidence / f"{case_id}-{checkpoint}.json"
        path.write_text(json.dumps(snapshot, indent=2) + "\n")
        append(options.evidence / "checkpoints.ndjson", summary)
        print(json.dumps(summary), flush=True)
        return summary

    def press(id):
        agent("press", f"id={id}", "--settle", "--timeout", "2500")

    def open_menu():
        if not options.mouse_open:
            press("trigger")
            return
        snapshot = agent("snapshot", "--timeout", "22000")
        matches = [node for node in snapshot["nodes"] if node.get("identifier") == "trigger"]
        if len(matches) != 1:
            raise RuntimeError("Expected exactly one stock Menu trigger for the mouse transport")
        rect = matches[0]["rect"]
        x = round(rect["x"] + rect["width"] / 2)
        y = round(rect["y"] + rect["height"] / 2)
        run(["adb", "-s", options.serial, "shell", "input", "mouse", "tap", str(x), str(y)])

    def key(*codes):
        # The agent-device Android keyboard commands cover Return and dismissal, not Tab chords.
        transport = "keycombination" if len(codes) > 1 else "keyevent"
        run(["adb", "-s", options.serial, "shell", "input", "keyboard", transport, *codes])

    def tab(back=False):
        key(*(("KEYCODE_SHIFT_LEFT", "KEYCODE_TAB") if back else ("KEYCODE_TAB",)))

    def replay():
        if case_id.startswith("control"):
            press("before")
            capture("focused-before", focus="before")
            tab()
            capture("tab-middle", focus="middle")
            tab()
            capture("tab-after", focus="after")
            tab(back=True)
            capture("shift-tab-middle", focus="middle")
            tab(back=True)
            capture("shift-tab-before", focus="before")
            return
        if case_id == "canceled-control":
            capture("default-item", focus="item-1", visible=("menu",))
            operator("focus", "after")
            capture("cancel-stock-underlay", focus="item-1", visible=("menu",),
                    changes=[("menu-change", "focus-out", True)])
            return
        if case_id == "kept":
            operator("focus", "trigger")
            capture("trigger-before-enter", focus="trigger")
            key("KEYCODE_ENTER")
            capture("item-after-enter", focus="item-1", visible=("menu",))
            tab()
            capture("tab-out", focus="after")
            operator("close", "menu")
            capture("actions-closed", focus="after", absent=("menu",))
            tab(back=True)
            capture("closed-reverse", focus="trigger", absent=("item-1",))
            return
        if case_id == "canceled":
            capture("default-open", focus="menu", visible=("menu",))
            tab(back=True)
            capture("canceled-exit", focus="menu", visible=("menu",),
                    changes=[("menu-change", "focus-out", True)])
            return

        open_menu()
        focus_public_popup = case_id == "ignored" or case_id.startswith("trigger-")
        capture("open", focus="menu" if focus_public_popup else None, visible=("menu",), absent=("submenu",))
        if case_id == "ignored":
            tab(back=True)
            capture("ignored-exit", focus="trigger", visible=("menu",),
                    changes=[("menu-change", "focus-out", False)])
            key("KEYCODE_DPAD_DOWN")
            capture("item-after-arrow", focus="item-1", visible=("menu",))
            key("KEYCODE_ESCAPE")
            capture("escape-closed", focus="trigger", absent=("menu",),
                    changes=[("menu-change", "escape-key", False)])
        elif case_id.startswith("trigger-"):
            operator("focus", "trigger")
            capture("refocused-trigger", focus="trigger", visible=("menu",), changes=[])
            tab(back=True)
            capture("tab-out", focus="before", absent=("menu",),
                    changes=[("menu-change", "focus-out", False)])
        elif case_id.startswith("dialog-"):
            press("dialog-trigger")
            capture("dialog-open", visible=("menu", "dialog-popup"))
            operator("focus", "dialog-button")
            initial = capture("dialog-button", focus="dialog-button", visible=("dialog-popup",))
            if not initial["checks"]["focus"]:
                tab()
                forward = capture("dialog-button-setup-forward", visible=("menu", "dialog-popup"))
                if "dialog-button" not in forward["focus"]:
                    tab(back=True)
                capture("dialog-button-keyboard-setup", focus="dialog-button", visible=("dialog-popup",))
            tab(back=True)
            capture("dialog-tab", visible=("menu", "dialog-popup"), changes=[])
        elif case_id.startswith("nested-"):
            # A native touch press is the available submenu opener on this emulator transport.
            press("submenu-trigger")
            capture("submenu-open", visible=("submenu",))
            operator("focus", "item-4_1")
            capture("submenu-item", focus="item-4_1", visible=("submenu",))
            tab(back=True)
            capture("submenu-tab", focus="submenu-trigger", visible=("menu",), absent=("submenu",))
        else:
            operator("focus", "item-1")
            capture("focused-first-item", focus="item-1", visible=("menu",))
            backwards = case_id.startswith("reverse-")
            tab(back=backwards)
            outcome = capture("tab-out", focus="trigger" if backwards else "after", absent=("menu",))
            if not backwards and options.probe_underlay and outcome["checks"]["absent"]["menu"] is False:
                operator("focus", "after")
                capture("stock-underlay-control", focus="after", absent=("menu",),
                        changes=[("menu-change", "focus-out", False)])

    opened = options.reuse_session
    try:
        if not opened:
            agent("open", options.bundle_id, "--foreground", "--no-test-ime", "--timeout", "115000",
                  "--metro-host", "10.0.2.2", "--metro-port", str(metro["port"]))
            opened = True
        if not wait_event(lambda item: item["event"] == "fixture-ready", timeout=45):
            raise RuntimeError("Android never committed the fixture")
        for case_id in options.case or ["control", "control-input", *CASE_IDS]:
            try:
                operator("case", case_id)
                replay()
            except (RuntimeError, OSError, subprocess.TimeoutExpired) as error:
                failures.append((case_id, "transport"))
                append(options.evidence / "errors.ndjson", {"case": case_id, "error": str(error)})
                print(f"{case_id}: {error}", flush=True)
    finally:
        if opened and not options.leave_open:
            agent("close", required=False)
    return 1 if options.require_original and failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
