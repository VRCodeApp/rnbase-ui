"""Repack only the Drawer keyboard scheduler's absent-owner cleanup."""

import argparse
import gzip
import io
from pathlib import Path
import shutil
import tarfile

MEMBER = "package/dist/native/drawer/content/useNativeDrawerKeyboardScroll.native.js"
CLEANUP = b"""if (!scroll || !container || !field || !ime || !inner?.contains?.(field)) {
            setSlack(0);"""
STALE = CLEANUP.replace(b"setSlack(0);", b"if (field) setSlack(0);")


def contents(archive):
    with tarfile.open(archive) as source:
        return {item.name: source.extractfile(item).read() for item in source if item.isfile()}


def repack(archives, output):
    output.mkdir(parents=True, exist_ok=True)
    react, = archives.glob("rnbase-ui-react-*.tgz")
    utils, = archives.glob("rnbase-ui-utils-*.tgz")
    fault = output / react.name
    with tarfile.open(react) as source, fault.open("xb") as raw:
        with gzip.GzipFile(fileobj=raw, filename="", mode="wb", mtime=0) as compressed:
            with tarfile.open(fileobj=compressed, mode="w") as target:
                for item in source:
                    data = source.extractfile(item).read() if item.isfile() else None
                    if item.name == MEMBER:
                        assert data.count(CLEANUP) == 1
                        data = data.replace(CLEANUP, STALE)
                        item.size = len(data)
                    target.addfile(item, io.BytesIO(data) if data is not None else None)
    original, mutated = contents(react), contents(fault)
    assert original.keys() == mutated.keys()
    assert [member for member in original if original[member] != mutated[member]] == [MEMBER]
    shutil.copyfile(utils, output / utils.name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archives", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    repack(args.archives, args.output)
