"""Pack a React tarball with one input behavior deliberately broken."""
import argparse
import io
import tarfile
from pathlib import Path

NATIVE = "package/dist/native/"
OTP_ROOT = NATIVE + "otp-field/root/OTPFieldRoot.native.js"
OTP_INPUT = NATIVE + "otp-field/input/OTPFieldInput.native.js"
OTP_FOCUS = NATIVE + "otp-field/root/nativeOTPFocus.native.js"
NUMBER = NATIVE + "number-field/input/NumberFieldInput.native.js"
NUMBER_HOOK = NATIVE + "number-field/input/useNativeNumberFieldInput.native.js"
FOCUS = NATIVE + "number-field/root/nativeNumberInput.native.js"
STEPPER = NATIVE + "number-field/root/useNumberFieldStepperButton.native.js"
SCRUB = NATIVE + "number-field/scrub-area/NumberFieldScrubArea.native.js"
HOST = NATIVE + "rn-host.native.js"
SCOPE = NATIVE + "internals/NativeHardwareKeyScope.native.js"
WHEEL = "package/android/src/main/java/com/rnbaseui/keyboard/RnbaseNumberFieldWheelManager.java"
CARET = "nativeInput?.setSelection?.(length, length);\n    nativeInput?.focus();"

CONTROLS = {
    # A sideways wheel scrubs the value, and the page no longer receives it.
    "scrub-horizontal": {WHEEL: [
        ("float delta = shift && horizontal ? deltaX : deltaY;", "float delta = horizontal ? deltaX : deltaY;"),
        ("delta == 0 || (!shift && horizontal)) {", "delta == 0) {")]},
    # A later empty slot keeps the focus it received.
    "no-focus-redirect": {OTP_ROOT: [("if (index > valueRef.current.length) {", "if (false) {")]},
    # The slot gets a caret after its character instead of a selection.
    "slot-caret": {OTP_FOCUS: [("input?.setSelection?.(0, value.length);\n}", "input?.setSelection?.(value.length, value.length);\n}")]},
    # Focus that leaves the field is pulled back into it.
    "trap-focus": {OTP_ROOT: [("setTouched(true);\n        setFocusedState(false);", "focusInput(valueRef.current.length);\n        setTouched(true);\n        setFocusedState(false);")]},
    # The key scope claims the keys the field must leave to the editor.
    "capture-keys": {NUMBER: [(
        "const hardwareKeys = [];",
        "const hardwareKeys = ['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Enter', 'Home', 'End'];")]},
    # No release route ends or pauses the hold.
    "keep-hold": {STEPPER: [
        ("if (press.current?.pointerId === pointerId)\n            finish(", "if (false)\n            finish("),
        ("function finishPointerFromResponder(event, released = false) {",
         "function finishPointerFromResponder(event, released = false) {\n        return;"),
        ("hold.paused = true;\n            timer.clear();", ""),
    ]},
    # Android focuses a vetoed slot itself on release.
    "native-release-focus": {OTP_INPUT: [("deferReleaseFocus: elementProps.onPressIn != null,", "deferReleaseFocus: false,")]},
    # TextInput's press handler focuses a vetoed slot on release.
    "release-refocus": {OTP_INPUT: [("if (host && vetoed != null && vetoed === event.nativeEvent.identifier) {", "if (false) {")]},
    # UIKit focuses a touched slot before the press handler can veto it.
    "ios-touch-focus": {OTP_INPUT: [("{ pointerEvents: 'box-only' }", "false")]},
    # The click that ends a press steps again.
    "click-steps": {STEPPER: [
        ("if (press.current?.pointerId !== undefined || press.current?.responderMouse || ignoredPointer.current !== undefined)\n                return;", ""),
        ("if (skipPress.current) {", "if (false) {"),
        ("canceledContact.current === event.nativeEvent.identifier) {", "false) {"),
    ]},
    # The scrub never places a cursor.
    "no-cursor": {SCRUB: [("setCursor({ x, y });", "void 0;")]},
    # Every area shows a cursor, active or not.
    "all-cursors": {SCRUB: [("value: cursor, children: element", "value: cursor ?? { x: 0, y: 0 }, children: element")]},
    "caret-at-start": {FOCUS: [(CARET, "nativeInput?.setSelection?.(0, 0);\n    nativeInput?.focus();")]},
    # The field restores its own caret after the consumer's onFocus selection.
    "reapply-caret": {FOCUS: [(CARET, CARET + "\n    setTimeout(() => nativeInput?.setSelection?.(length, length), 500);")]},
    "no-wheel": {NUMBER_HOOK: [("const active = WheelRegistration !== null && onNativeWheel !== undefined;",
                                "const active = false;")]},
    "double-click": {SCRUB: [("onClick?.(event);", "onClick?.(event);\n            onClick?.(event);")]},
    # The scrub leaves the native scroll view free to take the contact.
    "no-block": {SCRUB: [("position(nativeEvent.pageX, nativeEvent.pageY));\n            return true;",
                          "position(nativeEvent.pageX, nativeEvent.pageY));\n            return false;")]},
    # A second finger no longer releases the gesture to the platform.
    "no-handoff": {SCRUB: [('if (dragRef.current?.input.type !== "responder" || (event.nativeEvent.touches?.length ?? 1) < 2) {',
                            "if (true) {")]},
    # Read-only editors stay editable.
    "unlock-number": {
        HOST: [("editable: inputEditable,", "editable: true,"),
               ("const isDisabled = getDisabled(disabled, ariaDisabled, accessibilityState?.disabled);",
                "const isDisabled = false;")],
        SCOPE: [('textInputMode = textInput.disabled ? "disabled" : textInput.readOnly ? "readonly" : "editable";',
                 'textInputMode = "editable";')],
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
