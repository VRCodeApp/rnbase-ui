"""Replay public OTP paste handling in a retained Fabric simulator process."""
import json
import os
from pathlib import Path
import runpy
import subprocess
import time

HERE = Path(__file__).resolve().parent
shared = runpy.run_path(str(HERE.parent / "trigger-disabled-ios/capture.py"))
driver = shared["DRIVER"]
shutdown = runpy.run_path(str(HERE.parent / "menubar-ios-page-pan/arrangements/capture.py"))["shutdown"]
SCENES = {
    "231": (1, ["ab-12 cd!"]), "391": (1, ["12a34"]), "405": (1, ["1209"]),
    "440": (1, ["123456"]), "453": (1, ["123456", "654321", "654321"]),
    "472": (3, ["3456"]), "490": (1, ["123456"]), "829": (1, ["123456"]),
    "794": (1, ["1234"]), "815": (3, ["99"]), "typed": (1, ["123456"]),
    "invalid": (1, ["abc"]), "unrelated": (0, ["123456"]),
}


def measure(args, device, records, trials):
    run = args.run
    trace, request, reply = (run / name for name in ("native-trace.json", "command.json", "ack.json"))
    for path in (trace, request, reply):
        path.unlink(missing_ok=True)
    libraries = [run / "otp-clipboard.dylib"]
    if (run / "otp-paste-module.dylib").is_file():
        libraries.append(run / "otp-paste-module.dylib")
    env = dict(os.environ, SIMCTL_CHILD_DYLD_INSERT_LIBRARIES=os.pathsep.join(map(str, libraries)),
               SIMCTL_CHILD_RNBASE_OTP_FORM_PROBE=str(run))
    start_logs = len(records())
    subprocess.run(["xcrun", "simctl", "launch", "--terminate-running-process", args.udid, args.app_id],
                   env=env, check=True, timeout=45)
    sequence = 0

    def wait(read, matches):
        end = time.monotonic() + 35
        last = None
        while time.monotonic() < end:
            last = read()
            if last and matches(last):
                return last
            time.sleep(0.08)
        raise TimeoutError(str(last)[:1000])

    def command(action, **values):
        nonlocal sequence
        sequence += 1
        tmp = request.with_suffix(".tmp")
        tmp.write_text(json.dumps(dict(id=sequence, action=action, **values)))
        tmp.replace(request)
        result = wait(lambda: json.loads(reply.read_text()) if reply.exists() else None,
                      lambda row: row["id"] == sequence)
        assert result["ok"], result
        return result

    def state():
        return json.loads(trace.read_text())[-1] if trace.exists() else None

    wait(state, lambda row: len(row["slots"]) == 6)
    try:
        ready = wait(lambda: [row["value"] for row in records()[start_logs:] if row["event"] == "ready"],
                     lambda rows: True)[-1]
        assert ready["pasteModule"] == (len(libraries) == 2)
        (run / "runtime.json").write_text(json.dumps(ready) + "\n")
        for mode, (slot, texts) in SCENES.items():
            device("press", "id=setup-" + mode)
            initial = wait(state, lambda row: row["trial"].endswith(":" + mode) and all("slot-" + str(i) in row["slots"] for i in range(1, 7)))
            trial = {"mode": mode, "trial": initial["trial"], "samples": []}
            trials.append(trial)
            name = "slot-" + str(slot) if slot else "email"
            for text in texts:
                device("press", "id=" + name)
                wait(state, lambda row: row["focus"] == name and row["trial"] == trial["trial"])
                before = command("observe")["before"]
                start = len([row for row in records() if row["value"].get("trial") == trial["trial"]])
                action = command("insert-text" if mode == "typed" else "paste",
                                 text=text, trial=trial["trial"], slot=name, caretAtEnd=mode == "815")
                # UIKit paste obtains the provider's text asynchronously before RN commits the slots.
                time.sleep(0.9)
                after = command("observe")["before"]
                events = [row for row in records() if row["value"].get("trial") == trial["trial"]][start:]
                trial["samples"].append({"text": text, "before": before, "action": action,
                                         "after": after, "events": events})
            (run / "partial-trials.json").write_text(json.dumps(trials, indent=2) + "\n")
            print(mode, [(v["event"], v["value"].get("reason")) for v in trials[-1]["samples"][-1]["events"]], flush=True)
    finally:
        (run / "clipboard.json").write_text(json.dumps(command("clipboard-check")["clipboard"]) + "\n")


if __name__ == "__main__":
    args = driver["arguments"](__doc__)
    with shared["preserve_preferences"](args.run, args.udid):
        driver["capture"](
            args, HERE, ("otp-field",), "trial-marker", "OTP_CLIPBOARD_IOS ",
            lambda device, records, trials: measure(args, device, records, trials),
            open_timeout=240_000, open_flags=("--no-post-gesture-stabilization",),
            shutdown=lambda device, state: shutdown(device, state, args.udid),
        )
