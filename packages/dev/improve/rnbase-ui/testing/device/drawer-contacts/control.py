#!/usr/bin/env python3
"""Pack a React tarball with exactly one member broken.

control.py NAME source.tgz output.tgz
"""

import io
import sys
import tarfile

PAN = "package/dist/native/drawer/viewport/useNativeDrawerPan.native.js"
VIEWPORT = "package/dist/native/drawer/viewport/DrawerViewport.native.js"
POPUP = "package/dist/native/drawer/popup/DrawerPopup.native.js"

CONTROLS = {
    # No drawer surface ever becomes the responder.
    "never-claim": (
        PAN,
        [("        onMoveShouldSetResponder,\n", "        onMoveShouldSetResponder: () => false,\n")],
    ),
    # Every tracked contact is claimed at once and released as a long drawer-axis drag.
    "claim-all": (
        PAN,
        [("        onMoveShouldSetResponder,\n",
          "        onMoveShouldSetResponder: () => drag.current !== null,\n"
          "        onStartShouldSetResponderCapture: () => drag.current !== null,\n"),
         ("const distance = next.primary - gesture.origin.primary;\n            // The release",
          "const distance = Math.abs(next.primary - gesture.origin.primary) + 100;\n            // The release")],
    ),
    # The drawer surface takes every contact as it starts, away from the pressed or scrolled child.
    "capture-start": (
        PAN,
        [("        onMoveShouldSetResponder,\n",
          "        onMoveShouldSetResponder,\n"
          "        onStartShouldSetResponderCapture: () => true,\n")],
    ),
    # Snap points resolve before the popup has a height.
    "no-height-guard": (
        VIEWPORT,
        [("if (!horizontal && snapPoints?.length && popupHeight <= 0) {", "if (false) {")],
    ),
    # initialFocus={false} falls back to the default popup target.
    "ignore-initial-false": (
        POPUP,
        [("initialFocus: initialFocus ?? popupRef", "initialFocus: initialFocus || popupRef"),
         ("focusPopupWithoutTabStop: modal === false && initialFocus === undefined",
          "focusPopupWithoutTabStop: modal === false && !initialFocus")],
    ),
    # The nonmodal popup no longer asks to be focused outside Tab traversal.
    "no-popup-focus-option": (
        POPUP,
        [("focusPopupWithoutTabStop: modal === false && initialFocus === undefined",
          "focusPopupWithoutTabStop: false")],
    ),
    # A closed viewport and popup that stay hit testable.
    "closed-hit-testable": [
        (VIEWPORT, [('pointerEvents: open ? "box-none" : "none",', 'pointerEvents: "box-none",')]),
        (POPUP, [('pointerEvents: opening ? "none" : undefined,',
                  'pointerEvents: "auto",\n                inert: false,')]),
    ],
    # The popup focuses whatever a contact starts on.
    "focus-on-contact": (
        POPUP,
        [("onTouchStart(event) {", "onTouchStart(event) {\n                    event.target.focus?.();")],
    ),
    # The popup blurs and refocuses a field the first time it takes focus.
    "blur-and-refocus": (
        POPUP,
        [("onKeyDown(event) {",
          "onFocus(event) {\n                    const field = event.target;\n"
          "                    if (field.refocused) return;\n                    field.refocused = true;\n"
          "                    field.blur?.();\n                    field.focus?.();\n                },\n"
          "                onKeyDown(event) {")],
    ),
    # Composite keys are read only from the DOM field, which a native key event lacks.
    "let-navigation-bubble": (
        POPUP,
        [("COMPOSITE_KEYS.has(event.key ?? event.nativeEvent.key)", "COMPOSITE_KEYS.has(event.key)")],
    ),
}


def main():
    name, source, output = sys.argv[1:]
    control = CONTROLS[name]
    changes = dict(control if isinstance(control, list) else [control])
    with tarfile.open(source) as original, tarfile.open(output, "w:gz") as packed:
        for member in original.getmembers():
            data = original.extractfile(member).read() if member.isfile() else None
            if member.name in changes:
                text = data.decode()
                for old, new in changes[member.name]:
                    if text.count(old) != 1:
                        raise SystemExit(f"Expected one match in {member.name}: {old!r}")
                    text = text.replace(old, new)
                data = text.encode()
                member.size = len(data)
            packed.addfile(member, io.BytesIO(data) if data is not None else None)


if __name__ == "__main__":
    main()
