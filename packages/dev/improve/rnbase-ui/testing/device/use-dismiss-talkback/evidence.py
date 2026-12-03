"""Extract and verify the native device receipts from the private scratch output."""

import hashlib
import json
from pathlib import Path
import sys


MARKER = "[dismiss-talkback] "


def trace(path):
    events = []
    for line in path.read_text().splitlines():
        row = json.loads(line)
        message = row.get("msg", "")
        if message.startswith(MARKER):
            events.append(json.loads(message.removeprefix(MARKER)))
    return events


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def verified_trial(root, name, *, before_log, after_log, manager_dump, screenshots):
    before = trace(root / before_log)
    after = trace(root / after_log)
    last_launch = max(i for i, row in enumerate(after) if row["step"] == 1)
    events = after[last_launch:]
    assert before[-2:] == events[:2]
    assert [event["phase"] for event in events] == [
        "owner.state", "reader.initial", "host.click.capture", "sibling.click",
        "host.click.bubble", "owner.change", "owner.state",
    ]
    assert events[0]["open"] and events[0]["count"] == 0
    assert events[1]["reader"] and events[1]["fabric"]
    capture, sibling, bubble, change = events[2:6]
    assert capture["sample"] == sibling["sample"] == bubble["sample"] == change["sample"]
    assert capture["sample"]["keys"] == ["target", "timeStamp"]
    assert change["count"] == 1 and change["reason"] == "outside-press"
    assert not change["open"] and not change["canceled"]
    assert events[-1]["count"] == 1 and not events[-1]["open"]
    manager = (root / manager_dump).read_text()
    assert "Bound services:{Service[label=TalkBack" in manager
    assert "touchExplorationEnabled=true" in manager and "serviceHandlesDoubleTap=true" in manager
    gesture = json.loads((root / f"{name}-double-tap.json").read_text())
    assert gesture == {"input": "emulator touchscreen", "gesture": "double-tap",
                       "coordinates": [540, 1550], "samples": 4}
    return {
        "name": name,
        "gesture": gesture,
        "outsideSiblingBounds": [63, 446, 1017, 643],
        "accessibilityFocus": "Outside sibling (green system outline before and after activation)",
        "service": {"bound": True, "touchExplorationEnabled": True, "serviceHandlesDoubleTap": True},
        "screenshots": [
            {"file": filename, "sha256": digest(root / filename)} for filename in screenshots
        ],
        "events": events,
    }


def main(root):
    source = "src/utils/popups/interactions/useDismiss.test.tsx"
    no_action = trace(root / "no-action-log.ndjson")
    ordinary = trace(root / "ordinary-log.ndjson")
    stale = trace(root / "stale-log.ndjson")
    assert no_action == ordinary[:2]
    assert no_action[0]["open"] and no_action[0]["count"] == 0 and not no_action[1]["reader"]
    touch = ordinary[2:]
    assert [event["phase"] for event in touch] == [
        "sibling.touch.start", "host.touch.start", "sibling.touch.end",
        "host.touch.end", "owner.change", "owner.state",
    ]
    assert touch[2]["sample"] == touch[3]["sample"] == touch[4]["sample"]
    assert touch[4]["reason"] == "outside-press" and touch[4]["count"] == 1
    assert ordinary == stale[:len(ordinary)] and stale[-3]["open"]
    drag = stale[-2:]
    assert [event["phase"] for event in drag] == ["host.touch.start", "host.touch.end"]
    assert drag[0]["sample"]["target"] == drag[1]["sample"]["target"]
    assert drag[0]["sample"]["target"] != touch[0]["sample"]["target"]
    adb_gesture = trace(root / "talkback-after-activation-log.ndjson")[-6:]
    assert adb_gesture[2]["phase"] == "owner.change"
    assert adb_gesture[1]["phase"] == "host.touch.end"
    assert adb_gesture[2]["sample"] == adb_gesture[1]["sample"]
    assert not (root / "final-errors.ndjson").read_text().strip()
    metro = json.loads((root / "metro-stop.json").read_text())
    claims = json.loads((root / "intake/claims-after.json").read_text())
    assert metro["port"]["status"] == "freed" and not claims["data"]["claims"]
    assert (root / "emulator-shutdown.txt").read_text().splitlines()[-1] == "OK"
    apk = (root / "intake/apk-before").read_text().split()[0]
    assert apk == "54b7e3c8800101878fe3e4244c020b379be6290a8725472d5017d380e65fa2ae"
    result = {
        "original": {
            "file": source, "line": 1420,
            "title": "useDismiss › outsidePressEvent: intentional › press-less outside click reporting a pointer type closes",
            "status": "dedicated-partial", "nativeScope": "native-internal",
            "remaining": "The browser MouseEvent with pointerType mouse and detail 0 on document.body.",
        },
        "package": {
            "source": "5d7d346520e9dd7bae4c52d8505d878ebb9d174c",
            "upstream": "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601",
            "reactSha256": digest(root / "packs/react.tgz"),
            "utilsSha256": digest(root / "packs/utils.tgz"),
            "fixtureSha256": digest(root / "app/App.tsx"),
        },
        "device": {
            "avd": "stim-app", "android": "16", "reactNative": "0.88.1",
            "fabric": True, "apkSha256": apk, "talkBackVersion": "16.0.0.738667889",
            "talkBackVersionCode": 60149341,
        },
        "activationRuns": [
            verified_trial(
                root, "talkback-hardware", before_log="talkback-hardware-before-log.ndjson",
                after_log="talkback-hardware-after-log.ndjson",
                manager_dump="talkback-hardware-before.txt",
                screenshots=("talkback-fresh.png", "talkback-hardware-after.png"),
            ),
            verified_trial(
                root, "talkback-repeat", before_log="talkback-repeat-before-log.ndjson",
                after_log="talkback-repeat-after-log.ndjson",
                manager_dump="talkback-repeat-manager.txt",
                screenshots=("talkback-repeat-before.png", "talkback-repeat-after.png"),
            ),
        ],
        "controls": {
            "noAction": no_action,
            "ordinaryPress": touch,
            "insideOriginDrag": {"closeRequests": 0, "events": drag},
            "agentDeviceDoubleTap": {
                "source": "Ordinary touch delivered to blank space while TalkBack was active.",
                "events": adb_gesture,
            },
        },
        "cleanup": {"metroPortReleased": True, "claimReleased": True, "emulatorStopped": True},
    }
    print(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
