"""Capture Field.Label activation and control removal on a retained iOS Simulator."""
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit
from urllib.request import urlopen
import argparse
import hashlib
import json
import os
from pathlib import Path
import plistlib
import runpy
import subprocess
import time

HERE = Path(__file__).resolve().parent
def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def bundle_identity(app, archives, runtime, port):
    check = runpy.run_path(str(HERE.parent / "select-ios-page-scroll/verify-identity.py"))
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
    assert fixture.encode() == (app / "App.tsx").read_bytes() == (HERE / "App.jsx.template").read_bytes()
    packages = {}
    for name in ("react", "utils"):
        files = check["verify_package"](name, archives, app, mapped, "field", additional_exports=())
        packages[name] = {k: files[k] for k in ("archiveSha256", "verifiedRegularFiles", "metroMatchedNativeModules")}
    return {"reactVersion": json.loads((app / "node_modules/react/package.json").read_text())["version"],
            "reactNativeVersion": json.loads((app / "node_modules/react-native/package.json").read_text())["version"],
            "fixtureSha256": sha(app / "App.tsx"), "mapSha256": hashlib.sha256(content).hexdigest(),
            "runtime": runtime, "packages": packages}


def capture(run, udid, bundle_id):
    metro = json.loads((run / "metro.json").read_text())
    app = run / "app"
    env = dict(os.environ, AGENT_DEVICE_STATE_DIR=metro["agentDevice"]["stateDir"])

    def device(*args):
        cmd = ["agent-device", *map(str, args), "--udid", udid, "--platform", "ios",
               "--session", "rnbase-field-label-focus", "--json"]
        for attempt in range(3):
            result = subprocess.run(cmd, env=env, cwd=app, capture_output=True, timeout=150)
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
    log = Path(metro["logsDir"]) / "client.ndjson"
    def records():
        if not log.is_file():
            return []
        messages = (json.loads(line).get("msg", "") for line in log.read_text().splitlines() if line)
        return [json.loads(row.removeprefix("FIELD_LABEL ")) for row in messages if row.startswith("FIELD_LABEL ")]

    def editors():
        nodes = device("snapshot")["nodes"]
        return {n["identifier"]: {"role": n["role"], "text": n.get("value") or "",
                                  "focused": n.get("focused", False), "name": n.get("label", "")}
                for n in nodes if n.get("identifier") in ("a", "b", "outside")}

    start = len(records())
    try:
        cfg = plistlib.loads(original)
        cfg.update(RCT_jsLocation=f"127.0.0.1:{metro['port']}", RCT_packager_scheme="http")
        prefs.write_bytes(plistlib.dumps(cfg, fmt=plistlib.FMT_BINARY))
        opened = device("open", bundle_id, "--foreground", "--relaunch", "--metro-port", metro["port"])
        device("wait", "id=field-label", 45000)
        report["device"] = {k: opened[k] for k in ("device_udid", "model", "osVersion", "appBundleId")}
        for mode in ("automatic", "custom", "remove-b", "remove-a", "prevented", "disabled"):
            if mode != "automatic":
                device("press", "id=next", "--settle")
            for removed in ([None, mode[-1]] if mode.startswith("remove-") else [None]):
                if removed:
                    device("press", "id=remove", "--settle")
                device("press", "id=outside", "--settle")
                outside = editors()
                offset = len(records())
                device("press", "id=field-label", "--settle")
                pressed = editors()
                digit = str(len(report["trials"]) + 1)
                device("type", digit)
                typed = editors()
                events = records()[offset:]
                report["trials"].append(dict(mode=mode, removed=removed, digit=digit, outside=outside,
                                             pressed=pressed, typed=typed, events=events))
                print(mode, removed, [(k, v["text"]) for k, v in typed.items() if v["focused"]], flush=True)
        runtime = next(row["value"] for row in records()[start:] if row["event"] == "ready")
        report["identity"] = bundle_identity(app, run / "archives", runtime, metro["port"])
    finally:
        try:
            if state() != "Shutdown":
                device("close", "--shutdown")
        finally:
            prefs.write_bytes(original)
            stopped = subprocess.run(["stim", "stop"], cwd=app, check=True)
            assert state() == "Shutdown" and before == {p.name: sha(p) for p in tracked}
            report["restored"] = {"power": state(), "fileHashesMatch": True, "metroExit": stopped.returncode}
            (run / "capture.json").write_text(json.dumps(report, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=lambda p: Path(p).resolve())
    parser.add_argument("--udid", required=True)
    parser.add_argument("--app-id", default="dev.improve.rnbase.fabric21dff9")
    args = parser.parse_args()
    capture(args.run, args.udid, args.app_id)
