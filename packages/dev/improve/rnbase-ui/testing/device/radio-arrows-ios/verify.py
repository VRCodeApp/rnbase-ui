"""Verify the retained iPhone radio and text-editor observations offline."""

import argparse
import hashlib
import json
from pathlib import Path


HERE = Path(__file__).resolve().parent


def check(label, actual, expected):
    if actual != expected:
        raise ValueError(f"{label}: expected {expected!r}, observed {actual!r}")


def verify_package(receipt, fixture):
    digest = hashlib.sha256((HERE / fixture).read_bytes()).hexdigest()
    check("fixture SHA-256", receipt["fixtureSha256"], digest)
    check("Fabric ready", receipt["runtime"]["fabric"], True)
    exports = receipt["packages"]["react"]["publicNativeExports"]
    for name in ("radio", "radio-group", "direction-provider", "host"):
        check(name, exports[f"@rnbase-ui/react/{name}"], f"dist/native/@exports/{name}/index.js")


def verify_settings(receipt):
    settings = receipt["fullKeyboardAccess"]
    check("Full Keyboard Access switch", settings["switch"], {
        "identifier": "FKAEnabledSwitch", "originalValue": "0", "testedValue": "1",
    })
    check("keyboard commands", settings["commands"], {
        "Move forward": "⇥", "Move backward": "⇧ ⇥", "Move up": "↑",
        "Move down": "↓", "Move left": "←", "Move right": "→",
    })


def verify_tab_sequence(receipt):
    verify_package(receipt, "TabSequence.jsx.template")
    verify_settings(receipt)
    probe = hashlib.sha256((HERE / "request-initial-focus.lldb").read_bytes()).hexdigest()
    check("initial focus probe SHA-256", receipt["initialFocusProbeSha256"], probe)
    labels = [
        "initial-focus-request", "down-1", "down-2", "down-3", "up-1", "up-2", "up-3",
        "horizontal-previous", "horizontal-next", "tab-out", "tab-back",
        "horizontal-previous-again", "back-tab-out", "tab-in",
    ]
    checkpoints = [(step, direction, label) for step, direction in enumerate(("ltr", "rtl"))
                   for label in labels]
    trials = receipt["trials"]
    check("traversal checkpoints",
          [(t["observed"]["step"], t["observed"]["direction"], t["label"]) for t in trials],
          checkpoints)
    for trial in trials:
        observation = trial["observed"]
        where = f"{observation['direction']} {trial['label']}"
        if trial["label"] == "initial-focus-request":
            check(f"{where} requested native radio", trial["request"], {
                "system": True, "targetClass": "RCTViewComponentView",
                "previousID": "before", "immediateID": "before",
            })
        check(f"{where} UIKit focus", trial["uikit"], {
            "firstResponderClass": "none", "firstResponderID": "none",
            "focusedItemClass": "RCTViewComponentView", "focusedItemID": "before",
        })
        check(f"{where} selection", observation["checked"], dict.fromkeys(("a", "b", "c"), False))
        for field, value in (("event", "sample"), ("focused", None), ("changes", []), ("keys", [])):
            check(f"{where} {field}", observation[field], value)
    return len(trials)


def verify(receipt):
    if "direction" in receipt["runtime"]:
        return verify_tab_sequence(receipt)
    verify_package(receipt, "App.jsx.template")
    check("initial mode", receipt["runtime"]["mode"], "click")
    full_access = "fullKeyboardAccess" in receipt
    if full_access:
        verify_settings(receipt)
    expected = [
        (0, "after-click"), (0, "after-down"),
        (1, "tab"), (1, "shift-horizontal"), (1, "shift-down"),
        (2, "tab"), (2, "shift-horizontal"), (2, "shift-down"),
        (3, "caret"), (3, "right"), (3, "shift-right"),
    ]
    trials = receipt["trials"]
    check("ordered checkpoints", [(t["observed"]["step"], t["label"]) for t in trials], expected)
    for trial in trials:
        observed = trial["observed"]
        step = observed["step"]
        label = trial["label"]
        where = f"step {step}, {label}"
        checked = {"a": False, "b": False, "c": False}
        if step == 0:
            checked = {"a": True, "b": False}
        elif step == 3:
            checked = {}
        check(f"{where} checked", observed["checked"], checked)
        check(f"{where} child clicks", observed["clicks"], int(step == 0))
        for field, value in (("event", "sample"), ("focused", None), ("parentClicks", 0),
                             ("keys", []), ("changes", [])):
            check(f"{where} {field}", observed[field], value)
        caret = {"right": {"start": 2, "end": 2}, "shift-right": {"start": 2, "end": 3}}
        if full_access:
            caret = {"shift-right": {"start": 1, "end": 2}}
        check(f"{where} editor selection", observed["caret"], caret.get(label))
        item_class, item_id = "none", "none"
        if full_access and step in (1, 2):
            item_class, item_id = "RCTViewComponentView", "a"
        if full_access and step == 3:
            item_class, item_id = "RCTUITextField", "editor"
        check(f"{where} UIKit focus", trial["uikit"], {
            "firstResponderClass": "RCTUITextField" if step == 3 else "none",
            "firstResponderID": "editor" if step == 3 else "none",
            "focusedItemClass": item_class,
            "focusedItemID": item_id,
        })
    return len(trials)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("receipt", type=Path, nargs="*")
    args = parser.parse_args()
    paths = args.receipt or [HERE / name for name in (
        "observations.json", "full-keyboard-access.json", "tab-sequence.json",
    )]
    for path in paths:
        print(f"{path.name} passed {verify(json.loads(path.read_text()))} iPhone checkpoints.")
