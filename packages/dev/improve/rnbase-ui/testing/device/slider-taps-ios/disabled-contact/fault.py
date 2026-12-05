"""Create a one-member archive that lets retained finger movement through disable."""

import argparse
import io
from pathlib import Path
import shutil
import tarfile

MEMBER = "package/dist/native/slider/control/SliderControl.native.js"
REPLACEMENTS = (
    ("    React.useEffect(() => {\n        if (root.disabled)\n            finish();\n"
     "        return () => finish();\n    }, [root.disabled, finish]);",
     "    React.useEffect(() => () => finish(), [finish]);"),
    ("        if (root.disabled || gesture.index < 0",
     "        const heldFinger = gesture.input.type === 'responder' ||"
     " gesture.input.event.pointerType === 'touch';\n"
     "        const allowedWhileDisabled = root.disabled && heldFinger;\n"
     "        if ((root.disabled && !allowedWhileDisabled) || gesture.index < 0"),
    ("        if (travel <= 0 || thumb?.disabled)",
     "        if (travel <= 0 || (thumb?.disabled && !allowedWhileDisabled))"),
    ("            nextValues.some((value, index) => thumbs.get(index)?.disabled && value !== gesture.previous[index]))",
     "            (!allowedWhileDisabled && nextValues.some("
     "(value, index) => thumbs.get(index)?.disabled && value !== gesture.previous[index])))"),
    ("            if (!root.disabled && !isNativeEventPrevented(event) && Number.isFinite(coordinate))",
     "            if ((!root.disabled || pointer.pointerType === 'touch') && "
     "!isNativeEventPrevented(event) && Number.isFinite(coordinate))"),
    ('            if (gesture?.input.type !== "responder" || root.disabled || isNativeEventPrevented(event))',
     '            if (gesture?.input.type !== "responder" || isNativeEventPrevented(event))'),
)


def with_fault(content):
    updated = content.decode()
    for original, altered in REPLACEMENTS:
        assert updated.count(original) == 1, original
        updated = updated.replace(original, altered)
    return updated.encode()


def repack(archives, output):
    output.mkdir(parents=True, exist_ok=True)
    react, = archives.glob("rnbase-ui-react-*.tgz")
    utils, = archives.glob("rnbase-ui-utils-*.tgz")
    with tarfile.open(react) as source, tarfile.open(output / react.name, "w:gz") as target:
        for item in source:
            content = source.extractfile(item).read() if item.isfile() else None
            if item.name == MEMBER:
                content = with_fault(content)
                item.size = len(content)
            target.addfile(item, io.BytesIO(content) if content is not None else None)
    shutil.copyfile(utils, output / utils.name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archives", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    repack(args.archives, args.output)
