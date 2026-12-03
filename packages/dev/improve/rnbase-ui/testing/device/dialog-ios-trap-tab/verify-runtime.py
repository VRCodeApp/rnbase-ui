import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tarfile
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit
from urllib.request import urlopen


def sha(contents):
    return hashlib.sha256(contents).hexdigest()


def mapped_sources(source_map):
    for section in source_map.get("sections", []):
        yield from mapped_sources(section["map"])
    yield from zip(source_map.get("sources", []), source_map.get("sourcesContent", []), strict=True)


def verify(run, source):
    app = run / "app"
    upstream_repo = "repos/com/github/mui/base-ui"
    upstream_file = "packages/react/src/dialog/popup/DialogPopup.test.tsx"
    commit = subprocess.check_output(["git", "rev-parse", source], text=True).strip()
    pin = subprocess.check_output(["git", "rev-parse", f"{commit}:{upstream_repo}"], text=True).strip()
    upstream = subprocess.check_output(["git", "-C", upstream_repo, "show", f"{pin}:{upstream_file}"])
    assert b"keeps trap-focus tab cycling inside the popup" in upstream.splitlines()[192]

    runtime = json.loads((run / "runtime.json").read_text())
    bundle = urlsplit(runtime["url"])
    query = dict(parse_qsl(bundle.query))
    metro = json.loads((run / "metro.json").read_text())
    assert runtime["fabric"] and bundle.hostname == "127.0.0.1" and bundle.port == metro["port"]
    assert query["platform"] == "ios" and query["app"] == "dev.improve.rnbase.fabric21dff9"
    with urlopen(bundle.geturl(), timeout=60) as response:
        bundle_bytes = response.read()
    query["excludeSource"] = "false"
    with urlopen(bundle._replace(path="/index.map", query=urlencode(query)).geturl(), timeout=60) as response:
        map_bytes = response.read()
    prefix = "/[metro-project]/"
    mapped = {unquote(path).removeprefix(prefix): text.encode()
              for path, text in mapped_sources(json.loads(map_bytes))
              if path.startswith(prefix) and isinstance(text, str)}
    fixture = (app / "App.jsx").read_bytes()
    assert fixture == mapped["App.jsx"] == Path(__file__).with_name("App.jsx.template").read_bytes()
    packages = {}
    for name in ("react", "utils"):
        archive, = (run / "archives").glob(f"rnbase-ui-{name}-*.tgz")
        directory = f"node_modules/@rnbase-ui/{name}/"
        modules = {path.removeprefix(directory): data for path, data in mapped.items()
                   if path.startswith(directory)}
        assert modules and all(path.startswith("dist/native/") for path in modules)
        module_hashes = {}
        with tarfile.open(archive) as tar:
            for path, data in modules.items():
                assert data == tar.extractfile(f"package/{path}").read() == (app / directory / path).read_bytes(), path
                module_hashes[path] = sha(data)
        packages[name] = {"archiveSha256": sha(archive.read_bytes()),
                          "sourceMapModulesMatched": len(module_hashes),
                          "sortedModuleDigestSha256": sha(json.dumps(module_hashes, sort_keys=True).encode())}
    receipt = {"sourceCommit": commit, "upstreamCommit": pin, "upstreamDeclaration": f"{upstream_file}:193",
               "upstreamSha256": sha(upstream), "runtime": runtime, "fixtureSha256": sha(fixture),
               "bundleSha256": sha(bundle_bytes), "sourceMapSha256": sha(map_bytes), "packages": packages}
    (run / "identity.json").write_text(json.dumps(receipt, indent=2) + "\n")


if __name__ == "__main__":
    verify(Path(sys.argv[1]).resolve(), sys.argv[2])
