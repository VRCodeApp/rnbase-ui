#!/usr/bin/env python3
"""Assemble the wrapped-line receipt from the replay and its controls.

receipt_lines.py scratch-dir android-fingerprint commit > lines.json

scratch-dir holds lines.json (run.py OUT card-lines), lines-<control>.json, modules-lines.json,
modules-lines-<control>.json (modules.py APP android 8191 popover), app/ and injector/contact.jar.
"""

import json
import pathlib
import sys

from receipt import digest, load, passed

USED = {
    "ignore-hovered-line": "nativeInlineAnchor.native.js ignores the line the pointer chose",
    "focus-keeps-hovered-line": "PreviewCardStore.native.js keeps the hovered line across other opens",
}
# 721 passed, but its control (top-takes-last-line) left the y it checks unchanged, so it closes no row.
UNCLOSED = ("card-lines-focus",)


def observed(key, record):
    if "error" in record:
        return {"passed": False, "error": record["error"]}
    return {
        "upstream": f"{record['file']}:{record['line']}",
        "scene": record["scene"],
        "inputs": record["inputs"],
        "events": [{k: v for k, v in e.items() if k not in ("scene", "n")} for e in record["events"]
                   if e["type"] in ("scroll", "request", "openChange", "geometry")],
        "passed": passed(key, record),
    }


def main():
    scratch, fingerprint, commit = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3]
    cases = {key: observed(key, r) for key, r in load(scratch / "lines.json").items()}
    assert all(case["passed"] for case in cases.values()), cases
    controls = {}
    for name, change in USED.items():
        broken = {k: observed(k, r) for k, r in load(scratch / f"lines-{name}.json").items()}
        assert broken and not any(case["passed"] for case in broken.values()), (name, broken)
        controls[name] = {
            "change": change,
            "tarballs": load(scratch / f"modules-lines-{name}.json")["tarballs"],
            "cases": broken,
        }
    unclosed = {key: cases.pop(key) for key in UNCLOSED}
    assert all(any(key in control["cases"] for control in controls.values()) for key in cases)
    json.dump({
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
        "android": {"modules": load(scratch / "modules-lines.json"), "cases": cases, "unclosedCases": unclosed},
        "controls": controls,
    }, sys.stdout, indent=1)
    print()


if __name__ == "__main__":
    main()
