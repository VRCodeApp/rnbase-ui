"""Verify the measured Menubar touch matrix and its one-member control."""

import argparse
import hashlib
import json
from pathlib import Path
import tarfile

from capture import CASES, CONTROL_CASES
from fault import MEMBER, without_bar_guard

HERE = Path(__file__).resolve().parent
SOURCE = "5c8a547df56a5c644d084b9d6041553bb21c95f1"
UPSTREAM = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"


def read(path):
    return json.loads(path.read_text())


def sha(data):
    return hashlib.sha256(data).hexdigest()


def state(sample):
    return {key: value for key, value in sample["views"].items()
            if key in ("page", "menubar", "bar-cutout", "File-trigger", "Edit-trigger",
                       "File-popup", "Edit-popup", "File-positioner", "Edit-positioner",
                       "File-scroll", "Edit-scroll")}


def slim_state(sample):
    return {name: {key: value for key, value in view.items() if key != "hit"}
            for name, view in state(sample).items()}


def summarize_lane(run):
    capture = read(run / "capture.json")
    cases = []
    for case in capture["trials"]:
        before = case["before"]
        steps = []
        for step in case["steps"]:
            source = before["views"][step["target"]]
            steps.append({
                "action": step["action"], "target": step["target"], "point": step["point"],
                "hit": source["hit"], "gesture": step["dispatch"].get("executionProfile"),
                "pointerCount": step["dispatch"].get("pointerCount"),
                "durationMs": step["dispatch"].get("durationMs"),
                "events": step["events"], "after": slim_state(step["after"]),
            })
            before = step["after"]
        cases.append({
            "scenario": case["scenario"], "panTarget": case["target"],
            "viewport": case["before"]["viewport"],
            "before": slim_state(case["before"]), "steps": steps,
        })
    jest = read(run / "renderer.json")
    return {
        "device": capture["device"], "identity": capture["identity"], "restored": capture["restored"],
        "retainedSha256": capture["retainedSha256"], "systemRestoration": read(run / "system-restoration.json"),
        "cases": cases,
        "renderer": {"passed": jest["numPassedTests"],
                     "failed": [entry["fullName"] for suite in jest["testResults"]
                                for entry in suite["assertionResults"] if entry["status"] == "failed"]},
    }


def members(archive):
    with tarfile.open(archive) as source:
        return {item.name: source.extractfile(item).read() for item in source if item.isfile()}


def summarize(run):
    report = {}
    for name, directory in (("matched", run), ("fault", run / "fault")):
        report[name] = summarize_lane(directory)
        for package in ("react", "utils"):
            archive, = (directory / "archives").glob(f"rnbase-ui-{package}-*.tgz")
            assert sha(archive.read_bytes()) == report[name]["identity"]["packages"][package]["archiveSha256"]
    matched = members(run / "archives/rnbase-ui-react-0.1.0.tgz")
    fault = members(run / "fault/archives/rnbase-ui-react-0.1.0.tgz")
    assert matched.keys() == fault.keys()
    assert [key for key in matched if matched[key] != fault[key]] == [MEMBER]
    assert fault[MEMBER] == without_bar_guard(matched[MEMBER])
    return {
        "sourceCommit": SOURCE, "upstreamCommit": UPSTREAM,
        "archiveMember": {"path": MEMBER, "matched": sha(matched[MEMBER]), "fault": sha(fault[MEMBER])},
        **report,
    }


def events(step, name):
    return [entry["value"] for entry in step["events"] if entry["event"] == name]


def changes(step):
    return [[entry["name"], entry["open"], entry["reason"]] for entry in events(step, "open-change")]


def open_owner(sample):
    active = [name for name in ("File", "Edit") if sample.get(f"{name}-popup", {}).get("visible")]
    assert len(active) <= 1, active
    return active[0] if active else None


def check_contact(step):
    assert step["target"] in [entry[0] for entry in step["hit"]]
    start, = events(step, "touch-start")
    assert [start["x"], start["y"]] == step["point"]
    # Stock RCTScrollView may hit an internal UIKit view with no React tag.
    assert start["target"] in [entry[1] for entry in step["hit"] if entry[1] > 0], (start, step["hit"])
    assert start["contacts"] == 1
    ends = events(step, "touch-end") + events(step, "touch-cancel")
    assert len(ends) == 1 and ends[0]["identifier"] == start["identifier"]
    if step["action"] == "pan":
        assert step["gesture"] == "timed-pan" and step["pointerCount"] == 1
        assert step["durationMs"] == 700
        if events(step, "touch-end"):
            assert [ends[0]["x"], ends[0]["y"]] == [start["x"], start["y"] - 105]


def check_scroll(before, step, locked):
    after = step["after"]
    advance = after["page"]["offset"] - before["page"]["offset"]
    assert "ScrollView" in after["page"]["scrollClass"]
    assert after["page"]["tag"] == before["page"]["tag"]
    assert {"page", "menubar", "portal-host"} <= {entry[0] for entry in step["hit"]}
    if locked:
        assert abs(advance) < 0.2 and not events(step, "page-drag"), advance
    else:
        assert advance > 60 and len(events(step, "page-drag")) == 1, advance
    assert not changes(step) and not events(step, "item-click")
    owner = open_owner(before)
    assert owner == open_owner(after)
    if owner:
        key = f"{owner}-popup"
        assert before[key]["tag"] == after[key]["tag"]
        assert before[key]["frame"][2] == after[key]["frame"][2]
        if locked:
            assert before[key]["frame"] == after[key]["frame"]


def validate(report):
    assert report["sourceCommit"] == SOURCE and report["upstreamCommit"] == UPSTREAM
    assert report["archiveMember"]["path"] == MEMBER
    assert report["archiveMember"]["matched"] != report["archiveMember"]["fault"]
    matched, fault = report["matched"], report["fault"]
    assert matched["device"] == fault["device"]
    assert matched["retainedSha256"] == fault["retainedSha256"]
    assert matched["identity"]["packages"]["utils"] == fault["identity"]["packages"]["utils"]
    assert matched["identity"]["runtime"]["scriptURL"] != fault["identity"]["runtime"]["scriptURL"]
    matched_pans = {}
    for label in ("matched", "fault"):
        lane = report[label]
        assert lane["device"]["model"] == "iPhone 17e"
        assert lane["identity"]["reactNativeVersion"] == "0.88.1"
        assert lane["identity"]["runtime"]["fabric"] and lane["identity"]["runtime"]["hermes"]
        assert lane["identity"]["fixtureSha256"] == sha((HERE / "App.jsx.template").read_bytes())
        assert lane["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
        sys = lane["systemRestoration"]
        assert sys["power"] == "Shutdown" and len(sys["matchingPreferences"]) == 8
        assert sys["matchingPreferences"] == report["matched"]["systemRestoration"]["matchingPreferences"]
        cases = lane["cases"]
        plan = CASES if label == "matched" else CONTROL_CASES
        assert [(case["scenario"], case["panTarget"]) for case in cases] == [
            (scenario, target) for scenario, target, _ in plan
        ]
        closed_points = {}
        wide_points = {}
        for case in cases:
            wide = case["scenario"] in ("wide", "wide-kept", "handoff", "handoff-kept", "nonmodal")
            handoff = case["scenario"].startswith("handoff")
            steps = case["steps"]
            before = case["before"]
            assert before["page"]["offset"] == 0 and open_owner(before) is None
            assert visible(before, "Edit-trigger") == handoff
            for step in steps:
                check_contact(step)
            if case["scenario"] != "closed":
                opening, *steps = steps
                before = opening["after"]
                assert opening["target"] == "File-trigger"
                assert changes(opening) == [["File", True, "trigger-press"]]
                assert open_owner(before) == "File"
                width = case["viewport"][0]
                expected = width - 10 if wide else 240
                assert before["File-popup"]["frame"][2] == expected
                assert before["File-positioner"]["frame"][2] == expected
            if handoff:
                blocked, switched, *steps = steps
                assert blocked["target"] == switched["target"] == "Edit-trigger"
                check_scroll(before, blocked, True)
                before = switched["after"]
                assert sorted(changes(switched)) == [
                    ["Edit", True, "trigger-press"], ["File", False, "sibling-open"],
                ]
                assert open_owner(before) == "Edit" and before["Edit-popup"]["frame"][2] == 240
                if case["scenario"] == "handoff":
                    assert "File-popup" not in before and "File-positioner" not in before
            page_pan, *inside = steps
            assert page_pan["target"] == case["panTarget"]
            locked = label == "matched" and case["scenario"] in ("wide", "wide-kept")
            check_scroll(before, page_pan, locked)
            route = (case["scenario"], case["panTarget"])
            if label == "matched":
                assert route not in matched_pans
                matched_pans[route] = page_pan
            else:
                matched_pan = matched_pans[route]
                assert matched_pan["point"] == page_pan["point"]
                if case["scenario"] in ("narrow", "closed"):
                    assert abs(matched_pan["after"]["page"]["offset"] - page_pan["after"]["page"]["offset"]) < 2

            if case["scenario"] in ("wide", "wide-kept", "nonmodal"):
                assert wide_points.setdefault(page_pan["target"], page_pan["point"]) == page_pan["point"]
            if case["scenario"] == "closed":
                closed_points[page_pan["target"]] = page_pan["point"]
            if inside:
                assert len(inside) == 2
                list_pan, item = inside
                owner = open_owner(page_pan["after"])
                list_name = f"{owner}-scroll"
                assert list_pan["target"] == list_name
                assert f"{owner}-popup" in [entry[0] for entry in list_pan["hit"]]
                assert "page" not in [entry[0] for entry in list_pan["hit"]]
                assert not changes(list_pan) and len(events(list_pan, "list-drag")) == 1
                assert list_pan["after"]["page"]["offset"] == page_pan["after"]["page"]["offset"]
                assert list_pan["after"][list_name]["offset"] - page_pan["after"][list_name]["offset"] > 60
                assert open_owner(list_pan["after"]) == owner
                assert changes(item) == [[owner, False, "item-press"]] and open_owner(item["after"]) is None
                picked, = events(item, "item-click")
                assert item["target"] == f'{owner}-item-{picked["index"]}'

        assert all(wide_points[target] == point for target, point in closed_points.items())
        if label == "matched":
            assert lane["renderer"]["passed"] == 38
            assert not lane["renderer"]["failed"]
        else:
            assert lane["renderer"]["passed"] == 28
            assert len(lane["renderer"]["failed"]) == 10
            assert sum("covers the viewport width" in title for title in lane["renderer"]["failed"]) == 6
            assert sum("handing off between top-level" in title for title in lane["renderer"]["failed"]) == 3


def visible(state, name):
    return bool(state.get(name, {}).get("visible"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    options = parser.add_mutually_exclusive_group()
    options.add_argument("--record", type=Path, help="Write a checked receipt from raw capture directories.")
    options.add_argument("--raw-run", type=Path, help="Compare the saved receipt with both raw captures.")
    args = parser.parse_args()
    evidence = HERE / "observations.json"
    if args.record:
        data = summarize(args.record)
        validate(data)
        evidence.write_text(json.dumps(data, indent=2) + "\n")
    else:
        data = read(evidence)
        validate(data)
        if args.raw_run:
            assert data == summarize(args.raw_run)
    print("Verified measured Menubar offsets, ownership, hit targets, callbacks and the one-member fault.")
