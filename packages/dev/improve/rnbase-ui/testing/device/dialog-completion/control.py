#!/usr/bin/env python3
"""Build a deliberately broken @rnbase-ui/react tarball.  control.py NAME SOURCE.tgz OUT.tgz

The tarball helper is the one in ../dialog-toast/control.py.
"""

import importlib.util
import pathlib
import sys

spec = importlib.util.spec_from_file_location(
    "dialog_toast_control", pathlib.Path(__file__).parent.parent / "dialog-toast" / "control.py"
)
shared = importlib.util.module_from_spec(spec)
spec.loader.exec_module(shared)

# Opening reports completion without waiting for the enter animation the popup registered.
shared.CONTROLS["ignore-enter-animation"] = (
    shared.NATIVE + "internals/useNativeAnimation.native.js",
    [("useOpenChangeComplete({ enabled: registered == null,", "useOpenChangeComplete({ enabled: true,")],
)

# The popup dismisses when a contact that started inside it is released below it.
shared.CONTROLS["release-outside-dismisses"] = (
    shared.NATIVE + "dialog/popup/DialogPopup.native.js",
    [
        (
            "import * as React from 'react';",
            "import * as React from 'react';\n"
            "import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';",
        ),
        (
            "onTouchStart: restoreAfterRemoval,",
            "onTouchStart: restoreAfterRemoval,\n"
            "                onTouchEnd(event) {\n"
            "                    if (event.nativeEvent.pageY > 500) {\n"
            "                        store.setOpen(false, createChangeEventDetails('outside-press', event.nativeEvent));\n"
            "                    }\n"
            "                },",
        ),
    ],
)

if __name__ == "__main__":
    shared.build(*sys.argv[1:4])
