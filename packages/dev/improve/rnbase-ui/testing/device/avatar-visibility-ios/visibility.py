"""Stage packed Avatar fixtures and replay them on the retained iPhone."""

import argparse
from base64 import b64encode
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import struct
import subprocess
import sys
import threading
import time
from urllib.parse import urlsplit
import zlib

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parent / "avatar-presentation"))
from capture import COLORS, MODULES, Replay, identified, label, png_chunk, read_video_frames, require

CASES = ("cold-default", "cold-explicit", "placeholder-default", "placeholder-explicit",
         "stock-placeholder", "placeholder-as-source", "loaded-opacity", "replace", "fail",
         "fallback-exit")
COLORS.update({"placeholder-background": (45, 212, 191), "placeholder-data": (245, 158, 11),
               "caller-opacity": (165, 190, 244)})


def png(color, alpha=False):
    size = 96
    pixel = bytes(COLORS[color])
    row = b"\0" + ((pixel + b"\0") * 40 + (pixel + b"\xff") * 56 if alpha else pixel * size)
    return (b"\x89PNG\r\n\x1a\n" +
            png_chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6 if alpha else 2, 0, 0, 0)) +
            png_chunk(b"IDAT", zlib.compress(row * size)) + png_chunk(b"IEND", b""))


def stage(args):
    subprocess.run(["bash", str(HERE.parent / "upstream-e2e/stage.sh"),
                    args.app, args.seed, args.archives, args.commit], check=True)
    template = (HERE / "App.jsx.template").read_text()
    uri = "data:image/png;base64," + b64encode(png("placeholder-data")).decode()
    app = template.replace("__IMAGE_PORT__", str(args.image_port)).replace("__PLACEHOLDER_DATA_URI__", uri)
    (args.app / "App.jsx").write_text(app)
    (args.app / "avatar-image-port.txt").write_text(str(args.image_port) + "\n")


class VisibilityReplay(Replay):
    def __init__(self, args):
        super().__init__(args)
        self.report["reactNative"] = json.loads((self.app / "node_modules/react-native/package.json").read_text())["version"]
        images = {
            "/initial.png": png("image"),
            "/solid.png": png("image"),
            "/alpha.png": png("image", alpha=True),
            "/replace.png": png("replacement", alpha=True),
        }
        self.report["assets"] = {path: hashlib.sha256(body).hexdigest() for path, body in images.items()}
        self.report["assets"]["defaultSource"] = hashlib.sha256(png("placeholder-data")).hexdigest()
        self.requests = []
        self.ready = threading.Event()

        class Handler(BaseHTTPRequestHandler):
            def do_GET(handler):
                path = urlsplit(handler.path).path
                if path not in (*images, "/fail.png"):
                    handler.send_error(404)
                    return
                self.requests.append({"path": handler.path, "event": "request", "at": time.monotonic()})
                if path != "/initial.png" and not self.ready.wait(30):
                    handler.send_error(504)
                    return
                status = 404 if path == "/fail.png" else 200
                self.requests.append({"path": handler.path, "event": "response", "at": time.monotonic(), "status": status})
                if status == 404:
                    handler.send_error(status)
                    return
                body = images[path]
                handler.send_response(status)
                handler.send_header("Content-Type", "image/png")
                handler.send_header("Content-Length", str(len(body)))
                handler.send_header("Cache-Control", "no-store")
                handler.end_headers()
                handler.wfile.write(body)

            def log_message(self, *_):
                pass

        port = int((self.app / "avatar-image-port.txt").read_text())
        self.server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def observe(self, name, predicate):
        deadline = time.monotonic() + 18
        trace = None
        while time.monotonic() < deadline:
            snapshot = self.device("snapshot")
            raw = label(identified(snapshot, "visibility-trace"))
            if raw:
                trace = json.loads(raw)
                if trace["geometry"] and predicate(trace):
                    (self.dir / f"{name}.snapshot.json").write_text(json.dumps(snapshot, indent=2) + "\n")
                    trace["hosts"] = {
                        name: label(identified(snapshot, f"visibility-{name}"))
                        for name in ("fallback", "image")
                    }
                    return trace
            time.sleep(0.1)
        raise AssertionError(f"{name}: no matching trace: {trace}")

    def trial(self, index, mode):
        self.press(f"case-{mode}")
        changing_loaded = mode in ("replace", "fail")
        initial = self.observe(f"{mode}-initial", lambda trace: (
            trace["index"] == index and trace["mode"] == mode and not trace["changed"]
            and (not changing_loaded or trace["status"] == "loaded")
        ))
        request_index = len(self.requests)
        self.ready.clear()
        video = self.dir / f"{mode}.mp4"
        self.device("record", "start", str(video), "--quality", "high", "--hide-touches")
        pending = None
        try:
            self.device("press", "id=change-source")
            if mode != "placeholder-as-source":
                pending = self.observe(f"{mode}-pending", lambda trace: trace["changed"] and trace["status"] == "loading")
            self.ready.set()
            # An immediate data URI can deliver onLoad before onLoadStart.
            # Its control checks the real decode and paint directly.
            final = self.observe(f"{mode}-final", lambda trace: (
                trace["changed"] and (
                    any(event["phase"] == "image-load" for event in trace["events"])
                    if mode == "placeholder-as-source"
                    else trace["status"] == ("error" if mode == "fail" else "loaded")
                )
            ))
        finally:
            self.ready.set()
            recording = self.device("record", "stop")
        frames = read_video_frames(video, initial, alpha=True)
        (self.dir / f"{mode}.samples.json").write_text(json.dumps(frames, indent=2) + "\n")
        edge = next((index for index, frame in enumerate(frames) if frame["commit"] == "live"), 0)
        require(edge > 0, f"{mode}: no before/after display samples")
        changed = frames[edge:]
        colors = {}
        for frame in changed:
            colors[frame["tile"]] = colors.get(frame["tile"], 0) + 1
        painted = {"replace": "replacement", "loaded-opacity": "caller-opacity",
                   "placeholder-as-source": "placeholder-data"}.get(mode, "image")
        first_loaded = next((frame for frame in changed if frame["tile"] == painted), None)
        overlap = [frame for frame in changed if frame["tile"] == painted and frame["leftTile"] == "pink"]
        blank = [frame for frame in changed if frame["tile"] == frame["leftTile"] == "waiting"]
        previous = [frame for frame in changed if changing_loaded
                    and frame["tile"] == frame["leftTile"] == "image"]
        requests = self.requests[request_index:]
        if pending:
            require([row["event"] for row in requests] == ["request", "response"]
                    and requests[1]["at"] - requests[0]["at"] > 0.25,
                    f"{mode}: expected a held, distinct HTTP request: {requests}")
            requests = {"path": requests[0]["path"], "status": requests[1]["status"],
                        "heldMs": round(1000 * (requests[1]["at"] - requests[0]["at"]), 2)}
        row = {
            "initialHosts": initial["hosts"], "pendingHosts": pending["hosts"] if pending else None,
            "finalHosts": final["hosts"], "events": final["events"], "requests": requests,
            "colors": colors, "overlapSamples": len(overlap), "blankSamples": len(blank),
            "previousSamples": len(previous), "firstChanged": changed[0], "firstLoaded": first_loaded,
            "beforeLoaded": frames[first_loaded["frame"] - 1] if first_loaded else None,
            "last": frames[-1], "videoSha256": hashlib.sha256(video.read_bytes()).hexdigest(),
            "recordingBackend": recording["recordingBackend"],
        }
        self.report["cases"][mode] = row
        self.save()
        require(bool(first_loaded) == (mode != "fail"), f"{mode}: unexpected final display sample")
        print(mode, colors, row["pendingHosts"], row["finalHosts"], flush=True)

    def run(self):
        try:
            opened = self.device("open", self.args.bundle_id, "--metro-host", "127.0.0.1",
                                 "--metro-port", self.port, "--foreground", "--relaunch", "--timeout", 90000,
                                 "--launch-console", str(self.dir / "console.log"))
            self.report["device"] = {key: opened.get(key) for key in ("model", "osVersion", "appBundleId")}
            ready = self.observe("ready", lambda trace: trace["renderer"] == "Fabric" and trace["hermes"])
            self.verify_bundle(ready, [*MODULES, "avatar/root/AvatarRootContext.native.js"])
            for index, mode in enumerate(self.args.case, 1):
                self.trial(index, mode)
        finally:
            self.server.shutdown()
            self.thread.join()
            self.server.server_close()
            self.save()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    staging = commands.add_parser("stage")
    for arg in ("app", "seed", "archives"):
        staging.add_argument("--" + arg, type=Path, required=True)
    staging.add_argument("--commit", required=True)
    staging.add_argument("--image-port", type=int, required=True)
    device = commands.add_parser("capture")
    for arg in ("app", "metro", "evidence"):
        device.add_argument("--" + arg, type=Path, required=True)
    device.add_argument("--udid", required=True)
    device.add_argument("--bundle-id", default="dev.improve.rnbase.fabric21dff9")
    device.add_argument("--session", default="avatar-visibility-audit")
    device.add_argument("--case", choices=CASES, nargs="+", default=CASES)
    args = parser.parse_args()
    if args.command == "stage":
        stage(args)
    else:
        VisibilityReplay(args).run()
