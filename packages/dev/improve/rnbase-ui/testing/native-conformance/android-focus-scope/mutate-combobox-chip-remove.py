"""Repack one emitted native module to isolate ChipRemove behavior."""

from gzip import GzipFile
from io import BytesIO
from pathlib import Path
import sys
import tarfile


faults = {
    "responder-mouse": (
        "package/dist/native/utils/popups/interactions/useOpenInteractionType.native.js",
        b", false, trackPointerType",
    ),
    "outside": (
        "package/dist/native/combobox/root/AriaCombobox.native.js",
        b"                !nativeComboboxContains(chipsContainerRef.current, target) &&\n",
    ),
    "boundary": (
        "package/dist/native/combobox/chips/ComboboxChips.native.js",
        b"                ...nativeComboboxBoundaryProps(store),\n",
    ),
    "focus": (
        "package/dist/native/combobox/chip-remove/ComboboxChipRemove.native.js",
        b"        store.context.inputRef.current?.focus();\n",
    ),
    "selection": (
        "package/dist/native/combobox/chip-remove/ComboboxChipRemove.native.js",
        b"        store.context.setSelectedValue(selectedValue.filter((_, i) => i !== index), eventDetails);\n",
    ),
}

member_path, removed = faults[sys.argv[1]]
source, destination = map(Path, sys.argv[2:])
with tarfile.open(source, "r:gz") as archive:
    original = archive.extractfile(member_path).read()
    assert original.count(removed) == 1
    updated = original.replace(removed, b"", 1)
    with destination.open("xb") as file, GzipFile(fileobj=file, mode="wb", mtime=0) as gzip:
        with tarfile.open(fileobj=gzip, mode="w") as control:
            for entry in archive:
                data = archive.extractfile(entry) if entry.isfile() else None
                if entry.name == member_path:
                    entry.size = len(updated)
                    data = BytesIO(updated)
                control.addfile(entry, data)
