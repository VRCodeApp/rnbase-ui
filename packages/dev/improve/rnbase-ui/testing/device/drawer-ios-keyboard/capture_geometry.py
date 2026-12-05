"""Capture real UIKit overlap, nested ScrollView routing and caller padding."""

import argparse
from pathlib import Path

from capture import Capture, ms, write_json
from identity import match


SESSION = "drawer-ios-keyboard-geometry"
FIXTURE = "drawer-ios-keyboard-geometry-fixture.jsx"


class GeometryCapture(Capture):
    def __init__(self, run):
        super().__init__(run, session=SESSION)

    def step(self, name, *args, target=None):
        start = ms()
        self.device(*args)
        sample, recent = self.settled(start, ms())
        nodes = self.snapshot()
        self.rows.append({
            "step": name,
            "action": args,
            "target": target,
            "sample": {k: v for k, v in sample.items() if k not in {"ts", "kind"}},
            "keyboardKeys": [node["label"] for node in nodes if node.get("type") == "Key"
                             and node.get("label") and node["rect"]["width"] > 0],
            "events": [row for row in recent if row["kind"] != "sample"],
        })
        write_json(self.run / "geometry-steps.json", self.rows)
        print(name, sample["focus"], {host: (state["offset"], state["contentHeight"])
                                     for host, state in sample["hosts"].items() if state}, flush=True)
        return sample

    def focus_left(self, mode):
        before = self.button(f"{mode}-before", mode)
        rect = before["fields"]["left"]["rect"]
        x = round(rect["x"] + rect["width"] / 2)
        y = round(rect["y"] + rect["height"] / 2)
        return self.step(f"{mode}-focus", "press", x, y, "--settle", target=rect)

    def replay(self):
        self.focus_left("stock")
        self.button("stock-blur", "blur")
        self.focus_left("short")
        self.button("short-transfer", "next")
        self.button("short-fit", "fit")
        self.button("short-blur", "blur")
        self.focus_left("unpadded")
        self.button("unpadded-blur", "blur")
        rect = self.state()["fields"]["left"]["rect"]
        self.step("unpadded-refocus", "press", round(rect["x"] + rect["width"] / 2),
                  round(rect["y"] + rect["height"] / 2), "--settle", target=rect)
        self.button("unpadded-remove", "remove")
        focused = self.focus_left("overflowing")
        rect = focused["fields"]["left"]["rect"]
        x = round(rect["x"] + rect["width"] / 2)
        self.step("overflowing-editor-scroll", "swipe", x, round(rect["y"] + rect["height"] - 8),
                  x, round(rect["y"] + 8), target=rect)
        self.button("overflowing-blur", "blur")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=Path)
    parser.add_argument("source")
    args = parser.parse_args()
    capture = GeometryCapture(args.run.resolve())
    capture.replay()
    write_json(capture.run / "geometry-identity.json", match(capture.run, args.source, FIXTURE))
