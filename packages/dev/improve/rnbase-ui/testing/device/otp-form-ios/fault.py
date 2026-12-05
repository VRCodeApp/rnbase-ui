"""Repack the Form with its first-invalid focus request removed."""

import argparse
import hashlib
import io
from pathlib import Path
import shutil
import tarfile

MEMBER = "package/dist/native/form/useNativeFormSubmit.native.js"
FOCUS = b"        if (!focusNativeHardwareMenuTarget(firstControl))\n            firstControl.focus?.();\n"


def hashes(archive):
    with tarfile.open(archive) as source:
        return {item.name: hashlib.sha256(source.extractfile(item).read()).hexdigest()
                for item in source if item.isfile()}


def repack(archives, output):
    output.mkdir(parents=True, exist_ok=True)
    react, = archives.glob("rnbase-ui-react-*.tgz")
    utils, = archives.glob("rnbase-ui-utils-*.tgz")
    fault = output / react.name
    with tarfile.open(react) as source, tarfile.open(fault, "w:gz") as target:
        for item in source:
            data = source.extractfile(item).read() if item.isfile() else None
            if item.name == MEMBER:
                assert data.count(FOCUS) == 1
                data = data.replace(FOCUS, b"")
                item.size = len(data)
            target.addfile(item, io.BytesIO(data) if data is not None else None)
    original, mutated = hashes(react), hashes(fault)
    assert original.keys() == mutated.keys()
    assert [name for name in original if original[name] != mutated[name]] == [MEMBER]
    shutil.copyfile(utils, output / utils.name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archives", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    repack(args.archives, args.output)
