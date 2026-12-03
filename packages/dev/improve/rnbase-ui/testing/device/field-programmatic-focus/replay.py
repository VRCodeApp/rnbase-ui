"""Replay silent imperative writes to the packed Field.Control on a retained iOS Fabric simulator."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tarfile
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit, urlunsplit
from urllib.request import urlopen


MODULES = (
    "dist/native/@exports/field/index.js",
    "dist/native/field/control/FieldControl.native.js",
)


def verify(traces):
    targets = []
    for mode, replacement in (("empty", ""), ("nonempty", "abc")):
        sample = traces[mode]
        states = sample["states"]
        expected = {"initial": ("foo", False), "rejected": ("foo", False),
                    "written": (replacement, False), "focused": (replacement, True),
                    "typed": (replacement + "X", True)}
        for phase, state in expected.items():
            assert (states[phase]["text"], states[phase]["focused"]) == state, (mode, phase, states[phase])
        assert sample["replacement"] == replacement
        stale, accepted, focus, change, value = sample["events"]
        target = focus["target"]
        targets.append(target)
        assert target and focus == {"event": "focus", "target": target, "focused": True, "current": True}, focus
        assert stale == {"event": "command", "target": target, "count": -1, "text": "discard", "focused": False}, stale
        assert accepted == {"event": "command", "target": target, "count": 0, "text": replacement, "focused": False}, accepted
        assert change == {"event": "change", "target": target, "text": replacement + "X", "count": 1}, change
        assert value == {"event": "value", "value": replacement + "X"}, value
    assert targets[0] != targets[1], targets


def sha(data):
    return hashlib.sha256(data).hexdigest()


def source_files(source_map):
    for section in source_map.get("sections", []):
        yield from source_files(section["map"])
    yield from zip(source_map.get("sources", []), source_map.get("sourcesContent", []))


def package_identity(app, bundle, port):
    url = urlsplit(bundle)
    assert url.port == port and url.hostname in ("127.0.0.1", "localhost") and url.path.endswith(".bundle"), bundle
    query = dict(parse_qsl(url.query))
    query["excludeSource"] = "false"
    map_url = urlunsplit(url._replace(path=url.path.removesuffix(".bundle") + ".map", query=urlencode(query)))
    with urlopen(map_url, timeout=60) as response:
        sources = list(source_files(json.load(response)))

    def bundled(suffix):
        body, = (body for path, body in sources if unquote(path).endswith("/" + suffix))
        return body.encode()

    archive = app / "rnbase-ui-react-0.1.0.tgz"
    fixture = (app / "App.jsx").read_bytes()
    assert fixture == bundled("App.jsx")
    helper = (app / "nativeTextCommand.ts").read_bytes()
    assert helper == bundled("nativeTextCommand.ts")
    with tarfile.open(archive) as pack:
        hashes = {}
        for module in MODULES:
            content = pack.extractfile("package/" + module).read()
            assert content == bundled("node_modules/@rnbase-ui/react/" + module), module
            hashes[module] = sha(content)
    return {"source": (app / "source-commit.txt").read_text().strip(), "archive": sha(archive.read_bytes()),
            "utilsArchive": sha((app / "rnbase-ui-utils-0.1.0.tgz").read_bytes()), "fixture": sha(fixture),
            "commandHelper": sha(helper), "modules": hashes}


def capture(run, udid, app_id):
    metro = json.loads((run / "metro.json").read_text())
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}

    def sim(*args):
        return subprocess.check_output(["xcrun", "simctl", *args], text=True)

    def state():
        devices = json.loads(sim("list", "devices", "--json"))["devices"]
        return next(row["state"] for group in devices.values() for row in group if row["udid"] == udid)

    def device(*args):
        result = subprocess.run(
            ["agent-device", *map(str, args), "--platform", "ios", "--udid", udid,
             "--session", "rnbase-field-programmatic-focus", "--json"],
            env=env, capture_output=True, text=True, timeout=100,
        )
        with (run / "actions.ndjson").open("a") as log:
            print(json.dumps({"args": args, "stdout": result.stdout, "stderr": result.stderr}), file=log)
        if result.returncode:
            raise RuntimeError(result.stdout + result.stderr)
        return json.loads(result.stdout)["data"]

    initial_state = state()
    prefs = None
    original_prefs = None
    try:
        if initial_state == "Shutdown":
            device("boot", "--timeout", 90000)
        container = Path(sim("get_app_container", udid, app_id, "data").strip())
        prefs = container / "Library/Preferences" / f"{app_id}.plist"
        original_prefs = prefs.read_bytes() if prefs.exists() else None
        opened = device("open", app_id, "--foreground", "--relaunch", "--timeout", 90000,
                        "--metro-host", "127.0.0.1", "--metro-port", metro["port"])
        device("wait", "id=trace", 45000)
        traces = {}
        for mode in ("empty", "nonempty"):
            if mode == "nonempty":
                device("press", "id=nonempty", "--settle")
            states = {}
            for phase, action in (("initial", None), ("rejected", "reject"), ("written", "write"),
                                  ("focused", "focus"), ("typed", "type")):
                if action == "type":
                    device("type", "X")
                elif action:
                    device("press", "id=" + action, "--settle")
                node = device("get", "attrs", "id=editor")["node"]
                states[phase] = {"text": node.get("value") or "", "focused": node.get("focused", False)}
            tree = device("snapshot")
            row = next(row for row in tree["nodes"] if row.get("identifier") == "trace")
            trace = json.loads(row.get("contentDescription") or row["label"])
            traces[mode] = {**trace, "states": states}
            (run / "traces.json").write_text(json.dumps(traces, indent=2) + "\n")
        verify(traces)
    finally:
        try:
            device("close", *(["--shutdown"] if initial_state == "Shutdown" else []))
            assert state() == initial_state
        finally:
            if prefs is not None:
                if original_prefs is None:
                    prefs.unlink(missing_ok=True)
                    assert not prefs.exists()
                else:
                    prefs.write_bytes(original_prefs)
                    assert prefs.read_bytes() == original_prefs
                (run / "restored.txt").write_text(f"Simulator {initial_state}; original app preferences restored.\n")
    identity = package_identity(run / "app", traces["empty"]["bundle"], metro["port"])
    identity["device"] = {name: opened[name] for name in ("device_udid", "model", "osVersion", "appBundleId")}
    (run / "identity.json").write_text(json.dumps(identity, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=Path)
    parser.add_argument("--udid")
    parser.add_argument("--app-id", default="dev.improve.rnbase.fabric21dff9")
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    if args.verify:
        verify(json.loads((args.run / "traces.json").read_text()))
    elif args.udid:
        capture(args.run, args.udid, args.app_id)
    else:
        parser.error("--udid is required for capture")
