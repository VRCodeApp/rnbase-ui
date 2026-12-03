"""Measure the packed Collapsible.Panel on a retained iOS Fabric simulator."""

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
    "dist/native/@exports/collapsible/index.js",
    "dist/native/collapsible/panel/CollapsiblePanel.native.js",
    "dist/native/collapsible/root/useNativeCollapsibleTransition.native.js",
)


def verify(traces):
    held, released = traces["held"], traces["released"]
    assert all(trace["stamp"] == "collapsible-panel-v1" and trace["renderer"] == "Fabric"
               for trace in traces.values()), traces
    for alignment, offset in (("center", 30), ("flex-start", 0)):
        panel, child = (held["alignment"][alignment][host] for host in ("panel", "child"))
        assert (panel["width"], panel["height"]) == (120, 80), panel
        assert (child["width"], child["height"]) == (24, 20), child
        assert child["y"] - panel["y"] == offset, (panel, child)
        events = [row for row in held["events"] if row["row"] == alignment]
        opening = next(i for i, row in enumerate(events) if row["event"] == "toggle")
        assert events[opening]["detail"] == {"open": True, "reason": "trigger-press"}, events
        assert any(row["event"] == "panel-layout" and row["detail"]["height"] == 80
                   for row in events[opening + 1:]), events
        assert any(row["event"] == "child-layout" and row["detail"]["y"] == offset
                   for row in events[opening + 1:]), events
    race = [row for row in held["events"] if row["row"] == "race"]

    def event(name):
        return next(i for i, row in enumerate(race) if row["event"] == name)

    for name in ("layout", "exit-start", "at-exit", "at-finish"):
        rect = race[event(name)]["detail"]
        assert (rect["width"], rect["height"]) == (120, 48), (name, rect)
    assert race[event("toggle")]["detail"] == {"open": False, "reason": "trigger-press"}, race
    assert race[event("open-finish")]["detail"] == {"finished": True}, race
    assert event("layout") < event("open-start") < event("toggle") < event("close-commit"), race
    assert event("close-commit") < event("exit-start") < event("open-finish"), race
    assert held["exitPending"] and not released["exitPending"], traces
    assert (held["raceFrame"]["width"], held["raceFrame"]["height"]) == (120, 48), held
    assert (released["raceFrame"]["width"], released["raceFrame"]["height"]) == (0, 0), released
    assert any(row["event"] == "exit-cleanup" for row in released["events"]), released

    control = [row for row in held["events"] if row["row"] == "control"]
    assert any(row["event"] == "layout" and row["detail"]["height"] == 48 for row in control), control
    assert control[-1] == {"row": "control", "event": "toggle",
                           "detail": {"open": False, "reason": "trigger-press"}}, control
    assert not held["noExitHost"], held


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
    with tarfile.open(archive) as pack:
        hashes = {}
        for module in MODULES:
            content = pack.extractfile("package/" + module).read()
            assert content == bundled("node_modules/@rnbase-ui/react/" + module), module
            hashes[module] = sha(content)
    return {"source": (app / "source-commit.txt").read_text().strip(), "archive": sha(archive.read_bytes()),
            "utilsArchive": sha((app / "rnbase-ui-utils-0.1.0.tgz").read_bytes()), "fixture": sha(fixture),
            "modules": hashes}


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
             "--session", "rnbase-collapsible-panel", "--json"],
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
        device("wait", "id=arm", 30000)
        for name in ("center", "flex-start", "close-control"):
            device("press", f"id={name}", "--settle")
        device("press", "id=arm")
        device("press", "id=close-race")
        device("wait", "id=report", 15000)
        traces = {}
        for phase in ("held", "released"):
            if phase == "released":
                device("press", "id=release", "--settle")
            device("press", "id=report", "--settle")
            device("wait", f"id=trace-{phase}", 15000)
            snapshot = device("snapshot")
            receipt = next(row for row in snapshot["nodes"] if row.get("identifier") == f"trace-{phase}")
            traces[phase] = json.loads(receipt.get("contentDescription") or receipt["label"])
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
    identity = package_identity(run / "app", traces["held"]["bundle"], metro["port"])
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
