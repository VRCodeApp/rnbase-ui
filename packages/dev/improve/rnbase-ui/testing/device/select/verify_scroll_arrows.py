"""Verify the recorded iPhone Select list measurements and arrow lifecycle."""

import argparse
import hashlib
import json
import math
from pathlib import Path


HERE = Path(__file__).resolve().parent
FIXTURE = HERE.parent.parent / "native-conformance/select-scroll-arrows-device-fixture.tsx"


def verify(receipt):
    assert receipt["upstream"] == "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
    assert receipt["fixtureSha256"] == hashlib.sha256(FIXTURE.read_bytes()).hexdigest()
    assert receipt["stimErrors"] == 0 and receipt["restoredAndShutdown"]

    def rows(trial, event=None):
        return [row for row in receipt["events"]
                if row["trial"] == trial and (event is None or row["event"] == event)]

    assert receipt["filterEditor"] == {
        "before": {"focused": True, "text": ""},
        "after": {"focused": True, "text": "jap", "option": "Japan"},
    }
    assert [row["height"] for row in rows("filter", "content")] == [120, 30]
    assert [row["height"] for row in rows("filter", "layout")] == [40, 30]
    assert [row["mounted"] for row in rows("filter", "down-host")] == [True, False]
    assert any(row["visible"] for row in rows("filter", "down"))

    fractional = rows("fractional", "scroll")
    assert [row["viewport"] for row in fractional] == [60, 60]
    assert all(math.isclose(row["content"], 60 + 2 / 3, abs_tol=0.0001) for row in fractional)
    assert [row["y"] for row in fractional] == [1 / 3, 1 / 3]

    pixel_events = rows("pixels")
    for offset, expected in [(2 / 3, {"up": True, "down": False}),
                             (1 / 3, {"up": False, "down": True})]:
        index = next(i for i, row in enumerate(pixel_events) if row.get("y") == offset)
        assert pixel_events[index]["viewport"] == 60 and pixel_events[index]["content"] == 61
        actual = {row["event"]: row["visible"] for row in pixel_events[index + 1:index + 3]}
        assert actual == expected

    ending = rows("exit")
    point, = rows("exit", "scroll")
    assert (point["y"], point["viewport"], point["content"]) == (40, 60, 100)
    mount, unmount = rows("exit", "down-host")
    started, = rows("exit", "animation-start")
    completed, = rows("exit", "animation-complete")
    assert mount["mounted"] and not unmount["mounted"] and completed["finished"]
    assert mount["time"] < point["time"] <= started["time"] < completed["time"] < unmount["time"]
    assert any(row.get("transitionStatus") == "ending" and not row["visible"]
               and point["time"] <= row["time"] <= started["time"] for row in ending)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("receipt", type=Path, nargs="?", default=HERE / "scroll-arrows-observations-ios.json")
    args = parser.parse_args()
    verify(json.loads(args.receipt.read_text()))
    print("Verified filtered, fractional, and animated Select arrow observations.")
