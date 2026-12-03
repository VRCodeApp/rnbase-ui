"""Exercise the public choice controls on a Stim-owned Android emulator."""

import argparse
import json
import os
from pathlib import Path
import subprocess
import sys


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("launch", type=Path)
    parser.add_argument("evidence", type=Path)
    parser.add_argument("--session", default="rnbase-field-radio-android")
    parser.add_argument("--reuse-session", action="store_true")
    args = parser.parse_args()
    launch = json.loads(args.launch.read_text())
    serial = launch["serial"]
    if not serial.startswith("emulator-"):
        raise ValueError("Pass a Stim Android emulator launch receipt")
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": launch["agentDevice"]["stateDir"]}
    args.evidence.mkdir()
    actions = args.evidence / "actions.ndjson"
    checkpoints = {}

    def log_action(action):
        with actions.open("a") as log:
            print(json.dumps(action), file=log)

    def run(command, use_agent=True):
        try:
            result = subprocess.run(command, env=env, capture_output=True, text=True, timeout=135)
        except subprocess.TimeoutExpired:
            log_action({"command": command, "error": "timed out"})
            raise
        payload = json.loads(result.stdout) if use_agent and result.stdout.startswith("{") else result.stdout
        log_action({"command": command, "status": result.returncode, "response": payload, "stderr": result.stderr})
        if result.returncode:
            raise RuntimeError(f"{' '.join(command)} failed: {payload}")
        return payload["data"] if use_agent else payload

    def agent(*command):
        return run([
            "agent-device", *command, "--platform", "android", "--serial", serial,
            "--session", args.session, "--json",
        ])

    def press(test_id):
        agent("press", f"id={test_id}", "--settle")

    def key(code):
        # The mobile agent-device keyboard command cannot send Tab or DPAD.
        run(["adb", "-s", serial, "shell", "input", "keyboard", "keyevent", code], use_agent=False)

    def capture(name, timeout="45000"):
        snapshot = agent("snapshot", "--timeout", timeout)
        prefixes = ("entry-", "field-", "radio-", "checkbox-", "mount-", "before", "after")
        relevant = {
            node["identifier"]: {key: node.get(key) for key in ("label", "focused", "selected", "checked")}
            for node in snapshot["nodes"]
            if (node.get("identifier") or "").startswith(prefixes)
        }
        checkpoints[name] = relevant
        (args.evidence / f"{name}.json").write_text(json.dumps(snapshot, indent=2) + "\n")
        (args.evidence / "checkpoints.json").write_text(json.dumps(checkpoints, indent=2) + "\n")
        ready = any(
            node.get("identifier") == "field-probe-ready" or node.get("label") == "Field radio native probe"
            for node in snapshot["nodes"]
        )
        print(name, relevant, flush=True)
        return relevant, ready

    opened = args.reuse_session
    try:
        if not opened:
            agent(
                "open", launch["bundleId"], "--foreground", "--no-test-ime", "--timeout", "120000",
                "--metro-host", launch.get("metroHost", "127.0.0.1"),
                "--metro-port", str(launch["metroPort"]),
            )
            opened = True
        try:
            _, ready = capture("initial", timeout="90000")
        except (RuntimeError, subprocess.TimeoutExpired):
            # A first tree can fail while the native app is still initializing.
            ready = False
        if not ready:
            agent("wait", "text", "Field radio native probe", "90000")
            _, ready = capture("ready")
            if not ready:
                raise RuntimeError("The ready Android snapshot does not contain the fixture marker")
        press("focus-label")
        capture("first-label-press")
        press("remove-a")
        capture("after-removing-first")
        press("focus-label")
        capture("replacement-label-press")

        press("show-radio")
        capture("radios-initial")
        press("focus-first")
        radios, _ = capture("first-radio-focus-request")
        for attempt in range(1, 9):
            if radios.get("radio-a", {}).get("focused"):
                break
            key("KEYCODE_TAB")
            radios, _ = capture(f"radio-tab-{attempt}")
        for name, code in [
            ("enter", "KEYCODE_ENTER"),
            ("space", "KEYCODE_SPACE"),
            ("down-1", "KEYCODE_DPAD_DOWN"),
            ("down-2", "KEYCODE_DPAD_DOWN"),
            ("down-3", "KEYCODE_DPAD_DOWN"),
            ("up", "KEYCODE_DPAD_UP"),
            ("right", "KEYCODE_DPAD_RIGHT"),
        ]:
            key(code)
            capture(f"radio-{name}")
        press("direction")
        key("KEYCODE_DPAD_LEFT")
        capture("radio-rtl-left")

        press("show-checkbox")
        capture("strict-checkbox-mount")
    finally:
        if opened:
            replay_failed = sys.exc_info()[0] is not None
            try:
                agent("close")
            except (RuntimeError, subprocess.TimeoutExpired):
                if not replay_failed:
                    raise


if __name__ == "__main__":
    main()
