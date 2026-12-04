"""Press measured iOS targets, or verify saved agent-device snapshots offline."""
import argparse
import json
from pathlib import Path
import subprocess
import time


def replay(directory, session, offline):
    def device(step, *args):
        file = directory / f"{step}.json"
        if not offline:
            raw = subprocess.check_output(
                ["agent-device", *args, "--session", session, "--json"], timeout=60
            )
            file.write_bytes(raw)
        result = json.loads(file.read_bytes())
        if not result["success"]:
            raise RuntimeError(f"{step}: {result}")
        return result["data"]

    def rect(nodes, field, value):
        node, = [n for n in nodes if n.get(field) == value]
        return node["rect"]

    def tap(step, bounds):
        x = round(bounds["x"] + bounds["width"] / 2)
        y = round(bounds["y"] + bounds["height"] / 2)
        result = device(step, "press", str(x), str(y))
        assert (result["x"], result["y"]) == (x, y)
        if not offline:
            time.sleep(0.35)

    observations = []
    for name in ["Menu", "Select", "Combobox"]:
        def snapshot(step, counts=None):
            nodes = device(f"{name}-{step}", "snapshot")["nodes"]
            labels = [node.get("label") for node in nodes]
            if counts is None:
                assert "Item 0" in labels, (name, step, labels)
            else:
                opens, closes, outside = counts
                status = f"{name} closed · {opens} opens · {closes} closes · {outside} outside"
                assert status in labels and "Item 0" not in labels, (step, status, labels)
            return nodes

        after = 2 if name == "Combobox" else 1
        before = snapshot("before", (0, 0, 0))
        button = rect(before, "identifier", "after")
        tap(f"{name}-closed-control", button)
        snapshot("control", (0, 0, 1))
        tap(f"{name}-open", rect(before, "identifier", "trigger"))
        snapshot("opened")
        tap(f"{name}-outside", button)
        snapshot("after", (1, 1, after))
        tap(f"{name}-repeat", button)
        done = snapshot("done", (1, 1, after + 1))
        observations.append({"family": name, "buttonBounds": button,
                             "outsideCounts": [0, 1, after, after + 1]})
        if name != "Combobox":
            tap(f"{name}-next", rect(done, "label", "Next case"))
    return observations


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--session", default="rn-popup-list-outside")
    parser.add_argument("--offline", action="store_true")
    args = parser.parse_args()
    if not args.offline:
        args.directory.mkdir(parents=True, exist_ok=False)
    print(json.dumps(replay(args.directory, args.session, args.offline), indent=2))
