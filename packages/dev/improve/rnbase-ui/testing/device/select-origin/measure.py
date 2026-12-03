"""Solve each Select Popup pivot from the same native view before and after scaling."""

import argparse
import json
from pathlib import Path

from PIL import Image, ImageChops

from capture import digest


SOURCES = {
    "baseline": "f1dfad5d13c71fc1a7b452d022cad6a729362cd5",
    "candidate": "084eb5e5137095ba3fd94dddafcbcb85e3dc728a",
}
REACT = {
    "baseline": "d2bc4bcd83372765cc3d6261811e35e05644cf75fb0773e2c15e44d38394f396",
    "candidate": "81a43b5127469bfebedacef1d2aa1ca7a16862b0e0b31312b5581d967f891f83",
}
UTILS = "5767dd91626874f135f96587dbc281306131311a87a313e388cc246a91f8cd07"
REGIONS = {
    "top": (80, 141, 225, 274),
    "bottom": (225, 201, 390, 363),
    "center": (80, 368, 225, 694),
    "override": (225, 525, 390, 680),
    "unaligned": (80, 687, 225, 830),
}
COLORS = {"anchor": "#ff8800", "popup": "#11aa22", "marker": "#00ddff", "selectedText": "#ff00ff"}
SCALE = (0.5, 1.5)


def near(actual, expected, tolerance=0.7):
    assert len(actual) == len(expected)
    assert all(abs(a - b) <= tolerance for a, b in zip(actual, expected)), (actual, expected)


def bounds(image, color, region):
    x, y, _, _ = region
    crop = image.crop(tuple(value * 3 for value in region))
    red, green, blue = ImageChops.difference(crop, Image.new("RGB", crop.size, color)).split()
    mask = ImageChops.lighter(ImageChops.lighter(red, green), blue).point(
        lambda value: 255 if value == 0 else 0,
    )
    box = mask.getbbox()
    assert box is not None, (color, region)
    left, top, right, bottom = box
    return [x + left / 3, y + top / 3, (right - left) / 3, (bottom - top) / 3]


def measure(unscaled_path, scaled_path, geometry):
    with Image.open(unscaled_path) as png:
        unscaled = png.convert("RGB")
    with Image.open(scaled_path) as png:
        scaled = png.convert("RGB")
    assert unscaled.size == scaled.size == (1170, 2532), (unscaled.size, scaled.size)
    result = {}
    for case, region in REGIONS.items():
        before = {key: bounds(unscaled, color, region) for key, color in COLORS.items()}
        after = {key: bounds(scaled, color, region) for key, color in COLORS.items()}
        near(before["anchor"], after["anchor"], tolerance=0)
        near(before["popup"], geometry[case]["popup"])
        near(before["selectedText"], geometry[case]["text"])
        popup_height = 200 if case == "center" else 72
        near(before["popup"][2:], [112, popup_height])
        pivots = {}
        for shape in ("popup", "marker", "selectedText"):
            near(after[shape][2:], [before[shape][axis + 2] * factor
                                  for axis, factor in enumerate(SCALE)])
            pivot = []
            for axis, factor in enumerate(SCALE):
                origin = before["popup"][axis]
                local_before = before[shape][axis] - origin
                local_after = after[shape][axis] - origin
                pivot.append((local_after - factor * local_before) / (1 - factor))
            pivots[shape] = [round(value, 3) for value in pivot]
        text_y = before["selectedText"][1] + before["selectedText"][3] / 2 - before["popup"][1]
        result[case] = {
            "selectedTextCenterY": round(text_y, 3),
            "popupBefore": [round(value, 3) for value in before["popup"]],
            "popupAfter": [round(value, 3) for value in after["popup"]],
            "pivotByShape": pivots,
        }
    return result


def verify(kind, report, paths):
    identity = report["identity"]
    assert identity["source"] == SOURCES[kind]
    assert identity["archives"]["react"]["sha256"] == REACT[kind]
    assert identity["archives"]["utils"]["sha256"] == UTILS
    assert identity["fixture"] == digest(Path(__file__).with_name("App.jsx.template").read_bytes())
    assert report["restored"]["simulator"] == "Shutdown"
    assert report["restored"]["claimReleased"] and report["restored"]["product"]
    assert report["metroStop"]["status"] == "freed" and report["stimLogErrors"] == 0
    for phase, path in zip(("unscaled", "scaled"), paths):
        assert report["screenshots"][phase] == digest(path.read_bytes())
    geometry = report["unscaledFabricBounds"]
    rows = measure(*paths, geometry)
    for case, row in rows.items():
        _, text_y, _, text_height = geometry[case]["text"]
        _, value_y, _, value_height = geometry[case]["value"]
        _, positioner_y, _, positioner_height = geometry[case]["positioner"]
        near([positioner_height], [0 if case == "center" else 72])
        assert text_height > 0
        center_y = geometry[case]["popup"][3] / 2
        assert abs(row["selectedTextCenterY"] - center_y) > 20
        if case == "center":
            near([geometry[case]["list"][3], geometry[case]["contentHeight"]], [200, 400])
        if case == "unaligned":
            _, trigger_y, _, trigger_height = geometry[case]["trigger"]
            near([positioner_y], [trigger_y + trigger_height + 4])
        else:
            near([text_y + text_height / 2], [value_y + value_height / 2])
        if case == "override":
            expected = [22, 52]
        elif kind == "candidate" and case in {"top", "bottom"}:
            expected = [56, row["selectedTextCenterY"]]
        else:
            expected = [56, center_y]
        for pivot in row["pivotByShape"].values():
            near(pivot, expected)
    return rows


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", nargs="?", type=Path, default=Path(__file__).parent)
    parser.add_argument("--record", action="store_true", help="Read new captures under directory/{baseline,candidate}.")
    args = parser.parse_args()
    report_path = args.directory / "observations.json"
    if args.record:
        report = {kind: json.loads((args.directory / kind / "capture.json").read_text()) for kind in SOURCES}
    else:
        report = json.loads(report_path.read_text())
    baseline, candidate = report["baseline"], report["candidate"]
    for key in ("device", "product", "restored", "unscaledFabricBounds"):
        assert baseline[key] == candidate[key], key
    assert baseline["identity"]["archives"]["utils"] == candidate["identity"]["archives"]["utils"]
    for key in ("bundle", "sourceMap"):
        assert baseline["identity"][key] != candidate["identity"][key], key
    assert baseline["identity"]["archives"]["react"] != candidate["identity"]["archives"]["react"]
    for kind in SOURCES:
        paths = [args.directory / (f"{kind}/{phase}.png" if args.record else f"{kind}-{phase}.png")
                 for phase in ("unscaled", "scaled")]
        observed = verify(kind, report[kind], paths)
        if args.record:
            report[kind]["pixels"] = observed
        else:
            assert report[kind]["pixels"] == observed
        print(kind, json.dumps({case: row["pivotByShape"]["popup"] for case, row in observed.items()}))
    if args.record:
        report_path.write_text(json.dumps(report, indent=2) + "\n")
