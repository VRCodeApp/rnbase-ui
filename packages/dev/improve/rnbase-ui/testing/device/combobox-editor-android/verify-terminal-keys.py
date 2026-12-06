"""Check Android UI Automator output alongside public callbacks and the packed web replay."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import tarfile

parser = argparse.ArgumentParser(description=__doc__)
for arg in ("captures", "react", "utils", "stale", "apk"):
    parser.add_argument(arg, type=Path)
args = parser.parse_args()


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def records(text, marker):
    return [json.loads(line.split(marker, 1)[1]) for line in text.splitlines() if marker in line]


member = "package/dist/native/combobox/input/ComboboxInput.native.js"
with tarfile.open(args.react) as matched, tarfile.open(args.stale) as stale:
    assert sorted(matched.getnames()) == sorted(stale.getnames())
    differences = [
        m.name for m in matched if m.isfile()
        and matched.extractfile(m).read() != stale.extractfile(m.name).read()
    ]
    assert differences == [member], differences

web_text = (args.captures / "web-result.txt").read_text()
web = json.loads(web_text.split("### Result\n", 1)[1].splitlines()[0])
assert set(web) == {"Enter", "Space", "Escape", "FirstEdge", "LastEdge", "MoveBack"}
move_back = web.pop("MoveBack")
bound = (args.captures / "speech-final-services.txt").read_text()
assert "Bound services:{Service[label=TalkBack" in bound and "touchExplorationEnabled=true" in bound


def talkback(name, labels):
    text = (args.captures / f"speech-{name}-talkback.log").read_text()
    app = (args.captures / f"speech-{name}-app.log").read_text()
    assert [c.get("value") for c in records(app, "ACTIVE_OPTION ") if c["event"] == "highlight"] == labels
    event_times = re.findall(
        r'A11yEventDumper: AccessibilityEvent  TYPE_WINDOW_CONTENT_CHANGED  '
        r'ContentChangeTypes=CONTENT_CHANGE_TYPE_STATE_DESCRIPTION  time=(\d+)  '
        r'class="android.widget.EditText"  package="com.rnbaseui.hoveraudit"  description="Choices"', text
    )
    assert len(event_times) == len(labels), (name, event_times)
    result = []
    for event_time, label in zip(event_times, labels):
        event = "subtype:TYPE_WINDOW_CONTENT_CHANGED displayId:0 time:" + event_time
        speech = re.findall(r'Actors: act\(\) eventId=.*?' + event + r' part=.*?action=SPEAK  text="([^"]*)"', text)
        assert speech == ([label] if label else []), (name, event_time, speech)
        fragments = re.findall(r'Speaking fragment text="([^"]*)", utteranceId=(talkback_\d+).*?' + event + r'\b', text)
        assert all(fragment == label for fragment, _ in fragments)
        completed = [fragment for fragment, uid in fragments if f'Received utterance completed for "{uid}", returned true' in text]
        result.append({"eventTime": int(event_time), "requestedSpeech": label,
                       "completedSpeech": completed})
    return result


scenes = {}
for name, snapshots in web.items():
    edge = name in ("FirstEdge", "LastEdge")
    selects = name in ("Enter", "Space")
    end = "edge" if edge else "after-key"
    labels = ["Item 11" if name == "LastEdge" else "Item 0"]
    steps = ["open"]
    if not edge:
        labels.append("Item 1")
        steps.append("before-key")
    steps.append(end)
    labels.append(None)
    calls = [["open", "list-navigation"]]
    if selects:
        calls += [["activate", "Item 1"], ["commit", "Item 1"]]
    if not edge:
        calls.append(["close", "item-press" if selects else "escape-key"])

    assert len(snapshots) == len(steps)
    for i, (snapshot, label) in enumerate(zip(snapshots, labels)):
        assert snapshot["focus"] and snapshot["option"] == label
        assert snapshot["highlighted"] == ([label] if label else [])
        assert bool(snapshot["id"]) == bool(label)
        assert snapshot["expanded"] == ("true" if edge or label else "false")
        assert snapshot["calls"] == (calls if i == len(steps) - 1 else calls[:1])

    for mode in ("matched", "stale"):
        prefix = args.captures / f"{mode}-{name}"
        observer = Path(f"{prefix}-observer.log").read_text()
        app = Path(f"{prefix}-app.log").read_text()
        assert '"fabric":true' in app
        nodes = records(observer, "INSTRUMENTATION_STATUS: editorNode=")
        events = records(observer, "INSTRUMENTATION_STATUS: editorEvent=")
        delivered = len(steps) if mode == "matched" else len(steps) - 1
        assert [e["step"] for e in events] == steps[:delivered]
        assert [e["stateDescription"] for e in events] == labels[:delivered]
        assert all(e["source"] == "combo-editor" and e["focused"] and e["type"] == 2048
                   and e["changes"] & 64 for e in events)
        assert all(n["id"] == "combo-editor" and n["label"] == "Choices"
                   and n["editable"] and n["focused"] for n in nodes)
        assert [n["step"] for n in nodes[:-1]] == ["initial", *steps[:-1]]
        assert [n["stateDescription"] for n in nodes[:-1]] == [None, *labels[:-1]]
        if mode == "matched":
            assert nodes[-1]["step"] == end and nodes[-1]["stateDescription"] is None
            assert "OK (1 test)" in observer
        else:
            assert nodes[-1]["step"] == end + "-missing-event"
            assert nodes[-1]["stateDescription"] == labels[-2]
            assert f"Missing editor state-description event at {end}" in observer
            assert "Tests run: 1,  Failures: 0,  Errors: 1" in observer
        changes = records(app, "ACTIVE_OPTION ")
        actual_calls = []
        for change in changes:
            if change["event"] == "open":
                actual_calls.append(["open" if change["open"] else "close", change["reason"]])
            elif change["event"] in ("activate", "commit"):
                actual_calls.append([change["event"], change["value"]])
        assert actual_calls == calls, (mode, name, actual_calls)
        assert [c.get("value") for c in changes if c["event"] == "highlight"] == labels
    scenes[name] = {
        "helperLine": {"Enter": 629, "Space": 629, "Escape": 958, "FirstEdge": 841, "LastEdge": 859}[name],
        "editorEvents": dict(zip(steps, labels)),
        "browserActiveOptionIds": [s["id"] for s in snapshots],
        "publicCallbacks": calls,
        "staleControlFinalDescription": nodes[-1]["stateDescription"],
        "talkback": talkback(name, labels),
    }

move_labels = ["Item 0", "Item 1", "Item 0"]
assert [s["option"] for s in move_back] == move_labels
assert all(s["highlighted"] == [label] and s["id"] and s["focus"] and s["expanded"] == "true"
           and s["calls"] == [["open", "list-navigation"]] for s, label in zip(move_back, move_labels))
scenes["MoveBack"] = {"helperLine": 617, "browserActiveOptionIds": [s["id"] for s in move_back],
                      "talkback": talkback("MoveBack", move_labels)}
assert [s["completedSpeech"] for s in scenes["MoveBack"]["talkback"]] == [[label] for label in move_labels]

print(json.dumps({
    "sourceCommit": "0b1136332c56c3c999afed82a91f72bea3e70a93",
    "upstreamCommit": "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601",
    "registration": "ComboboxRoot.test.tsx:275",
    "androidApi": 36,
    "apkSha256": digest(args.apk),
    "archiveSha256": {"react": digest(args.react), "utils": digest(args.utils), "staleReact": digest(args.stale)},
    "changedArchiveMember": member,
    "fixtureSha256": digest(Path(__file__).with_name("App.jsx.template")),
    "editor": {"id": "combo-editor", "name": "Choices", "editable": True, "focused": True},
    "requiredEvent": {"type": 2048, "contentChangeMask": 64},
    "scenes": scenes,
}, indent=2))
