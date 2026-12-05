"""Observe real UIKit touch focus, inline blur and Drawer slack on the retained iPhone."""

import json
import os
from pathlib import Path
import runpy
import subprocess
import time

HERE = Path(__file__).resolve().parent
DEVICE = HERE.parents[1]
SHARED = runpy.run_path(str(DEVICE / "trigger-disabled-ios/capture.py"))
DRIVER = SHARED["DRIVER"]
shutdown = runpy.run_path(str(DEVICE / "menubar-ios-page-pan/arrangements/capture.py"))["shutdown"]


def measure(args, device, records, trials):
    run = args.run
    state_path, contact, command, ack = (
        run / name for name in ("state.json", "contact.json", "command.json", "ack.json")
    )
    for file in (state_path, contact, command, ack, run / "timeline.json"):
        file.unlink(missing_ok=True)
    env = dict(
        os.environ,
        SIMCTL_CHILD_DYLD_INSERT_LIBRARIES=str(run / "drawer-blur-probe.dylib"),
        SIMCTL_CHILD_RNBASE_DRAWER_BLUR_PROBE=str(run),
    )
    subprocess.run(["xcrun", "simctl", "launch", "--terminate-running-process", args.udid, args.app_id],
                   env=env, check=True, timeout=45)
    developer = subprocess.check_output(["xcode-select", "-p"], text=True).strip()
    hardware = {"changed": False}

    def state():
        return json.loads(state_path.read_text()) if state_path.is_file() else None

    def await_state(predicate, timeout=12):
        deadline = time.monotonic() + timeout
        last = None
        while time.monotonic() < deadline:
            last = state()
            if last is not None and predicate(last):
                return last
            time.sleep(0.04)
        raise TimeoutError(f"No UIKit checkpoint, last state: {last}")

    def focused(sample, name):
        return sample["editors"].get(name, {}).get("focused") is True

    def keyboard_setting(setting):
        subprocess.run([str(run / "simulator-keyboard"), developer, args.udid, setting],
                       check=True, timeout=20)

    def start(mode):
        previous = state()["trial"]
        device("press", f"id=setup-{mode}")
        return await_state(lambda current: current["trial"] != previous
                           and current["trial"].endswith(":" + mode)
                           and current["keyboard"] is None and not current["focus"]
                           and {"outside", "inside", "target"} <= current["editors"].keys())

    def tap(name):
        before = state()
        mark = len(records())
        x, y, width, height = before["frames"][name]
        visible = min(y + height, before["keyboard"][1]) if before["keyboard"] else y + height
        assert visible > y + 5, (name, before)
        point = [round(x + width / 2), round(y + min(12, (visible - y) / 2))]
        contact.unlink(missing_ok=True)
        delivery = device("press", *point)
        touch = await_state(lambda sample: contact.is_file() and sample["trial"] == before["trial"])
        touches = json.loads(contact.read_text())
        assert [entry["phase"] for entry in touches] == ["down", "up"], touches
        assert touches[0]["state"]["trial"] == touch["trial"]
        time.sleep(0.65)
        after = state()
        assert after["trial"] == before["trial"]
        observed = [row for row in records()[mark:] if str(row["value"].get("trial")) == after["trial"].split(":")[0]]
        print(after["trial"], name, point, "keyboard", after["keyboard"], "scroll", after["scroll"],
              "tail", after["tail"], "events", [row["event"] for row in observed], flush=True)
        return {"name": name, "point": point, "before": before, "dispatch": delivery,
                "contact": touches, "after": after, "events": observed}

    await_state(lambda row: row["trial"] == "0:outside-blur" and len(row["editors"]) == 3, timeout=60)
    try:
        if os.environ.get("RNBASE_DRAWER_RESTORE_ON_START") == "1":
            keyboard_setting("on")
        tap("outside")
        try:
            await_state(lambda row: focused(row, "outside") and row["keyboard"] is not None, timeout=4)
            hardware["keyboardWithOriginalSetting"] = True
        except TimeoutError:
            assert focused(state(), "outside")
            hardware["keyboardWithOriginalSetting"] = False
            start("outside-blur")
            keyboard_setting("off")
            hardware["changed"] = True
            time.sleep(0.7)
            tap("outside")
            await_state(lambda row: focused(row, "outside") and row["keyboard"] is not None, timeout=4)

        modes = ("inside-blur", "inside-keep") if os.environ.get("RNBASE_DRAWER_BLUR_FAULT") == "1" else (
            "outside-blur", "outside-keep", "inside-blur", "inside-keep")
        for mode in modes:
            initial = start(mode)
            seed = mode.split("-")[0]
            row = {"mode": mode, "initial": initial, "actions": []}
            trials.append(row)
            row["actions"].append(tap(seed))
            await_state(lambda row: focused(row, seed) and row["keyboard"] is not None)
            row["actions"].append(tap("target"))
            (run / "partial-trials.json").write_text(json.dumps(trials, indent=2) + "\n")
    finally:
        try:
            command.write_text(json.dumps({"id": 1, "action": "clipboard-check"}))
            deadline = time.monotonic() + 12
            while not ack.is_file() and time.monotonic() < deadline:
                time.sleep(0.05)
            receipt = json.loads(ack.read_text())
            assert receipt["matches"]
            (run / "clipboard.json").write_text(json.dumps(receipt, indent=2) + "\n")
        finally:
            if hardware["changed"]:
                keyboard_setting("on")
                start("outside-blur")
                tap("outside")
                hardware["restoredOriginal"] = focused(state(), "outside") and state()["keyboard"] is None
                assert hardware["restoredOriginal"]
            else:
                hardware["restoredOriginal"] = True
            (run / "hardware.json").write_text(json.dumps(hardware, indent=2) + "\n")
            (run / "events.json").write_text(json.dumps(records(), indent=2) + "\n")


if __name__ == "__main__":
    args = DRIVER["arguments"](__doc__)
    with SHARED["preserve_preferences"](args.run, args.udid):
        DRIVER["capture"](
            args, HERE, ("drawer", "host"), "trial-marker", "DRAWER_BLUR_IOS ",
            lambda device, records, trials: measure(args, device, records, trials),
            open_timeout=240_000, open_flags=("--no-post-gesture-stabilization",),
            shutdown=lambda device, state: shutdown(device, state, args.udid),
        )
