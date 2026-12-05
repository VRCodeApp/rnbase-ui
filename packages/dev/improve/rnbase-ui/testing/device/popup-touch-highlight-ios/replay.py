import argparse
import json
import math
import os
from pathlib import Path
import subprocess
import time

from PIL import Image


MARKER = "POPUP_TOUCH_HIGHLIGHT "
PARTS = ("Menu", "Select", "Combobox")
APP = "dev.improve.rnbase.fabric21dff9"


def kind(events, name):
    return [event for event in events if event["event"] == name]


def verify(receipt, directory):
    assert receipt["runtime"]["fabric"]
    version = receipt["runtime"]["reactNative"]
    assert (version["major"], version["minor"], version["patch"]) == (0, 88, 1)
    assert [(row["name"], row["seedHighlight"]) for row in receipt["trials"]] == [
        (part, seeded) for part in PARTS for seeded in (True, False)
    ] * receipt["repetitions"]

    for trial in receipt["trials"]:
        name = trial["name"]
        seeded = trial["seedHighlight"]
        initial = trial["initial"]
        expected_highlight = [2] if seeded else []
        assert initial["open"] and initial["offset"] == 0, trial
        assert initial["viewport"]["height"] == 100 and initial["contentHeight"] == 360, trial
        assert initial["target"]["height"] == 30 and initial["selected"] == [], trial
        assert initial["highlighted"] == expected_highlight, trial

        for gesture in trial["pans"]:
            state, events, row = (gesture[key] for key in ("state", "events", "row"))
            start, = kind(events, "touch-start")
            assert start["row"] == row and start["touches"] == 1, gesture
            end, = kind(events, "touch-cancel") + kind(events, "touch-end")
            assert end["row"] == row and end["changed"] == start["changed"], gesture
            # The ScrollView can take over the press without cancelling the raw touch stream.
            assert [(e["row"], e["signal"]) for e in kind(events, "responder")] == [
                (row, "RESPONDER_GRANT"), (row, "RESPONDER_TERMINATED"),
            ], gesture
            assert [e["row"] for e in kind(events, "press-in")] == [row], gesture
            assert [e["row"] for e in kind(events, "press-out")] == [row], gesture
            assert len(kind(events, "drag-begin")) == len(kind(events, "drag-end")) == 1, gesture
            assert all(not kind(events, event) for event in ("click", "value", "open", "highlight")), gesture
            assert state["offset"] - gesture["initialOffset"] > 20, gesture
            assert abs(state["viewport"]["y"] - state["first"]["y"] - state["offset"]) <= 1, gesture
            assert state["open"] and state["highlighted"] == expected_highlight, gesture
            assert state["selected"] == [], gesture

        assert len(trial["pans"]) == (2 if seeded else 0), trial
        if seeded:
            assert trial["pans"][0]["row"] == 2 and trial["pans"][1]["row"] != 2, trial
            if initial["step"] < 2 * len(PARTS):
                verify_pixels(directory, receipt["runtime"]["window"], initial, trial["pans"][0]["state"])

        events, row = (trial["tap"][key] for key in ("events", "row"))
        assert [e["row"] for e in kind(events, "touch-start")] == [row], trial
        assert [e["row"] for e in kind(events, "touch-end")] == [row], trial
        assert [(e["row"], e["signal"]) for e in kind(events, "responder")] == [
            (row, "RESPONDER_GRANT"), (row, "RESPONDER_RELEASE"),
        ], trial
        assert not kind(events, "touch-cancel") and not kind(events, "drag-begin"), trial
        assert [e["row"] for e in kind(events, "click")] == [row], trial
        assert [e["value"] for e in kind(events, "value")] == ([] if name == "Menu" else [f"Item {row}"]), trial
        assert [e["open"] for e in kind(events, "open")] == [False], trial
        if name == "Select" and not seeded:
            assert trial["reopened"]["open"] and trial["reopened"]["highlighted"] == [row], trial
            assert trial["reopened"]["selected"] == [row], trial
            assert not any(kind(trial["reopenEvents"], event) for event in ("click", "value")), trial


def verify_pixels(directory, window, before, after):
    for name, state in (("before", before), ("after", after)):
        target, viewport = state["target"], state["viewport"]
        with Image.open(directory / f"{state['step']}-{name}.png") as image:
            pixels = image.convert("RGB")
            scale_x = image.width / window["width"]
            scale_y = image.height / window["height"]
            x = round((target["x"] + target["width"] - 12) * scale_x)
            for y, color in ((target["y"] + 15, (0, 160, 96)),
                             (target["y"] + (45 if name == "after" else -15), (221, 221, 221))):
                assert viewport["y"] <= y < viewport["y"] + viewport["height"]
                assert pixels.getpixel((x, round(y * scale_y))) == color, (state["name"], name, y)


def capture(directory, metro, udid, session, repetitions):
    log = Path(metro["logsDir"]) / "client.ndjson"

    def events():
        found = []
        for line in log.read_text().splitlines() if log.exists() else []:
            try:
                message = json.loads(line).get("msg", "")
            except json.JSONDecodeError:
                continue
            if message.startswith(MARKER):
                event = json.loads(message[len(MARKER):])
                if event["event"] == "ready" and event["step"] == 0:
                    found.clear()
                found.append(event)
        return found

    def wait(event, step, start=0, **fields):
        deadline = time.monotonic() + 25
        while time.monotonic() < deadline:
            for entry in reversed(events()[start:]):
                if entry["event"] == event and entry["step"] == step and all(
                    entry.get(key) == value for key, value in fields.items()
                ):
                    return entry
            time.sleep(0.15)
        raise AssertionError((event, step, fields, events()[-15:]))

    def device(*args):
        result = subprocess.run(
            ["agent-device", *map(str, args), "--platform", "ios", "--udid", udid,
             "--session", session, "--json"],
            env={**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]},
            capture_output=True, text=True, timeout=55,
        )
        data = json.loads(result.stdout)
        with (directory / "actions.ndjson").open("a") as output:
            output.write(json.dumps({"command": args, "result": data}) + "\n")
        if result.returncode != 0:
            raise RuntimeError((args, data, result.stderr))

    device("open", APP, "--foreground", "--relaunch", "--metro-port", metro["port"])
    runtime = wait("ready", 0, fabric=True)
    receipt = {"runtime": runtime, "repetitions": repetitions, "trials": []}
    for step in range(6 * repetitions):
        ready = wait("ready", step)
        name, seeded = ready["name"], ready["seedHighlight"]
        start = len(events())
        device("press", "id=trigger")
        initial = wait("state", step, start, open=True, highlighted=[2] if seeded else [])
        trial = {"name": name, "seedHighlight": seeded, "initial": initial, "pans": []}
        if seeded:
            device("screenshot", str(directory / f"{step}-before.png"))
        state = initial
        for number in range(2 if seeded else 0):
            view = state["viewport"]
            x = round(view["x"] + view["width"] / 2)
            y = round(view["y"] + (80 if number == 0 else 65))
            row = math.floor((y - view["y"] + state["offset"]) / 30)
            start = len(events())
            initial_offset = state["offset"]
            device("gesture", "pan", x, y, 0, -55, 550, "--hold-ms", 150)
            drag_end = wait("drag-end", step, start)
            state = wait("state", step, events().index(drag_end, start) + 1, open=True)
            trial["pans"].append({"row": row, "initialOffset": initial_offset,
                                  "state": state, "events": events()[start:]})
            if number == 0:
                device("screenshot", str(directory / f"{step}-after.png"))

        view = state["viewport"]
        row = 2 if not seeded else math.ceil(state["offset"] / 30) + 1
        x = round(view["x"] + view["width"] / 2)
        y = round(view["y"] + 30 * row + 15 - state["offset"])
        start = len(events())
        device("press", x, y)
        wait("state", step, start, open=False)
        trial["tap"] = {"row": row, "events": events()[start:]}
        if name == "Select" and not seeded:
            start = len(events())
            device("press", "id=trigger")
            trial["reopened"] = wait("state", step, start, open=True)
            trial["reopenEvents"] = events()[start:]
            start = len(events())
            view = trial["reopened"]["viewport"]
            device("press", round(view["x"] + view["width"] + 85), round(view["y"] - 19))
            wait("state", step, start, open=False)
        receipt["trials"].append(trial)
        (directory / "observations.json").write_text(json.dumps(receipt, indent=2) + "\n")
        print(f"Recorded {name} {'highlighted' if seeded else 'tap control'}", flush=True)
        if step + 1 < 6 * repetitions:
            device("press", "id=next")
    return receipt


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path)
    parser.add_argument("--metro", type=Path)
    parser.add_argument("--udid")
    parser.add_argument("--session")
    parser.add_argument("--repetitions", type=int, default=1)
    args = parser.parse_args()
    if args.metro:
        if not args.udid or not args.session:
            parser.error("Live capture requires --session and --udid")
        args.directory.mkdir(parents=True, exist_ok=True)
        evidence = capture(args.directory, json.loads(args.metro.read_text()), args.udid, args.session, args.repetitions)
    else:
        evidence = json.loads((args.directory / "observations.json").read_text())
    verify(evidence, args.directory)
    print("Verified native scroll takeover, retained highlight and fresh activation across all three popups.")
