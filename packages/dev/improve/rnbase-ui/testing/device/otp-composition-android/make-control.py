"""Pack a React tarball with one behavior broken."""
import io
import sys
import tarfile

INPUT = "package/dist/native/otp-field/input/OTPFieldInput.native.js"
# Each control lists the replacements it makes in one packed module.
CONTROLS = {
    # The native composition start is ignored, so each marked text commits as typed input.
    "ignore-composition": [(INPUT, "if (canCompose) {\n                backspaceHandled.current = false;",
                            "if (false) {\n                backspaceHandled.current = false;")],
    # OTP key commands also run while the input method holds a mark.
    "no-key-guard": [(INPUT, "disabled || composition.current || event.nativeEvent?.isComposing",
                      "disabled || event.nativeEvent?.isComposing"),
                     (INPUT, "if (composition.current || isNativeEventPrevented(event))\n                return;\n            // The soft",
                      "if (isNativeEventPrevented(event))\n                return;\n            // The soft"),
                     (INPUT, "if (key === 'Backspace' && markedTime !== undefined &&", "if (false &&")],
    # Locking the field commits the pending composition instead of dropping it. Ignoring the
    # lock in the finish path alone passes, because the native observer is released with the lock.
    "commit-locked": [(INPUT, "if (!canCompose)\n            clearComposition();",
                       "if (!canCompose && composition.current) {\n            "
                       "commitValue(composition.current.acceptedText, REASONS.inputChange, { nativeEvent: {} });\n"
                       "            clearComposition();\n        }")],
}

if __name__ == "__main__":
    name, source, target = sys.argv[1:]
    changes = CONTROLS[name]
    changed = False
    with tarfile.open(source) as original, tarfile.open(target, "w:gz") as control:
        for entry in original.getmembers():
            data = original.extractfile(entry).read() if entry.isfile() else None
            for member, before, after in changes:
                if entry.name != member:
                    continue
                text = data.decode()
                assert text.count(before) == 1, f"{member}: expected one match of {before!r}"
                data = text.replace(before, after).encode()
                entry.size = len(data)
                changed = True
            control.addfile(entry, None if data is None else io.BytesIO(data))
    assert changed, f"Nothing changed in {source}"
