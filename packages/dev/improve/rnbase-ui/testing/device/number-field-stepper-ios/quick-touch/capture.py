"""Record independent public NumberField stepper contacts on the retained iPhone."""

import json
from pathlib import Path
import runpy
import time

HERE = Path(__file__).resolve().parent
SHARED = runpy.run_path(str(HERE.parents[1] / "trigger-disabled-ios/capture.py"))
DRIVER = SHARED["DRIVER"]

SCENES = (
    ("quick-increase", "Increase", ("tap", "tap")),
    ("quick-decrease", "Decrease", ("tap", "tap")),
    ("hold-increase", "Increase", ("hold",)),
    ("hold-decrease", "Decrease", ("hold",)),
    ("veto-increase", "Increase", ("hold", "tap")),
    ("veto-decrease", "Decrease", ("hold", "tap")),
    ("scroll-cancel", "Increase", ("swipe",)),
)


def measure(args, device, records, trials):
    def read():
        snapshot = device("snapshot", "--raw", "--observe-only")
        return {
            node["identifier"]: {key: node[key] for key in ("label", "value", "type", "rect") if key in node}
            for node in snapshot["nodes"] if node.get("identifier") in {"stepper", "editor", "scroll"}
        }

    def contact(action, before):
        if action == "tap":
            return device("longpress", "id=stepper", 20)
        if action == "hold":
            return device("longpress", "id=stepper", 850)
        frame = before["stepper"]["rect"]
        x = round(frame["x"] + frame["width"] / 2)
        y = round(frame["y"] + frame["height"] / 2)
        return device("swipe", x, y, x, y - 140)

    for index, (scene, label, actions) in enumerate(SCENES):
        if index:
            device("press", "id=next")
        device("wait", "text", scene, 15_000)
        before = read()
        assert before["stepper"]["label"] == label, before
        assert before["editor"]["value"] == "0", before
        trial = {"scene": scene, "before": before, "steps": []}
        trials.append(trial)
        for action in actions:
            mark = len(records())
            dispatch = contact(action, before)
            time.sleep(0.68)
            current = read()
            events = [event for event in records()[mark:] if event["value"].get("scene") == scene]
            trial["steps"].append({"action": action, "dispatch": dispatch, "after": current, "events": events})
            print(scene, action, current["editor"]["value"], [
                (event["event"], event["value"].get("value")) for event in events
                if event["event"] in ("change", "commit", "touch-cancel")
            ], flush=True)
            before = current
        (args.run / "events.json").write_text(json.dumps(records(), indent=2) + "\n")


if __name__ == "__main__":
    args = DRIVER["arguments"](__doc__)
    with SHARED["preserve_preferences"](args.run, args.udid):
        DRIVER["capture"](args, HERE, ("number-field",), "stepper", "STEPPER_TAP_IOS ",
                          lambda device, records, trials: measure(args, device, records, trials),
                          open_timeout=150_000)
