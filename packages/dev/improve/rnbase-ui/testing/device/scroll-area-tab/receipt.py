#!/usr/bin/env python3
"""receipt.py SCRATCH FINGERPRINT COMMIT > scroll-area-tab.json

SCRATCH holds sat-main.json, sat-<control>.json and modules-sat-*.json for each of them.
"""

import json
import pathlib
import sys

from run import check

CONTROLS = {
    "always-tabbable": ("late-content",),
    "never-tabbable": ("late-content", "tab-index"),
    "ignore-tab-index": ("tab-index",),
}


def outcome(key, record):
    try:
        check(key, record)
    except AssertionError as error:
        return {**record, "passed": False, "failure": str(error)[:300]}
    return {**record, "passed": True}


def main():
    scratch, fingerprint, commit = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3]

    def read(name):
        records = json.loads((scratch / f"sat-{name}.json").read_text())
        return {key: outcome(key, record) for key, record in records.items()}

    def modules(name):
        return json.loads((scratch / f"modules-sat-{name}.json").read_text())

    cases = read("main")
    assert cases and all(case["passed"] for case in cases.values()), cases
    controls = {}
    for name, keys in CONTROLS.items():
        broken = read(name)
        for key in keys:
            assert not broken[key]["passed"] and "error" not in broken[key], (name, key)
        controls[name] = {"tarballs": modules(name)["tarballs"], "cases": broken}
    json.dump({
        "upstreamCommit": "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601",
        "packageCommit": commit,
        "environment": {"device": "Android API 36 emulator", "fingerprint": fingerprint,
                        "reactNative": "0.88.1", "fabric": True},
        "android": {"modules": modules("main"), "cases": cases},
        "controls": controls,
    }, sys.stdout, indent=1)
    print()


if __name__ == "__main__":
    main()
