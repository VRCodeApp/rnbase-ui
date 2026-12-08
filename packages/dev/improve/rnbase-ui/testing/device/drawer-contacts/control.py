#!/usr/bin/env python3
"""Pack a React tarball with exactly one member broken.

control.py never-claim|claim-all|capture-start|no-height-guard source.tgz output.tgz
"""

import io
import sys
import tarfile

PAN = "package/dist/native/drawer/viewport/useNativeDrawerPan.native.js"
VIEWPORT = "package/dist/native/drawer/viewport/DrawerViewport.native.js"

CONTROLS = {
    # No drawer surface ever becomes the responder.
    "never-claim": (
        PAN,
        [("        onMoveShouldSetResponder,\n", "        onMoveShouldSetResponder: () => false,\n")],
    ),
    # Every tracked contact is claimed at once and released as a long drawer-axis drag.
    "claim-all": (
        PAN,
        [("        onMoveShouldSetResponder,\n",
          "        onMoveShouldSetResponder: () => drag.current !== null,\n"
          "        onStartShouldSetResponderCapture: () => drag.current !== null,\n"),
         ("const distance = next.primary - gesture.origin.primary;\n            // The release",
          "const distance = Math.abs(next.primary - gesture.origin.primary) + 100;\n            // The release")],
    ),
    # The drawer surface takes every contact as it starts, away from the pressed or scrolled child.
    "capture-start": (
        PAN,
        [("        onMoveShouldSetResponder,\n",
          "        onMoveShouldSetResponder,\n"
          "        onStartShouldSetResponderCapture: () => true,\n")],
    ),
    # Snap points resolve before the popup has a height.
    "no-height-guard": (
        VIEWPORT,
        [("if (!horizontal && snapPoints?.length && popupHeight <= 0) {", "if (false) {")],
    ),
}


def main():
    name, source, output = sys.argv[1:]
    member_name, edits = CONTROLS[name]
    with tarfile.open(source) as original, tarfile.open(output, "w:gz") as packed:
        for member in original.getmembers():
            data = original.extractfile(member).read() if member.isfile() else None
            if member.name == member_name:
                text = data.decode()
                for old, new in edits:
                    if text.count(old) != 1:
                        raise SystemExit(f"Expected one match in {member_name}: {old!r}")
                    text = text.replace(old, new)
                data = text.encode()
                member.size = len(data)
            packed.addfile(member, io.BytesIO(data) if data is not None else None)


if __name__ == "__main__":
    main()
