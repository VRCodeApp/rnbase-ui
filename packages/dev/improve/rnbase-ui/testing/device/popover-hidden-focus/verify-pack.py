"""Check the fixture and every resolved package module against the Android Metro map."""

import hashlib
import json
import sys
import tarfile
from pathlib import Path


def digest(data):
    return hashlib.sha256(data).hexdigest()


def sources(source_map):
    if "sections" in source_map:
        for section in source_map["sections"]:
            yield from sources(section["map"])
    else:
        yield from zip(source_map["sources"], source_map["sourcesContent"], strict=True)


lane = Path(sys.argv[1]).resolve()
app = lane / "app"
source_map = dict(sources(json.loads((lane / "index.map").read_text())))
fixture = Path(__file__).with_name("App.tsx.template").read_bytes()
assert fixture == (app / "App.tsx").read_bytes() == source_map[str(app / "App.tsx")].encode()

resolved = {
    row["path"]: row["sha256"]
    for row in map(json.loads, (app / "resolution.ndjson").read_text().splitlines())
    if row["platform"] == "android"
}
assert resolved
prefix = "node_modules/@rnbase-ui/"
assert set(resolved) == {path.removeprefix(str(app) + "/") for path in source_map
                        if path.startswith(str(app / prefix) + "/")}

archives = {}
for package in ("react", "utils"):
    archive = lane / "packs" / f"{package}.tgz"
    archives[package] = digest(archive.read_bytes())
    module_prefix = f"{prefix}{package}/"
    with tarfile.open(archive) as packed:
        for path, expected in resolved.items():
            if not path.startswith(module_prefix):
                continue
            data = packed.extractfile("package/" + path.removeprefix(module_prefix)).read()
            staged = app / path
            assert data == staged.read_bytes() == source_map[str(staged)].encode(), path
            assert digest(data) == expected, path

important = (
    "@exports/popover/index.js",
    "PopoverPopup.native.js",
    "PopoverRoot.native.js",
    "FloatingFocusManager.native.js",
    "NativeOverlayFocusContext.native.js",
    "rn-host.native.js",
)
modules = {path.removeprefix(prefix): sha for path, sha in resolved.items()
           if path.endswith(important)}
assert len(modules) == len(important), modules
print(json.dumps({
    "sourceCommit": (lane / "source.txt").read_text().strip(),
    "archives": archives,
    "fixtureSha256": digest(fixture),
    "checkedNativeModules": len(resolved),
    "modules": modules,
}, indent=2))
