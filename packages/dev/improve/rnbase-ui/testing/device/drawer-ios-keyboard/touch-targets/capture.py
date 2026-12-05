"""Replay Drawer keyboard taps and cross-target releases on the retained iPhone."""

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
    state_path, contact_path, command_path, ack_path = (
        run / name for name in ("state.json", "contact.json", "command.json", "ack.json"))
    for path in (state_path, contact_path, command_path, ack_path):
        path.unlink(missing_ok=True)
    env = dict(os.environ, SIMCTL_CHILD_DYLD_INSERT_LIBRARIES=str(run / "drawer-touch-probe.dylib"),
               SIMCTL_CHILD_RNBASE_DRAWER_TOUCH_PROBE=str(run))
    subprocess.run(["xcrun", "simctl", "launch", "--terminate-running-process", args.udid, args.app_id],
                   env=env, check=True, timeout=45)
    developer = subprocess.check_output(["xcode-select", "-p"], text=True).strip()
    hardware = {"changed": False}
    failure = os.environ.get("RNBASE_DRAWER_TOUCH_FAULT") == "1"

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

    def phase_owner(sample):
        return "editor" if any(node["id"] in ("editor", "editor-area") for node in sample["focus"]) else None

    def changed_hardware(setting):
        subprocess.run([str(run / "simulator-keyboard"), developer, args.udid, setting], check=True, timeout=20)

    def start(mode):
        previous = state()["trial"]
        device("press", f"id=setup-{mode}")
        return await_state(lambda current: current["trial"] != previous
                           and current["trial"].endswith(":" + mode)
                           and current["keyboard"] is None and phase_owner(current) is None
                           and {"popup", "editor", "item"} <= current["frames"].keys())

    def drive(trial, label, start_point, delta=None):
        before = state()
        mark = len(records())
        contact_path.unlink(missing_ok=True)
        if delta is None:
            dispatched = device("press", *start_point)
        else:
            dispatched = device("gesture", "pan", *start_point, *delta, 95, "--hold-ms", 25)
        time.sleep(0.52)
        after = state()
        assert after["trial"] == before["trial"]
        contact = json.loads(contact_path.read_text())
        assert contact[0]["phase"] == "down" and contact[-1]["phase"] in ("up", "cancel"), contact
        assert contact[0]["state"]["trial"] == after["trial"], contact
        events = [row for row in records()[mark:] if str(row["value"].get("trial")) == after["trial"].split(":")[0]]
        expected_point = start_point if delta is None else [a + b for a, b in zip(start_point, delta)]
        row = {"label": label, "start": start_point, "plannedEnd": expected_point, "dispatch": dispatched,
               "before": before, "contact": contact, "after": after, "events": events}
        trial["actions"].append(row)
        print(trial["label"], label, contact[0]["point"], contact[-1]["point"],
              phase_owner(after), after["keyboard"], after["scroll"],
              [event["event"] for event in events], flush=True)
        (run / "partial-trials.json").write_text(json.dumps(trials, indent=2) + "\n")
        return row

    def center(view):
        x, y, width, height = state()["frames"][view]
        return [round(x + width / 2), round(y + height / 2)]

    def focused_keyboard():
        return await_state(lambda row: phase_owner(row) == "editor" and row["keyboard"] is not None, timeout=4)

    await_state(lambda row: row["trial"] == "0:direct" and "editor" in row["frames"], timeout=60)
    try:
        if os.environ.get("RNBASE_DRAWER_RESTORE_ON_START") == "1":
            changed_hardware("on")
        start("direct")
        device("press", *center("editor"))
        try:
            focused_keyboard()
            hardware["keyboardWithOriginalSetting"] = True
        except TimeoutError:
            assert phase_owner(state()) == "editor"
            hardware["keyboardWithOriginalSetting"] = False
            start("direct")
            time.sleep(0.55)
            changed_hardware("off")
            hardware["changed"] = True
            time.sleep(0.70)
            device("press", *center("editor"))
            focused_keyboard()

        for mode in (("scroll",) if failure else ("direct", "scroll", "lift", "plain-lift",
                                                    "eligible-input", "disabled-input",
                                                    "disabled-multiline", "enabled-multiline")):
            initial = start("lift" if mode == "eligible-input" else mode)
            trial = {"label": mode, "initial": initial, "actions": []}
            trials.append(trial)
            if mode in ("direct", "scroll"):
                drive(trial, "focus-editor", center("editor"))
                before_item = focused_keyboard()
                if mode == "scroll":
                    before_item = await_state(lambda row: row["scroll"]["offset"] > 200)
                assert before_item["frames"]["item"][1] + before_item["frames"]["item"][3] <= before_item["keyboard"][1]
                drive(trial, "first-item-tap", center("item"))
                await_state(lambda row: row["keyboard"] is None)
                if failure:
                    drive(trial, "second-item-tap", center("item"))
            elif mode in ("lift", "plain-lift"):
                x, y, width, height = state()["frames"]["editor"]
                item_x, _, _, _ = state()["frames"]["item"]
                assert abs(item_x - (x + width)) <= 2
                drive(trial, "cross-lift", [round(item_x - 2), round(y + height / 2)], [5, 5])
                drive(trial, "fresh-neighbor-tap", center("item"))
            else:
                drive(trial, "same-editor-tap", center("editor"))
                raw_ax = device("snapshot", "--raw", "--observe-only")
                trial["accessibility"] = [node for node in raw_ax["nodes"] if node.get("identifier") == "editor"]
    finally:
        try:
            command_path.write_text(json.dumps({"id": 1, "action": "clipboard-check"}))
            limit = time.monotonic() + 12
            while not ack_path.is_file() and time.monotonic() < limit:
                time.sleep(0.05)
            restored = json.loads(ack_path.read_text())
            assert restored["matches"]
            (run / "clipboard.json").write_text(json.dumps(restored, indent=2) + "\n")
        finally:
            if hardware["changed"]:
                changed_hardware("on")
                start("direct")
                device("press", *center("editor"))
                restored = await_state(lambda row: phase_owner(row) == "editor")
                time.sleep(0.5)
                hardware["restoredOriginal"] = restored["keyboard"] is None and state()["keyboard"] is None
                assert hardware["restoredOriginal"]
            else:
                hardware["restoredOriginal"] = True
            (run / "hardware.json").write_text(json.dumps(hardware, indent=2) + "\n")
            (run / "events.json").write_text(json.dumps(records(), indent=2) + "\n")


if __name__ == "__main__":
    args = DRIVER["arguments"](__doc__)
    with SHARED["preserve_preferences"](args.run, args.udid):
        DRIVER["capture"](
            args, HERE, ("drawer", "host"), "trial-marker", "DRAWER_TOUCH_IOS ",
            lambda device, records, trials: measure(args, device, records, trials),
            open_timeout=240_000, open_flags=("--no-post-gesture-stabilization",),
            shutdown=lambda device, state: shutdown(device, state, args.udid),
        )
