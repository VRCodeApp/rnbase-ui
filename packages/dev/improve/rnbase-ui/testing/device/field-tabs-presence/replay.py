"""Generate or verify the paired Fabric timing receipts."""

import argparse
import json
from pathlib import Path

from identity import MODULES, PRESENCE_MODULE, sha
from pixels import calibrated, observe


HERE = Path(__file__).parent
TAPS = ("field-show", "field-hide", "tabs-two", "cancel-two", "cancel-one")
SOURCES = {"baseline": "5f9498c30541a7578937830af0e623fee9188a14",
           "candidate": "74e9dd6f22e8c91a0636f00fdcd27b0c0c2ec551"}
EXPECTED_TAPS = [
    ("field", "show"), ("field", "hide"), ("tabs", {"value": "two", "reason": "none"}),
    ("cancel", {"value": "two", "reason": "none"}), ("cancel", {"value": "one", "reason": "none"}),
]


def load(path):
    return json.loads(path.read_text())


def summarize(run):
    records = [json.loads(line) for line in (run / "actions.ndjson").read_text().splitlines()]
    presses = [entry["result"]["data"] for entry in records if entry["args"][0] == "press"]
    snapshot = next(entry["result"]["data"] for entry in records if entry["args"] == ["snapshot"])
    gestures = load(run / "taps.gesture-telemetry.json")["events"]
    assert len(gestures) == len(presses) == len(TAPS) + 1
    taps = []
    for press, gesture in zip(presses, gestures):
        assert press["resolution"]["kind"] == "unique", press
        assert gesture["kind"] == "tap" and (gesture["x"], gesture["y"]) == (press["x"], press["y"])
        taps.append({"selector": press["selector"], "x": press["x"], "y": press["y"],
                     "gestureMs": round(gesture["tMs"])})
    trace = load(run / "trace.json")
    restoration = load(run / "restoration.json")
    hosts = {node["identifier"]: node["rect"] for node in snapshot["nodes"]
             if (node.get("identifier") or "").endswith("-host")}
    pixels = observe(run / "taps.mp4", trace["events"])
    recording = load(run / "recording.json")
    assert recording["recorder"] == "confirmed" and recording["nativePathDisposition"] == "retired"
    assert len((run / "client-errors.ndjson").read_bytes()) == 0
    return {"identity": load(run / "identity.json"), "restoration": restoration,
            "stimLogErrors": 0, "renderer": trace["renderer"], "fixtureStamp": trace["stamp"],
            "recordingBackend": recording["recordingBackend"], "taps": taps,
            "finalSnapshotHosts": hosts, "events": trace["events"], "pixels": pixels}


def event(events, row, name):
    result, = [(time, detail) for who, label, time, detail in events if (who, label) == (row, name)]
    return result


def marker(events, row, phase):
    result, = [time for who, label, time, detail in events
               if (who, label, detail) == (row, "marker", phase)]
    return result


def patch(sample, row):
    assert sample["opacity"] == calibrated(sample["luma"]), sample
    assert sample["frameMs"] <= sample["requestedMs"], sample
    return sample["opacity"][1 if row.endswith("-two") else 0]


def match_sample(run, row, label):
    events = run["events"]
    at, host = event(events, row, label)
    frame = run["pixels"]["measuredFrames"][f"{row}-{label}"]
    painted = patch(frame, row)
    if host is None:
        return at, host, painted
    assert (host["width"], host["height"]) == (96, 28), host
    assert abs(host["opacity"] - painted) <= 0.04, (row, label, host, frame)
    return at, host, painted


def candidate_fade(run, row, action, phase, lane):
    events = run["events"]
    action_detail = {"show": "show", "hide": "hide", "away": {"value": "two", "reason": "none"}}[action]
    tap, = [time for who, label, time, detail in events
            if (who, label, detail) == (lane, "tap", action_detail)]
    before = patch(run["pixels"]["before"][f"{lane}-{action}"], row)
    started, from_value = event(events, row, f"{phase}-start")
    finished, result = event(events, row, f"{phase}-finish")
    early, initial, first_pixel = match_sample(run, row, f"{action}-early")
    middle, retained, middle_pixel = match_sample(run, row, f"{action}-middle")
    settled, final, final_pixel = match_sample(run, row, f"{action}-settled")
    assert tap <= marker(events, row, "starting" if phase == "enter" else "ending") <= started
    assert started < early < middle < finished < settled
    assert abs((finished - started) - 2000) <= 120, (started, finished)
    assert initial["tag"] == retained["tag"]
    assert 0.39 < middle_pixel < 0.61
    for point in ("early", "middle"):
        sample = run["pixels"]["measuredFrames"][f"{row}-{action}-{point}"]
        assert sample["requestedMs"] - sample["frameMs"] <= 50, sample

    first_attach = next(at for who, label, at, tag in events
                        if (who, label, tag) == (row, "attach", initial["tag"]))
    if phase == "enter":
        assert tap <= first_attach <= early
        assert abs(before) < 0.02 and from_value == 0 and 0.03 < first_pixel < 0.25
        assert result == {"finished": True, "opacity": 1}
        assert final["tag"] == initial["tag"] and final_pixel >= 0.98
    else:
        assert first_attach < tap
        assert before >= 0.98 and from_value == 1 and 0.75 < first_pixel < 0.97
        assert result == {"finished": True, "opacity": 0}
        assert final is None and final_pixel <= 0.02
        detached = [(at, tag) for who, label, at, tag in events
                    if (who, label) == (row, "detach") and at >= finished]
        (detach_time, detach_tag), = detached
        assert detach_tag == initial["tag"] and finished <= detach_time <= settled
        assert not any(who == row and label == "attach" and at >= detach_time
                       for who, label, at, _ in events)


def verify_candidate(run):
    candidate_fade(run, "field", "show", "enter", "field")
    candidate_fade(run, "field", "hide", "exit", "field")
    candidate_fade(run, "tabs-two", "away", "enter", "tabs")
    candidate_fade(run, "tabs-one", "away", "exit", "tabs")
    events = run["events"]
    row = "cancel-one"
    _, initial_tag = next((at, tag) for who, label, at, tag in events
                          if (who, label) == (row, "attach"))
    away, back = (at for who, label, at, _ in events if (who, label) == ("cancel", "tap"))
    started, _ = event(events, row, "exit-start")
    cleanup, _ = event(events, row, "exit-cleanup")
    stopped, result = event(events, row, "exit-finish")
    stale, _ = event(events, row, "stale-complete")
    during, retained, fading = match_sample(run, row, "away-middle")
    after, restored, restored_pixel = match_sample(run, row, "back-middle")
    late, still_restored, late_pixel = match_sample(run, row, "away-settled")
    assert away <= started < during < back <= cleanup <= stopped < stale < after < late
    assert late > started + 7200 and 0.2 < restored_pixel < fading < 0.96
    assert not result["finished"] and abs(result["opacity"] - restored_pixel) < 0.04
    assert abs(late_pixel - restored_pixel) < 0.02
    assert initial_tag == retained["tag"] == restored["tag"] == still_restored["tag"]
    assert not any(who == row and label == "marker" and at >= back and detail == "ending"
                   for who, label, at, detail in events)


def verify_baseline(run):
    events = run["events"]
    assert not any(label.startswith(("enter-", "exit-")) or label == "stale-complete"
                   for _, label, _, _ in events)
    for row, action in (("field", "show"), ("tabs-two", "away")):
        assert marker(events, row, "starting") < event(events, row, f"{action}-early")[0]
        for phase in ("early", "middle", "settled"):
            _, host, painted = match_sample(run, row, f"{action}-{phase}")
            assert host["opacity"] == 0 and abs(painted) < 0.02
    for row, action in (("field", "hide"), ("tabs-one", "away")):
        ending = marker(events, row, "ending")
        detached = max(at for who, label, at, _ in events if (who, label) == (row, "detach"))
        assert ending <= detached < event(events, row, f"{action}-early")[0]
        for phase in ("early", "middle", "settled"):
            _, host, painted = match_sample(run, row, f"{action}-{phase}")
            assert host is None and abs(painted) < 0.02
    initial_tag = next(tag for who, label, _, tag in events if (who, label) == ("cancel-one", "attach"))
    assert match_sample(run, "cancel-one", "away-middle")[1] is None
    _, remounted, painted = match_sample(run, "cancel-one", "back-middle")
    assert remounted["tag"] != initial_tag and painted >= 0.98


def verify(receipt):
    identities = {}
    for kind, source in SOURCES.items():
        run = receipt[kind]
        identity = identities[kind] = run["identity"]
        assert identity["source"] == source
        assert identity["fixture"] == sha((HERE / "App.jsx.template").read_bytes())
        assert set(identity["modules"]) == set(MODULES) | ({PRESENCE_MODULE} if kind == "candidate" else set())
        assert run["renderer"] == "Fabric" and run["fixtureStamp"] == "field-tabs-presence-v1"
        assert run["stimLogErrors"] == 0
        assert [tap["selector"] for tap in run["taps"]] == ["id=" + name for name in (*TAPS, "report")]
        taps = [(row, detail, at) for row, label, at, detail in run["events"] if label == "tap"]
        assert [(row, detail) for row, detail, _ in taps] == EXPECTED_TAPS
        marker_frames = list(run["pixels"]["tapMarkerFrameMs"].values())
        assert len(marker_frames) == len(taps)
        for (_, _, at), frame in zip(taps, marker_frames):
            assert abs((at - taps[0][2]) - (frame - marker_frames[0])) <= 70
        final_hosts = {"cancel-one-host"}
        if kind == "candidate":
            final_hosts.add("tabs-two-host")
        assert set(run["finalSnapshotHosts"]) == final_hosts
        assert run["restoration"]["simulator"] == "Shutdown"
        assert run["restoration"]["originalAppPreferencesRestored"]
        assert run["restoration"]["retainedExecutableUnchanged"]
        assert run["restoration"]["metroPort"]["status"] == "freed"
    baseline, candidate = identities["baseline"], identities["candidate"]
    assert baseline["device"] == candidate["device"] and baseline["executable"] == candidate["executable"]
    assert baseline["reactArchive"] != candidate["reactArchive"]
    for entry in ("field/error/FieldError", "tabs/panel/TabsPanel"):
        module = f"dist/native/{entry}.native.js"
        assert baseline["modules"][module] != candidate["modules"][module]
    verify_baseline(receipt["baseline"])
    verify_candidate(receipt["candidate"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group(required=True)
    modes.add_argument("--capture-root", type=Path)
    modes.add_argument("--verify", type=Path)
    args = parser.parse_args()
    if args.capture_root:
        receipt = {kind: summarize(args.capture_root / kind) for kind in SOURCES}
        verify(receipt)
        print(json.dumps(receipt, indent=2))
    else:
        verify(load(args.verify))
        print("Verified paired iPhone Fabric timing receipts.")
