#!/usr/bin/env python3
"""Build a deliberately broken @rnbase-ui/react tarball.  control.py NAME SOURCE.tgz OUT.tgz"""

import io
import sys
import tarfile

LAYER = "package/dist/native/utils/popups/portal/NativeOverlayLayer.native.js"

CONTROLS = {
    # The Dialog's editor scope never asks for Tab, which is the behaviour before the fix.
    "no-tab-binding": [('native.token + "|trap"', "native.token")],
    # Only an editor's Tab moves focus, so a focused button cannot hand focus back.
    "no-view-tab": [
        ('if (!trapsTab || key !== "Tab" ||', 'if (!trapsTab || key !== "Tab" || !TextInput.State.currentlyFocusedInput() ||'),
    ],
}


def build(name, source, target):
    matched = False
    with tarfile.open(source, "r:gz") as src, tarfile.open(target, "w:gz") as dst:
        for member in src.getmembers():
            data = src.extractfile(member).read() if member.isfile() else None
            if member.name == LAYER:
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
        raise SystemExit(f"{LAYER} not found in {source}")


if __name__ == "__main__":
    build(*sys.argv[1:4])
