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
HOVER_TRIGGER = NATIVE + "utils/popups/interactions/useHoverTriggerInteraction.native.js"
HOVER_POPUP = NATIVE + "utils/popups/interactions/useHoverPopupInteraction.native.js"
TOOLTIP = NATIVE + "tooltip/trigger/TooltipTrigger.native.js"
HOST = NATIVE + "utils/popups/portal/NativePortalHost.native.js"
LAYER = NATIVE + "utils/popups/portal/NativeOverlayLayer.native.js"
USE_BUTTON = NATIVE + "internals/use-button/useButton.native.js"
RELEASE = NATIVE + "utils/popups/portal/nativeReleaseLeave.native.js"
INLINE_ANCHOR = NATIVE + "preview-card/utils/nativeInlineAnchor.native.js"
INLINE_RECT = NATIVE + "utils/popups/inlineRect.native.js"
CARD_STORE = NATIVE + "preview-card/store/PreviewCardStore.native.js"
CARD_TRIGGER = NATIVE + "preview-card/trigger/PreviewCardTrigger.native.js"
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
    # A hover open is focus managed as a keyboard open is, so the popup takes focus.
    "hover-takes-focus": (POPUP, [
        ("const openMethod = store.useState('openMethod');",
         "const openMethod = store.useState('openMethod') ?? 'keyboard';"),
        ("disabled: !mounted || openReason === REASONS.triggerHover,", "disabled: !mounted,"),
    ]),
    # Closing never returns focus to the trigger.
    "no-return-focus": (POPUP, [("returnFocus: finalFocus, restoreFocus", "returnFocus: false, restoreFocus")]),
    # The pointer leaving a trigger or a popup never closes it.
    "no-hover-close": [
        (HOVER_TRIGGER, [("        restPoint.current = null;\n        clearPendingOpen(true);",
                          "        restPoint.current = null;\n        clearPendingOpen(true);\n        return;")]),
        (HOVER_POPUP, [("        const openEvent = store.context.openEvent;\n        if (event.nativeEvent.pointerType === \"touch\" ||\n            !store.select(\"open\") ||",
                        "        const openEvent = store.context.openEvent;\n        if (true ||\n            !store.select(\"open\") ||")]),
    ],
    # Each popup opens from hover only once.
    "hover-opens-once": (HOVER_TRIGGER, [
        ("if (shouldOpen?.() !== false &&", "if (!store.hoverOpened && shouldOpen?.() !== false &&"),
        ("                store.setOpen(true, details);\n",
         "                store.setOpen(true, details);\n                store.hoverOpened = true;\n"),
    ]),
    # A hovered nested trigger no longer holds back its parent tooltip.
    "no-nested-suppression": (TOOLTIP, [("return !isNestedTriggerHoveredRef.current;", "return true;")]),
    # A release outside dismisses, wherever the press started.
    "release-outside-dismisses": (HOST, [
        ("isAnchorTarget(press.layer, event.target, event.nativeEvent);\n    }",
         "isAnchorTarget(press.layer, event.target, event.nativeEvent);\n"
         "        if (pressOwner(event) !== press.layer.store)\n"
         "            dismissNativeOutside(press.layer.store, event.nativeEvent, undefined, pressOwner(event));\n    }"),
    ]),
    # No popup dismisses on an outside press.
    "no-outside-press": (DISMISS, [("if (outsidePress === false ||", "if (true ||")]),
    # A key naming a parent popup closes it past the popup open inside it, as before the fix.
    "escape-names-parent": (LAYER, [("store ? keyboardEscapeLayer(store) :", "store ? layers.get(store) :")]),
    # An accessibility activation runs the Button without telling the portal host, as before the fix.
    "no-activation-dismiss": (USE_BUTTON, [("finish?.(event.nativeEvent);", "void finish;")]),
    # The leave React Native sends from a release counts as the pointer leaving, as before the fix.
    "release-leave-closes": (RELEASE, [("return release != null", "return false && release != null")]),
    # The hovered line is forgotten, so a bottom card hangs under the last line.
    "ignore-hovered-line": (INLINE_ANCHOR, [("captured?.localPoint ?", "false ?")]),
    # A top card without a hovered line measures from the last line's own box instead of the first.
    "top-takes-last-line": (INLINE_RECT, [
        ("return createRect(targetRect.left, firstRect.top, targetRect.right, lastRect.bottom);",
         "return side === 't' ? createClientRect(lastRect) : createRect(targetRect.left, firstRect.top, targetRect.right, lastRect.bottom);"),
    ]),
    # An open for another reason keeps the line an earlier hover chose.
    "focus-keeps-hovered-line": (CARD_STORE, [
        ("if (reason !== REASONS.triggerHover) {", "if (false) {"),
        ("prepareOpenPropChange() {\n        this.context.inlineRectCoordsRef.current = undefined;",
         "prepareOpenPropChange() {"),
    ]),
    # No popup dismisses on Escape.
    "no-escape": (DISMISS, [("if (!escapeKey) {", "if (true) {")]),
    # PreviewCardTrigger keeps its normal open delay even during an ending transition.
    "no-ending-zero-delay": (
        CARD_TRIGGER,
        [("open: store.select('transitionStatus') === 'ending' &&", "open: false &&")],
    ),
    # PreviewCardTrigger opens with zero delay even after the close transition finishes.
    "zero-delay-after-ending": (
        CARD_TRIGGER,
        [("store.state.openChangeReason === REASONS.triggerHover ? 0 : delayWithDefault,", "store.state.openChangeReason === REASONS.triggerHover ? 0 : 0,")],
    ),
}


def main():
    name, source, output = sys.argv[1:]
    control = CONTROLS[name]
    targets = dict(control if isinstance(control, list) else [control])
    changed = set()
    with tarfile.open(source) as tar, tarfile.open(output, "w:gz") as broken:
        for member in tar.getmembers():
            data = tar.extractfile(member).read() if member.isfile() else None
            if member.name in targets:
                text = data.decode()
                for old, new in targets[member.name]:
                    assert text.count(old) == 1, (name, old, text.count(old))
                    text = text.replace(old, new)
                data = text.encode()
                member.size = len(data)
                changed.add(member.name)
            broken.addfile(member, io.BytesIO(data) if data is not None else None)
    assert changed == set(targets), "A control member is missing"


if __name__ == "__main__":
    main()
