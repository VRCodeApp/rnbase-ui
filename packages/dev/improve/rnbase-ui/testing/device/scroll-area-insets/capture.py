"""Capture measured stock Fabric host layout and contact input for packed ScrollArea."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess


MODES = ("overlay", "padding", "barMargin", "thumbMargin", "plain", "asymmetric")
PROTOCOL = "SCROLL_AREA_INSETS "
APP = "dev.improve.rnbase.fabric21dff9"


def read(path):
    return json.loads(path.read_text())


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def capture(run, udid):
    metro = read(run / "metro.json")
    identity = read(run / "package-bytes.json")
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}

    def sim(*args):
        return subprocess.check_output(["xcrun", "simctl", *args], text=True).strip()

    def sim_state():
        devices = json.loads(sim("list", "devices", "--json"))["devices"]
        return next(row["state"] for group in devices.values() for row in group if row["udid"] == udid)

    def device(label, *args):
        response = subprocess.run(
            ["agent-device", *map(str, args), "--platform", "ios", "--udid", udid,
             "--session", "scroll-area-insets", "--json"],
            capture_output=True, text=True, env=env, timeout=100,
        )
        (run / f"{label}.json").write_text(response.stdout)
        if response.returncode:
            raise RuntimeError(response.stdout + response.stderr)
        return json.loads(response.stdout)["data"]

    def traces():
        raw = subprocess.check_output(
            ["stim", "logs", "--source", "client", "--grep", PROTOCOL.strip(), "--json"],
            cwd=run / "app", text=True,
        )
        (run / "client.ndjson").write_text(raw)
        return [json.loads(record["msg"][len(PROTOCOL):]) for line in raw.splitlines()
                if (record := json.loads(line))["msg"].startswith(PROTOCOL)]

    assert sim_state() == "Shutdown", "The released device should begin in Shutdown"
    prefs, original, executable_before = None, None, None
    device("boot", "boot", "--timeout", 90000)
    try:
        prefs = Path(sim("get_app_container", udid, APP, "data")) / "Library/Preferences" / f"{APP}.plist"
        original = prefs.read_bytes() if prefs.exists() else None
        executable = Path(sim("get_app_container", udid, APP, "app")) / APP
        if not executable.exists():
            executable = executable.with_name(subprocess.check_output(
                ["/usr/libexec/PlistBuddy", "-c", "Print CFBundleExecutable", str(executable.parent / "Info.plist")],
                text=True,
            ).strip())
        executable_before = sha(executable)
        opened = device("open", "open", APP, "--foreground", "--relaunch", "--timeout", 90000,
                        "--metro-host", "127.0.0.1", "--metro-port", metro["port"])
        device("source", "wait", "text", identity["fingerprint"], 45000)
        for mode in MODES:
            if mode != "overlay":
                device(f"{mode}-button", "press", f"id=case-{mode}", "--settle")
            device(f"{mode}-ready", "wait", "text", f"{mode} 0.00 0.00", 10000)
            bounds = [row["bounds"] for row in traces() if row["mode"] == mode and row["type"] == "bounds"][-1]
            if mode == "overlay":
                vx, vy, _, _ = bounds["viewport"]
                device("overlay-x-pan", "gesture", "pan", round(vx + 170), round(vy + 80), -125, 0, 450)
                device("overlay-y-pan", "gesture", "pan", round(vx + 90), round(vy + 175), 0, -125, 450)
                device("overlay-steady", "wait", "stable", 7000)
            else:
                extent = 610 if mode == "barMargin" else 800
                for axis in ("x", "y"):
                    x, y, width, height = bounds[axis + "Bar"]
                    contact = (round(x + width - 3), round(y + height / 2)) if axis == "x" else (
                        round(x + width / 2), round(y + height - 3))
                    device(f"{mode}-{axis}-track", "longpress", *contact, 600)
                    offset_y = 0 if axis == "x" else extent
                    device(f"{mode}-{axis}-end", "wait", "text", f"{mode} {extent:.2f} {offset_y:.2f}", 10000)
            device(f"{mode}-snapshot", "snapshot")
        traces()
        errors = subprocess.check_output(["stim", "logs", "--errors", "--json"], cwd=run / "app", text=True)
        (run / "errors.ndjson").write_text(errors)
        assert not errors, errors
        device_info = {name: opened[name] for name in ("device_udid", "model", "osVersion", "appBundleId")}
    finally:
        try:
            closed = device("close", "close", "--shutdown")
            assert sim_state() == "Shutdown"
        finally:
            if prefs is not None:
                if original is None:
                    prefs.unlink(missing_ok=True)
                    assert not prefs.exists()
                else:
                    prefs.write_bytes(original)
                    assert prefs.read_bytes() == original
            if executable_before is not None:
                assert sha(executable) == executable_before
        (run / "restoration.json").write_text(json.dumps({
            "power": sim_state(), "originalPreferencesRestored": True,
            "agentSessionClosed": closed["session"], "retainedExecutableSha256": executable_before,
        }, indent=2) + "\n")
    (run / "device.json").write_text(json.dumps(device_info, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=Path)
    parser.add_argument("--udid", required=True)
    args = parser.parse_args()
    capture(args.run.resolve(), args.udid)
