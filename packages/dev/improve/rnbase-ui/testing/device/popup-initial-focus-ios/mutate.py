"""Make a single change to the native module in an extracted candidate pack."""
from pathlib import Path
import sys


MUTATIONS = {
    "include-disabled": (
        "NativeOverlayFocusContext.native.js",
        "props.editable !== false && props.focusable !== false",
        "props.focusable !== false",
    ),
    "ignore-later-focus": (
        "FloatingFocusManager.native.js",
        "!(current && (current !== focused || popup.contains?.(current))) &&",
        "",
    ),
}

stage, mutation = sys.argv[1:]
module, old, new = MUTATIONS[mutation]
path = Path(stage, "node_modules/@rnbase-ui/react/dist/native/utils/popups/focus", module)
source = path.read_text()
assert source.count(old) == 1, (path, mutation)
path.write_text(source.replace(old, new))
