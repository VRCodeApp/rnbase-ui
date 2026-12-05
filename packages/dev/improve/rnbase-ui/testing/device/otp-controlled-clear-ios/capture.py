"""Replay the pinned controlled edits in the retained iOS app."""

import json
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import time

HERE = Path(__file__).resolve().parent
SHARED = runpy.run_path(str(HERE.parent / "trigger-disabled-ios/capture.py"))
DRIVER = SHARED["DRIVER"]
shutdown = runpy.run_path(str(HERE.parent / "menubar-ios-page-pan/arrangements/capture.py"))["shutdown"]
HID = HERE.parent / "dialog-ios-trap-tab/hid.py"


def measure(args, device, records, trials):
    run, udid = args.run, args.udid
    trace_path = run / "native-trace.json"
    command_path = run / "command.json"
    ack_path = run / "ack.json"
    for path in (trace_path, command_path, ack_path):
        path.unlink(missing_ok=True)
    env = dict(os.environ, SIMCTL_CHILD_DYLD_INSERT_LIBRARIES=str(run / "otp-probe.dylib"),
               SIMCTL_CHILD_RNBASE_OTP_CLEAR_PROBE=str(run))
    subprocess.run(["xcrun", "simctl", "launch", "--terminate-running-process", udid, args.app_id],
                   env=env, check=True, timeout=45)
    interpreter = Path(shutil.which("idb")).read_text().splitlines()[0].removeprefix("#!")
    command_id = 0

    def wait_for(read, matches, timeout=12):
        limit = time.monotonic() + timeout
        while time.monotonic() < limit:
            result = read()
            if result is not None and matches(result):
                return result
            time.sleep(0.04)
        raise TimeoutError(f"UIKit checkpoint not reached, last sample: {result}")

    def trace():
        return json.loads(trace_path.read_text()) if trace_path.exists() else []

    def state():
        samples = trace()
        return samples[-1] if samples else None

    def command(action, **data):
        nonlocal command_id
        command_id += 1
        path = command_path.with_suffix(".tmp")
        path.write_text(json.dumps(dict(id=command_id, action=action, **data)))
        path.replace(command_path)
        return wait_for(lambda: json.loads(ack_path.read_text()) if ack_path.exists() else None,
                        lambda ack: ack["id"] == command_id)

    def press(name):
        return device("press", f"id={name}")

    def start(mode):
        preceding = state()["trial"]
        press("setup-" + mode)
        initial = wait_for(state, lambda sample:
                           sample["trial"] != preceding and sample["trial"].endswith(":" + mode))
        trial = {"mode": mode, "id": initial["trial"], "steps": [{"name": "initial", "uiKit": initial}]}
        trials.append(trial)
        return trial

    def step(trial, name, **fields):
        snapshot = state()
        assert snapshot["trial"] == trial["id"], snapshot
        trial["steps"].append({"name": name, "uiKit": snapshot, **fields})
        print(trial["mode"], name, snapshot["focus"],
              [snapshot["slots"][slot]["text"] for slot in sorted(snapshot["slots"])], flush=True)

    def ax():
        snap = device("snapshot", "--raw", "--observe-only")
        return [{key: node.get(key) for key in ("identifier", "type", "label", "value")}
                for node in snap["nodes"] if (node.get("identifier") or "").startswith("slot-")]

    wait_for(state, lambda sample: sample["trial"] == "0:timed", timeout=50)
    with SHARED["companion"](run, udid) as socket:
        def key(usage):
            before = state()
            started = time.time_ns() // 1_000_000
            subprocess.run([interpreter, str(HID), str(socket), udid, str(usage), "--hold-ms", "70"],
                           check=True, timeout=15)
            time.sleep(0.35)
            return {"usage": usage, "before": before, "started": started}

        try:
            timed = start("timed")
            press("slot-1")
            wait_for(state, lambda sample: sample["focus"] == "slot-1")
            step(timed, "first-responder")
            full_code = command("insert-text", trial=timed["id"], slot="slot-1", text="111111")
            assert full_code["ok"], full_code
            time.sleep(0.8)
            step(timed, "after-timer", edit=full_code)
            for name, usage in (("nine", 38), ("eight", 37), ("backspace-one", 42), ("backspace-two", 42)):
                step(timed, name, key=key(usage))

            for mode in ("cleared", "shortened", "trailing"):
                external = start(mode)
                press("slot-6")
                wait_for(state, lambda sample: sample["focus"] == "slot-6")
                step(external, "focused-last")
                press("apply")
                time.sleep(0.4)
                step(external, "updated", accessibility=ax() if mode == "trailing" else [])

            if os.environ.get("RNBASE_OTP_CLEAR_FAULT") != "1":
                stock = start("stock")
                press("stock-editor")
                wait_for(state, lambda sample: sample["focus"] == "stock-editor")
                step(stock, "nine", key=key(38))
                step(stock, "backspace-one", key=key(42))
                step(stock, "backspace-empty", key=key(42))
        finally:
            (run / "events.json").write_text(json.dumps(records(), indent=2) + "\n")
            clipboard = command("clipboard-check")
            (run / "clipboard.json").write_text(json.dumps(clipboard, indent=2) + "\n")
            assert clipboard["ok"], clipboard


if __name__ == "__main__":
    args = DRIVER["arguments"](__doc__)
    with SHARED["preserve_preferences"](args.run, args.udid):
        DRIVER["capture"](
            args, HERE, ("otp-field",), "trial-marker", "OTP_CLEAR_IOS ",
            lambda device, records, trials: measure(args, device, records, trials),
            open_timeout=240_000, open_flags=("--no-post-gesture-stabilization",),
            shutdown=lambda device, state: shutdown(device, state, args.udid),
        )
