"""Replay the pinned e2e Slider coordinate sequences through iOS touch input."""

import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import subprocess
import tarfile
import time
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit, urlunsplit
from urllib.request import urlopen


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def near(actual, expected, tolerance=0.5):
    return math.isclose(actual, expected, abs_tol=tolerance)


def mapped_sources(source_map):
    if "sections" in source_map:
        for section in source_map["sections"]:
            yield from mapped_sources(section["map"])
    else:
        yield from zip(source_map["sources"], source_map["sourcesContent"])


def label(node):
    return node.get("contentDescription") or node.get("label")


def identified(snapshot, name):
    return next((node for node in snapshot["nodes"] if node.get("identifier") == name), {})


def output(snapshot):
    node = identified(snapshot, "slider-output")
    return node.get("value") or label(node)


class Replay:
    def __init__(self, args):
        self.args = args
        self.app = args.app.resolve()
        self.dir = args.evidence.resolve()
        self.dir.mkdir()
        metro = json.loads(args.metro.read_text())
        self.port = metro["port"]
        self.env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
        self.report = {
            "sourceCommit": (self.app / "source-commit.txt").read_text().strip(),
            "packages": {pkg: hashlib.sha256((self.app / f"rnbase-ui-{pkg}-0.1.0.tgz").read_bytes()).hexdigest()
                         for pkg in ("react", "utils")},
            "cases": {},
        }

    def device(self, *command):
        timeout = 100
        if "--timeout" in command:
            timeout = max(timeout, int(command[command.index("--timeout") + 1]) / 1000 + 15)
        result = subprocess.run(
            ["agent-device", *map(str, command), "--platform", "ios", "--udid", self.args.udid,
             "--session", self.args.session, "--json"],
            env=self.env, capture_output=True, text=True, timeout=timeout,
        )
        with (self.dir / "actions.ndjson").open("a") as log:
            print(json.dumps({"command": command, "stdout": result.stdout, "stderr": result.stderr}), file=log)
        require(result.returncode == 0, f"{command}: {result.stdout} {result.stderr}")
        return json.loads(result.stdout)["data"]

    def press(self, name):
        self.device("press", f"id={name}", "--settle")

    def ready(self, name, case, predicate):
        deadline = time.monotonic() + 35
        sample = None
        while time.monotonic() < deadline:
            snapshot = self.device("snapshot")
            raw = label(identified(snapshot, "slider-trace"))
            if raw:
                sample = json.loads(raw)
                if sample["name"] == case and sample["bounds"] and predicate(sample, snapshot):
                    (self.dir / f"{name}.snapshot.json").write_text(json.dumps(snapshot, indent=2))
                    return sample, output(snapshot)
            time.sleep(0.2)
        raise AssertionError(f"{name} did not settle. Last sample: {sample}")

    def initial(self, name, value, width, centers):
        if name != "overlap":
            self.press(f"case-{name}")
        display = " – ".join(map(str, value)) if isinstance(value, list) else str(value)
        reading, text = self.ready(
            f"{name}-initial", name,
            lambda row, snap: row["value"] == value and not row["commits"] and output(snap) == display,
        )
        track, thumbs = reading["bounds"]["track"], reading["bounds"]["thumbs"]
        require(near(track["width"], width) and near(track["height"], 20), f"{name}: track {track}")
        require(len(thumbs) == len(centers), f"{name}: wrong measured thumb count")
        for thumb, center in zip(thumbs, centers):
            require(near(thumb["width"], 20) and near(thumb["height"], 20), f"{name}: thumb {thumb}")
            require(near(thumb["x"] + 10 - track["x"], center), f"{name}: horizontal center {thumb}")
            require(near(thumb["y"], track["y"]), f"{name}: vertical alignment {thumb}")
        self.report["cases"][name] = {"initial": {**reading, "output": text}, "steps": []}
        self.save()
        return track

    def step(self, case, track, name, start, end, expected, index, reason):
        to_screen = lambda local: [round(track["x"] + local), round(track["y"] + 10)]
        begin, finish = to_screen(start), to_screen(end)
        command = ("press", *begin, "--settle") if start == end else (
            "gesture", "pan", *begin, finish[0] - begin[0], finish[1] - begin[1], 520, "--hold-ms", 80
        )
        self.device(*command)
        steps = self.report["cases"][case]["steps"]
        number = len(steps) + 1
        reading, text = self.ready(name, case, lambda row, _: len(row["commits"]) >= number and row["end"] is not None)
        steps.append({"name": name, "trackStart": [start, 10], "trackEnd": [end, 10],
                      "screenStart": begin, "screenEnd": finish, "action": list(command),
                      "reading": reading, "output": text})
        self.save()
        display = " – ".join(map(str, expected)) if isinstance(expected, list) else str(expected)
        require(reading["value"] == expected and text == display, f"{name}: expected {display}, received {text}")
        require(len(reading["commits"]) == number, f"{name}: wrong commit count")
        commit = reading["commits"][-1]
        require(commit["value"] == expected and commit["reason"] == reason, f"{name}: commit {commit}")
        require(reading["change"]["index"] == index, f"{name}: wrong active thumb {reading['change']}")
        if start != end and case != "inset":
            require(reading["firstChange"]["index"] == index, f"{name}: wrong initial active thumb")
        for contact, point in ((reading["start"], begin), (reading["end"], finish)):
            require(contact and near(contact["x"], point[0], 1) and near(contact["y"], point[1], 1),
                    f"{name}: observed touch {contact} differs from {point}")
        print(f"PASS {name}: {text}, thumb {index}", flush=True)

    def save(self):
        (self.dir / "checks.json").write_text(json.dumps(self.report, indent=2) + "\n")

    def verify_bundle(self, reading, modules=None, *, platform="ios", metro_host=None, utils_modules=(),
                      fixture_name="App.jsx"):
        bundle = urlsplit(reading["bundle"])
        hosts = (metro_host,) if metro_host else ("localhost", "127.0.0.1")
        require(bundle.hostname in hosts and bundle.port == self.port
                and bundle.path.endswith(".bundle"), f"Expected this run's Metro bundle: {bundle.geturl()}")
        params = dict(parse_qsl(bundle.query))
        require(params.get("platform") == platform, f"Expected the {platform} Metro bundle")
        params["excludeSource"] = "false"
        map_url = urlunsplit(bundle._replace(netloc=f"127.0.0.1:{self.port}",
                                            path=bundle.path.removesuffix(".bundle") + ".map",
                                            query=urlencode(params)))
        with urlopen(map_url, timeout=45) as response:
            sources = {unquote(path): body for path, body in mapped_sources(json.load(response))}

        rows = [json.loads(line) for line in (self.app / "resolution.ndjson").read_text().splitlines()]
        paths = {row["path"]: row for row in rows if row["platform"] == platform}
        expected = modules or ["@exports/slider/index.js", "slider/index.js", "slider/control/SliderControl.native.js",
                               "slider/thumb/SliderThumb.native.js", "slider/root/SliderRoot.native.js",
                               "slider/value/SliderValue.js"]
        source_checks = {}
        for package, entries in (("react", expected), ("utils", utils_modules)):
            if not entries:
                continue
            prefix = f"node_modules/@rnbase-ui/{package}/dist/native/"
            with tarfile.open(self.app / f"rnbase-ui-{package}-0.1.0.tgz") as archive:
                for suffix in entries:
                    path = prefix + suffix
                    public_name = None
                    if suffix.startswith("@exports/"):
                        public_name = suffix.split("/")[1]
                    if package == "utils":
                        public_name = suffix.removesuffix(".js")
                    if public_name:
                        require(paths[path]["name"] == f"@rnbase-ui/{package}/{public_name}",
                                f"Metro did not record the public {public_name} export")
                    sources_found = [body for name, body in sources.items() if name.endswith("/" + path)]
                    require(len(sources_found) == 1, f"Expected one bundled source for {path}")
                    sha = hashlib.sha256(sources_found[0].encode()).hexdigest()
                    original = archive.extractfile("package/dist/native/" + suffix).read()
                    require(sha == paths[path]["sha256"] == hashlib.sha256(original).hexdigest(),
                            f"{platform} bundle and packed bytes differ for {path}")
                    source_checks[suffix if package == "react" else f"utils/{suffix}"] = sha
        fixture = [body for name, body in sources.items() if name.endswith("/" + fixture_name)]
        require(len(fixture) == 1 and fixture[0].encode() == (self.app / fixture_name).read_bytes(),
                f"{platform} bundle and staged app fixture differ")
        self.report["metro"] = {"bundle": bundle.geturl(), "sourceMap": map_url, "modules": source_checks,
                                "fixtureSha256": hashlib.sha256(fixture[0].encode()).hexdigest()}
        self.save()

    def sliders(self):
        track = self.initial("overlap", [25, 30], 100, [25, 30])
        self.verify_bundle(self.report["cases"]["overlap"]["initial"])
        if self.args.baseline:
            self.step("overlap", track, "overlap-drag", 25, 100, [100, 100], 0, "drag")
        else:
            self.step("overlap", track, "overlap-drag", 25, 100, [25, 100], 1, "drag")

        track = self.initial("maximum", [100, 100], 100, [100, 100])
        self.step("maximum", track, "maximum-drag", 100, 50, [50, 100], 0, "drag")

        track = self.initial("inset", 30, 120, [40])
        self.step("inset", track, "inset-left-tap", 10, 10, 0, 0, "track-press")
        self.step("inset", track, "inset-right-tap", 110, 110, 100, 0, "track-press")
        self.step("inset", track, "inset-drag", 110, 90, 80, 0, "drag")

    def run(self):
        opened = self.device("open", self.args.bundle_id, "--metro-host", "127.0.0.1",
                             "--metro-port", self.port, "--foreground", "--relaunch", "--timeout", 90000)
        self.report["device"] = {key: opened[key] for key in ("device_udid", "model", "osVersion", "appBundleId")}
        self.save()
        self.sliders()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--udid", required=True)
    parser.add_argument("--bundle-id", required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--session", default="upstream-e2e-touch")
    parser.add_argument("--baseline", action="store_true")
    args = parser.parse_args()
    Replay(args).run()
