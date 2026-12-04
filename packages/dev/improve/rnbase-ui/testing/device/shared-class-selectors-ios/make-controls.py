"""Create stale and missing registration controls from the same two archives."""
import io
from pathlib import Path
import shutil
import sys
import tarfile


def make_controls(archives, output):
    react, = archives.glob("rnbase-ui-react-*.tgz")
    utils, = archives.glob("rnbase-ui-utils-*.tgz")
    registration = b"hostSelectors.set(host, { tag, attributes });"
    replacements = {
        "stale": b"if (!hostSelectors.has(host)) " + registration,
        "unregistered": b"void host; void tag; void attributes;",
    }
    for mode, replacement in replacements.items():
        destination = output / mode / "archives"
        destination.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(react, destination / react.name)
        with tarfile.open(utils) as original, tarfile.open(destination / utils.name, "w:gz") as altered:
            count = 0
            for member in original:
                source = original.extractfile(member) if member.isfile() else None
                if member.name == "package/dist/native/native/closest.native.js":
                    contents = source.read()
                    assert contents.count(registration) == 1
                    contents = contents.replace(registration, replacement)
                    member.size = len(contents)
                    source = io.BytesIO(contents)
                    count += 1
                altered.addfile(member, source)
            assert count == 1


if __name__ == "__main__":
    make_controls(*(Path(value).resolve() for value in sys.argv[1:]))
