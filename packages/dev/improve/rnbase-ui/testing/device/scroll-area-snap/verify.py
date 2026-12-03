"""Verify the matched public-package iOS ScrollArea captures."""

import argparse
import hashlib
import json
from pathlib import Path


STOPS = list(range(0, 1601, 200))
OVERRIDE = [0, 300, 600, 1200]
PROTOCOL = "SCROLL_AREA_SNAP "


def read(path):
    return json.loads(path.read_text())


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def capture(root, phase):
    identity = read(root / "package-bytes.json")
    records = [json.loads(line) for line in (root / "client.ndjson").read_text().splitlines()]
    events = [json.loads(record["msg"][len(PROTOCOL):]) for record in records
              if record["src"] == "client" and record["msg"].startswith(PROTOCOL)]
    assert {event["source"] for event in events} == {identity["fingerprint"]}, phase
    assert all(event["fabric"] for event in events if event["kind"] == "mounted"), phase
    assert read(root / "fingerprint.json")["success"] and read(root / "close.json")["success"]
    reports = {}
    for mode in ("snap", "plain", "thumb", "viewport", "override", "cancel"):
        lane = [event for event in events if event["mode"] == mode and event.get("scope") == "primary"]
        peer = [event for event in events if event["mode"] == mode and event.get("scope") == "peer"]
        peer_policy = [event for event in peer if event["kind"] == "policy"]
        assert len(peer_policy) == 1 and peer_policy[0]["snapToInterval"] == 200, mode
        assert not any(event["kind"] in ("touch", "scroll") for event in peer), mode
        assert lane, mode
        policies = [event for event in lane if event["kind"] == "policy"]
        input_events = [event for event in lane if event["kind"] == "touch"]
        offsets = [event for event in lane if event["kind"] == "scroll"]
        axis = "y" if mode in ("thumb", "cancel") else "x"

        if mode == "viewport":
            assert not input_events and len(policies) == 1, mode
            assert policies[0]["snapToOffsets"] == STOPS
            assert any(event["kind"] == "viewport-begin" for event in lane)
            assert any(event["kind"] == "viewport-end" for event in lane)
            assert offsets[-1]["contentOffset"][axis] == 400 and not offsets[-1]["responderIgnoreScroll"]
            reports[mode] = {"final": offsets[-1], "policy": policies[0], "peerPolicy": peer_policy[0]}
            continue

        grant, = [event for event in input_events if event["phase"] == "grant"]
        release, = [event for event in input_events if event["phase"] == "release"]
        assert release["identifier"] == grant["identifier"] and release["target"] == grant["target"]
        assert release["touches"] == 0 and grant["touches"] == 1
        bounds = [event for event in lane if event["kind"] == "bounds" and event["at"] < grant["at"]][-1]
        during = [event for event in offsets if grant["at"] < event["at"] < release["at"]]
        after = [event for event in offsets if release["at"] < event["at"]]
        assert policies[0]["at"] < grant["at"]
        if mode in ("snap", "thumb", "cancel") and phase != "baseline":
            assert len(policies) == 3 and grant["at"] < policies[1]["at"] < release["at"] < policies[2]["at"]
            assert policies[1]["pagingEnabled"] is False
            assert policies[1]["snapToOffsets"] is None and policies[1]["snapToInterval"] is None
        elif mode in ("snap", "thumb", "cancel"):
            assert len(policies) == 1

        if mode == "cancel":
            interruption, = [event for event in lane if event["kind"] == "interrupt"]
            assert grant["at"] < interruption["at"] < release["at"]
            assert read(root / "cancel-alert.json")["success"] and read(root / "cancel-result.json")["success"]
            assert not offsets and policies[-1]["snapToInterval"] == 100
            reports[mode] = {"grant": grant, "interrupt": interruption, "release": release,
                             "policy": policies, "peerPolicy": peer_policy[0]}
            continue

        assert during and all(event["responderIgnoreScroll"] for event in during), mode
        expected = 900
        if mode == "thumb":
            assert bounds["track"][3] == 200 and bounds["thumb"][3] == 40
            assert release["pageY"] - grant["pageY"] == 34
            assert 165 <= during[-1]["contentOffset"][axis] < 175
            assert policies[-1]["snapToInterval"] == 100
            expected = 200 if phase == "fixed" else during[-1]["contentOffset"][axis]
        else:
            assert bounds["track"][2] == 400 and bounds["thumb"][2] == 80
            assert grant["locationX"] == 220 and release["pageX"] == grant["pageX"]
            assert during[0]["layoutMeasurement"] == {"width": 400, "height": 200}
            assert during[0]["contentSize"]["width"] == 2000
            assert during[0]["contentOffset"][axis] == 900
            assert policies[-1]["snapToOffsets"] == {"snap": STOPS, "plain": None, "override": OVERRIDE}[mode]
            if mode == "snap" and phase == "fixed":
                expected = 1000
        changed = phase == "fixed" and mode in ("snap", "thumb")
        assert bool(after) == changed, mode
        if changed:
            assert policies[-1]["at"] < after[0]["at"]
        reading, = [node["label"] for node in read(root / f"{mode}-snapshot.json")["data"]["nodes"]
                    if node.get("identifier") == "primary-reading"]
        assert reading == f"primary {mode} ready {expected:.2f}", reading
        reports[mode] = {"bounds": bounds, "grant": grant, "release": release, "policy": policies,
                         "during": during[-1], "after": after[-1] if after else None,
                         "peerPolicy": peer_policy[0], "reading": reading}

    resolved = [json.loads(line) for line in (root / "app/resolution.ndjson").read_text().splitlines()]
    public, = [entry for entry in resolved if entry["name"] == "@rnbase-ui/react/scroll-area"]
    assert public["path"].endswith("dist/native/@exports/scroll-area/index.js")
    native_modules = [entry for entry in resolved if entry is public or entry["path"].rsplit("/", 1)[-1] in {
        "ScrollAreaRoot.native.js", "ScrollAreaRootContext.js", "ScrollAreaScrollbar.native.js",
        "ScrollAreaThumb.native.js", "ScrollAreaViewport.native.js",
    }]
    for entry in native_modules:
        assert entry["platform"] == "ios" and sha(root / "app" / entry["path"]) == entry["sha256"]
    return {**identity, "bundleSha256": sha(root / "ios.bundle"), "nativeModules": native_modules, "modes": reports}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("baseline", type=Path)
    parser.add_argument("candidate", type=Path)
    parser.add_argument("fixed", type=Path)
    args = parser.parse_args()
    print(json.dumps({phase: capture(getattr(args, phase), phase)
                      for phase in ("baseline", "candidate", "fixed")}, indent=2))


if __name__ == "__main__":
    main()
