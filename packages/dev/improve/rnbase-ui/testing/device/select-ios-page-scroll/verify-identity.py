import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tarfile
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit
from urllib.request import urlopen


def git(*args):
    return subprocess.check_output(["git", *args])


def sha(data):
    return hashlib.sha256(data).hexdigest()


def sources(source_map):
    if "sections" in source_map:
        for section in source_map["sections"]:
            yield from sources(section["map"])
    else:
        yield from zip(source_map["sources"], source_map["sourcesContent"], strict=True)


def read_url(url):
    with urlopen(url, timeout=60) as response:
        return response.read()


DECLARATIONS = {
    "select": {
        2344: "applies scroll lock when a touch-opened popup covers the viewport width",
        2369: "does not apply scroll lock when a touch-opened popup is narrower than the viewport",
    },
    "combobox": {
        5195: "applies scroll lock when a touch-opened popup covers the viewport width",
        5224: "does not apply scroll lock when a touch-opened popup is narrower than the viewport",
    },
    "menu": {
        2367: "should apply scroll lock when a touch-opened popup $name covers the viewport width",
        2400: "should not apply scroll lock when a touch-opened popup $name is narrower than the viewport",
    },
    "popover": {
        2550: "applies scroll lock when a touch-opened popup $name covers the viewport width",
        2585: "does not apply scroll lock when a touch-opened popup $name is narrower than the viewport",
    },
}


def verify_package(package, archives, app, mapped, component, additional_exports=("host",)):
    archive_path, = archives.glob(f"rnbase-ui-{package}-*.tgz")
    package_path = app / "node_modules/@rnbase-ui" / package
    prefix = f"node_modules/@rnbase-ui/{package}/"
    with tarfile.open(archive_path) as archive:
        members = {
            member.name.removeprefix("package/"): member
            for member in archive if member.isfile()
        }
        assert set(members) == {
            file.relative_to(package_path).as_posix()
            for file in package_path.rglob("*") if file.is_file()
        }
        for name, member in members.items():
            assert (package_path / name).read_bytes() == archive.extractfile(member).read(), name

    matched = {}
    for origin, contents in mapped:
        if prefix in origin:
            name = origin.split(prefix, 1)[1]
            assert name.startswith("dist/native/") and name in members, name
            assert contents.encode() == (package_path / name).read_bytes(), name
            matched[name] = sha(contents.encode())
    assert matched, package

    resolver = {}
    for line in (app / "resolution.ndjson").read_text().splitlines():
        item = json.loads(line)
        if item["name"].startswith(f"@rnbase-ui/{package}/"):
            assert item["platform"] == "ios"
            path = Path(item["path"]).resolve().relative_to(package_path.resolve()).as_posix()
            assert path in matched, path
            resolver[item["name"]] = path
    if package == "react":
        for export in (component, *additional_exports):
            assert resolver[f"@rnbase-ui/react/{export}"] == f"dist/native/@exports/{export}/index.js"

    return {
        "archiveSha256": sha(archive_path.read_bytes()),
        "verifiedRegularFiles": len(members),
        "metroMatchedNativeModules": len(matched),
        "publicNativeExports": resolver,
        f"{component}AndOverlaySourceHashes": {
            name: digest for name, digest in matched.items()
            if name.startswith(f"dist/native/{component}/") or name.endswith((
                "InternalBackdrop.native.js", "NativePortalHost.native.js"
            ))
        },
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("app", type=Path)
    parser.add_argument("archives", type=Path)
    parser.add_argument("runtime", type=Path)
    parser.add_argument("fixture", type=Path, nargs="?")
    parser.add_argument("--component", choices=DECLARATIONS, default="select")
    parser.add_argument("--source-commit", default="HEAD")
    args = parser.parse_args()
    app = args.app.resolve()
    archives = args.archives.resolve()
    fixture = args.fixture or (
        Path(__file__).resolve().parents[2] / "native-conformance/select-ios-page-scroll-fixture.tsx"
    )
    source_commit = git("rev-parse", args.source_commit).decode().strip()
    upstream_repo = "repos/com/github/mui/base-ui"
    upstream = git("rev-parse", f"{source_commit}:{upstream_repo}").decode().strip()
    root_name = args.component.capitalize()
    source_file = f"packages/react/src/{args.component}/root/{root_name}Root.test.tsx"
    upstream_source = git("-C", upstream_repo, "show", f"{upstream}:{source_file}")
    declarations = DECLARATIONS[args.component]
    lines = upstream_source.decode().splitlines()
    for line, title in declarations.items():
        if args.component in {"menu", "popover"}:
            assert lines[line - 1].strip() == "it.each(["
            assert "name: 'unmounted while closed', keepMounted: false" in lines[line]
            assert "name: 'kept mounted while closed', keepMounted: true" in lines[line + 1]
            assert lines[line + 3].strip() == f"'{title}',"
            width = "calc(100vw - 10px)" if line == min(declarations) else "240px"
            locked = "true" if line == min(declarations) else "false"
            case = "\n".join(lines[line - 1:lines.index("        );", line)])
            assert width in case and "pointerType: 'touch'" in case and "fireEvent.mouseDown" in case
            assert f"expect(isScrollLocked(doc)).toBe({locked});" in case
        else:
            assert f"it('{title}'" in lines[line - 1]
    if args.component == "combobox":
        wide_case = "\n".join(lines[5194:5223])
        narrow_case = "\n".join(lines[5223:5255])
        for case, width, locked in ((wide_case, "calc(100vw - 10px)", "true"),
                                    (narrow_case, "240px", "false")):
            assert width in case and "pointerType: 'touch'" in case and "fireEvent.mouseDown" in case
            assert f"expect(isScrollLocked(trigger.ownerDocument)).toBe({locked});" in case

    runtime = json.loads(args.runtime.read_text())
    bundle = urlsplit(runtime["scriptURL"])
    query = dict(parse_qsl(bundle.query))
    assert bundle.hostname == "127.0.0.1" and query["platform"] == "ios" and runtime["fabric"]
    served_bundle = read_url(bundle.geturl())
    query["excludeSource"] = "false"
    map_url = bundle._replace(path=bundle.path.replace(".bundle", ".map"), query=urlencode(query))
    source_map = read_url(map_url.geturl())
    mapped = [(unquote(path), text) for path, text in sources(json.loads(source_map))]
    contents, = [text for path, text in mapped if path.endswith("/App.tsx") and "node_modules" not in path]
    assert contents.encode() == (app / "App.tsx").read_bytes() == fixture.read_bytes()
    print(json.dumps({
        "sourceCommit": source_commit,
        "upstreamCommit": upstream,
        "upstreamFile": source_file,
        "upstreamFileSha256": sha(upstream_source),
        "declarations": declarations,
        "runtime": runtime,
        "fixtureSha256": sha(fixture.read_bytes()),
        "bundleSha256": sha(served_bundle),
        "sourceMapSha256": sha(source_map),
        "packages": {name: verify_package(name, archives, app, mapped, args.component)
                     for name in ("react", "utils")},
    }, indent=2))


if __name__ == "__main__":
    main()
