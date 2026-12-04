"""Verify UIKit values and Form callbacks in order on the same mounted Switch."""

from hashlib import sha256
import json
from pathlib import Path


def verify(directory):
    report = json.loads((directory / "observations.json").read_text())
    assert report["fixtureSha256"] == sha256((directory / "App.jsx.template").read_bytes()).hexdigest()
    assert report["cases"] == [
        {"event": "change", "value": True, "canceled": True, "reason": "none"},
        {"event": "allow"},
        {"event": "change", "value": True, "canceled": False, "reason": "none"},
        {"event": "submit", "prevented": True},
        {"event": "reset", "type": "reset", "cancelable": True},
    ]
    observations = report["trials"]
    assert [(s["step"], s["value"], s["hint"], s["eventCount"]) for s in observations] == [
        ("initial", "0", "Choose a setting", 0),
        ("canceled", "0", "Choose a setting", 1),
        ("invalid", "0", "Choose a setting required", 1),
        ("accepted", "1", "Choose a setting", 3),
        ("submitted", "1", "Choose a setting", 4),
        ("reset", "1", "Choose a setting", 5),
    ]
    host = observations[0]["host"]
    assert host != "0x0"
    assert all(s["host"] == host and s["viewClass"] == "RCTViewComponentView"
               and s["label"] == "Notifications" for s in observations)


if __name__ == "__main__":
    verify(Path(__file__).resolve().parent)
    print("Verified six Switch states, one submission, and one reset.")
