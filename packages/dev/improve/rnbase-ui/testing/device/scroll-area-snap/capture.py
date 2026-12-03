import argparse
import json
import os
from pathlib import Path
import subprocess
import time

parser = argparse.ArgumentParser(description="Capture real iOS gestures in the retained Fabric consumer")
parser.add_argument("run", type=Path)
parser.add_argument("--udid", required=True)
parser.add_argument("--app-id", default="dev.improve.rnbase.fabric21dff9")
args = parser.parse_args()
path = args.run.resolve()
label = path.name
metro = json.loads((path / "metro.json").read_text())
identity = json.loads((path / "package-bytes.json").read_text())
udid, app = args.udid, args.app_id
session = "scrollsnap-" + label
env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}


def agent(name, *command):
    result = subprocess.run(
        ["agent-device", *command, "--udid", udid, "--platform", "ios", "--session", session, "--json"],
        capture_output=True, text=True, env=env, timeout=100,
    )
    (path / (name + ".json")).write_text(result.stdout)
    if result.returncode:
        raise RuntimeError(result.stdout + result.stderr)
    return json.loads(result.stdout)


def trace():
    raw = subprocess.check_output(
        ["stim", "logs", "--source", "client", "--grep", "SCROLL_AREA_SNAP", "--json"],
        cwd=path / "app", text=True,
    )
    (path / "client.ndjson").write_text(raw)
    return [json.loads(json.loads(line)["msg"].split(" ", 1)[1]) for line in raw.splitlines()]


def measured(mode):
    for _ in range(12):
        matches = [event for event in trace() if event["kind"] == "bounds"
                   and event["mode"] == mode and event["scope"] == "primary"]
        if matches:
            return matches[-1]
        time.sleep(0.2)
    raise ValueError("No measured geometry: " + mode)


def case(mode):
    agent(mode + "-switch", "press", "id=case-" + mode, "--settle")
    agent(mode + "-ready", "wait", "text", "primary " + mode + " ready 0.00", "12000")
    return measured(mode)


def hold(mode, bounds):
    x, y, width, height = bounds["track"]
    _, _, thumb, _ = bounds["thumb"]
    midpoint = round(x + 900 / 1600 * (width - thumb) + thumb / 2)
    assert midpoint - x == 220 and width == 400 and thumb == 80, bounds
    agent(mode + "-held", "longpress", str(midpoint), str(round(y + height / 2)), "950")
    agent(mode + "-snapshot", "snapshot")
    agent(mode + "-screenshot", "screenshot", str(path / (mode + "-result.png")))


try:
    agent("open", "open", app, "--metro-port", str(metro["port"]), "--foreground",
          "--relaunch", "--timeout", "90000")
    agent("fingerprint", "wait", "text", identity["fingerprint"], "15000")
    hold("snap", measured("snap"))
    hold("plain", case("plain"))
    bounds = case("thumb")
    x, y, width, height = bounds["thumb"]
    assert bounds["track"][3] == 200 and height == 40, bounds
    agent("thumb-drag", "gesture", "pan", str(round(x + width / 2)), str(round(y + height / 2)),
          "0", "34", "1000")
    agent("thumb-snapshot", "snapshot")
    agent("thumb-screenshot", "screenshot", str(path / "thumb-result.png"))
    x, y, width, height = case("viewport")["track"]
    agent("viewport-drag", "gesture", "pan", str(round(x + 310)), str(round(y - 70)),
          "-170", "0", "450")
    agent("viewport-end", "wait", "text", "primary viewport ready 400.00", "12000")
    agent("viewport-snapshot", "snapshot")
    hold("override", case("override"))
    x, y, width, height = case("cancel")["thumb"]
    agent("cancel-press", "longpress", str(round(x + width / 2)), str(round(y + height / 2)), "1150")
    agent("cancel-alert", "wait", "text", "Interrupt thumb contact", "5000")
    agent("cancel-alert-snapshot", "snapshot")
    agent("cancel-resume", "press", "label=Resume", "--settle")
    agent("cancel-result", "wait", "text", "primary cancel ready 0.00", "8000")
finally:
    try:
        trace()
    finally:
        agent("close", "close")
