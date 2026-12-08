#!/usr/bin/env python3
"""Pack a React tarball with exactly one popup behavior broken.

control.py NAME source.tgz output.tgz
"""

import io
import sys
import tarfile

NATIVE = "package/dist/native/"
POPUP = NATIVE + "popover/popup/PopoverPopup.native.js"
DISMISS = NATIVE + "utils/popups/interactions/useDismiss.native.js"
RECOVERY = "package/android/src/main/java/com/rnbaseui/keyboard/RnbasePopoverFocus.java"

CONTROLS = {
    # The popup registers no Tab boundary, so Android traverses the projected views on its own.
    "no-tab-boundary": (POPUP, [("if (!tabBoundary || !open ||", "if (true || !tabBoundary || !open ||")]),
    # The nonmodal popup no longer asks to be focused outside Tab traversal.
    "no-popup-focus": (POPUP, [
        ("focusPopupWithoutTabStop: modal === false && initialFocus === undefined",
         "focusPopupWithoutTabStop: false"),
    ]),
    # A nested overlay counts as outside: focus landing beyond the popup's own views closes it.
    "nested-is-outside": (POPUP, [
        ("focusedWithin.current = true;\n            }\n        });",
         "focusedWithin.current = true;\n            }\n"
         "            if (target && !isActiveTrigger(target) &&\n"
         "                !nativePortalContains(store.context.popupRef.current, target)) {\n"
         "                store.setOpen(false, createChangeEventDetails(REASONS.focusOut, event.nativeEvent));\n"
         "            }\n        });"),
    ]),
    # Focus reaching the page behind the popup no longer closes it.
    "no-underlay-focus-out": (POPUP, [
        ("store.setOpen(false, createChangeEventDetails(REASONS.focusOut, event.nativeEvent));", ""),
    ]),
    # A press that removes the focused child no longer moves focus to the popup.
    "no-removal-recovery": (POPUP, [
        ("onPointerDown: restoreAfterRemoval,", ""),
        ("onTouchStart: restoreAfterRemoval,", ""),
    ]),
    # Android never moves focus to the popup when a focused child is hidden. Rebuild the app.
    "no-hidden-recovery": (RECOVERY, [
        ("private void focusPopup(View popup) {\n", "private void focusPopup(View popup) {\n    if (popup != null) return;\n"),
    ]),
    # No popup dismisses on Escape.
    "no-escape": (DISMISS, [("if (!escapeKey) {", "if (true) {")]),
}


def main():
    name, source, output = sys.argv[1:]
    target, edits = CONTROLS[name]
    changed = False
    with tarfile.open(source) as tar, tarfile.open(output, "w:gz") as broken:
        for member in tar.getmembers():
            data = tar.extractfile(member).read() if member.isfile() else None
            if member.name == target:
                text = data.decode()
                for old, new in edits:
                    assert text.count(old) == 1, (name, old, text.count(old))
                    text = text.replace(old, new)
                data = text.encode()
                member.size = len(data)
                changed = True
            broken.addfile(member, io.BytesIO(data) if data is not None else None)
    assert changed, "The control member is missing"


if __name__ == "__main__":
    main()
