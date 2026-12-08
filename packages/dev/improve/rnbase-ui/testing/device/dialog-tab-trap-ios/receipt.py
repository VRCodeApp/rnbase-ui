#!/usr/bin/env python3
"""receipt.py SCRATCH COMMIT > dialog-tab-trap-ios.json

SCRATCH holds dtt-main.json, dtt-<control>.json and modules-dtt-*.json for each of them.
"""

import json
import pathlib
import sys

from run import check

CONTROLS = ("no-tab-binding", "no-view-tab")


def outcome(key, record):
    try:
        check(key, record)
    except AssertionError as error:
        return {**record, "passed": False, "failure": str(error)[:300]}
    return {**record, "passed": True}


def main():
    scratch, commit = pathlib.Path(sys.argv[1]), sys.argv[2]

    def read(name):
        records = json.loads((scratch / f"dtt-{name}.json").read_text())
        return {key: outcome(key, record) for key, record in records.items()}

    def modules(name):
        return json.loads((scratch / f"modules-dtt-{name}.json").read_text())

    cases = read("main")
    assert cases and all(case["passed"] for case in cases.values()), cases
    controls = {}
    for name in CONTROLS:
        broken = read(name)
        assert not broken["button"]["passed"] and "error" not in broken["button"], name
        controls[name] = {"tarballs": modules(name)["tarballs"], "cases": broken}
    json.dump({
        "upstreamCommit": "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601",
        "upstream": "src/dialog/popup/DialogPopup.test.tsx:193",
        "packageCommit": commit,
        "environment": {"device": "iPhone simulator, iOS 27.2", "reactNative": "0.88.1", "fabric": True,
                        "hostFlags": ["enableImperativeFocus"], "input": "idb simulator HID"},
        "ios": {"modules": modules("main"), "cases": cases},
        "controls": controls,
    }, sys.stdout, indent=1)
    print()


if __name__ == "__main__":
    main()
