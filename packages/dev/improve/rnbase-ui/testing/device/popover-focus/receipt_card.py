#!/usr/bin/env python3
"""Assemble the PreviewCard lifecycle receipt from the recorded replay and its controls.

receipt_card.py scratch-dir android-fingerprint commit > preview-card.json
"""

import json
import pathlib
import sys

from receipt import digest, load, passed

USED = {
    "ignore-hovered-line": (
        "nativeInlineAnchor.native.js ignores the line the pointer chose",
        ("card-lines-reopen-during-close",),
    ),
    "no-ending-zero-delay": (
        "PreviewCardTrigger.native.js keeps the normal open delay during a close transition",
        ("card-detached-handoff-during-close", "card-detached-reenter-during-close"),
    ),
    "zero-delay-after-ending": (
        "PreviewCardTrigger.native.js uses zero open delay even after the close transition finishes",
        ("card-detached-delay-after-close", "card-detached-delay-after-lifecycle"),
    ),
}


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
        "events": [
            {k: v for k, v in e.items() if k not in ("scene", "n")}
            for e in record["events"]
            if e["type"] in ("openChange", "cardState", "geometry", "scroll", "request")
        ],
        "passed": passed(key, record),
    }


def main():
    scratch, fingerprint, commit = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3]
    cases = {key: observed(key, r) for key, r in load(scratch / "pc.json").items()}
    failed = [key for key, case in cases.items() if not case["passed"]]
    assert not failed, failed
    controls = {}
    for name, (change, expected) in USED.items():
        broken = {k: observed(k, r) for k, r in load(scratch / f"pc-{name}.json").items()}
        for key in expected:
            assert not broken[key]["passed"] and "error" not in broken[key], (name, key, broken.get(key))
        controls[name] = {
            "change": change,
            "tarballs": load(scratch / f"modules-pc-{name}.json")["tarballs"],
            "cases": broken,
        }
    assert all(any(k in c["cases"] for c in controls.values()) for k in cases)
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
        "android": {"modules": load(scratch / "modules-pc.json"), "cases": cases},
        "controls": controls,
    }
    json.dump(receipt, sys.stdout, indent=1)
    print()


if __name__ == "__main__":
    main()
