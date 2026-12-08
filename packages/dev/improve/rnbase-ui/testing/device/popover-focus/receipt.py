#!/usr/bin/env python3
"""Assemble a receipt from the recorded replay and its controls.

receipt.py scratch-dir android-fingerprint commit > popover-focus.json

scratch-dir holds popover.json, modules-android-popover.json (modules.py APP android 8191 popover),
pr-repeats.jsonl (one launch per line: case and the focused ids at each mark), app/,
injector/contact.jar, and for each control control-<name>.json and modules-control-<name>.json.
Cases named in UNCLOSED are recorded as observations and close no row.
"""

import hashlib
import json
import pathlib
import sys

from verify import check

CONTROLS = {
    "no-popup-focus": "PopoverPopup.native.js does not ask for popup focus outside Tab traversal",
    "no-tab-boundary": "PopoverPopup.native.js registers no Tab boundary",
    "nested-is-outside": "PopoverPopup.native.js closes when focus lands beyond its own views, nested popups included",
    "no-underlay-focus-out": "PopoverPopup.native.js keeps the popup open when the page behind takes focus",
    "no-escape": "useDismiss.native.js never dismisses on Escape",
}


UNCLOSED = ("hidden-button", "pointer-removal", "toolbar-button", "toolbar-input")


def load(path):
    return json.loads(path.read_text())


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def passed(key, record):
    try:
        check(key, record)
    except (AssertionError, KeyError, IndexError):
        return False
    return True


def observed(key, record):
    if "error" in record:
        return {"passed": False, "error": record["error"]}
    return {
        "upstream": f"{record['file']}:{record['line']}",
        "scene": record["scene"],
        "inputs": record["inputs"],
        "marks": {
            m["name"]: {"focused": m["focused"], "popupPresent": "popup" in m["present"]}
            for m in record["marks"]
        },
        "callbacks": [
            {k: e[k] for k in ("type", "open", "reason", "name", "start", "end") if k in e}
            for e in record["events"]
            if e["type"] in ("openChange", "click", "pointerdown", "selection")
        ],
        "passed": passed(key, record),
    }


def main():
    scratch, fingerprint, commit = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3]
    recorded = {key: observed(key, r) for key, r in load(scratch / "popover.json").items()}
    unclosed = {k: v for k, v in recorded.items() if k.split(".")[0] in UNCLOSED}
    cases = {k: v for k, v in recorded.items() if k not in unclosed}
    assert all(case["passed"] for case in cases.values()), "A replay failed"
    controls = {}
    for name, change in CONTROLS.items():
        broken = {k: observed(k, r) for k, r in load(scratch / f"control-{name}.json").items()}
        assert broken and not all(case["passed"] for case in broken.values()), f"{name} passed"
        controls[name] = {
            "change": change,
            "tarballs": load(scratch / f"modules-control-{name}.json")["tarballs"],
            "cases": broken,
        }
    modules = load(scratch / "modules-android-popover.json")
    repeats = [json.loads(line) for line in (scratch / "pr-repeats.jsonl").read_text().splitlines()]
    receipt = {
        "upstreamCommit": "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601",
        "packageSource": commit,
        "host": {
            "reactNative": "0.88.1 Fabric",
            "android": {
                "buildFingerprint": fingerprint,
                "appSha256": digest(scratch / "app/android/app/build/outputs/apk/debug/app-debug.apk"),
                "injectorSha256": digest(scratch / "injector/contact.jar"),
                "dispatchPointerEvents": True,
            },
        },
        "android": {
            "modules": modules,
            "cases": cases,
            "unclosedCases": unclosed,
            "defaultFocusLaunches": repeats,
        },
        "controls": controls,
    }
    json.dump(receipt, sys.stdout, indent=1)
    print()


if __name__ == "__main__":
    main()
