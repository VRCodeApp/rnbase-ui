"""Derive a one-module archive that leaves the external-editor trigger exposed to AX."""

import argparse
import gzip
import io
from pathlib import Path
import shutil
import tarfile

MODULE = "package/dist/native/combobox/trigger/ComboboxTrigger.native.js"
HIDE = b"'aria-hidden': open && inputElement != null && !inputInsidePopup ? true : undefined,"
EXPOSE = b"'aria-hidden': undefined,"


def make_control(source, destination):
    destination.mkdir(parents=True)
    react, = source.glob("rnbase-ui-react-*.tgz")
    utils, = source.glob("rnbase-ui-utils-*.tgz")
    shutil.copyfile(utils, destination / utils.name)
    changed = []
    with tarfile.open(react) as baseline, (destination / react.name).open("wb") as output:
        with gzip.GzipFile(filename="", fileobj=output, mode="wb", mtime=0) as packed:
            with tarfile.open(fileobj=packed, mode="w") as archive:
                for member in baseline:
                    data = baseline.extractfile(member).read() if member.isfile() else None
                    if member.name == MODULE:
                        assert data.count(HIDE) == 1
                        data = data.replace(HIDE, EXPOSE)
                        member.size = len(data)
                        changed.append(member.name)
                    archive.addfile(member, io.BytesIO(data) if data is not None else None)
    assert changed == [MODULE]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    make_control(args.source, args.destination)
