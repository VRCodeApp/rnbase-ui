"""Make a packed control that changes only the emitted native list hook."""

from gzip import GzipFile
from io import BytesIO
from pathlib import Path
import re
import sys
import tarfile


MODULE = "package/dist/native/utils/popups/interactions/useListNavigation.native.js"
FAULTS = {
    "click": (r" \|\| mouseRelease(?= \|\|)", ""),
    "leave": (
        r" *if \(focusItemOnHover && pendingMouseLeave\.current != null\) \{\n"
        r" *// The same frame may still determine.*\n"
        r" *pending\.frame = requestAnimationFrame\(focusPendingItem\);\n"
        r" *return;\n *\}\n",
        "",
    ),
    "hover": (r"onPointerMove: focusItemOnHover \? onPointerMove : undefined,", "onPointerMove,"),
    "filter-resting-mouse": (
        r"(onChange: virtual \? \(\) => \{)\s*pointerModality\.current = false;\s*(\} : undefined)",
        r"\1\2",
    ),
    "refocus-on-selection-change": (
        r"\[activeIndex, cancelInitialFocus, enabled, focusItemOnHover, focusListItem, listRef, open, store, virtual\]",
        "[activeIndex, cancelInitialFocus, enabled, focusItemOnHover, focusListItem, listRef, open, selectedIndex, store, virtual]",
    ),
}

pattern, replacement = FAULTS[sys.argv[1]]
source_path, output_path = map(Path, sys.argv[2:])
with output_path.open("xb") as stream, GzipFile(fileobj=stream, mode="wb", mtime=0) as gzip:
    with tarfile.open(source_path, "r:gz") as source, tarfile.open(fileobj=gzip, mode="w") as output:
        for member in source:
            data = source.extractfile(member) if member.isfile() else None
            if member.name == MODULE:
                amended, count = re.subn(pattern, replacement, data.read().decode())
                assert count == 1, (sys.argv[1], count)
                content = amended.encode()
                member.size = len(content)
                data = BytesIO(content)
            output.addfile(member, data)
