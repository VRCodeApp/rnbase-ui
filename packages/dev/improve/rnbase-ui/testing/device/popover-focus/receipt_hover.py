#!/usr/bin/env python3
"""Assemble the hover and Escape receipt from the recorded replay and its controls.

receipt_hover.py scratch-dir android-fingerprint commit > hover.json

scratch-dir holds hover.json, modules-hover.json (modules.py APP android 8191 popover), app/,
injector/contact.jar, and for each control hc-<name>.json and modules-hc-<name>.json.
"""

import json
import pathlib
import sys

from control import CONTROLS
from receipt import digest, load, passed

USED = {
    "no-escape": "useDismiss.native.js never dismisses on Escape",
    "no-return-focus": "PopoverPopup.native.js never returns focus on close",
    "hover-takes-focus": "PopoverPopup.native.js manages focus for a hover open as it does for a keyboard open",
    "no-hover-close": "the pointer leaving a trigger or a popup never closes it",
    "hover-opens-once": "each popup opens from hover only once",
    "no-nested-suppression": "TooltipTrigger.native.js no longer holds back the parent of a hovered nested trigger",
    "release-outside-dismisses": "NativePortalHost.native.js dismisses on a release outside, wherever the press started",
    "nested-is-outside": "PopoverPopup.native.js closes when focus lands beyond its own views, nested popups included",
    "escape-names-parent": "NativeOverlayLayer.native.js gives a popup's key to that popup, not the one open in it",
}
# Recorded as observed. It closes no row (see the README).
UNCLOSED = ("virtual-click",)
CALLBACKS = ("openChange", "childChange", "hintChange", "dialogChange", "click", "submit")


def observed(key, record):
    if "error" in record:
        return {"passed": False, "error": record["error"]}
    return {
        "upstream": f"{record['file']}:{record['line']}",
        "scene": record["scene"],
        "inputs": record["inputs"],
        "marks": {
            m["name"]: {"focused": m["focused"], "present": [i for i in m["present"] if ":" not in i]}
            for m in record["marks"]
        },
        "callbacks": [
            {k: v for k, v in e.items() if k not in ("scene", "n")}
            for e in record["events"]
            if e["type"] in CALLBACKS
        ],
        "passed": passed(key, record),
    }


def main():
    scratch, fingerprint, commit = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3]
    recorded = {key: observed(key, r) for key, r in load(scratch / "hover.json").items()}
    cases = {key: case for key, case in recorded.items() if key not in UNCLOSED}
    failed = [key for key, case in cases.items() if not case["passed"]]
    assert not failed, failed
    controls = {}
    for name, change in USED.items():
        assert name in CONTROLS, name
        broken = {k: observed(k, r) for k, r in load(scratch / f"hc-{name}.json").items()}
        # Every case a control runs is one it must break.
        survived = [k for k, case in broken.items() if case["passed"]]
        assert broken and not survived, (name, survived)
        controls[name] = {
            "change": change,
            "tarballs": load(scratch / f"modules-hc-{name}.json")["tarballs"],
            "cases": broken,
        }
    # Every case needs a control that fails it.
    uncovered = [k for k in cases if not any(k in c["cases"] for c in controls.values())]
    assert not uncovered, uncovered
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
            "modules": load(scratch / "modules-hover.json"),
            "cases": cases,
            "unclosedCases": {key: recorded[key] for key in UNCLOSED},
        },
        "controls": controls,
    }
    json.dump(receipt, sys.stdout, indent=1)
    print()


if __name__ == "__main__":
    main()
