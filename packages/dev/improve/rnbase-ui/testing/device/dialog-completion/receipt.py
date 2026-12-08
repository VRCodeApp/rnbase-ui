#!/usr/bin/env python3
"""receipt.py SCRATCH COMMIT > dialog-completion.json

SCRATCH holds dc-<platform>.json, dc-<platform>-<control>.json and modules-*.json for each of them.
"""

import json
import pathlib
import sys

from run import CASES, check

# control name -> case-key prefixes it must fail
CONTROLS = {"ignore-enter-animation": ("restart", "dismiss"), "release-outside-dismisses": ("drag",)}


def outcome(key, record):
    try:
        check(key, record)
    except (AssertionError, StopIteration, IndexError) as error:
        return {**record, "passed": False, "failure": str(error)[:300]}
    return {**record, "passed": True}


def main():
    scratch, commit = pathlib.Path(sys.argv[1]), sys.argv[2]

    def read(name):
        records = json.loads((scratch / f"dc-{name}.json").read_text())
        return {key: outcome(key, record) for key, record in records.items()}

    def modules(name):
        return json.loads((scratch / f"modules-dc-{name}.json").read_text())

    receipt = {
        "upstreamCommit": "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601",
        "upstreamFile": "src/dialog/root/DialogRoot.test.tsx",
        "packageCommit": commit,
        "environment": {"android": "API 36 emulator, injected finger contacts",
                        "ios": "iOS 27.2 simulator, idb HID touches",
                        "reactNative": "0.88.1", "fabric": True},
    }
    for platform in ("android", "ios"):
        cases = read(platform)
        assert sorted(cases) == sorted(CASES) and all(c["passed"] for c in cases.values()), platform
        controls = {}
        for name, prefixes in CONTROLS.items():
            broken = read(f"{platform}-{name}")
            for key in CASES:
                if key.startswith(prefixes):
                    assert not broken[key]["passed"] and "error" not in broken[key], (platform, name, key)
            controls[name] = {"tarballs": modules(f"{platform}-{name}")["tarballs"], "cases": broken}
        receipt[platform] = {"modules": modules(platform), "cases": cases, "controls": controls}
    json.dump(receipt, sys.stdout, indent=1)
    print()


if __name__ == "__main__":
    main()
