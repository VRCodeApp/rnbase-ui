"""Capture measured Fabric geometry around physical simulator taps."""

import argparse
import json
import os
from pathlib import Path
import subprocess
import time


APP = "dev.improve.rnbase.fabric21dff9"
UDID = "4666C682-63EE-49D9-84ED-2CAF3C2BDFD0"
SESSION = "drawer-stock-ios-keyboard"
MARKER = "DRAWER_IOS_KEYBOARD "


def read_json(path):
    return json.loads(path.read_text())


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2) + "\n")


def ms():
    return time.time_ns() // 1_000_000


def logs(run):
    result = subprocess.check_output(
        ["stim", "logs", "--source", "client", "--grep", f"^{MARKER}", "--json"],
        cwd=run / "app", text=True,
    )
    for line in result.splitlines():
        event = json.loads(line)
        if event["msg"].startswith(MARKER):
            yield {"ts": event["ts"], **json.loads(event["msg"][len(MARKER):])}


class Capture:
    def __init__(self, run, session=SESSION):
        self.run = run
        self.session = session
        metro = read_json(run / "metro.json")
        self.env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
        self.rows = []

    def device(self, *args):
        result = subprocess.run(
            ["agent-device", *map(str, args), "--platform", "ios", "--udid", UDID,
             "--session", self.session, "--json"],
            cwd=self.run / "app", env=self.env, capture_output=True, text=True, timeout=35,
        )
        if not result.stdout:
            raise RuntimeError(result.stderr)
        output = json.loads(result.stdout)
        if not output["success"]:
            raise RuntimeError(output)
        return output["data"]

    def settled(self, since, after=None):
        deadline = time.monotonic() + 10
        earliest = max(since + 650, (after or since) + 200)
        while time.monotonic() < deadline:
            recent = [row for row in logs(self.run) if row["ts"] >= since]
            samples = [row for row in recent if row["kind"] == "sample"]
            if len(samples) >= 3:
                latest = [{k: v for k, v in sample.items() if k != "ts"} for sample in samples[-3:]]
                if latest[0] == latest[1] == latest[2] and samples[-1]["ts"] >= earliest:
                    return samples[-1], recent
            time.sleep(0.15)
        raise AssertionError(f"Unsettled geometry since {since}: {recent[-6:]}")

    def state(self):
        return self.settled(ms())[0]

    def snapshot(self):
        return self.device("snapshot")["nodes"]

    def step(self, name, *args, target=None):
        start = ms()
        result = self.device(*args)
        end = ms()
        sample, recent = self.settled(start, end)
        nodes = self.snapshot()
        editors = [
            {k: node[k] for k in ("identifier", "value", "focused", "rect") if k in node}
            for node in nodes if node.get("identifier") in {"first", "number", "last"}
        ]
        keys = [node["label"] for node in nodes if node.get("type") == "Key"
                and node.get("label") and node["rect"]["width"] > 0]
        self.rows.append({
            "step": name,
            "action": args,
            "target": target,
            "start": start,
            "end": end,
            "result": {key: result[key] for key in ("x", "y", "orientation") if key in result},
            "sample": sample,
            "editors": editors,
            "keyboardKeys": keys,
            "events": [row for row in recent if row["kind"] != "sample"],
        })
        write_json(self.run / "steps.json", self.rows)
        print(name, {key: sample[key] for key in
                     ("focus", "keyboard", "layout", "offset", "contentHeight")}, flush=True)
        return sample

    def field(self, name, field):
        sample = self.state()
        rect = sample["fields"][field]
        x = round(rect["x"] + rect["width"] / 2)
        limits = [sample["window"]["height"]]
        top = rect["y"]
        if sample["scroll"]:
            scroll = sample["scroll"]
            top = max(top, scroll["y"])
            limits.append(scroll["y"] + scroll["height"])
        if sample["keyboard"]:
            limits.append(sample["keyboard"]["screenY"])
        bottom = min(rect["y"] + rect["height"], *limits)
        assert bottom - top > 4, (field, rect, limits)
        y = round(top + (bottom - top) * 0.4)
        return self.step(name, "press", x, y, "--settle", target={"field": field, "rect": rect})

    def key(self, name, label):
        key, = [node for node in self.snapshot()
                if node.get("type") == "Key" and node.get("label") == label]
        rect = key["rect"]
        x, y = [round(rect[axis] + rect[size] / 2)
                for axis, size in (("x", "width"), ("y", "height"))]
        return self.step(name, "press", x, y, "--settle", target={"key": label, "rect": rect})

    def button(self, name, test_id):
        return self.step(name, "press", f"id={test_id}", "--settle")

    def replay(self, scope):
        if scope in ("all", "direct"):
            self.button("direct-reset", "direct")
            self.field("direct-first", "first")
            self.key("direct-first-edit", "x")
            self.key("direct-next", "next")
            self.field("direct-number-tap", "number")
            self.key("direct-number-edit", "7")
            self.field("direct-last-tap", "last")
            self.field("direct-last-retap", "last")
            self.key("direct-done", "done")
        if scope in ("all", "scroll"):
            for mode in ("stock", "drawer"):
                self.button(f"{mode}-reset", mode)
                name = f"{mode}-tail-tap"
                sample = self.field(name, "last")
                if sample["focus"] is None and not self.rows[-1]["events"]:
                    # Preserve a coordinate injection that never reached the editor.
                    self.rows[-1]["step"] = f"{name}-undelivered"
                    self.field(name, "last")
                self.button(f"{mode}-tail-blur", "blur")
            self.button("scroll-reset", "drawer")
            self.field("scroll-first", "first")
            self.key("scroll-next", "next")
            self.field("scroll-number-tap", "number")
            self.field("scroll-number-to-last", "last")
            self.button("scroll-same-field-taller", "keys")
            self.button("scroll-same-field-shorter", "keys")
            self.button("scroll-step50", "step50")
            self.button("scroll-step300", "step300")
            self.button("scroll-fit", "fit")
            self.button("scroll-blur", "blur")
        if scope in ("all", "resize"):
            self.button("resize-reset", "resize")
            self.field("resize-focus", "first")
            self.button("resize-step50", "step50")
            self.button("resize-step300", "step300")
            self.step("resize-landscape-request", "orientation", "landscape-left")
            self.step("resize-restore-portrait", "orientation", "portrait")
            self.button("resize-blur", "blur")
        if scope == "frame":
            self.button("frame-reset", "drawer")
            self.field("frame-tail", "last")
            for i in range(1, 7):
                self.button(f"frame-taller-{i}", "keys")
                self.button(f"frame-shorter-{i}", "keys")
            self.button("frame-blur", "blur")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("run", type=Path)
    parser.add_argument("--scope", choices=("all", "direct", "scroll", "resize", "frame"), default="all")
    args = parser.parse_args()
    Capture(args.run.resolve()).replay(args.scope)
