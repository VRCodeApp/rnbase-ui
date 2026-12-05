"""Replay coordinate presses on portalled content, its unrelated twin, and wrapper padding."""

import json
import os
from pathlib import Path
import runpy
import subprocess
import time

HERE = Path(__file__).resolve().parent
SHARED = runpy.run_path(str(HERE.parent / "trigger-disabled-ios/capture.py"))
DRIVER = SHARED["DRIVER"]
AX_IDS = {"status", "trigger", "editor", "list", "apple", "banana", "owned", "foreign", "outside", "pad"}


def measure(args, device, records, trials):
    path = args.run / "native-state.json"
    path.unlink(missing_ok=True)
    environment = dict(os.environ,
                       SIMCTL_CHILD_DYLD_INSERT_LIBRARIES=str(args.run / "portal-probe.dylib"),
                       SIMCTL_CHILD_RNBASE_COMBOBOX_PORTAL_PROBE=str(path))
    subprocess.run(["xcrun", "simctl", "launch", "--terminate-running-process", args.udid, args.app_id],
                   env=environment, check=True, timeout=45)

    def native(scene):
        # Require an updated passive sample after each action.
        settled = time.time() + 0.27
        deadline = time.monotonic() + 12
        while time.monotonic() < deadline:
            if path.exists() and path.stat().st_mtime >= settled:
                result = json.loads(path.read_text())
                if result["scene"] == scene:
                    return result
            time.sleep(0.08)
        raise TimeoutError(f"No current UIKit state for {scene}")

    def sample(scene):
        snapshot = device("snapshot", "--raw", "--observe-only")
        fields = {"identifier", "label", "value", "type", "role", "enabled", "hittable", "rect"}
        accessibility = [{key: value for key, value in node.items() if key in fields}
                         for node in snapshot["nodes"] if node.get("identifier") in AX_IDS]
        return {"native": native(scene), "accessibility": accessibility}

    def tap(scene, target, before):
        x, y, width, height = before["native"]["views"][target]["frame"]
        point = [round(x + width / 2), round(y + height / 2)]
        mark = len(records())
        dispatch = device("press", *point)
        # Allow the host's release microtask and the popup exit to settle.
        time.sleep(0.72)
        outcome = sample(scene)
        events = [event for event in records()[mark:] if event["value"].get("scene") == scene]
        print(scene, target, point,
              [(event["event"], event["value"].get("reason")) for event in events],
              flush=True)
        return {"target": target, "point": point, "dispatch": dispatch, "events": events, "after": outcome}

    for index, (scene, actions) in enumerate(
        (("owned", ("owned", "outside")), ("foreign", ("foreign",)), ("pad", ("trigger", "pad")))
    ):
        if index:
            device("press", "id=next")
        device("wait", "text", scene, 15_000)
        before = sample(scene)
        trial = {"scene": scene, "before": before, "steps": []}
        trials.append(trial)
        for target in actions:
            step = tap(scene, target, before)
            trial["steps"].append(step)
            before = step["after"]
        (args.run / "events.json").write_text(json.dumps(records(), indent=2) + "\n")


if __name__ == "__main__":
    args = DRIVER["arguments"](__doc__)
    with SHARED["preserve_preferences"](args.run, args.udid):
        DRIVER["capture"](
            args, HERE, ("combobox", "host"), "scene", "COMBOBOX_PORTALLED_IOS ",
            lambda device, records, trials: measure(args, device, records, trials), open_timeout=150_000,
        )
