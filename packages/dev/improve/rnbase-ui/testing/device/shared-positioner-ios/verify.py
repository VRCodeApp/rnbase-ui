"""Verify repeated native layout samples from a retained iPhone Fabric replay."""

import argparse
import hashlib
import json
from pathlib import Path


FAMILIES = ("Combobox", "Menu", "Popover", "PreviewCard", "Select", "Tooltip")
DROPDOWNS = {"Combobox", "Menu", "Select"}
VIEWPORT_FAMILIES = ("Menu", "Popover", "PreviewCard", "Tooltip")
OFFSETS = {
    "side-offset-number": (10, 43),
    "side-offset-function": (10, 160),
    "align-offset-number": (17, 36),
    "align-offset-function": (62, 36),
}


def rect(x, y, width, height):
    return dict(x=x, y=y, width=width, height=height)


def check_rect(actual, expected):
    # Fabric rounds fractional positions to the nearest simulator pixel (one third point).
    assert actual.keys() == expected.keys(), actual
    assert all(abs(actual[name] - value) <= 0.18 for name, value in expected.items()), (
        actual,
        expected,
    )


def trials():
    for family in FAMILIES:
        for mode in ("collision-default", "collision-override"):
            cross_axis = (family not in DROPDOWNS) == (mode == "collision-default")
            side = "right" if cross_axis else "top"
            left, top = (88, 123.5) if cross_axis else (26, -211)
            yield (family, mode, 0, side, rect(16, 422, 72, 36), rect(left, top, 52, 633))
        yield (family, "no-viewport", 0, "bottom", rect(0, 0, 72, 36), rect(10, 36, 52, 24))
    for mode, (left, top) in OFFSETS.items():
        yield ("Popover", mode, 0, "bottom", rect(0, 0, 72, 36), rect(left, top, 52, 24))
    for family in VIEWPORT_FAMILIES:
        for step in range(3):
            yield (family, "viewport", step, "bottom", rect(0, 0, 72, 36), rect(10, 36, 52, 24))


def verify(samples):
    expected = [(trial, index) for trial in trials() for index in (1, 2)]
    for sample, (trial, index) in zip(samples, expected, strict=True):
        family, mode, step, side, anchor, popup = trial
        assert (sample["family"], sample["mode"], sample["step"], sample["index"]) == (
            family,
            mode,
            step,
            index,
        ), sample
        assert sample["side"] == side, sample
        assert sample["window"] == {"width": 390, "height": 844}, sample
        assert sample["positionerIdentity"] == 0, sample
        check_rect(sample["anchor"], anchor)
        check_rect(sample["positioner"], popup)
        check_rect(sample["popup"], popup)
        if mode == "viewport" and step == 1:
            viewport = sample["viewport"]
            assert 0 < viewport["height"] <= popup["height"], sample
            check_rect(viewport, rect(10, 36, 52, viewport["height"]))
        else:
            assert sample["viewport"] is None, sample


def read_trace(path):
    prefix = "SHARED_POSITIONER "
    messages = [json.loads(line).get("msg", "") for line in path.read_text().splitlines()]
    events = [json.loads(message.removeprefix(prefix)) for message in messages if message.startswith(prefix)]
    start = max(i for i, event in enumerate(events) if event.get("event") == "runtime")
    assert events[start]["fabric"] and events[-1] == {"event": "complete"}
    return events[start + 1:-1]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--trace", type=Path)
    args = parser.parse_args()
    if args.trace:
        samples = read_trace(args.trace)
    else:
        here = Path(__file__).parent
        receipt = json.loads((here / "observations.json").read_bytes())
        fixture = hashlib.sha256((here / "App.jsx.template").read_bytes()).hexdigest()
        assert receipt["fixtureSha256"] == fixture
        assert receipt["runtime"]["fabric"] and receipt["stimLogErrors"] == 0
        expected_states = [
            f"{family} {step} ready" for family in VIEWPORT_FAMILIES for step in range(3)
        ][1:] + ["Complete"]
        assert [action["text"] for action in receipt["actions"]] == expected_states
        samples = receipt["samples"]
    verify(samples)
    print(f"Verified {len(samples)} mounted samples across {len(samples) // 2} iPhone trial states")
