"""Measure the packed stock Avatar's fallback and source handoffs on iOS Fabric."""

import argparse
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import struct
import sys
import threading
import time
from urllib.parse import urlsplit
import zlib

sys.dont_write_bytecode = True
from capture import COLORS, MODULES, Replay, identified, label, png_chunk, read_video_frames, require

CASES = ("overlap-control", "blank-control", "stock", "exit", "replace", "fail")


def png(color, alpha):
    size = 96
    pixel = bytes(COLORS[color])
    row = b"\0" + (
        (pixel + b"\0") * 40 + (pixel + b"\xff") * 56 if alpha else pixel * size
    )
    return (b"\x89PNG\r\n\x1a\n" + png_chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6 if alpha else 2, 0, 0, 0))
            + png_chunk(b"IDAT", zlib.compress(row * size)) + png_chunk(b"IEND", b""))


class TransitionReplay(Replay):
    def __init__(self, args):
        super().__init__(args)
        self.report["reactNative"] = json.loads(
            (self.app / "node_modules/react-native/package.json").read_text()
        )["version"]
        images = {
            "/initial.png": png("image", False),
            "/reveal.png": png("image", True),
            "/replace.png": png("replacement", True),
        }
        self.report["images"] = {path: hashlib.sha256(body).hexdigest() for path, body in images.items()}
        self.requests = []
        self.response = threading.Event()

        class Handler(BaseHTTPRequestHandler):
            def do_GET(handler):
                path = urlsplit(handler.path).path
                if path not in (*images, "/fail.png"):
                    handler.send_error(404)
                    return

                def log(phase):
                    self.requests.append({"path": handler.path, "phase": phase, "at": time.time()})

                log("request")
                # Hold each new response until the native accessibility snapshot
                # has observed which public host owns presentation while loading.
                if path != "/initial.png" and not self.response.wait(30):
                    handler.send_error(504)
                    return
                log("response")
                if path == "/fail.png":
                    handler.send_error(404)
                    return
                body = images[path]
                handler.send_response(200)
                handler.send_header("Content-Type", "image/png")
                handler.send_header("Cache-Control", "no-store")
                handler.send_header("Content-Length", str(len(body)))
                handler.end_headers()
                handler.wfile.write(body)

            def log_message(self, *_):
                pass

        port = int((self.app / "avatar-image-port.txt").read_text())
        self.server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def observe(self, name, predicate):
        end = time.monotonic() + 18
        trace = None
        while time.monotonic() < end:
            snapshot = self.device("snapshot")
            raw = label(identified(snapshot, "presentation-trace"))
            if raw:
                trace = json.loads(raw)
                if trace["geometry"] and predicate(trace):
                    (self.dir / f"{name}.snapshot.json").write_text(json.dumps(snapshot, indent=2) + "\n")
                    trace["hosts"] = {host: label(identified(snapshot, f"transition-{host}"))
                                      for host in ("fallback", "image")}
                    return trace
            time.sleep(0.1)
        raise AssertionError(f"Missing {name}: {trace}")

    def trial(self, n, mode):
        self.press(f"case-{mode}")
        replacing = mode in ("replace", "fail")
        initial = self.observe(f"{mode}-initial", lambda row: (
            row["trial"] == n and row["mode"] == mode and not row["changed"]
            and row["status"] == ("loaded" if replacing else "error")
        ))
        self.response.clear()
        video = self.dir / f"{mode}.mp4"
        self.device("record", "start", str(video), "--quality", "high", "--hide-touches")
        try:
            self.device("press", "id=change-transition-source")
            pending = self.observe(f"{mode}-pending", lambda row: row["changed"] and row["status"] == "loading")
            self.response.set()
            final = self.observe(f"{mode}-final", lambda row: (
                row["status"] == ("error" if mode == "fail" else "loaded") and not row["blank"]
            ))
        finally:
            self.response.set()
            recording = self.device("record", "stop")
        frames = read_video_frames(video, initial, alpha=True)
        (self.dir / f"{mode}.samples.json").write_text(json.dumps(frames, indent=2) + "\n")
        require(any(frame["commit"] == "live" for frame in frames), f"{mode}: missed source change")
        edge = next(i for i, frame in enumerate(frames) if frame["commit"] == "live")
        require(edge > 0, f"{mode}: missed pre-change frames")
        changed = frames[edge:]
        image = "replacement" if mode == "replace" else "image"
        samples = {
            "fallback": [frame for frame in changed if frame["tile"] == "pink" and frame["fallbackMarker"] == "fallback-marker"],
            "image": [frame for frame in changed if frame["tile"] == image],
            "overlap": [frame for frame in changed if frame["tile"] == image and frame["leftTile"] == "pink"],
            "blank": [frame for frame in changed if frame["tile"] == frame["leftTile"] == "waiting"],
            "previousImage": [frame for frame in changed if replacing and frame["tile"] == frame["leftTile"] == "image"],
        }
        first = {phase: entries[0] if entries else None for phase, entries in samples.items()}
        boundary = (first["image"] or first["fallback"] or changed[0])["frame"]
        around = frames[edge - 1:boundary + 2]
        relevant = {urlsplit(uri).path + "?" + urlsplit(uri).query for uri in (initial["initialUri"], initial["nextUri"])}
        row = {
            "initialHosts": initial["hosts"], "pendingHosts": pending["hosts"], "finalHosts": final["hosts"],
            "lifecycle": final["lifecycle"],
            "requests": [entry for entry in self.requests if entry["path"] in relevant],
            "frameCounts": {phase: len(entries) for phase, entries in samples.items()},
            "lastBeforeChange": frames[edge - 1], "firstAfterChange": changed[0], "last": frames[-1],
            "first": first,
            "previousAtHandoff": frames[boundary - 1],
            "maxSampleGapMs": round(1000 * max(b["time"] - a["time"] for a, b in zip(around, around[1:])), 2),
            "recordingBackend": recording.get("recordingBackend"), "videoSha256": hashlib.sha256(video.read_bytes()).hexdigest(),
        }
        self.report["cases"][mode] = row
        self.save()
        print(mode, row["frameCounts"], row["initialHosts"], row["pendingHosts"], row["finalHosts"], flush=True)
        require(samples["fallback"], f"{mode}: no fallback presentation while awaiting response")
        require(bool(samples["image"]) == (mode != "fail"), f"{mode}: unexpected image samples")
        next_path = urlsplit(initial["nextUri"])
        next_requests = [entry for entry in row["requests"] if entry["path"] == next_path.path + "?" + next_path.query]
        require([entry["phase"] for entry in next_requests] == ["request", "response"]
                and next_requests[1]["at"] - next_requests[0]["at"] > 0.25,
                f"{mode}: did not observe a distinct delayed request")
        if mode == "overlap-control":
            require(samples["overlap"], "The retained control did not expose the fallback through the alpha PNG")
        if mode == "blank-control":
            require(samples["blank"], "The blank control did not expose base tile color")
        if not self.args.observe:
            pending_hosts = {"fallback": "Avatar fallback", "image": None}
            final_hosts = pending_hosts if mode == "fail" else {"fallback": None, "image": "Avatar image"}
            require(pending["hosts"] == pending_hosts, f"{mode}: wrong loading accessibility snapshot")
            require(final["hosts"] == final_hosts, f"{mode}: wrong final accessibility snapshot")
            if mode not in ("overlap-control", "blank-control"):
                require(not any(samples[phase] for phase in ("overlap", "blank", "previousImage")),
                        f"{mode}: observed an overlap, blank, or stale image after the source change")

    def run(self):
        try:
            opened = self.device("open", self.args.bundle_id, "--metro-host", "127.0.0.1", "--metro-port", self.port,
                                 "--foreground", "--relaunch", "--launch-console", str(self.dir / "console.log"))
            self.report["device"] = {k: opened.get(k) for k in ("device_udid", "model", "osVersion", "appBundleId")}
            initial = self.observe("ready", lambda row: row["renderer"] == "Fabric")
            self.verify_bundle(initial, [*MODULES, "avatar/root/AvatarRootContext.native.js"])
            for n, mode in enumerate(self.args.case, 1):
                self.trial(n, mode)
        finally:
            self.server.shutdown()
            self.thread.join()
            self.server.server_close()
            self.save()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--udid", required=True)
    parser.add_argument("--bundle-id", required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--session", default="avatar-source-transitions")
    parser.add_argument("--case", choices=CASES, nargs="+", default=CASES)
    parser.add_argument("--observe", action="store_true", help="Record the handoff on an earlier revision")
    TransitionReplay(parser.parse_args()).run()
