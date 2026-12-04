"""Verify the competing caret, replacement, focus and submit outcomes on iOS."""
import argparse
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent


def verify(baseline, candidate):
    expected = {
        "baseline": [
            ("number", "A😀BC", [5, 5]), ("number", "A😀BC7", [6, 6]),
            ("number", "A😀BC7", [6, 6]), ("number", "A😀BC78", [7, 7]),
        ],
        "candidate": [
            ("number", "A😀BC", [0, 5]), ("number", "7", [1, 1]),
            ("required", "", [0, 0]), ("required", "8", [1, 1]),
        ],
    }
    events = {
        "baseline": [("custom", "A😀BC7"), ("custom", "A😀BC78")],
        "candidate": [("custom", "7"), ("required", "8"), ("submit", {"custom": "7", "native": "8"})],
    }
    assert baseline["device"] == candidate["device"]
    assert baseline["retainedSha256"] == candidate["retainedSha256"]
    fixture_hash = hashlib.sha256((HERE / "App.jsx.template").read_bytes()).hexdigest()
    phases = ["invalid", "replacement", "next-invalid", "accepted"]
    for name, capture in (("baseline", baseline), ("candidate", candidate)):
        identity = capture["identity"]
        assert identity["reactNativeVersion"] == "0.88.1"
        assert identity["runtime"]["fabric"] and identity["runtime"]["hermes"]
        assert identity["fixtureSha256"] == fixture_hash
        packages = identity["packages"]
        for package in ("react", "utils"):
            assert packages[package]["verifiedRegularFiles"] > 0
            assert packages[package]["metroMatchedNativeModules"] > 0
        assert capture["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
        trials = capture["trials"]
        assert [trial["phase"] for trial in trials] == phases
        for trial, (key, text, selection) in zip(trials, expected[name], strict=True):
            editors = trial["editors"]
            assert set(editors) == {"number", "required", "outside"}
            assert all(editor["kind"] == "RCTUITextField" for editor in editors.values())
            assert [k for k, editor in editors.items() if editor["focused"]] == [key]
            assert editors[key]["text"] == text and editors[key]["selection"] == selection
            assert editors["outside"]["text"] == ""
            if trial["phase"] != "accepted":
                assert all(event["event"] != "submit" for event in trial["events"])
        assert [(e["event"], e["value"]) for e in trials[-1]["events"] if e["event"] != "ready"] == events[name]

    def archive(capture, package):
        return capture["identity"]["packages"][package]["archiveSha256"]

    assert archive(baseline, "react") != archive(candidate, "react")
    assert archive(baseline, "utils") == archive(candidate, "utils")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("captures", nargs="*", type=Path, help="Baseline and candidate capture.json files")
    args = parser.parse_args()
    if args.captures:
        if len(args.captures) != 2:
            parser.error("Supply both a baseline and a candidate")
        verify(*(json.loads(path.read_text()) for path in args.captures))
    else:
        verify(**json.loads((HERE / "observations.json").read_text()))
    print("Verified invalid-field focus, selected text, replacement typing and Form submission on iPhone.")
