#!/usr/bin/env python3
"""Assemble the TalkBack receipt from talkback.py runs of the fixed and the broken package.

receipt_talkback.py scratch-dir android-fingerprint commit > talkback.json

scratch-dir holds tb-main.json, tb-control.json, modules-tb-main.json, modules-tb-control.json
(modules.py APP android 8191 popover) and app/.
"""

import json
import pathlib
import sys

from receipt import digest, load


def outside(run):
    return [e.get("reason", e["type"]) for e in run["steps"][-1]["events"]]


def main():
    scratch, fingerprint, commit = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3]
    fixed, broken = load(scratch / "tb-main.json"), load(scratch / "tb-control.json")
    assert outside(fixed) == ["click", "outside-press"], fixed
    assert outside(broken) == ["click"], broken
    json.dump({
        "packageSource": commit,
        "host": {
            "reactNative": "0.88.1 Fabric",
            "android": {
                "buildFingerprint": fingerprint,
                "appSha256": digest(scratch / "app/android/app/build/outputs/apk/debug/app-debug.apk"),
            },
        },
        "android": {"modules": load(scratch / "modules-tb-main.json"), **fixed},
        "controls": {
            "no-activation-dismiss": {
                "change": "useButton.native.js runs an accessibility activation without telling the portal host",
                "tarballs": load(scratch / "modules-tb-control.json")["tarballs"],
                **broken,
            },
        },
    }, sys.stdout, indent=1)
    print()


if __name__ == "__main__":
    main()
