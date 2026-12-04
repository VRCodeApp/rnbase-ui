"""Test actual editor focus inside a mounted portal on an already-installed iPhone app."""
from pathlib import Path
import runpy

HERE = Path(__file__).resolve().parent
driver = runpy.run_path(str(HERE.parent / "retained-field-capture.py"))


def measure(device, records, trials):
    def editors():
        return {n["identifier"]: {"focused": n.get("focused", False), "text": n.get("value") or ""}
                for n in device("snapshot")["nodes"] if n.get("identifier") in ("name", "outside")}

    for prevented, digit in ((False, "1"), (True, "2")):
        if prevented:
            device("press", "id=prevent", "--settle")
        device("press", "id=outside", "--settle")
        before = editors()
        start = len(records())
        device("press", "id=name-label", "--settle")
        after_press = editors()
        device("type", digit)
        after_type = editors()
        trials.append({
            "prevented": prevented, "digit": digit,
            "before": before, "afterPress": after_press, "afterType": after_type,
            "events": records()[start:],
        })


if __name__ == "__main__":
    driver["capture"](driver["arguments"](__doc__), HERE, ("field", "host", "popover"),
                      "name-label", "ASSOCIATED_FOCUS ", measure, fixture_name="Focus.jsx.template")
