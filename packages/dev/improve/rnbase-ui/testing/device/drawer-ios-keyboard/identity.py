"""Match the running bundle's sources to the staged fixture and public archives."""

import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import tarfile
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit, urlunsplit
from urllib.request import urlopen

from capture import logs, read_json, write_json


UPSTREAM = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
ORIGINAL = "packages/react/src/drawer/virtual-keyboard-provider/DrawerVirtualKeyboardProvider.test.tsx"
DRAWER = "react/dist/native/drawer/"
REQUIRED = {
    "react/dist/native/@exports/drawer/index.js",
    "react/dist/native/@exports/host/index.js",
    DRAWER + "content/DrawerContent.native.js",
    DRAWER + "content/NativeDrawerKeyboardScrollView.native.js",
    DRAWER + "content/useNativeDrawerKeyboardScroll.native.js",
    DRAWER + "virtual-keyboard-provider/DrawerVirtualKeyboardProvider.native.js",
    DRAWER + "virtual-keyboard-provider/nativeDrawerKeyboardScope.native.js",
    "utils/dist/native/useAnimationFrame.native.js",
}


def digest(content):
    return sha256(content).hexdigest()


def sources(source_map):
    yield from zip(source_map.get("sources", ()), source_map.get("sourcesContent", ()), strict=True)
    for section in source_map.get("sections", ()):
        yield from sources(section["map"])


def fetch(url):
    with urlopen(url, timeout=45) as response:
        return response.read()


def match(run, source, fixture_name="drawer-ios-keyboard-fixture.jsx"):
    runtime = [row for row in logs(run) if row["kind"] == "runtime"][-1]
    assert runtime["fabric"], runtime
    bundle = urlsplit(runtime["bundleURL"])
    metro = read_json(run / "metro.json")
    assert bundle.hostname in {"127.0.0.1", "localhost"} and bundle.port == metro["port"], bundle
    assert bundle.path.endswith(".bundle"), bundle
    query = {**dict(parse_qsl(bundle.query)), "excludeSource": "false"}
    map_url = urlunsplit(bundle._replace(
        path=bundle.path.removesuffix(".bundle") + ".map", query=urlencode(query),
    ))
    source_map = fetch(map_url)
    bundled = {unquote(path): body.encode() for path, body in sources(json.loads(source_map))
               if body is not None}
    fixture, = [body for path, body in bundled.items() if path.endswith("/App.jsx")]
    app = run / "app"
    checked_in = Path(__file__).resolve().parents[2] / "native-conformance" / fixture_name
    assert fixture == (app / "App.jsx").read_bytes() == checked_in.read_bytes()
    archives, matched = {}, {}
    for package in ("react", "utils"):
        archive = run / "pack" / f"rnbase-ui-{package}-0.1.0.tgz"
        prefix = f"/node_modules/@rnbase-ui/{package}/"
        loaded = {path.split(prefix, 1)[1]: content for path, content in bundled.items()
                  if prefix in path}
        root = app / "node_modules" / "@rnbase-ui" / package
        with tarfile.open(archive) as packed:
            for member in packed.getmembers():
                relative = member.name.removeprefix("package/")
                if not member.isfile() or relative not in loaded:
                    continue
                content = packed.extractfile(member).read()
                assert relative.startswith("dist/native/"), relative
                assert content == loaded[relative] == (root / relative).read_bytes(), relative
                matched[f"{package}/{relative}"] = digest(content)
        assert len(loaded) == sum(name.startswith(f"{package}/") for name in matched), package
        archives[package] = digest(archive.read_bytes())
    assert REQUIRED <= matched.keys(), REQUIRED - matched.keys()

    original = subprocess.check_output(
        ["git", "-C", "repos/com/github/mui/base-ui", "show", f"{UPSTREAM}:{ORIGINAL}"],
    )
    return {
        "source": source,
        "upstream": {"commit": UPSTREAM, "file": ORIGINAL, "sha256": digest(original)},
        "reactNative": read_json(app / "node_modules/react-native/package.json")["version"],
        "fabric": runtime["fabric"],
        "bundleURL": bundle.geturl(),
        "bundleSha256": digest(fetch(bundle.geturl())),
        "sourceMapSha256": digest(source_map),
        "fixtureSha256": digest(fixture),
        "archiveSha256": archives,
        "matchedModules": dict(Counter(name.split("/", 1)[0] for name in matched)),
        "moduleSha256": {name: matched[name] for name in sorted(REQUIRED)},
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("run", type=Path)
    parser.add_argument("source")
    args = parser.parse_args()
    write_json(args.run / "identity.json", match(args.run.resolve(), args.source))
