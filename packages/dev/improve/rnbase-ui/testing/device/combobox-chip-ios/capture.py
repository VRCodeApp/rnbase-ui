"""Measure stock and custom Combobox chips in the retained Fabric app."""

import json
import os
from pathlib import Path
import runpy
import subprocess
import sys
import time

HERE = Path(__file__).resolve().parent
SHARED = runpy.run_path(str(HERE.parent / "trigger-disabled-ios/capture.py"))
DRIVER = SHARED["DRIVER"]
HID = SHARED["HID"]
USAGES = {
    "a": 4, "Enter": 40, "Escape": 41, "Tab": 43, "Space": 44,
    "Delete": 76, "ArrowRight": 79, "ArrowLeft": 80, "ArrowDown": 81, "ArrowUp": 82,
}


def enable_full_keyboard_access(device, run):
    def point(node):
        frame = node.get("rect") or {}
        return (round(frame.get("x", 0) + frame.get("width", 0) / 2),
                round(frame.get("y", 0) + frame.get("height", 0) / 2))

    device("open", "com.apple.Preferences", "--foreground")
    for label in ("Accessibility", "Keyboards & Typing", "Full Keyboard Access"):
        def snapshot_settings():
            data = device("snapshot", "--raw", "--observe-only")
            (run / ("settings-" + label.replace(" ", "-") + ".json")).write_text(
                json.dumps(data, indent=2) + "\n")
            return data["nodes"]

        nodes = snapshot_settings()
        if any(node.get("identifier") == "FKAEnabledSwitch" for node in nodes):
            break
        for _ in range(4):
            height = nodes[0]["rect"]["height"]
            matches = [node for node in nodes if node.get("label") == label
                       and node.get("type") in ("Cell", "Button", "StaticText")
                       and 70 < point(node)[1] < height - 40]
            if matches:
                target = next((node for node in matches if node.get("hittable")), matches[0])
                device("press", *point(target), "--settle")
                break
            device("scroll", "down", "--no-post-gesture-stabilization")
            nodes = snapshot_settings()
        else:
            raise LookupError("Settings row was not visible: " + label)
    device("wait", "id=FKAEnabledSwitch", 15_000)
    snapshot = device("snapshot", "--raw", "--observe-only")
    switch = next(node for node in snapshot["nodes"]
                  if node.get("identifier") == "FKAEnabledSwitch" and "value" in node)
    if str(switch["value"]) == "0":
        # SwiftUI exposes the whole labeled row as the Switch frame.
        frame = switch["rect"]
        device("press", round(frame["x"] + frame["width"] - 12), point(switch)[1], "--settle")
    snapshot = device("snapshot", "--raw", "--observe-only")
    assert any(node.get("identifier") == "FKAEnabledSwitch" and str(node.get("value")) == "1"
               for node in snapshot["nodes"])
    (run / "full-keyboard-access.json").write_text(json.dumps(snapshot, indent=2) + "\n")


def measure(args, device, records, trials):
    run, udid = args.run, args.udid
    focus_engine = os.environ.get("RNBASE_CHIP_FOCUS_ENGINE") == "1"
    if focus_engine:
        enable_full_keyboard_access(device, run)
        device("open", args.app_id, "--foreground")
    probe = run / "native-state.json"
    probe.unlink(missing_ok=True)
    env = dict(os.environ, SIMCTL_CHILD_DYLD_INSERT_LIBRARIES=str(run / "focus-probe.dylib"),
               SIMCTL_CHILD_RNBASE_CHIP_IOS_PROBE=str(probe))
    launch = subprocess.check_output(
        ["xcrun", "simctl", "launch", "--terminate-running-process", udid, args.app_id],
        env=env, text=True, timeout=45)
    pid = launch.strip().rsplit(":", 1)[1].strip()
    device("wait", "id=host-stock", 45_000)

    def fresh():
        after = time.time() + 0.36
        deadline = time.monotonic() + 12
        while time.monotonic() < deadline:
            if probe.exists() and probe.stat().st_mtime >= after:
                return json.loads(probe.read_text())
            time.sleep(0.08)
        raise TimeoutError("No fresh UIKit checkpoint")

    def tap(name):
        return device("press", "id=" + name)

    def coords(state, name):
        x, y, w, h = state["items"][name]["frame"]
        assert w > 0 and h > 0, state
        return [round(x + w / 2), round(y + h / 2)]

    with SHARED["companion"](run, udid) as socket:
        def key(name):
            subprocess.run([sys.executable, str(HID), str(socket), udid, str(USAGES[name]),
                            "--hold-ms", "95"], check=True, timeout=25)

        def begin(host, scenario):
            tap("host-" + host)
            tap("trial-" + scenario)
            device("wait", "text", host + "-" + scenario, 15_000)
            current = {"host": host, "case": scenario, "checkpoints": []}
            trials.append(current)
            return current

        def sample(trial, action, *, ax=False):
            state = fresh()
            row = {"action": action, "uikit": state, "eventCount": len(records())}
            if ax:
                snapshot = device("snapshot", "--raw", "--observe-only")
                saved = ("editor", "chip-apple", "chip-banana", "chip-cherry", "outside-editor",
                         "outside-press", "chip-list", "chip-popup", "option-a")
                row["ax"] = [node for node in snapshot.get("nodes", []) if node.get("identifier") in saved
                             or node.get("label") in ("apple", "banana", "cherry")]
            trial["checkpoints"].append(row)
            (run / "partial-trials.json").write_text(json.dumps(trials, indent=2) + "\n")
            print(trial["host"], trial["case"], action, state["firstResponder"], state["focusedItem"],
                  "list" if "chip-list" in state["items"] else "no-list", flush=True)
            return state

        if focus_engine:
            for host in ("stock", "generic", "editor"):
                trial = begin(host, "close")
                tap("editor")
                sample(trial, "focus-editor", ax=True)
                tap("focus-apple")
                sample(trial, "apple-ref")
                result = subprocess.run(
                    ["xcrun", "lldb", "--batch", "-p", pid, "-s", str(HERE / "request-engine-focus.lldb")],
                    capture_output=True, text=True, timeout=45)
                (run / f"focus-engine-{host}.log").write_text(result.stdout + result.stderr)
                assert result.returncode == 0 and "\nCHIP_SEED|" in result.stdout
                sample(trial, "engine-request", ax=True)
                for name in ("Tab", "ArrowRight"):
                    key(name)
                    sample(trial, name)
            (run / "events.json").write_text(json.dumps(records(), indent=2) + "\n")
            return

        for host in ("stock", "generic", "editor"):
            trial = begin(host, "close")
            tap("editor")
            sample(trial, "focus-editor", ax=True)
            tap("focus-apple")
            sample(trial, "apple-ref", ax=True)
            if host != "editor":
                key("a")
                sample(trial, "printable-after-ref")
                key("Tab")
                sample(trial, "physical-tab")

        trial = begin("editor", "veto")
        for attempt in (1, 2):
            tap("editor")
            sample(trial, f"focus-editor-{attempt}")
            tap("focus-apple")
            sample(trial, f"veto-{attempt}", ax=True)
        tap("outside-editor")
        sample(trial, "outside-editor-focus")

        trial = begin("stock", "press")
        tap("editor")
        state = sample(trial, "focus-editor", ax=True)
        apple = coords(state, "chip-apple")
        trial["appleTap"] = apple
        device("press", *apple)
        sample(trial, "chip-touch", ax=True)
        tap("outside-press")
        sample(trial, "unrelated-press", ax=True)

        for host in ("stock", "generic", "editor"):
            trial = begin(host, "nav")
            tap("focus-apple")
            sample(trial, "apple-ref")
            for index in range(1, 4):
                key("ArrowRight")
                sample(trial, f"right-{index}")
            tap("focus-apple")
            sample(trial, "apple-ref-again")
            key("ArrowLeft")
            sample(trial, "left")

        for host in ("stock", "editor"):
            trial = begin(host, "keys")
            for name in ("Enter", "Space", "ArrowDown", "ArrowUp", "a"):
                tap("focus-apple")
                sample(trial, "before-" + name)
                key(name)
                state = sample(trial, name, ax=name in ("ArrowDown", "ArrowUp"))
                if "chip-list" in state["items"]:
                    key("Escape")
                    sample(trial, "escape-after-" + name)

        for host in ("stock", "editor"):
            trial = begin(host, "remove")
            sample(trial, "original-mount")
            tap("focus-banana")
            sample(trial, "banana-ref")
            key("Delete")
            sample(trial, "forward-delete", ax=True)

    receipts = records()
    (run / "events.json").write_text(json.dumps(receipts, indent=2) + "\n")
    errors = subprocess.check_output(["stim", "logs", "--errors", "--json"], cwd=run / "app", text=True)
    (run / "runtime-errors.jsonl").write_text(errors)


if __name__ == "__main__":
    args = DRIVER["arguments"](__doc__)
    with SHARED["preserve_preferences"](args.run, args.udid):
        DRIVER["capture"](args, HERE, ("combobox", "host"), "host-stock", "CHIP_IOS ",
                          lambda device, records, trials: measure(args, device, records, trials),
                          open_timeout=150_000)
