"""Read the painted anchor, popup, and marker bounds from the paired simulator frames."""
import argparse
import hashlib
import json
from pathlib import Path
import runpy

from PIL import Image

HERE = Path(__file__).resolve().parent
original = runpy.run_path(str(HERE.parent / "measure.py"))
bounds = original["bounds"]
palette = {**original["COLORS"], "arrow": "#ee1144"}
BUILDS = {
    "original": ("6830ce594c213c06588d8b523a8229a401f5b680", "4605a2fbef01c8164eae1063cd38e5e6562892ef4849e29753aed7887661c27d"),
    "before-fix": ("df4b05ba967be25c1fbeeaf81f7508b2e6cbfd32", "f21423af90e06f8cb62b7afdb8c2e8b9614dd3009ce02135a9deda2359c7a4a0"),
    "fixed": ("5fad62f541c7bb6da3d285f17f08b099afa54330", "f807dd5dbc58d3e958a9cb95079bc364ddaa1ae7db94f03e6cd296f4b2d6abb6"),
}
# (popup offset from the painted anchor, scale pivot in popup coordinates)
PLACEMENTS = {
    301: ((10, 36), (26, 0)), 316: ((0, 36), (0, 0)), 331: ((20, 36), (52, 0)),
    350: ((20, 36), (52, 0)), 365: ((20, 36), (52, 0)), 380: ((0, 36), (0, 0)),
    399: ((72, 0), (0, 0)), 414: ((-59, 12), (59, 24)), 431: ((0, 43), (0, -7)),
    446: ((0, -31), (0, 31)), 463: ((7, 36), (0, 0)), 485: ((0, 20), (0, 0)),
    507: ((-169, 36), (240, 0)), 531: ((-1, 36), (0, 0)), 566: ((-163, 36), (199, 0)),
    598: ((-5, 36), (41, 0)), 630: ((72, -79), (0, 97)), 663: ((0, 36), (36, 0)),
    683: ((10, 17), (26, 1)), "clamped": ((72, 12), (0, 10)), "override": ((0, 36), (13, 10)),
}


def equal(actual, expected, label, tolerance=0.01):
    if len(actual) != len(expected) or any(abs(a - b) > tolerance for a, b in zip(actual, expected)):
        raise ValueError(f"{label}: expected {expected}, observed {actual}")


def boxes(image, row):
    image = image.convert("RGB")
    equal(image.size, [1170, 2532], "iPhone 17e portrait pixels")
    window = (0, (630 if row in (630, 683) else 95) * 3, image.width,
              image.height if row in (630, 683) else 290 * 3)
    return {name: bounds(image, color, 3, window) for name, color in palette.items()
            if name != "arrow" or row in (663, "clamped")}


def check_pair(row, plain, scaled, variant):
    offset, pivot = PLACEMENTS[row]
    popup = plain["popup"]
    anchor = plain["anchor"]
    if variant == "original":
        if row != "override":
            pivot = [length / 2 for length in popup[2:]]
            if pivot == list(PLACEMENTS[row][1]):
                raise ValueError(f"{row}: the center control must discriminate this placement")
        if row == 350:
            offset = (0, 36)
    elif variant == "before-fix" and row == "clamped":
        pivot = (0, 8)
    # The source positions the 72-point anchor past the window edge in its one-point shift trial.
    anchor_width = 2 if row == 485 else 51 if row == 531 else 72
    equal(anchor[2:], [anchor_width, 20 if row == 485 else 36], f"{row} visible anchor size")
    equal(scaled["anchor"][:2], anchor[:2], f"{row} anchor location", 0.34)
    equal(popup[2:], [240 if row in (507, 566, 598) else 52, 120 if row == 630 else 24], f"{row} popup size")
    equal([popup[i] - anchor[i] for i in (0, 1)], offset, f"{row} placement", 0.34)
    if row in (663, "clamped"):
        arrow = plain["arrow"]
        equal(arrow[2:], [10, 10] if row == 663 else [12, 8], f"{row} plain arrow")
        axis = 0 if row == 663 else 1
        center = arrow[axis] + arrow[axis + 2] / 2
        equal([center - popup[axis]], [PLACEMENTS[row][1][axis]], f"{row} plain arrow center")
        if variant != "original":
            painted = scaled["arrow"]
            drift = painted[axis] + painted[axis + 2] / 2 - center
            expected_drift = (1.25 if row == 663 else -1) if variant == "before-fix" else 0
            equal([drift], [expected_drift], f"{row} painted arrow center", 0.34)
    measured = {}
    for name in ("popup", "magenta", "cyan"):
        base, transformed = plain[name], scaled[name]
        equal(transformed[2:], [v / 2 for v in base[2:]], f"{row} {name} scale", 0.67)
        # With a half scale, the painted coordinate is popup + (local + pivot)/2.
        observed = [2 * transformed[i] - base[i] - popup[i] for i in (0, 1)]
        equal(observed, pivot, f"{row} {name} pivot", 0.7)
        measured[name] = [round(n, 3) for n in observed]
    return measured


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def rgb_hash(image):
    return hashlib.sha256(image.convert("RGB").tobytes()).hexdigest()


def save_capture(run, output, variant):
    """Store the complete unmodified RGB frames in a lossless animated PNG."""
    output.mkdir(parents=True, exist_ok=True)
    receipt = json.loads((run / "capture.json").read_text())
    assert receipt["identity"]["fixture"] == sha(HERE / "App.jsx.template")
    frames, ordered = [], []
    for row in PLACEMENTS:
        for mode in ("plain", "scaled"):
            name = f"{row}-{mode}"
            path = run / "screens" / (name + ".png")
            assert sha(path) == receipt["frames"][name], name
            with Image.open(path) as image:
                frame = image.convert("RGB")
                ordered.append({"name": name, "pngSha256": sha(path), "rgbSha256": rgb_hash(frame)})
                frames.append(frame)
    image_path = output / "frames.apng"
    frames[0].save(image_path, format="PNG", save_all=True, append_images=frames[1:],
                   duration=750, loop=0, disposal=0, blend=0)
    receipt["variant"] = variant
    receipt["frames"] = ordered
    receipt["imageSha256"] = sha(image_path)
    (output / "observations.json").write_text(json.dumps(receipt, indent=2) + "\n")


def verify(output, variant):
    receipt = json.loads((output / "observations.json").read_text())
    identity = receipt["identity"]
    assert receipt["variant"] == variant
    assert (identity["source"], identity["archives"]["react"]) == BUILDS[variant]
    assert identity["archives"]["utils"] == "5767dd91626874f135f96587dbc281306131311a87a313e388cc246a91f8cd07"
    assert identity["fixture"] == sha(HERE / "App.jsx.template")
    assert identity["matchedModules"] >= len(identity["modules"]) >= 4
    assert receipt["runtime"]["fabric"] and not receipt["runtime"]["globalRTL"]
    assert receipt["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
    path = output / "frames.apng"
    assert sha(path) == receipt["imageSha256"]
    with Image.open(path) as image:
        assert image.n_frames == len(receipt["frames"]) == len(PLACEMENTS) * 2
        for index, row in enumerate(PLACEMENTS):
            pair = []
            for side, mode in enumerate(("plain", "scaled")):
                number = 2 * index + side
                image.seek(number)
                frame = receipt["frames"][number]
                assert frame["name"] == f"{row}-{mode}" and rgb_hash(image) == frame["rgbSha256"]
                pair.append(boxes(image, row))
            print(variant, row, check_pair(row, *pair, variant))
    return receipt


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--capture", type=Path, help="import a completed simulator run")
    parser.add_argument("--variant", choices=BUILDS, default="fixed")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if args.capture:
        save_capture(args.capture, args.output or HERE / args.variant, args.variant)
    if args.capture or args.output:
        verify(args.output or HERE / args.variant, args.variant)
    else:
        receipts = [verify(HERE / name, name) for name in BUILDS]
        for receipt in receipts[1:]:
            assert receipt["device"] == receipts[0]["device"]
            assert receipt["retainedSha256"] == receipts[0]["retainedSha256"]
            assert receipt["runtime"]["version"] == receipts[0]["runtime"]["version"]
