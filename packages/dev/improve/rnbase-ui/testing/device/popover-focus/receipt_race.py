#!/usr/bin/env python3
"""Assemble default-focus.json from the repeated default-focus replays and their controls.

receipt_race.py scratch-dir android-fingerprint commit > default-focus.json

scratch-dir holds race-fixed/run-N.json, modules-race.json, apk-race.txt, before-fix/run-N.json,
injector/contact.jar, and for each control modules-control-<name>.json and apk-control-<name>.txt.
The recovery controls also have control-<name>.json.
"""

import json
import pathlib
import sys

from receipt import digest, load, observed, passed

CONTROLS = {
    "no-removal-recovery": "PopoverPopup.native.js ignores a press that removes the focused child",
    "no-hidden-recovery": "RnbasePopoverFocus.java never moves focus to the popup",
}


def repeats(directory):
    """Per case, how many launches passed and where focus sat at each mark."""
    result = {}
    for path in sorted(directory.glob("run-*.json"), key=lambda p: int(p.stem.split("-")[1])):
        for key, record in load(path).items():
            entry = result.setdefault(key, {"launches": 0, "passed": 0, "focused": []})
            entry["launches"] += 1
            entry["passed"] += passed(key, record)
            entry["focused"].append([m["focused"] for m in record.get("marks", [])])
    return result


def build(scratch, name):
    return {
        "tarballs": load(scratch / f"modules-control-{name}.json")["tarballs"],
        "appSha256": (scratch / f"apk-control-{name}.txt").read_text().strip(),
    }


def main():
    scratch, fingerprint, commit = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3]
    fixed = repeats(scratch / "race-fixed")
    assert fixed and all(e["passed"] == e["launches"] >= 15 for e in fixed.values()), fixed
    controls = {}
    for name, change in CONTROLS.items():
        cases = {k: observed(k, r) for k, r in load(scratch / f"control-{name}.json").items()}
        assert cases and not any(case["passed"] for case in cases.values()), f"{name} passed"
        controls[name] = {"change": change, **build(scratch, name), "cases": cases}
    before = repeats(scratch / "before-fix")
    assert any(e["passed"] < e["launches"] for e in before.values()), before
    controls["before-fix"] = {
        "change": "The package without the initial-focus retry and the later removal frames",
        **build(scratch, "before-fix"),
        "repeats": before,
    }
    receipt = {
        "upstreamCommit": "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601",
        "packageSource": commit,
        "host": {
            "reactNative": "0.88.1 Fabric",
            "android": {
                "buildFingerprint": fingerprint,
                "appSha256": (scratch / "apk-race.txt").read_text().strip(),
                "injectorSha256": digest(scratch / "injector/contact.jar"),
                "dispatchPointerEvents": True,
            },
        },
        "android": {
            "modules": load(scratch / "modules-race.json"),
            "cases": {k: observed(k, r) for k, r in load(scratch / "race-fixed/run-1.json").items()},
            "repeats": fixed,
        },
        "controls": controls,
    }
    json.dump(receipt, sys.stdout, indent=1)
    print()


if __name__ == "__main__":
    main()
