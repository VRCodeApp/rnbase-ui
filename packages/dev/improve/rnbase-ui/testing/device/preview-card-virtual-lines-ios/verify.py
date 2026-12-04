"""Verify the recorded PreviewCard geometry and the colored popup in each screenshot."""
from hashlib import sha256
import json
from pathlib import Path

from PIL import Image, ImageChops

HERE = Path(__file__).resolve().parent


def painted_marker(path):
    with Image.open(path) as image:
        pixels = image.convert("RGB")
        purple = Image.new("RGB", pixels.size, (191, 0, 119))
        red, green, blue = ImageChops.difference(pixels, purple).split()
        distance = ImageChops.lighter(red, ImageChops.lighter(green, blue))
        return distance.point(lambda channel: 255 if channel == 0 else 0).getbbox()


def verify():
    evidence = json.loads((HERE / "measurements.json").read_text())
    baseline, candidate = evidence["baseline"], evidence["candidate"]
    fixture = sha256((HERE / "App.jsx.template").read_bytes()).hexdigest()
    assert baseline["packages"]["react"]["archiveSha256"] != candidate["packages"]["react"]["archiveSha256"]
    assert baseline["packages"]["utils"] == candidate["packages"]["utils"]
    assert baseline["restoredSha256"] == candidate["restoredSha256"]
    for build, run in (("baseline", baseline), ("candidate", candidate)):
        assert run["fixtureSha256"] == fixture
        assert run["w3cPointerDispatch"] is False
        assert run["inputs"] == [{"event": "touch", "mode": mode} for mode in ("wrapped", "single")]
        assert [case["mode"] for case in run["cases"]] == ["wrapped", "single", "empty"]
        for case in run["cases"]:
            first, last = case["fragments"]
            bounds, anchor, marker = case["bounds"], case["anchor"], case["marker"]
            assert last["width"] < first["width"] < bounds["width"]
            expected = bounds
            if build == "candidate" and case["mode"] == "wrapped":
                expected = dict(x=last["left"], y=first["top"], width=last["width"],
                                height=last["bottom"] - first["top"])
            assert all(abs(anchor[k] - v) <= 1 for k, v in expected.items()), case
            x = expected["x"] + expected["width"] - marker["width"]
            y = expected["y"] + expected["height"]
            assert abs(marker["x"] - x) <= 1 and abs(marker["y"] - y) <= 1
            assert (marker["width"], marker["height"]) == (30, 20)
            pixels = painted_marker(HERE / f"{build}-{case['mode']}.png")
            assert pixels is not None
            assert all(abs(actual - edge) <= 1 for actual, edge in
                       zip(pixels, (x, y, x + 30, y + 20))), (case, pixels)
    print("Verified the baseline and candidate geometry and painted popup in all six iPhone captures.")


if __name__ == "__main__":
    verify()
