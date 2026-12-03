"""Check real Fabric popup rectangles and simulator scroll events."""

import argparse
import json
import os
from pathlib import Path
import subprocess
import time


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--udid", required=True)
    parser.add_argument("--bundle-id", required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--baseline", action="store_true")
    parser.add_argument("--shutdown", action="store_true")
    args = parser.parse_args()
    metro = json.loads(args.metro.read_text())
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
    args.output.mkdir()
    observations = {}

    def device(*command):
        result = subprocess.run([
            "agent-device", *map(str, command), "--platform", "ios", "--udid", args.udid,
            "--session", "rnbase-select-geometry", "--json",
        ], cwd=args.app, env=env, capture_output=True, text=True, timeout=115)
        with (args.output / "commands.ndjson").open("a") as trace:
            print(json.dumps({
                "command": command, "status": result.returncode,
                "stdout": result.stdout, "stderr": result.stderr,
            }), file=trace)
        result.check_returncode()
        return json.loads(result.stdout)["data"]

    def tap(identifier):
        device("press", f"id={identifier}", "--settle", "--settle-quiet", 200, "--timeout", 8000)

    def sample():
        timestamp = time.time_ns() // 1_000_000
        tap("sample")
        for _ in range(8):
            result = subprocess.run(
                ["stim", "logs", "--source", "client", "--grep", r"\[select-aligned\]", "--json"],
                cwd=args.app, text=True, capture_output=True, check=True, timeout=25,
            )
            for line in reversed(result.stdout.splitlines()):
                log = json.loads(line)
                if log["ts"] >= timestamp and "[select-aligned] {" in log["msg"]:
                    sample = json.loads(log["msg"].split("[select-aligned] ", 1)[1])
                    assert sample["side"] == "none" and sample["popup"] and sample["scroller"], sample
                    return sample
            time.sleep(.2)
        raise AssertionError("No measured Select sample")

    try:
        device("open", args.bundle_id, "--foreground", "--relaunch", "--metro-host", "127.0.0.1",
               "--metro-port", metro["port"], "--timeout", 90000)
        device("wait", "text", "Aligned Select geometry", 90000)
        cases = ("bottom-list",) if args.baseline else ("bottom-list", "top-list", "bottom-popup")
        for case in cases:
            tap(case)
            tap("open")
            if case == "top-list":
                tap("end")
            before = sample()
            viewport = before["scroller"]
            x = round(viewport["x"] + viewport["width"] / 2)
            low = round(viewport["y"] + viewport["height"] * .34)
            high = round(viewport["y"] + viewport["height"] * .69)
            start, end = (low, high) if case == "top-list" else (high, low)
            device("swipe", x, start, x, end)
            after = sample()
            fresh_events = after["events"][len(before["events"]):]
            observations[case] = {"before": before, "after": after, "swipe": [x, start, x, end]}
            (args.output / "observations.json").write_text(json.dumps(observations, indent=2) + "\n")
            assert fresh_events, case
            last = fresh_events[-1]
            print(
                f"{case}: positioner {before['popup']} -> {after['popup']}, "
                f"{len(fresh_events)} native scroll events, final {last}",
                flush=True,
            )
            prior_offset = before["events"][-1]["y"] if before["events"] else 0
            signed_motion = [
                (event["y"] - prior_offset) * (-1 if case == "top-list" else 1)
                for event in fresh_events
            ]
            assert max(signed_motion) > 3, (case, signed_motion)
            old, new = before["popup"], after["popup"]
            if args.baseline:
                assert abs(new["height"] - old["height"]) < 2, (case, old, new)
                assert fresh_events[-1]["y"] > 3, (case, fresh_events)
            else:
                assert new["height"] > old["height"] + 3, (case, old, new)
                expected_edge = old["y"] if case == "top-list" else old["y"] + old["height"]
                after_edge = new["y"] if case == "top-list" else new["y"] + new["height"]
                assert abs(expected_edge - after_edge) < 2, (case, old, new)
                if case == "top-list":
                    assert abs(last["y"] - max(0, last["content"] - last["height"])) < 2, last
                else:
                    assert last["y"] < 2, last
    finally:
        device("close", *(("--shutdown",) if args.shutdown else ()))


if __name__ == "__main__":
    main()
