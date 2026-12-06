"""Write a control archive with one native package member changed."""

import argparse
import gzip
import io
import re
import tarfile
from pathlib import Path


POPUPS = "utils/popups/"
FOCUS = POPUPS + "focus/FloatingFocusManager.native.js"
DRAWER = "drawer/popup/DrawerPopup.native.js"
DIALOG_KEYBOARD = "android/src/main/java/com/rnbaseui/keyboard/RnbaseDialogKeyboard.java"
ACTIVATION = 'openingEvent && "actionName" in openingEvent && openingEvent.actionName === "activate"'
CONTROLS = {
    "require-portal-opening-event": (
        FOCUS,
        r"clicked \|\| \(privatePortal && !opening\)",
        "clicked",
    ),
    "omit-private-portal-tab-boundary": (
        FOCUS,
        r"if \(!privatePortal \|\| modal \|\| !open \|\| disabled \|\| !tabBoundary\)",
        "if (privatePortal || modal || !open || disabled || !tabBoundary)",
    ),
    "retain-inactive-modal-focusability": (
        DIALOG_KEYBOARD,
        r"if \(privateFallback && !modalRoots.contains\(popupFallback.getId\(\)\)\) restorePopup\(\);",
        "",
    ),
    "discard-updated-modal-tab-stop": (
        DIALOG_KEYBOARD,
        r"privateFallback && target.hasOnClickListeners\(\) \? View.FOCUSABLE : fallbackFocusMode;",
        "fallbackFocusMode;",
    ),
    "exclude-negative-modal-fallback": (
        FOCUS,
        r"children.props.tabIndex !== -1 \|\| \(privateManager && registerModalTab\)",
        "children.props.tabIndex !== -1",
    ),
    "skip-private-modal-tab-root": (
        FOCUS,
        r"return registerModalTab\(tag\);",
        "return undefined;",
    ),
    "require-public-owner-for-unmount": (
        FOCUS,
        r"unmounting && !privateModalUnmount && !hasNativeOverlayFocusOwner",
        "unmounting && !hasNativeOverlayFocusOwner",
    ),
    "skip-private-resolver-view-command": (
        FOCUS,
        r"toolbarDialogReturn \|\| privateResolvedView\)",
        "toolbarDialogReturn)",
    ),
    "skip-standalone-view-click": (
        FOCUS,
        r"hasAndroidViewClickPayload\(opening\) \|\| opening.type",
        "opening.type",
    ),
    "skip-popup-descendant-escape": (
        FOCUS,
        r"return registerPopupEscape\(tag\);",
        "return undefined;",
    ),
    "require-explicit-nonmodal-focus-out": (
        FOCUS,
        r"closeOnFocusOut \?\? privateManager",
        "closeOnFocusOut ?? false",
    ),
    "reuse-focus-out-after-another-click": (
        FOCUS,
        r"const sameFocusOut = focusOutInteraction.current === focusScope\?\.current.interactions;",
        "const sameFocusOut = true;",
    ),
    "ignore-nonmodal-focus-out-opt-out": (
        FOCUS,
        r"closeOnFocusOut \?\? privateManager",
        "closeOnFocusOut || privateManager",
    ),
    "drawer-ignore-initial-false": (
        DRAWER,
        r"initialFocus: initialFocus \?\? popupRef,",
        "initialFocus: initialFocus === false ? popupRef : initialFocus ?? popupRef,",
    ),
    "drawer-skip-scripted-popup-focus": (
        DRAWER,
        r"focusScriptedPopup: scriptedPopupFocus\?\.focus,",
        "focusScriptedPopup: void 0,",
    ),
    "drawer-let-navigation-bubble": (
        DRAWER,
        r"COMPOSITE_KEYS\.has\(event\.key \?\? event\.nativeEvent\.key\)",
        "COMPOSITE_KEYS.has(event.key)",
    ),
    "omit-empty-modal-focus-command": (
        FOCUS,
        r"\(emptyModalView != null && target === element\) \|\| initialFocusViaScope === true",
        "initialFocusViaScope === true",
    ),
    "omit-empty-modal-view-eligibility": (
        FOCUS,
        r"React\.cloneElement\(emptyModalView, \{ focusable: true \}\)",
        "emptyModalView",
    ),
    "focus-empty-nonmodal-view": (
        FOCUS,
        r"const emptyModalView = open && !disabled && modal && focusPopupView &&",
        "const emptyModalView = open && !disabled && focusPopupView &&",
    ),
    "allow-private-default-refocus": (
        FOCUS,
        r"return excludePopupReturn\(popupTag, referenceTag\);",
        "return undefined;",
    ),
    "defer-private-return-ref": (
        FOCUS,
        r"(const immediateReturn = mouseCloseToTrigger) \|\| privateReturnRef",
        r"\1",
    ),
    "defer-private-default-return": (
        FOCUS,
        r"(const immediateReturn = mouseCloseToTrigger \|\| privateReturnRef) \|\| privateDefaultReturn;",
        r"\1;",
    ),
    "bubble-private-outside-press": (
        POPUPS + "interactions/useDismiss.native.js",
        r"return !details.isCanceled && outsideBubbles;",
        "return !details.isCanceled;",
    ),
    "use-wrapped-reference-itself": (
        POPUPS + "focus/NativeOverlayFocusContext.native.js",
        r"return firstNativeInitialFocus\(new Set\(descendants\), reference\) \?\? reference;",
        "return reference;",
    ),
    "omit-private-reference-command": (
        FOCUS,
        r"\|\| privateReferenceReturn \|\| keyboardReturnToRef",
        "|| keyboardReturnToRef",
    ),
    "ignore-private-explicit-initial-ref": (
        FOCUS,
        r"const resolved = resolveFocus\(initialFocus, type, null\);",
        "const resolved = resolveFocus(privateManager && initialFocus?.current ? true : initialFocus, type, null);",
    ),
    "skip-private-modal-child-discovery": (
        FOCUS,
        r"modalFromMenu \|\| discover(?:Modal|Private)\);",
        "modalFromMenu);",
    ),
    "skip-private-initial-view-command": (
        FOCUS,
        r"const scopeInitialFocus = privateChild \|\| ",
        "const scopeInitialFocus = ",
    ),
    "ignore-checked-radio": (
        POPUPS + "focus/NativeOverlayFocusContext.native.js",
        r"if \(group && selectedGroups\.has\(group\)\)",
        "if (false)",
    ),
    "ignore-mounted-editor-autofocus": (
        FOCUS,
        r"if \(current && \((?:initialFocusCandidates|candidates)\.has\(current\) \|\| popup\?\.contains\?\.\(current\)\)\)",
        "if (false)",
    ),
    "stale-floating-reference": (
        FOCUS,
        r"returnTarget\.current = anchor;",
        "if (!wasOpen.current) returnTarget.current = anchor;",
    ),
    "defer-accessibility-activation": (
        FOCUS,
        r'queueMicrotask(?=\(\(\) => \{\s+if \(!canceled && store\.select\("open"\)\)\s+runInitialFocus\(true\);)',
        "requestAnimationFrame",
    ),
    "focus-mouse-before-frame": (
        FOCUS,
        re.escape(ACTIVATION),
        f'({ACTIVATION}) || openInteractionType === "mouse"',
    ),
    "no-trigger-focus": (
        POPUPS + "interactions/useClick.native.js",
        r"focusPopupView\?\.\(event\.currentTarget\);",
        "void event.currentTarget;",
    ),
    "late-modal-return": (
        FOCUS,
        r"const mouseCloseToTrigger = wasModal\.current[^;]+;",
        "const mouseCloseToTrigger = false;",
    ),
    "stock-touch-focus": (FOCUS, r" \|\| touchPopup\);", ");"),
    "registered-only": (
        POPUPS + "focus/NativeOverlayFocusContext.native.js",
        r"if \(!root\?\.children\)",
        "if (true)",
    ),
    "ignore-later-focus": (
        FOCUS,
        r"!\(current && \(current !== focused \|\| popup\.contains\?\.\(current\)\)\) &&",
        "",
    ),
    "require-prior-popup-focus": (
        FOCUS,
        r"(const stop = subscribeNativeOverlayFocus\(scope, \(change\) => \{\s+"
        r'if \(change\.kind === "focus"\) \{\s+frame\.cancel\(\);\s+record\(change\.target\);\s+'
        r"const \{ previous, target, nativeEvent \} = change;\s+)if \(!closeOnFocusOut",
        r"let visitedPopup = false;\n        \1visitedPopup ||= contains(popup, target);\n"
        r"                if (!visitedPopup || !closeOnFocusOut",
    ),
    "stale-return-focus": (
        FOCUS,
        r"(const wasOpen = React\.useRef\(false\);)([\s\S]*?)"
        r"const option = hardwareReturnFocus \? hardwareReturnFocus\.value : returnFocus;"
        r"([\s\S]*?wasOpen\.current = true;)",
        r"\1\n    const returnFocusAtOpen = React.useRef(returnFocus);\2"
        r"const option = hardwareReturnFocus ? hardwareReturnFocus.value : returnFocusAtOpen.current;"
        r"\3\n                returnFocusAtOpen.current = returnFocus;",
    ),
    "honor-private-return-policy": (
        FOCUS,
        r"contextMenuPopupRef, returnFocus, restoreFocus,([\s\S]*?)"
        r"(const option = hardwareReturnFocus \? hardwareReturnFocus\.value : returnFocus;)",
        r"contextMenuPopupRef, explicitReturnFocus, returnFocus, restoreFocus,\1"
        r"const focusedAtClose = currentInput ?? focusScope?.current.focused;\n"
        r"        if (explicitReturnFocus === false && focusedAtClose && focusedAtClose !== fallback &&\n"
        r"            !element?.contains?.(focusedAtClose)) return;\n        \2",
    ),
    "ignore-implicit-return-policy": (
        FOCUS,
        r"if \(explicitReturnFocus === false( \|\| privateReferenceReturn)?\) \{",
        r"if (false\1) {",
    ),
    "omit-menu-outside-return-check": (
        "menu/popup/MenuPopup.native.js",
        r"if \(focused && focused !== target && focused !== popup && !popup\?\.contains\?\.\(focused\)\) \{",
        "if (false) {",
    ),
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("control", choices=CONTROLS)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.source.resolve() == args.output.resolve():
        parser.error("source and output must differ")

    module, pattern, replacement = CONTROLS[args.control]
    target = ("package/" if module.startswith("android/") else "package/dist/native/") + module
    with tarfile.open(args.source, "r:gz") as source:
        member = source.getmember(target)
        contents = source.extractfile(member).read().decode()
        modified, count = re.subn(pattern, replacement, contents)
        if count != 1:
            parser.error(f"expected exactly one match in {target}, found {count}")
        with args.output.open("xb") as raw:
            with gzip.GzipFile(filename="", fileobj=raw, mode="wb", mtime=0) as compressed:
                with tarfile.open(fileobj=compressed, mode="w") as output:
                    for entry in source:
                        if entry.name == target:
                            body = modified.encode()
                            entry.size = len(body)
                            output.addfile(entry, io.BytesIO(body))
                        else:
                            output.addfile(entry, source.extractfile(entry) if entry.isfile() else None)


if __name__ == "__main__":
    main()
