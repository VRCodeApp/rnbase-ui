"""Pack a React tarball with one part of the Field focus handling deliberately broken."""
import argparse
import io
import tarfile
from pathlib import Path

ROOT = "package/dist/native/combobox/root/AriaCombobox.native.js"
TRIGGER = "package/dist/native/combobox/trigger/ComboboxTrigger.native.js"

CONTROLS = {
    # The trigger marks and validates the field while focus is still moving into its popup.
    "no-trigger-defer": {TRIGGER: [(
        'if (!target && inputInsidePopup && store.select("open"))', "if (false)")]},
    # Closing a popup by focus-out or outside press no longer marks or validates the field.
    "no-popup-exit": {ROOT: [(
        "(eventDetails.reason === REASONS.focusOut || eventDetails.reason === REASONS.outsidePress)) {",
        "false) {")]},
    # The Form is handed the editor, not the trigger, as the control to focus.
    "no-trigger-registration": {ROOT: [(
        "useRegisterFieldControl(inputInsidePopup ? triggerRef : inputRef, ",
        "useRegisterFieldControl(inputRef, ")]},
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
