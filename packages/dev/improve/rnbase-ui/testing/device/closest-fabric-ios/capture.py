"""Run the native closest counterparts on a retained Fabric iPhone simulator app."""
import runpy
from pathlib import Path


HERE = Path(__file__).resolve().parent
driver = runpy.run_path(str(HERE.parent / "retained-field-capture.py"))


def measure(device, records, trials):
    device("press", "id=closest-target", "--settle")
    device("press", "id=closest-detach", "--settle")
    assert all(node.get("identifier") != "closest-target" for node in device("snapshot")["nodes"])
    trials.extend(row for row in records() if row["event"] != "ready")


if __name__ == "__main__":
    driver["capture"](
        driver["arguments"](__doc__),
        HERE,
        ("button", "host"),
        "closest-target",
        "CLOSEST_FABRIC ",
        measure,
    )
