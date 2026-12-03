"""Compare loaded Metro sources with the fixture and packed native modules."""

import hashlib
import json
import tarfile
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit, urlunsplit
from urllib.request import urlopen


MODULES = (
    "dist/native/@exports/field/index.js",
    "dist/native/field/error/FieldError.native.js",
    "dist/native/@exports/tabs/index.js",
    "dist/native/tabs/tab/TabsTab.native.js",
    "dist/native/tabs/panel/TabsPanel.native.js",
)
PRESENCE_MODULE = "dist/native/internals/useNativeAnimation.native.js"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def sources(source_map):
    for section in source_map.get("sections", []):
        yield from sources(section["map"])
    yield from zip(source_map.get("sources", []), source_map.get("sourcesContent", []))


def package_identity(app, bundle, port):
    url = urlsplit(bundle)
    assert url.port == port and url.hostname in ("localhost", "127.0.0.1"), bundle
    assert url.path.endswith(".bundle"), bundle
    query = dict(parse_qsl(url.query))
    query["excludeSource"] = "false"
    map_url = urlunsplit(url._replace(path=url.path.removesuffix(".bundle") + ".map",
                                    query=urlencode(query)))
    with urlopen(map_url, timeout=60) as response:
        metro_sources = list(sources(json.load(response)))

    def bundled(suffix, optional=False):
        matching = [body for path, body in metro_sources if unquote(path).endswith("/" + suffix)]
        if optional and not matching:
            return None
        body, = matching
        return body.encode()

    react = app / "rnbase-ui-react-0.1.0.tgz"
    utils = app / "rnbase-ui-utils-0.1.0.tgz"
    fixture = (app / "App.jsx").read_bytes()
    assert fixture == bundled("App.jsx"), app
    modules = {}
    with tarfile.open(react) as archive:
        for module in (*MODULES, PRESENCE_MODULE):
            body = bundled("node_modules/@rnbase-ui/react/" + module, optional=module == PRESENCE_MODULE)
            if body is not None:
                content = archive.extractfile("package/" + module).read()
                assert content == body, module
                modules[module] = sha(content)
    return {
        "source": (app / "source-commit.txt").read_text().strip(),
        "reactArchive": sha(react.read_bytes()),
        "utilsArchive": sha(utils.read_bytes()),
        "fixture": sha(fixture),
        "modules": modules,
    }
