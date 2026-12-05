"""Verify the exact retained iPhone Drawer inline-blur trace and one-member fault."""

import argparse
import hashlib
import json
from pathlib import Path
import runpy

HERE = Path(__file__).resolve().parent
FAULT = runpy.run_path(str(HERE / "fault.py"))
SOURCE = "73edb22307f5d03412a0ec7ade04307218597497"
UPSTREAM = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
REACT = {
    "matched": "3fbae51152ce86fd72922f7db85e4e6e72b431b0bdbebba2698eaf494e09245a",
    "fault": "399a09ec32c736af734cba846d249d441c413b7cf9750fa7e6a3502b792b2962",
}
UTILS = "0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0"
NATIVE_BEGIN = "UITextFieldTextDidBeginEditingNotification"
NATIVE_END = "UITextFieldTextDidEndEditingNotification"


def load(path):
    return json.loads(path.read_text())


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def responder(state):
    for name, editor in state["editors"].items():
        if editor["focused"]:
            assert state["responderIdentity"]
            assert any(node["class"] == "RCTUITextField" and node["id"] == name for node in state["focus"])
            return name
    assert all("RCTUITextField" not in item["class"] for item in state["focus"])
    return None


def geometry(state):
    scroll = state["scroll"]
    tail = [item["frame"][3] for item in state["tail"]]
    editor = state["frames"]["target-area"]
    body = state["frames"]["body"]
    padding = scroll["height"] - scroll["offset"] - (editor[1] + editor[3] - body[1]) - sum(tail)
    first = state["focus"][0]["class"] if state["focus"] else None
    return {"responder": responder(state), "firstResponderClass": first,
            "keyboard": state["keyboard"], "scroll": scroll,
            "target": editor, "body": body, "tail": tail, "padding": round(padding, 3)}


def normalize(directory):
    capture = load(directory / "capture.json")
    timeline = load(directory / "timeline.json")
    scenes = {}
    for trial in capture["trials"]:
        mode = trial["mode"]
        seed, tap = trial["actions"]
        assert seed["name"] == mode.split("-")[0] and tap["name"] == "target"
        down, up = tap["contact"]
        assert down["phase"] == "down" and up["phase"] == "up"
        assert tap["point"] == down["point"] == up["point"]
        before = tap["before"]
        trial_id = before["trial"]
        target_id = before["editors"]["target"]["identity"]
        assert before["editors"]["target"]["class"] == "RCTUITextField"
        assert tap["after"]["editors"]["target"]["identity"] == target_id
        chronology = []
        for row in timeline:
            at, state = row["at"], row["state"]
            if state["trial"] != trial_id or at < down["at"]:
                continue
            record = {"ms": at - up["at"], "event": row["event"], **geometry(state)}
            if "editor" in row:
                record["editor"] = next(
                    (key for key, editor in state["editors"].items() if editor["identity"] == row["editor"]), None)
            previous = chronology[-1] if chronology else None
            if (record["event"] == "layout" and previous
                    and all(previous.get(key) == value for key, value in record.items() if key != "ms")):
                continue
            chronology.append(record)

        def contact_sample(row):
            return {"ms": row["at"] - up["at"], "point": row["point"], "hit": row["hit"][:5],
                    "delivery": row["delivery"][:5], **geometry(row["state"])}

        scenes[mode] = {
            "initial": geometry(trial["initial"]), "before": geometry(before),
            "down": contact_sample(down), "up": contact_sample(up), "after": geometry(tap["after"]),
            "durationMs": round((up["touchTime"] - down["touchTime"]) * 1000, 2),
            "events": [{"event": row["event"], "ms": row["value"]["at"] - up["at"],
                        **{key: value for key, value in row["value"].items()
                           if key not in ("at", "mode", "trial", "nativeAt")}}
                       for row in tap["events"]],
            "timeline": chronology,
        }
    return {key: capture[key] for key in ("device", "identity", "retainedSha256", "restored")} | {
        "systemRestoration": load(directory / "system-restoration.json"), "hardware": load(directory / "hardware.json"),
        "clipboard": load(directory / "clipboard.json"), "scenes": scenes,
    }


def verify(receipt):
    assert receipt["sourceCommit"] == SOURCE and receipt["upstreamCommit"] == UPSTREAM
    assert receipt["faultMember"] == FAULT["MEMBER"]
    for lane in ("matched", "fault"):
        data = receipt[lane]
        assert data["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
        assert data["systemRestoration"]["power"] == "Shutdown"
        assert data["hardware"]["restoredOriginal"] and data["clipboard"]["matches"]
        assert data["identity"]["runtime"]["fabric"] and data["identity"]["runtime"]["hermes"]
        assert data["identity"]["packages"]["react"]["archiveSha256"] == REACT[lane]
        assert data["identity"]["packages"]["utils"]["archiveSha256"] == UTILS
        assert data["identity"]["fixtureSha256"] == sha(HERE / "App.jsx.template")
        for mode, scene in data["scenes"].items():
            assert scene["before"]["responder"] == mode.split("-")[0]
            assert scene["before"]["keyboard"][3] > 250
            for phase in ("down", "up"):
                assert scene[phase]["keyboard"] == scene["before"]["keyboard"]
                assert any(node["id"] in ("target", "target-area") for node in scene[phase]["hit"])
                assert any(node["id"] in ("target", "target-area") for node in scene[phase]["delivery"])
            for geometry_at in (scene["initial"], scene["before"], scene["after"]):
                assert abs(geometry_at["padding"] - 20) <= 1
                assert geometry_at["scroll"]["insetBottom"] == 0
            events = [row for row in scene["events"] if row.get("id") == "target"]
            assert [event["event"] for event in events].count("focus") == 1
            edits = [row for row in scene["timeline"] if row.get("editor") == "target"]
            assert edits[0]["event"] == NATIVE_BEGIN and edits[0]["responder"] == "target"
            if mode.endswith("-blur"):
                assert [event["event"] for event in events if event["event"] in ("focus", "blur-request", "blur")] == [
                    "focus", "blur-request", "blur"]
                focus, request, blur = [event for event in events if event["event"] in (
                    "focus", "blur-request", "blur")]
                assert focus["current"] and not request["current"]
                assert edits[0]["ms"] <= focus["ms"] <= request["ms"] <= blur["ms"]
                assert request["ms"] - focus["ms"] <= 3
                assert edits[-1]["event"] == NATIVE_END and edits[-1]["responder"] is None
                assert edits[0]["keyboard"] and edits[-1]["keyboard"]
                assert not any(event["event"] == "alignment" for event in scene["events"])
                assert scene["after"]["scroll"]["offset"] == scene["before"]["scroll"]["offset"]
                assert scene["after"]["responder"] is None
                assert scene["after"]["keyboard"] is None
            else:
                assert all(event["event"] != "blur-request" for event in events)
                assert scene["after"]["responder"] == "target"
                assert scene["after"]["keyboard"] == scene["before"]["keyboard"]
                commands = [event["args"] for event in scene["events"] if event["event"] == "alignment"]
                assert commands == [[{"y": 564, "animated": False}]]
                assert scene["before"]["scroll"]["offset"] == 540 and scene["after"]["scroll"]["offset"] == 564
    matched, fault = (receipt[key]["scenes"] for key in ("matched", "fault"))
    assert set(matched) == {"outside-blur", "outside-keep", "inside-blur", "inside-keep"}
    assert set(fault) == {"inside-blur", "inside-keep"}
    assert not matched["outside-blur"]["before"]["tail"]
    cold, primed = matched["outside-blur"], matched["inside-blur"]
    assert not cold["after"]["tail"]
    assert all(not row["tail"] for row in cold["timeline"])
    assert cold["before"]["scroll"]["height"] == cold["after"]["scroll"]["height"] == 960
    assert primed["before"]["tail"] == [36]
    assert primed["before"]["scroll"]["height"] == 996
    assert primed["after"]["scroll"]["height"] == 960 and not primed["after"]["tail"]
    assert any(row["keyboard"] and not row["tail"] and row["responder"] is None
               for row in primed["timeline"])
    for case in (matched["outside-keep"], matched["inside-keep"], fault["inside-keep"], fault["inside-blur"]):
        assert case["up"]["point"] == cold["up"]["point"] == primed["up"]["point"]
    stale = fault["inside-blur"]
    assert stale["before"]["scroll"]["height"] == 996 and stale["before"]["tail"] == [36]
    assert stale["after"]["scroll"]["height"] == 960 and not stale["after"]["tail"]
    release = next(row for row in stale["timeline"] if row.get("editor") == "target" and row["event"] == NATIVE_END)
    hide = next(row for row in stale["timeline"] if row["event"] == "UIKeyboardDidHideNotification")
    assert hide["tail"] == [36] and not hide["keyboard"]
    assert any(row["event"] == "layout" and release["ms"] <= row["ms"] < hide["ms"]
               and row["keyboard"] and row["responder"] is None and row["tail"] == [36]
               for row in stale["timeline"])
    assert all(row["tail"] == [36] for row in stale["timeline"] if row["ms"] < hide["ms"])
    assert next(row for row in stale["timeline"] if not row["tail"])["ms"] > hide["ms"]
    assert matched["outside-keep"]["after"]["tail"] and matched["inside-keep"]["after"]["tail"]
    assert fault["inside-keep"]["after"]["tail"] == matched["inside-keep"]["after"]["tail"]
    assert receipt["matched"]["device"] == receipt["fault"]["device"]
    assert receipt["matched"]["retainedSha256"] == receipt["fault"]["retainedSha256"]
    assert (receipt["matched"]["systemRestoration"]["matchingPreferences"]
            == receipt["fault"]["systemRestoration"]["matchingPreferences"])
    assert receipt["matched"]["clipboard"]["itemCount"] == receipt["fault"]["clipboard"]["itemCount"]


def raw(run):
    result = {"sourceCommit": SOURCE, "upstreamCommit": UPSTREAM, "faultMember": FAULT["MEMBER"],
              **{lane: normalize(run / lane) for lane in ("matched", "fault")}}
    files = {}
    for lane in ("matched", "fault"):
        archives = run / lane / "archives"
        for package in ("react", "utils"):
            archive, = archives.glob(f"rnbase-ui-{package}-*.tgz")
            assert sha(archive) == result[lane]["identity"]["packages"][package]["archiveSha256"]
            files[lane, package] = FAULT["contents"](archive)
    assert files["matched", "utils"] == files["fault", "utils"]
    left, right = files["matched", "react"], files["fault", "react"]
    assert left.keys() == right.keys()
    assert [member for member in left if left[member] != right[member]] == [FAULT["MEMBER"]]
    assert left[FAULT["MEMBER"]].replace(FAULT["CLEANUP"], FAULT["STALE"]) == right[FAULT["MEMBER"]]
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--record", type=Path)
    group.add_argument("--raw-run", type=Path)
    options = parser.parse_args()
    file = HERE / "observations.json"
    result = raw(options.record or options.raw_run) if options.record or options.raw_run else load(file)
    verify(result)
    if options.record:
        file.write_text(json.dumps(result, indent=2) + "\n")
    elif options.raw_run:
        assert load(file) == result
    print("Verified the two inline-blur paths, independent focus controls and the retained-spacer fault.")
