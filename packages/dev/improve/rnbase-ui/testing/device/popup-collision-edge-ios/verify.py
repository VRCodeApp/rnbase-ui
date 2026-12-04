"""Check both samples of each iPhone trial from saved geometry or a Stim trace."""
import argparse
import hashlib
import json
from pathlib import Path

FAMILIES = ("Combobox", "Menu", "Popover", "PreviewCard", "Select", "Tooltip")
TRIALS = (*FAMILIES, "padding20", "short", "unconstrained")


def trace_samples(path):
    events = []
    for line in path.read_text().splitlines():
        message = json.loads(line).get("msg", "")
        if message.startswith("POPUP_EDGE "):
            events.append(json.loads(message.removeprefix("POPUP_EDGE ")))
    start = max(i for i, event in enumerate(events) if event.get("event") == "runtime")
    assert events[start]["fabric"] and events[-1].get("event") == "complete"
    return events[start + 1:-1]


def verify(samples, candidate):
    assert [(s["name"], s["index"]) for s in samples] == [
        (name, index) for name in TRIALS for index in (1, 2)
    ]
    for sample in samples:
        name = sample["name"]
        assert sample["side"] == "top", sample
        assert (sample["window"]["width"], sample["window"]["height"]) == (390, 844)
        anchor = sample["anchor"]
        assert anchor == {"x": 16, "y": 800, "width": 72, "height": 36}, sample
        padding = 20 if name == "padding20" else 12
        popup = sample["popup"]
        assert popup == sample["positioner"], sample
        assert popup["width"] == 200 and popup["height"] + popup["y"] == anchor["y"] - 8, sample
        if candidate:
            assert sample["available"] == {"width": 390 - 2 * padding, "height": 792 - padding}, sample
        else:
            assert "available" not in sample
        if name == "short":
            assert (popup["y"], popup["height"]) == (696, 96), sample
        elif name == "unconstrained" or not candidate:
            assert (popup["y"], popup["height"]) == (-208, 1000), sample
        else:
            assert popup["y"] == padding, sample


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--traces", type=Path, nargs=2, metavar=("BASELINE", "CANDIDATE"))
    args = parser.parse_args()
    if args.traces:
        runs = [trace_samples(p) for p in args.traces]
    else:
        here = Path(__file__).parent
        data = json.loads((here / "observations.json").read_bytes())
        fixture = hashlib.sha256((here / "App.jsx.template").read_bytes()).hexdigest()
        runs = []
        for run in ("baseline", "candidate"):
            assert data[run]["fixtureSha256"] == fixture
            runs.append(data[run]["samples"])
    for candidate, samples in zip((False, True), runs):
        verify(samples, candidate)
    print("Verified 36 mounted iPhone samples across 9 paired trials")
