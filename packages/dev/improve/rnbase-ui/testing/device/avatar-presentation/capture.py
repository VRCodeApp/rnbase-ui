"""Capture the stock native Avatar and calibrated color controls."""

import argparse
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import math
from pathlib import Path
import struct
import subprocess
import sys
import threading
import time
from urllib.parse import urlsplit
import zlib

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "upstream-e2e"))
# The upstream-e2e runner owns agent-device logging and archive verification.
from replay import Replay, identified, label, require

MODULES = [
    "@exports/avatar/index.js",
    "avatar/image/AvatarImage.native.js",
    "avatar/fallback/AvatarFallback.js",
    "avatar/root/AvatarRoot.native.js",
    "rn-host.native.js",
]
CASES = ("pulse", "cold", "default", "cached", "raw-default", "raw-cached", "reuse-default", "reuse-cached")
LAYER_CASES = ("alpha", "raw-layer-default", "raw-layer-alpha")
ANDROID_CASES = ("pulse", "cold", "error", "default", "cached", "raw-default", "alpha", "raw-layer-alpha")
COLORS = {
    "waiting": (241, 245, 249),
    "pink": (244, 63, 94),
    "image": (37, 99, 235),
    "replacement": (139, 92, 246),
    "live": (22, 163, 74),
    "control-pink": (162, 28, 175),
    "loaded-status": (234, 88, 12),
    "fallback-marker": (250, 204, 21),
}

def png_chunk(tag, data):
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))


def blue_png(alpha=False):
    size = 96
    if alpha:
        pixel = bytes(COLORS["image"])
        row = b"\0" + (pixel + b"\0") * 40 + (pixel + b"\xff") * (size - 40)
    else:
        row = b"\0" + bytes(COLORS["image"]) * size
    return (b"\x89PNG\r\n\x1a\n" + png_chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6 if alpha else 2, 0, 0, 0))
            + png_chunk(b"IDAT", zlib.compress(row * size)) + png_chunk(b"IEND", b""))


class AvatarReplay(Replay):
    def __init__(self, args):
        super().__init__(args)
        image = blue_png()
        alpha_image = blue_png(alpha=True)
        self.report["imageSha256"] = hashlib.sha256(image).hexdigest()
        self.report["alphaImageSha256"] = hashlib.sha256(alpha_image).hexdigest()
        self.log = self.dir / "image-requests.ndjson"

        class AvatarHandler(BaseHTTPRequestHandler):
            def do_GET(handler):
                parts = urlsplit(handler.path)
                if parts.path not in {f"/{mode}.png" for mode in (*CASES, *LAYER_CASES, "error") if mode != "pulse"}:
                    handler.send_error(404)
                    return
                with self.log.open("a") as out:
                    print(json.dumps({"path": handler.path, "at": time.time(), "cacheControl": "public, max-age=3600",
                                      "ifNoneMatch": handler.headers.get("If-None-Match")}), file=out)
                if parts.path in ("/cold.png", "/error.png"):
                    time.sleep(0.6)
                if parts.path == "/error.png":
                    handler.send_error(404)
                    return
                body = alpha_image if parts.path.endswith("alpha.png") else image
                handler.send_response(200)
                handler.send_header("Content-Type", "image/png")
                handler.send_header("Content-Length", str(len(body)))
                handler.send_header("Cache-Control", "public, max-age=3600")
                handler.end_headers()
                handler.wfile.write(body)

            def log_message(self, *args):
                pass

        port = int((self.app / "avatar-image-port.txt").read_text())
        self.server = ThreadingHTTPServer(("127.0.0.1", port), AvatarHandler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def wait_trace(self, name, predicate):
        end = time.monotonic() + 15
        while time.monotonic() < end:
            snapshot = self.device("snapshot")
            raw = label(identified(snapshot, "presentation-trace"))
            if raw:
                trace = json.loads(raw)
                if trace["geometry"] and predicate(trace):
                    if self.args.serial:
                        trace["window"] = {
                            key: value / snapshot["androidSnapshot"]["pixelDensity"]
                            for key, value in snapshot["viewport"].items()
                        }
                        trace["hasAccessibleImage"] = label(identified(snapshot, "presentation-image")) == "Jane Doe"
                        trace["hasFallback"] = bool(identified(snapshot, "presentation-fallback"))
                    (self.dir / f"{name}.snapshot.json").write_text(json.dumps(snapshot, indent=2) + "\n")
                    return trace
            time.sleep(0.1)
        raise AssertionError(f"{name}: no matching avatar trace")

    def trial(self, n, mode):
        name = f"{n}-{mode}"
        video = self.dir / f"{name}.mp4"
        self.press(f"case-{mode}")

        def ready(trace):
            if trace["mode"] != mode or trace["mounted"] or trace["pulse"] != "waiting":
                return False
            if mode.startswith("reuse-") and not trace["prepared"]:
                return False
            if mode == "pulse":
                return True
            if mode in ("cold", "error"):
                return trace["cache"] == "miss"
            return trace["cache"] == "memory" if self.args.serial else trace["cache"] not in (None, "miss")

        initial = self.wait_trace(f"{name}-initial", ready)
        before = time.time()
        self.device("record", "start", str(video), "--quality", "high", "--hide-touches")
        final = None
        try:
            self.device("press", "id=start-presentation")
            final = self.wait_trace(f"{name}-final", lambda row: (
                row["pulse"] == "pulseBlue" if mode == "pulse"
                else row["mounted"] and row["status"] == ("error" if mode == "error" else "loaded")))
            time.sleep(1.2 if self.args.serial else 0.25)
        finally:
            recording = self.device("record", "stop")
        timestamps, samples = analyze_video(video, initial)
        (self.dir / f"{name}.samples.json").write_text(json.dumps(samples, indent=2) + "\n")
        phases = [r for r in samples if r["time"] >= timestamps["firstCommit"]]
        pink = [r for r in phases if r["tile"] == "pink"]
        loaded = [r for r in phases if r["tile"] == "image"]
        require(loaded or mode == "error", f"{name}: no visible blue image or control tile")
        if mode in ("pulse", "cold", "error") and (not self.args.serial or mode != "pulse"):
            require(pink, f"{name}: capture missed the positive pink control")
        if self.args.serial and not mode.startswith("raw-") and mode != "pulse":
            require(final["hasAccessibleImage"] == (mode != "error"),
                    f"{name}: unexpected Android accessibility image")
            require(final["hasFallback"] == (mode == "error"),
                    f"{name}: unexpected Android accessibility fallback")
        if mode == "pulse":
            require(all(row["commit"] == "control-pink" for row in pink), "Pulse marker and tile differ")
        elif not mode.startswith("raw-") or mode.startswith("raw-layer-"):
            require(all(row["commit"] == "live" and row["fallbackMarker"] == "fallback-marker"
                        for row in pink), "Pink Avatar frames must include the fallback and commit markers")
        row = {"initial": initial, "final": final, "recording": {
                   k: recording.get(k) for k in ("recordingBackend", "durationMs", "capturedDurationMs")
               }, "timestamps": timestamps, "firstMountedFrame": phases[0],
               "pinkFrames": pink, "firstBlueFrame": loaded[0] if loaded else None}
        if mode.endswith("alpha"):
            row["fallbackThroughAlphaFrames"] = [
                frame for frame in loaded
                if frame["leftTile"] == "pink"
            ]
            require(any(frame["leftTile"] == "waiting" for frame in loaded),
                    "Transparent region never cleared to the tile background")
        alpha_pink_count = len(row.get("fallbackThroughAlphaFrames", []))
        row["videoSha256"] = hashlib.sha256(video.read_bytes()).hexdigest()
        row["requestsAfterCaptureStarted"] = [
            e for e in self.requests() if e["at"] > before and urlsplit(initial["uri"]).path in e["path"]
        ]
        if mode == "cold":
            require(row["requestsAfterCaptureStarted"], "Cold positive control made no image request")
        if mode.endswith("cached"):
            require(not row["requestsAfterCaptureStarted"], "Cache-only trial made a new image request")
        self.report["cases"][name] = row
        self.save()
        print(f"{name}: {len(pink)} pink frames, first blue at {timestamps['firstBlue']}, "
              f"{alpha_pink_count} samples with pink visible through alpha", flush=True)
        if self.args.serial and mode == "default":
            self.device("press", "id=replace-presentation-source")
            row["replacement"] = self.wait_trace(f"{name}-replacement", lambda trace: (
                trace["activeUri"] != trace["uri"] and trace["status"] == "loaded" and
                any(e.get("uri") == trace["activeUri"] for e in trace["lifecycle"])))
            self.save()

    def requests(self):
        return [json.loads(line) for line in self.log.read_text().splitlines()] if self.log.exists() else []

    def run(self):
        try:
            args = [] if self.args.serial else ["--launch-console", str(self.dir / "app-console.log")]
            opened = self.device("open", self.args.bundle_id, "--metro-host", "127.0.0.1",
                                 "--metro-port", self.port, "--foreground", "--relaunch", *args)
            self.report["device"] = {k: opened.get(k) for k in ("device_udid", "serial", "model", "osVersion", "appBundleId")}
            initial = self.wait_trace("ready", lambda row: row["renderer"] == "Fabric")
            context = "avatar/root/AvatarRootContext"
            native_directory = self.app / "node_modules/@rnbase-ui/react/dist/native"
            context_file = f"{context}.native.js"
            if not (native_directory / context_file).exists():
                context_file = f"{context}.js"
            self.verify_bundle(initial, [*MODULES, context_file], platform="android" if self.args.serial else "ios")
            for n, mode in enumerate(self.args.case, 1):
                self.trial(n, mode)
        finally:
            self.server.shutdown()
            self.thread.join()
            self.server.server_close()
            self.save()


class AndroidAvatarReplay(AvatarReplay):
    def device(self, *command):
        result = subprocess.run(
            ["agent-device", *map(str, command), "--platform", "android", "--serial", self.args.serial,
             "--session", self.args.session, "--json"],
            env=self.env, capture_output=True, text=True, timeout=100,
        )
        with (self.dir / "actions.ndjson").open("a") as log:
            print(json.dumps({"command": command, "stdout": result.stdout, "stderr": result.stderr}), file=log)
        require(result.returncode == 0, f"{command}: {result.stdout} {result.stderr}")
        return json.loads(result.stdout)["data"]


def read_video_frames(video, trace, alpha=False):
    probe = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "v:0", "-show_frames", "-show_streams",
        "-show_entries", "stream=width,height:frame=best_effort_timestamp_time", "-of", "json", str(video)
    ]))
    video_width, video_height = (probe["streams"][0][axis] for axis in ("width", "height"))
    sx, sy = video_width / trace["window"]["width"], video_height / trace["window"]["height"]
    require(abs(sx - sy) < 0.1, f"Unexpected window/display scale: {(sx, sy)}")
    layout = trace["geometry"]
    left = math.floor(min(rect["x"] for rect in layout.values()))
    top = math.floor(min(rect["y"] for rect in layout.values()))
    width = math.ceil(max(rect["x"] + rect["width"] for rect in layout.values())) - left
    height = math.ceil(max(rect["y"] + rect["height"] for rect in layout.values())) - top
    crop = ":".join(str(round(v)) for v in (width * sx, height * sy, left * sx, top * sy))
    pixels = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(video), "-vf",
        f"crop={crop}:exact=1,scale={width}:{height}:flags=area", "-an", "-fps_mode", "passthrough",
        "-enc_time_base", "demux", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"
    ])
    size = width * height * 3
    require(len(pixels) == size * len(probe["frames"]), "Decoder and original timestamps disagree")

    def screen_color(frame, rect, dx, dy):
        x, y = round(rect["x"] + dx - left), round(rect["y"] + dy - top)
        indices = [(ay * width + ax) * 3 for ay in range(y - 2, y + 3) for ax in range(x - 2, x + 3)]
        return tuple(round(sum(frame[i + c] for i in indices) / len(indices)) for c in range(3))

    def classify(rgb):
        distance, name = min((sum(abs(a - b) for a, b in zip(rgb, color)), name)
                             for name, color in COLORS.items())
        return name if distance < 44 else "other"

    clock = layout["clock"]
    x0 = round(clock["x"] - left)
    center = round(clock["y"] + clock["height"] / 2 - top)
    frames = []
    for n, sample in enumerate(probe["frames"]):
        frame = memoryview(pixels)[n * size:(n + 1) * size]
        indices = [x for x in range(x0, x0 + round(clock["width"])) if
                   min(frame[3 * (center * width + x):3 * (center * width + x + 1)]) > 200]
        tile = screen_color(frame, layout["tile"], 86 if alpha else 55, 45)
        left_tile = screen_color(frame, layout["tile"], 8, 45)
        center_tile = screen_color(frame, layout["tile"], 55, 45)
        marker = screen_color(frame, layout["commit"], 16, 16)
        status_marker = screen_color(frame, layout["commit"], 16, 28)
        fallback_marker = screen_color(frame, layout["tile"], 10, 9)
        frames.append({"frame": n, "time": float(sample["best_effort_timestamp_time"]),
                       "tile": classify(tile), "tileRGB": tile,
                       "leftTile": classify(left_tile), "leftTileRGB": left_tile,
                       "centerTileRGB": center_tile,
                       "commit": classify(marker), "commitRGB": marker,
                       "statusMarker": classify(status_marker),
                       "fallbackMarker": classify(fallback_marker),
                       "clock": round(sum(indices) / len(indices) - x0, 1) if indices else None})
    return frames


def analyze_video(video, trace):
    frames = read_video_frames(video, trace, alpha=trace["mode"].endswith("alpha"))
    before = next((frame["frame"] for frame in frames if frame["commit"] in ("live", "control-pink", "image")), None)
    require(before is not None and before > 0, "The recording missed the transition from idle")
    blue = next((frame["frame"] for frame in frames[before:] if frame["tile"] == "image"), None)
    require(blue is not None or trace["mode"] == "error",
            f"Missing blue presentation. Final recorded tile: {frames[-1]['tileRGB']}")
    edge = frames[before - 1:min(len(frames), (blue if blue is not None else before) + 2)]
    gaps = [round(b["time"] - a["time"], 5) for a, b in zip(edge, edge[1:])]
    return {"frames": len(frames), "firstCommit": frames[before]["time"],
            "firstBlue": frames[blue]["time"] if blue is not None else None,
            "nearTransitionGapsSeconds": gaps,
            "nearTransitionClock": [frame["clock"] for frame in edge]}, frames


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True)
    target = parser.add_mutually_exclusive_group(required=True)
    target.add_argument("--udid")
    target.add_argument("--serial")
    parser.add_argument("--bundle-id", required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--session", default="avatar-presentation")
    parser.add_argument("--case", choices=(*CASES, *LAYER_CASES, "error"), nargs="+")
    args = parser.parse_args()
    if args.serial and not args.serial.startswith("emulator-"):
        parser.error("Use the serial of the assigned Android emulator")
    args.case = args.case or (ANDROID_CASES if args.serial else CASES)
    (AndroidAvatarReplay if args.serial else AvatarReplay)(args).run()
