"""Repack one portal member without touch ownership on same-owner nested slots."""

import argparse
import io
from pathlib import Path
import shutil
import tarfile

MEMBER = "package/dist/native/utils/popups/portal/FloatingPortal.native.js"


def mute_nested_touch(content):
    source = content.decode()
    for phase in ("Start", "Move", "End"):
        original = f"onTouch{phase}: store\n"
        assert source.count(original) == 1, original
        source = source.replace(original, f"onTouch{phase}: store && parent.store !== store\n")
    return source.encode()


def repack(archives, destination):
    destination.mkdir(parents=True, exist_ok=True)
    react, = archives.glob("rnbase-ui-react-*.tgz")
    utils, = archives.glob("rnbase-ui-utils-*.tgz")
    with tarfile.open(react) as source, tarfile.open(destination / react.name, "w:gz") as target:
        for item in source:
            data = source.extractfile(item).read() if item.isfile() else None
            if item.name == MEMBER:
                data = mute_nested_touch(data)
                item.size = len(data)
            target.addfile(item, io.BytesIO(data) if data is not None else None)
    shutil.copyfile(utils, destination / utils.name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archives", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    repack(args.archives, args.destination)
