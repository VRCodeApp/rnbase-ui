"""Verify public Button interactions on a Stim-owned Android emulator."""

import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import time


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def run(command, **kwargs):
    result = subprocess.run(command, capture_output=True, text=True, timeout=120, **kwargs)
    require(result.returncode == 0, f"{command}: {result.stdout} {result.stderr}")
    return result.stdout


class Replay:
    def __init__(self, args):
        require(args.serial.startswith("emulator-"), "Supply a Stim-owned emulator serial")
        self.args = args
        self.started = time.time_ns() // 1_000_000
        self.refs = {}
        self.nodes = {}
        self.evidence = args.evidence.resolve()
        self.evidence.mkdir()
        metro = json.loads(args.metro.read_text())
        self.env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
        self.port = metro["port"]
        self.owner = args.bundle_id

    def action(self, command, data):
        with (self.evidence / "actions.ndjson").open("a") as output:
            print(json.dumps({"command": command, "result": data}), file=output)

    def device(self, *command):
        reply = json.loads(run([
            "agent-device", *map(str, command), "--platform", "android", "--serial", self.args.serial,
            "--session", self.args.session, "--json",
        ], env=self.env))
        self.action(command, reply)
        return reply["data"]

    def adb(self, *command):
        result = run(["adb", "-s", self.args.serial, "shell", *command])
        self.action(command, result)
        return result

    def key(self, *names, action="keyevent"):
        self.adb("input", "keyboard", action, *names)

    def press(self, name):
        self.device("press", self.refs[name])

    def press_disabled(self):
        rect = self.nodes["target"]["rect"]
        self.device("press", rect["x"] + rect["width"] // 2, rect["y"] + rect["height"] // 2)

    def capture(self, step, name=None, *, focus=None, first=None, **expected):
        deadline = time.monotonic() + 45
        snapshot = first
        while True:
            if snapshot is None:
                snapshot = self.device("snapshot")
            nodes = {node.get("identifier"): node for node in snapshot["nodes"]}
            raw = nodes.get("button-trace", {}).get("contentDescription")
            state = json.loads(raw) if raw else {}
            if state and (name is None or state.get("name") == name) and (
                focus is None or nodes.get(focus, {}).get("focused") is True
            ) and all(value(state.get(key)) if callable(value) else state.get(key) == value
                      for key, value in expected.items()):
                self.refs = {
                    identifier: f'@{node["ref"]}~s{snapshot["refsGeneration"]}'
                    for identifier, node in nodes.items() if identifier and node.get("ref")
                }
                self.nodes = nodes
                (self.evidence / f"{step}.json").write_text(json.dumps(snapshot, indent=2) + "\n")
                print(f"{step}: {state}", flush=True)
                return state
            require(time.monotonic() < deadline, f"{step}: last status {state}, wanted {expected}, focus {focus}")
            snapshot = None
            time.sleep(0.25)

    def focus(self, name, target="target"):
        self.press(f"route-{name}")
        self.capture(f"{name}-initial", name)
        if name.startswith("link"):
            self.press("prime")
            self.capture(f"{name}-primed", name, offset=lambda offset: offset is not None and offset > 0)
        self.press("start")
        self.capture(f"{name}-start", name, focus="start")
        self.key("KEYCODE_TAB")
        return self.capture(f"{name}-focus", name, focus=target)

    def events(self):
        raw = run([
            "stim", "logs", "--source", "client", "--grep", r"\[button-device\]", "--json",
        ], cwd=self.args.app)
        (self.evidence / "client.ndjson").write_text(raw)
        return [
            json.loads(record["msg"].split("[button-device] ", 1)[1])
            for line in raw.splitlines() if (record := json.loads(line))["ts"] >= self.started
        ]

    def check_accessibility(self):
        for step, enabled in (
            ("save-focus", True),
            ("link-focus", True),
            ("disabled-focus", False),
            ("disabled-focusable-focus", False),
            ("disable-transition", False),
        ):
            snapshot = json.loads((self.evidence / f"{step}.json").read_text())
            target, = [node for node in snapshot["nodes"] if node.get("identifier") == "target"]
            require(target["kind"] == "button" and target["enabled"] is enabled,
                    f"{step}: the native accessibility role or enabled state is wrong")

    def top_activity(self):
        activities = self.adb("dumpsys", "activity", "activities").splitlines()
        return next(
            (line.strip() for line in activities if "topResumedActivity=ActivityRecord" in line),
            "",
        )

    def save(self):
        self.focus("save")
        self.key("KEYCODE_ENTER")
        self.capture("save-plain-enter", "save", focus="target", count=1)
        self.key("KEYCODE_SPACE")
        self.capture("save-plain-space", "save", focus="target", count=2)
        self.key("KEYCODE_SHIFT_LEFT", "KEYCODE_ENTER", action="keycombination")
        self.capture("save-modified", "save", focus="target", count=2 if self.args.baseline else 3)

    def disabled(self, name, focus):
        self.focus(name, focus)
        self.check_disabled_input(name, focus, count=0)

    def check_disabled_input(self, name, focus, *, count):
        self.press_disabled()
        self.capture(f"{name}-touched", name, count=count, disabled=True)
        if focus != "target":
            return
        # Touch and keyboard defaults can move focus. Start each key on the disabled Button.
        for label, key in (("enter", "KEYCODE_ENTER"), ("space", "KEYCODE_SPACE")):
            self.press("start")
            self.capture(f"{name}-{label}-start", name, focus="start")
            self.key("KEYCODE_TAB")
            self.capture(f"{name}-{label}-focus", name, focus=focus, count=count, disabled=True)
            self.key(key)
            self.capture(f"{name}-{label}-after", name, count=count, disabled=True)

    def link(self, name, opens):
        before = self.focus(name)
        require(before["offset"] > 0, "The link fixture did not receive a native scroll offset")
        self.key("KEYCODE_SPACE")
        if not opens:
            state = self.capture(f"{name}-keys", name, focus="target", count=1)
            require(state["offset"] == before["offset"], "Space moved the native scroll view")
            require(self.owner in self.top_activity(), "The vetoed or baseline link opened another app")
            return
        deadline = time.monotonic() + 30
        while "dialer" not in (activity := self.top_activity()).lower():
            require(time.monotonic() < deadline, "The link did not open Android's dialer")
            time.sleep(0.5)

    def run(self):
        opened = self.device("open", self.owner, "--activity", ".MainActivity", "--relaunch",
                             "--metro-host", "127.0.0.1",
                             "--metro-port", self.port, "--foreground",
                             "--no-test-ime", "--timeout", 90000)
        try:
            self.capture("launch", first=opened.get("snapshot"))
            self.save()
            for name in ("veto", "base-veto"):
                self.focus(name)
                self.key("KEYCODE_ENTER", "KEYCODE_SPACE")
                self.capture(f"{name}-after", name, focus="target", count=2 if self.args.baseline else 0)
            if not self.args.baseline:
                self.disabled("disabled", "after")
                self.disabled("disabled-focusable", "target")
                self.focus("disable")
                self.key("KEYCODE_ENTER")
                self.capture("disable-transition", "disable", count=1, disabled=True)
                self.check_disabled_input("disable", "target", count=1)
            self.link("link-veto", False)
            self.link("link", True)
            if self.args.baseline:
                events = self.events()
                require(not any(row.get("shift") is True for row in events),
                        "The baseline already forwards Android keyboard modifiers")
                require(not any(row["type"] == "keydown" for row in events),
                        "The baseline already delivers Android Button key handlers")
            else:
                self.check_accessibility()
                verify_events(self.events())
            print("Button device assertions passed.", flush=True)
        finally:
            run_failed = sys.exc_info()[0] is not None
            try:
                self.events()
                self.device("home")
                deadline = time.monotonic() + 15
                while self.owner in self.top_activity() and time.monotonic() < deadline:
                    time.sleep(0.3)
                self.device("close")
            except (AssertionError, subprocess.SubprocessError) as error:
                if not run_failed:
                    raise
                print(f"Could not finish collecting diagnostics or close the session: {error}", flush=True)


def verify_events(events):
    for name in ("save", "link", "link-veto"):
        case = [row for row in events if row["name"] == name]
        keys = [row for row in case if row["type"] in {"keydown", "keyup"}]
        expected_keys = ["Enter", " ", "Enter"] if name == "save" else [" "]
        for phase in ("keydown", "keyup"):
            require([row["key"] for row in keys if row["type"] == phase] == expected_keys,
                    f"{name}: missing native {phase} events")
        clicks = [row for row in events if row["name"] == name
                  and row["type"] in {"capture", "render", "click", "ancestor"}]
        expected = ["capture", "render", "click", "ancestor"]
        require([row["type"] for row in clicks] == expected * (3 if name == "save" else 1),
                f"{name}: unexpected native click propagation {clicks}")
        for start in range(0, len(clicks), 4):
            group = clicks[start:start + 4]
            require(len({row["event"] for row in group}) == 1,
                    f"{name}: the capture, target, and ancestor did not share a native event")
            if group[0]["key"] == " ":
                release, = [row for row in keys if row["type"] == "keyup" and row["key"] == " "]
                require(release["target"] == group[0]["target"] and case.index(release) < case.index(group[0]),
                        f"{name}: Space did not activate the host after release")
        if name == "save":
            require(all(row.get("shift") is True for row in clicks[-4:]),
                    "The native Shift+Enter click lost its modifier")
        else:
            offsets = [row["offset"] for row in case if row["type"] == "scroll"]
            require(len(offsets) == 1 and offsets[0] > 0,
                    f"{name}: the link did not hold its positive native scroll offset")
    for name in ("veto", "base-veto"):
        case = [row for row in events if row["name"] == name]
        require([row["key"] for row in case if row["type"] == "keydown"] == ["Enter", " "] and
                all(row["type"] != "click" for row in case), f"{name}: native keyboard veto failed")
    for name in ("disabled", "disabled-focusable"):
        keys = [row["type"] for row in events if row["name"] == name]
        require(not set(keys) & {"click", "capture", "render", "ancestor", "pointerdown", "pressin", "keydown"},
                f"{name}: disabled input leaked into the public handlers")
    transition = [row["type"] for row in events if row["name"] == "disable"]
    require(transition.count("click") == transition.count("ancestor") == 1 and
            not set(transition) & {"pointerdown", "pressin", "keydown"},
            "The native Button leaked input after it disabled itself")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--bundle-id", required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--session", default="rnbase-button-device")
    parser.add_argument("--baseline", action="store_true")
    Replay(parser.parse_args()).run()
