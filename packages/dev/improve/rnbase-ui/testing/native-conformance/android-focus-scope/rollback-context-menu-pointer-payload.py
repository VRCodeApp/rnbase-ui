"""Replace only the rebased item module with the matching baseline module."""

from gzip import GzipFile
from io import BytesIO
from pathlib import Path
import sys
import tarfile


ITEM = "package/dist/native/menu/item/useNativeMenuItemProps.native.js"
baseline, repaired, output = map(Path, sys.argv[1:])
with tarfile.open(baseline, "r:gz") as tar:
    original = tar.extractfile(ITEM).read()

with output.open("xb") as stream, GzipFile(fileobj=stream, mode="wb", mtime=0) as compressed:
    with tarfile.open(repaired, "r:gz") as source, tarfile.open(fileobj=compressed, mode="w") as target:
        for member in source:
            data = source.extractfile(member) if member.isfile() else None
            if member.name == ITEM:
                fixed = data.read()
                expected = (b"        // Fabric's PointerEvent exposes nativeEvent on its prototype.\n"
                            b"        nativeEvent: event.nativeEvent,\n")
                assert expected in fixed and fixed.replace(expected, b"", 1) == original
                member.size = len(original)
                data = BytesIO(original)
            target.addfile(member, data)
