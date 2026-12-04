"""Compare the separator frames and both token controls with every painted blue pixel."""

from hashlib import sha256
import json
from pathlib import Path
from PIL import Image


def check_capture(directory, measurement, window_size):
    orientation = measurement["orientation"]
    sizes = {
        "default": (18, 8), "stock": (18, 8), "literal": (64, 16),
        "callback": (48 if orientation == "horizontal" else 18, 16),
        "component-only": (64, 8), "render-only": (18, 16),
    }
    expected = {f"{family}/{mode}": size
                for family in ("Select", "Combobox", "Autocomplete") for mode, size in sizes.items()}
    pixels = set()
    for row in measurement["rows"]:
        width, height = expected.pop(row["key"])
        assert (row["width"], row["height"]) == (width, height), row
        x, y = row["x"], row["y"]
        pixels.update((left, top) for left in range(x, x + width) for top in range(y, y + height))
    assert not expected
    with Image.open(directory / f"{orientation}.png") as screenshot:
        assert screenshot.size == window_size
        rgb = screenshot.convert("RGB")
        painted = {(x, y) for y in range(rgb.height) for x in range(rgb.width)
                   if rgb.getpixel((x, y)) == (34, 102, 170)}
    assert pixels == painted, (orientation, len(pixels - painted), len(painted - pixels))


def verify(directory):
    record = json.loads((directory / "measurements.json").read_text())
    assert record["fixtureSha256"] == sha256((directory / "App.jsx.template").read_bytes()).hexdigest()
    assert [m["orientation"] for m in record["measurements"]] == ["horizontal", "vertical"]
    window = record["window"]
    for measurement in record["measurements"]:
        check_capture(directory, measurement, (window["width"], window["height"]))


if __name__ == "__main__":
    verify(Path(__file__).resolve().parent)
    print("Verified all 36 separator frames and their painted pixels.")
