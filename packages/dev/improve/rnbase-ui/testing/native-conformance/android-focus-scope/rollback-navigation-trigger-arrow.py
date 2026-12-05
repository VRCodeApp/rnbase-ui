"""Disable native opening-arrow capture while preserving NavigationMenu's JS key handler."""

from gzip import GzipFile
from io import BytesIO
from pathlib import Path
import sys
import tarfile


member_path = "package/dist/native/navigation-menu/trigger/NavigationMenuTrigger.native.js"
source, destination = map(Path, sys.argv[1:])
with tarfile.open(source, "r:gz") as archive:
    trigger = archive.extractfile(member_path).read()
    registration = b"openKey: !nested && !disabled && nativeButton && !render ? openKey : null"
    assert trigger.count(registration) == 1
    restored = trigger.replace(registration, b"openKey: null", 1)
    with destination.open("xb") as file, GzipFile(fileobj=file, mode="wb", mtime=0) as gzip:
        with tarfile.open(fileobj=gzip, mode="w") as control:
            for entry in archive:
                data = archive.extractfile(entry) if entry.isfile() else None
                if entry.name == member_path:
                    entry.size = len(restored)
                    data = BytesIO(restored)
                control.addfile(entry, data)
