"""Check Meter and Progress geometry from committed Fabric hosts on iOS."""

import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import subprocess
import tarfile
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit, urlunsplit
from urllib.request import urlopen


def require(condition, description):
    if not condition:
        raise AssertionError(description)


def near(actual, expected):
    # Allow one pixel of measurement rounding on the 3x target.
    return math.isclose(actual, expected, abs_tol=0.34)


def measured(row):
    root, track, indicator = (row[name] for name in ("root", "track", "indicator"))
    return {
        "rootWidth": root["width"],
        "trackWidth": track["width"],
        "trackHeight": track["height"],
        "trackLeading": track["x"] - root["x"],
        "leading": indicator["x"] - track["x"],
        "top": indicator["y"] - track["y"],
        "width": indicator["width"],
        "height": indicator["height"],
    }


def check_geometry(trace):
    require(trace["renderer"] == "Fabric", "Expected committed Fabric hosts")
    require(trace["direction"] == "ltr", "The pinned leading-edge check expects LTR")
    expected = {
        # value, root and track width, leading, indicator width and height
        "meter-33": (33, 100, 0, 33, 14),
        "meter-0": (0, 100, 0, 0, 14),
        "meter-scaled": (33, 200, 0, 66, 14),
        "meter-offset": (33, 100, 7, 33, 14),
        "progress-33": (33, 100, 0, 33, 14),
        "progress-0": (0, 100, 0, 0, 14),
        "progress-indeterminate": (None, 100, 0, 100, 0),
    }
    require(trace["rows"].keys() == expected.keys(), "Expected all seven fixture rows")
    for name, (value, width, shift, filled, height) in expected.items():
        row = trace["rows"][name]
        require(row["value"] == value, f"{name} used a different range value")
        actual = measured(row)
        want = dict(rootWidth=width, trackWidth=width, trackHeight=14, trackLeading=0,
                    leading=shift, top=0, width=filled, height=height)
        for key, number in want.items():
            require(near(actual[key], number), f"{name} {key}: expected {number}, measured {actual[key]}")

    meter = measured(trace["rows"]["meter-33"])
    scaled = measured(trace["rows"]["meter-scaled"])
    offset = measured(trace["rows"]["meter-offset"])
    require(near(scaled["width"], 2 * meter["width"]) and not near(scaled["width"], meter["width"]),
            "The wider track must distinguish a percentage from fixed 33pt sizing")
    require(not near(offset["leading"], meter["leading"]),
            "The offset control must distinguish a leading inset from zero")
    return {name: measured(row) for name, row in trace["rows"].items()}


def mapped_sources(source_map):
    if "sections" in source_map:
        for section in source_map["sections"]:
            yield from mapped_sources(section["map"])
    else:
        yield from zip(source_map["sources"], source_map["sourcesContent"])


def verify_sources(app, url, port):
    bundle = urlsplit(url)
    require(bundle.scheme == "http" and bundle.hostname in ("localhost", "127.0.0.1")
            and bundle.port == port and bundle.path.endswith(".bundle"),
            f"The device did not load the staged Metro bundle: {url}")
    options = dict(parse_qsl(bundle.query))
    options["excludeSource"] = "false"
    source_map = urlunsplit(bundle._replace(path=bundle.path.removesuffix(".bundle") + ".map",
                                           query=urlencode(options)))
    with urlopen(source_map, timeout=45) as response:
        sources = {unquote(path): body for path, body in mapped_sources(json.load(response))}
    resolved = {row["path"]: row for row in
                map(json.loads, (app / "resolution.ndjson").read_text().splitlines())
                if row["platform"] == "ios"}
    prefix = "node_modules/@rnbase-ui/react/dist/native/"
    modules = {}

    def bundled(suffix):
        matches = [body for name, body in sources.items() if name.endswith("/" + suffix)]
        require(len(matches) == 1, f"Expected one Metro source for {suffix}")
        return matches[0].encode()

    with tarfile.open(app / "rnbase-ui-react-0.1.0.tgz") as archive:
        for family, component in (("meter", "Meter"), ("progress", "Progress")):
            export = f"@exports/{family}/index.js"
            require(resolved[prefix + export]["name"] == f"@rnbase-ui/react/{family}",
                    f"Expected the public {component} entry on iOS")
            for path in (export, f"{family}/root/{component}Root.native.js",
                         f"{family}/track/{component}Track.js",
                         f"{family}/indicator/{component}Indicator.native.js"):
                source = bundled(prefix + path)
                require(source == archive.extractfile("package/dist/native/" + path).read(),
                        f"Packed and bundled bytes differ for {path}")
                sha = hashlib.sha256(source).hexdigest()
                require(sha == resolved[prefix + path]["sha256"], f"Incorrect Metro resolution for {path}")
                modules[path] = sha
    fixture = bundled("App.jsx")
    require(fixture == (app / "App.jsx").read_bytes(), "Metro bundled a different fixture")
    return {"bundle": url, "sourceMap": source_map, "modules": modules,
            "fixtureSha256": hashlib.sha256(fixture).hexdigest()}


def run(args):
    metro = json.loads(args.metro.read_text())
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
    args.evidence.mkdir()

    def device(*command):
        result = subprocess.run(
            ["agent-device", *map(str, command), "--platform", "ios", "--udid", args.udid,
             "--session", args.session, "--json"],
            env=env, capture_output=True, text=True, timeout=100,
        )
        with (args.evidence / "actions.ndjson").open("a") as log:
            print(json.dumps({"command": command, "stdout": result.stdout, "stderr": result.stderr}), file=log)
        require(result.returncode == 0, f"{command}: {result.stdout} {result.stderr}")
        return json.loads(result.stdout)["data"]

    opened = device("open", args.bundle_id, "--metro-host", "127.0.0.1", "--metro-port", metro["port"],
                    "--foreground", "--relaunch", "--timeout", 90000)
    try:
        device("wait", "id=measure-ranges", 30000)
        device("press", "id=measure-ranges", "--settle")
        device("wait", "id=range-trace", 15000)
        snapshot = device("snapshot")
        node = next(item for item in snapshot["nodes"] if item.get("identifier") == "range-trace")
        trace = json.loads(node.get("contentDescription") or node["label"])
        (args.evidence / "snapshot.json").write_text(json.dumps(snapshot, indent=2) + "\n")
        (args.evidence / "trace.json").write_text(json.dumps(trace, indent=2) + "\n")
        root_values = {item["identifier"].removesuffix("-root"): item.get("value")
                       for item in snapshot["nodes"] if (item.get("identifier") or "").endswith("-root")}
        for name, reading in trace["rows"].items():
            value = reading["value"]
            expected_value = "indeterminate progress" if value is None else f"{value}%"
            require(root_values.get(name) == expected_value,
                    f"{name}: expected native AX value {expected_value}, saw {root_values.get(name)}")
        report = {
            "sourceCommit": (args.app / "source-commit.txt").read_text().strip(),
            "device": {key: opened[key] for key in ("device_udid", "model", "osVersion", "appBundleId")},
            "packages": {package: hashlib.sha256((args.app / f"rnbase-ui-{package}-0.1.0.tgz").read_bytes()).hexdigest()
                         for package in ("react", "utils")},
            "raw": trace["rows"],
            "accessibilityValues": root_values,
            "renderer": trace["renderer"],
            "direction": trace["direction"],
            "observations": check_geometry(trace),
            "metro": verify_sources(args.app, trace["bundle"], metro["port"]),
        }
        (args.evidence / "observations.json").write_text(json.dumps(report, indent=2) + "\n")
        for name, geometry in report["observations"].items():
            print(f"PASS {name}: {geometry}", flush=True)
    finally:
        device("close", *(["--shutdown"] if args.shutdown else []))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--udid", required=True)
    parser.add_argument("--bundle-id", required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--session", default="rnbase-range-indicators")
    parser.add_argument("--shutdown", action="store_true")
    run(parser.parse_args())
