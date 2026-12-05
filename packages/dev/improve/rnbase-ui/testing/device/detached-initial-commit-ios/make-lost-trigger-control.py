"""Make a packed control that treats an unresolved initial id as a lost trigger."""

import argparse
import gzip
import io
from pathlib import Path
import shutil
import tarfile

MODULE = "package/dist/native/utils/popups/popupRoot.native.js"
PENDING_GUARD = (b"if (resolvedActiveTriggerIdRef.current === currentActiveTriggerId) {\n"
                 b"                        lostActiveTriggerId = currentActiveTriggerId;\n"
                 b"                    }\n"
                 b"                    else {\n"
                 b"                        resolvedActiveTriggerIdRef.current = null;\n"
                 b"                    }")
PREMATURE_LOSS = b"lostActiveTriggerId = currentActiveTriggerId;"


def make_control(baseline, destination):
    destination.mkdir(parents=True)
    react, = baseline.glob("rnbase-ui-react-*.tgz")
    utils, = baseline.glob("rnbase-ui-utils-*.tgz")
    shutil.copyfile(utils, destination / utils.name)
    changed = []
    with tarfile.open(react) as source, (destination / react.name).open("wb") as output:
        with gzip.GzipFile(filename="", fileobj=output, mode="wb", mtime=0) as compressed:
            with tarfile.open(fileobj=compressed, mode="w") as archive:
                for member in source:
                    data = source.extractfile(member).read() if member.isfile() else None
                    if member.name == MODULE:
                        assert data.count(PENDING_GUARD) == 1
                        data = data.replace(PENDING_GUARD, PREMATURE_LOSS)
                        member.size = len(data)
                        changed.append(member.name)
                    archive.addfile(member, io.BytesIO(data) if data is not None else None)
    assert changed == [MODULE]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("baseline", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    make_control(args.baseline, args.destination)
