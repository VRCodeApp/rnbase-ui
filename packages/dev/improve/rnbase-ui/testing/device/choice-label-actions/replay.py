"""Tap mounted native choice labels and hosts on the retained Android slot."""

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
    "--session", "choice-label-actions", "--json",
]


def device(*command):
    result = subprocess.run([*session, *command], env=env, capture_output=True, text=True, timeout=35)
    receipt = json.loads(result.stdout)
    assert result.returncode == 0 and receipt["success"], receipt
    return receipt["data"]


def snapshot():
    return device("snapshot", "--force-full", "--timeout", "18000")["nodes"]


def identifier(nodes, name):
    return next(node for node in nodes if node.get("identifier") == name and node.get("rect"))


def center(node):
    frame = node["rect"]
    return (frame["x"] + frame["width"] // 2, frame["y"] + frame["height"] // 2)


def describe(nodes):
    def sample(node):
        keys = ("identifier", "type", "label", "value", "rect", "checked", "enabled", "focused")
        return {key: node[key] for key in keys if key in node}

    names = {"choice-host", "choice-label", "other-host", "valueless", "editor", "result"}
    return [sample(node) for node in nodes if node.get("identifier") in names]


def tap(*position):
    device("click", *map(str, position), "--no-record")


def record(scenario, action, position, before, after):
    with args.output.open("a") as output:
        print(json.dumps({
            "scenario": scenario, "action": action, "point": position,
            "before": describe(before), "after": describe(after),
        }), file=output)


steps = {
    "checkbox-inline": ("label", "control"),
    "switch-inline": ("label", "control"),
    "checkbox-sibling": ("label", "owner-submit", "enclosing-submit"),
    "switch-sibling": ("label", "owner-submit", "enclosing-submit"),
    "checkbox-selected": ("label",),
    "switch-selected": ("label",),
    "checkbox-cancel": ("label", "owner-submit"),
    "switch-prevent": ("label",),
    "switch-disabled": ("label",),
    "valueless": (),
    "editor": ("editor-label",),
}

nodes = snapshot()
for scenario, actions in steps.items():
    menu = next(node for node in nodes if node.get("label") == scenario and node.get("rect"))
    position = center(menu)
    tap(*position)
    required = {"valueless": "valueless", "editor": "editor-label"}.get(scenario, "choice-host")
    for _ in range(3):
        after = snapshot()
        if any(node.get("identifier") == required for node in after):
            break
    else:
        raise RuntimeError(f"{scenario} did not mount {required}")
    record(scenario, "select", position, nodes, after)
    nodes = after
    for action in actions:
        match action:
            case "label":
                label = identifier(nodes, "choice-label")
                if scenario.endswith("inline"):
                    label = next(node for node in nodes
                                 if node.get("label") == "Toggle choice"
                                 and node.get("rect") and not node.get("identifier"))
                position = center(label)
            case "control":
                position = center(identifier(nodes, "choice-host"))
            case _:
                position = center(identifier(nodes, action))
        tap(*position)
        after = snapshot()
        record(scenario, action, position, nodes, after)
        nodes = after
