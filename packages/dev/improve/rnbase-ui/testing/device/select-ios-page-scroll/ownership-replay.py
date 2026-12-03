import argparse
import json
import os
import subprocess
import time
from pathlib import Path

from replay import TRIGGER, now, read_events, write_json


OUTSIDE = (340, 650)


def capture(args):
    results = []

    def device(*command):
        start = now()
        result = json.loads(subprocess.check_output([
            "agent-device", *map(str, command), "--platform", "ios", "--udid", args.udid,
            "--session", args.session, "--json",
        ], env={**os.environ, "AGENT_DEVICE_STATE_DIR": args.state_dir}))
        assert result["success"], result
        return {"command": list(command), "start": start, "end": now(), "receipt": result["data"]}

    def measure(mode, name, *command):
        action = device(*command)
        time.sleep(1.2)
        results.append({"mode": mode, "name": name, "action": action, "settled": now()})
        write_json(args.out / "actions.json", results)
        print(mode, name, flush=True)

    device("wait", "text", "List ready", 5000)
    for mode in ("List", "Nonmodal", "20 pt", "21 pt", "Nested"):
        device("press", f"label={json.dumps(mode)}")
        device("wait", "text", f"{mode} ready", 5000)
        point = TRIGGER
        if mode == "Nested":
            measure(mode, "open outer", "press", *point)
            device("wait", "text", "Choose option", 5000)
            snapshot = device("snapshot")["receipt"]["nodes"]
            rect, = [node["rect"] for node in snapshot if node.get("label") == "Choose option"]
            point = tuple(round(rect[axis] + rect[size] / 2) for axis, size in (("x", "width"), ("y", "height")))

        measure(mode, "open select", "press", *point)
        device("wait", "text", "Option 1", 5000)
        if mode == "List":
            measure(mode, "pan list", "gesture", "pan", 195, 439, 0, -105, 700)
        measure(mode, "pan trigger", "gesture", "pan", *point, 0, -105, 700)
        if mode in ("List", "Nested"):
            measure(mode, "close trigger", "press", *point)
            measure(mode, "pan after close", "gesture", "pan", *point, 0, -105, 700)
            if mode == "Nested":
                measure(mode, "dismiss outer", "press", *OUTSIDE)
        else:
            measure(mode, "dismiss select", "press", *OUTSIDE)


def analyze(args):
    events = read_events(args.out / "trace.ndjson")
    actions = json.loads((args.out / "actions.json").read_text())
    assert len(actions) == 20, len(actions)
    observations = []
    panes = ("page", "list", "outer")
    layers = ("select", "outer")
    for item in actions:
        mode, name, action, settled = (item[key] for key in ("mode", "name", "action", "settled"))
        ready = [event["ts"] for event in events if event["kind"] == "ready" and event["ts"] < action["start"]][-1]
        history = [event for event in events if ready <= event["ts"] <= settled]
        before = [event for event in history if event["ts"] < action["start"]]
        during = [event for event in history if event["ts"] >= action["start"]]

        def offset(scope, source):
            return ([event["y"] for event in source if event["kind"] == "offset" and event["id"] == scope] or [0])[-1]

        def opened(layer, source):
            return ([event["open"] for event in source if event["kind"] == "open" and event["id"] == layer] or [False])[-1]

        row = {
            "mode": mode,
            "action": name,
            "offsetBefore": {pane: offset(pane, before) for pane in panes},
            "offsetAfter": {pane: offset(pane, history) for pane in panes},
            "drag": [event["id"] for event in during if event["kind"] == "offset" and event["phase"] == "begin"],
            "openBefore": {layer: opened(layer, before) for layer in layers},
            "openAfter": {layer: opened(layer, history) for layer in layers},
            "changes": [{key: event[key] for key in ("id", "open", "reason")} for event in during if event["kind"] == "open"],
            "triggerClicks": [event["previouslyOpen"] for event in during if event["kind"] == "trigger-click"],
        }
        if name == "open select":
            row["positioner"] = [event["width"] for event in during if event["kind"] == "rect" and event["id"] == "positioner"][-1]
        observations.append(row)

    write_json(args.out / "observations.json", observations)
    runtime = [event for event in events if event["kind"] == "runtime"][-1]
    write_json(args.out / "runtime.json", {key: value for key, value in runtime.items() if key != "ts"})

    for row in observations:
        mode, name = row["mode"], row["action"]
        before, after = row["offsetBefore"], row["offsetAfter"]
        was_open, is_open = row["openBefore"], row["openAfter"]
        if name == "open select":
            assert is_open["select"] and row["triggerClicks"] == [False], row
            assert row["positioner"] == {"20 pt": 370, "21 pt": 369}.get(mode, 380), row
        if name == "pan trigger":
            assert was_open["select"] and is_open["select"] and not row["changes"], row
            if mode in ("Nonmodal", "21 pt"):
                assert after["page"] - before["page"] > 60 and row["drag"] == ["page"], row
            else:
                assert before == after and not row["drag"], row
        if name == "pan list":
            assert is_open["select"] and row["drag"] == ["list"], row
            assert after["list"] - before["list"] > 60 and after["page"] == 0, row
        if name == "close trigger":
            assert not is_open["select"] and row["triggerClicks"] == [True], row
            assert row["changes"] == [{"id": "select", "open": False, "reason": "trigger-press"}], row
            assert is_open["outer"] == (mode == "Nested"), row
        if name == "pan after close":
            pane = "outer" if mode == "Nested" else "page"
            assert not is_open["select"] and row["drag"] == [pane], row
            assert after[pane] - before[pane] > 60, row
            assert is_open["outer"] == (mode == "Nested"), row
        if name == "dismiss outer":
            assert not is_open["outer"], row
        if name == "dismiss select":
            assert was_open["select"] and not is_open["select"], row
            assert row["changes"] == [{"id": "select", "open": False, "reason": "outside-press"}], row


def main():
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    run = commands.add_parser("replay")
    run.add_argument("out", type=Path)
    run.add_argument("--udid", required=True)
    run.add_argument("--session", required=True)
    run.add_argument("--state-dir", required=True)
    inspect = commands.add_parser("analyze")
    inspect.add_argument("out", type=Path)
    args = parser.parse_args()
    (capture if args.command == "replay" else analyze)(args)


if __name__ == "__main__":
    main()
