"""Verify the stock editor that received the physical label tap and following input."""

import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent


def verify(report):
    assert report["identity"]["fixtureSha256"] == hashlib.sha256((HERE / "App.jsx.template").read_bytes()).hexdigest()
    assert report["identity"]["runtime"]["fabric"] and report["identity"]["runtime"]["hermes"]
    assert report["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
    expected = [
        ("automatic", None, "a", "1"), ("custom", None, "a", "2"),
        ("remove-b", None, "a", "3"), ("remove-b", "b", "a", "34"),
        ("remove-a", None, "a", "5"), ("remove-a", "a", "b", "6"),
        ("prevented", None, "outside", "7"), ("disabled", None, "outside", "8"),
    ]
    targets = {}
    for row, (mode, removed, target, text) in zip(report["trials"], expected, strict=True):
        assert (row["mode"], row["removed"]) == (mode, removed)
        mounted = {"a", "b", "outside"} if mode.startswith("remove-") else {"a", "outside"}
        mounted.discard(removed)
        for phase, focus in (("outside", "outside"), ("pressed", target), ("typed", target)):
            editors = row[phase]
            assert set(editors) == mounted, row
            assert all(editor["role"] == "RCTUITextField" for editor in editors.values())
            assert [name for name, editor in editors.items() if editor["focused"]] == [focus], row
        assert row["pressed"][target]["text"] + row["digit"] == row["typed"][target]["text"] == text
        for name in mounted - {target}:
            assert row["typed"][name]["text"] == row["outside"][name]["text"]
        events = row["events"]
        assert [(e["id"], e["value"]) for e in events if e["event"] == "value"] == [(target, text)]
        assert sum(e["event"] == "prevent" for e in events) == (mode == "prevented")
        focused = [e for e in events if e["event"] == "focus"]
        assert [e["id"] for e in focused] == ([] if target == "outside" else [target])
        if focused:
            targets[mode, removed] = focused[0]["value"]
    assert targets["remove-b", None] == targets["remove-b", "b"]
    assert targets["remove-a", None] != targets["remove-a", "a"]


if __name__ == "__main__":
    verify(json.loads((HERE / "observations.json").read_text()))
    print("Verified the editor focus, text, and activation controls in eight iPhone trials.")
