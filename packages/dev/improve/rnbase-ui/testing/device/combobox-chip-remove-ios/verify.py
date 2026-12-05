"""Verify retained iPhone ChipRemove touch, value, popup, and UIKit focus receipts."""

import argparse
import hashlib
import json
from pathlib import Path
import tarfile

HERE = Path(__file__).resolve().parent
SOURCE = "1b608a0c75914d54ec8e171d3534fb6064fec097"
UPSTREAM = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
BLOB = "6998c35de2b41d400dc0fe2bbbd0c568efd4599f"
MEMBER = "package/dist/native/combobox/chip-remove/ComboboxChipRemove.native.js"
FOCUS_COMMAND = b"        store.context.inputRef.current?.focus();\n"
REACT = {
    "matched": "642098dd8ad7ec337490986bd84d9b4d15e120a6688639a0c1884dcdd5969788",
    "matched-focused": "642098dd8ad7ec337490986bd84d9b4d15e120a6688639a0c1884dcdd5969788",
    "fault": "8fa07941d9081d91153049a79c08b77bfe3dd7e3048815bf00d726c86b914116",
}
UTILS = "0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0"


def load(path):
    return json.loads(path.read_text())


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def host_summary(host):
    return {
        **{key: host[key] for key in ("class", "tag", "identity", "frame", "hidden", "selected",
                                     "firstResponder", "axHidden", "isAccessibilityElement")},
        "ancestors": [node["id"] for node in host["path"] if node["id"]],
    }


def snapshot(raw):
    hosts = raw["hosts"]
    marker = hosts.get("selected-values", {}).get("label")
    return {
        "values": json.loads(marker) if marker else None,
        "responder": {
            "identity": raw["responderIdentity"],
            "class": raw["focus"][0]["class"] if raw["focus"] else None,
            "path": [node["id"] for node in raw["focus"] if node["id"]],
        },
        "keyboard": raw["keyboard"],
        "hosts": {name: host_summary(host) for name, host in hosts.items() if name != "selected-values"},
    }


def touches(action):
    down, up = action["contact"]
    after, before = action["after"], action["before"]
    assert before["trial"] == after["trial"] == down["state"]["trial"] == up["state"]["trial"]
    assert [down["phase"], up["phase"]] == ["down", "up"]
    assert action["point"] == down["point"] == up["point"]
    return {
        "name": action["name"], "point": action["point"],
        "durationMs": round((up["touchTime"] - down["touchTime"]) * 1000, 2),
        **{key: action["dispatch"][key] for key in ("uiautomationDiagnostic", "verifiedByUIKitContact")
           if key in action["dispatch"]},
        "phases": [
            {"phase": row["phase"], "hit": row["hit"][:5], "delivery": row["delivery"][:5],
             "focus": snapshot(row["state"])["responder"]}
            for row in (down, up)
        ],
        "before": snapshot(before), "after": snapshot(after),
        "events": [
            {"event": row["event"], "ms": row["data"]["at"] - up["at"],
             **{key: value for key, value in row["data"].items() if key not in ("at", "mode", "trial")}}
            for row in action["events"]
        ],
    }


def accessibility(trial, name):
    fields = {"identifier", "type", "label", "value", "selected", "enabled", "traits", "rect"}
    return [{key: value for key, value in node.items() if key in fields} for node in trial.get(name, [])]


def normalize(root):
    cap = load(root / "capture.json")
    timeline = load(root / "timeline.json")
    scenes = {}
    for trial in cap["trials"]:
        by_name = {}
        for index, action in enumerate(trial["actions"]):
            if action.get("missing"):
                by_name[action["name"]] = {"name": action["name"], "missing": True}
                continue
            summary = touches(action)
            base = action["contact"][-1]["at"]
            begin = action["contact"][0]["at"]
            next_contact = next((later["contact"][0]["at"] for later in trial["actions"][index+1:]
                                 if "contact" in later), None)
            end = (next_contact - 1 if next_contact else
                   max(up["at"] for up in action["contact"]) + 700)
            transitions = []
            for row in timeline:
                if row["state"]["trial"] != action["before"]["trial"] or not begin <= row["at"] <= end:
                    continue
                if row["event"] not in ("UITextFieldTextDidBeginEditingNotification",
                                         "UITextFieldTextDidEndEditingNotification"):
                    continue
                transitions.append({
                    "event": row["event"], "ms": row["at"] - base,
                    "editor": row["editor"], "responder": snapshot(row["state"])["responder"],
                })
            summary["nativeEditing"] = transitions
            by_name[action["name"]] = summary
        scenes[trial["mode"]] = {
            "initial": snapshot(trial["initial"]), "actions": by_name,
            **{name: accessibility(trial, name) for name in ("axBefore", "axAfter", "axReselected") if name in trial},
        }
    return {key: cap[key] for key in ("device", "identity", "retainedSha256", "restored")} | {
        "preferences": load(root / "system-restoration.json"), "clipboard": load(root / "clipboard.json"),
        "scenes": scenes,
    }


def members(archive):
    with tarfile.open(archive) as data:
        return {entry.name: hashlib.sha256(data.extractfile(entry).read()).digest()
                for entry in data if entry.isfile()}


def raw(run):
    data = {"sourceCommit": SOURCE, "upstreamCommit": UPSTREAM, "upstreamBlob": BLOB, "faultMember": MEMBER}
    archives = {}
    for lane in ("matched", "fault", "matched-focused"):
        folder = run / lane
        data[lane] = normalize(folder)
        for package in ("react", "utils"):
            archive, = (folder / "archives").glob(f"rnbase-ui-{package}-*.tgz")
            assert sha(archive) == data[lane]["identity"]["packages"][package]["archiveSha256"]
            archives[lane, package] = archive
    assert len({sha(archives[lane, "utils"]) for lane in ("matched", "fault", "matched-focused")}) == 1
    assert sha(archives["matched", "react"]) == sha(archives["matched-focused", "react"])
    parent, fault = (archives[lane, "react"] for lane in ("matched", "fault"))
    left, right = members(parent), members(fault)
    assert left.keys() == right.keys()
    assert [name for name in left if left[name] != right[name]] == [MEMBER]
    with tarfile.open(parent) as baseline, tarfile.open(fault) as control:
        original = baseline.extractfile(MEMBER).read()
        assert original.count(FOCUS_COMMAND) == 1
        assert original.replace(FOCUS_COMMAND, b"", 1) == control.extractfile(MEMBER).read()
    return data


def events(action, name):
    return [row for row in action["events"] if row["event"] == name]


def has_focus(state):
    field = state["hosts"].get("backing-editor")
    return bool(field and field["firstResponder"] and "editor" in state["responder"]["path"])


def tag(state, name):
    return state["hosts"][name]["tag"]


def identity(state, name):
    return state["hosts"][name]["identity"]


def verify(receipt):
    assert (receipt["sourceCommit"], receipt["upstreamCommit"], receipt["upstreamBlob"], receipt["faultMember"]) == (
        SOURCE, UPSTREAM, BLOB, MEMBER)
    for lane in ("matched", "fault", "matched-focused"):
        data = receipt[lane]
        assert data["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
        assert data["preferences"]["power"] == "Shutdown" and data["clipboard"]["matches"]
        assert data["identity"]["runtime"]["fabric"] and data["identity"]["runtime"]["hermes"]
        assert data["identity"]["packages"]["react"]["archiveSha256"] == REACT[lane]
        assert data["identity"]["packages"]["utils"]["archiveSha256"] == UTILS
        assert data["identity"]["fixtureSha256"] == sha(HERE / "App.jsx.template")
        for mode, scene in data["scenes"].items():
            for name, action in scene["actions"].items():
                assert not action.get("missing")
                for phase in action["phases"]:
                    targets = {node["id"] for node in phase["hit"]}
                    delivered = {node["id"] for node in phase["delivery"]}
                    if mode == "disabled":
                        assert targets & {name, "chip-apple", "chips"}
                        assert delivered & {name, "chip-apple", "chips"}
                    else:
                        assert name in targets and name in delivered, (name, phase)
    assert receipt["matched"]["retainedSha256"] == receipt["fault"]["retainedSha256"]
    assert receipt["matched"]["preferences"]["matchingPreferences"] == receipt["fault"]["preferences"]["matchingPreferences"]
    assert receipt["matched"]["device"] == receipt["fault"]["device"]

    assert receipt["matched"]["device"] == receipt["matched-focused"]["device"]
    assert receipt["matched"]["retainedSha256"] == receipt["matched-focused"]["retainedSha256"]
    assert (receipt["matched"]["preferences"]["matchingPreferences"]
            == receipt["matched-focused"]["preferences"]["matchingPreferences"])

    def controlled_value(action, value, reason, canceled=False):
        assert [(row["value"], row["reason"], row["canceled"]) for row in events(action, "value-change")] == [
            (value, reason, canceled)]
        assert action["after"]["values"] == (action["before"]["values"] if canceled else value)

    def same_hosts(action, *names):
        for name in names:
            before, after = action["before"], action["after"]
            assert tag(before, name) == tag(after, name)
            assert identity(before, name) == identity(after, name)
            assert not before["hosts"][name]["hidden"] and not after["hosts"][name]["hidden"]

    def keep_popup(action):
        same_hosts(action, "popup", "list", "option-apple", "option-banana", "backing-editor")
        assert not events(action, "open-change") and not events(action, "popup-unmount")
        popup = action["before"]["hosts"]["popup"]
        x, y, w, h = popup["frame"]
        px, py = action["point"]
        assert not (x <= px < x + w and y <= py < y + h)
        assert "popup" not in action["before"]["hosts"]["remove-apple"]["ancestors"]

    def opened(actions):
        trigger = actions["trigger"]
        assert "popup" not in trigger["before"]["hosts"] and "popup" in trigger["after"]["hosts"]
        assert [(row["open"], row["reason"]) for row in events(trigger, "open-change")] == [
            (True, "trigger-press")]

    matched, fault, focus = [receipt[lane]["scenes"] for lane in ("matched", "fault", "matched-focused")]
    assert set(matched) == {"181", "202", "235", "veto", "outside", "read-only", "disabled"}
    assert set(fault) == {"181", "202", "235", "235-focused"}
    assert set(focus) == {"235-focused"}
    for scenes in (matched, fault):
        standalone = scenes["181"]["actions"]["remove-apple"]
        assert not has_focus(standalone["before"])
        assert has_focus(standalone["after"]) == (scenes is matched)
        assert len(events(standalone, "editor-focus")) == (1 if scenes is matched else 0)
        assert "popup" not in standalone["after"]["hosts"]
        assert not events(standalone, "open-change")
        same_hosts(standalone, "backing-editor", "chip-apple", "remove-apple")
        controlled_value(standalone, [], "chip-remove-press")

        external = scenes["202"]["actions"]
        opened(external)
        remove = external["remove-apple"]
        controlled_value(remove, [], "chip-remove-press")
        keep_popup(remove)
        same_hosts(remove, "chip-apple", "remove-apple")
        assert "popup" not in remove["before"]["hosts"]["backing-editor"]["ancestors"]
        assert has_focus(remove["before"]) and has_focus(remove["after"])
        assert remove["before"]["responder"] == remove["after"]["responder"]
        assert not events(remove, "editor-focus") and not events(remove, "editor-blur")

    for scenes, mode in ((matched, "235"), (fault, "235"), (focus, "235-focused"), (fault, "235-focused")):
        actions = scenes[mode]["actions"]
        opened(actions)
        assert not has_focus(actions["trigger"]["after"])
        remove = actions["remove-apple"]
        assert has_focus(remove["before"]) == (mode == "235-focused")
        assert has_focus(remove["after"]) == (scenes is not fault or mode == "235-focused")
        if mode == "235-focused":
            setup = actions["editor"]
            assert not has_focus(setup["before"])
            assert len(events(setup, "editor-focus")) == 1 and not events(setup, "open-change")
            assert remove["before"]["responder"] == remove["after"]["responder"]
            assert all(phase["focus"] == remove["before"]["responder"] for phase in remove["phases"])
            assert not events(remove, "editor-blur") and not events(remove, "editor-focus")
        keep_popup(remove)
        assert "popup" in remove["before"]["hosts"]["backing-editor"]["ancestors"]
        assert "remove-apple" not in remove["after"]["hosts"] and "chip-apple" not in remove["after"]["hosts"]
        assert remove["before"]["hosts"]["option-apple"]["selected"]
        assert not remove["after"]["hosts"]["option-apple"]["selected"]
        controlled_value(remove, [], "chip-remove-press")

        reselect = actions["option-apple"]
        controlled_value(reselect, ["apple"], "item-press")
        assert reselect["after"]["hosts"]["option-apple"]["selected"]
        assert tag(reselect["after"], "remove-apple") != tag(remove["before"], "remove-apple")
        assert not events(reselect, "open-change")
        if has_focus(remove["after"]):
            assert reselect["after"]["responder"] == remove["after"]["responder"]

    for stage, selected in (("axBefore", True), ("axAfter", False), ("axReselected", True)):
        tree = matched["235"][stage]
        apple, = [node for node in tree if node["identifier"] == "option-apple"]
        assert apple.get("selected", False) == selected
        assert any(node["identifier"] == "popup" for node in tree)
        assert any(node["identifier"] == "remove-apple" for node in tree) == selected

    veto = matched["veto"]["actions"]["remove-apple"]
    controlled_value(veto, [], "chip-remove-press", canceled=True)
    keep_popup(veto)
    same_hosts(veto, "chip-apple", "remove-apple")
    assert veto["after"]["hosts"]["option-apple"]["selected"]
    outside = matched["outside"]["actions"]["outside"]
    assert len(events(outside, "outside")) == 1 and not events(outside, "value-change")
    assert [(row["open"], row["reason"]) for row in events(outside, "open-change")] == [
        (False, "outside-press")]
    assert "list" not in outside["after"]["hosts"] and outside["after"]["values"] == ["apple"]
    for mode in ("read-only", "disabled"):
        action = matched[mode]["actions"]["remove-apple"]
        assert not events(action, "value-change")
        assert action["after"]["values"] == ["apple", "banana"]
        same_hosts(action, "chip-apple", "remove-apple")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--record", type=Path)
    group.add_argument("--raw-run", type=Path)
    options = parser.parse_args()
    path = HERE / "observations.json"
    data = raw(options.record or options.raw_run) if options.record or options.raw_run else load(path)
    verify(data)
    if options.record:
        path.write_text(json.dumps(data, indent=2) + "\n")
    elif options.raw_run:
        assert load(path) == data
    print("Verified retained Combobox ChipRemove focus, selection, popup and fault.")
