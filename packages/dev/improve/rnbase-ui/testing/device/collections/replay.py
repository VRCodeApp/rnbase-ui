"""Replay collection conformance cases on an owned simulator or emulator."""

import argparse
import json
import os
from pathlib import Path
from shutil import copyfile
import subprocess
import sys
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
        self.refs = {}
        self.started = 0
        self.android = args.serial is not None
        require(not self.android or args.serial.startswith("emulator-"), "Supply a Stim emulator serial")
        self.target = ["--platform", "android", "--serial", args.serial] if self.android else [
            "--platform", "ios", "--udid", args.udid,
        ]
        metro = json.loads(args.metro.read_text())
        self.port = metro["port"]
        self.agent_env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
        for name in ("source-commit.txt", "package-sha256.txt"):
            copyfile(args.app / name, self.evidence / name)

    def device(self, *command):
        result = subprocess.run(
            [
                "agent-device", *map(str, command), *self.target,
                "--session", self.args.session, "--json",
            ],
            env=self.agent_env, capture_output=True, text=True, timeout=100,
        )
        require(result.returncode == 0, f"{command}: {result.stdout} {result.stderr}")
        reply = json.loads(result.stdout)
        with self.actions.open("a") as log:
            print(json.dumps({"command": command, "reply": reply}), file=log)
        return reply["data"]

    def press(self, test_id, *flags):
        self.device("press", self.refs.get(test_id, f"id={test_id}"), *flags)

    def key(self, *names):
        command = ["adb", "-s", self.args.serial, "shell", "input", "keyboard", "keyevent", *names]
        subprocess.run(command, check=True, timeout=45)
        with self.actions.open("a") as log:
            print(json.dumps({"command": command, "input": "android-key-event"}), file=log)

    def capture(self, name, case, *, present=(), absent=(), editor=None, focus=None,
                first_snapshot=None, **status):
        deadline = time.monotonic() + 35
        snapshot = first_snapshot
        while True:
            if snapshot is None:
                snapshot = self.device("snapshot")
            nodes = {node.get("identifier"): node for node in snapshot["nodes"]}
            trace_node = nodes.get("trace", {})
            trace_label = trace_node.get("contentDescription") or trace_node.get("label")
            trace = json.loads(trace_label) if trace_label else {}
            offsets = {"list", "outer"} if self.android else set()
            status_matches = all(
                close_to(trace.get(key), value) if key in offsets else trace.get(key) == value
                for key, value in status.items()
            )
            visible = all(
                key in nodes and (
                    nodes[key].get("hittable") or
                    (self.android and nodes[key].get("visibleToUser"))
                )
                for key in present
            )
            matches = (
                bool(trace) and (case is None or trace.get("case") == case) and
                status_matches and
                visible and all(key not in nodes for key in absent) and
                (editor is None or nodes.get("editor", {}).get("value") == editor) and
                (focus is None or nodes.get(focus, {}).get("focused") is True)
            )
            if matches:
                self.checkpoints[name] = trace
                if self.android:
                    generation = snapshot["refsGeneration"]
                    self.refs = {
                        key: f'@{node["ref"]}~s{generation}'
                        for key, node in nodes.items() if key and node.get("ref")
                    }
                (self.evidence / f"{name}.json").write_text(json.dumps(snapshot, indent=2) + "\n")
                print(f"{name}: {trace}", flush=True)
                return nodes
            require(time.monotonic() < deadline, f"{name}: last trace {trace}, wanted {status}")
            snapshot = None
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
        if self.android:
            self.capture("inline-focused", "inline", open=False, focused=True, focus="editor")
            self.key("KEYCODE_I", "KEYCODE_T", "KEYCODE_E", "KEYCODE_M")
        else:
            self.device("type", "item")
        self.capture("inline-typed", "inline", open=True, focused=True, query="item", editor="item",
                     count=50, list=0, focus="editor" if self.android else None)
        self.press("prime-scroll")
        self.capture("inline-primed", "inline", focused=True, list=0, outer=36)
        if self.android:
            for index in range(20):
                self.key("KEYCODE_DPAD_DOWN")
                item = f"item-{index}"
                self.capture(
                    f"inline-down-{index + 1:02}", "inline", editor=item, focus="editor",
                    focused=True, count=50, query="item", highlight=item, outer=36,
                    list=max(0, (index + 1) * 24 - 100),
                )
        else:
            self.press("dispatch-down", "--count", 20, "--interval-ms", 300)
        self.capture("inline-navigated", "inline", open=True, focused=True, query="item",
                     editor="item-19", highlight="item-19", list=380, outer=36, count=50,
                     focus="editor" if self.android else None, present=("item-19",))

    def android_chip(self):
        popup = ("chip-list", "chip-option-a", "chip-option-b")
        self.press("android-chip")
        self.capture("android-chip-open", "android-chip", open=True, present=popup)
        self.press("editor")
        self.capture("android-chip-input", "android-chip", open=True, focus="editor",
                     focused=True, closes=0, present=popup)
        # Android includes the popup's dismiss controls and options in its Tab traversal.
        for step in range(1, 9):
            self.key("KEYCODE_TAB")
            nodes = self.capture(f"android-chip-tab-{step}", "android-chip")
            if nodes.get("chip-apple", {}).get("focused"):
                break
        else:
            raise AssertionError("Android Tab traversal did not reach the stock apple chip")
        nodes = self.capture("android-chip-after-tab", "android-chip", open=False,
                             focus="chip-apple", focused=False, chip=True, closes=1,
                             reason="focus-out", absent=popup)
        require(not nodes["chip-apple"].get("editable") and not nodes["editor"].get("focused"),
                "Android focus did not move from the editor to the stock chip View")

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
            launch_flags = ["--no-test-ime"] if self.android else ["--relaunch"]
            opened = self.device("open", self.args.bundle_id, "--metro-port", self.port,
                                 "--foreground", "--timeout", 90000, *launch_flags)
            if self.android:
                self.capture("launch", None, first_snapshot=opened.get("snapshot"))
                self.press("reset")
                self.capture("initial", "reset", open=False, focused=False)
                self.android_chip()
                self.inline()
                verify_android_events(self.logs())
            else:
                self.capture("initial", "reset", open=False)
                self.reset()
                self.inline()
                self.chip("stock-chip")
                self.chip("focusable-chip")
                verify_events(self.logs())
            copyfile(self.args.app / "resolution.ndjson", self.evidence / "resolution.ndjson")
            print("Collection device assertions passed.", flush=True)
        finally:
            failed = sys.exc_info()[0] is not None
            (self.evidence / "checkpoints.json").write_text(json.dumps(self.checkpoints, indent=2) + "\n")
            if not (self.evidence / "client.ndjson").exists():
                try:
                    self.logs()
                except (AssertionError, subprocess.SubprocessError) as error:
                    print(f"Could not retain Metro events: {error}", flush=True)
            try:
                self.device("close", *(["--shutdown"] if self.args.shutdown else []))
            except (AssertionError, subprocess.SubprocessError) as error:
                if not failed:
                    raise
                print(f"Could not close the agent-device session: {error}", flush=True)


def of_type(rows, name):
    return [row for row in rows if row["type"] == name]


def close_to(actual, expected):
    # Android reports pixel-rounded ScrollView offsets in layout points.
    return actual is not None and abs(actual - expected) <= 1


def verify_events(events):
    reset = [row for row in events if row["case"] == "reset"]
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

    inline = [row for row in events if row["case"] == "inline"]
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

    stock = [row for row in events if row["case"] == "stock-chip"]
    request, = of_type(stock, "chipFocusRequest")
    require(request["hasRef"] and request["editor"], "Stock focus was requested from an unfocused editor")
    require(not of_type(stock, "chipFocus") and not of_type(stock, "openChange"),
            "Stock chip focus behavior changed. Reassess the platform residual.")

    focusable = [row for row in events if row["case"] == "focusable-chip"]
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


def verify_android_events(events):
    inline = [row for row in events if row["case"] == "inline"]
    keys = of_type(inline, "inputKeyDown")
    highlights = [row for row in of_type(inline, "highlight") if row["reason"] == "keyboard"]
    require(not of_type(inline, "fixtureKey") and len(keys) == 20,
            "Expected twenty events from Android's hardware input scope")
    require(len({row.get("focusedTag") for row in keys}) == 1 and all(
        row["key"] == row["nativeKey"] == "ArrowDown" and row.get("focusedTag", 0) > 0 and
        row["focusedTag"] == row["editorTag"] and row["focused"]
        for row in keys
    ), "Android did not deliver all Down events to the same focused native editor")
    require([row["item"] for row in highlights] == [f"item-{index}" for index in range(20)],
            "Android did not highlight every expected option in order")
    require(all(
        key["event"] == highlight["event"] and inline.index(key) < inline.index(highlight)
        for key, highlight in zip(keys, highlights)
    ), "The matching highlight did not forward the hardware event after the editor callback")
    list_offsets = [row["offset"] for row in of_type(inline, "listScroll")]
    expected_offsets = list(range(20, 381, 24))
    require(len(list_offsets) == len(expected_offsets) and all(
        close_to(actual, expected) for actual, expected in zip(list_offsets, expected_offsets)
    ) and all(actual > 0 for actual in list_offsets),
            "Android navigation reset or skipped a physical list offset")
    outer, = of_type(inline, "outerScroll")
    require(close_to(outer["offset"], 36),
            "Android navigation moved the outer ScrollView")
    require(not of_type(inline, "inputBlur"), "Android editor blurred during navigation")
    values = of_type(inline, "valueChange")
    require(values[-1]["query"] == "item" and inline.index(values[-1]) < inline.index(keys[0]),
            "Android navigation changed the typed query")

    chip = [row for row in events if row["case"] == "android-chip"]
    blur, = of_type(chip, "inputBlur")
    focus, = of_type(chip, "chipFocus")
    close, = of_type(chip, "openChange")
    unmount, = of_type(chip, "listUnmounted")
    require(not of_type(chip, "chipFocusRequest"), "External focus unexpectedly used a fixture ref")
    require(focus["ownTarget"] and focus["nativeTag"] == focus["chipTag"] and
            focus["event"] == close["event"] and
            close["open"] is False and close["reason"] == "focus-out",
            "Android chip focus did not deliver the same native focus event to the close callback")
    require(chip.index(blur) < chip.index(focus) < chip.index(close) < chip.index(unmount),
            "Expected editor blur, stock chip focus, close callback and popup removal in order")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True, help="JSON emitted by stim start")
    device = parser.add_mutually_exclusive_group(required=True)
    device.add_argument("--udid", help="Owned iOS simulator UUID")
    device.add_argument("--serial", help="Owned Android emulator serial")
    parser.add_argument("--bundle-id", required=True)
    parser.add_argument("--session", required=True, help="Dedicated agent-device session name")
    parser.add_argument("--evidence", type=Path, required=True, help="New directory for replay artifacts")
    parser.add_argument("--shutdown", action="store_true", help="Shut down a device borrowed for this replay")
    Replay(parser.parse_args()).run()
