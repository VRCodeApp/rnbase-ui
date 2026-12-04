"""Capture unscaled and scaled Popover placements on a retained iOS Simulator."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import plistlib
import runpy
import subprocess
import time

HERE = Path(__file__).resolve().parent
ROWS = [301, 316, 331, 350, 365, 380, 399, 414, 431, 446, 463, 485, 507, 531,
        566, 598, 630, 663, 683, "clamped", "override"]


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def capture(run, udid, bundle_id):
    metro = json.loads((run / "metro.json").read_text())
    app = run / "app"
    env = dict(os.environ, AGENT_DEVICE_STATE_DIR=metro["agentDevice"]["stateDir"])

    def device(*args):
        cmd = ["agent-device", *map(str, args), "--udid", udid, "--platform", "ios",
               "--session", "rnbase-popover-placements", "--json"]
        for attempt in range(3):
            result = subprocess.run(cmd, env=env, cwd=app, capture_output=True, timeout=150)
            if result.returncode == 0:
                return json.loads(result.stdout)["data"]
            message = (result.stdout + result.stderr).decode()
            if "RUNNER_BUSY" not in message or '"dispatched": "no"' not in message or attempt == 2:
                raise RuntimeError(message)
            time.sleep(1)

    def state():
        groups = json.loads(subprocess.check_output(["xcrun", "simctl", "list", "devices", "-j"]))
        return next(row["state"] for values in groups["devices"].values() for row in values if row["udid"] == udid)

    if state() != "Shutdown":
        raise RuntimeError("The capture expects the retained simulator in Shutdown")
    containers = Path.home() / "Library/Developer/CoreSimulator/Devices" / udid / "data/Containers"
    prefs, = (containers / "Data/Application").glob(f"*/Library/Preferences/{bundle_id}.plist")
    product, = (d for d in (containers / "Bundle/Application").glob("*/*.app")
                if plistlib.loads((d / "Info.plist").read_bytes()).get("CFBundleIdentifier") == bundle_id)
    info = plistlib.loads((product / "Info.plist").read_bytes())
    tracked = [prefs, product / "Info.plist", product / info["CFBundleExecutable"], product / "HelloWorld.debug.dylib"]
    before = {p.name: sha(p) for p in tracked}
    original = prefs.read_bytes()
    (run / "preferences.original").write_bytes(original)
    snapshots = run / "screens"
    snapshots.mkdir(exist_ok=True)
    report = {"retainedSha256": before, "frames": {}}
    try:
        cfg = plistlib.loads(original)
        cfg.update(RCT_jsLocation=f"127.0.0.1:{metro['port']}", RCT_packager_scheme="http")
        prefs.write_bytes(plistlib.dumps(cfg, fmt=plistlib.FMT_BINARY))
        opened = device("open", bundle_id, "--foreground", "--relaunch", "--metro-port", metro["port"])
        device("wait", "id=origin-receipt", 45000)
        receipt, = [n for n in device("snapshot")["nodes"] if n.get("identifier") == "origin-receipt"]
        runtime = json.loads(receipt.get("contentDescription") or receipt["label"])
        assert runtime["fabric"] and not runtime["globalRTL"], runtime
        report["device"] = {k: opened[k] for k in ("device_udid", "model", "osVersion", "appBundleId")}
        report["runtime"] = runtime
        previous = None
        for row in ROWS:
            for mode in ("plain", "scaled"):
                if previous:
                    device("press", "id=stage-" + previous, "--settle")
                current = f"{row}-{mode}"
                device("wait", "id=stage-" + current, 15000)
                device("wait", "stable", 350, 10000)
                path = snapshots / (current + ".png")
                device("screenshot", path, "--pixel-density", 3)
                report["frames"][current] = sha(path)
                previous = current
            print(f"Captured {row}", flush=True)
        identity = runpy.run_path(str(HERE.parent / "capture.py"))["bundle_identity"]
        report["identity"] = identity(app, runtime["bundle"], metro["port"])
    finally:
        try:
            if state() != "Shutdown":
                device("close", "--shutdown")
        finally:
            prefs.write_bytes(original)
            stopped = subprocess.run(["stim", "stop"], cwd=app, check=True)
            assert state() == "Shutdown" and before == {p.name: sha(p) for p in tracked}
            report["restored"] = {"power": state(), "fileHashesMatch": True, "metroExit": stopped.returncode}
            (run / "capture.json").write_text(json.dumps(report, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=lambda p: Path(p).resolve())
    parser.add_argument("--udid", required=True)
    parser.add_argument("--app-id", default="dev.improve.rnbase.fabric21dff9")
    args = parser.parse_args()
    capture(args.run, args.udid, args.app_id)
