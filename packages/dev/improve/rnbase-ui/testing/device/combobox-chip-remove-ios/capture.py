"""Replay the pinned Combobox ChipRemove routes with stock iPhone touch and UIKit focus."""

import json
import os
from pathlib import Path
import runpy
import subprocess
import time

HERE = Path(__file__).resolve().parent
DEVICE = HERE.parent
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
        SIMCTL_CHILD_DYLD_INSERT_LIBRARIES=str(run / "chip-remove-probe.dylib"),
        SIMCTL_CHILD_RNBASE_CHIP_REMOVE_PROBE=str(run),
    )
    subprocess.run(["xcrun", "simctl", "launch", "--terminate-running-process", args.udid, args.app_id],
                   env=env, check=True, timeout=45)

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

    def press(*coordinates, target):
        contact.unlink(missing_ok=True)
        try:
            return device("press", *coordinates)
        except RuntimeError as error:
            report = json.loads(str(error))["error"]
            if report["code"] != "XCTEST_RECORDED_FAILURE":
                raise
            # A relaunch can invalidate XCTest's post-tap app query. Accept the
            # press only when our observer received both UIKit phases on the target.
            await_state(lambda _: contact.is_file(), timeout=3)
            phases = json.loads(contact.read_text())
            assert [row["phase"] for row in phases] == ["down", "up"]
            assert all(any(node["id"] == target for node in row["delivery"]) for row in phases)
            return {"uiautomationDiagnostic": report["diagnosticId"], "verifiedByUIKitContact": True}

    def start(mode):
        previous = state()["trial"]
        press(f"id=setup-{mode}", target=f"setup-{mode}")
        return await_state(lambda current: current["trial"] != previous
                           and current["trial"].endswith(":" + mode)
                           and "remove-apple" in current["hosts"]
                           and "popup" not in current["hosts"] and not current["focus"])

    def tap(name):
        before = state()
        mark = len(records())
        host = before["hosts"].get(name)
        if not host or host["hidden"]:
            return {"name": name, "missing": True, "before": before}
        x, y, width, height = host["frame"]
        point = [round(x + width / 2), round(y + height / 2)]
        assert width > 0 and height > 0, (name, host)
        delivery = press(*point, target=name)
        await_state(lambda sample: contact.is_file() and sample["trial"] == before["trial"])
        touches = json.loads(contact.read_text())
        assert [entry["phase"] for entry in touches] == ["down", "up"], touches
        assert all(entry["state"]["trial"] == before["trial"] for entry in touches)
        time.sleep(0.5)
        after = state()
        assert after["trial"] == before["trial"]
        observed = [row for row in records()[mark:] if str(row["data"].get("trial")) == after["trial"].split(":")[0]]
        print(after["trial"], name, point,
              [[node["id"] for node in phase["hit"][:4]] for phase in touches],
              "focus", [pick["id"] for pick in after["focus"][:4]],
              "mounted", sorted(after["hosts"]),
              "events", [(row["event"], row["data"].get("reason")) for row in observed], flush=True)
        return {"name": name, "point": point, "before": before, "dispatch": delivery,
                "contact": touches, "after": after, "events": observed}

    def ax():
        raw = device("snapshot", "--raw", "--observe-only")
        names = {"chip-apple", "remove-apple", "popup", "list", "editor", "option-apple", "option-banana"}
        return [node for node in raw["nodes"] if node.get("identifier") in names]

    await_state(lambda row: row["trial"] == "0:181" and "backing-editor" in row["hosts"], timeout=60)
    try:
        if os.environ.get("RNBASE_CHIP_REMOVE_FOCUSED") == "1":
            modes = ["235-focused"]
        elif os.environ.get("RNBASE_CHIP_REMOVE_FAULT") == "1":
            modes = ["181", "202", "235", "235-focused"]
        else:
            modes = ["181", "202", "235", "veto", "outside", "read-only", "disabled"]
        for mode in modes:
            ui_mode = "235" if mode == "235-focused" else mode
            initial = state() if mode == "181" else start(ui_mode)
            row = {"mode": mode, "initial": initial, "actions": []}
            trials.append(row)
            if ui_mode in ("202", "235", "veto", "outside"):
                row["actions"].append(tap("trigger"))
            if mode == "235-focused":
                row["actions"].append(tap("editor"))
            if ui_mode == "235":
                row["axBefore"] = ax()
            row["actions"].append(tap("outside" if mode == "outside" else "remove-apple"))
            if ui_mode == "235":
                row["axAfter"] = ax()
                row["actions"].append(tap("option-apple"))
                row["axReselected"] = ax()
            (run / "partial-trials.json").write_text(json.dumps(trials, indent=2) + "\n")
    finally:
        command.write_text(json.dumps({"id": 1, "action": "clipboard-check"}))
        deadline = time.monotonic() + 12
        while not ack.is_file() and time.monotonic() < deadline:
            time.sleep(0.05)
        receipt = json.loads(ack.read_text())
        assert receipt["matches"]
        (run / "clipboard.json").write_text(json.dumps(receipt, indent=2) + "\n")
        (run / "events.json").write_text(json.dumps(records(), indent=2) + "\n")


if __name__ == "__main__":
    args = DRIVER["arguments"](__doc__)
    with SHARED["preserve_preferences"](args.run, args.udid):
        DRIVER["capture"](
            args, HERE, ("combobox", "host"), "trial-marker", "CHIP_REMOVE_IOS ",
            lambda device, records, trials: measure(args, device, records, trials),
            open_timeout=240_000, open_flags=("--no-post-gesture-stabilization",), runtime_key="data",
            shutdown=lambda device, state: shutdown(device, state, args.udid),
        )
