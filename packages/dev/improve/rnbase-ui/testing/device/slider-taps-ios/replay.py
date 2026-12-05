import argparse
import json
import os
from pathlib import Path
import subprocess
import time


def verify_trial(trace):
    taps = [tap for tap in trace["taps"] if tap["name"] == "real-touch"]
    assert len(taps) == 1, taps
    rect = taps[0]["rect"]
    assert (rect["width"], rect["height"]) == (200, 20), rect
    center = [round(rect["x"] + 100), round(rect["y"] + 10)]
    assert taps[0]["point"] == center, taps[0]
    events = trace["events"]
    for sample, value in (("track", 50), ("real-touch", 50), ("endpoint", 30)):
        callbacks = [(e["event"], e["value"], e["reason"]) for e in events
                     if e.get("name") == sample and e["event"] in ("change", "commit")]
        assert callbacks == [("change", value, "track-press"), ("commit", value, "track-press")], callbacks
    releases = [e["x"] for e in events if e.get("name") == "real-touch" and e["event"] == "touch-end"]
    assert releases == [center[0]], releases


def replay(metro, session, udid):
    log = Path(metro["logsDir"]) / "client.ndjson"
    marker = "SLIDER_TAPS "

    def records():
        events = []
        for line in log.read_text().splitlines() if log.is_file() else []:
            try:
                msg = json.loads(line).get("msg", "")
            except json.JSONDecodeError:
                continue
            if msg.startswith(marker):
                event = json.loads(msg[len(marker):])
                if event["event"] == "runtime":
                    events.clear()
                events.append(event)
        return events

    def wait_for(**fields):
        deadline = time.monotonic() + 25
        while time.monotonic() < deadline:
            for event in reversed(records()):
                if all(event.get(k) == v for k, v in fields.items()):
                    return event
            time.sleep(0.15)
        raise AssertionError((fields, records()[-8:]))

    def device(*command):
        subprocess.run(
            ["agent-device", *map(str, command), "--session", session, "--udid", udid,
             "--platform", "ios", "--json"],
            env={**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]},
            check=True, stdout=subprocess.DEVNULL, timeout=45,
        )

    def tap_at(rect, fraction=0.5):
        x = round(rect["x"] + rect["width"] * fraction)
        y = round(rect["y"] + rect["height"] / 2)
        device("press", x, y, "--settle")
        return [x, y]

    device("wait", "text", "real-touch 0 commits 0")
    wait_for(event="runtime", fabric=True)
    trials = []
    for trial in range(1, 4):
        taps = []
        for name, height in (("track", 40), ("real-touch", 20)):
            layout = wait_for(name=name, trial=trial, event="layout", value=0)
            track = layout["track"]
            assert (track["width"], track["height"]) == (200, height), layout
            point = tap_at(track)
            device("wait", "text", f"{name} 50 commits 1")
            wait_for(name=name, trial=trial, event="commit", value=50)
            taps.append({"name": name, "rect": track, "point": point})

        name = "endpoint"
        layout = wait_for(name=name, trial=trial, event="layout", value=100)
        thumb = layout["thumb"]
        assert thumb["width"] == 20 and thumb["height"] == 40, thumb
        point = tap_at(thumb)
        wait_for(name=name, trial=trial, event="thumb-touch")
        wait_for(name=name, trial=trial, event="touch-end")
        device("wait", "text", "endpoint 100 commits 0")
        taps.append({"name": "endpoint thumb", "rect": thumb, "point": point})
        assert not any(e["event"] in ("change", "commit") for e in records()
                       if e.get("name") == name and e.get("trial") == trial)

        track = layout["track"]
        point = tap_at(track, 0.3)
        device("wait", "text", "endpoint 30 commits 1")
        wait_for(name=name, trial=trial, event="commit", value=30)
        taps.append({"name": "endpoint track", "rect": track, "point": point})

        events = [e for e in records() if e.get("trial") == trial and e["event"] != "layout"]
        trace = {"trial": trial, "taps": taps, "events": events}
        verify_trial(trace)
        trials.append(trace)
        if trial < 3:
            device("press", "id=reset-sliders")
    return trials


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Replay touches in the open iOS Slider fixture.")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--metro", type=Path, help="JSON output of stim start")
    mode.add_argument("--verify-receipt", type=Path, help="Check the saved iPhone observations offline")
    parser.add_argument("--session")
    parser.add_argument("--udid")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    if args.verify_receipt:
        trials = json.loads(args.verify_receipt.read_text())["trials"]
        assert [t["trial"] for t in trials] == [1, 2, 3]
        for trial in trials:
            verify_trial(trial)
        print("Verified three recorded iPhone trials.")
    else:
        if not (args.session and args.udid and args.out):
            parser.error("--metro requires --session, --udid and --out")
        trials = replay(json.loads(args.metro.read_text()), args.session, args.udid)
        args.out.write_text(json.dumps(trials, indent=2) + "\n")
