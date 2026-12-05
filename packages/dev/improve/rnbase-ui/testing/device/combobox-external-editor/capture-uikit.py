"""Measure the existing external-editor Combobox fixture on the retained iPhone."""

import json
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import time

HERE = Path(__file__).resolve().parent
DRIVER = runpy.run_path(str(HERE.parent / "retained-field-capture.py"))
DEVICE = runpy.run_path(str(HERE.parent / "trigger-disabled-ios/capture.py"))
HID = HERE.parent / "dialog-ios-trap-tab/hid.py"
AX_IDS = {"input", "trigger", "outside", "list", "apple", "banana", "checkpoint"}


def replay(args, device, records, trials):
    run, udid = args.run, args.udid
    native = run / "native-state.json"
    native.unlink(missing_ok=True)
    env = dict(os.environ, SIMCTL_CHILD_DYLD_INSERT_LIBRARIES=str(run / "probe.dylib"),
               SIMCTL_CHILD_RNBASE_COMBOBOX_EXTERNAL_PROBE=str(native))
    subprocess.run(["xcrun", "simctl", "launch", "--terminate-running-process", udid, args.app_id],
                   env=env, check=True, timeout=45)
    idb = Path(shutil.which("idb"))
    interpreter = idb.read_text().splitlines()[0].removeprefix("#!")
    actions = []

    def fresh():
        settle = time.time() + 0.31
        deadline = time.monotonic() + 40
        while time.monotonic() < deadline:
            if native.exists() and native.stat().st_mtime >= settle:
                return json.loads(native.read_text())
            time.sleep(0.08)
        raise TimeoutError("No fresh UIKit observation from the retained app")

    def checkpoint(label, ax=True):
        state = fresh()
        step = {"checkpoint": label, "uiKit": state}
        if ax:
            data = device("snapshot", "--raw", "--observe-only")
            (run / f"{label}-ax.json").write_text(json.dumps(data, indent=2) + "\n")
            fields = ("identifier", "label", "value", "type", "kind", "role", "focused", "enabled", "hittable", "rect")
            step["ax"] = [{k: node[k] for k in fields if k in node}
                          for node in data["nodes"] if node.get("identifier") in AX_IDS]
        trials.append(step)
        (run / "partial-trials.json").write_text(json.dumps(trials, indent=2) + "\n")
        print(label, state["firstResponder"], state["views"].get("text-field", {}).get("text"),
              list(state["views"]), flush=True)
        return state

    def tap(state, target):
        hits = state["views"][target]["hits"]
        hit = next((h for h in hits.values() if h["owner"] == target), hits["center"])
        point = [round(x) for x in hit["point"]]
        try:
            result = device("press", *point)
        except RuntimeError as error:
            if '"reason": "daemon_request_timeout"' not in str(error) or '"dispatched": "no"' not in str(error):
                raise
            result = device("press", *point)
        actions.append({"tap": target, "point": point, "expectedHit": hit, "response": result})

    with DEVICE["companion"](run, udid) as socket:
        def key(name, usage):
            command = [interpreter, str(HID), str(socket), udid, str(usage), "--hold-ms", "100"]
            subprocess.run(command, check=True, timeout=25)
            actions.append({"key": name, "usage": usage})

        initial = checkpoint("closed-initial")
        tap(initial, "input")
        checkpoint("open-editor-press")
        key("a", 4)
        key("p", 19)
        checkpoint("filtered")
        key("Escape", 41)
        escaped = checkpoint("after-Escape")
        if "apple" not in escaped["views"]:
            tap(escaped, "input")
            escaped = checkpoint("reopened-after-Escape")
        tap(escaped, "apple")
        selected = checkpoint("closed-by-option")
        tap(selected, "input")
        reopened = checkpoint("open-for-outside")
        tap(reopened, "outside")
        outside = checkpoint("closed-by-outside")
        tap(outside, "input")
        trigger_cycle = checkpoint("open-for-trigger")
        tap(trigger_cycle, "trigger")
        trigger_result = checkpoint("after-open-trigger-touch")
        if "list" in trigger_result["views"]:
            tap(trigger_result, "outside")
            trigger_result = checkpoint("closed-before-restored-trigger")
        tap(trigger_result, "trigger")
        restored = checkpoint("after-restored-trigger-touch")
        if "list" in restored["views"]:
            tap(restored, "outside")
            checkpoint("closed-final")

    (run / "actions.json").write_text(json.dumps(actions, indent=2) + "\n")
    events = records()
    latest = max(i for i, row in enumerate(events) if row["event"] == "ready")
    (run / "trace.json").write_text(json.dumps(events[latest:], indent=2) + "\n")
    errors = subprocess.check_output(["stim", "logs", "--errors", "--json"], cwd=run / "app", text=True)
    (run / "runtime-errors.jsonl").write_text(errors)
    assert not errors.strip(), errors


if __name__ == "__main__":
    args = DRIVER["arguments"](__doc__)
    with DEVICE["preserve_preferences"](args.run, args.udid):
        DRIVER["capture"](args, HERE, ("combobox", "host"), "checkpoint", "[combobox-external-device] ",
                          lambda device, records, trials: replay(args, device, records, trials),
                          open_timeout=240_000)
