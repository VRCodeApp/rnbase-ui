"""Verify the mounted initial-focus matrix and summarize the two captures."""
import json
from pathlib import Path
import sys


DEFAULT_CASES = {"default", "true", "null", "sibling", "later-focus"}
UNCHANGED = {
    "ref": "inside-2",
    "element": "inside-2",
    "false": "outside-before",
    "undefined": "outside-before",
    "public-first": "inside-1",
    "outside-ref": "outside-target",
    "already-focused": "inside-2",
    "touch-default": None,
    "nested": None,
    "unmount": None,
}


def verify(report, repaired):
    result = {}
    for trial in report["trials"]:
        family, name, active = (trial[key] for key in ("family", "name", "active"))
        if name in DEFAULT_CASES:
            expected = "inside-1" if repaired else "inside-2"
        elif name == "eligibility":
            expected = "inside-1" if repaired else None
        else:
            expected = UNCHANGED[name]
        assert active == expected, trial
        assert trial["calls"] == (["mouse"] if name in {"true", "null", "element", "undefined", "later-focus"} else []), trial
        assert trial["opened"] == (name != "unmount"), trial
        assert trial.get("closed") == (True if name not in {"nested", "unmount"} else None), trial
        focus = [event[1] for event in trial["openingEvents"] if event[0] == "focus"]
        if family == "modal-dialog" and name in {"default", "true"}:
            # The first two launches can report the RN focus state before native
            # focus events are delivered. Subsequent launches corroborate it.
            assert focus in ([], [active]), trial
        else:
            assert focus == ([active] if active and name != "unmount" else []), trial
        if name == "later-focus":
            assert trial["later"] == "inside-2", trial
            if repaired:
                assert [event[:2] for event in trial["events"]] == [
                    ["focus", "inside-1"], ["blur", "inside-1"], ["focus", "inside-2"],
                ], trial
        assert name not in result.setdefault(family, {}), trial
        result[family][name] = {"active": active, "nativeFocus": focus}
    assert set(result) == {"modal-dialog", "nonmodal-dialog", "popover"}, result
    assert all(len(trials) == 16 for trials in result.values())
    assert report["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
    return {key: report[key] for key in ("identity", "device", "retainedSha256", "restored")} | {"trials": result}


if __name__ == "__main__":
    baseline, candidate = (json.loads(Path(path).read_text()) for path in sys.argv[1:])
    assert baseline["identity"]["fixtureSha256"] == candidate["identity"]["fixtureSha256"]
    assert baseline["retainedSha256"] == candidate["retainedSha256"]
    print(json.dumps({
        "trunk": verify(baseline, repaired=False),
        "candidate": verify(candidate, repaired=True),
    }, indent=2))
