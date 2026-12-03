"""Measure the public native anchor hook on a compatible iOS Fabric debug app."""

import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import time
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from urllib.request import urlopen


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def near(actual, expected):
    return math.isclose(actual, expected, abs_tol=0.5)


def rect_matches(rect, expected, origin):
    return rect is not None and all(
        near(rect[key] - (origin[key] if key in ("x", "y") else 0), value)
        for key, value in zip(("x", "y", "width", "height"), expected)
        if value is not None
    )


def bottom(rect):
    return rect["y"] + rect["height"]


def center_x(rect):
    return rect["x"] + rect["width"] / 2


def mapped_sources(source_map):
    if "sections" in source_map:
        for section in source_map["sections"]:
            yield from mapped_sources(section["map"])
    else:
        yield from zip(source_map["sources"], source_map["sourcesContent"])


class Replay:
    def __init__(self, args):
        self.args = args
        self.evidence = args.evidence.resolve()
        self.evidence.mkdir()
        metro = json.loads(args.metro.read_text())
        self.port = metro["port"]
        self.env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
        for name in ("source-commit.txt", "package-sha256.txt"):
            shutil.copyfile(args.app / name, self.evidence / name)
        self.checkpoints = {}

    def device(self, *command):
        result = subprocess.run(
            [
                "agent-device", *map(str, command), "--platform", "ios",
                "--udid", self.args.udid, "--session", self.args.session, "--json",
            ],
            env=self.env, text=True, capture_output=True, timeout=100,
        )
        with (self.evidence / "actions.ndjson").open("a") as log:
            print(json.dumps({"command": command, "stdout": result.stdout, "stderr": result.stderr}), file=log)
        require(result.returncode == 0, f"{command}: {result.stdout} {result.stderr}")
        return json.loads(result.stdout)["data"]

    def press(self, test_id):
        self.device("press", f"id={test_id}", "--settle")

    def check(self, name, scenario, anchor, popup, side, align="center", extra=lambda _: True):
        deadline = time.monotonic() + 20
        reading = None
        while time.monotonic() < deadline:
            snapshot = self.device("snapshot")
            trace = next((node for node in snapshot["nodes"] if node.get("identifier") == "anchor-trace"), {})
            label = trace.get("contentDescription") or trace.get("label")
            if label:
                reading = json.loads(label)
                boundary = reading["boundary"]
                if (
                    reading["scenario"] == scenario
                    and reading["mounted"] == (popup is not None)
                    and reading["isPositioned"] == (popup is not None)
                    and (side is None or reading["side"] == side) and reading["align"] == align
                    and rect_matches(reading["anchor"], anchor, boundary)
                    and (
                        reading["popup"] is None if popup is None
                        else rect_matches(reading["popup"], popup, boundary)
                    )
                    and extra(reading)
                ):
                    self.checkpoints[name] = reading
                    (self.evidence / "checkpoints.json").write_text(json.dumps(self.checkpoints, indent=2))
                    (self.evidence / f"{name}.json").write_text(json.dumps(snapshot, indent=2))
                    print(f"PASS {name}", flush=True)
                    return
            time.sleep(0.2)
        raise AssertionError(f"{name} did not settle to {side}/{align}, popup={popup}. Last sample: {reading}")

    def verify_resolution(self):
        log = self.args.app / "resolution.ndjson"
        shutil.copyfile(log, self.evidence / log.name)
        rows = [json.loads(line) for line in log.read_text().splitlines()]
        files = {row["path"]: row for row in rows if row["platform"] == "ios"}
        entry = "node_modules/@rnbase-ui/react/dist/native/internals/"
        for name in ("useAnchorPositioning.native.js", "useNativeAnchoredLayout.native.js"):
            require(entry + name in files, f"iOS Metro did not resolve the native {name}")
        require(
            any(row["name"] == "@rnbase-ui/react/internals/useAnchorPositioning"
                for row in files.values()),
            "The fixture did not load the declared native package export",
        )
        for path, row in files.items():
            path = Path(path)
            original = self.args.build / "npm" / path.relative_to("node_modules")
            actual = hashlib.sha256(original.read_bytes()).hexdigest()
            require(actual == row["sha256"], f"Metro read different bytes from {original}")
        print(f"Verified {len(files)} iOS-resolved package modules against the built checkout", flush=True)

        urls = {row["bundle"] for row in self.checkpoints.values()}
        require(len(urls) == 1 and None not in urls, f"Unexpected bundle URLs {urls}")
        bundle = urlsplit(urls.pop())
        require(bundle.scheme == "http" and bundle.hostname in ("localhost", "127.0.0.1")
                and bundle.port == self.port and bundle.path.endswith(".bundle"),
                f"The iOS app did not load the staged Metro bundle: {bundle.geturl()}")
        map_path = f"{bundle.path.removesuffix('.bundle')}.map"
        options = dict(parse_qsl(bundle.query))
        options["excludeSource"] = "false"
        map_url = urlunsplit(bundle._replace(path=map_path, query=urlencode(options)))
        with urlopen(map_url, timeout=30) as response:
            source_map = json.load(response)
        sources = dict(mapped_sources(source_map))
        source_checks = {}
        for suffix in ("useAnchorPositioning.native.js", "useNativeAnchoredLayout.native.js"):
            matches = {path: body for path, body in sources.items()
                       if path.endswith(f"/internals/{suffix}")}
            require(len(matches) == 1, f"Expected one Metro source for {suffix}: {matches.keys()}")
            name, contents = matches.popitem()
            sha256 = hashlib.sha256(contents.encode()).hexdigest()
            require(sha256 == files[entry + suffix]["sha256"], f"Metro bundled different bytes for {name}")
            source_checks[name] = sha256
        (self.evidence / "bundle-sources.json").write_text(json.dumps({
            "bundle": bundle.geturl(), "map": map_url, "sources": source_checks,
        }, indent=2))

    def run_cases(self):
        lower = (100, 250, 20, 20)
        center = (100, 100, 40, 20)
        edge = (-35, 100, 40, 20)
        growth = (100, 180, 20, 20)
        for name, short, align in (
            ("alignment-lock", (120, 260, 100, 10), "end"),
            ("alignment-free", (120, 250, 100, 10), "start"),
        ):
            self.check(f"{name}-initial", name, lower, (120, 170, 100, 100), "right", "end")
            self.press("shrink")
            self.check(f"{name}-shrunk", name, lower, short, "right", align)
            self.press("next-case")
        for name, y, side in (("side-lock", 240, "top"), ("side-free", 270, "bottom")):
            self.check(f"{name}-initial", name, lower, (60, 150, 100, 100), "top")
            self.press("shrink")
            self.check(f"{name}-shrunk", name, lower, (60, y, 100, 10), side)
            self.press("next-case")

        def centered_arrow(reading):
            arrow = reading["arrow"]
            return (
                arrow is not None and near(arrow["width"], 10) and near(arrow["height"], 5)
                and near(center_x(arrow), center_x(reading["anchor"]))
                and near(bottom(arrow), bottom(reading["popup"]))
            )

        self.check("arrow-center-initial", "arrow-center", center, (20, 50, 200, 50), "top",
                   extra=lambda reading: reading["arrow"] is None)
        self.press("toggle-arrow")
        self.check("arrow-center-mounted", "arrow-center", center, (20, 50, 200, 50), "top",
                   extra=centered_arrow)
        self.press("next-case")

        self.check("anchor-switch-initial", "anchor-switch", (100, -1000, 40, 20),
                   (20, None, 200, 50), None,
                   extra=lambda reading: bottom(reading["popup"]) < 0 and reading["arrow"] is None)
        self.press("toggle-arrow")
        self.check("anchor-switch-mounted", "anchor-switch", center, (20, 50, 200, 50), "top",
                   extra=centered_arrow)
        self.press("next-case")

        self.check("arrow-unmount-initial", "arrow-unmount", edge, (5, 50, 200, 50), "top")
        self.press("toggle-arrow")
        self.check("arrow-unmount-mounted", "arrow-unmount", edge, (-5, 50, 200, 50), "top",
                   extra=lambda reading: reading["arrow"] is not None)
        self.press("toggle-arrow")
        self.check("arrow-unmount-removed", "arrow-unmount", edge, (5, 50, 200, 50), "top",
                   extra=lambda reading: reading["arrow"] is None)
        self.press("next-case")

        self.check("capped-growth-initial", "capped-growth", growth, (60, 200, 100, 20), "bottom")
        self.press("grow")
        self.check("capped-growth-grown", "capped-growth", growth, (60, 5, 100, 175), "top",
                   extra=lambda reading: reading["layoutHeights"] == [20, 95, 175]
                   and near(reading["content"]["height"], 600))
        self.press("next-case")

        self.check("reopen-initial", "reopen", lower, (60, 150, 100, 100), "top")
        self.press("close")
        self.check("reopen-closed", "reopen", lower, None, "bottom")
        self.press("shrink")
        self.check("reopen-shrunk-while-closed", "reopen", lower, None, "bottom",
                   extra=lambda reading: reading["shrunk"])
        self.press("reopen")
        self.check("reopen-open", "reopen", lower, (60, 270, 100, 10), "bottom")

    def run(self):
        close_flags = ["--shutdown"] if self.args.shutdown else []
        self.device("open", self.args.bundle_id, "--metro-host", "127.0.0.1",
                    "--metro-port", self.port, "--foreground",
                    "--relaunch", "--timeout", 90000)
        try:
            self.run_cases()
            self.verify_resolution()
        finally:
            self.device("close", *close_flags)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--build", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--udid", required=True)
    parser.add_argument("--bundle-id", required=True)
    parser.add_argument("--session", default="rnbase-anchor-ios")
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--shutdown", action="store_true")
    Replay(parser.parse_args()).run()
