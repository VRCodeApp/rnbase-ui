"""Make independently discriminating archives from one packed baseline."""
import gzip
import io
from pathlib import Path
import shutil
import sys
import tarfile


HOOK = "package/dist/native/utils/popups/viewport/useNativePopupViewport.native.js"
CONTROLS = {
    "geometry": (
        b'...(anchorRight ? { right: 0 } : { left: 0 })',
        b'...(anchorRight ? { right: 9 } : { left: 9 })',
    ),
    "interruption": (
        b"""            if (live) {
                setViewport((state) => state.animation === animation ? { ...state, animation: null } : state);
            }""",
        b"            setViewport((state) => ({ ...state, animation: null }));",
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
                if member.name == HOOK:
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
