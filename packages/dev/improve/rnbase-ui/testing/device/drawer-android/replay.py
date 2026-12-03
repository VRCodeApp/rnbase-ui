"""Record actual Android Drawer touches and native geometry against a retained Fabric APK."""

import argparse
import json
import os
from pathlib import Path
import subprocess
import time


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("metro", type=Path)
    parser.add_argument("evidence", type=Path)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--app", default="com.helloworld")
    parser.add_argument("--session", default="rnbase-drawer-android")
    parser.add_argument(
        "--phase",
        choices=("ime", "compare", "inset", "nested", "edge", "exit", "retap-after-back", "all"),
        default="all",
    )
    parser.add_argument("--scale", type=float, help="Display scale from a previous sample on this emulator")
    parser.add_argument("--reuse", action="store_true")
    parser.add_argument("--keep-open", action="store_true")
    args = parser.parse_args()
    if not args.serial.startswith("emulator-"):
        raise ValueError("The Drawer replay requires the explicitly handed-off Android emulator")
    metro = json.loads(args.metro.read_text())
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
    args.evidence.mkdir(parents=True)
    checkpoints = {}
    scale = args.scale

    def agent(*action):
        command = [
            "agent-device", *action, "--platform", "android", "--serial", args.serial,
            "--session", args.session, "--json",
        ]
        started = time.monotonic()
        result = subprocess.run(command, env=env, capture_output=True, text=True, timeout=150)
        raw = result.stdout.strip()
        payload = json.loads(raw) if raw.startswith("{") else raw
        with (args.evidence / "actions.ndjson").open("a") as log:
            print(json.dumps({
                "input": command, "durationMs": round((time.monotonic() - started) * 1000),
                "status": result.returncode, "response": payload, "stderr": result.stderr,
            }), file=log)
        if result.returncode or not isinstance(payload, dict) or not payload.get("success", True):
            raise RuntimeError(f"{' '.join(command)} failed: {str(payload)[:1000]}")
        return payload["data"]

    def press(test_id):
        agent("press", f"id={test_id}", "--settle", "--settle-quiet", "200", "--timeout", "18000")

    def snapshot():
        return agent("snapshot", "--force-full", "--timeout", "65000")

    def node(data, test_id):
        return next(
            item for item in data["nodes"]
            if item.get("identifier") == test_id or (item.get("identifier") or "").endswith(f"id/{test_id}")
        )

    def pan(test_id, dx, dy, duration=520):
        rect = node(snapshot(), test_id)["rect"]
        # agent-device Android rectangles and pan destinations are screen pixels.
        x = round(rect["x"] + rect["width"] / 2)
        y = round(rect["y"] + rect["height"] / 2)
        if dy < 0:
            y = min(round(rect["y"] + rect["height"] - 4), y + round(20 * scale))
        agent("gesture", "pan", str(x), str(y), str(round(dx * scale)),
              str(round(dy * scale)), str(duration))

    def read(name, source="read-ime"):
        nonlocal scale
        press(source)
        tree = snapshot()
        mark = node(tree, "reading")
        raw = next(
            candidate for key in ("label", "value", "text")
            if isinstance(candidate := mark.get(key), str) and candidate.startswith("{")
        )
        sample = json.loads(raw)
        if "screen" in sample:
            scale = sample["screen"]["scale"]
        checkpoints[name] = sample
        (args.evidence / f"{name}.json").write_text(json.dumps(tree, indent=2) + "\n")
        (args.evidence / "checkpoints.json").write_text(json.dumps(checkpoints, indent=2) + "\n")
        print(name, json.dumps(sample), flush=True)
        return sample

    opened = args.reuse
    try:
        if not opened:
            relaunch = () if args.phase == "retap-after-back" else ("--relaunch",)
            agent("open", args.app, *relaunch, "--foreground", "--no-test-ime",
                  "--metro-host", "10.0.2.2", "--metro-port", str(metro["port"]),
                  "--timeout", "120000")
            opened = True
        if args.phase in ("ime", "all"):
            press("mode-resize")
            read("resize-initial")
            pan("upper", 0, -26)
            read("resize-after-pan")
            press("upper")
            read("resize-keyboard-open")
            agent("screenshot", str(args.evidence / "gboard.png"))
            press("upper")
            read("resize-retap")
            press("focus-lower")
            read("resize-lower")
            press("hide-ime")
            read("resize-hidden")

        if args.phase in ("ime", "compare", "all"):
            for mode in ("control", "overlap"):
                press(f"mode-{mode}")
                read(f"{mode}-initial")
                press("focus-lower")
                read(f"{mode}-lower")
                press("hide-ime")
                read(f"{mode}-hidden")

        if args.phase in ("inset", "all"):
            press("mode-inset")
            read("inset-initial")
            press("upper")
            read("inset-keyboard-open")
            press("focus-lower")
            read("inset-lower")
            press("hide-ime")
            read("inset-hidden")

        if args.phase == "retap-after-back":
            press("mode-inset")
            read("retap-before-focus")
            press("upper")
            shown = read("retap-ime-shown")
            if not shown["keyboard"] or shown["focused"] != "upper":
                raise RuntimeError("Gboard was not open for the upper field before system Back")
            agent("back", "--system", "--settle", "--timeout", "18000")
            read("retap-ime-closed")
            press("upper")
            read("retap-ime-shown-again")
            agent("screenshot", str(args.evidence / "gboard-retap.png"))
            press("hide-ime")
            read("retap-cleanup")

        if args.phase in ("nested", "all"):
            if scale is None:
                press("mode-resize")
                read("density")
            press("mode-nested")
            press("open-child")
            read("nested-initial", "child-trace")
            pan("horizontal-scroll", -120, 0)
            read("nested-horizontal", "child-trace")
            pan("vertical-drag", 0, -115)
            read("nested-away-from-edge", "child-trace")
            pan("vertical-scroll", 0, 85)
            read("nested-returning-to-edge", "child-trace")
            pan("vertical-scroll", 0, 90)
            read("nested-top", "child-trace")
            pan("vertical-drag", 0, 166, 760)
            read("nested-release", "gesture-trace")

        if args.phase == "edge":
            if scale is None:
                press("mode-resize")
                read("density")
            press("mode-nested")
            press("open-child")
            read("edge-initial", "child-trace")
            pan("vertical-drag", 0, 166, 480)
            read("edge-release", "gesture-trace")

        if args.phase in ("exit", "all"):
            if scale is None:
                press("mode-resize")
                read("density")
            press("mode-exit")
            read("exit-initial", "read-exit")
            # Set the start near the left side of the narrow drawer so the drag stays on-screen.
            rect = node(snapshot(), "exit-drag")["rect"]
            x = round(rect["x"] + 12 * scale)
            y = round(rect["y"] + rect["height"] / 2)
            for name in ("exit-canceled", "exit-accepted"):
                agent("gesture", "pan", str(x), str(y), str(round(70 * scale)), "0", "550")
                read(name, "read-exit")
    finally:
        if opened and not args.keep_open:
            agent("close")


if __name__ == "__main__":
    main()
