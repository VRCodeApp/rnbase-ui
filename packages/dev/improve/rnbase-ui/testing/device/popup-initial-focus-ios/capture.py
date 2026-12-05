"""Observe stock TextInput focus in the public popup parts on retained Fabric."""
import json
from pathlib import Path
import runpy


HERE = Path(__file__).resolve().parent
DRIVER = runpy.run_path(str(HERE.parent / "retained-field-capture.py"))


def replay(run, device, records, trials):
    press = device("press", "id=run-initial-focus")
    complete = device("wait", "text", "Initial focus matrix complete", 60000)
    (run / "actions.json").write_text(json.dumps([press, complete], indent=2) + "\n")
    trials.extend(row["value"] for row in records() if row["event"] == "sample")
    assert len(trials) == 48, trials


if __name__ == "__main__":
    args = DRIVER["arguments"](__doc__)
    DRIVER["capture"](
        args, HERE, ("dialog", "popover", "input", "host"), "run-initial-focus",
        "POPUP_INITIAL_FOCUS ", lambda device, records, trials: replay(args.run, device, records, trials),
        open_timeout=125000,
    )
