"""Register editor glyphs against the unclipped native reference in each frame."""

import argparse
import json
from pathlib import Path

from PIL import Image


def crop(image, bounds):
    x, y, width, height = (bounds[key] for key in ("x", "y", "width", "height"))
    return image.crop((x, y, x + width, y + height))


def glyphs(image):
    # Dark text on a pale background. Exclude the magenta caret in either blink phase.
    pixels = image.convert("RGB").load()
    return [sum(1 << y for y in range(image.height) if max(pixels[x, y]) < 128)
            for x in range(image.width)]


def register(editor, reference):
    width = len(editor)
    errors = [sum((left ^ right).bit_count() for left, right in zip(editor, reference[x:x + width]))
              for x in range(len(reference) - width + 1)]
    best, second = sorted(range(len(errors)), key=errors.__getitem__)[:2]
    assert errors[best] < errors[second], "Ambiguous glyph registration"
    return best, errors[best]


def check(directory):
    receipt = json.loads((directory / "checks.json").read_text())
    density = receipt["device"]["density"]
    cases = receipt["cases"]
    typed_offset = round(cases["overflow-typed"]["nativeScrollEvent"]["x"] * density)
    assert typed_offset > 0
    expected = {
        "overflow-typed": typed_offset, "overflow-home": 0, "overflow-end": typed_offset,
        "overflow-left": typed_offset, "overflow-right": typed_offset,
        "overflow-after-other-home": typed_offset, "overflow-after-other-end": typed_offset,
        "stock-typed": typed_offset, "stock-home": 0, "stock-end": typed_offset,
    }
    witness = []
    short_glyphs = {}
    for name, row in cases.items():
        with Image.open(directory / f"{name}.png") as frame:
            editor = crop(frame, row["boundsPx"])
            editor_glyphs = glyphs(editor)
            if name in expected:
                assert row["nativeScrollEvent"]["y"] == 0, name
                offset = round(row["nativeScrollEvent"]["x"] * density)
                assert offset == expected[name], (name, offset)
                reference = crop(frame, row["referenceBoundsPx"])
                offset_pixels, error = register(editor_glyphs, glyphs(reference))
                assert abs(offset_pixels - offset) <= 1, (name, offset, offset_pixels)
                assert error < sum(col.bit_count() for col in editor_glyphs) * 0.10, (name, error)
                row["viewportMeasurement"] = {"nativeOffsetPx": offset, "glyphOffsetPx": offset_pixels,
                                              "differentGlyphPixels": error}
                if name in ("overflow-typed", "overflow-home", "overflow-end", "overflow-left"):
                    witness.append(editor)
            else:
                assert row["nativeScrollEvent"] is None, name
                initial = short_glyphs.setdefault(row["editor"], editor_glyphs)
                assert editor_glyphs == initial, name
                row["viewportMeasurement"] = {"unchangedGlyphPixels": True}
    assert len(witness) == 4 and set(expected) <= cases.keys()
    gap = 8
    strip = Image.new("RGB", (4 * witness[0].width + 3 * gap, witness[0].height), "white")
    for column, panel in enumerate(witness):
        strip.paste(panel, (column * (panel.width + gap), 0))
    strip.save(directory / "overflow-viewport.png")
    (directory / "viewport-observations.json").write_text(json.dumps(receipt, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    check(parser.parse_args().directory)
