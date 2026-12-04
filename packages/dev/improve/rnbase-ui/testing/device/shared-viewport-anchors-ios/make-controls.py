"""Build matched archive controls for left placement, resize and logical direction."""
import gzip
import io
from pathlib import Path
import shutil
import sys
import tarfile


MODULE = "package/dist/native/internals/useNativeAnchoredLayout.native.js"
SIZE_UPDATE = b"        setFloating({ ...emptyRect, width: nextWidth, height: nextHeight });"
CONTROLS = {
    "shifted-side": (
        b"left: result.x - (origin?.x ?? 0),",
        b'left: result.x - (origin?.x ?? 0) + (resolvedSide === "left" ? 9 : 0),',
    ),
    "stale-size": (
        SIZE_UPDATE,
        b"        if (nextWidth !== 116 || nextHeight !== 64) {\n" + b"    " + SIZE_UPDATE + b"\n        }",
    ),
    "ignore-direction": (
        b'const rtl = useDirection() === "rtl";',
        b"useDirection();\n    const rtl = false;",
    ),
}


def make_controls(archives, output):
    react, = archives.glob("rnbase-ui-react-*.tgz")
    utils, = archives.glob("rnbase-ui-utils-*.tgz")
    for mode, (original, replacement) in CONTROLS.items():
        destination = output / mode / "archives"
        destination.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(utils, destination / utils.name)
        with (destination / react.name).open("wb") as output_file, \
                gzip.GzipFile(filename="", fileobj=output_file, mode="wb", mtime=0) as compressed, \
                tarfile.open(react) as source, tarfile.open(fileobj=compressed, mode="w") as altered:
            changed = 0
            for member in source:
                contents = source.extractfile(member) if member.isfile() else None
                if member.name == MODULE:
                    data = contents.read()
                    assert data.count(original) == 1, mode
                    data = data.replace(original, replacement)
                    member.size = len(data)
                    contents = io.BytesIO(data)
                    changed += 1
                altered.addfile(member, contents)
            assert changed == 1, mode


if __name__ == "__main__":
    make_controls(*(Path(value).resolve() for value in sys.argv[1:]))
