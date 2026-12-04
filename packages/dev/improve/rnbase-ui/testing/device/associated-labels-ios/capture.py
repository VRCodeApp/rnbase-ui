"""Exercise mounted public choice controls using iPhone touch and read their Fabric hosts."""
from pathlib import Path
import runpy
import time

HERE = Path(__file__).resolve().parent
driver = runpy.run_path(str(HERE.parent / "retained-field-capture.py"))
MODES = {
    "checkbox-wrapping": ["label"],
    "checkbox-direct": ["choice", "choice"],
    "checkbox-sibling": ["label"],
    "checkbox-button": ["label"],
    "checkbox-empty": ["label"],
    "switch-wrapping": ["label"],
    "switch-sibling": ["label"],
    "switch-button": ["label"],
    "switch-custom-control": [],
    "switch-custom-label": ["label", "choice"],
    "radio-wrapping": ["apple-label", "banana-label"],
    "radio-sibling": ["apple-label", "banana-label"],
    "radio-button": ["apple-label"],
    "checkbox-names": [],
    "switch-names": [],
    "radio-names": [],
    "dynamic-name": ["advance"] * 4,
    "dynamic-label": ["advance"] * 6,
    "group-wrapping": ["granny-smith-label"],
    "group-sibling": ["gala-label"],
    "group-ids": ["label", "advance"],
    "group-button-ids": ["advance"],
    "unassociated": ["label", "choice"],
}


def measure(device, records, trials):
    def wait_record(mode, event, start):
        deadline = time.monotonic() + 8
        while time.monotonic() < deadline:
            rows = records()[start:]
            if any(r["mode"] == mode and r["event"] == event for r in rows):
                return rows
            time.sleep(0.2)
        raise RuntimeError((mode, event, rows))

    def checkpoint(mode, target, previous):
        start = len(records())
        if target:
            nodes = device("snapshot")["nodes"]
            if any(node.get("identifier") == target for node in nodes):
                device("press", f"id={target}")
            else:
                x, y, width, height = previous["hosts"][target]["bounds"]
                assert width > 0 and height > 0, (mode, target, previous)
                device("press", round(x + width / 2), round(y + height / 2))
        device("press", "id=read")
        rows = wait_record(mode, "sample", start)
        sample = next(r["value"] for r in rows if r["event"] == "sample" and r["mode"] == mode)
        return {
            "target": target,
            **sample,
            "events": [
                [r["event"], r["value"]] for r in rows
                if r["mode"] == mode and r["event"] not in ("ready", "sample")
            ],
        }

    for index, (mode, targets) in enumerate(MODES.items()):
        if index:
            start = len(records())
            device("press", "id=next")
            wait_record(mode, "ready", start)
        checkpoints = [checkpoint(mode, None, {})]
        for target in targets:
            checkpoints.append(checkpoint(mode, target, checkpoints[-1]))
        nodes = device("snapshot")["nodes"]
        observations = [
            {key: node[key] for key in ("identifier", "label", "role", "value") if key in node}
            for node in nodes if node.get("identifier") in checkpoints[-1]["hosts"]
        ]
        trials.append({"mode": mode, "checkpoints": checkpoints, "accessibility": observations})
        print(mode, [p["events"] for p in checkpoints], flush=True)


if __name__ == "__main__":
    driver["capture"](
        driver["arguments"](__doc__), HERE, ("checkbox", "checkbox-group", "field", "radio", "radio-group", "switch"),
        "read", "ASSOCIATED_LABEL ", measure,
    )
