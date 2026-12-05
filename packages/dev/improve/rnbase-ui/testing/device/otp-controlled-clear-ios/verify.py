"""Verify controlled OTP edits, UIKit identities and the isolated fault."""

import argparse
import hashlib
import json
from pathlib import Path
import tarfile

from fault import MEMBER, omit_redirect

HERE = Path(__file__).resolve().parent
SOURCE = "aeb18372cbd9cf801659a063b89f1751663cb1ca"
UPSTREAM = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"


def read(path):
    return json.loads(path.read_text())


def sha(contents):
    return hashlib.sha256(contents).hexdigest()


def summarize_lane(directory):
    capture = read(directory / "capture.json")
    trace = read(directory / "native-trace.json")
    events = read(directory / "events.json")
    scenes = {}
    for trial in capture["trials"]:
        number = int(trial["id"].split(":")[0])
        scenes[trial["mode"]] = {
            "steps": {step["name"]: step for step in trial["steps"]},
            "events": [event for event in events if event["value"].get("trial") == number],
            "timeline": [sample for sample in trace if sample["trial"] == trial["id"]],
        }
    for package, identity in capture["identity"]["packages"].items():
        archive, = (directory / "archives").glob(f"rnbase-ui-{package}-*.tgz")
        assert identity["archiveSha256"] == sha(archive.read_bytes())
    return {
        "device": capture["device"], "identity": capture["identity"],
        "retainedSha256": capture["retainedSha256"], "restored": capture["restored"],
        "systemRestoration": read(directory / "system-restoration.json"),
        "clipboard": read(directory / "clipboard.json")["clipboard"], "scenes": scenes,
    }


def members(directory):
    archive, = (directory / "archives").glob("rnbase-ui-react-*.tgz")
    with tarfile.open(archive) as opened:
        return {member.name: opened.extractfile(member).read() for member in opened if member.isfile()}


def summarize(run):
    original, faulty = members(run), members(run / "fault")
    assert original.keys() == faulty.keys()
    assert [path for path in original if original[path] != faulty[path]] == [MEMBER]
    assert faulty[MEMBER] == omit_redirect(original[MEMBER])
    return {
        "sourceCommit": SOURCE, "upstreamCommit": UPSTREAM,
        "archiveMember": {"path": MEMBER, "matched": sha(original[MEMBER]), "fault": sha(faulty[MEMBER])},
        "matched": summarize_lane(run), "fault": summarize_lane(run / "fault"),
    }


def events(scene, name):
    return [event["value"] for event in scene["events"] if event["event"] == name]


def value(snapshot):
    return "".join(slot["text"] for _, slot in sorted(snapshot["slots"].items()))


def identities(snapshot):
    assert all(editor["class"] == "RCTUITextField" and editor["visible"] and not editor["marked"]
               for editor in snapshot["slots"].values()), snapshot
    return {slot: editor["identity"] for slot, editor in snapshot["slots"].items()}


def point(scene, name):
    return scene["steps"][name]["uiKit"]


def check_timed(scene, fault):
    initial = point(scene, "first-responder")
    assert initial["focus"] == "slot-1" and value(initial) == ""
    editors = identities(initial)
    assert len(editors) == len(set(editors.values())) == 6
    completed, = events(scene, "complete")
    scheduled, = events(scene, "scheduled")
    cleared, = events(scene, "external")
    assert completed["value"] == "111111" and completed["reason"] == "input-change"
    assert scheduled["delay"] == 300 and 290 <= cleared["at"] - scheduled["at"] <= 600
    assert cleared["value"] == "" and cleared["reason"] == "completion-timer"
    assert any(scheduled["at"] <= sample["at"] < cleared["at"] and sample["focus"] == "slot-6"
               and value(sample) == "111111" and identities(sample) == editors
               for sample in scene["timeline"])
    clean = point(scene, "after-timer")
    assert clean["at"] >= cleared["at"] and value(clean) == "" and identities(clean) == editors
    assert scene["steps"]["after-timer"]["edit"]["ok"]
    assert clean["focus"] == ("slot-6" if fault else "slot-1")
    observed_changes = [(event["value"], event["reason"]) for event in events(scene, "change")]
    key_events = [(event["slot"], event["key"]) for event in events(scene, "key")]
    if fault:
        assert key_events == [("slot-6", key) for key in ("9", "8", "Backspace", "Backspace")]
        assert observed_changes == [("111111", "input-change"), ("9", "input-change"), ("98", "input-change")]
        for name, text in (("nine", "9"), ("eight", "98"), ("backspace-one", "98"), ("backspace-two", "98")):
            assert point(scene, name)["focus"] == "slot-6" and value(point(scene, name)) == text
        return
    assert key_events == [("slot-1", "9"), ("slot-2", "8"), ("slot-3", "Backspace"), ("slot-2", "Backspace")]
    assert observed_changes == [
        ("111111", "input-change"), ("9", "input-change"), ("98", "input-change"),
        ("9", "keyboard"), ("", "keyboard"),
    ]
    for name, usage, sender, recipient, text in (
        ("nine", 38, "slot-1", "slot-2", "9"),
        ("eight", 37, "slot-2", "slot-3", "98"),
        ("backspace-one", 42, "slot-3", "slot-2", "9"),
        ("backspace-two", 42, "slot-2", "slot-1", ""),
    ):
        step = scene["steps"][name]
        assert step["key"]["usage"] == usage and step["key"]["before"]["focus"] == sender
        assert point(scene, name)["focus"] == recipient and value(point(scene, name)) == text
        assert identities(point(scene, name)) == editors


def check_external(scene, mode, fault):
    before, after = (point(scene, name) for name in ("focused-last", "updated"))
    target, text = {"cleared": ("slot-1", ""), "shortened": ("slot-3", "12"),
                    "trailing": ("slot-4", "")}[mode]
    assert before["focus"] == "slot-6"
    assert value(before) == ("123456" if mode == "trailing" else "111111")
    assert value(after) == text
    assert after["focus"] == ("slot-6" if fault else target)
    initial = identities(before)
    if mode == "trailing":
        assert set(initial) - set(after["slots"]) == {"slot-1", "slot-2", "slot-3"}
        assert {item["identifier"] for item in scene["steps"]["updated"]["accessibility"]} == {
            "slot-4", "slot-5", "slot-6",
        }
    assert identities(after) == {key: initial[key] for key in after["slots"]}
    assert len(after["slots"]) == (3 if mode == "trailing" else 6)
    changed, = events(scene, "external")
    assert changed["value"] == text and changed["reason"] == "apply"
    assert not events(scene, "change") and not events(scene, "complete")


def validate(report):
    assert report["sourceCommit"] == SOURCE and report["upstreamCommit"] == UPSTREAM
    assert report["archiveMember"]["path"] == MEMBER
    assert report["archiveMember"]["matched"] != report["archiveMember"]["fault"]
    matched, fault = report["matched"], report["fault"]
    assert matched["device"] == fault["device"] and matched["device"]["model"] == "iPhone 17e"
    assert matched["retainedSha256"] == fault["retainedSha256"]
    assert matched["identity"]["packages"]["utils"] == fault["identity"]["packages"]["utils"]
    assert matched["identity"]["runtime"]["scriptURL"] != fault["identity"]["runtime"]["scriptURL"]
    for lane, mutation in ((matched, False), (fault, True)):
        identity = lane["identity"]
        assert identity["reactNativeVersion"] == "0.88.1"
        assert identity["fixtureSha256"] == sha((HERE / "App.jsx.template").read_bytes())
        assert identity["runtime"]["fabric"] and identity["runtime"]["hermes"]
        assert lane["clipboard"]["matches"]
        assert lane["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
        preferences = lane["systemRestoration"]
        assert preferences["power"] == "Shutdown" and len(preferences["matchingPreferences"]) == 8
        assert preferences["matchingPreferences"] == matched["systemRestoration"]["matchingPreferences"]
        scenes = lane["scenes"]
        check_timed(scenes["timed"], mutation)
        for mode in ("cleared", "shortened", "trailing"):
            check_external(scenes[mode], mode, mutation)
    stock = matched["scenes"]["stock"]
    for name, text in (("nine", "9"), ("backspace-one", ""), ("backspace-empty", "")):
        assert point(stock, name)["focus"] == "stock-editor" and value(point(stock, name)) == text
    assert [event["key"] for event in events(stock, "key")] == ["9", "Backspace", "Backspace"]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    options = parser.add_mutually_exclusive_group()
    options.add_argument("--record", type=Path, help="Save verified data from both raw runs.")
    options.add_argument("--raw-run", type=Path, help="Compare the receipt with both raw runs.")
    args = parser.parse_args()
    path = HERE / "observations.json"
    report = summarize(args.record) if args.record else read(path)
    validate(report)
    if args.record:
        path.write_text(json.dumps(report, indent=2) + "\n")
    if args.raw_run:
        assert report == summarize(args.raw_run)
    print("Verified the OTP controlled edits, UIKit focus and the one-member fault.")
