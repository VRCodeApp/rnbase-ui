"""Verify the captured RadioGroup observations and locate the system focus indicator in the PNGs."""

import argparse
from collections import defaultdict
import hashlib
import json
from pathlib import Path

from PIL import Image, ImageChops


HERE = Path(__file__).resolve().parent
# A lossless crop of the same part of the 1170 × 2532 display for every sample.
CROP = (120, 300, 750, 822)
WIDTH = CROP[2] - CROP[0]
HEIGHT = CROP[3] - CROP[1]
RADIO_KEYS = ("initial-focus", "arrow", "tab", "back-tab")
SCENARIOS = (
    ("metaKey", RADIO_KEYS), ("ctrlKey", RADIO_KEYS), ("altKey", RADIO_KEYS), ("single", RADIO_KEYS),
    ("buttons", ("initial-focus", "tab", "back-tab", "second-tab", "space")),
    ("editors", ("tapped-outside", "typed-a", "back-tab", "typed-b")),
)


def check(label, actual, expected):
    if actual != expected:
        raise ValueError(f"{label}: expected {expected!r}, observed {actual!r}")


def focus_ring(frame, rects, scale):
    red, _, blue = frame.convert("RGB").split()
    mask = ImageChops.multiply(
        ImageChops.subtract(blue, red).point(lambda value: 255 if value > 120 else 0),
        blue.point(lambda value: 255 if value > 210 else 0),
    )
    marked = []
    for name, (x, y, w, h) in rects.items():
        left, right = (round(scale * point) - CROP[0] for point in (x, x + w))
        top, bottom = (round(scale * point) - CROP[1] for point in (y, y + h))
        if left < 7 or right + 7 > frame.width or top < 7 or bottom + 7 > frame.height:
            raise ValueError(f"Measured host {name} extends beyond the capture")
        # Sample all four edges, away from the rounded corners, glyphs and editor caret.
        edges = [
            (left + 20, top - 7, right - 20, top + 8),
            (left + 20, bottom - 8, right - 20, bottom + 7),
            (left - 7, top + 18, left + 8, bottom - 18),
            (right - 8, top + 18, right + 7, bottom - 18),
        ]
        if all(mask.crop(edge).histogram()[255] >= max(edge[2] - edge[0], edge[3] - edge[1])
               for edge in edges):
            marked.append(name)
    return marked


def verify_run(run, rows, raw):
    hold = run["holdMs"]
    sheet = Image.open(HERE / f"{hold}ms.png").convert("RGB")
    check("sheet size", sheet.size, (5 * WIDTH, len(SCENARIOS) * HEIGHT))
    check("fixture", run["fixtureSha256"], hashlib.sha256((HERE / "App.jsx.template").read_bytes()).hexdigest())
    check("Fabric", run["runtime"]["fabric"], True)
    check("screen scale", run["runtime"]["scale"], 3)
    settings = run["fullKeyboardAccess"]
    check("initial switch", settings["switch"]["originalValue"], "0")
    check("tested switch", settings["switch"]["testedValue"], "1")
    check("Tab command", settings["commands"]["Move forward"], "⇥")
    check("reverse Tab command", settings["commands"]["Move backward"], "⇧ ⇥")
    for component in ("host", "radio", "radio-group"):
        check("public export", run["packages"]["react"]["publicNativeExports"][f"@rnbase-ui/react/{component}"],
              f"dist/native/@exports/{component}/index.js")

    expected = [(step, scenario, label) for step, (scenario, labels) in enumerate(SCENARIOS) for label in labels]
    check("recorded order", [(r["observed"]["step"], r["observed"]["scenario"], r["label"]) for r in rows], expected)
    for row in rows:
        obs = row["observed"]
        step, label = obs["step"], row["label"]
        where = f"{hold}ms {obs['scenario']} {label}"
        column = SCENARIOS[step][1].index(label)
        frame = sheet.crop((column * WIDTH, step * HEIGHT, (column + 1) * WIDTH, (step + 1) * HEIGHT))
        check(where + " pixels", hashlib.sha256(frame.tobytes()).hexdigest(), row["cropSha256"])
        if raw:
            png = raw / row["screenshot"]
            check(where + " full display", hashlib.sha256(png.read_bytes()).hexdigest(), row["screenshotSha256"])
            original = Image.open(png).convert("RGB").crop(CROP)
            check(where + " crop", hashlib.sha256(original.tobytes()).hexdigest(), row["cropSha256"])
        ring = focus_ring(frame, obs["rects"], run["runtime"]["scale"])
        check(where + " observed ring", ring, row["ring"])
        check(where + " sampled callback", obs["event"], "sample")
        check(where + " key callbacks", obs["keys"], [])
        check(where + " changes", obs["changes"], [])
        check(where + " button presses", obs["presses"], [])
        if step < 5:
            check(where + " checked", obs["checked"], {} if step == 4 else {"a": False, "b": False})
            check(where + " JS radio focus", obs["focused"], None)
            check(where + " UIKit focus", row["uikit"]["focusedItemID"], "a")
            check(where + " first responder", row["uikit"]["firstResponderID"], "none")
            if label == "initial-focus":
                check(where + " UIKit focus request", row["request"]["immediate"], "a")
            if label in ("tab", "back-tab", "second-tab", "space"):
                check(where + " navigation ring", ring, ["a"])
        else:
            check(where + " native editor", row["uikit"]["firstResponderID"], "outside")
            check(where + " focused editor", obs["focused"], "outside")
            if label == "tapped-outside":
                check(where + " UIKit focus after tap", row["uikit"]["focusedItemID"], "a")
                check(where + " ring after tap", ring, ["a"])
            else:
                check(where + " UIKit focused editor", row["uikit"]["focusedItemID"], "outside")
                # Two consecutive-key samples preceded the complete editor outline.
                expected_ring = [] if hold == 0 and label in ("typed-a", "back-tab") else ["outside"]
                check(where + " editor ring", ring, expected_ring)
                check(where + " text", {k: v.lower() for k, v in obs["text"].items()},
                      {"outside": "ab" if label == "typed-b" else "a"})
    return len(rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw", type=Path, help="also check original screenshots in 0ms/ and 140ms/")
    args = parser.parse_args()
    by_duration = defaultdict(list)
    for line in (HERE / "observations.ndjson").read_text().splitlines():
        row = json.loads(line)
        by_duration[row["holdMs"]].append(row)
    runs = json.loads((HERE / "recordings.json").read_text())
    check("input durations", [run["holdMs"] for run in runs], [0, 140])
    check("captured durations", sorted(by_duration), [0, 140])
    check("matched packages", runs[0]["packages"], runs[1]["packages"])
    check("matched runtime source", runs[0]["sourceCommit"], runs[1]["sourceCommit"])
    check("restored app and preferences", runs[0]["restoredSha256"], runs[1]["restoredSha256"])
    check("restored simulator settings", runs[0]["restoredSystemPreferences"], runs[1]["restoredSystemPreferences"])
    for run in runs:
        hold = run["holdMs"]
        count = verify_run(run, by_duration[hold], args.raw / f"{hold}ms" if args.raw else None)
        print(f"{hold}ms passed {count} simulator checkpoints")
