"""Read first-commit milestones from an installed Fabric Preview Card and Tooltip."""

import json
from pathlib import Path
import runpy
import subprocess
import time

HERE = Path(__file__).resolve().parent
DRIVER = runpy.run_path(str(HERE.parent / "retained-field-capture.py"))
DEVICE = runpy.run_path(str(HERE.parent / "trigger-disabled-ios/capture.py"))
CASES = tuple(f"{family}-{scenario}" for family in ("preview-card", "tooltip")
              for scenario in ("open", "closed", "missing", "remove"))


def replay(args, device, records, trials):
    run = args.run

    def wait_for(mode, point):
        deadline = time.monotonic() + 32
        while time.monotonic() < deadline:
            for row in records():
                event = row["value"]
                if row["event"] == "sample" and event["mode"] == mode and event["point"] == point:
                    return event
            time.sleep(0.3)
        raise TimeoutError(f"No {point} checkpoint for {mode}")

    def press(identifier):
        command = ("press", f"id={identifier}")
        try:
            return device(*command)
        except RuntimeError as error:
            message = str(error)
            if '"reason": "daemon_request_timeout"' not in message or '"dispatched": "no"' not in message:
                raise
            return device(*command)

    def accessibility(mode, phase):
        snapshot = device("snapshot", "--raw", "--observe-only")
        (run / f"{mode}-{phase}-ax.json").write_text(json.dumps(snapshot, indent=2) + "\n")
        fields = ("identifier", "type", "role", "label", "value", "rect", "hittable")
        return [{key: node[key] for key in fields if key in node}
                for node in snapshot["nodes"] if node.get("identifier") in {"mode", "trigger", "popup"}]

    for mode in CASES:
        start = press("next")
        initial = wait_for(mode, "settled")
        trial = {"mode": mode, "mountTouch": start, "settled": initial,
                 "settledAX": accessibility(mode, "settled")}
        trials.append(trial)
        print(mode, initial["handleOpen"], initial["registeredToken"], initial["activeToken"],
              initial["changes"], flush=True)
        if mode.endswith("-remove"):
            trial["removeTouch"] = press("remove")
            trial["removed"] = wait_for(mode, "removal-settled")
            trial["removedAX"] = accessibility(mode, "removed")
        (run / "partial-trials.json").write_text(json.dumps(trials, indent=2) + "\n")

    trace = records()
    for trial in trials:
        trial["trace"] = [row for row in trace if row["value"].get("mode") == trial["mode"]]
    errors = subprocess.check_output(["stim", "logs", "--errors", "--json"], cwd=run / "app", text=True)
    (run / "runtime-errors.jsonl").write_text(errors)
    assert not errors.strip(), errors


if __name__ == "__main__":
    args = DRIVER["arguments"](__doc__)
    with DEVICE["preserve_preferences"](args.run, args.udid):
        DRIVER["capture"](args, HERE, ("preview-card", "host", "tooltip"), "mode", "DETACHED_COMMIT_IOS ",
                          lambda device, records, trials: replay(args, device, records, trials),
                          open_timeout=240_000)
