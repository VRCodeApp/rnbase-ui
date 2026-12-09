#!/usr/bin/env python3
"""Assemble dialog-toast.json from the recorded replay and its controls.

receipt.py scratch-dir android-fingerprint commit > dialog-toast.json

scratch-dir holds dt.json and modules-dt.json, dt-<control>.json and modules-dt-<control>.json for
each control, and app/ and injector/contact.jar. Every replayed case must pass, and every control
must fail every case it names.
"""

import hashlib
import json
import pathlib
import sys

from verify import check

# control name -> (what is broken, case-key prefixes it must fail)
CONTROLS = {
    "focusable-backdrop": ("InternalBackdrop.native.js drops focusable={false}", ("modal-tab-plain",)),
    "java-stock-traversal": (
        "The Android keyboard sources are those from before the modal Tab trap",
        ("modal-tab-single", "modal-tab-from-menu"),
    ),
    "no-initial-focus": ("FloatingFocusManager.native.js never runs initial focus", ("dialog-contents-initial",)),
    "no-dialog-trap": (
        "DialogPortal.native.js never arms the trap-focus keyboard mode",
        ("dialog-contents-trap", "dialog-scroll-trap"),
    ),
    "no-return-focus": (
        "FloatingFocusManager.native.js never restores focus when a Dialog closes",
        ("dialog-return-", "dialog-confirm-return"),
    ),
    "return-default-popover": (
        "A Dialog with no opener falls back to the trigger of the popup that last returned focus",
        ("dialog-no-default-popover-return",),
    ),
    "no-drag-suppress": ("The backdrop dismisses on any pointer release over it", ("dialog-drag-outside-",)),
    "no-removal-restore": ("DialogPopup.native.js skips removal recovery", ("dialog-remove-",)),
    "leak-nonmodal-focus": (
        "Focus inside a non-modal popup is shared and becomes a later Dialog's return target",
        ("dialog-no-nonmodal-leak",),
    ),
    "ignore-final-focus-false": (
        "FloatingFocusManager.native.js treats finalFocus={false} as the default",
        ("dialog-final-false-",),
    ),
    "topmost-is-oldest": (
        "NativeOverlayLayer.native.js gives Escape to the oldest open layer",
        ("dialog-sibling-remount", "dialog-popover-after-nested"),
    ),
    "restart-full-timeout": (
        "toast/store.native.js restarts the full timeout on resume",
        ("toast-window-resume",),
    ),
    "java-f6-keeps-focus": (
        "RnbaseToastKeyboard.java does not clear focus when F6 was entered from nowhere",
        ("toast-f6-nowhere",),
    ),
    "no-toast-handoff": (
        "ToastNativeParts.native.js hands no focus on when a focused toast closes",
        ("toast-index-key-focus",),
    ),
    "ending-toast-takes-focus": (
        "An ending toast stays eligible to be the first one Tab enters",
        ("toast-skip-exiting",),
    ),
    "java-tab-keeps-viewport": (
        "RnbaseToastKeyboard.java does not return to the origin when no toast takes Tab",
        ("toast-limit-zero-return",),
    ),
    "toast-portal-inline": ("ToastPortal.native.js renders its children inline", ("toast-portal-escape",)),
    "no-toast-window-lifecycle": (
        "ToastNativeLifecycle.native.js ignores window blur",
        ("toast-hover-blur-leave", "toast-viewport-blur-window"),
    ),
    "toast-focus-ignored": (
        "ToastNativeLifecycle.native.js ignores window focus",
        ("toast-blur-focus-timer",),
    ),
    "java-no-origin-restore": (
        "RnbaseToastKeyboard.java never refocuses the origin of a Toast visit",
        ("toast-close-all-return", "toast-onclose-replacement"),
    ),
}


TOAST_SWIPE_CONTROLS = {
    "no-toast-swipe-ignore": (
        "ToastNativeParts.native.js ignores data-base-ui-swipe-ignore",
        ("toast-swipe-ignore",),
    ),
}

FLOATING_CONTROLS = {
    "unstable-popup-trigger": (
        "NativeHardwareKeyScope.native.js remounts popup triggers while a modal is open",
        ("floating-last-connected",),
    ),
    "no-dialog-focus-scope": (
        "DialogPopup.native.js moves a programmatic modal Dialog's initial focus without the focus scope",
        ("floating-last-connected",),
    ),
    "no-escape-dismiss": (
        "useDismiss.native.js ignores Escape dismissal",
        ("floating-hover-no-reopen",),
    ),

    "no-any-return-focus": (
        "FloatingFocusManager.native.js never restores focus on close",
        ("floating-hover-esc-return",),
    ),
    "no-nearest-restore": (
        "FloatingFocusManager.native.js restores a removed focused control to the popup, not the nearest tabbable control",
        ("floating-restore-removed",),
    ),
    "no-use-focus-blur": (
        "useFocus.native.js does not cancel its pending focus open on window blur",
        ("floating-use-focus-17",),
    ),
    "no-hover-close": (
        "useHoverTriggerInteraction.native.js and useHoverPopupInteraction.native.js never close on pointer leave",
        ("floating-use-hover-365",),
    ),
    "wrong-hover-reason": (
        "useHoverTriggerInteraction.native.js reports a hover close with reason none",
        ("floating-use-hover-541",),
    ),

    "no-reset-rest-on-large-move": (
        "useHoverTriggerInteraction.native.js keeps the rest timer through a large pointer move",
        ("floating-use-hover-475",),
    ),
    "reset-rest-on-move": (
        "useHoverTriggerInteraction.native.js resets the rest timer on minor pointer movement",
        ("floating-use-hover-512",),
    ),

}

TOAST_EXTRA_CONTROLS = {
    "allow-secondary-toast-swipe": (
        "useToastSwipe.native.js treats secondary mouse buttons like primary",
        ("toast-secondary-swipe",),
    ),
    "no-focus-expanded-on-leave": (
        "ToastViewport.native.js clears focused state on pointer leave",
        ("toast-hover-leave-focused",),
    ),
    "keep-toast-focused-on-exit": (
        "ToastNativeParts.native.js keeps focused true when viewport keyboard focus leaves",
        ("toast-onfocus-redirect", "toast-onfocus-closes-last", "toast-tab-disabled-origin"),
    ),
    "toast-regain-resumes-hovered": (
        "ToastNativeLifecycle.native.js resumes timers on window focus regain even while hovered",
        ("toast-hover-window-regain",),
    ),
    "no-toast-handoff": (
        "ToastNativeParts.native.js hands no focus on when a focused toast closes",
        ("toast-escape-limited-next", "toast-escape-onclose-closes", "toast-escape-onclose-adds"),
    ),
}


def load(path):
    return json.loads(path.read_text())


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def failure(key, record):
    try:
        check(key, record)
    except (AssertionError, KeyError, IndexError, StopIteration) as error:
        return str(error)[:400] or type(error).__name__
    return None


def observed(key, record):
    if "error" in record:
        return {"passed": False, "error": record["error"]}
    failed = failure(key, record)
    return {
        "upstream": f"{record['file']}:{record['line']}",
        "scene": record["scene"],
        "inputs": record["inputs"],
        "marks": {
            m["name"]: ({"focused": m["focused"], "present": m["present"]} if "present" in m else m["focused"])
            for m in record["marks"]
        },
        "events": [{k: v for k, v in e.items() if k not in ("scene", "t")} for e in record["events"]],
        "passed": failed is None,
        **({"failure": failed} if failed else {}),
    }


def assemble(scratch, fingerprint, commit, main_name, mod_name, rec_prefix, control_map):
    cases = {key: observed(key, r) for key, r in load(scratch / main_name).items()}
    broken_main = [key for key, case in cases.items() if not case["passed"]]
    assert not broken_main, f"Replays failed: {broken_main}"
    controls = {}
    for name, (change, prefixes) in control_map.items():
        broken = {k: observed(k, r) for k, r in load(scratch / f"{rec_prefix}-{name}.json").items()}
        for prefix in prefixes:
            matched = [k for k in cases if k.startswith(prefix)]
            assert matched, prefix
            for key in matched:
                case = broken[key]
                assert not case["passed"] and "error" not in case, f"{name} did not fail {key}: {case}"
        controls[name] = {
            "change": change,
            "tarballs": load(scratch / f"modules-{rec_prefix}-{name}.json")["tarballs"],
            "cases": broken,
        }
    uncontrolled = [
        key for key in cases
        if not any(key.startswith(p) for _, prefixes in control_map.values() for p in prefixes)
    ]
    assert not uncontrolled, f"Cases without a control: {uncontrolled}"
    json.dump({
        "upstreamCommit": "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601",
        "packageCommit": commit,
        "environment": {
            "android": {
                "device": "Android API 36 emulator",
                "fingerprint": fingerprint,
                "reactNative": "0.88.1",
                "fabric": True,
                "injectorSha256": digest(scratch / "injector/contact.jar"),
                "fixtureSha256": digest(scratch / "app/App.jsx"),
            },
        },
        "android": {"modules": load(scratch / mod_name), "cases": cases},
        "controls": controls,
    }, sys.stdout, indent=1)
    print()


def main():
    args = sys.argv[1:]
    mode = "default"
    if args and args[0] in ("--toast-swipe", "--floating", "--toast-extra"):
        mode = args[0]
        args = args[1:]
    scratch, fingerprint, commit = pathlib.Path(args[0]), args[1], args[2]
    if mode == "--toast-swipe":
        assemble(
            scratch,
            fingerprint,
            commit,
            "dt-toast-swipe.json",
            "modules-dt-toast-swipe.json",
            "dt-ctl",
            TOAST_SWIPE_CONTROLS,
        )
    elif mode == "--floating":
        assemble(
            scratch,
            fingerprint,
            commit,
            "dt-floating.json",
            "modules-dt-floating.json",
            "dt-flt",
            FLOATING_CONTROLS,
        )
    elif mode == "--toast-extra":
        assemble(
            scratch,
            fingerprint,
            commit,
            "dt-toast-extra.json",
            "modules-dt-toast-extra.json",
            "dt-te",
            TOAST_EXTRA_CONTROLS,
        )
    else:
        assemble(scratch, fingerprint, commit, "dt.json", "modules-dt.json", "dt", CONTROLS)


if __name__ == "__main__":
    main()
