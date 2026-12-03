"""Capture paired Select frames using an exclusively available retained iPhone app."""

import argparse
from collections import Counter
from hashlib import sha256
import json
import os
from pathlib import Path
import plistlib
import subprocess
import tarfile
import time
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit, urlunsplit
from urllib.request import urlopen


def digest(content):
    return sha256(content).hexdigest()


def sources(source_map):
    yield from zip(source_map.get("sources", []), source_map.get("sourcesContent", []))
    for section in source_map.get("sections", []):
        yield from sources(section["map"])


def verify_bundle(app, url, port):
    bundle = urlsplit(url)
    assert bundle.hostname in {"127.0.0.1", "localhost"} and bundle.port == port, url
    assert bundle.path.endswith(".bundle"), url
    query = dict(parse_qsl(bundle.query), excludeSource="false")
    map_url = urlunsplit(bundle._replace(path=bundle.path.removesuffix(".bundle") + ".map",
                                        query=urlencode(query)))
    with urlopen(map_url, timeout=90) as response:
        map_bytes = response.read()
    with urlopen(url, timeout=90) as response:
        bundle_hash = digest(response.read())
    bundled = {unquote(path): body.encode() for path, body in sources(json.loads(map_bytes))
               if body is not None}
    fixture, = [body for path, body in bundled.items() if path.endswith("/App.jsx")]
    assert fixture == (app / "App.jsx").read_bytes()

    expected = {
        "react/dist/native/@exports/select/index.js",
        "react/dist/native/@exports/host/index.js",
        "react/dist/native/select/positioner/SelectPositioner.native.js",
        "react/dist/native/select/popup/SelectPopup.native.js",
        "react/dist/native/select/utils/useNativeSelectAlignment.native.js",
        "utils/dist/native/platform/parts.native.js",
    }
    matched, archives = {}, {}
    for package in ("react", "utils"):
        archive = app / f"rnbase-ui-{package}-0.1.0.tgz"
        root = app / "node_modules" / "@rnbase-ui" / package
        prefix = f"/node_modules/@rnbase-ui/{package}/"
        native = {path.split(prefix, 1)[1]: body for path, body in bundled.items() if prefix in path}
        installed = set()
        with tarfile.open(archive) as packed:
            for member in packed.getmembers():
                if not member.isfile():
                    continue
                path = member.name.removeprefix("package/")
                content = packed.extractfile(member).read()
                assert (root / path).read_bytes() == content, path
                installed.add(path)
                if path in native:
                    assert path.startswith("dist/native/") and native[path] == content, path
                    matched[f"{package}/{path}"] = digest(content)
        assert set(native) <= installed
        assert {str(path.relative_to(root)) for path in root.rglob("*") if path.is_file()} == installed
        archives[package] = {"sha256": digest(archive.read_bytes()), "regularFiles": len(installed)}
    assert expected <= matched.keys(), expected - matched.keys()
    return {
        "source": (app / "source-commit.txt").read_text().strip(),
        "archives": archives,
        "fixture": digest(fixture),
        "bundle": bundle_hash,
        "sourceMap": digest(map_bytes),
        "matchedNativeModules": Counter(name.split("/", 1)[0] for name in matched),
        "modules": {name: matched[name] for name in sorted(expected)},
    }


def capture(run, udid, app_id):
    app = run / "app"
    metro = json.loads((run / "metro.json").read_text())
    assert not metro["alreadyRunning"], "Expected a Metro supervisor started for this capture."
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}

    def invoke(*args):
        return subprocess.check_output(args, cwd=app, env=env, text=True, timeout=120)

    def with_receipt(*args):
        args = tuple(map(str, args))
        cmd = ("agent-device", *args, "--platform", "ios", "--udid", udid, "--json")
        completed = subprocess.run(cmd, cwd=app, env=env, text=True, capture_output=True, timeout=120)
        try:
            result = json.loads(completed.stdout)
        except json.JSONDecodeError:
            completed.check_returncode()
            raise
        with (run / "actions.ndjson").open("a") as log:
            print(json.dumps({"args": args, "result": result}), file=log)
        completed.check_returncode()
        return result["data"]

    def device(*args):
        return with_receipt(*args, "--session", "select-origin")

    def sim(*args):
        return invoke("xcrun", "simctl", *args).strip()

    def simulator_state():
        groups = json.loads(sim("list", "devices", "-j"))["devices"].values()
        return next(row["state"] for group in groups for row in group if row["udid"] == udid)

    def wait_for_shutdown():
        deadline = time.monotonic() + 45
        state = simulator_state()
        while state == "Shutting Down" and time.monotonic() < deadline:
            time.sleep(1)
            state = simulator_state()
        assert state == "Shutdown", state

    def receipt(snapshot, identifier):
        node, = [node for node in snapshot["nodes"] if node.get("identifier") == identifier]
        return json.loads(node.get("contentDescription") or node["label"])

    (run / "actions.ndjson").write_text("")
    prefs = None
    boot_requested = False
    daemon_stopped = False
    report = {}
    try:
        assert simulator_state() == "Shutdown"
        assert not with_receipt("device", "status")["claims"]
        boot_requested = True
        device("boot", "--timeout", 90000)
        bundle = Path(sim("get_app_container", udid, app_id, "app"))
        info = bundle / "Info.plist"
        binary = bundle / plistlib.loads(info.read_bytes())["CFBundleExecutable"]
        product = {path.name: digest(path.read_bytes()) for path in (binary, info)}
        data = Path(sim("get_app_container", udid, app_id, "data"))
        prefs_path = data / "Library" / "Preferences" / (app_id + ".plist")
        prefs = (prefs_path, prefs_path.read_bytes() if prefs_path.exists() else None)
        opened = device("open", app_id, "--foreground", "--relaunch", "--timeout", 90000,
                        "--metro-host", "127.0.0.1", "--metro-port", metro["port"])
        device("wait", "id=select-origin-runtime", 30000)
        device("wait", "id=popup-unaligned", 30000)
        device("wait", "stable", 750, 10000)
        device("press", "id=measure", "--settle")
        device("wait", "id=select-origin-geometry", 10000)
        snapshot = device("snapshot")
        runtime = receipt(snapshot, "select-origin-runtime")
        assert runtime["fabric"] and not runtime["globalRTL"], runtime
        geometry = receipt(snapshot, "select-origin-geometry")
        device("screenshot", run / "unscaled.png", "--pixel-density", 3)
        device("press", "id=scale", "--settle")
        device("wait", "text", "Scaled popup", 10000)
        device("wait", "stable", 750, 10000)
        device("screenshot", run / "scaled.png", "--pixel-density", 3)
        report = {
            "device": {key: opened[key] for key in ("device_udid", "model", "osVersion", "appBundleId")},
            "product": product,
            "runtime": runtime,
            "identity": verify_bundle(app, runtime["bundle"], metro["port"]),
            "unscaledFabricBounds": geometry,
            "screenshots": {stage: digest((run / f"{stage}.png").read_bytes())
                            for stage in ("unscaled", "scaled")},
        }
        errors = invoke("stim", "logs", "--errors", "--json")
        assert not errors, errors
        report["stimLogErrors"] = 0
    finally:
        try:
            if boot_requested:
                claims = with_receipt("device", "status")["claims"]
                owned = any(claim["owner"]["stateDir"] == env["AGENT_DEVICE_STATE_DIR"]
                            and claim["owner"]["session"] == "select-origin" for claim in claims)
                try:
                    if owned:
                        device("close", "--shutdown")
                except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
                    invoke("agent-device", "daemon", "stop", "--state-dir", env["AGENT_DEVICE_STATE_DIR"], "--json")
                    daemon_stopped = True
                    assert not with_receipt("device", "status")["claims"]
                    if simulator_state() == "Booted":
                        sim("shutdown", udid)
                    report["shutdownRecovery"] = "Agent-device cleanup followed by targeted simulator shutdown if needed."
                finally:
                    wait_for_shutdown()
                    if prefs is not None:
                        path, original = prefs
                        if original is None:
                            path.unlink(missing_ok=True)
                            assert not path.exists()
                        else:
                            path.write_bytes(original)
                            assert path.read_bytes() == original
                        assert {path.name: digest(path.read_bytes()) for path in (binary, info)} == product
                assert not with_receipt("device", "status")["claims"]
                if prefs is not None:
                    report["restored"] = {"simulator": "Shutdown", "claimReleased": True,
                                          "preferences": digest(original) if original is not None else None,
                                          "product": True}
        finally:
            try:
                if not daemon_stopped:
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
