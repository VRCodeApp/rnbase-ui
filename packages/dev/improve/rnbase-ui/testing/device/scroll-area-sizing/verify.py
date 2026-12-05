"""Verify original ScrollArea assertions against measured Fabric and UIKit geometry."""

import argparse
import hashlib
import json
import math
from pathlib import Path
import tarfile


PIN = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
HERE = Path(__file__).resolve().parent
INSETS = HERE.parent / "scroll-area-insets/observations.json"


def read(file):
    return json.loads(file.read_text())


def near(actual, expected):
    assert math.isclose(actual, expected, abs_tol=0.34), (actual, expected)


def edge_distances(sample):
    viewport, content = (sample["frames"][name] for name in ("viewport", "content"))
    measured = {}
    for axis, index in (("x", 0), ("y", 1)):
        extent = max(0, content[index + 2] - viewport[index + 2])
        offset = viewport[index] - content[index]
        assert 0 <= offset <= extent, (axis, sample)
        measured[axis] = [offset, extent - offset]
    return measured


def flags(sample, expected):
    for name in ("root", "viewport"):
        state = sample["states"][name]
        for axis, (overflow, start, end) in zip("XY", expected):
            assert (state["hasOverflow" + axis], state["overflow" + axis + "Start"],
                    state["overflow" + axis + "End"]) == (overflow, start, end), (name, axis, state)


def track_measurements(samples):
    first, second = samples
    assert first["trackMeasurementsHeld"] == ["y"] and second["trackMeasurementsHeld"] == []
    assert all(sample["scrolls"] == 0 for sample in samples)
    for sample in samples:
        assert sample["frames"]["yBar"][3] == 192 and sample["frames"]["yThumb"][3] > 0
    near(first["frames"]["yThumb"][3], 40)
    near(second["frames"]["yThumb"][3], 38.4)
    assert [event["type"] for event in second["events"]].count("deliverTrack") == 1
    return [sample["frames"]["yThumb"][3] for sample in samples]


def viewport_layouts(row):
    return [event for event in row["events"]
            if event["type"] == "layout" and event["name"] == "viewport"]


def scrolls(row):
    return [event for event in row["events"] if event["type"] == "scroll"]


def matches_stock_scroll(row, axis, offset, viewport_extent):
    dimension = "width" if axis == "x" else "height"
    assert any(event["contentOffset"][axis] == offset
               and event["contentSize"][dimension] == 1000
               and event["layoutMeasurement"][dimension] == viewport_extent
               for event in scrolls(row)), (axis, offset, scrolls(row))


def audit(run, packs):
    observed = read(run / "observed.json")
    stopped = read(run / "metro-stopped.json")
    assert stopped["ok"] and stopped["port"]["status"] == "freed"
    assert read(run / "device/close.json")["data"]["shutdown"]["success"]
    modules = [json.loads(row) for row in (run / "app/resolution.ndjson").read_text().splitlines()]
    public = next(row for row in modules if row["name"] == "@rnbase-ui/react/scroll-area")
    assert public["platform"] == "ios" and "/dist/native/" in public["path"]
    assert (run / "app/App.jsx").read_bytes() == (HERE / "App.jsx.template").read_bytes().replace(
        b"__RNBASE_SOURCE__", observed["identity"]["fingerprint"].encode())
    for name in ("react", "utils"):
        archive = packs / f"{name}.tgz"
        assert hashlib.sha256(archive.read_bytes()).hexdigest() == observed["identity"]["packages"][name]["sha256"]
        prefix = f"node_modules/@rnbase-ui/{name}/"
        with tarfile.open(archive) as pack:
            for member in modules:
                if not member["path"].startswith(prefix):
                    continue
                installed = (run / "app" / member["path"]).read_bytes()
                assert hashlib.sha256(installed).hexdigest() == member["sha256"]
                assert pack.extractfile("package/" + member["path"].removeprefix(prefix)).read() == installed

    modes = observed["measurements"]
    hidden, revealed = modes["reveal"]
    assert hidden["frames"]["viewport"][2:] == [0, 0] and "yThumb" not in hidden["frames"]
    assert revealed["frames"]["viewport"][2:] == [200, 200] and revealed["frames"]["yThumb"][3] > 0
    assert hidden["scrolls"] == revealed["scrolls"] == 0
    before, interior, shrunk, regrown = modes["shrink"]
    at_start = ((True, False, True),) * 2
    fitting = ((False, False, False),) * 2
    flags(before, at_start)
    flags(interior, ((True, True, True),) * 2)
    flags(shrunk, fitting)
    flags(regrown, at_start)
    assert [edge_distances(row) for row in (before, interior, shrunk, regrown)] == [
        {"x": [0, 800], "y": [0, 800]}, {"x": [35, 765], "y": [7, 793]},
        {"x": [0, 0], "y": [0, 0]}, {"x": [0, 800], "y": [0, 800]},
    ]
    assert before["frames"]["corner"][2:] == regrown["frames"]["corner"][2:] == [10, 10]
    assert "corner" not in shrunk["frames"]
    assert viewport_layouts(before) == viewport_layouts(shrunk) == viewport_layouts(regrown)
    assert len(scrolls(shrunk)) > len(scrolls(interior))
    assert all(event["contentOffset"] == {"x": 0, "y": 0}
               for event in scrolls(shrunk)[len(scrolls(interior)):])

    empty, grown, small = modes["late"]
    for sample, expected in zip((empty, grown, small), (fitting, at_start, fitting)):
        flags(sample, expected)
        assert sample["scrolls"] == 0
    assert viewport_layouts(empty) == viewport_layouts(grown) == viewport_layouts(small)
    assert "content" not in empty["frames"] and grown["frames"]["content"][2:] == [1000, 1000]
    assert small["frames"]["content"][2:] == [100, 100]
    assert {"yBar", "yThumb"}.isdisjoint(empty["frames"]) and "yThumb" in grown["frames"]
    fit, = modes["fit"]
    flags(fit, fitting)
    assert "yBar" not in fit["frames"] and edge_distances(fit) == {"x": [0, 0], "y": [0, 0]}

    start, fifteen, thirty_five = modes["threshold"]
    flags(start, at_start)
    flags(fifteen, ((True, False, True), (True, True, True)))
    flags(thirty_five, ((True, True, True),) * 2)
    assert edge_distances(fifteen) == {"x": [15, 785], "y": [7, 793]}
    assert edge_distances(thirty_five) == {"x": [35, 765], "y": [7, 793]}
    matches_stock_scroll(fifteen, "x", 15, 200)
    matches_stock_scroll(fifteen, "y", 7, 200)
    matches_stock_scroll(thirty_five, "x", 35, 200)
    near(thirty_five["frames"]["xThumb"][0] - start["frames"]["xThumb"][0], 6.72)

    retained = read(INSETS)
    assert retained["upstreamRevision"] == PIN
    old = retained["fixed"]["modes"]
    overlay = old["overlay"]
    assert overlay["viewportAndContentSize"] == [200, 1000]
    for axis in "xy":
        assert overlay["axes"][axis]["trackLength"] == 200 and overlay["axes"][axis]["offset"] > 0
    assert retained["camoufox"]["overlay"]["padding"] == ["0px"] * 3
    for mode, line, size, margins in [("padding", 386, 200, (0, 8, 8)),
                                       ("barMargin", 428, 390, (11, 19, 0)),
                                       ("thumbMargin", 470, 200, (0, 8, 8))]:
        start_gap, end_gap, inset = margins
        assert old[mode]["upstreamLine"] == line
        original_inset = 11 if mode == "barMargin" else 8
        for dimension in ("width", "height"):
            css_length = retained["camoufox"][mode][dimension]
            assert css_length.endswith("px")
            near(float(css_length.removesuffix("px")), (size - 2 * original_inset) * size / 1000)
        for axis in "xy":
            values = old[mode]["axes"][axis]
            assert values["barStartGap"] == start_gap and values["barEndGap"] == end_gap
            assert values["trackLength"] == size - start_gap - end_gap
            near(values["thumbStartGapAtStart"], inset)
            near(values["thumbEndGapAtEnd"], inset)
            near(values["thumbLength"], (values["trackLength"] - 2 * inset) * size / 1000)
            assert values["offset"] == 1000 - size

    def summarize(mode):
        results = []
        for row in modes[mode]:
            frames = row["frames"]
            state = row["states"]["viewport"]
            results.append({
                "viewportSize": frames["viewport"][2:],
                "contentSize": frames["content"][2:] if "content" in frames else None,
                "cornerSize": frames["corner"][2:] if "corner" in frames else None,
                "verticalThumbLength": frames["yThumb"][3] if "yThumb" in frames else None,
                "overflow": [state["hasOverflowX"], state["hasOverflowY"]],
                "edges": [state[f"overflow{axis}{edge}"] for axis in "XY" for edge in ("Start", "End")],
                "edgeDistances": edge_distances(row) if "content" in frames else None,
                "stockOffsets": [[event["contentOffset"][axis] for axis in "xy"] for event in scrolls(row)],
            })
        return results

    return {
        "upstreamRevision": PIN,
        "identity": observed["identity"],
        "runtime": observed["runtime"],
        "publicModule": public,
        "nativeMeasurements": {
            106: summarize("reveal"), 147: track_measurements(modes["mount"]),
            176: track_measurements(modes["kept"]), 264: summarize("shrink"),
            561: summarize("late"), 773: summarize("threshold"), "fitControl": summarize("fit"),
        },
        "retainedInsetReceipt": "../scroll-area-insets/observations.json",
        "retainedInsetSource": retained["fixed"]["source"],
        "retainedInsetLines": [361, 386, 428, 470],
        "metroPortReleased": stopped["port"]["port"],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=Path)
    parser.add_argument("packs", type=Path)
    args = parser.parse_args()
    print(json.dumps(audit(args.run, args.packs), indent=2))
