"""Repack only the OTP root's external-value focus redirect."""

import argparse
import io
from pathlib import Path
import shutil
import tarfile

MEMBER = "package/dist/native/otp-field/root/OTPFieldRoot.native.js"
REDIRECT = b"if (focusedElement &&\n            inputRefs.current.indexOf(focusedElement) > value.length)"


def omit_redirect(source):
    assert source.count(REDIRECT) == 1
    return source.replace(REDIRECT, b"if (false)")


def repack(archives, output):
    output.mkdir(parents=True, exist_ok=True)
    react, = archives.glob("rnbase-ui-react-*.tgz")
    utils, = archives.glob("rnbase-ui-utils-*.tgz")
    with tarfile.open(react) as source, tarfile.open(output / react.name, "w:gz") as target:
        for item in source:
            data = source.extractfile(item).read() if item.isfile() else None
            if item.name == MEMBER:
                data = omit_redirect(data)
                item.size = len(data)
            target.addfile(item, io.BytesIO(data) if data is not None else None)
    shutil.copyfile(utils, output / utils.name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archives", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    repack(args.archives, args.output)
