"""Build a single-member control for Menu held-release timing or click ownership."""

from gzip import GzipFile
from io import BytesIO
from pathlib import Path
import sys
import tarfile


MENU = "package/dist/native/menu/utils/useNativeMenuOpenMethod.native.js"
PORTAL = "package/dist/native/utils/popups/portal/NativePortalHost.native.js"
OWNERSHIP = b"        if (matchesPress)\n            pointer.current = null;\n"
FAULTS = {
    "no-responder-match": (
        MENU,
        b"        if (sample && matchesOpeningMouseResponder(opening.current?.sample, latestTouchStart.current, native)) {\n"
        b"            return false;\n"
        b"        }\n",
        b"",
    ),
    "early-release": (MENU, b"const HELD_MOUSE_DELAY = 200;", b"const HELD_MOUSE_DELAY = 0;"),
    "late-owner": (
        PORTAL,
        OWNERSHIP,
        OWNERSHIP + b"        if (matchesPress && !press.layer) {\n"
        b"            const current = getNativeDismissalLayer();\n"
        b"            if (current) dismissNativeOutside(current.store, event.nativeEvent, undefined, undefined, true);\n"
        b"        }\n",
    ),
}

member_name, old, new = FAULTS[sys.argv[1]]
source_path, output_path = map(Path, sys.argv[2:])
seen = False
with output_path.open("xb") as stream, GzipFile(fileobj=stream, mode="wb", mtime=0) as gzip:
    with tarfile.open(source_path, "r:gz") as source, tarfile.open(fileobj=gzip, mode="w") as output:
        for member in source:
            data = source.extractfile(member) if member.isfile() else None
            if member.name == member_name:
                original = data.read()
                assert original.count(old) == 1, (member_name, original.count(old))
                updated = original.replace(old, new, 1)
                member.size = len(updated)
                data = BytesIO(updated)
                seen = True
            output.addfile(member, data)
assert seen, member_name
