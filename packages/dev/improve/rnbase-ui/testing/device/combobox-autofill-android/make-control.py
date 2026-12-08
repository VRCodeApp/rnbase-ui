"""Pack a React tarball with one autofill safeguard deliberately broken."""
import argparse
import io
import tarfile
from pathlib import Path

ROOT = "package/dist/native/combobox/root/AriaCombobox.native.js"
INPUT = "package/dist/native/combobox/input/ComboboxInput.native.js"
HOST = "package/dist/native/rn-host.native.js"
SCOPE = "package/dist/native/internals/NativeHardwareKeyScope.native.js"
GUARD = "if (disabled || readOnly || multiple)\n            return;"
NUMBER = "package/dist/native/number-field/input/NumberFieldInput.native.js"
OTP = "package/dist/native/otp-field/input/OTPFieldInput.native.js"
OTP_INVALID = "'aria-invalid': !disabled && invalid ? true : undefined,"
HOST_UNLOCKED = [("editable: inputEditable,", "editable: true,"),
                 ("const isDisabled = getDisabled(disabled, ariaDisabled, accessibilityState?.disabled);",
                  "const isDisabled = false;")]
SCOPE_UNLOCKED = [('textInputMode = textInput.disabled ? "disabled" : textInput.readOnly ? "readonly" : "editable";',
                   'textInputMode = "editable";')]

CONTROLS = {
    # Every accepted dataset is discarded by the Combobox root.
    "drop-fill": {ROOT: [(GUARD, "if (true)\n            return;")]},
    # Multiple selection and unmatched text commit instead of being ignored.
    "commit-any": {ROOT: [
        (GUARD, "if (disabled || readOnly)\n            return;"),
        ("else if (matchingValue != null) {", "else {"),
        ("setSelectedValue(matchingValue, details,", "setSelectedValue(matchingValue ?? nextValue, details,"),
    ]},
    # A locked NumberField stays editable and registered for autofill.
    "unlock-number": {
        HOST: HOST_UNLOCKED,
        SCOPE: SCOPE_UNLOCKED,
        NUMBER: [("validateNativeAutofill && !textInput.disabled && !textInput.readOnly && (",
                  "validateNativeAutofill && (")],
    },
    # The invalid mark is inverted: a disabled field carries it and a read-only one does not.
    "inverted-invalid": {NUMBER: [("'aria-invalid': !disabled && invalid ? true : undefined,",
                                   "'aria-invalid': disabled && invalid ? true : undefined,")]},
    # A read-only field loses its invalid mark, from both the Input and Field validation.
    "readonly-not-invalid": {NUMBER: [
        ("'aria-invalid': !disabled && invalid ? true : undefined,",
         "'aria-invalid': !disabled && !readOnly && invalid ? true : undefined,"),
        ("validation.getValidationProps(disabled, props)",
         "validation.getValidationProps(disabled || readOnly, props)"),
    ]},
    # An OTP slot drops text that arrives in one change, which is how a fill arrives.
    "drop-otp-fill": {OTP: [("if (!ignore)\n                commitValue(", "if (!ignore && text.length < 2)\n                commitValue(")]},
    # Locked OTP slots stay editable and commit what they receive.
    "unlock-otp": {
        HOST: HOST_UNLOCKED,
        SCOPE: SCOPE_UNLOCKED,
        OTP: [("if (prevented || disabled || readOnly)\n                return;", "if (prevented)\n                return;")],
    },
    "otp-inverted-invalid": {OTP: [(OTP_INVALID, "'aria-invalid': disabled && invalid ? true : undefined,")]},
    "otp-readonly-not-invalid": {OTP: [(OTP_INVALID, "'aria-invalid': !disabled && !readOnly && invalid ? true : undefined,")]},
    # Read-only and disabled editors stay editable and registered.
    "unlock": {
        HOST: [("editable: inputEditable,", "editable: true,"),
               ("const isDisabled = getDisabled(disabled, ariaDisabled, accessibilityState?.disabled);",
                "const isDisabled = false;")],
        SCOPE: [('textInputMode = textInput.disabled ? "disabled" : textInput.readOnly ? "readonly" : "editable";',
                 'textInputMode = "editable";')],
        INPUT: [("const receivesAutofill = enableNativeAutofill && !disabled && !readOnly &&\n"
                 "        (open || inline || !hasPositionerParent) && hostProps?.editable !== false && !hostProps?.readOnly;",
                 "const receivesAutofill = enableNativeAutofill &&\n        (open || inline || !hasPositionerParent);")],
        ROOT: [(GUARD, "if (multiple)\n            return;")],
    },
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
