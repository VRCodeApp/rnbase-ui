"""Read the recorded simulator display at its original frame timestamps."""

import argparse
from collections import defaultdict
import json
from pathlib import Path
import subprocess


def read_records(log, prefix):
    return [json.loads(line.removeprefix(prefix))
            for line in log.read_text().splitlines() if line.startswith(prefix)]


def rgb(hex_value):
    return tuple(bytes.fromhex(hex_value)[:3])


def distance(a, b):
    return sum(abs(x - y) for x, y in zip(a, b))


def sample_display(video, geometry, mounts):
    probe = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "v:0", "-show_frames",
        "-show_entries", "frame=best_effort_timestamp_time", "-of", "json", str(video),
    ]))
    width, height = 240, 96
    scale = geometry["scale"]
    crop = ":".join(str(round(v * scale)) for v in (width, height, geometry["x"], geometry["y"]))
    pixels = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(video), "-vf",
        f"crop={crop}:exact=1,scale={width}:{height}:flags=area", "-an",
        "-fps_mode", "passthrough", "-enc_time_base", "demux", "-pix_fmt", "rgb24", "-f", "rawvideo", "-",
    ])
    frame_size = width * height * 3
    timestamps = [float(frame["best_effort_timestamp_time"]) for frame in probe["frames"]]
    if len(pixels) != frame_size * len(timestamps):
        raise ValueError("Decoded frames and recorded timestamps differ")
    palette = {mount["phase"]: rgb(mount["phaseColor"]) for mount in mounts
               if mount["phase"] not in ("ready", "idle", "warm")}
    summary = defaultdict(list)

    def color(frame, x, y):
        indices = [frame * frame_size + (py * width + px) * 3
                   for py in range(y - 2, y + 3) for px in range(x - 2, x + 3)]
        return tuple(round(sum(pixels[i + channel] for i in indices) / len(indices))
                     for channel in range(3))

    def display_clock(frame):
        if frame < 0 or frame >= len(timestamps):
            return None
        offset = frame * frame_size + 8 * width * 3
        white_pixels = [x for x in range(136, width)
                        if min(pixels[offset + x * 3:offset + (x + 1) * 3]) > 200]
        return round(sum(white_pixels) / len(white_pixels), 1) if white_pixels else None

    for frame, timestamp in enumerate(timestamps):
        marker = color(frame, 104, 8)
        delta, phase = min((distance(marker, target), phase) for phase, target in palette.items())
        mounted = color(frame, 104, 48)
        if delta < 48 and (phase in ("pulse", "pulse-end") or distance(mounted, (0, 255, 0)) < 48):
            summary[phase].append({
                "frame": frame, "time": timestamp, "left": color(frame, 8, 48),
                "right": color(frame, 86, 48), "mounted": mounted, "phaseMarker": marker,
                "displayClock": [display_clock(i) for i in (frame - 1, frame, frame + 1)],
                "priorGap": round(timestamp - timestamps[frame - 1], 6) if frame else None,
                "nextGap": round(timestamps[frame + 1] - timestamp, 6) if frame + 1 < len(timestamps) else None,
            })
    return summary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video", type=Path)
    parser.add_argument("log", type=Path)
    args = parser.parse_args()
    geometry, = read_records(args.log, "AVATAR_SURFACE ")
    mounts = read_records(args.log, "AVATAR_FABRIC ")
    phases = sample_display(args.video, geometry, mounts)
    pink, blue, white, green = map(rgb, ("ff0099", "2563eb", "ffffff", "00ff00"))
    report = {}
    for phase, frames in phases.items():
        report[phase] = {
            "count": len(frames), "first": frames[0],
            "pinkFrames": sum(distance(frame["right"], pink) < 48 for frame in frames),
            "firstFabricMount": next(mount for mount in mounts if mount["phase"] == phase),
        }
    print(json.dumps(report, indent=2))
    if (not phases["pulse"] or distance(phases["pulse"][0]["right"], pink) >= 48
            or not phases["pulse-end"] or distance(phases["pulse-end"][0]["right"], rgb("0044ff")) >= 48):
        raise AssertionError("The recorder missed the pink/blue calibration")
    for phase in ("warm-default", "warm-cache-only"):
        first = phases[phase][0]
        clock = first["displayClock"]
        if (distance(first["left"], white) >= 48 or distance(first["right"], blue) >= 48
                or distance(first["mounted"], green) >= 48 or report[phase]["pinkFrames"]):
            raise AssertionError(f"{phase} did not first sample a mounted alpha image without pink")
        if None in clock or clock[0] == clock[1] or clock[1] == clock[2]:
            raise AssertionError(f"The recording did not resolve the display clock around {phase}")
    if not report["404"]["pinkFrames"]:
        raise AssertionError("The 404 fallback did not reach the recorded display")


if __name__ == "__main__":
    main()
