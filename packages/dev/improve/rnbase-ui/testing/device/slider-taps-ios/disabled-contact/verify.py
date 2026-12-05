"""Verify the checked-in gesture comparisons against the raw receipts and packages."""

import argparse
import hashlib
import json
from pathlib import Path
import tarfile

from fault import MEMBER, with_fault

HERE = Path(__file__).resolve().parent
SOURCE = "c3cf1e150abd734d68bf845418af3cdaf8cd1e02"
UPSTREAM = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"


def read(path):
    return json.loads(path.read_text())


def sha(data):
    return hashlib.sha256(data).hexdigest()


def state(snapshot):
    native = snapshot["native"]
    thumb = native["thumb"]
    nodes = {node["identifier"]: node for node in snapshot["accessibility"]}
    return {
        "time": native["time"],
        "firstResponder": native["firstResponder"],
        "firstResponderClass": native["firstResponderClass"],
        "focusSystem": native["focusSystem"],
        "focusedItem": native["focusedItem"],
        "accessibilityFocus": native["accessibilityFocus"],
        "voiceOver": native["voiceOver"],
        "thumb": thumb,
        "axValue": nodes["thumb"]["value"],
        "axEnabled": nodes["thumb"]["enabled"],
        "axHittable": nodes["thumb"]["hittable"],
        "display": nodes["value"]["label"],
    }


def callbacks(events):
    trace = []
    for item in events:
        event, data = item["event"], item["value"]
        if event in ("change", "commit"):
            trace.append([event, data["value"], data["reason"], data["time"]])
    return trace


def gesture(trial, step):
    events = step["events"]

    def samples(event):
        return [item["value"] for item in events if item["event"] == event]

    start, = samples("touch-start")
    end, = samples("touch-end")
    moves = samples("touch-move")
    disabled = [item["time"] for item in samples("props") if item["disabled"]]
    assert len(moves) > 0
    assert all(sample["identifier"] == start["identifier"] and sample["target"] == start["target"]
               for sample in moves + [end])
    assert start["contacts"] == 1 and all(sample["contacts"] == 1 for sample in moves)
    assert end["contacts"] == 0 and not samples("touch-cancel")
    trace = {
        "action": step["action"], "start": step["start"], "end": step["end"],
        "pointerCount": step["dispatch"]["pointerCount"],
        "identifier": start["identifier"], "target": start["target"],
        "startTime": start["time"], "startUptime": start["timestamp"],
        "endTime": end["time"], "endUptime": end["timestamp"],
        "firstMoveTime": moves[0]["time"], "moveCount": len(moves),
        "disabledTime": disabled[0] if disabled else None,
        "observedFrom": [start["x"], start["y"]], "observedTo": [end["x"], end["y"]],
        "callbacks": callbacks(events),
        "after": state(step["after"]),
    }
    if disabled:
        before_disable = [entry for entry in trial["nativeTimeline"]
                          if start["time"] <= entry["time"] < disabled[0]]
        before_move = [entry for entry in trial["nativeTimeline"]
                       if disabled[0] <= entry["time"] < moves[0]["time"]]
        assert before_disable and before_move
        for key, entry in (("beforeDisable", before_disable[-1]), ("disabledBeforeMove", before_move[-1])):
            trace[key] = {field: entry[field] for field in
                          ("time", "firstResponder", "focusedItem", "accessibilityFocus", "thumb")}
    return trace


def summarize_lane(run):
    capture = read(run / "capture.json")
    result = {
        "device": capture["device"], "identity": capture["identity"],
        "restored": capture["restored"], "retainedSha256": capture["retainedSha256"],
        "systemRestoration": read(run / "system-restoration.json"),
        "scenes": {},
    }
    for trial in capture["trials"]:
        scene = trial["scene"]
        if scene == "explicit-blur":
            actions = [{"action": step["action"], "after": state(step["after"])}
                       for step in trial["actions"]]
        else:
            actions = [gesture(trial, step) for step in trial["actions"]]
        result["scenes"][scene] = {
            "rect": {key: trial["rect"][key] for key in ("x", "y", "width", "height")},
            "before": state(trial["before"]),
            "actions": actions,
            "focusEvents": [item["event"] for item in trial["events"]
                            if "focus" in item["event"] or "blur" in item["event"]],
        }

    report = read(run / "verified.json")
    result["renderer"] = {
        "passed": report["numPassedTests"], "failed": report["numFailedTests"],
        "failedTitles": [test["fullName"] for suite in report["testResults"]
                         for test in suite["assertionResults"] if test["status"] == "failed"],
    }
    return result


def archive(archives, package):
    path, = archives.glob(f"rnbase-ui-{package}-*.tgz")
    return path


def members(path):
    with tarfile.open(path) as source:
        return {item.name: source.extractfile(item).read() for item in source if item.isfile()}


def summarize(run):
    lanes = (("matched", run), ("fault", run / "fault"))
    data = {name: summarize_lane(path) for name, path in lanes}
    for name, path in lanes:
        for package in ("react", "utils"):
            digest = sha(archive(path / "archives", package).read_bytes())
            assert digest == data[name]["identity"]["packages"][package]["archiveSha256"]
    positive = members(archive(run / "archives", "react"))
    negative = members(archive(run / "fault/archives", "react"))
    assert positive.keys() == negative.keys()
    assert [name for name in positive if positive[name] != negative[name]] == [MEMBER]
    assert negative[MEMBER] == with_fault(positive[MEMBER])
    return {
        "sourceCommit": SOURCE, "upstreamCommit": UPSTREAM,
        "archiveMember": {"path": MEMBER, "matched": sha(positive[MEMBER]), "fault": sha(negative[MEMBER])},
        **data,
    }


def assert_value(sample, expected, disabled):
    assert sample["display"] == str(expected)
    assert sample["axValue"] == sample["thumb"]["value"] == f"{expected}%"
    assert sample["thumb"]["adjustable"] and sample["thumb"]["accessible"]
    assert sample["thumb"]["disabled"] == disabled and sample["axEnabled"] != disabled
    assert sample["axHittable"] != disabled


def ledger(step):
    return [event[:3] for event in step["callbacks"]]


def validate(data):
    assert data["sourceCommit"] == SOURCE and data["upstreamCommit"] == UPSTREAM
    assert data["matched"]["retainedSha256"] == data["fault"]["retainedSha256"]
    assert data["matched"]["identity"]["packages"]["utils"] == data["fault"]["identity"]["packages"]["utils"]
    for label in ("matched", "fault"):
        lane = data[label]
        assert lane["device"]["model"] == "iPhone 17e"
        identity = lane["identity"]
        assert identity["reactNativeVersion"] == "0.88.1"
        assert identity["runtime"]["fabric"] and identity["runtime"]["hermes"]
        assert identity["fixtureSha256"] == sha((HERE / "App.jsx.template").read_bytes())
        assert lane["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
        system = lane["systemRestoration"]
        assert system["power"] == "Shutdown" and len(system["matchingPreferences"]) == 8
        assert system["matchingPreferences"] == data["matched"]["systemRestoration"]["matchingPreferences"]

        scenes = lane["scenes"]
        held, fresh = scenes["held-disable"]["actions"]
        enabled, = scenes["enabled"]["actions"]
        initially_disabled, = scenes["initial-disabled"]["actions"]
        for name, scene in scenes.items():
            rect = scene["rect"]
            assert (rect["width"], rect["height"]) == (200, 40)
            if name != "explicit-blur":
                assert scene["focusEvents"] == []
            for step in scene["actions"]:
                if "start" in step:
                    assert step["pointerCount"] == 1 and step["moveCount"] > 0
                    assert step["observedFrom"] == step["start"] and step["observedTo"] == step["end"]
                    assert step["startUptime"] < step["endUptime"]
                    start, end = (42, 60) if step["action"] == "same-contact" else (140, 180)
                    assert step["start"] == [round(rect["x"] + start), round(rect["y"] + 20)]
                    assert step["end"] == [round(rect["x"] + end), round(rect["y"] + 20)]
                sample = step["after"]
                assert sample["focusedItem"] is None and sample["accessibilityFocus"] is None
                assert not sample["focusSystem"] and not sample["voiceOver"]
                assert sample["thumb"]["class"] == "RCTViewComponentView"
                assert not sample["thumb"]["focused"] and not sample["thumb"]["firstResponder"]
                assert not sample["thumb"]["canBecomeFirstResponder"]
        assert held["startTime"] < held["disabledTime"] < held["firstMoveTime"] < held["endTime"]
        assert held["beforeDisable"]["thumb"]["value"] == "21%"
        assert not held["beforeDisable"]["thumb"]["disabled"]
        assert held["disabledBeforeMove"]["thumb"]["value"] == "21%"
        assert held["disabledBeforeMove"]["thumb"]["disabled"]
        for moment in ("beforeDisable", "disabledBeforeMove"):
            assert held[moment]["firstResponder"] is None
            assert held[moment]["focusedItem"] is None and held[moment]["accessibilityFocus"] is None
        assert held["beforeDisable"]["thumb"]["tag"] == held["after"]["thumb"]["tag"] == fresh["after"]["thumb"]["tag"]
        assert held["endTime"] < fresh["startTime"]
        assert ledger(held)[0] == ["change", 21, "track-press"]
        assert held["callbacks"][0][3] < held["disabledTime"]

        if label == "matched":
            assert_value(held["after"], 21, True)
            assert ledger(held) == [["change", 21, "track-press"]]
            assert lane["renderer"]["failedTitles"] == []
        else:
            assert_value(held["after"], 30, True)
            assert ledger(held)[-1] == ["change", 30, "drag"]
            assert all(row[0] == "change" and row[3] > held["disabledTime"] for row in held["callbacks"][1:])
            assert any(title.endswith("should not respond to drag events after becoming disabled")
                       for title in lane["renderer"]["failedTitles"])

        assert_value(fresh["after"], 90, False)
        assert ledger(fresh)[0] == ["change", 70, "track-press"]
        assert [row for row in ledger(fresh) if row[0] == "commit"] == [["commit", 90, "drag"]]
        assert_value(enabled["after"], 30, False)
        assert ledger(enabled)[0] == ["change", 21, "track-press"]
        assert [row for row in ledger(enabled) if row[0] == "commit"] == [["commit", 30, "drag"]]
        assert_value(initially_disabled["after"], 21, True)
        assert ledger(initially_disabled) == []

        explicit = scenes["explicit-blur"]
        assert explicit["focusEvents"] == ["editor-focus", "thumb-focus-request", "editor-blur"]
        focus = [step["after"]["firstResponder"] for step in explicit["actions"]]
        assert focus == ["editor", "editor", "editor", None]
        assert explicit["actions"][0]["after"]["firstResponderClass"] == "RCTUITextField"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    options = parser.add_mutually_exclusive_group()
    options.add_argument("--record", type=Path, help="Write observations from these raw captures.")
    options.add_argument("--raw-run", type=Path, help="Compare the saved observations to raw captures.")
    args = parser.parse_args()
    receipt = HERE / "observations.json"
    if args.record:
        observed = summarize(args.record)
        validate(observed)
        receipt.write_text(json.dumps(observed, indent=2) + "\n")
    else:
        observed = read(receipt)
        validate(observed)
        if args.raw_run:
            assert observed == summarize(args.raw_run)
    print("Verified held physical contact, disabled movement guard, and UIKit and AX controls.")
