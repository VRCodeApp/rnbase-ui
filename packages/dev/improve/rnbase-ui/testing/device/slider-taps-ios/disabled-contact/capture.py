"""Record the retained iPhone's Slider handoff while a physical gesture is active."""

import json
import os
from pathlib import Path
import runpy
import subprocess
import time

HERE = Path(__file__).resolve().parent
SHARED = runpy.run_path(str(HERE.parents[1] / "trigger-disabled-ios/capture.py"))
DRIVER = SHARED["DRIVER"]


def measure(args, device, records, trials):
    path = args.run / "native-timeline.ndjson"
    environment = dict(os.environ,
                       SIMCTL_CHILD_DYLD_INSERT_LIBRARIES=str(args.run / "slider-probe.dylib"),
                       SIMCTL_CHILD_RNBASE_SLIDER_PROBE=str(path))
    subprocess.run(["xcrun", "simctl", "launch", "--terminate-running-process", args.udid, args.app_id],
                   env=environment, check=True, timeout=45)

    def native():
        if not path.is_file():
            return []
        # The writer adds a complete JSON record followed by a newline.
        return [json.loads(line) for line in path.read_text().splitlines(keepends=True)
                if line.endswith("\n")]

    def wait_for_event(event, scene, mark=0, **fields):
        deadline = time.monotonic() + 15
        while time.monotonic() < deadline:
            for item in reversed(records()[mark:]):
                value = item["value"]
                if (item["event"] == event and value.get("scene") == scene
                        and all(value.get(key) == expected for key, expected in fields.items())):
                    return value
            time.sleep(0.08)
        raise TimeoutError((event, scene))

    def sample(scene):
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            states = native()
            if states and states[-1]["scene"] == scene:
                break
            time.sleep(0.08)
        else:
            raise TimeoutError(f"No UIKit sample for {scene}")
        raw = device("snapshot", "--raw", "--observe-only")
        fields = {"identifier", "label", "value", "type", "role", "enabled", "hittable", "focused", "rect"}
        accessibility = [
            {key: value for key, value in node.items() if key in fields}
            for node in raw["nodes"] if node.get("identifier") in {"thumb", "value", "editor", "status"}
        ]
        return {"native": native()[-1], "accessibility": accessibility}

    def gesture(rect, start, end):
        assert (rect["width"], rect["height"]) == (200, 40), rect
        x = round(rect["x"] + rect["width"] * start / 100)
        y = round(rect["y"] + rect["height"] / 2)
        distance = round(rect["width"] * (end - start) / 100)
        action = device("gesture", "pan", x, y, distance, 0, 500, "--hold-ms", 1300)
        return {"start": [x, y], "end": [x + distance, y], "dispatch": action}

    for index, scene in enumerate(("held-disable", "enabled", "initial-disabled", "explicit-blur")):
        if index:
            device("press", "id=next")
        device("wait", "text", scene, 15_000)
        rect = wait_for_event("layout", scene)
        trial = {"scene": scene, "rect": rect, "before": sample(scene), "actions": []}
        trials.append(trial)
        if scene == "explicit-blur":
            for action in ("focus-editor", "focus-thumb", "disable", "blur-editor"):
                device("press", f"id={action}")
                time.sleep(0.35)
                trial["actions"].append({"action": action, "after": sample(scene)})
        else:
            for name, start, end in (("same-contact", 21, 30), ("fresh-contact", 70, 90)):
                if name == "fresh-contact":
                    if scene != "held-disable":
                        break
                    before_enable = len(records())
                    device("press", "id=enable")
                    wait_for_event("props", scene, before_enable, disabled=False)
                mark = len(records())
                step = gesture(rect, start, end)
                time.sleep(0.45)
                events = [e for e in records()[mark:] if e["value"].get("scene") == scene]
                trial["actions"].append({
                    "action": name, **step, "events": events, "after": sample(scene),
                })
                print(scene, name, [(e["event"], e["value"].get("value"))
                                     for e in events if e["event"] in ("change", "commit")], flush=True)
        trial["events"] = [event for event in records() if event["value"].get("scene") == scene]
        trial["nativeTimeline"] = [sample for sample in native() if sample["scene"] == scene]
        (args.run / "events.json").write_text(json.dumps(records(), indent=2) + "\n")


if __name__ == "__main__":
    args = DRIVER["arguments"](__doc__)
    with SHARED["preserve_preferences"](args.run, args.udid):
        DRIVER["capture"](args, HERE, ("slider",), "thumb", "SLIDER_DISABLED_IOS ",
                          lambda device, records, trials: measure(args, device, records, trials),
                          open_timeout=150_000)
