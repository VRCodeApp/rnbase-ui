"""Capture stock ScrollView responder arbitration in a retained Fabric app."""
from argparse import ArgumentParser
from functools import partial
from pathlib import Path
import runpy

HERE = Path(__file__).resolve().parent
driver = runpy.run_path(str(HERE.parent / "retained-field-capture.py"))

PAN = {
    "top": (0, 140, 600),
    "bottom": (0, -140, 600),
    "left": (140, 0, 600),
    "right": (-140, 0, 600),
    "vertical-right": (0, -20, 350),
    "vertical-left": (0, -20, 350),
    "horizontal-down": (-20, 0, 350),
    "horizontal-up": (-20, 0, 350),
    "vertical-interior": (0, 20, 350),
    "horizontal-interior": (20, 0, 350),
    "horizontal-dismiss": (20, 0, 350),
}


def measure(selected, device, records, trials):
    for trial in selected:
        dx, dy, duration = PAN[trial]
        before = len(records())
        device("press", f"id={trial}", "--settle")
        device("wait", "id=drawer-scroll", 10000)
        initial = [event for event in records()[before:] if event.get("trial") == trial]
        assert any(event["event"] == "reset" for event in initial), initial
        action = device("gesture", "pan", 195, 422, dx, dy, duration)
        events = [event for event in records()[before:] if event.get("trial") == trial]
        trials.append(dict(trial=trial, pan=[195, 422, dx, dy, duration], action=action, events=events))


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("run", type=lambda path: Path(path).resolve())
    parser.add_argument("--udid", required=True)
    parser.add_argument("--app-id", default="dev.improve.rnbase.fabric21dff9")
    parser.add_argument("--trials", nargs="+", choices=list(PAN), default=list(PAN))
    args = parser.parse_args()
    driver["capture"](
        args, HERE, ("drawer", "host"), "top", "DRAWER_RESPONDER_LAYOUT ",
        partial(measure, args.trials),
        fixture_name="../../native-conformance/drawer-responder-layout-fixture.tsx",
        open_timeout=240000, open_flags=("--no-post-gesture-stabilization",),
    )
