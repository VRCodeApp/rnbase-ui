"""Pack a React tarball with one part of the reopen handling deliberately broken."""
import argparse
import io
import tarfile
from pathlib import Path

ROOT = "package/dist/native/combobox/root/AriaCombobox.native.js"
REOPEN = "const handleInterruptedReopen = useStableCallback((isInputChange) => {\n"
CLEARS = """const clearsPendingInput = !isInputChange &&
            inputInsidePopup &&
            !inline &&
            inputValue !== '' &&
            (String(inputValue).trim() === closeQuery || inputValue === selectedLabelString);"""

CONTROLS = {
    # A reopen that interrupts the close leaves the closing state in place.
    "no-release": {ROOT: [(REOPEN, REOPEN + "        return;\n")]},
    # Closing no longer freezes the query that filters the exiting list.
    "no-freeze": {ROOT: [
        ("if (!inline) {\n                    setCloseQuery(query);\n                }\n                // Avoid",
         "// Avoid"),
        ("// Freeze the current query so filtering remains stable while exiting.\n                    setCloseQuery(query);",
         ""),
    ]},
    # Closing a multiple Combobox keeps the text in an input outside the popup.
    "keep-closed-input": {ROOT: [("if (!inputInsidePopup || inline) {", "if (inline) {")]},
    # Every interrupted reopen clears the input, whoever supplied it.
    "clear-always": {ROOT: [(CLEARS, "const clearsPendingInput = true;")]},
}

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("control", choices=CONTROLS)
parser.add_argument("source", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
edits = dict(CONTROLS[args.control])
with tarfile.open(args.source) as source, tarfile.open(args.output, "w:gz") as output:
    for member in source.getmembers():
        data = source.extractfile(member).read() if member.isfile() else None
        for before, after in edits.pop(member.name, ()):
            text = data.decode()
            if text.count(before) != 1:
                raise SystemExit(f"Expected one {before!r} in {member.name}")
            data = text.replace(before, after).encode()
            member.size = len(data)
        output.addfile(member, None if data is None else io.BytesIO(data))
if edits:
    raise SystemExit(f"Members not found: {list(edits)}")
