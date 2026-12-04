"""Verify the packed and mounted Viewport anchor matrices and their controls."""
from collections import Counter
import hashlib
from itertools import product
import json
from pathlib import Path
import re
import sys
import tarfile


HERE = Path(__file__).resolve().parent
FAMILIES = ("Menu", "Popover", "PreviewCard", "Tooltip")
SIDES = ("top", "bottom", "left", "right", "inline-start", "inline-end")
DIRECTIONS = ("ltr", "rtl")
SIZES = ((80, 40), (116, 64))
MODES = ("baseline", "shifted-side", "stale-size", "ignore-direction")
MEASUREMENTS = ("rect", "window")
MODULE = "package/dist/native/internals/useNativeAnchoredLayout.native.js"
TITLE = re.compile(r"^anchors the popup for side=(\S+) in (ltr|rtl) mode$")


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def edge(side, direction):
    if side == "inline-start":
        return "left" if direction == "ltr" else "right"
    if side == "inline-end":
        return "right" if direction == "ltr" else "left"
    return side


def origin(trigger, size, physical):
    x, y, width, height = trigger
    w, h = size
    return {
        "top": (x + (width - w) / 2, y - h),
        "bottom": (x + (width - w) / 2, y + height),
        "left": (x - w, y + (height - h) / 2),
        "right": (x + width, y + (height - h) / 2),
    }[physical]


def expected_origin(trigger, size, side, direction, mode):
    physical = edge(side, "ltr" if mode == "ignore-direction" else direction)
    x, y = origin(trigger, SIZES[0] if mode == "stale-size" else size, physical)
    return x + (9 if mode == "shifted-side" and physical == "left" else 0), y


def renderer(run, mode):
    report = json.loads((run / "jest.json").read_text())
    assert len(report["testResults"]) == 1
    receipts = {}
    for result in report["testResults"][0]["assertionResults"]:
        match = TITLE.fullmatch(result["title"])
        if not match:
            continue
        side, direction = match.groups()
        family, = [name for name in FAMILIES if f"<{name}.Viewport />" in result["fullName"]]
        key = family, side, direction
        assert key not in receipts
        failed = any(expected_origin((140, 124, 40, 24), size, side, direction, mode) !=
                     expected_origin((140, 124, 40, 24), size, side, direction, "baseline") for size in SIZES)
        assert result["status"] == ("failed" if failed else "passed"), result
        receipts[key] = result["status"]
    assert set(receipts) == set(product(FAMILIES, SIDES, DIRECTIONS))
    return dict(Counter(receipts.values()))


def same_bounds(actual, expected):
    return all(abs(x - y) <= 0.5 for x, y in zip(actual, expected, strict=True))


def device(samples, mode):
    assert len(samples) == 96
    frames_by_case = {}
    failures = []
    for index, (row, (family, side, direction, size)) in enumerate(
        zip(samples, product(FAMILIES, SIDES, DIRECTIONS, SIZES), strict=True)
    ):
        assert row["index"] == index // 2
        assert (row["family"], row["side"], row["direction"], tuple(row["size"])) == (family, side, direction, size)
        assert row["stable"] and row["sameHosts"], row
        assert row["placement"] == [side, "center"], row
        key = f"{side}/{direction}"
        for measurement in MEASUREMENTS:
            frames = {name: item[measurement] for name, item in row["frames"].items()}
            trigger = frames["trigger"]
            popup = frames["popup"]
            assert same_bounds(trigger, (140, 124, 40, 24)), row
            assert same_bounds(popup[2:], size), row
            assert all(same_bounds(frames[name], popup) for name in ("positioner", "viewport", "content")), row
            assert same_bounds(popup[:2], expected_origin(trigger, size, side, direction, mode)), row
            if measurement == "rect":
                frames_by_case.setdefault(key, {}).setdefault(family, []).append(popup)
                if not same_bounds(popup[:2], expected_origin(trigger, size, side, direction, "baseline")):
                    failures.append({"family": family, "side": side, "direction": direction, "size": size})
            else:
                assert all(same_bounds(bounds, row["frames"][name]["rect"]) for name, bounds in frames.items()), row

    matrix = {}
    for key, values in frames_by_case.items():
        pairs = list(values.values())
        assert all(pair == pairs[0] for pair in pairs), (key, values)
        matrix[key] = pairs[0]
    same_direction = {side: matrix[f"{side}/ltr"] == matrix[f"{side}/rtl"] for side in SIDES}
    assert same_direction == {side: side in SIDES[:4] or mode == "ignore-direction" for side in SIDES}
    return {"samples": len(samples), "families": FAMILIES, "measurementAPIs": ("getBoundingClientRect", "measureInWindow"),
            "triggerBounds": samples[0]["frames"]["trigger"]["window"], "hostsRetainedAcrossResize": True,
            "popupBoundsBySideDirection": matrix,
            "sameBoundsInBothDirections": [side for side in SIDES if same_direction[side]],
            "differentBoundsByDirection": [side for side in SIDES if not same_direction[side]],
            "sameAsBaseline": len(samples) - len(failures),
            "differentFromBaseline": len(failures),
            "differentCases": sorted({f"{row['side']}/{row['direction']}" for row in failures}),
            "differentSizes": sorted({row["size"] for row in failures})}


def verify(root):
    results = {}
    baseline_members = None
    for mode in MODES:
        run = root / mode
        path = run / "capture.json"
        capture = json.loads(path.read_text())
        identity = capture["identity"]
        assert identity["fixtureSha256"] == sha(HERE / "App.jsx.template")
        assert identity["reactNativeVersion"] == "0.88.1"
        assert identity["runtime"]["fabric"] and identity["runtime"]["hermes"]
        assert capture["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
        assert not (run / "runtime-errors.jsonl").read_text().strip()
        for name, package in identity["packages"].items():
            archive, = (run / "archives").glob(f"rnbase-ui-{name}-*.tgz")
            assert sha(archive) == package["archiveSha256"] and package["metroMatchedNativeModules"] > 0
        react, = (run / "archives").glob("rnbase-ui-react-*.tgz")
        with tarfile.open(react) as archive:
            members = {member.name: hashlib.sha256(archive.extractfile(member).read()).hexdigest()
                       for member in archive if member.isfile()}
        if mode == "baseline":
            baseline_members = members
        else:
            baseline = results["baseline"]
            assert members.keys() == baseline_members.keys()
            assert [name for name in members if members[name] != baseline_members[name]] == [MODULE]
            assert capture["device"] == baseline["device"] and capture["retainedSha256"] == baseline["retainedSha256"]
            assert identity["packages"]["utils"] == baseline["identity"]["packages"]["utils"]
        results[mode] = {key: value for key, value in capture.items() if key != "trials"} | {
            "captureSha256": sha(path), "anchorModuleSha256": members[MODULE],
            "renderer": renderer(run, mode), "bounds": device(capture["trials"], mode),
        }
    return results


if __name__ == "__main__":
    print(json.dumps(verify(Path(sys.argv[1])), indent=2))
