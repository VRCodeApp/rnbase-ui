"""Verify the submenu's platform accessibility value across two iOS touch sequences."""
import argparse
import json
from pathlib import Path
import subprocess
import time


def verify(stages):
    assert [stage["step"] for stage in stages] == [
        f"{trial}-{step}" for trial in (1, 2) for step in ("closed", "parent", "child", "selected")
    ]
    for stage in stages:
        step = stage["step"].split("-")[1]
        expected = {
            "closed": {"open": None},
            "parent": {"open": "expanded", "more": None},
            "child": {"open": "expanded", "more": "expanded", "alpha": None, "beta": None},
            "selected": {"open": None},
        }[step]
        nodes = stage["targets"]
        assert len(nodes) == len(expected), stage
        assert {node["identifier"]: node.get("value") for node in nodes} == expected, stage
        for node in nodes:
            label = {"open": "Open menu", "more": "More", "alpha": "Alpha", "beta": "Beta"}[node["identifier"]]
            assert node["label"] == label and min(node["rect"]["width"], node["rect"]["height"]) > 0, node


def capture(session):
    def device(*args):
        raw = subprocess.check_output(["agent-device", *args, "--session", session, "--json"], timeout=60)
        result = json.loads(raw)
        assert result["success"], result
        return result["data"]

    stages = []
    for trial in (1, 2):
        for step, press in (("closed", "open"), ("parent", "more"), ("child", "alpha"), ("selected", None)):
            nodes = [node for node in device("snapshot")["nodes"]
                     if node.get("identifier") in ("open", "more", "alpha", "beta")]
            stages.append({"step": f"{trial}-{step}", "targets": [
                {key: node[key] for key in ("identifier", "label", "value", "rect") if key in node}
                for node in nodes
            ]})
            if press:
                target, = [node["rect"] for node in nodes if node["identifier"] == press]
                x = round(target["x"] + target["width"] / 2)
                y = round(target["y"] + target["height"] / 2)
                result = device("press", str(x), str(y))
                assert (result["x"], result["y"]) == (x, y)
                time.sleep(0.5)
    return stages


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--session", help="Agent-device session with the fixture open and both menus closed")
    source.add_argument("--receipt", type=Path, default=Path(__file__).with_name("receipt.json"))
    args = parser.parse_args()
    observations = capture(args.session) if args.session else json.loads(args.receipt.read_text())["observations"]
    verify(observations)
    print(f"Verified {len(observations)} accessibility snapshots across two opening and selection sequences.")
