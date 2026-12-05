"""Verify the retained iPhone Drawer keyboard touch routes and the packed tap fault."""

import argparse
from hashlib import sha256
import json
from pathlib import Path
import tarfile


HERE = Path(__file__).resolve().parent
SOURCE = "6c48eb5a208e923493516c5d6288f71cab43eec4"
UPSTREAM = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
FAULT_MEMBER = "package/dist/native/drawer/content/NativeDrawerKeyboardScrollView.native.js"


def load(path):
    return json.loads(path.read_text())


def first_id(path):
    return next((node["id"] for node in path if node["id"]), None)


def state(sample):
    scroll = sample["scroll"]
    return {
        "editor": sample["editor"],
        "focus": first_id(sample["focus"]),
        "focusClass": sample["focus"][0]["class"] if sample["focus"] else None,
        "keyboard": sample["keyboard"],
        "frames": sample["frames"],
        "scroll": scroll,
    }


def action(row):
    before, after = row["before"], row["after"]
    down, up = row["contact"][0], row["contact"][-1]
    assert before["trial"] == after["trial"] == down["state"]["trial"] == up["state"]["trial"]
    assert [down["phase"], up["phase"]] == ["down", "up"]
    assert [down["point"], up["point"]] == [row["start"], row["plannedEnd"]]
    assert before["editor"]["identity"] == after["editor"]["identity"] == down["state"]["editor"]["identity"]
    assert up["touchTime"] >= down["touchTime"]
    events = [{"event": event["event"], "msFromLift": event["value"]["at"] - up["at"],
               **{key: value for key, value in event["value"].items() if key not in ("at", "trial", "mode")}}
              for event in row["events"]]
    return {
        "points": [down["point"], up["point"]],
        "durationMs": round((up["touchTime"] - down["touchTime"]) * 1000, 1),
        "hit": [first_id(down["hit"]), first_id(up["hit"])],
        "delivery": [first_id(down["delivery"]), first_id(up["delivery"])],
        "hitClasses": [[node["class"] for node in sample["hit"] if node["id"]]
                       for sample in (down, up)],
        "before": state(before),
        "atLift": state(up["state"]),
        "after": state(after),
        "events": events,
    }


def normalize(path):
    capture = load(path / "capture.json")
    identity = capture["identity"]
    assert capture["device"]["model"] == "iPhone 17e" and identity["reactNativeVersion"] == "0.88.1"
    assert identity["runtime"]["fabric"] and identity["runtime"]["hermes"]
    assert capture["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
    preferences = load(path / "system-restoration.json")
    assert preferences["power"] == "Shutdown" and len(preferences["matchingPreferences"]) == 8
    clipboard = load(path / "clipboard.json")
    hardware = load(path / "hardware.json")
    assert clipboard["matches"] and hardware["restoredOriginal"]
    for name, descriptor in identity["packages"].items():
        archive, = (path / "archives").glob(f"rnbase-ui-{name}-*.tgz")
        assert sha256(archive.read_bytes()).hexdigest() == descriptor["archiveSha256"]
    return {
        "device": capture["device"],
        "identity": identity,
        "retainedSha256": capture["retainedSha256"],
        "preferences": preferences["matchingPreferences"],
        "clipboard": clipboard,
        "hardware": hardware,
        "restored": capture["restored"],
        "scenes": {
            f'{trial["label"]}/{step["label"]}': action(step)
            for trial in capture["trials"] for step in trial["actions"]
        },
    }


def events(step, name):
    return [row for row in step["events"] if row["event"] == name]


def editor_focused(state):
    return state["focus"] in ("editor", "editor-area")


def verify(receipt):
    assert (receipt["sourceCommit"], receipt["upstreamCommit"]) == (SOURCE, UPSTREAM)
    matched, fault = receipt["matched"], receipt["fault"]
    for key in ("retainedSha256", "preferences", "device"):
        assert matched[key] == fault[key]
    a, b = matched["identity"], fault["identity"]
    assert a["fixtureSha256"] == b["fixtureSha256"]
    assert a["packages"]["utils"] == b["packages"]["utils"]
    assert a["packages"]["react"]["archiveSha256"] != b["packages"]["react"]["archiveSha256"]
    assert receipt["faultMember"] == FAULT_MEMBER
    scenes = matched["scenes"]

    for name in ("direct", "scroll"):
        appeared = scenes[f"{name}/focus-editor"]
        assert editor_focused(appeared["after"]) and appeared["after"]["keyboard"][3] > 250
        tap = scenes[f"{name}/first-item-tap"]
        assert tap["hit"] == tap["delivery"] == ["item", "item"]
        assert tap["before"]["frames"]["item"] == tap["atLift"]["frames"]["item"]
        assert tap["before"]["keyboard"] == tap["atLift"]["keyboard"]
        invoked, = events(tap, "activate")
        assert invoked["keyboard"]["height"] > 250 and invoked["focused"]
        assert len(events(tap, "blur")) == 1
        assert invoked["msFromLift"] <= events(tap, "blur")[0]["msFromLift"]
        assert tap["after"]["keyboard"] is None and not editor_focused(tap["after"])

    tap = scenes["scroll/first-item-tap"]
    before, after = tap["before"]["scroll"], tap["after"]["scroll"]
    assert before["height"] > after["height"] and before["offset"] > after["offset"]
    assert tap["atLift"]["scroll"] == before
    assert events(tap, "activate")[0]["contentHeight"] == before["height"]
    assert after["height"] - after["viewport"] == after["offset"] == 20
    assert len(events(scenes["scroll/focus-editor"], "scroll-command")) == 1

    for name in ("lift", "plain-lift"):
        cross = scenes[f"{name}/cross-lift"]
        assert cross["hit"] == ["editor", "item"] and cross["delivery"] == ["editor", "editor"]
        start, end = cross["points"]
        assert [end[0] - start[0], end[1] - start[1]] == [5, 5]
        assert not editor_focused(cross["before"]) and editor_focused(cross["after"])
        assert cross["after"]["keyboard"][3] > 250
        assert len(events(cross, "focus")) == 1 and not events(cross, "activate")
        assert not events(cross, "scroll-command")
        fresh = scenes[f"{name}/fresh-neighbor-tap"]
        assert fresh["hit"] == fresh["delivery"] == ["item", "item"]
        assert len(events(fresh, "activate")) == 1
    assert scenes["lift/cross-lift"]["points"] == scenes["plain-lift/cross-lift"]["points"]

    for disabled, enabled in (("disabled-input", "eligible-input"), ("disabled-multiline", "enabled-multiline")):
        off, on = [scenes[f"{name}/same-editor-tap"] for name in (disabled, enabled)]
        assert off["points"] == on["points"]
        assert not off["before"]["editor"]["editable"] and on["before"]["editor"]["editable"]
        assert off["before"]["editor"]["class"] == on["before"]["editor"]["class"]
        assert off["after"]["keyboard"] is None
        if disabled == "disabled-input":
            assert not editor_focused(off["after"]) and off["after"]["focusClass"] is None
        else:
            assert editor_focused(off["after"]) and off["after"]["focusClass"] == "RCTUITextView"
        assert not events(off, "focus") and not events(off, "activate") and not events(off, "scroll-command")
        assert editor_focused(on["after"]) and on["after"]["keyboard"][3] > 250

    first = fault["scenes"]["scroll/first-item-tap"]
    second = fault["scenes"]["scroll/second-item-tap"]
    assert first["points"] == tap["points"] and first["before"]["scroll"] == tap["before"]["scroll"]
    assert first["hit"] == first["delivery"] == ["item", "item"] and first["before"]["keyboard"] == tap["before"]["keyboard"]
    assert not events(first, "activate") and first["after"]["keyboard"] is None
    assert second["before"]["keyboard"] is None and len(events(second, "activate")) == 1
    print("Verified first-tap activation, the stock cross-target focus route, disabled controls and the isolated scrolling fault.")


def archive_members(path):
    with tarfile.open(path) as archive:
        return {item.name: sha256(archive.extractfile(item).read()).hexdigest()
                for item in archive if item.isfile()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    command = parser.add_mutually_exclusive_group()
    command.add_argument("--record", type=Path)
    command.add_argument("--raw-run", type=Path)
    args = parser.parse_args()
    output = HERE / "observations.json"
    run = args.record or args.raw_run
    if run:
        name = "rnbase-ui-react-0.1.0.tgz"
        a, b = [archive_members(run / lane / "archives" / name) for lane in ("final", "fault")]
        assert a.keys() == b.keys() and [member for member in a if a[member] != b[member]] == [FAULT_MEMBER]
        receipt = {
            "sourceCommit": SOURCE, "upstreamCommit": UPSTREAM, "faultMember": FAULT_MEMBER,
            "matched": normalize(run / "final"), "fault": normalize(run / "fault"),
        }
        verify(receipt)
        text = json.dumps(receipt, indent=2) + "\n"
        if args.record:
            output.write_text(text)
        else:
            assert output.read_text() == text
    else:
        verify(load(output))
