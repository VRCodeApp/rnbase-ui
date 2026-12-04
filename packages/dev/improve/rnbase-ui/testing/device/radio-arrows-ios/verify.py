"""Verify the retained iPhone radio and text-editor observations offline."""

import argparse
import hashlib
import json
from pathlib import Path


HERE = Path(__file__).resolve().parent


def check(label, actual, expected):
    if actual != expected:
        raise ValueError(f"{label}: expected {expected!r}, observed {actual!r}")


def verify(receipt):
    digest = hashlib.sha256((HERE / "App.jsx.template").read_bytes()).hexdigest()
    check("fixture SHA-256", receipt["fixtureSha256"], digest)
    check("Fabric ready", receipt["runtime"]["fabric"], True)
    check("initial mode", receipt["runtime"]["mode"], "click")
    exports = receipt["packages"]["react"]["publicNativeExports"]
    for name in ("radio", "radio-group", "direction-provider", "host"):
        check(name, exports[f"@rnbase-ui/react/{name}"], f"dist/native/@exports/{name}/index.js")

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
        check(f"{where} editor selection", observed["caret"], caret.get(label))
        check(f"{where} UIKit focus", trial["uikit"], {
            "firstResponderClass": "RCTUITextField" if step == 3 else "none",
            "firstResponderID": "editor" if step == 3 else "none",
            "focusedItemClass": "none",
            "focusedItemID": "none",
        })
    return len(trials)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("receipt", type=Path, nargs="?", default=HERE / "observations.json")
    args = parser.parse_args()
    print(f"Verified {verify(json.loads(args.receipt.read_text()))} iPhone checkpoints.")
