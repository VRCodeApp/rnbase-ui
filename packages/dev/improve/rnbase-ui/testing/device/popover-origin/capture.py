"""Capture one Popover run on an exclusively available retained Fabric simulator."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import plistlib
import subprocess
import tarfile
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit, urlunsplit
from urllib.request import urlopen


def sha(content):
    return hashlib.sha256(content).hexdigest()


def sources(source_map):
    yield from zip(source_map.get("sources", []), source_map.get("sourcesContent", []))
    for section in source_map.get("sections", []):
        yield from sources(section["map"])


def bundle_identity(app, url, port):
    bundle = urlsplit(url)
    assert bundle.hostname in {"127.0.0.1", "localhost"} and bundle.port == port, url
    assert bundle.path.endswith(".bundle"), url
    query = dict(parse_qsl(bundle.query), excludeSource="false")
    map_url = urlunsplit(bundle._replace(path=bundle.path.removesuffix(".bundle") + ".map",
                                        query=urlencode(query)))
    with urlopen(map_url, timeout=90) as response:
        bundled = {unquote(path): body.encode() for path, body in sources(json.load(response))
                   if body is not None}
    with urlopen(url, timeout=90) as response:
        bundle_hash = sha(response.read())
    fixture, = [body for path, body in bundled.items() if path.endswith("/App.jsx")]
    assert fixture == (app / "App.jsx").read_bytes()
    archives = {}
    modules = {}
    for package in ("react", "utils"):
        archive = app / f"rnbase-ui-{package}-0.1.0.tgz"
        archives[package] = sha(archive.read_bytes())
        prefix = f"/node_modules/@rnbase-ui/{package}/"
        with tarfile.open(archive) as packed:
            for path, body in bundled.items():
                if prefix not in path:
                    continue
                module = path.split(prefix, 1)[1]
                assert module.startswith("dist/native/"), path
                assert body == packed.extractfile(f"package/{module}").read(), path
                modules[f"{package}/{module}"] = sha(body)
    expected = [
        "react/dist/native/@exports/popover/index.js",
        "react/dist/native/popover/positioner/PopoverPositioner.native.js",
        "react/dist/native/internals/useNativeAnchoredLayout.native.js",
        "utils/dist/native/platform/parts.native.js",
    ]
    assert set(expected) <= modules.keys(), modules.keys()
    return {"source": (app / "source-commit.txt").read_text().strip(), "archives": archives,
            "fixture": sha(fixture), "bundle": bundle_hash, "matchedModules": len(modules),
            "modules": {name: modules[name] for name in expected}}


def capture(run, udid, app_id):
    app = run / "app"
    metro = json.loads((run / "metro.json").read_text())
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}

    def invoke(*args):
        return subprocess.check_output(args, cwd=app, env=env, text=True, timeout=120)

    def device(*args):
        args = tuple(map(str, args))
        result = json.loads(invoke("agent-device", *args, "--platform", "ios",
                                   "--udid", udid, "--session", "popover-origin", "--json"))
        with (run / "actions.ndjson").open("a") as logfile:
            print(json.dumps({"args": args, "result": result}), file=logfile)
        return result["data"]

    def sim(*args):
        return invoke("xcrun", "simctl", *args).strip()

    def simulator_state():
        groups = json.loads(sim("list", "devices", "-j"))["devices"].values()
        return next(row["state"] for group in groups for row in group if row["udid"] == udid)

    assert simulator_state() == "Shutdown"
    (run / "actions.ndjson").write_text("")
    prefs = None
    report = {}
    try:
        device("boot", "--timeout", 90000)
        bundle = Path(sim("get_app_container", udid, app_id, "app"))
        binary = bundle / plistlib.loads((bundle / "Info.plist").read_bytes())["CFBundleExecutable"]
        binary_hash = sha(binary.read_bytes())
        data = Path(sim("get_app_container", udid, app_id, "data"))
        prefs_path = data / "Library" / "Preferences" / (app_id + ".plist")
        prefs = (prefs_path, prefs_path.read_bytes() if prefs_path.exists() else None)
        opened = device("open", app_id, "--foreground", "--relaunch", "--timeout", 90000,
                        "--metro-host", "127.0.0.1", "--metro-port", metro["port"])
        device("wait", "id=popover-origin-receipt", 30000)
        device("wait", "stable", 500, 10000)
        snapshot = device("snapshot")
        receipt, = [node for node in snapshot["nodes"] if node.get("identifier") == "popover-origin-receipt"]
        runtime = json.loads(receipt.get("contentDescription") or receipt["label"])
        assert runtime["fabric"] and not runtime["globalRTL"], runtime
        device("screenshot", run / "screen.png", "--pixel-density", 3)
        report = {
            "device": {key: opened[key] for key in ("device_udid", "model", "osVersion", "appBundleId")},
            "executable": binary_hash, "runtime": runtime,
            "identity": bundle_identity(app, runtime["bundle"], metro["port"]),
            "screenshot": sha((run / "screen.png").read_bytes()),
        }
        errors = invoke("stim", "logs", "--errors", "--json")
        assert not errors, errors
        report["stimLogErrors"] = 0
    finally:
        try:
            device("close", "--shutdown")
            assert simulator_state() == "Shutdown"
            if prefs is not None:
                path, original = prefs
                if original is None:
                    path.unlink(missing_ok=True)
                    assert not path.exists()
                else:
                    path.write_bytes(original)
                    assert path.read_bytes() == original
                assert sha(binary.read_bytes()) == binary_hash
                report["restored"] = {"simulator": "Shutdown", "preferences": True, "executable": True}
        finally:
            try:
                invoke("agent-device", "daemon", "stop", "--state-dir", env["AGENT_DEVICE_STATE_DIR"], "--json")
            finally:
                stopped = json.loads(invoke("stim", "stop", "--json"))
                assert stopped["port"]["status"] == "freed", stopped
                report["metroStop"] = stopped["port"]
                (run / "capture.json").write_text(json.dumps(report, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=lambda path: Path(path).resolve())
    parser.add_argument("--udid", required=True)
    parser.add_argument("--app-id", default="dev.improve.rnbase.fabric21dff9")
    args = parser.parse_args()
    capture(args.run, args.udid, args.app_id)
