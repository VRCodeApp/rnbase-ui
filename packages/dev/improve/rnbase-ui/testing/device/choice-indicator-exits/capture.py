"""Measure indicator removal on a retained iPhone Fabric simulator."""

import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import time

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "upstream-e2e"))
from replay import Replay, identified, label, require


CASES = ("group", "late-control", "checkbox-none", "checkbox-keep", "checkbox-exit",
         "menu-none", "menu-flat-none", "menu-keep", "menu-exit")
MODULES = (
    "@exports/checkbox/index.js",
    "@exports/menu/index.js",
    "checkbox/indicator/CheckboxIndicator.native.js",
    "menu/checkbox-item-indicator/MenuCheckboxItemIndicator.native.js",
    "menu/radio-item-indicator/MenuRadioItemIndicator.native.js",
    "internals/useNativeAnimation.native.js",
    "rn-host.native.js",
)
UTILS_MODULES = ("useStableCallback.js",)


def pixels(video, trace):
    """Sample the inner tile and marker patches at every original video timestamp."""
    timing = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "v:0", "-show_frames",
        "-show_entries", "frame=best_effort_timestamp_time", "-of", "json", str(video),
    ]))
    window = trace["window"]
    coordinates = [(round(rect["x"] + 12), round(rect["y"] + 12))
                   for rect in (trace["marker"], *trace["slots"])]
    left, top = (min(point[axis] for point in coordinates) - 4 for axis in (0, 1))
    width, height = (max(point[axis] for point in coordinates) - start + 5
                     for axis, start in enumerate((left, top)))
    command = ["ffmpeg", "-v", "error", "-i", str(video), "-an", "-fps_mode", "passthrough",
               "-vf", (f"scale={round(window['width'])}:{round(window['height'])}:flags=area,"
                       f"format=gray,crop={width}:{height}:{left}:{top}:exact=1,settb=1/60,setpts=N"),
               "-enc_time_base", "filter", "-f", "rawvideo", "pipe:1"]

    def patch(frame, point):
        x, y = point[0] - left, point[1] - top
        return round(sum(sum(frame[row * width + x - 2:row * width + x + 3])
                         for row in range(y - 2, y + 3)) / 25, 2)

    frames = []
    with subprocess.Popen(command, stdout=subprocess.PIPE) as decoder:
        for sample in timing["frames"]:
            frame = decoder.stdout.read(width * height)
            require(len(frame) == width * height, "Missing decoded frame")
            marker, *tiles = [patch(frame, point) for point in coordinates]
            frames.append({"ms": round(1000 * float(sample["best_effort_timestamp_time"]), 2),
                           "marker": marker, "tiles": tiles})
        require(not decoder.stdout.read(1) and decoder.wait() == 0, "Decoder and timestamps differ")
    edge = next(index for index, frame in enumerate(frames) if frame["marker"] < 40)
    require(edge > 0 and frames[edge - 1]["marker"] > 220, "Missed the tap marker")
    changed = frames[edge:]
    require(all(value < 40 for value in frames[edge - 1]["tiles"]), "Initial ink did not reach the display")
    require(all(value > 220 for value in changed[-1]["tiles"]), "Final ink remained on screen")
    first_clear = next(index for index, frame in enumerate(changed) if min(frame["tiles"]) > 250)
    active = changed[:first_clear + 1]
    return {
        "videoSha256": hashlib.sha256(video.read_bytes()).hexdigest(),
        "samples": len(changed), "previous": frames[edge - 1], "first": changed[0], "last": changed[-1],
        "middle": next((frame for frame in changed if any(70 < tile < 185 for tile in frame["tiles"])), None),
        "lastOnly": next((frame for frame in changed if len(frame["tiles"]) > 2
                          and min(frame["tiles"][:-1]) > 250 and frame["tiles"][-1] < 180), None),
        "firstClear": changed[first_clear],
        "lastBeforeClear": frames[edge + first_clear - 1],
        "maximumActiveGapMs": round(max((b["ms"] - a["ms"] for a, b in zip(active, active[1:])), default=0), 2),
    }, frames


class IndicatorReplay(Replay):
    def observation(self, name, report=False):
        if report:
            self.press("report")
        # The pinned no-animation radio fixture nests a second Menu.Popup.
        snapshot = self.device("snapshot", "--depth", 20) if name.startswith("menu-none-") else self.device("snapshot")
        (self.dir / f"{name}.snapshot.json").write_text(json.dumps(snapshot, indent=2) + "\n")
        ax = {}
        for node in snapshot["nodes"]:
            key = node.get("identifier") or ""
            if key.startswith(("indicator-", "checkbox-", "radio-", "menu-")):
                ax[key] = {part: node[part] for part in ("label", "type", "role", "value", "selected") if part in node}
        if not report:
            return ax
        data = json.loads(label(identified(snapshot, "receipt")))
        data["accessibility"] = ax
        return data

    def trial(self, mode):
        self.press(f"case-{mode}")
        before = self.observation(f"{mode}-before", report=True)
        require(before["mode"] == mode and before["checked"] and all(before["connected"])
                and all(before["slots"]) and before["marker"], f"{mode}: initial hosts not ready: {before}")
        if "metro" not in self.report:
            self.verify_bundle(before, MODULES, utils_modules=UTILS_MODULES)
        video = self.dir / f"{mode}.mp4"
        self.device("record", "start", str(video), "--quality", "high", "--hide-touches")
        try:
            start = time.monotonic()
            self.device("press", "id=clear")
            after_press = self.observation(f"{mode}-after-press")
            interval = 2.7 if mode == "late-control" else 1.8 if not mode.endswith("none") else 0.3
            time.sleep(max(0, interval - (time.monotonic() - start)))
            after = self.observation(f"{mode}-after", report=True)
        finally:
            recording = self.device("record", "stop")
        video_result, frames = pixels(video, before)
        (self.dir / f"{mode}.samples.json").write_text(json.dumps(frames, indent=2) + "\n")
        tap, = [event[1] for event in after["events"] if event[0] == "tap"]
        commits = [data for event, at, _, data in after["events"] if event == "commit" and at >= tap]
        require(commits, f"{mode}: missing Profiler callbacks from the exit")
        counts = [sum(row["connected"]) for row in commits]
        self.report["cases"][mode] = {
            "initial": {key: before[key] for key in ("attached", "connected", "accessibility")},
            "afterPressAccessibility": after_press,
            "final": {key: after[key] for key in ("attached", "connected", "accessibility")},
            "events": after["events"], "connectedCounts": counts, "video": video_result,
            "recordingBackend": recording["recordingBackend"],
        }
        self.save()
        print(mode, counts, after["connected"], video_result, flush=True)

    def run(self):
        opened = self.device("open", self.args.bundle_id, "--metro-host", "127.0.0.1", "--metro-port",
                             self.port, "--foreground", "--relaunch", "--timeout", 90000)
        self.report.update({
            "device": {key: opened.get(key) for key in ("device_udid", "model", "osVersion", "appBundleId")},
            "reactNative": json.loads((self.app / "node_modules/react-native/package.json").read_text())["version"],
        })
        self.device("wait", "id=case-group", 45000)
        for mode in self.args.case:
            self.trial(mode)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--udid", required=True)
    parser.add_argument("--bundle-id", default="dev.improve.rnbase.fabric21dff9")
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--session", default="choice-indicator-exits")
    parser.add_argument("--case", nargs="+", choices=CASES, default=CASES)
    IndicatorReplay(parser.parse_args()).run()
