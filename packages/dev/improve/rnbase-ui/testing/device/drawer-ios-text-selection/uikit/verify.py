"""Compare stock paragraph ownership and selection controls in the retained app."""

import argparse
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
SOURCE = "14d88b422777722e8de99447cb084add4221ad2c"
UPSTREAM = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
EDITOR_IDS = ("readonly-control", "editable-control")
ROWS = {
    "204": "<Drawer.Viewport /> › does not clear text selection on touch swipe start",
    "2150": "<Drawer.Viewport /> › does not start swiping when adjusting regular text selection handles",
}


def read(path):
    return json.loads(path.read_text())


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def editor(snapshot, name):
    field, = [view for view in snapshot["views"][name]["textInputs"]
              if view["class"] in ("RCTUITextField", "RCTUITextView")]
    return field


def native_range(field):
    return field.get("range")


def view_state(snapshot):
    return {
        "at": snapshot["at"],
        "panelY": snapshot["views"]["panel"]["frame"][1],
        "paragraphFirstResponder": snapshot["views"]["stock-paragraph"]["firstResponder"],
        "paragraphGestures": snapshot["views"]["stock-paragraph"]["gestures"],
        "ranges": {name: native_range(editor(snapshot, name)) for name in EDITOR_IDS},
    }


def checkpoints(samples):
    if not samples:
        return []
    indices = {0, len(samples) - 1}
    indices.add(min(range(len(samples)), key=lambda index: samples[index]["panelY"]))
    indices.add(max(range(len(samples)), key=lambda index: samples[index]["panelY"]))
    for index, entry in enumerate(samples[1:], 1):
        if any(entry[key] != samples[index - 1][key]
               for key in ("paragraphFirstResponder", "paragraphGestures", "ranges")):
            indices.add(index)
    return [samples[index] for index in sorted(indices)]


def compact(snapshot):
    views = {}
    for name in ("panel", "stock-paragraph", "ordinary-surface", *EDITOR_IDS):
        original = snapshot["views"][name]
        view = {key: original[key] for key in ("class", "frame", "identity", "tag", "firstResponder")}
        if name == "stock-paragraph":
            view.update({key: original[key] for key in ("gestures", "interactions", "textInputs")})
            view["ancestry"] = [entry for entry in original["ancestry"] if entry[0] is not None]
        if name in EDITOR_IDS:
            view["textInputs"] = [{key: value for key, value in field.items()
                                  if key not in ("gestures", "interactions")}
                                 for field in original["textInputs"]]
        views[name] = view
    return {**snapshot, "views": views, "responders": [path[0] for path in snapshot["responders"]]}


def summarize_lane(run):
    capture = read(run / "capture.json")
    trace = [json.loads(line) for line in (run / "native-trace.ndjson").read_text().splitlines()]
    events = read(run / "events.json")
    cases = {}
    for trial in capture["trials"]:
        case = {}
        for step in trial["steps"]:
            start, end = step["started"], step["ended"]
            samples = [view_state(row) for row in trace
                       if row.get("trial") == trial["id"] and start <= row["at"] <= end]
            number = int(trial["id"].split(":")[0])
            delivered = [row for row in events if row["value"].get("trial") == number
                         and start <= row["value"]["at"] <= end + 500 and row["event"] != "lines"]
            name = step["name"]
            if name in case:
                name += "-reselect"
            case[name] = {**step, "before": compact(step["before"]), "after": compact(step["after"]),
                          "during": checkpoints(samples), "events": delivered}
        cases[f'{trial["mode"]}/{trial["name"]}'] = case
    reception = [row["value"] for row in events if row["event"] == "ready"]
    ready = {key: reception[-1][key] for key in ("scriptURL", "fabric", "hermes")}
    return {
        "device": capture["device"], "identity": capture.get("identity"), "runtime": ready,
        "retainedSha256": capture["retainedSha256"], "restored": capture["restored"],
        "systemRestoration": read(run / "system-restoration.json"),
        "clipboard": read(run / "clipboard.json"), "cases": cases,
    }


def summarize(run, stock_run):
    control, stock = summarize_lane(run), summarize_lane(stock_run)
    identity = control["identity"]
    assert identity and all(identity["runtime"][key] == value for key, value in control["runtime"].items())
    for package, details in identity["packages"].items():
        archive, = (run / "archives").glob(f"rnbase-ui-{package}-*.tgz")
        assert sha(archive) == details["archiveSha256"]
    if stock["identity"]:
        assert stock["identity"]["packages"] == identity["packages"]
        assert stock["identity"]["fixtureSha256"] == identity["fixtureSha256"]
    else:
        assert stock["runtime"] == control["runtime"]
    assert not (stock["cases"].keys() & control["cases"].keys())
    return {
        "sourceCommit": SOURCE, "upstreamCommit": UPSTREAM, "sourceRows": ROWS,
        "device": control["device"], "identity": identity, "probeSha256": sha(run / "selection-probe.dylib"),
        "stockRun": {key: value for key, value in stock.items() if key != "cases"},
        "controlRun": {key: value for key, value in control.items() if key != "cases"},
        "cases": stock["cases"] | control["cases"],
    }


def panel_motion(step):
    baseline = step["before"]["views"]["panel"]["frame"][1]
    return max(abs(row["panelY"] - baseline) for row in [
        view_state(step["before"]), *step["during"], view_state(step["after"]),
    ])


def swiping(step):
    return any(entry["event"] == "popup" and entry["value"]["swiping"] for entry in step["events"])


def contacts(step, scope):
    return [entry["value"]["phase"] for entry in step["events"]
            if entry["event"] == "touch" and entry["value"]["scope"] == scope]


def confirm_stock(cases):
    for mode in ("drawer", "plain", "nonselectable"):
        stock = cases[f"{mode}/stock-text"]
        held = stock["word-long-press"]
        selectable = mode != "nonselectable"
        for step in stock.values():
            for name in ("before", "after"):
                owner = step[name]["views"]["stock-paragraph"]
                assert owner["class"] == "RCTParagraphComponentView" and owner["textInputs"] == []
                assert ("UIEditMenuInteraction" in owner["interactions"]) == selectable
                assert any(gesture == "UILongPressGestureRecognizer"
                           for gesture, _ in owner["gestures"]) == selectable
        assert held["copyMenu"] == selectable
        if selectable:
            assert stock["copy"]["clipboard"] == "whole-paragraph"
            assert any(name == "UILongPressGestureRecognizer" and state in (1, 2)
                       for row in held["during"] for name, state in row["paragraphGestures"])
            surface = stock["stationary-surface"]
            assert contacts(surface, "surface")[0] == "start"
            assert panel_motion(surface) < 0.3 and not swiping(surface)
        else:
            assert held["clipboard"] == "unchanged"
    assert cases["drawer/stock-text"]["word-long-press"]["request"] == cases["plain/stock-text"]["word-long-press"]["request"]
    assert panel_motion(cases["drawer/stock-text"]["word-drag"]) > 40
    assert swiping(cases["drawer/stock-text"]["word-drag"])
    assert panel_motion(cases["plain/stock-text"]["word-drag"]) < 0.3


def confirm_controls(cases):
    readonly = cases["drawer/readonly-held"]["surface-start"]
    before = editor(readonly["before"], "readonly-control")
    after = editor(readonly["after"], "readonly-control")
    assert before["class"] == "RCTUITextView" and before["selectable"] and not before["editable"]
    assert before["firstResponder"] and after["firstResponder"]
    assert before["identity"] == after["identity"]
    assert native_range(before) == native_range(after) == [6, 11] and before["selected"] == "bravo"
    assert all(row["ranges"]["readonly-control"] == [6, 11] for row in readonly["during"])
    assert panel_motion(readonly) < 0.3 and not swiping(readonly)

    name = "editable-control"
    calibration = cases[f"drawer/{name}"]
    qualifying = []
    for action in ("end-handle", "handle-alternate"):
        control = calibration.get(action)
        if not control:
            continue
        earlier, later = (editor(control[when], name) for when in ("before", "after"))
        assert earlier["identity"] == later["identity"]
        assert native_range(earlier) == [6, 11] and earlier["selected"] == "bravo"
        box = control["handleFrame"]
        assert any(node["frame"] == box and node["class"].endswith("SelectionLollipopView")
                   for node in control["before"]["selectionViews"])
        px, py = control["request"][2:4]
        x, y, width, height = box
        assert x <= px <= x + width + 1 and y <= py <= y + height + 3
        if native_range(earlier) != native_range(later):
            assert native_range(later) == [6, 18] and later["selected"] == "bravo charli"
            assert any(row["ranges"][name] != [6, 11] for row in control["during"])
            assert panel_motion(control) < 0.3 and not swiping(control)
            assert contacts(control, "viewport") == ["start", "end"]
            field_before, field_after = (
                next(view for view in control[when]["views"][name]["textInputs"]
                     if view["class"] == "UIFieldEditor")
                for when in ("before", "after")
            )
            assert field_before["identity"] == field_after["identity"]
            assert native_range(field_before) == [6, 11] and native_range(field_after) == [6, 18]
            qualifying.append(action)
    assert qualifying


def validate(report):
    assert report["sourceCommit"] == SOURCE and report["upstreamCommit"] == UPSTREAM
    assert report["sourceRows"] == ROWS
    assert report["device"]["model"] == "iPhone 17e" and report["identity"]["reactNativeVersion"] == "0.88.1"
    assert report["identity"]["fixtureSha256"] == sha(HERE / "App.jsx.template")
    assert report["identity"]["runtime"]["fabric"] and report["identity"]["runtime"]["hermes"]
    stock, control = report["stockRun"], report["controlRun"]
    assert stock["retainedSha256"] == control["retainedSha256"]
    assert stock["device"] == control["device"] == report["device"]
    for replay in (stock, control):
        assert replay["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
        assert replay["systemRestoration"]["power"] == "Shutdown"
        assert len(replay["systemRestoration"]["matchingPreferences"]) == 8
        assert replay["clipboard"]["ok"]
    assert stock["systemRestoration"]["matchingPreferences"] == control["systemRestoration"]["matchingPreferences"]
    cases = report["cases"]
    confirm_stock(cases)
    confirm_controls(cases)
    control = cases["drawer/ordinary-swipe"]["surface-pan"]
    assert panel_motion(control) > 35 and swiping(control)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--record", type=Path, help="Save the checked receipt from a raw run.")
    source.add_argument("--raw-run", type=Path, help="Compare the saved receipt with a raw run.")
    parser.add_argument("--stock-run", type=Path, help="Raw run of the paragraph and held range scenes.")
    args = parser.parse_args()
    path = HERE / "observations.json"
    if (args.record or args.raw_run) and not args.stock_run:
        parser.error("--stock-run is required with a raw run")
    report = summarize(args.record, args.stock_run) if args.record else read(path)
    validate(report)
    if args.record:
        path.write_text(json.dumps(report, indent=2) + "\n")
    if args.raw_run:
        assert report == summarize(args.raw_run, args.stock_run)
    print("Verified stock selectable Text, UIKit selection controls and Drawer motion.")
