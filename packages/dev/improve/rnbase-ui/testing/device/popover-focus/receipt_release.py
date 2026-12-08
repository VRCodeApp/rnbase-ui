#!/usr/bin/env python3
"""Assemble the release-leave receipt from the replay and its control.

receipt_release.py scratch-dir android-fingerprint commit > release-leave.json

scratch-dir holds rl.json, rl-control.json (run.py OUT release-leave), modules-rl.json,
modules-rl-control.json (modules.py APP android 8191 popover), app/ and injector/contact.jar.
"""

import json
import pathlib
import sys

from receipt import digest, load
from receipt_hover import observed


def main():
    scratch, fingerprint, commit = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3]
    fixed = observed("release-leave", load(scratch / "rl.json")["release-leave"])
    broken = observed("release-leave", load(scratch / "rl-control.json")["release-leave"])
    assert fixed["passed"] and not broken["passed"], (fixed, broken)
    json.dump({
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
        "android": {"modules": load(scratch / "modules-rl.json"), "case": fixed},
        "controls": {
            "release-leave-closes": {
                "change": "nativeReleaseLeave.native.js treats the release leave as a real one",
                "tarballs": load(scratch / "modules-rl-control.json")["tarballs"],
                "case": broken,
            },
        },
    }, sys.stdout, indent=1)
    print()


if __name__ == "__main__":
    main()
