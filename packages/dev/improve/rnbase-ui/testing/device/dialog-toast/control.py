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
TOAST_LIFECYCLE = NATIVE + "toast/provider/ToastNativeLifecycle.native.js"
TOAST_ROOT = NATIVE + "toast/root/ToastRoot.native.js"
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
