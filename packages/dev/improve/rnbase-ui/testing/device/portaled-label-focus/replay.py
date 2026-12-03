"""Tap the portaled labels and nested button on the retained Android app."""

import argparse
import json
import os
import subprocess
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("--metro", type=Path, required=True)
parser.add_argument("--serial", required=True)
parser.add_argument("--output", type=Path, required=True)
args = parser.parse_args()
metro = json.loads(args.metro.read_text())
env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
session = [
    "agent-device", "--platform", "android", "--serial", args.serial,
    "--session", "portaled-label-focus", "--json",
]


def device(*command):
    result = subprocess.run([*session, *command], env=env, capture_output=True, text=True, timeout=35)
    receipt = json.loads(result.stdout)
    assert result.returncode == 0 and receipt["success"], receipt
    return receipt["data"]


def snapshot():
    return device("snapshot", "--force-full", "--timeout", "18000")["nodes"]


def find(nodes, key, value):
    return next(node for node in nodes if node.get(key) == value and node.get("rect"))


def summarize(nodes):
    names = {"target-state", "country-trigger", "unrelated", "options", "editor"}
    keys = ("identifier", "label", "rect", "focused", "expanded")
    return [
        {key: node[key] for key in keys if key in node}
        for node in nodes if node.get("identifier") in names
    ]


def tap(mode, step, key, value):
    nodes = snapshot()
    frame = find(nodes, key, value)["rect"]
    x, y = frame["x"] + frame["width"] // 2, frame["y"] + frame["height"] // 2
    device("click", str(x), str(y), "--no-record")
    after = snapshot()
    with args.output.open("a") as output:
        print(json.dumps({
            "mode": mode, "step": step, "point": [x, y],
            "before": summarize(nodes), "after": summarize(after),
        }), file=output)
    return after


for mode in ("inline-trigger", "nested-portal"):
    tap(mode, "select scenario", "label", mode)
    tap(mode, "initial label", "identifier", "country-label")
    absent = tap(mode, "remove trigger", "label", "Cycle trigger")
    assert not any(node.get("identifier") == "country-trigger" for node in absent)
    tap(mode, "label without trigger", "identifier", "country-label")
    replacement = tap(mode, "mount trigger replacement", "label", "Cycle trigger")
    assert find(replacement, "identifier", "target-state")["label"] == "Target 2"
    tap(mode, "replacement label", "identifier", "country-label")

tap("nested-button", "select scenario", "label", "nested-button")
tap("nested-button", "tap nested action", "identifier", "action-content")
tap("nested-button", "tap parent label", "identifier", "label-content")
