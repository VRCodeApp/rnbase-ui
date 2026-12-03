"""Verify the two matched iOS captures and the pinned browser box-model values."""

import argparse
import hashlib
import json
import math
from pathlib import Path
import tarfile

from capture import MODES, PROTOCOL, read, sha

PIN = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
LINES = {"overlay": 361, "padding": 386, "barMargin": 428, "thumbMargin": 470}
INSETS = {"padding": (8, 8), "thumbMargin": (8, 8), "asymmetric": (10, 24)}
MODULES = {
    "@exports/scroll-area/index.js", "scroll-area/root/ScrollAreaRoot.native.js",
    "scroll-area/root/ScrollAreaRootContext.native.js", "scroll-area/scrollbar/ScrollAreaScrollbar.native.js",
    "scroll-area/scrollbar/ScrollAreaScrollbarContext.native.js", "scroll-area/thumb/ScrollAreaThumb.native.js",
    "scroll-area/viewport/ScrollAreaViewport.native.js",
}


def near(actual, expected):
    assert math.isclose(actual, expected, abs_tol=0.34), (actual, expected)


def audit(run, packs, fixed):
    identity = read(run / "package-bytes.json")
    fixture = (Path(__file__).parent / "App.jsx.template").read_bytes()
    staged = run / "app/App.jsx"
    assert staged.read_bytes() == fixture.replace(b"__RNBASE_SOURCE__", identity["fingerprint"].encode())
    identity["appFixture"] = sha(staged)
    events = [json.loads(row["msg"][len(PROTOCOL):]) for line in (run / "client.ndjson").read_text().splitlines()
              if (row := json.loads(line))["msg"].startswith(PROTOCOL)]
    assert [(event["mode"], event["source"], event["fabric"]) for event in events if event["type"] == "mount"] == [
        (mode, identity["fingerprint"], True) for mode in MODES]
    metro_stop = read(run / "metro-stopped.json")
    assert metro_stop["ok"] and metro_stop["port"]["status"] == "freed"
    assert read(run / "close.json")["success"] and not (run / "errors.ndjson").stat().st_size
    restoration = read(run / "restoration.json")
    assert restoration["power"] == "Shutdown" and restoration["originalPreferencesRestored"]
    assert restoration["agentSessionClosed"] == "scroll-area-insets"

    reports = {}
    for mode in MODES:
        lane = [event for event in events if event["mode"] == mode]
        bounds = [event for event in lane if event["type"] == "bounds"]
        start, end = bounds[0], bounds[-1]
        size = 390 if mode == "barMargin" else 200
        extent = 1000 - size
        assert start["offsets"] == {"x": 0, "y": 0}
        for reading in (start, end):
            viewport, content = (reading["bounds"][key] for key in ("viewport", "content"))
            assert viewport[2:] == [size, size] and content[2:] == [1000, 1000]
            for axis, index in (("x", 0), ("y", 1)):
                near(viewport[index] - content[index], reading["offsets"][axis])

        snapshot = read(run / f"{mode}-snapshot.json")
        status, = [node["label"] for node in snapshot["data"]["nodes"] if node.get("identifier") == "status"]
        assert status == f"{mode} {end['offsets']['x']:.2f} {end['offsets']['y']:.2f}", status
        grants = [event["axis"] for event in lane if event["type"] == "grant"]
        assert grants == ([] if mode == "overlay" else ["x", "y"]), (mode, grants)
        report = {"viewportAndContentSize": [size, 1000], "status": status, "axes": {}}
        if mode in LINES:
            report["upstreamLine"] = LINES[mode]
        for axis, index in (("x", 0), ("y", 1)):
            dimension = "width" if axis == "x" else "height"
            scroll_events = [event for event in lane if event["type"] == "scroll" and event["axis"] == axis]
            assert scroll_events and all(
                event["layoutMeasurement"][dimension] == size and event["contentSize"][dimension] == 1000
                and event["responderIgnoreScroll"] == (mode != "overlay") for event in scroll_events
            ), (mode, axis, scroll_events)
            assert scroll_events[-1]["contentOffset"][axis] == end["offsets"][axis]
            dimension_index = index + 2
            bar = start["bounds"][axis + "Bar"]
            viewport = start["bounds"]["viewport"]
            bar_start = bar[index] - viewport[index]
            bar_end = viewport[index] + size - bar[index] - bar[dimension_index]
            track = bar[dimension_index]
            if mode == "overlay":
                assert 0 < end["offsets"][axis] < extent and axis + "Thumb" not in start["bounds"]
                assert bar_start == bar_end == 0 and track == 200 and bar[3 - index] == 10
                report["axes"][axis] = {"trackLength": track, "trackThickness": 10, "offset": end["offsets"][axis]}
                continue
            assert end["offsets"][axis] == extent
            expected_bar_margin = 11 if mode == "barMargin" else 0
            assert bar_start == expected_bar_margin and bar_end == expected_bar_margin + 8
            start_thumb = start["bounds"][axis + "Thumb"]
            end_thumb = end["bounds"][axis + "Thumb"]
            leading = start_thumb[index] - bar[index]
            trailing = bar[index] + track - end_thumb[index] - end_thumb[dimension_index]
            length = start_thumb[dimension_index]
            if fixed:
                expected_start, expected_end = INSETS.get(mode, (0, 0))
                expected_length = (track - expected_start - expected_end) * size / 1000
            else:
                margin = {"thumbMargin": 8, "asymmetric": 3}.get(mode, 0)
                expected_start, expected_end = margin, -margin
                expected_length = track * size / 1000
            near(leading, expected_start)
            near(trailing, expected_end)
            near(length, expected_length)
            near(end_thumb[dimension_index], length)
            report["axes"][axis] = {
                "trackLength": track, "barStartGap": bar_start, "barEndGap": bar_end,
                "thumbLength": length, "thumbStartGapAtStart": leading, "thumbEndGapAtEnd": trailing,
                "initialThumbBounds": start_thumb, "finalThumbBounds": end_thumb, "offset": extent,
            }
        reports[mode] = report

    resolved = [json.loads(line) for line in (run / "app/resolution.ndjson").read_text().splitlines()]
    native_root = "node_modules/@rnbase-ui/react/dist/native/"
    modules = {entry["path"].removeprefix(native_root): entry for entry in resolved if entry["path"].startswith(native_root)}
    public = modules["@exports/scroll-area/index.js"]
    assert public["name"] == "@rnbase-ui/react/scroll-area"
    with tarfile.open(packs / "react.tgz") as pack:
        for module in MODULES:
            entry = modules[module]
            installed = run / "app" / entry["path"]
            assert entry["platform"] == "ios" and sha(installed) == entry["sha256"]
            assert installed.read_bytes() == pack.extractfile("package/dist/native/" + module).read()
    for package in ("react", "utils"):
        assert identity["packages"][package]["sha256"] == sha(packs / f"{package}.tgz")
    return {**identity, "bundleSha256": sha(run / "ios.bundle"), "device": read(run / "device.json"),
            "modules": {module: modules[module]["sha256"] for module in sorted(MODULES)},
            "restoration": {**restoration, "metroPortReleased": metro_stop["port"]["port"]}, "modes": reports}


def web_files(archive):
    with tarfile.open(archive) as pack:
        return {file.name: hashlib.sha256(pack.extractfile(file).read()).hexdigest()
                for file in pack if file.isfile() and file.name.startswith("package/dist/web/")}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("before_packs", type=Path)
    parser.add_argument("fixed", type=Path)
    parser.add_argument("fixed_packs", type=Path)
    parser.add_argument("browser", type=Path)
    args = parser.parse_args()
    before = audit(args.before, args.before_packs, False)
    fixed = audit(args.fixed, args.fixed_packs, True)
    assert before["device"] == fixed["device"]
    assert before["restoration"]["retainedExecutableSha256"] == fixed["restoration"]["retainedExecutableSha256"]
    web = read(args.browser)
    assert web["overlay"]["padding"] == ["0px"] * 3
    for mode, size, inset in (("padding", 200, 8), ("barMargin", 390, 11), ("thumbMargin", 200, 8)):
        expected = f"{(size - 2 * inset) * (size / 1000)}px"
        assert web[mode]["width"] == web[mode]["height"] == expected, (mode, web[mode])
    byte_counts = {}
    for package in ("react", "utils"):
        files = web_files(args.before_packs / f"{package}.tgz")
        assert files and files == web_files(args.fixed_packs / f"{package}.tgz")
        byte_counts[package] = len(files)
    print(json.dumps({"upstreamRevision": PIN, "before": before, "fixed": fixed,
                      "camoufox": web, "identicalPackedWebFiles": byte_counts}, indent=2))
