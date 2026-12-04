"""Replay public Viewport trigger switches in the retained iOS Fabric consumer."""
import json
from pathlib import Path
import runpy
import subprocess
import time


HERE = Path(__file__).resolve().parent
DRIVER = runpy.run_path(str(HERE.parent / "retained-field-capture.py"))
FAMILIES = ("Menu", "Popover", "PreviewCard", "Tooltip")
SEQUENCE = "ABABCA"


def replay(run, device, records, trials):
    for name in FAMILIES:
        device("wait", "text", f"{name} ready", 15_000)
        initial = next(row["value"] for row in reversed(records())
                       if row["event"] == "sample" and row["value"]["name"] == name
                       and all(row["value"]["triggers"].values()))
        points = {key: (round(x + w / 2), round(y + h / 2))
                  for key, (x, y, w, h) in initial["triggers"].items()}
        long_press = name in ("PreviewCard", "Tooltip")
        activation = "longpress" if long_press else "press"

        def activate(label):
            return device(activation, *points[label], *((540,) if long_press else ()))

        recording = run / f"{name}.mp4"
        receipts = [device("record", "start", recording, "--hide-touches")]
        try:
            receipts.append(activate("A"))
            receipts.append(device("wait", "text", "Content A", 5_000))
            receipts.append(activate("B"))
            receipts.append(device("wait", "text", "Content B", 5_000))
            time.sleep(3.55)
            receipts.append(device("press", "id=close-popup"))
            receipts.append(device("wait", "absent", 'label="Content B"', 5_000))
            receipts.append(activate("A"))
            receipts.append(device("wait", "text", "Content A", 5_000))
            steps = []
            for label in "BCA":
                x, y = points[label]
                inputs = {"x": x, "y": y}
                if long_press:
                    inputs["durationMs"] = 540
                steps.append({"command": activation, "input": inputs})
            receipts.append(device("batch", "--steps", json.dumps(steps)))
            time.sleep(3.55)
            receipts.append(device("wait", "text", "Content A", 5_000))
            receipts.append(device("snapshot", "-i"))
        finally:
            receipts.append(device("record", "stop"))
            (run / f"{name}-actions.json").write_text(json.dumps(receipts, indent=2) + "\n")
            (run / "trace.json").write_text(json.dumps(records(), indent=2) + "\n")

        rows = [row for row in records() if row["value"].get("name") == name]
        assert "".join(row["value"]["id"] for row in rows if row["event"] == "touch") == SEQUENCE
        trials.append({"name": name, "activation": activation, "points": points, "records": rows})
        if name != FAMILIES[-1]:
            device("press", "id=next-family")

    errors = subprocess.check_output(["stim", "logs", "--errors", "--json"], cwd=run / "app", text=True)
    (run / "runtime-errors.jsonl").write_text(errors)
    assert not errors.strip(), errors


if __name__ == "__main__":
    args = DRIVER["arguments"](__doc__)
    DRIVER["capture"](
        args, HERE, ("menu", "popover", "preview-card", "tooltip", "host"), "next-family", "SHARED_VIEWPORT ",
        lambda device, records, trials: replay(args.run, device, records, trials),
        open_timeout=240_000,
    )
