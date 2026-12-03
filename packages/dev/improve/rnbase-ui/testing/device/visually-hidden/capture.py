"""Replay the public visuallyHidden utilities on a retained iOS Fabric app."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tarfile
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit, urlunsplit
from urllib.request import urlopen


MODES = ("geometry", "visuallyHidden", "visuallyHiddenInputPinned", "focus-control")


def write_json(path, value):
    path.write_text(json.dumps(value, indent=2) + "\n")


def source_files(source_map):
    for section in source_map.get("sections", []):
        yield from source_files(section["map"])
    yield from zip(source_map.get("sources", []), source_map.get("sourcesContent", []))


def package_identity(app, bundle_url, port):
    url = urlsplit(bundle_url)
    if url.port != port or url.hostname not in ("127.0.0.1", "localhost") or not url.path.endswith(".bundle"):
        raise ValueError(f"Unexpected Metro bundle {bundle_url}")
    options = dict(parse_qsl(url.query))
    options["excludeSource"] = "false"
    source_url = urlunsplit(url._replace(path=url.path.removesuffix(".bundle") + ".map", query=urlencode(options)))
    with urlopen(source_url, timeout=60) as response:
        sources = list(source_files(json.load(response)))

    def bundled(suffix):
        matches = [body for name, body in sources if unquote(name).endswith("/" + suffix)]
        if len(matches) != 1:
            raise ValueError(f"Expected one bundled source for {suffix}, found {len(matches)}")
        return matches[0].encode()

    archive = app / "rnbase-ui-utils-0.1.0.tgz"
    module = "dist/native/visuallyHidden.js"
    with tarfile.open(archive) as packed:
        utility = packed.extractfile("package/" + module).read()
    fixture = (app / "App.jsx").read_bytes()
    if utility != bundled("node_modules/@rnbase-ui/utils/" + module) or fixture != bundled("App.jsx"):
        raise ValueError("The device bundle differs from the staged fixture or packed utility")
    return {
        "source": (app / "source-commit.txt").read_text().strip(),
        "utility": hashlib.sha256(utility).hexdigest(),
        "archive": hashlib.sha256(archive.read_bytes()).hexdigest(),
        "fixture": hashlib.sha256(fixture).hexdigest(),
    }


def capture(args):
    metro = json.loads(args.metro.read_text())
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
    args.output.mkdir(parents=True, exist_ok=False)

    def device(*command):
        result = subprocess.run(
            ["agent-device", *map(str, command), "--platform", "ios", "--udid", args.udid,
             "--session", args.session, "--json"],
            env=env, capture_output=True, text=True, timeout=130,
        )
        with (args.output / "actions.ndjson").open("a") as log:
            print(json.dumps({"command": command, "stdout": result.stdout, "stderr": result.stderr}), file=log)
        if result.returncode:
            raise RuntimeError(f"{command}: {result.stdout} {result.stderr}")
        return json.loads(result.stdout)["data"]

    opened = device("open", args.bundle_id, "--metro-host", "127.0.0.1", "--metro-port", metro["port"],
                    "--foreground", "--relaunch", "--timeout", 90000)
    try:
        device("wait", "id=measure", 35000)
        traces = {}
        for mode in MODES:
            if mode != "geometry":
                device("press", "id=mode-" + mode, "--settle")
                device("press", "id=scroll", "--settle")
            device("press", "id=measure", "--settle")
            device("wait", "id=trace", 15000)
            snapshot = device("snapshot")
            result = next(node for node in snapshot["nodes"] if node.get("identifier") == "trace")
            trace = json.loads(result.get("contentDescription") or result["label"])
            if trace["stamp"] != "hidden-geometry-v3" or trace["mode"] != mode:
                raise ValueError(f"Received stale fixture output for {mode}")
            traces[mode] = trace
            write_json(args.output / "traces.json", traces)
        identity = package_identity(args.app, traces["geometry"]["bundle"], metro["port"])
        identity["device"] = {key: opened[key] for key in ("device_udid", "model", "osVersion", "appBundleId")}
        write_json(args.output / "identity.json", identity)
    finally:
        device("close", *(["--shutdown"] if args.shutdown else []))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--udid", required=True)
    parser.add_argument("--bundle-id", required=True)
    parser.add_argument("--session", default="rnbase-hidden-geometry")
    parser.add_argument("--shutdown", action="store_true")
    capture(parser.parse_args())
