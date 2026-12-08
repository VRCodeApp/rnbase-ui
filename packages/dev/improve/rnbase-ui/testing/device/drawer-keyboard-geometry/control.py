#!/usr/bin/env python3
"""Build a deliberately broken @rnbase-ui/react tarball.  control.py NAME SOURCE.tgz OUT.tgz"""

import importlib.util
import pathlib
import sys

spec = importlib.util.spec_from_file_location(
    "dialog_toast_control", pathlib.Path(__file__).parent.parent / "dialog-toast" / "control.py"
)
shared = importlib.util.module_from_spec(spec)
spec.loader.exec_module(shared)

HOOK = shared.NATIVE + "drawer/content/useNativeDrawerKeyboardScroll.native.js"
shared.CONTROLS.clear()
# Alignment waits for two matching samples with no limit.
shared.CONTROLS["wait-until-settled"] = (HOOK, [("if (layout && layout.remaining > 1) {", "if (layout) {")])
# A landscape window is taken to be a keyboard covering its lower half.
shared.CONTROLS["rotation-is-keyboard"] = (
    HOOK,
    [
        ("import { Keyboard, Platform, TextInput }", "import { Dimensions, Keyboard, Platform, TextInput }"),
        (
            "const ime = keyboard.current;",
            'const win = Dimensions.get("window");\n'
            "        const ime = keyboard.current ?? (win.width > win.height\n"
            "            ? { screenX: 0, screenY: win.height / 2, width: win.width, height: win.height / 2 }\n"
            "            : undefined);",
        ),
    ],
)

if __name__ == "__main__":
    shared.build(*sys.argv[1:4])
