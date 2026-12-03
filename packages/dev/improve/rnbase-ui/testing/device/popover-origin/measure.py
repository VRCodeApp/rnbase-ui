"""Verify placement and infer the pivot from paired Fabric screenshot pixels."""

import argparse
import hashlib
import json
from pathlib import Path

from PIL import Image, ImageChops


COLORS = {"anchor": "#ff8800", "popup": "#11aa22", "magenta": "#ff00ff", "cyan": "#00ddff"}
CASES = ("local-dir-rtl", "local-style-rtl", "left-end-gap", "bottom-start-gap", "caller-origin")
SCALE = (0.5, 1.5)
SOURCES = {
    "baseline": ("6830ce594c213c06588d8b523a8229a401f5b680",
                 "4605a2fbef01c8164eae1063cd38e5e6562892ef4849e29753aed7887661c27d"),
    "candidate": ("6ef77231ddb88d0cc3d04129e63428b2ea5b8153",
                  "8af248b7d7f24e2c6b66baba64798fae7edc95cf66cfd8093c9184c78b04d74c"),
}
UTILS = "5767dd91626874f135f96587dbc281306131311a87a313e388cc246a91f8cd07"


def close(actual, expected, tolerance=0.4):
    assert len(actual) == len(expected)
    assert all(abs(a - e) <= tolerance for a, e in zip(actual, expected)), (actual, expected)


def bounds(image, color, pixels_per_point, region):
    x, y, _, _ = region
    crop = image.crop(region)
    difference = ImageChops.difference(crop, Image.new("RGB", crop.size, color))
    r, g, b = difference.split()
    mask = ImageChops.lighter(ImageChops.lighter(r, g), b).point(lambda value: 255 if value == 0 else 0)
    edge = mask.getbbox()
    assert edge is not None, (color, region)
    left, top, right, bottom = edge
    return [(x + left) / pixels_per_point, (y + top) / pixels_per_point,
            (right - left) / pixels_per_point, (bottom - top) / pixels_per_point]


def measure(path):
    with Image.open(path) as screenshot:
        image = screenshot.convert("RGB")
    ratio = image.width / 390
    assert ratio == 3, image.size
    rows = {}
    for index, name in enumerate(CASES):
        top = 120 + 112 * index
        cells = []
        for left, right in ((0, 190), (190, 390)):
            region = tuple(round(value * ratio) for value in (left, top, right, top + 112))
            cells.append({key: bounds(image, color, ratio, region) for key, color in COLORS.items()})
        control, scaled = cells
        delta = [scaled["anchor"][axis] - control["anchor"][axis] for axis in range(2)]
        close(delta, [160, 0])
        close(control["anchor"][2:], [72, 36])
        close(scaled["anchor"][2:], [72, 36])
        close(control["popup"][2:], [52, 24])
        close(scaled["popup"][2:], [26, 36])
        placement = [control["popup"][axis] - control["anchor"][axis] for axis in range(2)]
        origin_by_marker = {}
        for shape in ("popup", "magenta", "cyan"):
            close(scaled[shape][2:], [control[shape][axis + 2] * factor for axis, factor in enumerate(SCALE)])
            # Remove the anchor separation, then solve scaled = scale * local + (1 - scale) * pivot.
            pivot = []
            for axis, factor in enumerate(SCALE):
                start = control["popup"][axis]
                local = control[shape][axis] - start
                painted = scaled[shape][axis] - delta[axis] - start
                pivot.append(round((painted - local * factor) / (1 - factor), 3))
            origin_by_marker[shape] = pivot
        rows[name] = {"placementFromAnchor": placement, "pivotByShape": origin_by_marker}
    return {"size": list(image.size), "pixelsPerPoint": ratio, "rows": rows}


def verify(kind, rows):
    rtls = (([0, 36], [26, 12]) if kind == "baseline" else ([20, 36], [52, 0]))
    default = [26, 12]
    expected = {
        "local-dir-rtl": rtls,
        "local-style-rtl": rtls,
        "left-end-gap": ([-59, 12], default if kind == "baseline" else [59, 24]),
        "bottom-start-gap": ([0, 43], default if kind == "baseline" else [0, -7]),
        "caller-origin": ([0, 36], [13, 10]),
    }
    for name, (placement, pivot) in expected.items():
        print(f"{kind} {name} {rows[name]['placementFromAnchor']} {rows[name]['pivotByShape']}")
        close(rows[name]["placementFromAnchor"], placement)
        for observed in rows[name]["pivotByShape"].values():
            close(observed, pivot, tolerance=0.7)


def check_run(report, screenshot, kind):
    source, react = SOURCES[kind]
    assert report["identity"]["source"] == source
    assert report["identity"]["archives"] == {"react": react, "utils": UTILS}
    assert report["restored"] == {"simulator": "Shutdown", "preferences": True, "executable": True}
    assert report["metroStop"]["status"] == "freed" and report["stimLogErrors"] == 0
    assert hashlib.sha256(screenshot.read_bytes()).hexdigest() == report["screenshot"]
    image = measure(screenshot)
    verify(kind, image["rows"])
    return {**report, "pixels": image}


def check_pair(baseline, candidate):
    for key in ("device", "executable"):
        assert baseline[key] == candidate[key], key
    fixture = Path(__file__).with_name("App.jsx.template").read_bytes()
    assert baseline["identity"]["fixture"] == candidate["identity"]["fixture"] == hashlib.sha256(fixture).hexdigest()
    assert baseline["identity"]["bundle"] != candidate["identity"]["bundle"]
    for path in ("popover/positioner/PopoverPositioner.native.js", "internals/useNativeAnchoredLayout.native.js"):
        key = "react/dist/native/" + path
        assert baseline["identity"]["modules"][key] != candidate["identity"]["modules"][key]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("capture_root", type=Path, nargs="?")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    cases = ("baseline", "candidate")
    if args.capture_root:
        if args.out is None:
            parser.error("--out is required when capture_root is given")
        paired = {}
        for kind in cases:
            run = args.capture_root / kind
            paired[kind] = check_run(json.loads((run / "capture.json").read_text()), run / "screen.png", kind)
    else:
        here = Path(__file__).resolve().parent
        paired = json.loads((here / "observations.json").read_text())
        for kind in cases:
            assert check_run(paired[kind], here / f"{kind}.png", kind)["pixels"] == paired[kind]["pixels"]
    check_pair(paired["baseline"], paired["candidate"])
    if args.out:
        args.out.write_text(json.dumps(paired, indent=2) + "\n")
