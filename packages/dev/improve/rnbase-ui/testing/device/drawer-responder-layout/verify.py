"""Compare the first gestures on stock ScrollViews in the two packed apps."""
import json
from pathlib import Path
import sys


CLOSE = {"open": False, "reason": "swipe"}
EDGES = ("top", "bottom", "left", "right")
CROSS_AXES = {
    "vertical-right": "y",
    "vertical-left": "y",
    "horizontal-down": "x",
    "horizontal-up": "x",
}


def summarize(path):
    capture = json.loads(Path(path).read_text())
    assert capture["device"]["model"] == "iPhone 17e"
    assert capture["identity"]["runtime"]["fabric"]
    assert capture["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
    trials = {}
    for trial in capture["trials"]:
        name = trial["trial"]

        def events(kind):
            return [event["data"] for event in trial["events"] if event["event"] == kind]

        x, y, dx, dy, duration = trial["pan"]
        assert trial["action"]["pointerCount"] == 1
        assert trial["action"]["durationMs"] == duration
        assert events("reset") == [None]
        assert events("touch-start") == [{"x": x, "y": y}]
        assert events("touch-end") == [{"x": x + dx, "y": y + dy}]
        popup = events("popup-layout")[0]
        assert (popup["width"], popup["height"]) == (200, 200)
        scroller = events("scroll-layout")[0]
        assert (scroller["width"], scroller["height"]) == (40, 40)
        assert events("content-size")[0] in [{"width": 120, "height": 40}, {"width": 40, "height": 120}]
        backdrops = events("backdrop")
        trials[name] = {
            "from": events("touch-start")[0],
            "to": events("touch-end")[0],
            "durationMs": duration,
            "popupLayout": popup,
            "scrollLayout": scroller,
            "contentSize": events("content-size")[0],
            "scrollStart": events("scroll-start"),
            "firstOffset": next(iter(events("scroll")), None),
            "lastOffset": next(iter(reversed(events("scroll"))), None),
            "peakBackdropProgress": max(value["swipeProgress"] for value in backdrops),
            "backdropSwiping": any(value["swiping"] for value in backdrops),
            "closeRequests": events("open"),
            "popupOpenAtEnd": events("popup")[-1]["open"],
        }
    return {
        "device": capture["device"],
        "retainedSha256": capture["retainedSha256"],
        "identity": capture["identity"],
        "restored": capture["restored"],
        "trials": trials,
    }


def verify(before, after):
    assert before["retainedSha256"] == after["retainedSha256"]
    assert before["identity"]["fixtureSha256"] == after["identity"]["fixtureSha256"]
    assert before["identity"]["packages"]["utils"] == after["identity"]["packages"]["utils"]
    assert (before["identity"]["packages"]["react"]["archiveSha256"] !=
            after["identity"]["packages"]["react"]["archiveSha256"])
    for name in EDGES:
        trial = after["trials"][name]
        assert trial["backdropSwiping"] and trial["peakBackdropProgress"] > 0.5, name
        assert trial["closeRequests"] == [CLOSE] and not trial["popupOpenAtEnd"], name
        assert not trial["scrollStart"], name
    for name, axis, offset in (("bottom", "y", 80), ("right", "x", 80)):
        control = before["trials"][name]
        trial = after["trials"][name]
        for key in ("from", "to", "durationMs", "popupLayout", "scrollLayout", "contentSize"):
            assert control[key] == trial[key], (name, key)
        assert control["scrollStart"][0][axis] == offset, name
        assert not control["backdropSwiping"] and not control["closeRequests"], name
    for name, axis in CROSS_AXES.items():
        trial = after["trials"][name]
        assert trial["lastOffset"][axis] > 0, name
        assert not trial["backdropSwiping"] and not trial["closeRequests"], name
    for name, axis in (("vertical-interior", "y"), ("horizontal-interior", "x")):
        trial = after["trials"][name]
        control = before["trials"][name]
        assert control["backdropSwiping"] and control["popupOpenAtEnd"], name
        assert control["from"] == trial["from"] and control["to"] == trial["to"], name
        assert trial["scrollStart"][0][axis] == 30, name
        assert 0 < trial["lastOffset"][axis] < 30, name
        assert not trial["backdropSwiping"] and not trial["closeRequests"], name
    horizontal = after["trials"]["horizontal-dismiss"]
    assert horizontal["backdropSwiping"] and horizontal["peakBackdropProgress"] > 0
    assert not horizontal["scrollStart"] and horizontal["popupOpenAtEnd"]


if __name__ == "__main__":
    if len(sys.argv) == 3:
        results = dict(zip(("baseline", "repaired"), map(summarize, sys.argv[1:]), strict=True))
    else:
        results = json.loads(Path(__file__).with_name("observations.json").read_text())
    verify(results["baseline"], results["repaired"])
    print(json.dumps(results, indent=2))
