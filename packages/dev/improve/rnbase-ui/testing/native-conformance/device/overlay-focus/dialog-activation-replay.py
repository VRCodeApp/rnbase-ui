"""Replay stock Android Enter and touch on the public Dialog trigger."""

import argparse
import json
import os
from pathlib import Path
import subprocess


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--bundle-id", required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--session", default="rnbase-dialog-activation")
    args = parser.parse_args()
    metro = json.loads(args.metro.read_text())
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
    args.evidence.mkdir()

    def run(command):
        result = subprocess.run(command, env=env, capture_output=True, text=True, timeout=135)
        with (args.evidence / "actions.ndjson").open("a") as log:
            print(json.dumps({"command": command, "status": result.returncode, "stdout": result.stdout, "stderr": result.stderr}), file=log)
        if result.returncode:
            raise RuntimeError(result.stdout + result.stderr)
        return result.stdout

    def device(*command):
        return json.loads(run([
            "agent-device", *command, "--platform", "android", "--serial", args.serial,
            "--session", args.session, "--json",
        ]))["data"]

    def key(code):
        # agent-device does not emit Android hardware Tab or Enter.
        run(["adb", "-s", args.serial, "shell", "input", "keyboard", "keyevent", code])

    def snapshot(name):
        data = device("snapshot", "--timeout", "40000")
        (args.evidence / f"{name}.json").write_text(json.dumps(data, indent=2) + "\n")
        for node in data["nodes"]:
            if node.get("bundleId") == args.bundle_id and node.get("focused") is True:
                return node.get("identifier")
        return None

    opened = False
    try:
        device(
            "open", args.bundle_id, "--no-test-ime", "--relaunch", "--foreground", "--timeout", "120000",
            "--metro-host", "10.0.2.2", "--metro-port", str(metro["port"]),
        )
        opened = True
        device("wait", "text", "Android Dialog initial focus evidence", "90000")
        for cycle, method in enumerate(("keyboard", "touch", "keyboard"), start=1):
            if method == "keyboard":
                for index in range(5):
                    if snapshot(f"{cycle}-before-{index}") == "dialog-open":
                        break
                    if index < 4:
                        key("KEYCODE_TAB")
                else:
                    raise RuntimeError("Stock Android Tab did not focus the Dialog trigger")
                key("KEYCODE_ENTER")
            else:
                device("press", "id=dialog-open", "--settle")
            device("wait", "id=dialog-popup", "45000")
            active = snapshot(f"{cycle}-{method}-open")
            print(json.dumps({"cycle": cycle, "method": method, "focused": active}), flush=True)
            device("press", "id=dialog-close", "--settle")
            device("wait", "absent", "id=dialog-popup", "45000")
            snapshot(f"{cycle}-{method}-closed")
    finally:
        if opened:
            device("close")


if __name__ == "__main__":
    main()
