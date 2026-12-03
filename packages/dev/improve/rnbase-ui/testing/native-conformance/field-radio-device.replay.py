"""Replay public Field, RadioGroup and Checkbox with Android input and AX observations."""

import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import time


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("metro", type=Path, help="Stim start --json receipt")
    parser.add_argument("evidence", type=Path)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--bundle-id", default="com.helloworld")
    parser.add_argument("--metro-host", default="10.0.2.2")
    parser.add_argument("--probe", choices=("field", "radio", "checkbox", "ids"),
                        help="Run one probe instead of the full replay")
    args = parser.parse_args()
    if not args.serial.startswith("emulator-"):
        parser.error("Use the serial of the owned Android emulator")
    metro = json.loads(args.metro.read_text())
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
    args.evidence.mkdir()
    summary = {"checkpoints": {}, "failed": []}
    output = args.evidence / "observations.json"
    nodes = {}
    state = {}

    def run(command, as_json=False):
        result = subprocess.run(command, env=env, capture_output=True, text=True, timeout=110)
        response = json.loads(result.stdout) if as_json and result.stdout.startswith("{") else result.stdout
        with (args.evidence / "actions.ndjson").open("a") as trace:
            print(json.dumps({
                "command": command, "status": result.returncode,
                "response": response, "stderr": result.stderr,
            }), file=trace)
        if result.returncode:
            raise RuntimeError(f"{command}: {response} {result.stderr}")
        return response["data"] if as_json else response

    def device(*command):
        return run([
            "agent-device", *map(str, command), "--platform", "android", "--serial", args.serial,
            "--session", "rnbase-field-radio-android", "--json",
        ], as_json=True)

    def key(*codes):
        # agent-device's keyboard command handles Return and IME operations.
        # Android input supplies the OS hardware-key path for Tab, Space, and DPAD.
        run(["adb", "-s", args.serial, "shell", "input", "keyboard", "keyevent", *codes])

    def persist():
        output.write_text(json.dumps(summary, indent=2) + "\n")

    def check(message, result):
        if not result:
            summary["failed"].append(message)
            print(f"FAILED: {message}", flush=True)
            persist()

    def capture(step, ready=None):
        nonlocal nodes, state
        deadline = time.monotonic() + 35
        while True:
            snapshot = device("snapshot", "--timeout", 30000)
            nodes = {node["identifier"]: node for node in snapshot["nodes"] if node.get("identifier")}
            if ready is None or ready in nodes:
                break
            if time.monotonic() >= deadline:
                raise AssertionError(f"{step}: no node {ready} in {list(nodes)}")
        state = {}
        for identifier, node in nodes.items():
            if identifier.endswith("-status"):
                state[identifier.removesuffix("-status")] = json.loads(
                    node.get("contentDescription") or node["label"]
                )
        summary["checkpoints"][step] = {
            "focused": [identifier for identifier, node in nodes.items() if node.get("focused")],
            "checked": [identifier for identifier, node in nodes.items() if node.get("checked") is True],
            "state": state,
        }
        if step == "field-mount":
            summary["checkpoints"][step]["mountError"] = (
                "mount-error" in nodes
                and any(node.get("label") == "Mount-time error" for node in snapshot["nodes"])
            )
        (args.evidence / f"{step}.json").write_text(json.dumps(snapshot, indent=2) + "\n")
        persist()
        print(f"{step}: {summary['checkpoints'][step]}", flush=True)

    def tap(identifier):
        device("press", f"id={identifier}", "--timeout", 30000)

    def focused(identifier):
        return nodes.get(identifier, {}).get("focused") is True

    def event_count(probe, event_prefix):
        return sum(event.startswith(event_prefix) for event in state[probe]["events"])

    def focus_radio():
        tap("focus-first")
        capture("radio-imperative")
        check("imperative radio focus reached Android", focused("radio-a"))
        if not focused("radio-a"):
            for _ in range(8):
                key("KEYCODE_TAB")
                capture("radio-tab-entry")
                if focused("radio-a"):
                    break
        check("radio A focused for physical key input", focused("radio-a"))

    def verify_field():
        capture("field-mount", ready="field-status")
        check("mount-time imperative error rendered", summary["checkpoints"]["field-mount"]["mountError"])
        check("initial Field control has explicit ID and label",
              state["entry-b"] == {"nativeID": "entry-b", "labelledBy": ["entry-label"]})
        tap("focus-label")
        capture("field-label-a")
        check("label focused A", focused("entry-a") and state["field"]["focused"])
        tap("entry-b")
        capture("field-sibling-b")
        check("physical touch moved Field focus to B", focused("entry-b") and state["field"]["focused"])
        check("blur validation received A once", event_count("field", "validate:a") == 1)
        tap("outside")
        capture("field-outside")
        check("Field outside focus validated B once and cleared focused",
              focused("outside") and not state["field"]["focused"]
              and event_count("field", "validate:b") == 1 and "field-error" in nodes)
        tap("remove-a")
        capture("field-a-removed")
        tap("focus-label")
        capture("field-label-b")
        check("replacement label action focused B", focused("entry-b") and "entry-a" not in nodes)
        tap("outside")
        capture("field-outside-before-id")
        tap("clear-field-id")
        capture("field-id-cleared")
        control_id = state["entry-b"].get("nativeID")
        check("Field generates a fresh ID and preserves its label after removing the explicit ID",
              control_id not in (None, "", "entry-b") and state["entry-b"]["labelledBy"] == ["entry-label"])
        tap("focus-label")
        capture("field-label-generated-id")
        check("label focused the generated-ID control", focused("entry-b"))

    def verify_radio():
        tap("show-radio")
        capture("radio-initial", ready="radio-status")
        focus_radio()
        key("KEYCODE_ENTER")
        capture("radio-enter")
        check("Android Enter activated radio A",
              state["radio"]["value"] == "a" and nodes["radio-a"].get("checked") is True)
        key("KEYCODE_DPAD_DOWN")
        capture("radio-sibling-b")
        check("physical DPAD delivered ArrowDown and selected the newly focused sibling",
              focused("radio-b") and state["radio"]["value"] == "b"
              and nodes["radio-b"].get("checked") is True
              and "down:a:ArrowDown" in state["radio"]["events"])
        check("radio focus stayed within Field without a validation",
              state["radio"]["focused"] and event_count("radio", "validate:") == 0)
        tap("outside")
        capture("radio-outside")
        check("radio exit cleared Field focused and validated selected value exactly once",
              focused("outside") and not state["radio"]["focused"]
              and event_count("radio", "validate:") == 1 and "validate:b" in state["radio"]["events"])
        tap("direction")
        capture("radio-rtl")
        tap("focus-first")
        capture("radio-rtl-refocus")
        key("KEYCODE_DPAD_LEFT")
        capture("radio-rtl-left")
        check("RTL left moved from A to B", focused("radio-b") and state["radio"]["value"] == "b"
              and "down:a:ArrowLeft" in state["radio"]["events"])

    def verify_checkbox():
        tap("show-checkbox")
        capture("checkbox-mount", ready="checkbox-status")
        check("StrictMode repeated mount focus request with one real focus transition and no blur",
              state["checkbox"] == {"focused": True, "events": ["request", "request", "focus:checkbox"]}
              and focused("mount-checkbox"))
        tap("outside")
        capture("checkbox-outside")
        check("checkbox focus cleared on physical exit", focused("outside") and not state["checkbox"]["focused"]
              and event_count("checkbox", "blur:checkbox") == 1)

    def verify_ids():
        tap("show-ids")
        capture("ids-initial", ready="ids-status")
        for native_button in (False, True):
            suffix = str(native_button).lower()
            check(f"{suffix}: Checkbox has explicit ID and label",
                  state["id-checkbox"] == {"nativeID": "explicit-choice", "labelledBy": ["choice-label"]})
            child_ids = [state[f"id-child-{name}"].get("nativeID") for name in ("a", "b")]
            check(f"{suffix}: grouped checkbox label and parent controls target the generated child IDs",
                  all(child_ids) and len(set(child_ids)) == 2
                  and state["id-child-a"].get("labelledBy") == ["option-label"]
                  and state["id-parent"].get("controls") == " ".join(child_ids))
            tap("option-label")
            capture(f"ids-option-focus-{suffix}")
            check(f"{suffix}: grouped label focused its checkbox", focused("id-child-a"))
            tap("clear-checkbox-id")
            capture(f"ids-cleared-{suffix}")
            generated = state["id-checkbox"].get("nativeID")
            check(f"{suffix}: removing Checkbox id preserves its label and generates a new ID",
                  generated not in (None, "", "explicit-choice")
                  and state["id-checkbox"].get("labelledBy") == ["choice-label"])
            tap("choice-label")
            capture(f"ids-label-focus-{suffix}")
            check(f"{suffix}: label focused the generated-ID checkbox", focused("id-checkbox"))
            tap("restore-checkbox-id")
            capture(f"ids-restored-{suffix}")
            check(f"{suffix}: explicit ID restored before keyed replacement",
                  state["id-checkbox"].get("nativeID") == "explicit-choice")
            tap("replace-checkbox")
            capture(f"ids-replaced-{suffix}")
            replacement = state["id-checkbox"].get("nativeID")
            check(f"{suffix}: keyed Checkbox has a distinct generated ID",
                  replacement not in (None, "", "explicit-choice", generated))
            tap("choice-label")
            capture(f"ids-replacement-focus-{suffix}")
            check(f"{suffix}: label focused keyed replacement", focused("id-checkbox"))
            if not native_button:
                tap("native-button")
                capture("ids-native-button")
    probes = {"field": verify_field, "radio": verify_radio, "checkbox": verify_checkbox, "ids": verify_ids}
    try:
        device("open", args.bundle_id, "--activity", ".MainActivity", "--relaunch",
               "--metro-host", args.metro_host, "--metro-port", metro["port"],
               "--foreground", "--no-test-ime", "--timeout", 90000)
        capture("ready", ready="field-status")
        for name in (args.probe,) if args.probe else probes:
            probes[name]()
    finally:
        replay_failed = sys.exc_info()[0] is not None
        try:
            device("close")
        except (RuntimeError, subprocess.TimeoutExpired):
            if not replay_failed:
                raise
    if summary["failed"]:
        raise AssertionError(f"{len(summary['failed'])} assertions failed. See {output}")


if __name__ == "__main__":
    main()
