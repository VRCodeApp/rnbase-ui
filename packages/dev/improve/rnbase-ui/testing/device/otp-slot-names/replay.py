import argparse
import json
import os
from pathlib import Path
import subprocess


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("variant", choices=("baseline", "candidate"))
    parser.add_argument("--metro", required=True, type=Path)
    parser.add_argument("--udid", required=True)
    parser.add_argument("--bundle-id", required=True)
    parser.add_argument("--evidence", required=True, type=Path)
    parser.add_argument("--already-open", action="store_true")
    args = parser.parse_args()
    args.evidence.mkdir(parents=True, exist_ok=True)
    metro = json.loads(args.metro.read_text())
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}

    def device(*command):
        result = subprocess.run([
            "agent-device", *command, "--platform", "ios", "--udid", args.udid,
            "--session", f"otp-slot-names-{args.variant}", "--json",
        ], env=env, check=True, capture_output=True, text=True)
        data = json.loads(result.stdout)
        assert data["success"], data
        return data

    if not args.already_open:
        launch = device(
            "open", args.bundle_id, "--metro-port", str(metro["port"]), "--foreground",
            "--relaunch", "--launch-console", str(args.evidence / "console.log"),
        )
        (args.evidence / "open.json").write_text(json.dumps(launch, indent=2) + "\n")

    cases = {
        "Shared": ["Verification code"] * 6,
        "Competing": ["Verification code", "Character 2 of 6", "Native third digit"]
        + ["Verification code"] * 3,
        "Renamed": ["Recovery code", "Changed second override", "Native third digit"]
        + ["Recovery code"] * 3,
        "Label removed": ["", "Changed second override", "Native third digit", "", "", ""],
        "Label restored": ["Sign-in code"] * 6,
        "Direct first label": ["Native first digit"] + ["Sign-in code"] * 5,
    }
    if args.variant == "baseline":
        cases.update({
            "Shared": ["Verification code"] + [""] * 5,
            "Competing": ["Verification code", "Character 2 of 6", "Native third digit", "", "", ""],
            "Renamed": ["Recovery code", "Changed second override", "Native third digit", "", "", ""],
            "Label restored": ["Sign-in code"] + [""] * 5,
            "Direct first label": ["Native first digit"] + [""] * 5,
        })

    observations = {}
    for index, (phase, expected) in enumerate(cases.items()):
        if index:
            device("press", "id=next-case", "--settle")
        device("wait", "text", phase)
        snapshot = device("snapshot")["data"]
        (args.evidence / f"{index}.snapshot.json").write_text(json.dumps(snapshot, indent=2) + "\n")
        nodes = snapshot["nodes"]
        assert sum(node.get("type") == "TextField" for node in nodes) == 8, nodes
        identified = {node["identifier"]: node for node in nodes if node.get("identifier")}
        assert identified["case"]["label"] == phase, identified["case"]
        controls = {}
        for identifier in [*(f"otp-{i}" for i in range(6)), "raw-reference", "raw-direct"]:
            node = identified[identifier]
            assert node["type"] == "TextField", node
            controls[identifier] = node.get("label") or ""
        assert controls["raw-reference"] == "", controls
        assert controls["raw-direct"] == "Direct text", controls
        slots = [controls[f"otp-{i}"] for i in range(6)]
        assert slots == expected, (phase, slots, expected)
        observations[phase] = {"slots": slots, "rawReference": "", "rawDirect": "Direct text"}

    (args.evidence / "names.json").write_text(json.dumps(observations, indent=2) + "\n")


if __name__ == "__main__":
    main()
