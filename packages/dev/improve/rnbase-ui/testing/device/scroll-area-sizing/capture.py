"""Drive the packed ScrollArea sizing fixture on a released retained simulator."""

import argparse
import json
import os
from pathlib import Path
import subprocess


APP = "dev.improve.rnbase.fabric21dff9"
PROTOCOL = "SCROLL_AREA_SIZING "
SESSION = "scroll-area-sizing-audit"
STEPS = {
    "reveal": (None, "show"),
    "mount": (None, "deliver"),
    "kept": (None, "deliver"),
    "shrink": (None, "offset35", "shrink", "grow"),
    "late": (None, "grow", "shrink"),
    "threshold": (None, "offset15", "offset35"),
    "fit": (None,),
}


def capture(run, udid):
    metro = json.loads((run / "metro.json").read_text())
    identity = json.loads((run / "package-bytes.json").read_text())
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
    screenshots = run / "device"
    screenshots.mkdir(exist_ok=True)

    def sim(*args):
        return subprocess.check_output(["xcrun", "simctl", *args], text=True).strip()

    def state():
        devices = json.loads(sim("list", "devices", "--json"))["devices"]
        return next(row["state"] for group in devices.values() for row in group if row["udid"] == udid)

    def device(label, *args):
        response = subprocess.run(
            ["agent-device", *map(str, args), "--platform", "ios", "--udid", udid, "--session", SESSION, "--json"],
            capture_output=True, text=True, env=env, timeout=100,
        )
        (screenshots / f"{label}.json").write_text(response.stdout)
        if response.returncode:
            raise RuntimeError(response.stdout + response.stderr)
        return json.loads(response.stdout)["data"]

    def read_events():
        raw = subprocess.check_output(
            ["stim", "logs", "--source", "client", "--grep", PROTOCOL.strip(), "--json"],
            cwd=run / "app", text=True,
        )
        (run / "client.ndjson").write_text(raw)
        return [json.loads(row["msg"][len(PROTOCOL):]) for line in raw.splitlines()
                if (row := json.loads(line))["msg"].startswith(PROTOCOL)]

    assert state() == "Shutdown", "The chosen retained simulator must begin in Shutdown"
    prefs, previous = None, None
    device("boot", "boot", "--timeout", 90000)
    try:
        prefs = Path(sim("get_app_container", udid, APP, "data")) / "Library/Preferences" / f"{APP}.plist"
        previous = prefs.read_bytes() if prefs.exists() else None
        opened = device("open", "open", APP, "--foreground", "--relaunch", "--timeout", 90000,
                        "--metro-host", "127.0.0.1", "--metro-port", metro["port"])
        device("source", "wait", "text", identity["fingerprint"], 45000)
        for mode, steps in STEPS.items():
            if mode != next(iter(STEPS)):
                device(f"{mode}-select", "press", f"id=case-{mode}", "--settle")
            for index, action in enumerate(steps, 1):
                label = f"{mode}-{index}"
                if action:
                    device(f"{label}-{action}", "press", f"id={action}", "--settle")
                device(f"{label}-measure", "press", "id=measure", "--settle")
                device(f"{label}-receipt", "wait", "text", f"{mode} receipt {index}", 10000)
        events = read_events()
        mounts = [row for row in events if row["type"] == "mount"]
        assert [row["mode"] for row in mounts] == list(STEPS), mounts
        assert all(row["source"] == identity["fingerprint"] and row["fabric"] for row in mounts), mounts
        for mode, steps in STEPS.items():
            assert sum(row["type"] == "measurement" and row["mode"] == mode for row in events) == len(steps), mode
        (run / "observed.json").write_text(json.dumps({
            "runtime": {name: opened[name] for name in ("device_udid", "model", "osVersion", "appBundleId")},
            "identity": identity,
            "measurements": {mode: [row for row in events if row["mode"] == mode and row["type"] == "measurement"]
                             for mode in STEPS},
        }, indent=2) + "\n")
    finally:
        try:
            device("close", "close", "--shutdown")
            assert state() == "Shutdown"
        finally:
            if prefs is not None:
                if previous is None:
                    prefs.unlink(missing_ok=True)
                else:
                    prefs.write_bytes(previous)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=Path)
    parser.add_argument("--udid", required=True)
    args = parser.parse_args()
    capture(args.run.resolve(), args.udid)
