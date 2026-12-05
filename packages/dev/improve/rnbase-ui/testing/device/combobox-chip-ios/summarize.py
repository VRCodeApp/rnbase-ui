"""Validate the observed event and responder identities and condense both replays."""

from pathlib import Path
import hashlib
import json
import sys

SOURCE = "33efef6f032d63f4bdfd75a51a2964e3f909f372"
UPSTREAM = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
CHIP_TEST = "src/combobox/chip/ComboboxChip.test.tsx"
SUITE = "<Combobox.Chip /> › interaction behavior › "
TITLES = {
    215: "does not dismiss the popup when clicking a chip (outsidePress is blocked)",
    243: "closes the popup when a chip receives focus",
    276: "should handle keyboard navigation when enabled",
    318: "returns focus to the input for activation, vertical navigation, and text entry",
    450: "focuses the next chip after removing a chip rendered from the value",
}


def read(path):
    return json.loads(path.read_text())


def event_details(value):
    keys = ("name", "target", "sameTarget", "open", "reason", "id", "canceled", "key", "text", "selected")
    return {key: value[key] for key in keys if key in value}


def compact(path):
    capture, events = read(path / "capture.json"), read(path / "events.json")
    assert capture["restored"]["fileHashesMatch"] and capture["restored"]["power"] == "Shutdown"
    system = read(path / "system-restoration.json")
    assert system["power"] == "Shutdown"
    trials = {}
    for trial in capture["trials"]:
        name = trial["host"] + "-" + trial["case"]
        checkpoints = {}
        previous = None
        for packet in trial["checkpoints"]:
            state, action, count = packet["uikit"], packet["action"], packet["eventCount"]
            relevant = [] if previous is None else events[previous:count]
            checkpoint = {
                "firstResponder": state["firstResponder"],
                "firstResponderClass": state["firstResponderClass"],
                "focusedItem": state["focusedItem"],
                "focusedItemClass": state["focusedItemClass"],
                "focusSystem": state["focusSystem"],
                "voiceOver": [state["voiceOverRunning"], state["voiceOverFocusedElement"]],
                "listMounted": "chip-list" in state["items"],
            }
            if action in {"focus-editor", "apple-ref", "chip-touch", "engine-request"}:
                checkpoint["apple"] = state["items"]["chip-apple"]
                checkpoint["hitAtAppleCenter"] = [state["hitAtAppleCenter"], state["hitTag"]]
            if packet.get("ax"):
                checkpoint["ax"] = [
                    {key: item[key] for key in ("identifier", "label", "type", "role", "focused") if key in item}
                    for item in packet["ax"]
                ]
            if action in {"forward-delete", "original-mount", "printable-after-ref", "a", "Space", "Enter"}:
                checkpoint["editorText"] = {
                    key: item["text"] for key, item in state["items"].items()
                    if key.startswith("chip-") or key == "editor"
                }
            if relevant:
                checkpoint["events"] = [
                    {"event": row["event"], **event_details(row["value"])}
                    for row in relevant if row.get("value", {}).get("trial") == trial["case"]
                    and row["value"].get("host") == trial["host"]
                ]
            checkpoints[action] = checkpoint
            previous = count
        if "appleTap" in trial:
            checkpoints["chip-touch"]["coordinates"] = trial["appleTap"]
        trials[name] = checkpoints
    return {
        "identity": capture["identity"], "device": capture["device"],
        "retainedSha256": capture["retainedSha256"], "restored": capture["restored"],
        "systemRestoration": system, "trials": trials,
        "observerSha256": hashlib.sha256((path / "focus-probe.dylib").read_bytes()).hexdigest(),
    }


def require_focus_close(sample, canceled):
    assert sample["firstResponder"] == "chip-apple"
    assert sample["listMounted"] == canceled
    request, = [event for event in sample["events"] if event["event"] == "focusRequest"]
    focus, = [event for event in sample["events"] if event["event"] == "focus" and event["name"] == "chip-apple"]
    close, = [event for event in sample["events"] if event["event"] == "openChange"]
    assert focus["sameTarget"] and request["target"] == focus["target"] == close["target"]
    assert focus["id"] == close["id"]
    assert close["open"] is False and close["reason"] == "focus-out" and close["canceled"] == canceled
    return close["id"]


def verify(report):
    trials = report["trials"]
    assert len(trials) == 12
    for host, can_focus in (("stock", False), ("generic", True)):
        row = trials[host + "-close"]
        apple = row["apple-ref"]
        assert apple["firstResponder"] == "editor" and apple["listMounted"]
        assert apple["apple"]["canBecomeFocused"] == can_focus
        assert not apple["apple"]["canBecomeFirstResponder"]
        assert not apple["focusSystem"] and apple["voiceOver"] == [False, None]
        assert row["printable-after-ref"]["editorText"]["editor"] == "a"
        assert row["physical-tab"]["firstResponder"] == "outside-editor"
    require_focus_close(trials["editor-close"]["apple-ref"], False)
    veto = trials["editor-veto"]
    first = require_focus_close(veto["veto-1"], True)
    second = require_focus_close(veto["veto-2"], True)
    assert first != second

    presses = trials["stock-press"]
    touch, outside = presses["chip-touch"], presses["unrelated-press"]
    assert touch["firstResponder"] == "editor" and touch["listMounted"]
    assert touch["hitAtAppleCenter"][0] == "chip-apple"
    assert not any(row["event"] == "openChange" for row in touch.get("events", []))
    assert not outside["listMounted"]
    close, = [event for event in outside["events"] if event["event"] == "openChange"]
    assert close["open"] is False and close["reason"] == "outside-press"
    assert any(event["event"] == "outsidePress" for event in outside["events"])
    touch_event, = [event for event in touch["events"] if event["event"] == "chipTouch"]
    assert touch_event["target"] == touch["hitAtAppleCenter"][1]

    for host in ("stock", "generic", "editor"):
        expected_focus = "chip-apple" if host == "editor" else None
        navigation = trials[host + "-nav"]
        assert all(state["firstResponder"] == expected_focus for state in navigation.values())
    for host in ("stock", "editor"):
        activation = trials[host + "-keys"]
        expected_focus = "chip-apple" if host == "editor" else None
        for key in ("Enter", "Space", "ArrowDown", "ArrowUp", "a"):
            assert activation["before-" + key]["firstResponder"] == expected_focus
            assert activation[key]["firstResponder"] != "editor"
            assert not activation[key]["listMounted"]
    assert trials["editor-keys"]["Enter"]["firstResponder"] is None
    assert any(event.get("key") == " " for event in trials["editor-keys"]["Space"]["events"])
    assert any(event.get("key", "").lower() == "a" for event in trials["editor-keys"]["a"]["events"])

    for host in ("stock", "editor"):
        result = trials[host + "-remove"]["forward-delete"]
        assert result["firstResponder"] == ("chip-banana" if host == "editor" else None)
        assert "chip-banana" in result["editorText"] and "chip-cherry" in result["editorText"]
        assert not any(row["event"] == "valueChange" for row in result.get("events", []))


if __name__ == "__main__":
    root = Path(sys.argv[1]).resolve()
    default = compact(root)
    verify(default)
    result = {
        "sourceCommit": SOURCE,
        "upstreamRevision": UPSTREAM,
        "upstreamFile": CHIP_TEST,
        "upstreamFileSha256": "ac167721b0344fa35fe291df6b831e3a3d54931bb82d2d6be6a5b9cca65ecc1a",
        "titles": {line: SUITE + title for line, title in TITLES.items()},
        "defaultProfile": default,
    }
    if len(sys.argv) > 2:
        engine_root = Path(sys.argv[2]).resolve()
        engine = compact(engine_root)
        settings = read(engine_root / "full-keyboard-access.json")
        switch, = [node for node in settings["nodes"]
                   if node.get("identifier") == "FKAEnabledSwitch" and node.get("type") == "Switch"]
        assert str(switch["value"]) == "1"
        assert engine["retainedSha256"] == default["retainedSha256"]
        assert engine["systemRestoration"]["matchingPreferences"] == default["systemRestoration"]["matchingPreferences"]
        for host, trial in engine["trials"].items():
            assert trial["focus-editor"]["focusSystem"]
            log = (engine_root / ("focus-engine-" + host.removesuffix("-close") + ".log")).read_text()
            seed, = [line for line in log.splitlines() if line.startswith("CHIP_SEED|")]
            _, active, target_class, before, after = seed.split("|")
            assert active == "1"
            trial["engine-request"]["requestResult"] = {
                "targetClass": target_class, "before": before, "immediatelyAfter": after,
            }
        stock = engine["trials"]["stock-close"]
        assert stock["engine-request"]["firstResponder"] == "editor"
        assert stock["engine-request"]["focusedItem"] == "host-stock"
        assert not stock["engine-request"]["apple"]["canBecomeFocused"]
        assert stock["Tab"]["firstResponder"] == stock["Tab"]["focusedItem"] == "editor"
        generic = engine["trials"]["generic-close"]["engine-request"]
        assert generic["apple"]["canBecomeFocused"] and generic["listMounted"]
        assert generic["firstResponder"] == generic["focusedItem"] == "editor"
        editor = engine["trials"]["editor-close"]["apple-ref"]
        assert editor["focusedItem"] == "chip-apple"
        require_focus_close(editor, False)
        engine["settingsFullKeyboardAccess"] = True
        result["fullKeyboardAccess"] = engine
    print(json.dumps(result, indent=2))
