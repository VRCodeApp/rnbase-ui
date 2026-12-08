#!/usr/bin/env python3
"""Compare every @rnbase-ui module Metro serves with the same member of the packed tarballs."""

import hashlib
import json
import pathlib
import sys
import tarfile
import urllib.request


def main():
    app = pathlib.Path(sys.argv[1])
    platform = sys.argv[2]
    port = sys.argv[3] if len(sys.argv) > 3 else "8191"
    url = f"http://localhost:{port}/index.map?platform={platform}&dev=true"
    source_map = json.load(urllib.request.urlopen(url, timeout=300))
    packed = {}
    tarballs = {}
    for name in ("react", "utils"):
        archive = app / f"rnbase-ui-{name}-0.1.0.tgz"
        tarballs[name] = hashlib.sha256(archive.read_bytes()).hexdigest()
        with tarfile.open(archive) as tar:
            for member in tar.getmembers():
                if member.isfile():
                    path = f"@rnbase-ui/{name}/{member.name.split('/', 1)[1]}"
                    packed[path] = tar.extractfile(member).read()
    # Metro may answer with a flat map or an indexed map of sections.
    maps = [section["map"] for section in source_map.get("sections", [])] or [source_map]
    pairs = [p for m in maps for p in zip(m["sources"], m.get("sourcesContent", []))]
    served = {}
    for source, content in pairs:
        index = source.find("@rnbase-ui/")
        if index < 0:
            continue
        path = source[index:]
        if packed[path].decode() != content:
            raise SystemExit(f"Served module differs from its tarball member: {path}")
        served[path] = hashlib.sha256(content.encode()).hexdigest()
    family = sys.argv[4] if len(sys.argv) > 4 else "drawer"
    extra = ("/useNativeAnchoredLayout", "/NativeOverlayLayer.", "/useDismiss.")
    parts = (f"/{family}/", *(("/dialog/viewport/",) if family == "drawer" else extra))
    listed = {p: h for p, h in sorted(served.items()) if any(part in p for part in parts)}
    if not served:
        raise SystemExit("The source map lists no @rnbase-ui module")
    print(json.dumps({"tarballs": tarballs, "servedModules": len(served), f"{family}Modules": listed}, indent=1))


if __name__ == "__main__":
    main()
