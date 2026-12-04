"""Check the focused UIKit editor and the independent keyboard/Close controls."""

import hashlib
import json
from pathlib import Path


HERE = Path(__file__).resolve().parent


def verify(report):
    assert report["fixtureSha256"] == hashlib.sha256((HERE / "App.jsx.template").read_bytes()).hexdigest()
    trials = report["trials"]
    assert [(t["mode"], t["trial"]) for t in trials] == [
        (mode, case) for mode in ("modal", "host") for case in ("drop", "fresh")
    ]
    for trial in trials:
        dropped = trial["trial"] == "drop"
        text = "a" if dropped else ""
        expected = [("before", "", [-1, -1])]
        if dropped:
            expected.extend([("mark", "a", [0, 1]), ("assign", "a", [-1, -1])])
        expected.extend([("afterEscape", text, [-1, -1]), ("afterKeyboardB", text + "b", [-1, -1])])
        states = trial["states"]
        assert [(s["action"], s["text"], s["mark"]) for s in states] == expected, trial
        assert states[0]["host"] != "0x0"
        assert all(s["focused"] and s["class"] == "RCTUITextField" and s["host"] == states[0]["host"] for s in states)
        assert not trial["closeRequests"]
        assert all(e["event"] not in {"key", "editorKeyPress", "accessibilityEscape", "openChange"} for e in trial["escapeEvents"])

    for mode in ("modal", "host"):
        events = [e for e in report["cases"] if e["mode"] == mode]
        assert all(e["event"] not in {"key", "accessibilityEscape"} for e in events)
        assert [e["key"] for e in events if e["event"] == "editorKeyPress"] == ["b", "b"]
        assert [e["text"] for e in events if e["event"] == "text"] == ["a", "ab", "b"]
        assert [(e["open"], e["reason"]) for e in events if e["event"] == "openChange"] == [
            (False, "close-press"), (True, "trigger-press"), (False, "close-press")
        ]


if __name__ == "__main__":
    verify(json.loads((HERE / "observations.json").read_text()))
    print("Verified all four iOS Dialog trials, including keyboard input and Close.")
