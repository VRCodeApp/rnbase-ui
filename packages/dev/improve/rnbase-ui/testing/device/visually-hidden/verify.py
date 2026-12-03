"""Check captured iPhone scroll and focus measurements against the original cases."""

import argparse
import hashlib
import json
from pathlib import Path


STYLES = ("visuallyHidden", "visuallyHiddenInputPinned")
DIRECTIONS = ("ltr", "rtl")


def check(condition, message):
    if not condition:
        raise ValueError(message)


def near(actual, expected):
    # One physical pixel on the recorded 3x simulator.
    return abs(actual - expected) <= 0.34


def observations(directory, fixed):
    traces = json.loads((directory / "traces.json").read_text())
    identity = json.loads((directory / "identity.json").read_text())
    check(set(traces) == {"geometry", *STYLES, "focus-control"}, "Missing or extra fixture modes")
    check(all(row["stamp"] == "hidden-geometry-v3" and row["mode"] == key for key, row in traces.items()),
          "Unexpected fixture or mode")
    g = traces["geometry"]
    for variant in STYLES:
        for scroller in DIRECTIONS:
            for content in DIRECTIONS:
                name = f"{variant}-{scroller}-{content}"
                row = g["results"][name]
                check(near(row["viewport"]["width"], 100) and near(row["viewport"]["height"], 100),
                      f"{name}: different viewport")
                check(near(row["content"]["width"], 100) and near(row["offset"], 0),
                      f"{name}: content overflowed or the native end offset changed")
    oversized = g["results"]["overflow-control"]
    check(near(oversized["content"]["width"], 160) and near(oversized["offset"], 60),
          "The overflow control must actually scroll")

    for mode in (*STYLES, "focus-control"):
        row = traces[mode]
        check(row["baseline"] == {"focusEvents": [], "offset": 1500}
              and row["focused"] and row["focusEvents"] == ["focus"], f"{mode}: editor did not receive focus")
    check(traces["focus-control"]["offset"] > 1500, "Ordinary offscreen focus must actually scroll")
    check(near(traces["visuallyHiddenInputPinned"]["offset"], 1500), "Pinned focus moved the scroll view")
    check(near(g["windowRoot"]["y"], 0) and near(g["windowHidden"]["height"], 1), "Incorrect window probe")
    bottom = g["windowHidden"]["y"] + g["windowHidden"]["height"]
    sibling_shift = g["next"]["y"] - g["marker"]["y"] - g["marker"]["height"]
    parent_bottom = g["hidden"]["y"] + g["hidden"]["height"] - g["root"]["y"]
    if fixed:
        check(near(bottom, 0) and near(sibling_shift, 0) and near(parent_bottom, 0),
              "Hidden text affected native layout")
        check(near(traces["visuallyHidden"]["offset"], 1500), "Hidden input focus moved the scroll view")
    else:
        check(bottom > 0 and near(sibling_shift, 1) and parent_bottom > 0, "Expected the preceding layout failure")
        check(traces["visuallyHidden"]["offset"] > 1500, "Expected the preceding focus-scroll failure")
    return identity


if __name__ == "__main__":
    fixture = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", type=Path, default=fixture / "baseline")
    parser.add_argument("--candidate", type=Path, default=fixture / "candidate")
    args = parser.parse_args()
    baseline = observations(args.baseline, fixed=False)
    candidate = observations(args.candidate, fixed=True)
    fingerprint = hashlib.sha256((fixture / "App.jsx.template").read_bytes()).hexdigest()
    check(baseline["fixture"] == candidate["fixture"] == fingerprint, "The fixtures differ")
    check(baseline["device"] == candidate["device"], "The simulators differ")
    check(baseline["utility"] != candidate["utility"], "The packed native utility did not change")
    print("Verified eight direction combinations, two focused editors, the window edge and the scroll controls.")
