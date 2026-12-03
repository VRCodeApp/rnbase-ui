"""Record real taps on the installed Fabric app against each isolated Stim Metro."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import plistlib
import subprocess
import time

from identity import package_identity


def dump(path, value):
    path.write_text(json.dumps(value, indent=2) + "\n")


def capture(run, udid, app_id):
    app = run / "app"
    metro = json.loads((run / "metro.json").read_text())
    state_dir = metro["agentDevice"]["stateDir"]
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": state_dir}

    def invoke(*args):
        return subprocess.check_output(args, cwd=app, env=env, text=True, timeout=120)

    def sim(*args):
        return invoke("xcrun", "simctl", *args).strip()

    def device(*args):
        result = json.loads(invoke("agent-device", *map(str, args), "--platform", "ios",
                                   "--udid", udid, "--session", "field-tabs-presence", "--json"))
        with (run / "actions.ndjson").open("a") as actions:
            print(json.dumps({"args": args, "result": result}), file=actions)
        return result["data"]

    def simulator_state():
        devices = json.loads(sim("list", "devices", "-j"))["devices"]
        return next(row["state"] for group in devices.values() for row in group if row["udid"] == udid)

    boot_state = simulator_state()
    assert boot_state == "Shutdown", boot_state
    prefs = None
    recording = False
    restored = False
    try:
        device("boot", "--timeout", 90000)
        bundle = Path(sim("get_app_container", udid, app_id, "app"))
        binary = bundle / plistlib.loads((bundle / "Info.plist").read_bytes())["CFBundleExecutable"]
        binary_hash = hashlib.sha256(binary.read_bytes()).hexdigest()
        data = Path(sim("get_app_container", udid, app_id, "data"))
        prefs = data / "Library" / "Preferences" / (app_id + ".plist")
        original_prefs = prefs.read_bytes() if prefs.exists() else None
        opened = device("open", app_id, "--foreground", "--relaunch", "--timeout", 90000,
                        "--metro-host", "127.0.0.1", "--metro-port", metro["port"])
        device("wait", "id=field-show", 30000)
        device("record", "start", str(run / "taps.mp4"), "--hide-touches")
        recording = True
        for name, delay in (("field-show", 2.6), ("field-hide", 2.6), ("tabs-two", 2.6),
                            ("cancel-two", 0.85), ("cancel-one", 7.7)):
            device("press", f"id={name}")
            time.sleep(delay)
        device("press", "id=report")
        device("wait", "id=receipt", 10000)
        snapshot = device("snapshot")
        receipt = next(row for row in snapshot["nodes"] if row.get("identifier") == "receipt")
        trace = json.loads(receipt.get("contentDescription") or receipt["label"])
        dump(run / "trace.json", trace)
        dump(run / "recording.json", device("record", "stop"))
        recording = False
        errors = invoke("stim", "logs", "--errors", "--json")
        (run / "client-errors.ndjson").write_text(errors)
        identity = package_identity(app, trace["bundle"], metro["port"])
        identity["device"] = {key: opened[key] for key in ("device_udid", "model", "osVersion", "appBundleId")}
        identity["executable"] = binary_hash
        dump(run / "identity.json", identity)
        assert not errors, errors
    finally:
        try:
            if recording:
                device("record", "stop")
        finally:
            try:
                device("close", "--shutdown")
                assert simulator_state() == boot_state
                if prefs is not None:
                    if original_prefs is None:
                        prefs.unlink(missing_ok=True)
                        assert not prefs.exists()
                    else:
                        prefs.write_bytes(original_prefs)
                        assert prefs.read_bytes() == original_prefs
                    assert hashlib.sha256(binary.read_bytes()).hexdigest() == binary_hash
                    restored = True
            finally:
                try:
                    invoke("agent-device", "daemon", "stop", "--state-dir", state_dir, "--json")
                finally:
                    stopped = json.loads(invoke("stim", "stop", "--json"))
                    assert stopped["port"]["status"] == "freed", stopped
                    dump(run / "restoration.json", {
                        "simulator": simulator_state(),
                        "originalAppPreferencesRestored": restored,
                        "retainedExecutableUnchanged": restored,
                        "metroPort": stopped["port"],
                    })


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=lambda path: Path(path).resolve())
    parser.add_argument("--udid", required=True)
    parser.add_argument("--app-id", default="dev.improve.rnbase.fabric21dff9")
    args = parser.parse_args()
    capture(args.run, args.udid, args.app_id)
