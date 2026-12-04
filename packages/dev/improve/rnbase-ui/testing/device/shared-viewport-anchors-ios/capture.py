"""Drive the shared Viewport anchor matrix in the retained iOS Fabric app."""
import json
from pathlib import Path
import runpy
import subprocess


HERE = Path(__file__).resolve().parent
DRIVER = runpy.run_path(str(HERE.parent / "retained-field-capture.py"))


def replay(run, device, records, trials):
    press = device("press", "id=run-anchors")
    completed = device("wait", "text", "Anchoring matrix complete", 70_000)
    (run / "actions.json").write_text(json.dumps([press, completed], indent=2) + "\n")
    trials.extend(row["value"] for row in records() if row["event"] == "sample")
    assert len(trials) == 96, len(trials)
    errors = subprocess.check_output(["stim", "logs", "--errors", "--json"], cwd=run / "app", text=True)
    (run / "runtime-errors.jsonl").write_text(errors)
    assert not errors.strip(), errors


if __name__ == "__main__":
    args = DRIVER["arguments"](__doc__)
    DRIVER["capture"](
        args, HERE, ("menu", "popover", "preview-card", "tooltip", "direction-provider", "host"),
        "run-anchors", "VIEWPORT_ANCHORS ", lambda device, records, trials: replay(args.run, device, records, trials),
        open_timeout=240_000,
    )
