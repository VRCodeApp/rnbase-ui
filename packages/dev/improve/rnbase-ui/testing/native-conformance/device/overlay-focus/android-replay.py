"""Capture stock Android key traversal against the staged public packages."""

import argparse
import json
import os
from pathlib import Path
import subprocess


DEFAULT_CASES = ("dialog", "kept", "adjacent", "separated", "before", "combo-next", "combo-prev", "menu", "hidden")
REVERSE_CASES = ("adjacent-reverse", "separated-reverse", "before-reverse")
ARRANGEMENTS = ("contained", "detached", "multiple-detached")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--bundle-id", required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--session", default="rnbase-overlay-android")
    cases = DEFAULT_CASES + REVERSE_CASES
    parser.add_argument("--probe", choices=cases, nargs="+", default=cases)
    parser.add_argument("--reuse-session", action="store_true")
    parser.add_argument("--arrangement", action="append", choices=ARRANGEMENTS)
    parser.add_argument("--retained-apk", action="store_true")
    parser.add_argument("--single-pass", action="store_true")
    options = parser.parse_args()
    if not options.serial.startswith("emulator-"):
        parser.error("Pass the handed-off Android emulator serial.")

    metro = json.loads(options.metro.read_text())
    environment = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
    options.evidence.mkdir()
    actions = options.evidence / "actions.ndjson"

    def append(path, payload):
        with path.open("a") as log:
            print(json.dumps(payload), file=log)

    def run(command):
        result = subprocess.run(command, env=environment, capture_output=True, text=True, timeout=135)
        output = json.loads(result.stdout) if result.stdout.startswith("{") else result.stdout
        append(actions, {"command": command, "status": result.returncode, "output": output, "stderr": result.stderr})
        if result.returncode:
            raise RuntimeError(f"{' '.join(command)} failed: {output}")
        return output

    def agent(*command):
        return run([
            "agent-device", *command, "--platform", "android", "--serial", options.serial,
            "--session", options.session, "--json",
        ])["data"]

    def press(test_id):
        settle_timeout = ["--timeout", "2500"] if options.single_pass else []
        agent("press", f"id={test_id}", "--settle", *settle_timeout)

    def capture(name):
        snapshot = agent("snapshot", "--timeout", "45000")
        nodes = [node for node in snapshot["nodes"] if node.get("bundleId") == options.bundle_id]
        summary = {
            "arrangement": arrangement,
            "name": name,
            "focused": [
                {"identifier": node.get("identifier"), "label": node.get("label"), "class": node.get("type")}
                for node in nodes if node.get("focused") is True
            ],
            "visible": sorted({node["identifier"] for node in nodes if node.get("identifier")}),
        }
        (arrangement_evidence / f"{name}.json").write_text(json.dumps(snapshot, indent=2) + "\n")
        append(arrangement_evidence / "checkpoints.ndjson", summary)
        print(json.dumps(summary), flush=True)

    def key(name, *codes):
        # The agent-device Android keyboard API cannot inject Tab or Shift+Tab.
        command = "keycombination" if len(codes) > 1 else "keyevent"
        run(["adb", "-s", options.serial, "shell", "input", "keyboard", command, *codes])
        capture(name)

    def tab(name, backwards=False):
        codes = ("KEYCODE_SHIFT_LEFT", "KEYCODE_TAB") if backwards else ("KEYCODE_TAB",)
        key(name, *codes)

    def enter(case):
        press(case)
        agent("wait", "id=active-case", "45000")
        capture(f"{case}-initial")

    def replay(case):
        enter(case)
        if case == "dialog":
            tab("dialog-forward-1")
            tab("dialog-forward-2")
            tab("dialog-backward-1", backwards=True)
            key("dialog-activation-control", "KEYCODE_ENTER")
            press("change-dialog")
            capture("dialog-closed")
            tab("dialog-closed-forward")
            press("change-dialog")
            capture("dialog-reopened")
            tab("dialog-reopened-backward", backwards=True)
        elif case == "kept":
            press("popover-before")
            tab("kept-closed-forward-1")
            tab("kept-closed-forward-2")
            press("popover-trigger")
            capture("kept-opened")
            tab("kept-opened-forward")
            press("change-popover")
            capture("kept-closed-again")
            press("popover-trigger")
            capture("kept-reopened")
        elif case in ("adjacent", "separated", "before"):
            press("popover-inside")
            capture(f"{case}-inside")
            tab(f"{case}-forward")
        elif case in REVERSE_CASES:
            press("popover-inside")
            capture(f"{case}-inside")
            tab(f"{case}-backward", backwards=True)
            tab(f"{case}-reenter")
        elif case.startswith("combo-"):
            press("combo-input")
            capture(f"{case}-expanded")
            tab(f"{case}-leaving", backwards=case == "combo-prev")
            if not options.single_pass:
                press("cases")
                press(case)
                press("combo-input")
                capture(f"{case}-fresh-expanded")
                tab(f"{case}-fresh-leaving", backwards=case == "combo-prev")
        elif case == "menu":
            press("menu-trigger")
            capture("menu-expanded")
            tab("menu-forward")
            if not options.single_pass:
                press("cases")
                press(case)
                press("menu-trigger")
                capture("menu-fresh-expanded")
                key("menu-escape", "KEYCODE_ESCAPE")
        else:
            press("hide-button")
            capture("hidden-after-press")
            tab("hidden-forward")

    opened = options.reuse_session
    try:
        if not opened:
            relaunch = [] if options.retained_apk else ["--relaunch"]
            agent(
                "open", options.bundle_id, "--foreground", "--no-test-ime", *relaunch, "--timeout", "120000",
                "--metro-host", "10.0.2.2", "--metro-port", str(metro["port"]),
            )
            opened = True
        agent("wait", "text", "Android overlay focus evidence", "90000")
        if any(
            node.get("identifier") == "cases" for node in agent("snapshot")["nodes"]
        ):
            press("cases")
        for run_index, arrangement in enumerate(options.arrangement or ["contained"]):
            arrangement_evidence = options.evidence
            if options.arrangement:
                arrangement_evidence = options.evidence / arrangement
                arrangement_evidence.mkdir()
            if run_index:
                press("cases")
            press("arrangement-" + arrangement)
            capture("ready")
            for index, case in enumerate(options.probe):
                if index:
                    press("cases")
                replay(case)
    finally:
        if opened:
            agent("close")


if __name__ == "__main__":
    main()
