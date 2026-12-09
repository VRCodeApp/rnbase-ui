"""Pack a React tarball with one behavior deliberately broken."""
import argparse
import io
import tarfile
from pathlib import Path

NATIVE = "package/dist/native/"
ROOT = NATIVE + "navigation-menu/root/NavigationMenuRoot.native.js"
POPUP = NATIVE + "navigation-menu/popup/NavigationMenuPopup.native.js"
TRIGGER = NATIVE + "navigation-menu/trigger/NavigationMenuTrigger.native.js"

CONTROLS = {
    # Every completed close focuses the last trigger.
    "restore-hover-focus": {ROOT: [(
        "focusNativeOverlayTarget(closeTarget === undefined && popupFocused.current\n"
        "                ? triggers.get(lastOpenValue)\n"
        "                : closeTarget);",
        "focusNativeOverlayTarget(triggers.get(lastOpenValue));")]},
    # One change request reaches onValueChange twice.
    "duplicate-change": {ROOT: [("onValueChange?.(next, eventDetails);",
                                 "onValueChange?.(next, eventDetails);\n        onValueChange?.(next, eventDetails);")]},
    # The trigger ignores its disabled prop.
    "disabled-opens": {TRIGGER: [("disabled = false, nativeButton = true, ...elementProps } = componentProps;",
                                  "disabled: ignoredDisabled, nativeButton = true, ...elementProps } = componentProps;\n"
                                  "    const disabled = false;")]},
    # A blur during a manual exit drops the unmount opt-out.
    "blur-drops-opt-out": {ROOT: [(
        "handledBlurDestination.current = null;\n        const related",
        "handledBlurDestination.current = null;\n        setRetainOnClose(false);\n        const related")]},
    # No focus-out request closes the menu, whichever route raises it.
    "keep-open-on-focus-out": {ROOT: [("onValueChange?.(next, eventDetails);",
                                       "onValueChange?.(next, eventDetails);\n"
                                       "        if (details.reason === REASONS.focusOut) {\n            return;\n        }")]},
    # The popup becomes a focus target of its own, so Tab leaves a lone trigger for it.
    "popup-takes-tab": {POPUP: [("props: [{ id, ...popupFocusProps }, elementProps],",
                                 "props: [{ id, focusable: true, ...popupFocusProps }, elementProps],")]},
    # The open panel is not registered with the Android Tab order.
    "no-tab-registration": {ROOT: [("return registerTab({ triggerTag, popupTag });", "return undefined;")]},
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
