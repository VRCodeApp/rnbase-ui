"""Observe NumberField with an already connected Android debug app and Metro."""

import argparse
import json
import os
from pathlib import Path
import subprocess
import time


class Replay:
    def __init__(self, args):
        if not args.serial.startswith("emulator-"):
            raise ValueError("Expected an Android emulator serial")
        self.target = ["--platform", "android", "--serial", args.serial, "--session", args.session]
        self.adb = ["adb", "-s", args.serial, "shell", "input"]
        metro = json.loads(args.metro.read_text())
        self.env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
        self.output = args.output
        self.output.mkdir()
        self.results = {}

    def run(self, command):
        result = subprocess.run(command, env=self.env, capture_output=True, text=True, timeout=45)
        with (self.output / "actions.ndjson").open("a") as log:
            print(json.dumps({"command": command, "status": result.returncode,
                              "stdout": result.stdout, "stderr": result.stderr}), file=log)
        if result.returncode:
            raise RuntimeError(f"{command}: {result.stderr or result.stdout}")
        return result.stdout

    def device(self, *command):
        return json.loads(self.run(["agent-device", *command, *self.target, "--json"]))["data"]

    def press(self, name):
        self.device("press", f"id={name}")

    def key(self, *keys):
        self.run([*self.adb, "keyboard", "keyevent", *keys])

    def chord(self, *keys):
        self.run([*self.adb, "keyboard", "keycombination", "-t", "120", *keys])

    def observe(self, checkpoint, *, case, text=None, focus=None, selection=None, **trace_fields):
        time.sleep(0.25)
        try:
            frame = self.device("snapshot", "--timeout", "15000")
        except (RuntimeError, subprocess.TimeoutExpired) as error:
            self.results[checkpoint] = {"passed": False, "error": str(error)}
            print(f"{checkpoint}: snapshot unavailable", flush=True)
            return {}
        nodes = {node.get("identifier"): node for node in frame["nodes"]}
        editor = nodes.get("editor", {})
        trace_node = nodes.get("trace", {})
        label = trace_node.get("contentDescription") or trace_node.get("label")
        trace = json.loads(label) if label else {}
        observed = {"text": editor.get("value") or "", "focused": editor.get("focused", False), **{
            name: trace.get(name) for name in ("selection", "change", "commit", "reason", "key", "pointerType")
        }}
        passed = (
            bool(editor) and trace.get("name") == case and
            (text is None or observed["text"] == text) and
            (focus is None or observed["focused"] == focus) and
            (selection is None or observed["selection"] == {"start": selection[0], "end": selection[1]}) and
            all(trace.get(name) == value for name, value in trace_fields.items())
        )
        (self.output / f"{checkpoint}.json").write_text(json.dumps(frame, indent=2) + "\n")
        self.results[checkpoint] = {"passed": passed, "observed": observed, "trace": trace}
        print(f"{checkpoint}: {'pass' if passed else 'fail'} {observed}", flush=True)
        return nodes

    def focus_case(self, name):
        self.press(name)
        self.press("editor")

    def editing(self):
        self.focus_case("locale")
        self.key("KEYCODE_MOVE_END")
        self.observe("locale-focused", case="locale", text="1,2", focus=True, selection=(3, 3))
        self.key("KEYCODE_COMMA")
        self.observe("duplicate-decimal", case="locale", text="1,2", focus=True, change=0)

        self.focus_case("sign")
        self.key("KEYCODE_MOVE_END", "KEYCODE_MINUS")
        self.observe("duplicate-minus", case="sign", text="-5", focus=True, change=0)

        self.focus_case("sign")
        self.key("KEYCODE_MOVE_END")
        self.chord("KEYCODE_CTRL_LEFT", "KEYCODE_A")
        self.observe("whole-sign-selected", case="sign", text="-5", focus=True, selection=(0, 2))
        self.key("KEYCODE_MINUS")
        self.observe("replace-whole-sign", case="sign", text="-", focus=True, selection=(1, 1))

        self.focus_case("sign")
        self.key("KEYCODE_MOVE_HOME")
        self.chord("KEYCODE_SHIFT_LEFT", "KEYCODE_DPAD_RIGHT")
        self.observe("sign-selected", case="sign", text="-5", focus=True, selection=(0, 1))
        self.key("KEYCODE_MINUS")
        self.observe("replace-selected-sign", case="sign", text="-5", focus=True, selection=(1, 1))

        self.focus_case("accounting")
        self.chord("KEYCODE_SHIFT_LEFT", "KEYCODE_9")
        self.observe("accounting-parenthesis", case="accounting", text="(", focus=True)
        self.focus_case("standard")
        self.chord("KEYCODE_SHIFT_LEFT", "KEYCODE_9")
        self.observe("standard-parenthesis", case="standard", text="", focus=True)

    def steps(self):
        self.focus_case("step")
        self.key("KEYCODE_DPAD_UP")
        self.observe("hardware-increment", case="step", text="6", focus=True, value=6, reason="keyboard", commit=1)
        self.key("KEYCODE_DPAD_DOWN")
        self.observe("hardware-decrement", case="step", text="5", focus=True, value=5, reason="keyboard", commit=2)
        self.key("KEYCODE_MOVE_HOME")
        self.observe("hardware-home", case="step", text="-10", focus=True, value=-10, commit=3)
        self.key("KEYCODE_MOVE_END")
        self.observe("hardware-end", case="step", text="20", focus=True, value=20, commit=4)

    def pointer(self):
        self.focus_case("focus")
        self.observe("focus-consumer-selection", case="focus", text="100", focus=True, selection=(0, 3))
        self.focus_case("paste")
        self.key("KEYCODE_MOVE_HOME", "KEYCODE_DPAD_RIGHT")
        self.observe("unbounded-caret", case="paste", text="123", focus=True, selection=(1, 1))

        self.press("step")
        self.press("increment")
        self.observe("touch-tap", case="step", text="6", value=6, commit=1)
        self.device("longpress", "id=increment", "850")
        self.observe("touch-hold-release", case="step", commit=2)

        self.press("focus")
        nodes = self.observe("mouse-start", case="focus", text="100", focus=False)
        rect = nodes["increment"]["rect"]
        x = round(rect["x"] + rect["width"] / 2)
        y = round(rect["y"] + rect["height"] / 2)
        self.run([*self.adb, "mouse", "tap", str(x), str(y)])
        self.observe("mouse-focus-and-step", case="focus", text="101", focus=True, commit=1, pointerType="mouse")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--metro", required=True, type=Path)
    parser.add_argument("--session", required=True)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--group", action="append", choices=("editing", "steps", "pointer"))
    args = parser.parse_args()
    replay = Replay(args)
    errors = {}
    for name in args.group or ["editing", "steps", "pointer"]:
        group = getattr(replay, name)
        try:
            group()
        except (RuntimeError, KeyError, subprocess.TimeoutExpired) as error:
            errors[group.__name__] = str(error)
            print(f"{group.__name__}: unavailable {error}", flush=True)
    (args.output / "results.json").write_text(json.dumps({"checks": replay.results, "errors": errors}, indent=2) + "\n")


if __name__ == "__main__":
    main()
