"""Verify the saved hit, ownership and dismissal comparison against raw captures."""

import argparse
import hashlib
import json
from pathlib import Path
import tarfile

from fault import MEMBER, mute_nested_touch

HERE = Path(__file__).resolve().parent
SOURCE = "431a2e192bc5dab58fa00bfbebbe6d0e76b447bb"
UPSTREAM = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
OWNED_TITLE = "does not dismiss when pressing portalled content inside the popup but outside the list"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def read(path):
    return json.loads(path.read_text())


def host_path(nodes):
    path = []
    for node in nodes:
        path.append([node["id"], node["tag"], node["class"]])
        if node["id"] == "portal-host":
            break
    return path


def state(sample):
    native = sample["native"]["views"]
    ids = ("portal-host", "popup-slot", "owned-slot", "positioner", "popup", "list", "apple",
           "owned", "foreign", "outside", "plain-wrapper", "pad", "trigger")
    return {
        "views": {name: {
            "frame": native[name]["frame"], "tag": native[name]["tag"], "visible": native[name]["visible"],
            **({"ancestry": host_path(native[name]["ancestry"])} if name == "list" else {}),
        } for name in ids if name in native},
        "accessibility": {element["identifier"]: element.get("label")
                          for element in sample["accessibility"]},
        "overlapHit": host_path(native["foreign"]["hit"]) if "owned" in native else [],
    }


def summarize_lane(run):
    capture = read(run / "capture.json")
    cases = {}
    for trial in capture["trials"]:
        before = trial["before"]
        steps = []
        for step in trial["steps"]:
            previous = before["native"]["views"][step["target"]]
            steps.append({
                "target": step["target"], "point": step["point"],
                "hit": host_path(previous["hit"]),
                "events": step["events"], "after": state(step["after"]),
            })
            before = step["after"]
        cases[trial["scene"]] = {"before": state(trial["before"]), "steps": steps}
    report = read(run / "renderer.json")
    return {
        "device": capture["device"], "restored": capture["restored"],
        "retainedSha256": capture["retainedSha256"], "systemRestoration": read(run / "system-restoration.json"),
        "identity": capture["identity"], "cases": cases,
        "renderer": {"passed": report["numPassedTests"], "failed": report["numFailedTests"],
                     "failureTitles": [result["fullName"] for suite in report["testResults"]
                                       for result in suite["assertionResults"] if result["status"] == "failed"]},
    }


def members(path):
    with tarfile.open(path) as archive:
        return {item.name: archive.extractfile(item).read() for item in archive if item.isfile()}


def summarize(run):
    lanes = {"matched": run, "fault": run / "fault"}
    packed = {}
    for lane, directory in lanes.items():
        data = packed[lane] = summarize_lane(directory)
        for package in ("react", "utils"):
            archive, = (directory / "archives").glob(f"rnbase-ui-{package}-*.tgz")
            assert sha(archive.read_bytes()) == data["identity"]["packages"][package]["archiveSha256"]
    matched = members(run / "archives/rnbase-ui-react-0.1.0.tgz")
    fault = members(run / "fault/archives/rnbase-ui-react-0.1.0.tgz")
    assert matched.keys() == fault.keys()
    assert [name for name in matched if matched[name] != fault[name]] == [MEMBER]
    assert fault[MEMBER] == mute_nested_touch(matched[MEMBER])
    return {
        "sourceCommit": SOURCE, "upstreamCommit": UPSTREAM,
        "archiveMember": {"path": MEMBER, "matched": sha(matched[MEMBER]), "fault": sha(fault[MEMBER])},
        **packed,
    }


def event_values(step, event):
    return [item["value"] for item in step["events"] if item["event"] == event]


def expect_open_changes(step, expected):
    actual = [[item["open"], item["reason"]] for item in event_values(step, "open-change")]
    assert actual == expected


def visible(sample, name):
    return bool(sample["views"].get(name, {}).get("visible"))


def check_target(input_state, step):
    selected = input_state["views"][step["target"]]
    x, y, width, height = selected["frame"]
    assert visible(input_state, step["target"])
    assert step["point"] == [round(x + width / 2), round(y + height / 2)]
    assert next(tag[0] for tag in step["hit"] if tag[0] is not None) == step["target"]
    start, = event_values(step, "touch-start")
    end, = event_values(step, "touch-end")
    assert start["target"] == end["target"] == step["hit"][0][1]
    assert start["identifier"] == end["identifier"] and start["timestamp"] < end["timestamp"]
    assert [start["x"], start["y"]] == [end["x"], end["y"]] == step["point"]
    for event in ("input-change", "value-change", "highlight"):
        assert event_values(step, event) == []


def validate(report):
    assert report["sourceCommit"] == SOURCE and report["upstreamCommit"] == UPSTREAM
    assert report["matched"]["retainedSha256"] == report["fault"]["retainedSha256"]
    assert report["matched"]["identity"]["packages"]["utils"] == report["fault"]["identity"]["packages"]["utils"]
    for name in ("matched", "fault"):
        lane = report[name]
        identity = lane["identity"]
        assert lane["device"]["model"] == "iPhone 17e" and identity["reactNativeVersion"] == "0.88.1"
        assert identity["runtime"]["fabric"] and identity["runtime"]["hermes"]
        assert identity["fixtureSha256"] == sha((HERE / "App.jsx.template").read_bytes())
        assert lane["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
        system = lane["systemRestoration"]
        assert system["power"] == "Shutdown" and len(system["matchingPreferences"]) == 8
        assert system["matchingPreferences"] == report["matched"]["systemRestoration"]["matchingPreferences"]

        owned, foreign, pad = (lane["cases"][case] for case in ("owned", "foreign", "pad"))
        touch, outside = owned["steps"]
        twin, = foreign["steps"]
        opener, pad_touch = pad["steps"]
        assert touch["target"] == "owned" and outside["target"] == "outside"
        assert twin["target"] == "foreign" and pad_touch["target"] == "pad"
        assert owned["before"]["views"]["owned"]["frame"] == owned["before"]["views"]["foreign"]["frame"]
        assert owned["before"]["views"]["foreign"]["frame"] == foreign["before"]["views"]["foreign"]["frame"]
        assert touch["point"] == twin["point"]
        assert not visible(foreign["before"], "owned")
        assert visible(foreign["before"], "list")

        ownership = [tag[0] for tag in touch["hit"] if tag[0] is not None]
        assert ownership == ["owned", "owned-slot", "portal-host"]
        assert owned["before"]["overlapHit"] == touch["hit"]
        list_parents = [tag[0] for tag in owned["before"]["views"]["list"]["ancestry"] if tag[0] is not None]
        assert list_parents == ["list", "popup", "positioner", "popup-slot", "portal-host"]
        x, y, width, height = owned["before"]["views"]["list"]["frame"]
        px, py = touch["point"]
        assert not (x <= px <= x + width and y <= py <= y + height)
        assert [tag[0] for tag in twin["hit"] if tag[0] is not None] == ["foreign", "portal-host"]
        assert [tag[0] for tag in pad_touch["hit"] if tag[0] is not None] == ["pad", "plain-wrapper", "portal-host"]

        for previous, step in ((owned["before"], touch), (touch["after"], outside),
                               (foreign["before"], twin), (pad["before"], opener), (opener["after"], pad_touch)):
            check_target(previous, step)
        for step in (touch, outside, twin):
            activation, = event_values(step, "activation")
            assert activation["id"] == step["target"]
        assert visible(owned["before"], "list") and owned["before"]["accessibility"]["apple"] == "Apple"
        assert not visible(outside["after"], "list") and "apple" not in outside["after"]["accessibility"]
        assert not visible(twin["after"], "list") and "apple" not in twin["after"]["accessibility"]
        expect_open_changes(twin, [[False, "outside-press"]])
        assert not visible(pad["before"], "list") and visible(opener["after"], "list")
        expect_open_changes(opener, [[True, "trigger-press"]])
        assert len(event_values(pad_touch, "pad-touch")) == 1
        expect_open_changes(pad_touch, [[False, "outside-press"]])
        assert not visible(pad_touch["after"], "list") and "apple" not in pad_touch["after"]["accessibility"]

        if name == "matched":
            for item in ("list", "apple", "popup"):
                assert visible(touch["after"], item)
                assert touch["after"]["views"][item]["tag"] == owned["before"]["views"][item]["tag"]
            assert touch["after"]["accessibility"]["apple"] == "Apple"
            expect_open_changes(touch, [])
            expect_open_changes(outside, [[False, "outside-press"]])
            assert lane["renderer"]["failureTitles"] == []
        else:
            assert not visible(touch["after"], "list") and "apple" not in touch["after"]["accessibility"]
            expect_open_changes(touch, [[False, "outside-press"]])
            expect_open_changes(outside, [])
            failed, = lane["renderer"]["failureTitles"]
            assert failed.endswith(OWNED_TITLE)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    options = parser.add_mutually_exclusive_group()
    options.add_argument("--record", type=Path, help="Write a checked receipt from raw run files.")
    options.add_argument("--raw-run", type=Path, help="Compare the saved receipt with raw run files.")
    args = parser.parse_args()
    receipt = HERE / "observations.json"
    if args.record:
        result = summarize(args.record)
        validate(result)
        receipt.write_text(json.dumps(result, indent=2) + "\n")
    else:
        result = read(receipt)
        validate(result)
        if args.raw_run:
            assert result == summarize(args.raw_run)
    print("Verified the owned portal, unrelated same-point hit, plain wrapper and packed control.")
