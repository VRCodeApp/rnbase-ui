import hashlib
import json
from pathlib import Path
import sys


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read(path):
    return json.loads(path.read_text())


def describe_step(step):
    capture = step["capture"]
    identities = capture["identities"]
    events = capture["events"]
    observation = {
        "action": step["action"],
        "focusBefore": capture["focusBefore"],
        "focus": capture["focus"],
        "focusChanges": capture["focusChanges"],
        "heldTarget": capture["heldTarget"],
        "inTouchMode": capture["inTouchMode"],
        "editorText": capture["editorText"],
        "selected": step["selected"],
        "twoSelected": step["twoSelected"],
    }
    if step.get("target") is not None:
        observation.update(
            target=step["target"], hit=capture["hit"], input=capture["input"],
            targetClass=capture["targetClass"], targetFocusable=capture["targetFocusable"],
        )
    if events:
        observation["events"] = [event["type"] for event in events]
    if capture["focus"] != -1:
        observation["focusedHost"] = identities[str(capture["focus"])]["testID"]
    if step["commands"]:
        observation["commands"] = step["commands"]
    return observation


def evidence(audit):
    packages = {}
    traces = {}
    for name in ("baseline", "focusable-option", "blur-on-down"):
        stage = audit / name
        exchange = audit / f"{name}-final"
        results = read(exchange / "jest.json")
        [test] = [test for suite in results["testResults"] for test in suite["assertionResults"]]
        assert test["status"] == ("failed" if name == "blur-on-down" else "passed"), test
        [native_file] = {
            record["resolved"]
            for line in (exchange / "resolution.jsonl").read_text().splitlines()
            if (record := json.loads(line))["request"] == "@rnbase-ui/react/combobox"
        }
        app = stage / "app"
        entry = Path(native_file).relative_to(app)
        assert "/dist/native/" in entry.as_posix()
        packages[name] = {
            "react": digest(stage / "rnbase-ui-react-0.1.0.tgz"),
            "utils": digest(stage / "rnbase-ui-utils-0.1.0.tgz"),
            "itemModule": digest(app / "node_modules/@rnbase-ui/react/dist/native/combobox/item/ComboboxItem.native.js"),
            "resolved": entry.as_posix(),
            "status": test["status"],
        }
        traces[name] = read(exchange / "option-focus-trace.json")
    baseline = traces["baseline"]
    initial = baseline[0]["capture"]
    tags = {view["testID"]: int(tag) for tag, view in initial["identities"].items()}
    [content] = [
        event["tag"] for event in initial["events"]
        if event["type"] == "topLayout" and event["tag"] not in tags.values()
    ]
    enter_control = next(index for index, step in enumerate(baseline) if step.get("target") == "after")
    replay_packets = [
        {
            "action": step["action"],
            **({"target": step["target"]} if "target" in step else {}),
            "events": step["capture"]["events"],
        }
        for step in baseline[:enter_control]
    ]
    hold_failure = traces["blur-on-down"][-1]
    assert hold_failure["capture"]["heldTarget"] == tags["row-1"]
    assert any(event["type"] == "topBlur" for event in hold_failure["capture"]["events"])
    option_downs = {
        name: next(step for step in traces[name] if step.get("target") == "row-1" and step["action"] == "down")
        for name in ("baseline", "focusable-option")
    }
    harness = Path(__file__).parent
    return {
        "upstream": "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601",
        "upstreamBlob": "e877efa3227df4a778d68e657352758330f09b36",
        "source": "422bcb86184bb4eac1daf5eb6e4c004d7c355d03",
        "runtime": {
            "react": "19.3.1", "reactNative": "0.88.1", "androidApi": 35, "robolectric": "4.14.1",
        },
        "fixtureSHA256": {
            "Fabric": digest(harness.parent / "combobox-item-mouse-focus.native.test.tsx"),
            "Window": digest(harness / "src/test/java/com/rnbaseui/keyboard/ComboboxItemMouseFocusTest.java"),
        },
        "archives": packages,
        "251": {
            "replay": {
                "tags": {**{name: tags[name] for name in ("trigger", "row-1", "scroller")}, "content": content},
                "bounds": {name: initial["bounds"][str(tags[name])] for name in ("trigger", "row-0", "row-1", "popup", "scroller", "after")},
                "packets": replay_packets,
            },
            "focus": [
                describe_step(step) for step in baseline
                if step.get("target") or step["capture"]["heldTarget"] >= 0 or step["commands"]
            ],
            "defaultPrevented": baseline[-1]["downPrevented"],
            "focusableOption": {
                name: {
                    "viewFocusable": step["capture"]["optionFocusable"],
                    "viewFocusableInTouchMode": step["capture"]["optionFocusableInTouchMode"],
                    "editorFocus": step["capture"]["focus"],
                }
                for name, step in option_downs.items()
            },
            "blurOnDown": describe_step(hold_failure),
        },
    }


if __name__ == "__main__":
    print(json.dumps(evidence(Path(sys.argv[1]).resolve()), indent=2))
