"""Observe the actual Android input-focus owner on the pinned short Dialog sequence."""

import argparse
import json
import os
from pathlib import Path
import subprocess


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--bundle-id", default="com.helloworld")
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--session", default="rnbase-dialog-scroll-trap")
    parser.add_argument("--no-relaunch", action="store_true",
                        help="Skip the forced close when the retained app is already stopped.")
    parser.add_argument("--expect-contained", action="store_true")
    args = parser.parse_args()
    if not args.serial.startswith("emulator-"):
        parser.error("Pass the assigned Android emulator serial.")

    metro = json.loads(args.metro.read_text())
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
    args.evidence.mkdir()
    checkpoints = []

    def run(command):
        result = subprocess.run(command, env=env, capture_output=True, text=True, timeout=135)
        output = json.loads(result.stdout) if result.stdout.startswith("{") else result.stdout
        with (args.evidence / "actions.ndjson").open("a") as log:
            print(json.dumps({"command": command, "exit": result.returncode, "output": output,
                              "stderr": result.stderr}), file=log)
        if result.returncode:
            raise RuntimeError(f"{' '.join(command)} exited {result.returncode}")
        return output

    def agent(*command):
        return run(["agent-device", *command, "--platform", "android", "--serial", args.serial,
                    "--session", args.session, "--json"])["data"]

    def capture(name):
        snapshot = agent("snapshot", "--timeout", "45000")
        (args.evidence / f"{name}.json").write_text(json.dumps(snapshot, indent=2) + "\n")
        nodes = {node["index"]: node for node in snapshot["nodes"]}
        app = [node for node in nodes.values() if node.get("bundleId") == args.bundle_id]
        popup = next(node for node in app if node.get("identifier") == "dialog-popup")

        def inside(node):
            while node is not None:
                if node["index"] == popup["index"]:
                    return True
                node = nodes.get(node.get("parentIndex"))
            return False

        focused = [{
            "identifier": node.get("identifier"),
            "label": node.get("label"),
            "type": node.get("type"),
            "inside": inside(node),
        } for node in app if node.get("focused") is True]
        outside_focused = any(row["identifier"] in {"outside-before", "outside-after"} for row in focused)
        checkpoint = {"name": name, "focused": focused, "outsideFocused": outside_focused,
                      "contained": bool(focused) and all(row["inside"] for row in focused)}
        checkpoints.append(checkpoint)
        print(json.dumps(checkpoint), flush=True)

    opened = False
    try:
        relaunch = [] if args.no_relaunch else ["--relaunch"]
        agent("open", args.bundle_id, "--foreground", *relaunch, "--no-test-ime",
              "--metro-host", "10.0.2.2", "--metro-port", str(metro["port"]),
              "--timeout", "120000")
        opened = True
        agent("wait", "text", "Non-scrollable content", "90000")
        capture("initial")
        for name, keys in [
            ("forward-1", ["keyevent", "KEYCODE_TAB"]),
            ("forward-2", ["keyevent", "KEYCODE_TAB"]),
            ("reverse-1", ["keycombination", "KEYCODE_SHIFT_LEFT", "KEYCODE_TAB"]),
        ]:
            # agent-device's Android keyboard commands have no hardware Tab transport.
            run(["adb", "-s", args.serial, "shell", "input", "keyboard", *keys])
            capture(name)
    finally:
        try:
            if opened:
                agent("close")
        finally:
            (args.evidence / "checkpoints.json").write_text(json.dumps(checkpoints, indent=2) + "\n")

    if args.expect_contained and not all(row["contained"] and not row["outsideFocused"] for row in checkpoints):
        raise SystemExit("At least one checkpoint lacks an observed native focus target inside the popup.")


if __name__ == "__main__":
    main()
