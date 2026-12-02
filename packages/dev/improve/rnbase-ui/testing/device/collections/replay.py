"""Replay collection conformance cases on an owned iOS simulator."""

import argparse
import json
import os
from pathlib import Path
from shutil import copyfile
import subprocess
import time


def require(condition, message):
    if not condition:
        raise AssertionError(message)


class Replay:
    def __init__(self, args):
        self.args = args
        self.evidence = args.evidence.resolve()
        self.evidence.mkdir()
        self.actions = self.evidence / "actions.ndjson"
        self.checkpoints = {}
        self.started = 0
        metro = json.loads(args.metro.read_text())
        self.port = metro["port"]
        self.agent_env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
        for name in ("source-commit.txt", "package-sha256.txt"):
            copyfile(args.app / name, self.evidence / name)

    def device(self, *command):
        result = subprocess.run(
            [
                "agent-device", *map(str, command), "--platform", "ios",
                "--udid", self.args.udid, "--session", self.args.session, "--json",
            ],
            env=self.agent_env, capture_output=True, text=True, timeout=100,
        )
        require(result.returncode == 0, f"{command}: {result.stdout} {result.stderr}")
        reply = json.loads(result.stdout)
        with self.actions.open("a") as log:
            print(json.dumps({"command": command, "reply": reply}), file=log)
        return reply["data"]

    def press(self, test_id, *flags):
        self.device("press", f"id={test_id}", *flags)

    def capture(self, name, case, *, present=(), absent=(), editor=None, **status):
        deadline = time.monotonic() + 35
        while True:
            snapshot = self.device("snapshot")
            nodes = {node.get("identifier"): node for node in snapshot["nodes"]}
            trace = json.loads(nodes["trace"]["label"]) if "trace" in nodes else {}
            visible = all(
                key in nodes and nodes[key].get("hittable") for key in present
            )
            matches = (
                trace.get("case") == case and
                all(trace.get(key) == value for key, value in status.items()) and
                visible and all(key not in nodes for key in absent) and
                (editor is None or nodes.get("editor", {}).get("value") == editor)
            )
            if matches:
                self.checkpoints[name] = trace
                (self.evidence / f"{name}.json").write_text(json.dumps(snapshot, indent=2) + "\n")
                print(f"{name}: {trace}", flush=True)
                return
            require(time.monotonic() < deadline, f"{name}: last trace {trace}, wanted {status}")
            time.sleep(0.25)

    def logs(self):
        result = subprocess.run(
            ["stim", "logs", "--source", "client", "--grep", r"\[collection-device\]", "--json"],
            cwd=self.args.app, check=True, capture_output=True, text=True, timeout=30,
        )
        (self.evidence / "client.ndjson").write_text(result.stdout)
        events = [
            json.loads(row["msg"].split("[collection-device] ", 1)[1])
            for line in result.stdout.splitlines()
            if (row := json.loads(line))["ts"] >= self.started
        ]
        require(events, "No fixture events reached the owned Metro server")
        return events

    def reset(self):
        self.press("editor")
        self.capture("reset-open", "reset", open=True, focused=True, count=50, first="alpha-0",
                     present=("alpha-0",))
        self.press("prime-scroll")
        self.capture("reset-primed", "reset", open=True, focused=True, list=40, outer=36)
        self.device("type", "b")
        self.capture("reset-typed", "reset", open=True, focused=True, query="b", editor="b",
                     list=0, outer=36, count=25, first="beta-0", present=("beta-0",),
                     absent=("alpha-0",))

    def inline(self):
        self.press("inline")
        self.capture("inline-initial", "inline", open=False)
        self.press("editor")
        self.device("type", "item")
        self.capture("inline-typed", "inline", open=True, focused=True, query="item", editor="item",
                     count=50, list=0)
        self.press("prime-scroll")
        self.capture("inline-primed", "inline", focused=True, list=0, outer=36)
        self.press("dispatch-down", "--count", 20, "--interval-ms", 300)
        self.capture("inline-navigated", "inline", open=True, focused=True, query="item",
                     editor="item-19", highlight="item-19", list=380, outer=36, count=50,
                     present=("item-19",))

    def chip(self, case):
        popup = ("chip-list", "chip-option-a", "chip-option-b")
        self.press(case)
        self.capture(f"{case}-open", case, open=True, present=popup)
        self.press("editor")
        self.capture(f"{case}-input", case, open=True, focused=True, closes=0, present=popup)
        self.press("focus-chip")
        self.press("read-focus")
        if case == "stock-chip":
            self.capture("stock-chip-after-ref", case, open=True, focused=True, chip=False, closes=0,
                         reading={"editor": True, "chip": None}, present=popup)
        else:
            self.capture("focusable-chip-after-ref", case, open=False, focused=False, chip=True,
                         closes=1, reason="focus-out", reading={"editor": False, "chip": True},
                         absent=popup)

    def run(self):
        self.started = time.time_ns() // 1_000_000
        try:
            self.device(
                "open", self.args.bundle_id, "--metro-port", self.port,
                "--foreground", "--relaunch", "--timeout", 90000,
            )
            self.capture("initial", "reset", open=False)
            self.reset()
            self.inline()
            self.chip("stock-chip")
            self.chip("focusable-chip")
            verify_events(self.logs())
            copyfile(self.args.app / "resolution.ndjson", self.evidence / "resolution.ndjson")
            print("Collection device assertions passed.", flush=True)
        finally:
            (self.evidence / "checkpoints.json").write_text(json.dumps(self.checkpoints, indent=2) + "\n")
            self.device("close", *(["--shutdown"] if self.args.shutdown else []))


def verify_events(events):
    def case(name):
        return [row for row in events if row["case"] == name]

    def of_type(rows, name):
        return [row for row in rows if row["type"] == name]

    reset = case("reset")
    key, = of_type(reset, "inputKeyPress")
    change, = of_type(reset, "nativeChange")
    query, = of_type(reset, "valueChange")
    require(key["key"] == "b" and change["text"] == "b" and change["event"] == query["event"] and
            query["reason"] == "input-change",
            "Typing did not pass the native change event to the value callback")
    initial, final = of_type(reset, "listScroll")
    require(initial["offset"] == 40 and final["offset"] == 0 and final["content"] > final["viewport"],
            "Expected the scrollable native list to reset from 40 to 0")
    require(reset.index(initial) < reset.index(key) < reset.index(change) < reset.index(query) <
            reset.index(final),
            "Expected positive native offset, keypress, native input change, value callback, then reset")
    require([row["offset"] for row in of_type(reset, "outerScroll")] == [36],
            "Typing moved the outer ScrollView")

    inline = case("inline")
    keys = of_type(inline, "fixtureKey")
    require(len(keys) == 20 and all(row["focused"] and row["key"] == "ArrowDown" for row in keys),
            "Expected 20 fixture Down events at the focused input")
    input_keys = [row for row in of_type(inline, "inputKeyPress") if row["key"] == "ArrowDown"]
    highlights = [row for row in of_type(inline, "highlight") if row["reason"] == "keyboard"]
    require([row["item"] for row in highlights] == [f"item-{i}" for i in range(20)],
            "Inline navigation did not highlight all twenty items in order")
    require(
        len(input_keys) == 20 and all(
            key["event"] == highlight["event"] and inline.index(key) < inline.index(highlight)
            for key, highlight in zip(input_keys, highlights)
        ),
        "Input did not report each editor event before its matching highlight",
    )
    require([row["offset"] for row in of_type(inline, "listScroll")] == list(range(20, 381, 24)),
            "Inline navigation reset or skipped a physical list offset")
    require([row["offset"] for row in of_type(inline, "outerScroll")] == [36],
            "Inline navigation moved the outer ScrollView")
    require(not of_type(inline, "inputBlur"), "Editor blurred during inline navigation")
    values = of_type(inline, "valueChange")
    require(
        [row["query"] for row in values] == ["i", "it", "ite", "item"] and
        inline.index(values[-1]) < inline.index(keys[0]),
        "Inline completion altered the typed query or triggered another value callback",
    )

    stock = case("stock-chip")
    request, = of_type(stock, "chipFocusRequest")
    require(request["hasRef"] and request["editor"], "Stock focus was requested from an unfocused editor")
    require(not of_type(stock, "chipFocus") and not of_type(stock, "openChange"),
            "Stock chip focus behavior changed. Reassess the platform residual.")

    focusable = case("focusable-chip")
    request, = of_type(focusable, "chipFocusRequest")
    blur, = of_type(focusable, "inputBlur")
    focus, = of_type(focusable, "chipFocus")
    close, = of_type(focusable, "openChange")
    unmount, = of_type(focusable, "listUnmounted")
    require(request["hasRef"] and request["editor"], "Custom host focus was requested from an unfocused editor")
    require(focus["ownTarget"] and focus["event"] == close["event"] and
            close["open"] is False and close["reason"] == "focus-out",
            "Chip focus did not deliver the same native focus event to the close callback")
    require(focusable.index(request) < focusable.index(blur) < focusable.index(focus) <
            focusable.index(close) < focusable.index(unmount),
            "Expected focus request, editor blur, chip focus, close callback and popup removal in order")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True, help="JSON emitted by stim start")
    parser.add_argument("--udid", required=True, help="Owned iOS simulator UUID")
    parser.add_argument("--bundle-id", required=True)
    parser.add_argument("--session", required=True, help="Dedicated agent-device session name")
    parser.add_argument("--evidence", type=Path, required=True, help="New directory for replay artifacts")
    parser.add_argument("--shutdown", action="store_true", help="Shut down a simulator borrowed for this replay")
    Replay(parser.parse_args()).run()
