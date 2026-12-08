"""Pack a React tarball with one part of the keyboard or exit handling deliberately broken."""
import argparse
import io
import tarfile
from pathlib import Path

ROOT = "package/dist/native/combobox/root/AriaCombobox.native.js"
INPUT = "package/dist/native/combobox/input/ComboboxInput.native.js"
PROPS = "package/dist/native/combobox/input/nativeComboboxInputProps.native.js"
MANAGER = "package/dist/native/utils/popups/focus/FloatingFocusManager.native.js"
REOPEN = "const handleInterruptedReopen = useStableCallback((isInputChange) => {\n"

CONTROLS = {
    # A closing popup no longer returns focus.
    "no-return": {MANAGER: [(
        "const option = hardwareReturnFocus ? hardwareReturnFocus.value : returnFocus;",
        "const option = false;")]},
    # The editor's Enter no longer reaches list selection.
    "no-enter": {PROPS: [("if (disabled || readOnly || isNativeEventPrevented(event)) {", "if (true) {")]},
    # A read-only editor no longer registers for native focus and keys.
    "no-read-only-keys": {INPUT: [(
        "const readOnlyEditor = hasNativeReadOnlyInput && textInput?.readOnly && !textInput.disabled;",
        "const readOnlyEditor = false;")]},
    # A reopen that interrupts the close leaves the closing state in place.
    "no-release": {ROOT: [(REOPEN, REOPEN + "        return;\n")]},
    # The closing list is filtered with an empty query instead of the one it closed with.
    "unfiltered-exit": {ROOT: [(
        "const query = !open && closeQuery !== null ? closeQuery : String(inputValue).trim();",
        "const query = !open ? '' : String(inputValue).trim();")]},
    # Neither the open change nor the closed state discards the typed query's highlight request.
    "keep-highlight-request": {ROOT: [
        ("if (pendingQueryHighlightRef.current?.hasQuery &&\n"
         "            (eventDetails.reason === REASONS.inputChange) === eventDetails.isCanceled) {", "if (false) {"),
        ("if (!open && pendingQueryHighlightRef.current?.hasQuery) {", "if (false) {"),
    ]},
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
