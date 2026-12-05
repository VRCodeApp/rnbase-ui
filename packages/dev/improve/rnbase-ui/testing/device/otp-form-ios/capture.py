"""Replay OTP auto-submit and observe UIKit Form focus on the retained iPhone."""

import json
import os
from pathlib import Path
import runpy
import subprocess
import time


HERE = Path(__file__).resolve().parent
SHARED = runpy.run_path(str(HERE.parent / "trigger-disabled-ios/capture.py"))
DRIVER = SHARED["DRIVER"]
shutdown = runpy.run_path(str(HERE.parent / "menubar-ios-page-pan/arrangements/capture.py"))["shutdown"]


def measure(args, device, records, trials):
    run = args.run
    trace_path, command_path, ack_path = (run / name for name in
                                          ("native-trace.json", "command.json", "ack.json"))
    for path in (trace_path, command_path, ack_path):
        path.unlink(missing_ok=True)
    env = dict(os.environ, SIMCTL_CHILD_DYLD_INSERT_LIBRARIES=str(run / "otp-form-probe.dylib"),
               SIMCTL_CHILD_RNBASE_OTP_FORM_PROBE=str(run))
    subprocess.run(["xcrun", "simctl", "launch", "--terminate-running-process", args.udid, args.app_id],
                   env=env, check=True, timeout=45)
    command_id = 0

    def wait_for(read, matches, timeout=12):
        limit = time.monotonic() + timeout
        sample = None
        while time.monotonic() < limit:
            sample = read()
            if sample is not None and matches(sample):
                return sample
            time.sleep(0.04)
        raise TimeoutError(f"UIKit checkpoint not reached, last sample: {sample}")

    def state():
        samples = json.loads(trace_path.read_text()) if trace_path.is_file() else []
        return samples[-1] if samples else None

    def command(action, **data):
        nonlocal command_id
        command_id += 1
        temporary = command_path.with_suffix(".tmp")
        temporary.write_text(json.dumps(dict(id=command_id, action=action, **data)))
        temporary.replace(command_path)
        ack = wait_for(lambda: json.loads(ack_path.read_text()) if ack_path.is_file() else None,
                       lambda sample: sample["id"] == command_id)
        assert ack["ok"], ack
        return ack

    def accessibility():
        data = device("snapshot", "--raw", "--observe-only")
        return [node for node in data["nodes"] if
                node.get("identifier") in ("email", "email-error")
                or node.get("label") in ("Email", "Required")]

    wait_for(state, lambda sample: sample["trial"] == "0:invalid", timeout=75)
    modes = ["invalid"] if os.environ.get("RNBASE_OTP_FORM_FAULT") == "1" else [
        "invalid", "valid", "incomplete", "manual", "veto"]
    try:
        for mode in modes:
            preceding = state()["trial"]
            device("press", f"id=setup-{mode}")
            initial = wait_for(state, lambda sample: sample["trial"] != preceding
                               and sample["trial"].endswith(":" + mode)
                               and len(sample["slots"]) == 7)
            trial_id = initial["trial"]
            trial = {"mode": mode, "id": trial_id, "initial": initial}
            trials.append(trial)
            device("press", "id=slot-1")
            wait_for(state, lambda sample: sample["trial"] == trial_id and sample["focus"] == "slot-1")
            trial["before"] = command("observe")
            trial["beforeAX"] = accessibility()
            trial["edit"] = command("insert-text", trial=trial_id, slot="slot-1",
                                    text="12345" if mode == "incomplete" else "123456")
            time.sleep(0.50)
            trial["after"] = command("observe")
            trial["afterAX"] = accessibility()
            time.sleep(0.65)
            trial["settled"] = command("observe")
            trial["events"] = [row for row in records()
                               if str(row.get("value", {}).get("trial")) == trial_id.split(":")[0]]
            settled = trial["settled"]["before"]
            print(mode, settled["focus"], settled["emailBackground"],
                  [row["event"] for row in trial["events"]], flush=True)
            (run / "partial-trials.json").write_text(json.dumps(trials, indent=2) + "\n")
    finally:
        (run / "events.json").write_text(json.dumps(records(), indent=2) + "\n")
        (run / "clipboard.json").write_text(json.dumps(command("clipboard-check"), indent=2) + "\n")


if __name__ == "__main__":
    args = DRIVER["arguments"](__doc__)
    with SHARED["preserve_preferences"](args.run, args.udid):
        DRIVER["capture"](
            args, HERE, ("otp-field", "field", "form"), "trial-marker", "OTP_FORM_IOS ",
            lambda device, records, trials: measure(args, device, records, trials),
            open_timeout=240_000, open_flags=("--no-post-gesture-stabilization",),
            shutdown=lambda device, state: shutdown(device, state, args.udid),
        )
