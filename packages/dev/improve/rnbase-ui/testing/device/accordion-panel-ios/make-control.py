"""Break only the AccordionPanel exit hold, keeping the same consumer and motion."""
import gzip
import io
from pathlib import Path
import shutil
import sys
import tarfile


MODULE = "package/dist/native/accordion/panel/AccordionPanel.native.js"
ORIGINAL = b"    useNativePanelExit(onExit, exitVisible, retainExit, panelHost);"
BROKEN = b"""    const bypassExitHold = React.useCallback(() => () => {}, []);
    useNativePanelExit(onExit, exitVisible, bypassExitHold, panelHost);"""


def make_control(archives, destination):
    react, = archives.glob("rnbase-ui-react-*.tgz")
    utils, = archives.glob("rnbase-ui-utils-*.tgz")
    destination.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(utils, destination / utils.name)
    with (destination / react.name).open("wb") as output, \
            gzip.GzipFile(filename="", fileobj=output, mode="wb", mtime=0) as compressed, \
            tarfile.open(react) as source, tarfile.open(fileobj=compressed, mode="w") as altered:
        changed = 0
        for member in source:
            contents = source.extractfile(member) if member.isfile() else None
            if member.name == MODULE:
                data = contents.read()
                assert data.count(ORIGINAL) == 1
                data = data.replace(ORIGINAL, BROKEN)
                member.size = len(data)
                contents = io.BytesIO(data)
                changed += 1
            altered.addfile(member, contents)
        assert changed == 1


if __name__ == "__main__":
    make_control(*(Path(value).resolve() for value in sys.argv[1:]))
