"""Run a packed Field or Form fixture on a retained Fabric simulator app."""
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit
from urllib.request import urlopen
import argparse
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import runpy
import subprocess
import time

HERE = Path(__file__).resolve().parent


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def bundle_identity(app, archives, runtime, port, fixture_dir, entries, fixture_name="App.jsx.template"):
    check = runpy.run_path(str(HERE / "select-ios-page-scroll/verify-identity.py"))
    url = urlsplit(runtime["scriptURL"])
    assert url.hostname == "127.0.0.1" and url.port == port and runtime["fabric"] and runtime["hermes"]
    query = dict(parse_qsl(url.query))
    assert query["platform"] == "ios"
    query["excludeSource"] = "false"
    source_map = url._replace(path=url.path.removesuffix(".bundle") + ".map", query=urlencode(query))
    with urlopen(source_map.geturl(), timeout=65) as response:
        content = response.read()
    mapped = [(unquote(path), text) for path, text in check["sources"](json.loads(content))]
    fixture, = [s for p, s in mapped if p.endswith("/App.tsx") and "node_modules" not in p]
    assert fixture.encode() == (app / "App.tsx").read_bytes() == (fixture_dir / fixture_name).read_bytes()
    packages = {}
    for name in ("react", "utils"):
        files = check["verify_package"](name, archives, app, mapped, entries[0], additional_exports=entries[1:])
        packages[name] = {k: files[k] for k in ("archiveSha256", "verifiedRegularFiles", "metroMatchedNativeModules")}
    return {"reactVersion": json.loads((app / "node_modules/react/package.json").read_text())["version"],
            "reactNativeVersion": json.loads((app / "node_modules/react-native/package.json").read_text())["version"],
            "fixtureSha256": sha(app / "App.tsx"), "mapSha256": hashlib.sha256(content).hexdigest(),
            "runtime": runtime, "packages": packages}


def capture(
    args, fixture_dir, entries, primary_id, prefix, measure,
    fixture_name="App.jsx.template", open_timeout=90000, open_flags=(), shutdown=None, runtime_key="value",
):
    run, udid, bundle_id = args.run, args.udid, args.app_id
    metro = json.loads((run / "metro.json").read_text())
    app = run / "app"
    env = dict(os.environ, AGENT_DEVICE_STATE_DIR=metro["agentDevice"]["stateDir"])

    def device(*args):
        cmd = ["agent-device", *map(str, args), "--udid", udid, "--platform", "ios",
               "--session", f"rnbase-{fixture_dir.name}", "--json"]
        for attempt in range(3):
            timeout = max(150, open_timeout / 1000 + 30) if args[0] == "open" else 150
            result = subprocess.run(cmd, env=env, cwd=app, capture_output=True, timeout=timeout)
            if result.returncode == 0:
                return json.loads(result.stdout)["data"]
            message = (result.stdout + result.stderr).decode()
            if "RUNNER_BUSY" not in message or '"dispatched": "no"' not in message or attempt == 2:
                raise RuntimeError(message)
            time.sleep(1)

    def state():
        groups = json.loads(subprocess.check_output(["xcrun", "simctl", "list", "devices", "-j"]))
        return next(row["state"] for values in groups["devices"].values() for row in values if row["udid"] == udid)

    if state() != "Shutdown":
        raise RuntimeError("The capture expects the retained simulator in Shutdown")
    containers = Path.home() / "Library/Developer/CoreSimulator/Devices" / udid / "data/Containers"
    prefs, = (containers / "Data/Application").glob(f"*/Library/Preferences/{bundle_id}.plist")
    product, = (d for d in (containers / "Bundle/Application").glob("*/*.app")
                if plistlib.loads((d / "Info.plist").read_bytes()).get("CFBundleIdentifier") == bundle_id)
    info = plistlib.loads((product / "Info.plist").read_bytes())
    tracked = [prefs, product / "Info.plist", product / info["CFBundleExecutable"], product / "HelloWorld.debug.dylib"]
    before = {p.name: sha(p) for p in tracked}
    original = prefs.read_bytes()
    (run / "preferences.original").write_bytes(original)
    report = {"retainedSha256": before, "trials": []}
    def records():
        result = subprocess.run(
            ["stim", "logs", "--source", "client", "--grep", "^" + re.escape(prefix), "--json"],
            cwd=app, capture_output=True, text=True,
        )
        if result.returncode != 0 and "STIM_NO_PROJECT" not in result.stderr:
            raise RuntimeError(result.stderr)
        messages = (json.loads(line).get("msg", "") for line in result.stdout.splitlines())
        return [json.loads(row.removeprefix(prefix)) for row in messages if row.startswith(prefix)]

    start = len(records())
    try:
        cfg = plistlib.loads(original)
        cfg.update(RCT_jsLocation=f"127.0.0.1:{metro['port']}", RCT_packager_scheme="http")
        prefs.write_bytes(plistlib.dumps(cfg, fmt=plistlib.FMT_BINARY))
        opened = device(
            "open", bundle_id, "--foreground", "--relaunch", "--metro-port", metro["port"],
            "--timeout", open_timeout, *open_flags,
        )
        device("wait", f"id={primary_id}", 45000)
        report["device"] = {k: opened[k] for k in ("device_udid", "model", "osVersion", "appBundleId")}
        measure(device, lambda: records()[start:], report["trials"])
        runtime = next(row[runtime_key] for row in records()[start:] if row["event"] == "ready")
        report["identity"] = bundle_identity(
            app, run / "archives", runtime, metro["port"], fixture_dir, entries, fixture_name
        )
    finally:
        try:
            if shutdown is not None:
                shutdown(device, state)
            elif state() != "Shutdown":
                device("close", "--shutdown")
        finally:
            prefs.write_bytes(original)
            stopped = subprocess.run(["stim", "stop"], cwd=app, check=True)
            assert state() == "Shutdown" and before == {p.name: sha(p) for p in tracked}
            report["restored"] = {"power": state(), "fileHashesMatch": True, "metroExit": stopped.returncode}
            (run / "capture.json").write_text(json.dumps(report, indent=2) + "\n")


def arguments(description):
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument("run", type=lambda p: Path(p).resolve())
    parser.add_argument("--udid", required=True)
    parser.add_argument("--app-id", default="dev.improve.rnbase.fabric21dff9")
    return parser.parse_args()
