"""Verify the recorded toolbar and plain editor interactions in delivery order."""

import hashlib
import json
from pathlib import Path


def check_run(run, fixture_hash):
    assert run["fixtureSha256"] == fixture_hash
    events = iter(run["cases"])

    def observe(kind, host, **fields):
        expected = {"event": kind, "id": host, **fields}
        assert any(event == expected for event in events), expected

    observe("focus", "editor")
    observe("selection", "editor", start=0, end=4, focused=True)
    observe("change", "editor", text="X")
    observe("blur", "editor")
    observe("focus", "plain")
    observe("change", "plain", text="abcdY")
    observe("blur", "plain")
    observe("focus", "editor")
    observe("selection", "editor", start=0, end=1, focused=True)
    observe("change", "editor", text="abcd")
    observe("selection", "editor", start=4, end=4, focused=True)
    observe("selection", "editor", start=2, end=2, focused=True)
    observe("change", "editor", text="abZcd")
    assert all(event["event"] != "key" for event in run["cases"])


if __name__ == "__main__":
    directory = Path(__file__).resolve().parent
    runs = json.loads((directory / "observations.json").read_text())["runs"]
    digest = hashlib.sha256((directory / "App.jsx.template").read_bytes()).hexdigest()
    for name in ("base", "fixed"):
        check_run(runs[name], digest)
    assert runs["base"]["restoredSha256"] == runs["fixed"]["restoredSha256"]
    print("Verified editor selection, ArrowRight and text replacement on both archives.")
