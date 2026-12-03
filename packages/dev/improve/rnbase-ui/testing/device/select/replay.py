"""Replay Select on a reserved Fabric iOS simulator or verify saved evidence."""

import argparse
import json
import os
from pathlib import Path
from shutil import copyfile
import subprocess
import time


PREFIX = "[select-registration] "
TOLERANCE = 2  # Fabric and the accessibility tree can round the same edge differently.


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def near(left, right):
    return abs(left - right) <= TOLERANCE


def visible(geometry, index):
    item = geometry["items"][str(index)]
    viewport = geometry["viewportRect"]
    return (
        item is not None
        and item["height"] > 0
        and item["y"] >= viewport["y"] - TOLERANCE
        and item["y"] + item["height"] <= viewport["y"] + viewport["height"] + TOLERANCE
    )


def nodes(snapshot):
    data = snapshot.get("data", snapshot)
    return {node.get("identifier"): node for node in data["nodes"]}


def verify(evidence):
    def snapshot(name):
        return nodes(json.loads((evidence / f"{name}.json").read_text()))

    events = []
    for line in (evidence / "device-client.ndjson").read_text().splitlines():
        message = json.loads(line)["msg"]
        if message.startswith(PREFIX):
            events.append(json.loads(message.removeprefix(PREFIX)))

    geometry = {event["stage"]: event for event in events if event["name"] == "geometry"}
    opening, nine, later, touch = (geometry[stage] for stage in ("open", "nine", "twenty-five", "touch"))
    heights = [event["positionerRect"]["height"] for event in (opening, nine, later)]
    require([event["active"] for event in (opening, nine, later)] == [1, 9, 25], geometry)
    require(all(event["side"] == "none" for event in (opening, nine, later)), geometry)
    require(heights[1] > heights[0] and heights[2] > heights[0] + 100, heights)
    require(near(heights[2], 400), heights)
    require(all(near(event["viewportRect"]["height"], height)
                for event, height in zip((opening, nine, later), heights)), geometry)
    require(visible(opening, 1) and visible(nine, 0) and visible(nine, 9) and visible(later, 25), geometry)
    require(near(opening["offset"], 0) and near(nine["offset"], 0) and later["offset"] > 0, geometry)

    keys = [event["index"] for event in events[:events.index(later)]
            if event["name"] == "highlight" and event["reason"] == "keyboard"]
    require(keys == list(range(2, 26)), f"Expected the 24 relayed navigation highlights, got {keys}")
    for stage, prior in ((later, nine), (touch, later)):
        scrolls = events[events.index(prior) + 1:events.index(stage)]
        require(any(event["name"] == "scroll" and near(event["offset"], stage["offset"])
                    for event in scrolls), f"No native scroll event for {stage['stage']}")

    contacts = [(i, event["phase"]) for i, event in enumerate(events) if event["name"] == "trigger contact"]
    require([phase for _, phase in contacts] == ["start", "end", "start", "end"], contacts)
    first_contact, first_tap = contacts[0][0], contacts[2][0]
    require(not any(event["name"] in ("openChange", "selection")
                    for event in events[first_contact:first_tap]), "The closed-trigger drag activated Select")
    require("select-popup" not in snapshot("trigger-drag-snapshot"), "The trigger drag opened the popup")
    require(any(event["name"] == "openChange" and event["next"] and event["reason"] == "trigger-press"
                for event in events[first_tap:events.index(touch)]), "The native tap did not open Select")
    require(touch["side"] != "none" and touch["offset"] > 0 and visible(touch, 25), touch)

    selections = [event for event in events if event["name"] == "selection"]
    require(selections == [{"name": "selection", "value": "Item 25", "reason": "item-press"}], selections)
    require(events.index(selections[0]) > events.index(touch), "A drag selected the item before the tap")
    closed = snapshot("touch-closed-snapshot")
    require("select-popup" not in closed and closed["select-trigger"]["label"] == "Item 25", closed)
    print(f"Forwarded ArrowDown: heights {heights}, final native offset {later['offset']} pt.")
    print(f"OS touch: after two drags at offset {touch['offset']} pt, one tap selected visible Item 25.")


class Replay:
    def __init__(self, args):
        self.args = args
        self.evidence = args.evidence.resolve()
        self.evidence.mkdir()
        metro = json.loads(args.metro.read_text())
        self.port = metro["port"]
        self.env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
        for name in ("source-commit.txt", "upstream-commit.txt", "package-sha256.txt", "fixture-sha256.txt"):
            copyfile(args.app / name, self.evidence / name)

    def device(self, *command):
        result = subprocess.run(
            ["agent-device", *map(str, command), "--platform", "ios", "--udid", self.args.udid,
             "--session", self.args.session, "--json"],
            env=self.env, capture_output=True, text=True, timeout=195,
        )
        require(result.returncode == 0, f"{command}: {result.stdout} {result.stderr}")
        reply = json.loads(result.stdout)
        with (self.evidence / "actions.ndjson").open("a") as log:
            print(json.dumps({"command": command, "reply": reply}), file=log)
        return reply

    def press(self, test_id):
        self.device("press", f'id="{test_id}"', "--settle")

    def capture(self, name, *, stage=None, present=(), absent=()):
        deadline = time.monotonic() + 35
        while True:
            snapshot = self.device("snapshot", "-i")
            found = nodes(snapshot)
            trace = json.loads(found.get("select-evidence", {}).get("label", "{}"))
            if ((stage is None or stage == trace.get("stage"))
                    and all(key in found and found[key].get("hittable") for key in present)
                    and all(key not in found for key in absent)):
                (self.evidence / f"{name}.json").write_text(json.dumps(snapshot, indent=2) + "\n")
                return found
            require(time.monotonic() < deadline, f"{name}: expected stage {stage}, last trace {trace}")
            time.sleep(0.25)

    def logs(self, started):
        result = subprocess.run(
            ["stim", "logs", "--source", "client", "--grep", r"\[select-registration\]", "--json"],
            cwd=self.args.app, check=True, capture_output=True, text=True, timeout=30,
        )
        trace = self.evidence / "device-client.ndjson"
        trace.write_text("".join(line + "\n" for line in result.stdout.splitlines()
                                 if json.loads(line)["ts"] >= started))

    def run(self):
        started = time.time_ns() // 1_000_000
        try:
            self.device("open", self.args.bundle_id, "--metro-host", "127.0.0.1", "--metro-port", self.port,
                        "--foreground", "--relaunch", "--timeout", 170000)
            self.capture("initial", stage="ready", present=("relay-open",))
            for action, stage in (("relay-open", "open"), ("relay-nine", "nine"), ("relay-25", "twenty-five")):
                self.press(action)
                self.capture(f"relay-{stage}", stage=stage, present=("select-popup",))
            self.device("screenshot", str(self.evidence / "keyboard-twenty-five.png"))

            self.press("mode-touch")
            trigger = self.capture("touch-initial", stage="ready", present=("select-trigger",))["select-trigger"]["rect"]
            self.device("gesture", "pan", round(trigger["x"] + trigger["width"] / 2),
                        round(trigger["y"] + trigger["height"] / 2), 0, -145, 450)
            self.capture("trigger-drag-snapshot", absent=("select-popup",))
            self.press("select-trigger")
            popup = self.capture("touch-open", present=("select-popup",))["select-popup"]["rect"]
            for _ in range(2):
                self.device("gesture", "pan", round(popup["x"] + popup["width"] / 2),
                            round(popup["y"] + 0.88 * popup["height"]), 0, round(-0.70 * popup["height"]), 450)
            self.press("measure-touch")
            self.capture("touch-scroll", stage="touch", present=("option-25",))
            self.device("screenshot", str(self.evidence / "touch-drag-offset.png"))
            self.press("option-25")
            self.capture("touch-closed-snapshot", present=("select-trigger",), absent=("select-popup",))
            copyfile(self.args.app / "resolution.ndjson", self.evidence / "resolution.ndjson")
        finally:
            try:
                self.logs(started)
            finally:
                self.device("close", *(["--shutdown"] if self.args.shutdown else []))
        verify(self.evidence)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    subcommands = parser.add_subparsers(dest="command", required=True)
    run = subcommands.add_parser("run")
    run.add_argument("--app", type=Path, required=True)
    run.add_argument("--metro", type=Path, required=True, help="JSON emitted by stim start")
    run.add_argument("--udid", required=True, help="Reserved iOS simulator UUID")
    run.add_argument("--bundle-id", required=True)
    run.add_argument("--session", required=True, help="Dedicated agent-device session name")
    run.add_argument("--evidence", type=Path, required=True, help="New directory outside the checkout")
    run.add_argument("--shutdown", action="store_true", help="Shut down the reserved simulator after replay")
    check = subcommands.add_parser("verify")
    check.add_argument("evidence", type=Path)
    args = parser.parse_args()
    if args.command == "verify":
        verify(args.evidence)
    else:
        Replay(args).run()
