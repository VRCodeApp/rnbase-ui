"""Verify and normalize retained UIKit OTP Form receipts offline."""

import argparse
import json
from pathlib import Path


HERE = Path(__file__).resolve().parent
SOURCE = "10a69c25198ec3959aa714d99d1645c572d836f9"
UPSTREAM = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
TITLE = "keeps focus on the first invalid field when auto-submit is blocked"
SLOTS = [f"slot-{i}" for i in range(1, 7)]
EXPECT = {
    "invalid": ("123456", "email", True, False, True),
    "valid": ("123456", "slot-6", False, True, True),
    "incomplete": ("12345", "slot-6", False, False, False),
    "manual": ("123456", "slot-6", False, False, True),
    "veto": ("", "slot-1", False, False, False),
}


def read(path):
    return json.loads(path.read_text())


def normalize_trial(trial, trace, fault):
    mode = trial["mode"]
    values, responder, invalid, submitted, complete = EXPECT[mode]
    if fault:
        assert mode == "invalid"
        responder = "slot-6"
    before, after, settled = [trial[name]["before"] for name in ("before", "after", "settled")]
    snapshots = (before, after, settled)
    editors = {*SLOTS, "email"}
    assert before["focus"] == "slot-1" and after["focus"] == settled["focus"] == responder
    assert all(set(state["slots"]) == editors for state in snapshots)
    for editor in editors:
        nodes = [state["slots"][editor] for state in snapshots]
        assert len({node["identity"] for node in nodes}) == 1
        assert all(node["class"] == "RCTUITextField" and node["visible"] and not node["marked"] for node in nodes)
    assert not any(before["slots"][slot]["text"] for slot in SLOTS)
    assert [after["slots"][slot]["text"] for slot in SLOTS] == list(values) + [""] * (6 - len(values))
    assert all(settled["slots"][slot]["text"] == after["slots"][slot]["text"] for slot in SLOTS)

    edit = trial["edit"]
    assert edit["ok"] and edit["before"]["focus"] == "slot-1"
    elapsed = [trial[key]["at"] - edit["at"] for key in ("after", "settled")]
    assert 450 <= elapsed[0] and elapsed[1] - elapsed[0] >= 600
    assert all(entry["focus"] == responder for entry in trace if
               entry["trial"] == trial["id"] and trial["after"]["at"] <= entry["at"] <= trial["settled"]["at"])

    before_email, after_email, settled_email = [state["slots"]["email"] for state in snapshots]
    email_text = "person@example.com" if mode == "valid" else ""
    hint = "Required" if invalid else None
    assert before_email["accessibilityHint"] is None and after_email["accessibilityHint"] == hint
    assert settled_email["accessibilityHint"] == hint
    assert all(node["text"] == node["accessibilityValue"] == email_text for node in (before_email, after_email, settled_email))
    assert all(node["accessibilityLabel"] == "Email" for node in (before_email, after_email, settled_email))
    assert before["emailBackground"] == "#ffffff"
    assert after["emailBackground"] == settled["emailBackground"] == ("#ffdde0" if invalid else "#ffffff")

    before_ax, after_ax = trial["beforeAX"], trial["afterAX"]
    assert any(node.get("identifier") == "email" and node.get("label") == "Email"
               and node.get("type") == "TextField" for node in before_ax)
    assert not any(node.get("identifier") == "email-error" for node in before_ax)
    assert any(node.get("identifier") == "email-error" and node.get("label") == "Required"
               for node in after_ax) == invalid
    after_ax_email, = [node for node in after_ax if node.get("identifier") == "email"]
    assert bool(after_ax_email.get("focused")) == (responder == "email")

    def events(name):
        return [row["value"] for row in trial["events"] if row["event"] == name]

    inserted = "12345" if mode == "incomplete" else "123456"
    actual_edit, = events("edit")
    assert (actual_edit["editor"], actual_edit["text"]) == ("slot-1", inserted)
    change, = events("change")
    assert (change["value"], change["reason"], change["veto"]) == (inserted, "input-change", mode == "veto")
    assert len(events("complete")) == int(complete)
    if complete:
        assert (events("complete")[0]["value"], events("complete")[0]["reason"]) == ("123456", "input-change")
    assert [event["error"] for event in events("validate-email")] == (
        ["Required"] if invalid else [None] if submitted else [])
    assert len(events("submit")) == len(events("form-submit")) == int(submitted)
    payloads = [event["values"] for event in events("form-submit")]
    if submitted:
        assert payloads == [{"email": email_text, "otp": "123456"}]
    return {
        "mode": mode,
        "focus": [state["focus"] for state in snapshots],
        "afterEditMs": elapsed,
        "slotText": [settled["slots"][slot]["text"] for slot in SLOTS],
        "sameEditors": True,
        "email": {
            "label": after_email["accessibilityLabel"], "hint": [before_email["accessibilityHint"], hint],
            "traits": [before_email["accessibilityTraits"], after_email["accessibilityTraits"]],
            "background": [before["emailBackground"], after["emailBackground"]],
            "axRequired": invalid, "axInputFocused": bool(after_ax_email.get("focused")),
        },
        "edit": {"editor": actual_edit["editor"], "text": inserted, "reason": change["reason"], "veto": change["veto"]},
        "validation": [event["error"] for event in events("validate-email")],
        "completionCount": len(events("complete")),
        "submitCount": len(events("submit")),
        "payloads": payloads,
        "focusEvents": [item["editor"] for item in events("focus")],
    }


def normalize_lane(run, fault=False):
    capture = read(run / "capture.json")
    identity = capture["identity"]
    assert capture["device"]["model"] == "iPhone 17e" and identity["reactNativeVersion"] == "0.88.1"
    assert identity["runtime"]["fabric"] and identity["runtime"]["hermes"]
    assert capture["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
    restoration = read(run / "system-restoration.json")
    assert len(restoration["matchingPreferences"]) == 8 and restoration["power"] == "Shutdown"
    clipboard = read(run / "clipboard.json")
    assert clipboard["ok"] and clipboard["clipboard"]["matches"]
    assert [trial["mode"] for trial in capture["trials"]] == (["invalid"] if fault else list(EXPECT))
    trace = read(run / "native-trace.json")
    return {
        "identity": identity,
        "device": capture["device"],
        "retainedSha256": capture["retainedSha256"],
        "restored": capture["restored"],
        "preferences": restoration["matchingPreferences"],
        "clipboard": clipboard["clipboard"],
        "scenes": {trial["mode"]: normalize_trial(trial, trace, fault) for trial in capture["trials"]},
    }


def verify(receipt):
    assert (receipt["sourceCommit"], receipt["upstreamCommit"], receipt["title"]) == (SOURCE, UPSTREAM, TITLE)
    matched, fault = receipt["matched"], receipt["fault"]
    for key in ("retainedSha256", "preferences", "device"):
        assert matched[key] == fault[key]
    a, b = (lane["identity"] for lane in (matched, fault))
    assert a["fixtureSha256"] == b["fixtureSha256"]
    assert a["packages"]["utils"] == b["packages"]["utils"]
    assert a["packages"]["react"]["archiveSha256"] != b["packages"]["react"]["archiveSha256"]
    assert "form/useNativeFormSubmit.native.js" in receipt["faultMember"]
    observed, control = (lane["scenes"]["invalid"] for lane in (matched, fault))
    assert observed["focus"] == ["slot-1", "email", "email"]
    assert control["focus"] == ["slot-1", "slot-6", "slot-6"]
    for scene in (observed, control):
        assert scene["email"]["hint"] == [None, "Required"] and scene["email"]["axRequired"]
        assert scene["slotText"] == list("123456") and scene["sameEditors"]
        assert scene["completionCount"] == 1 and scene["submitCount"] == 0 and scene["payloads"] == []
        assert scene["validation"] == ["Required"]
    assert matched["scenes"]["valid"]["payloads"] == [{"email": "person@example.com", "otp": "123456"}]
    assert all(matched["scenes"][mode]["submitCount"] == 0 and not matched["scenes"][mode]["validation"]
               for mode in ("incomplete", "manual", "veto"))
    print("Verified OTP completion, invalid Email first-responder ownership and the isolated Form focus fault.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group()
    action.add_argument("--record", type=Path)
    action.add_argument("--raw-run", type=Path)
    args = parser.parse_args()
    raw = args.record or args.raw_run
    archive = HERE / "observations.json"
    if raw:
        data = {
            "sourceCommit": SOURCE, "upstreamCommit": UPSTREAM, "line": 1579, "title": TITLE,
            "faultMember": "dist/native/form/useNativeFormSubmit.native.js",
            "matched": normalize_lane(raw / "final"), "fault": normalize_lane(raw / "fault", fault=True),
        }
        verify(data)
        rendered = json.dumps(data, indent=2) + "\n"
        if args.record:
            archive.write_text(rendered)
        else:
            assert rendered == archive.read_text()
    else:
        verify(read(archive))
