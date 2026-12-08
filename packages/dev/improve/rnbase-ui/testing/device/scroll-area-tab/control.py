#!/usr/bin/env python3
"""Build a deliberately broken @rnbase-ui/react tarball.  control.py NAME SOURCE.tgz OUT.tgz"""

import io
import sys
import tarfile

VIEWPORT = "package/dist/native/scroll-area/viewport/ScrollAreaViewport.native.js"
SKIPS = "const skipsTab = (axis) => {"

CONTROLS = {
    # Every stock ScrollView keeps its Tab stop, which is the behaviour before the fix.
    "always-tabbable": [(SKIPS, SKIPS + " return false;")],
    # A viewport never rejoins the tab order once content overflows.
    "never-tabbable": [(SKIPS, SKIPS + " return true;")],
    # An explicit tabIndex no longer decides.
    "ignore-tab-index": [("if (ownTabIndex !== undefined &&", "if (false &&")],
}


def build(name, source, target):
    matched = False
    with tarfile.open(source, "r:gz") as src, tarfile.open(target, "w:gz") as dst:
        for member in src.getmembers():
            data = src.extractfile(member).read() if member.isfile() else None
            if member.name == VIEWPORT:
                text = data.decode()
                for old, new in CONTROLS[name]:
                    if old not in text:
                        raise SystemExit(f"Missing {old!r} for {name}")
                    text = text.replace(old, new, 1)
                data = text.encode()
                member.size = len(data)
                matched = True
            dst.addfile(member, io.BytesIO(data) if data is not None else None)
    if not matched:
        raise SystemExit(f"{VIEWPORT} not found in {source}")


if __name__ == "__main__":
    build(*sys.argv[1:4])
