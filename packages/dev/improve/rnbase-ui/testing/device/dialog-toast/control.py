#!/usr/bin/env python3
"""Build a deliberately broken @rnbase-ui/react tarball for negative controls."""

import io
import sys
import tarfile

NATIVE = "package/dist/native/"
BACKDROP = NATIVE + "utils/popups/InternalBackdrop.native.js"
DIALOG_PORTAL = NATIVE + "dialog/portal/DialogPortal.native.js"
DIALOG_POPUP = NATIVE + "dialog/popup/DialogPopup.native.js"
FLOATING_PORTAL = NATIVE + "utils/popups/portal/FloatingPortal.native.js"
FOCUS_MANAGER = NATIVE + "utils/popups/focus/FloatingFocusManager.native.js"
TOAST_PORTAL = NATIVE + "toast/portal/ToastPortal.native.js"
TOAST_PARTS = NATIVE + "toast/utils/ToastNativeParts.native.js"
TOAST_VIEWPORT = NATIVE + "toast/viewport/ToastViewport.native.js"
TOAST_STORE = NATIVE + "toast/store.native.js"
OVERLAY_LAYER = NATIVE + "utils/popups/portal/NativeOverlayLayer.native.js"
PORTAL_HOST = NATIVE + "utils/popups/portal/NativePortalHost.native.js"
HOVER_TRIGGER = NATIVE + "utils/popups/interactions/useHoverTriggerInteraction.native.js"
USE_DISMISS = NATIVE + "utils/popups/interactions/useDismiss.native.js"
USE_FOCUS = NATIVE + "utils/popups/interactions/useFocus.native.js"
TOOLTIP_TRIGGER = NATIVE + "tooltip/trigger/TooltipTrigger.native.js"
TOAST_LIFECYCLE = NATIVE + "toast/provider/ToastNativeLifecycle.native.js"
TOAST_ROOT = NATIVE + "toast/root/ToastRoot.native.js"
TOAST_SWIPE = NATIVE + "toast/root/useToastSwipe.native.js"
HARDWARE_SCOPE = NATIVE + "internals/NativeHardwareKeyScope.native.js"
HOVER_POPUP = NATIVE + "utils/popups/interactions/useHoverPopupInteraction.native.js"
LEAKED_FALLBACK = (
    "const fallback = (preferPreviousFocus.current",
    "const fallback = globalThis.rnbaseLeaked ?? (preferPreviousFocus.current",
)

CONTROLS = {
    # Backdrop becomes focusable on Android again, stealing Tab inside modal Dialogs.
    "focusable-backdrop": (BACKDROP, [("focusable: false,", "")]),
    # Dialog.Popup never runs initial focus.
    "no-initial-focus": (
        FOCUS_MANAGER,
        [
            (
                "const runInitialFocus = useStableCallback((accessibilityActivation, deferStockEditor) => {",
                "const runInitialFocus = useStableCallback((accessibilityActivation, deferStockEditor) => { return;",
            ),
        ],
    ),
    # Dialog.Portal never enables Android trap-focus Tab cycling.
    "no-dialog-trap": (
        DIALOG_PORTAL,
        [("modal === 'trap-focus' ? 'trap'", "false ? 'trap'")],
    ),
    # FloatingFocusManager never restores focus on close.
    "no-return-focus": (
        FOCUS_MANAGER,
        [
            (
                "const restore = useStableCallback((cycle, inputAtClose, interactions, hardwareReturnFocus) => {",
                'const restore = useStableCallback((cycle, inputAtClose, interactions, hardwareReturnFocus) => { if (store.constructor.name.includes("Dialog")) return;',
            ),
        ],
    ),
    # A Dialog with no opener falls back to the trigger of the popup that last returned focus.
    "return-default-popover": (
        FOCUS_MANAGER,
        [
            (
                "const previous = getClosedNativeOverlayTrigger(previousFocus.current) ?? getNativeFocusTarget(previousFocus.current);",
                "const previous = getClosedNativeOverlayTrigger(previousFocus.current) ?? getNativeFocusTarget(previousFocus.current) ?? (returnTarget.current ? ((globalThis.rnbaseLeaked = store), null) : getNativeFocusTarget(globalThis.rnbaseLeaked?.context.triggerElements.elements().next().value));",
            ),
        ],
    ),
    # Backdrop dismisses immediately on pointerUp even when the press started inside the popup.
    "no-drag-suppress": (
        BACKDROP,
        [
            (
                "onPointerUpCapture: markNativeBackdropEvent,",
                "onPointerUpCapture: (event) => { markNativeBackdropEvent(event); onClick(event); },",
            ),
        ],
    ),
    # Dialog.Popup skips pointerdown child-removal focus recovery.
    "no-removal-restore": (
        DIALOG_POPUP,
        [
            ("onPointerDown: restoreAfterRemoval,", ""),
            ("onTouchStart: restoreAfterRemoval,", ""),
        ],
    ),
    # Focus inside a non-modal popup is shared and becomes a later Dialog's return target.
    "leak-nonmodal-focus": [
        (
            FLOATING_PORTAL,
            [
                (
                    "(event) => recordNativeOverlayFocus(store, event, modal || trapFocus)",
                    "(event) => { if (!(modal || trapFocus)) globalThis.rnbaseLeaked = event.target; recordNativeOverlayFocus(store, event, modal || trapFocus); }",
                )
            ],
        ),
        (FOCUS_MANAGER, [LEAKED_FALLBACK]),
    ],
    # Toast close focus handoff and ending-toast skip are disabled.
    "no-toast-handoff": (
        TOAST_PARTS,
        [
            (
                "export function handOffToastFocus(store, closedId) {",
                "export function handOffToastFocus(store, closedId) { return;",
            ),
            (
                'const tag = toast.transitionStatus === "ending"',
                "const tag = false",
            ),
        ],
    ),
    # Toast.Portal renders inline instead of portaling outside Toast.Root.
    "toast-portal-inline": (
        TOAST_PORTAL,
        [
            (
                "return (_jsx(FloatingPortal, { ...props, ref: forwardedRef, bridge: (children) => _jsx(ToastContext.Provider, { value: store, children: children }) }));",
                "return props.children;",
            ),
        ],
    ),
    # ToastNativeLifecycle ignores window blur/focus visibility changes.
    "no-toast-window-lifecycle": (
        TOAST_LIFECYCLE,
        [
            (
                "const syncVisibility = () => {",
                "const syncVisibility = () => { return;",
            ),
        ],
    ),
    # finalFocus={false} is treated as the default.
    "ignore-final-focus-false": (
        FOCUS_MANAGER,
        [
            (
                "const option = hardwareReturnFocus ? hardwareReturnFocus.value : returnFocus;",
                "const option = hardwareReturnFocus ? hardwareReturnFocus.value : returnFocus === false ? true : returnFocus;",
            ),
            ("if (explicitReturnFocus === false || privateReferenceReturn) {", "if (false) {"),
        ],
    ),
    # Escape goes to the oldest open layer instead of the topmost.
    "topmost-is-oldest": (
        OVERLAY_LAYER,
        [
            (
                "function getTopLayer(candidates = layers.values()) {\n    const openLayers = Array.from(candidates).filter(({ store }) => store.select(\"open\"));",
                "function getTopLayer(candidates = layers.values()) {\n    const openLayers = Array.from(candidates).filter(({ store }) => store.select(\"open\")).slice(0, 1);",
            ),
        ],
    ),
    # Resuming toast timers restarts the full timeout.
    "restart-full-timeout": (
        TOAST_STORE,
        [("timer.remaining = timer.remaining > 0 ? timer.remaining : timer.delay;", "timer.remaining = timer.delay;")],
    ),
    # The window regaining focus never resumes timers.
    "toast-focus-ignored": (
        TOAST_LIFECYCLE,
        [("windowFocused = true;\n            syncVisibility();", "syncVisibility();")],
    ),
    # An ending toast stays eligible and is the first one Tab enters.
    "ending-toast-takes-focus": [
        (TOAST_ROOT, [("useToastFocusHost(store, toast.id, !inactive)", "useToastFocusHost(store, toast.id, !hidden)")]),
        (
            TOAST_PARTS,
            [
                (
                    'if (candidate?.eligible && toast.transitionStatus !== "ending" && !toast.limited) {',
                    "if (candidate?.eligible && !toast.limited) {",
                )
            ],
        ),
    ],
    # data-base-ui-swipe-ignore never suppresses swipe start.
    "no-toast-swipe-ignore": (
        TOAST_PARTS,
        [
            (
                "export function isToastSwipeIgnored(event, root) {",
                "export function isToastSwipeIgnored(event, root) { return false;",
            ),
        ],
    ),
    # A programmatically opened modal Dialog with initialFocus uses only the stock focus command.
    "no-dialog-focus-scope": (
        DIALOG_POPUP,
        [
            (
                "(focusProgrammaticModal || (Platform.OS === 'android' && modal === true && openMethod === null && initialFocus !== undefined))",
                "focusProgrammaticModal",
            ),
        ],
    ),
    # A popup trigger remounts whenever a modal opens, because the host stops counting as hosting.
    "unstable-popup-trigger": (
        HARDWARE_SCOPE,
        [
            (
                "const hosted = React.useContext(NativePopupTabHostContext);",
                "const hosted = React.useContext(NativePopupTabContext) !== null;",
            ),
        ],
    ),
    # FloatingFocusManager never restores focus on close for any popup type.
    "no-any-return-focus": (
        FOCUS_MANAGER,
        [
            (
                "const restore = useStableCallback((cycle, inputAtClose, interactions, hardwareReturnFocus) => {",
                "const restore = useStableCallback((cycle, inputAtClose, interactions, hardwareReturnFocus) => { return;",
            ),
        ],
    ),
    # Hover trigger interactions never open popups.
    "no-hover-open": (
        HOVER_TRIGGER,
        [("const open = useStableCallback((event, wait) => {", "const open = useStableCallback((event, wait) => { return;")],
    ),
    # Escape never dismisses overlays.
    "no-escape-dismiss": (
        USE_DISMISS,
        [("if (!escapeKey) {", "if (true) {")],
    ),
    # PreviewCard focus does not cancel pending focus timer on Android window blur.
    "no-use-focus-blur": (
        USE_FOCUS,
        [("cancelPendingFocus();", "")],
    ),
    # Tooltip ignores disableHoverablePopup and keeps popup open when moving onto popup.
    "always-hoverable-tooltip": (
        TOOLTIP_TRIGGER,
        [
            (
                "handleClose: !disableHoverablePopup && trackCursorAxis !== 'both' ? safePolygon() : null,",
                "handleClose: safePolygon(),",
            ),
        ],
    ),
    # Rest timer resets on minor (<2dp^2) mouse jitter.
    "reset-rest-on-move": (
        HOVER_TRIGGER,
        [
            (
                "(pageX - previous.x) ** 2 + (pageY - previous.y) ** 2 < 2)",
                "(pageX - previous.x) ** 2 + (pageY - previous.y) ** 2 < 0)",
            ),
        ],
    ),
    # Held outside touch from an earlier open session still dismisses a reopened popup.
    "stale-touch-dismiss": (
        PORTAL_HOST,
        [
            (
                "getNativeDismissalLayer() === start.layer) {\n            touch.current = null;\n            dismissNativeOutside(start.store, nativeEvent);",
                "getNativeDismissalLayer()) {\n            touch.current = null;\n            dismissNativeOutside(getNativeDismissalLayer().store, nativeEvent);",
            ),
            (
                "getNativeDismissalLayer() === start.layer &&\n                start.anchor === start.store.select(\"anchorElement\")) {\n                dismissAfterPress(start.layer, start.triggerId, nativeEvent, insideStore);",
                "getNativeDismissalLayer()) {\n                dismissAfterPress(getNativeDismissalLayer(), start.triggerId, nativeEvent, insideStore);",
            ),
        ],
    ),
    "allow-secondary-toast-swipe": (
        TOAST_SWIPE,
        [("const point = primary && !skip ? { x: clientX, y: clientY } : null;", "const point = !skip ? { x: clientX, y: clientY } : null;")],
    ),
    "no-focus-expanded-on-leave": (
        TOAST_VIEWPORT,
        [("hover.current = false;\n        updateHovering();", 'hover.current = false;\n        store.set("focused", false);\n        updateHovering();')],
    ),
    "keep-toast-focused-on-exit": (
        TOAST_PARTS,
        [(
            'const focused = tag !== 0 && store.state.toasts.some((toast) => toast.transitionStatus !== "ending");',
            'const focused = tag !== 0 || store.state.focused || !store.state.toasts.some((toast) => toast.transitionStatus !== "ending");',
        )],
    ),
    "toast-regain-resumes-hovered": (
        TOAST_LIFECYCLE,
        [(
            'else if (!store.select("expandedOrOutOfFocus")) {\n                store.resumeTimers();',
            "else {\n                store.resumeTimers();",
        )],
    ),
    "no-hover-close": [
        (
            HOVER_TRIGGER,
            [("        restPoint.current = null;\n        clearPendingOpen(true);", "        restPoint.current = null;\n        clearPendingOpen(true);\n        return;")],
        ),
        (
            HOVER_POPUP,
            [("        const openEvent = store.context.openEvent;\n        if (event.nativeEvent.pointerType === \"touch\" ||", "        const openEvent = store.context.openEvent;\n        if (true ||")],
        ),
    ],
    "no-reset-rest-on-large-move": (
        HOVER_TRIGGER,
        [(
            "(pageX - previous.x) ** 2 + (pageY - previous.y) ** 2 < 2)",
            "(pageX - previous.x) ** 2 + (pageY - previous.y) ** 2 < 1000)",
        )],
    ),
    "wrong-hover-reason": (
        HOVER_TRIGGER,
        [("createChangeEventDetails(REASONS.triggerHover,", "createChangeEventDetails(REASONS.none,")],
    ),
    "no-nearest-restore": (
        FOCUS_MANAGER,
        [(
            "focusNativeOverlayTarget(target ?? eligible[0] ?? popup);",
            "focusNativeOverlayTarget(popup);",
        )],
    ),
}


def build(name, src_path, dst_path):
    control = CONTROLS[name]
    targets = dict(control if isinstance(control, list) else [control])
    matched = set()
    with tarfile.open(src_path, "r:gz") as src, tarfile.open(dst_path, "w:gz") as dst:
        for member in src.getmembers():
            data = src.extractfile(member).read() if member.isfile() else None
            if member.name in targets:
                text = data.decode()
                for old, new in targets[member.name]:
                    if old not in text:
                        raise SystemExit(f"Missing {old!r} in {member.name} for {name}")
                    text = text.replace(old, new, 1)
                data = text.encode()
                member.size = len(data)
                matched.add(member.name)
            dst.addfile(member, io.BytesIO(data) if data is not None else None)
    if matched != set(targets):
        raise SystemExit(f"{set(targets) - matched} not found in {src_path}")


if __name__ == "__main__":
    build(sys.argv[1], sys.argv[2], sys.argv[3])
