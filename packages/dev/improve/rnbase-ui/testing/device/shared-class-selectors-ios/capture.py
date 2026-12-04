"""Exercise class selectors through the compiled public package on retained iOS Fabric."""
from pathlib import Path
import runpy


HERE = Path(__file__).resolve().parent
driver = runpy.run_path(str(HERE.parent / "retained-field-capture.py"))


def measure(device, records, trials):
    for phase in range(4):
        device("wait", "text", f"Next phase ({phase})", 10000)
        device("press", "id=measure", "--settle")
        if phase < 3:
            device("press", "id=next", "--settle")
    trials.extend(row["value"] for row in records() if row["event"] == "phase")
    assert [trial["phase"] for trial in trials] == list(range(4)), trials


if __name__ == "__main__":
    driver["capture"](
        driver["arguments"](__doc__),
        HERE,
        ("avatar", "button", "input", "progress", "scroll-area", "separator"),
        "measure",
        "CLASS_SELECTORS ",
        measure,
    )
