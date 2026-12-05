"""Measure installed Toast touch ownership and UIKit movement on the retained iPhone."""

from contextlib import contextmanager
import json
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import time

HERE = Path(__file__).resolve().parent
DRIVER = runpy.run_path(str(HERE.parent / "retained-field-capture.py"))
CASES = (
    "declared", "unmarked", "declared-opaque-child", "custom-forwards",
    "custom-drops", "internal-adapted", "internal-unmarked", "internal-raw",
)
SYSTEM_DOMAINS = (
    "com.apple.Accessibility.plist", "com.apple.Preferences.plist", "com.apple.keyboard.plist",
    "com.apple.keyboard.preferences.plist", "com.apple.springboard.plist", ".GlobalPreferences.plist",
    "com.apple.FullKeyboardAccess.plist", "com.apple.accessibility.api.plist",
)


def power_state(udid):
    groups = json.loads(subprocess.check_output(["xcrun", "simctl", "list", "devices", "-j"]))["devices"]
    return next(row["state"] for group in groups.values() for row in group if row["udid"] == udid)


@contextmanager
def preserve_preferences(run, udid):
    assert power_state(udid) == "Shutdown"
    live = Path.home() / f"Library/Developer/CoreSimulator/Devices/{udid}/data/Library/Preferences"
    original = run / "system-preferences"
    original.mkdir()
    for name in SYSTEM_DOMAINS:
        if (live / name).is_file():
            shutil.copy2(live / name, original / name)

    def hashes(directory):
        return {name: DRIVER["sha"](directory / name) if (directory / name).is_file() else None
                for name in SYSTEM_DOMAINS}

    before = hashes(original)
    try:
        yield
    finally:
        assert power_state(udid) == "Shutdown"
        after = hashes(live)
        for name, digest in before.items():
            if after[name] != digest:
                if digest is None:
                    (live / name).unlink()
                else:
                    shutil.copy2(original / name, live / name)
        assert hashes(live) == before
        (run / "system-restoration.json").write_text(json.dumps({
            "power": "Shutdown", "matchingPreferences": before,
            "restoredDomains": [name for name in before if after[name] != before[name]],
        }, indent=2) + "\n")


def replay(args, device, records, trials):
    run = args.run
    native_log = run / "native-frames.ndjson"
    native_log.unlink(missing_ok=True)
    env = dict(os.environ, SIMCTL_CHILD_DYLD_INSERT_LIBRARIES=str(run / "probe.dylib"),
               SIMCTL_CHILD_RNBASE_TOAST_SWIPE_PROBE=str(native_log))
    subprocess.run(["xcrun", "simctl", "launch", "--terminate-running-process", args.udid, args.app_id],
                   env=env, check=True, timeout=45)

    def native_frames(mode):
        if not native_log.exists():
            return []
        rows = native_log.read_text().splitlines(keepends=True)
        return [row for line in rows if line.endswith("\n")
                if (row := json.loads(line))["mode"] == mode]

    def initial_frame(mode):
        deadline = time.monotonic() + 55
        while time.monotonic() < deadline:
            frames = native_frames(mode)
            if frames and frames[-1]["leaf"]:
                return frames[-1]
            time.sleep(0.05)
        raise TimeoutError(f"No mounted native hit target for {mode}")

    initial_frame(CASES[0])
    snapshot = device("snapshot", "-i")
    next_button = next(node for node in snapshot["nodes"] if node.get("identifier") == "next")
    rect = next_button["rect"]
    next_point = [round(rect["x"] + rect["width"] / 2), round(rect["y"] + rect["height"] / 2)]
    (run / "initial-ax.json").write_text(json.dumps(snapshot, indent=2) + "\n")

    def input_action(*action):
        try:
            return device(*action)
        except RuntimeError as error:
            message = str(error)
            if '"reason": "daemon_request_timeout"' not in message or '"dispatched": "no"' not in message:
                raise
            return device(*action)

    for index, mode in enumerate(CASES):
        if index:
            input_action("press", *next_point)
        before = initial_frame(mode)
        x, y, w, h = before["leaf"]
        point = [round(x + w / 2), round(y + h / 2)]
        trial = {"mode": mode, "before": before, "point": point}
        trials.append(trial)
        trial["gesture"] = input_action("gesture", "pan", *point, 0, -112, 480, "--hold-ms", 160)
        time.sleep(0.45)
        trial["frames"] = native_frames(mode)
        (run / "partial-trials.json").write_text(json.dumps(trials, indent=2) + "\n")
        print(mode, point, len(trial["frames"]), trial["frames"][-1]["root"], flush=True)

    events = records()
    for trial in trials:
        mode = trial["mode"]
        trial["events"] = [row for row in events if row["value"].get("mode") == mode
                           and row["time"] >= trial["before"]["time"] - 100]
        state = [row["value"].get("swiping") for row in trial["events"] if row["event"] == "state"]
        callbacks = [row["event"] for row in trial["events"] if row["event"] in ("close", "remove")]
        print(mode, state, callbacks, flush=True)

    errors = subprocess.check_output(["stim", "logs", "--errors", "--json"], cwd=run / "app", text=True)
    (run / "runtime-errors.jsonl").write_text(errors)
    assert not errors.strip(), errors


if __name__ == "__main__":
    args = DRIVER["arguments"](__doc__)
    with preserve_preferences(args.run, args.udid):
        DRIVER["capture"](args, HERE, ("toast", "host"), "mode", "TOAST_IGNORE_IOS ",
                          lambda device, records, trials: replay(args, device, records, trials),
                          open_timeout=240_000)
