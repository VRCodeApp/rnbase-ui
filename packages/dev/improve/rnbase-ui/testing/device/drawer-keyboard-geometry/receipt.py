#!/usr/bin/env python3
"""receipt.py SCRATCH COMMIT > drawer-keyboard-geometry.json

SCRATCH holds dk-<platform>.json, dk-<platform>-<control>.json and modules-*.json for each of them.
"""

import json
import pathlib
import sys

from run import check

# platform -> scenes it runs, control -> scene it must fail
PLATFORMS = {
    "android": (["settle", "rotate"], {"wait-until-settled": "settle", "rotation-is-keyboard": "rotate"}),
    "ios": (["settle"], {"wait-until-settled": "settle"}),
}


def outcome(key, record):
    try:
        check(key, record)
    except (AssertionError, IndexError) as error:
        return {**record, "passed": False, "failure": str(error)[:300]}
    return {**record, "passed": True}


def main():
    scratch, commit = pathlib.Path(sys.argv[1]), sys.argv[2]

    def read(name):
        records = json.loads((scratch / f"dk-{name}.json").read_text())
        return {key: outcome(key, record) for key, record in records.items()}

    def modules(name):
        return json.loads((scratch / f"modules-dk-{name}.json").read_text())

    receipt = {
        "upstreamCommit": "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601",
        "upstreamFile": "src/drawer/virtual-keyboard-provider/DrawerVirtualKeyboardProvider.test.tsx",
        "packageCommit": commit,
        "environment": {"android": "API 36 emulator, Gboard",
                        "ios": "iOS 27.2 simulator, UIKit software keyboard",
                        "reactNative": "0.88.1", "fabric": True},
    }
    for platform, (scenes, controls) in PLATFORMS.items():
        cases = read(platform)
        assert sorted(cases) == sorted(scenes) and all(c["passed"] for c in cases.values()), platform
        broken = {}
        for name, scene in controls.items():
            records = read(f"{platform}-{name}")
            assert not records[scene]["passed"] and "error" not in records[scene], (platform, name)
            broken[name] = {"tarballs": modules(f"{platform}-{name}")["tarballs"], "cases": records}
        receipt[platform] = {"modules": modules(platform), "cases": cases, "controls": broken}
    json.dump(receipt, sys.stdout, indent=1)
    print()


if __name__ == "__main__":
    main()
