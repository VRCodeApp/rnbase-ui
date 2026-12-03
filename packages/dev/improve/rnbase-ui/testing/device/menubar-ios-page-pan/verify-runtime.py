import argparse
import importlib.util
import json
from pathlib import Path
import plistlib
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit

from replay import save, trace


ROOT = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location(
    "select_verify_identity", ROOT.parent / "select-ios-page-scroll/verify-identity.py"
)
identity = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(identity)


def verify(args):
    run = args.run.resolve()
    app = run / "app"
    fixture = ROOT.parents[1] / "native-conformance/menubar-ios-page-pan-fixture.tsx"
    upstream_repo = "repos/com/github/mui/base-ui"
    source_file = "packages/react/src/menubar/Menubar.test.tsx"
    git = identity.git
    source = git("-C", str(args.source), "rev-parse", "HEAD").decode().strip()
    upstream = git("-C", str(args.source), "rev-parse", f"{source}:{upstream_repo}").decode().strip()
    upstream_contents = git("-C", str(args.source / upstream_repo), "show", f"{upstream}:{source_file}")
    lines = upstream_contents.decode().splitlines()
    variants = ["contained triggers", "detached triggers", "multiple contained triggers"]
    assert all(f"name: '{variant}'" in lines[line - 1]
               for variant, line in zip(variants, range(237, 240), strict=True))
    declarations = {
        902: ("applies scroll lock when a touch-opened submenu $name covers the viewport width",
              934, ["File"], ["calc(100vw - 10px)"], [True]),
        936: ("does not apply scroll lock when a touch-opened submenu is narrower than the viewport",
              960, ["File"], ["240px"], [False]),
        962: ("updates scroll lock when handing off between top-level touch-opened menus",
              1011, ["File", "Edit"], ["calc(100vw - 10px)", "240px"], [True, False]),
    }
    for start, (title, end, names, widths, locks) in declarations.items():
        case = "\n".join(lines[start - 1:end])
        assert title in case and "<TestMenubar" not in case
        assert case.count("<Menu.Root>") == len(names) and case.count("pressWithTouch(") == len(names)
        for name in names:
            assert f'<Menu.Trigger data-testid="{name.lower()}-trigger">{name}</Menu.Trigger>' in case
        for width in widths:
            assert f"width: '{width}'" in case
        for lock in locks:
            assert f"isScrollLocked(doc)).toBe({str(lock).lower()})" in case
    assert "keepMounted: false" in lines[902] and "keepMounted: true" in lines[903]

    runtimes = [{key: value for key, value in row.items() if key not in ("ts", "kind")}
                for row in trace((run / "trace.ndjson").read_text()) if row["kind"] == "runtime"]
    runtime = runtimes[-1]
    assert all(row == runtime for row in runtimes)
    bundle = urlsplit(runtime["scriptURL"])
    query = dict(parse_qsl(bundle.query))
    metro = json.loads((run / "metro.json").read_text())
    app_id = "dev.improve.rnbase.fabric21dff9"
    prefs = plistlib.loads((run / "active.plist").read_bytes())
    assert bundle.hostname == "127.0.0.1" and bundle.port == metro["port"]
    assert query["platform"] == "ios" and query["app"] == app_id and runtime["fabric"]
    assert runtime["reactNative"] == {"major": 0, "minor": 88, "patch": 1}
    settings = {key: prefs[key] for key in ("RCT_jsLocation", "RCT_packager_scheme")}
    open_receipt = json.loads((run / "open.json").read_text())["data"]
    assert open_receipt["appBundleId"] == app_id and open_receipt["runtime"] == {
        "platform": "ios", "metroHost": bundle.hostname, "metroPort": metro["port"],
    }
    assert settings == {"RCT_jsLocation": f"{bundle.hostname}:{metro['port']}",
                        "RCT_packager_scheme": bundle.scheme}, settings

    served = identity.read_url(bundle.geturl())
    query["excludeSource"] = "false"
    map_url = bundle._replace(path=bundle.path.replace(".bundle", ".map"), query=urlencode(query))
    source_map = identity.read_url(map_url.geturl())
    mapped = [(unquote(path), contents)
              for path, contents in identity.sources(json.loads(source_map))]
    app_contents, = [contents for path, contents in mapped
                      if path.endswith("/App.tsx") and "node_modules" not in path]
    assert app_contents.encode() == (app / "App.tsx").read_bytes() == fixture.read_bytes()
    packages = {name: identity.verify_package(name, run / "archives", app, mapped, "menubar")
                for name in ("react", "utils")}
    assert packages["react"]["publicNativeExports"]["@rnbase-ui/react/menu"] == (
        "dist/native/@exports/menu/index.js")
    save(run / "identity.json", {
        "sourceCommit": source,
        "upstreamCommit": upstream,
        "upstreamFile": source_file,
        "upstreamFileSha256": identity.sha(upstream_contents),
        "variants": variants,
        "declarations": {line: row[0] for line, row in declarations.items()},
        "runtime": runtime,
        "deviceMetroSettings": settings,
        "activePreferencesSha256": identity.sha((run / "active.plist").read_bytes()),
        "fixtureSha256": identity.sha(fixture.read_bytes()),
        "bundleSha256": identity.sha(served),
        "sourceMapSha256": identity.sha(source_map),
        "packages": packages,
    })
    print(f"Verified device bundle and archive sources for {source}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("run", type=Path)
    parser.add_argument("source", type=Path)
    verify(parser.parse_args())
