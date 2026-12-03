import argparse
import json
import os
from pathlib import Path
import subprocess


TAG = "[combobox-external-device] "


def simctl(*args):
    return subprocess.check_output(["xcrun", "simctl", *args], text=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("run", type=Path)
    parser.add_argument("--udid", required=True)
    parser.add_argument("--app-id", required=True)
    args = parser.parse_args()
    run = args.run.resolve()
    metro = json.loads((run / "metro.json").read_text())
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}

    def device(name, *command):
        result = subprocess.run(
            ["agent-device", *command, "--platform", "ios", "--udid", args.udid,
             "--session", "rnbase-combobox-external", "--json"],
            env=env, capture_output=True, text=True, check=False,
        )
        (run / f"{name}.json").write_text(result.stdout)
        if result.returncode:
            raise RuntimeError(result.stderr + result.stdout)
        return json.loads(result.stdout)["data"]

    def state():
        runtimes = json.loads(simctl("list", "devices", "--json"))["devices"]
        return next(d["state"] for devices in runtimes.values() for d in devices if d["udid"] == args.udid)

    def attrs(name, identifier):
        return device(name, "get", "attrs", f"id={identifier}")["node"]

    def collect():
        output = subprocess.check_output(
            ["stim", "logs", "--source", "client", "--grep", "combobox-external-device", "--json"],
            cwd=run / "app", text=True,
        )
        (run / "client.ndjson").write_text(output)
        records = []
        for line in output.splitlines():
            record = json.loads(json.loads(line)["msg"].split(TAG, 1)[1])
            if record["event"] == "source":
                records.clear()
            records.append(record)
        return records

    initial_state = state()
    preferences = None
    initial_preferences = None
    try:
        if initial_state == "Shutdown":
            device("boot", "boot", "--timeout", "90000")
        app_data = Path(simctl("get_app_container", args.udid, args.app_id, "data").strip())
        preferences = app_data / "Library" / "Preferences" / f"{args.app_id}.plist"
        initial_preferences = preferences.read_bytes() if preferences.exists() else None
        device("launch", "open", args.app_id, "--metro-port", str(metro["port"]), "--foreground",
               "--relaunch", "--timeout", "90000")
        device("initial-trigger", "wait", "id=trigger", "10000")
        device("initial-list", "wait", "absent", "id=apple", "5000")
        assert attrs("initial-outside", "outside")["hittable"]
        assert attrs("initial-editor", "input").get("focused") is not True

        device("press-editor", "press", "id=input", "--settle")
        device("apple-open", "wait", "id=apple", "10000")
        device("banana-open", "wait", "id=banana", "5000")
        device("open-tree", "snapshot", "-i")
        device("open-image", "screenshot", str(run / "open.png"))
        assert attrs("open-editor", "input")["focused"]
        assert attrs("open-outside", "outside")["hittable"]
        device("trigger-hidden", "wait", "absent", "id=trigger", "5000")

        device("type-query", "type", "Ap")
        device("banana-filtered", "wait", "absent", "id=banana", "5000")
        assert attrs("filtered-editor", "input")["value"] == "Ap"
        device("select-apple", "press", "id=apple", "--settle")
        device("closed-list", "wait", "absent", "id=apple", "5000")
        device("trigger-restored", "wait", "id=trigger", "5000")
        restored = attrs("closed-editor", "input")
        assert restored["focused"] and restored["value"] == "Apple", restored
        device("closed-tree", "snapshot", "-i")

        device("reopen-editor", "press", "id=input", "--settle")
        device("reopened-list", "wait", "id=apple", "5000")
        device("press-outside", "press", "id=outside", "--settle")
        device("dismissed-list", "wait", "absent", "id=apple", "5000")
        device("dismissed-trigger", "wait", "id=trigger", "5000")

        records = collect()
        assert records[0] == {"event": "source", "source": (run / "source.txt").read_text().strip()}
        opened = [record for record in records if record["event"] == "open"]
        assert [(r["value"], r["reason"]) for r in opened] == [
            (True, "input-press"), (False, "item-press"),
            (True, "input-press"), (False, "outside-press"),
        ], opened
        assert opened[0]["inputPress"] and opened[1]["optionPress"] and opened[2]["inputPress"], opened
        focus = next(record for record in records if record["event"] == "focus")
        assert focus["actualFocus"] and focus["registryMatch"] and focus["editorTag"] == focus["target"], focus
        assert all(record["editorTag"] == focus["editorTag"] for record in opened), opened
        assert sum(record["event"] == "outside-press" for record in records) == 1, records
        (run / "verified.json").write_text(json.dumps(records, indent=2) + "\n")
    finally:
        try:
            if not (run / "client.ndjson").exists():
                collect()
        finally:
            device("close", "close", *(("--shutdown",) if initial_state == "Shutdown" else ()))
            assert state() == initial_state
            if preferences is not None:
                if initial_preferences is None:
                    preferences.unlink(missing_ok=True)
                else:
                    preferences.write_bytes(initial_preferences)
                (run / "restored.txt").write_text("Simulator boot state and app preferences restored\n")


if __name__ == "__main__":
    main()
