"""Replay the packed public Field on an existing iOS Fabric build."""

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


def sha(data):
    return hashlib.sha256(data).hexdigest()


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2) + "\n")


def native_editor(snapshot):
    editor = next(row for row in snapshot["nodes"] if row.get("identifier") == "editor")
    return {"type": editor["type"], "role": editor["role"], "name": editor["label"],
            "focused": editor.get("focused", False), "value": editor.get("value") or ""}


def metro_identity(app, bundle, port):
    url = urlsplit(bundle)
    assert url.hostname in ("localhost", "127.0.0.1") and url.port == port, bundle
    assert url.path.endswith(".bundle"), bundle
    query = dict(parse_qsl(url.query))
    query["excludeSource"] = "false"
    map_url = urlunsplit(url._replace(path=url.path.removesuffix(".bundle") + ".map", query=urlencode(query)))

    def files(source_map):
        for section in source_map.get("sections", []):
            yield from files(section["map"])
        yield from zip(source_map.get("sources", []), source_map.get("sourcesContent", []))

    with urlopen(map_url, timeout=60) as response:
        sources = {unquote(path): body for path, body in files(json.load(response))}

    def bundled(suffix):
        body, = (body for path, body in sources.items() if path.endswith("/" + suffix))
        return body.encode()

    fixture = (app / "App.jsx").read_bytes()
    assert fixture == bundled("App.jsx")
    identity = {"source": (app / "source-commit.txt").read_text().strip(),
                "fixtureSha256": sha(fixture), "archivesSha256": {}, "modulesSha256": {}}
    for package, modules in {
        "react": (
            "@exports/field/index.js",
            "field/root/FieldRoot.native.js",
            "field/label/FieldLabel.native.js",
            "field/control/FieldControl.native.js",
            "internals/field-root-context/useSetFieldFocused.native.js",
        ),
        "utils": ("useStableCallback.js",),
    }.items():
        archive = app / f"rnbase-ui-{package}-0.1.0.tgz"
        identity["archivesSha256"][package] = sha(archive.read_bytes())
        with tarfile.open(archive) as pack:
            for module in modules:
                path = "dist/native/" + module
                content = pack.extractfile("package/" + path).read()
                assert content == bundled(f"node_modules/@rnbase-ui/{package}/{path}"), path
                identity["modulesSha256"][f"{package}/{path}"] = sha(content)
    return identity


def verify(traces):
    assert all(trace["stamp"] == "field-server-autofocus-v1" and trace["renderer"] == "Fabric"
               for trace in traces.values()), traces
    assert len({trace["bundle"] for trace in traces.values()}) == 1, traces

    def observe(phase, mode, focused, value):
        trace = traces[phase]
        assert trace["mode"] == mode, trace
        assert trace["focused"] == dict.fromkeys(("root", "label", "control"), focused), trace
        assert trace["editorFocused"] == focused and trace["value"] == value, trace
        assert trace["nativeEditor"] == {"type": "TextField", "role": "RCTUITextField", "name": "Name",
                                         "focused": focused, "value": value}, trace
        return [row["event"] for row in trace["events"]]

    initial = observe("autofocused", "auto", True, "")
    assert initial.count("focus") == 1 and "ref-focus" not in initial, initial
    assert traces["autofocused"]["events"][0] == {"event": "initial-layout", "detail": False}
    assert all(initial.index("focus") < initial.index(part) for part in ("root", "label", "control")), initial
    observe("auto-typed", "auto", True, "auto")
    blurred = observe("blurred", "auto", False, "auto")
    assert blurred.count("blur") == 1, blurred
    label = observe("label-focused", "auto", True, "autolabel")
    assert label.count("focus") == 2 and label.count("blur") == 1, label
    plain = observe("plain", "plain", False, "")
    assert "focus" not in plain and "ref-focus" not in plain, plain
    early = observe("early", "early", True, "early")
    assert early.index("ref-focus") < early.index("initial-layout") < early.index("focus"), early
    assert all(early.index(part) < early.index("focus") for part in ("root", "label", "control")), early
    details = {event["event"]: event["detail"] for event in traces["early"]["events"]}
    assert details["ref-focus"] == [False, True] and details["initial-layout"] is True, details
    observe("disabled", "disabled", False, "")


def capture(run, udid, app_id):
    metro = json.loads((run / "metro.json").read_text())
    session = "rnbase-field-server-autofocus"
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}

    def sim(*args):
        return subprocess.check_output(["xcrun", "simctl", *args], text=True).strip()

    def state():
        devices = json.loads(sim("list", "devices", "--json"))["devices"]
        return next(row["state"] for group in devices.values() for row in group if row["udid"] == udid)

    def device(*args):
        result = subprocess.run(
            ["agent-device", *map(str, args), "--platform", "ios", "--udid", udid,
             "--session", session, "--json"],
            env=env, capture_output=True, text=True, timeout=100,
        )
        with (run / "actions.ndjson").open("a") as log:
            print(json.dumps({"args": args, "stdout": result.stdout, "stderr": result.stderr}), file=log)
        if result.returncode:
            raise RuntimeError(result.stdout + result.stderr)
        return json.loads(result.stdout)["data"]

    initial_state = state()
    assert initial_state == "Shutdown", initial_state
    traces = {}
    prefs = None
    original_prefs = None
    binary = None
    binary_hash = None
    try:
        device("boot", "--timeout", 90000)
        app_path = Path(sim("get_app_container", udid, app_id, "app"))
        manifest = plistlib.loads((app_path / "Info.plist").read_bytes())
        assert manifest["CFBundleIdentifier"] == app_id, manifest["CFBundleIdentifier"]
        binary = app_path / manifest["CFBundleExecutable"]
        binary_hash = sha(binary.read_bytes())
        container = Path(sim("get_app_container", udid, app_id, "data"))
        prefs = container / "Library/Preferences" / f"{app_id}.plist"
        original_prefs = prefs.read_bytes() if prefs.exists() else None
        opened = device("open", app_id, "--foreground", "--relaunch", "--timeout", 90000,
                        "--metro-host", "127.0.0.1", "--metro-port", metro["port"])
        device("wait", "id=editor", 45000)

        def report(phase, mode):
            device("press", "id=report", "--settle")
            device("wait", f"id=trace-{mode}", 10000)
            snapshot = device("snapshot")
            write_json(run / f"{phase}-snapshot.json", snapshot)
            trace = next(row for row in snapshot["nodes"] if row.get("identifier") == f"trace-{mode}")
            traces[phase] = json.loads(trace.get("contentDescription") or trace["label"])
            traces[phase]["nativeEditor"] = native_editor(snapshot)
            write_json(run / "traces.json", traces)

        report("autofocused", "auto")
        device("type", "auto")
        report("auto-typed", "auto")
        device("press", "id=outside", "--settle")
        report("blurred", "auto")
        device("press", "id=name", "--settle")
        device("type", "label")
        report("label-focused", "auto")
        device("press", "id=plain", "--settle")
        report("plain", "plain")
        device("press", "id=early", "--settle")
        device("type", "early")
        report("early", "early")
        device("press", "id=disabled", "--settle")
        device("press", "id=name", "--settle")
        report("disabled", "disabled")
        verify(traces)

        identity = metro_identity(run / "ios-app", traces["autofocused"]["bundle"], metro["port"])
        identity["device"] = {key: opened[key] for key in ("device_udid", "model", "osVersion", "appBundleId")}
        identity["installedExecutableSha256"] = binary_hash
        write_json(run / "identity.json", identity)
    finally:
        try:
            device("close", "--shutdown")
        finally:
            if prefs is not None:
                if original_prefs is None:
                    prefs.unlink(missing_ok=True)
                else:
                    prefs.write_bytes(original_prefs)
                assert (prefs.read_bytes() if prefs.exists() else None) == original_prefs
            assert state() == initial_state
            assert binary is None or binary_hash == sha(binary.read_bytes())
            write_json(run / "restored.json", {"device": initial_state, "preferencesRestored": prefs is not None,
                                               "installedExecutableUnchanged": binary is not None})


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
