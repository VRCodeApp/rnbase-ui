"""Sample calibrated screen pixels at the Fabric measurement times."""

from bisect import bisect_right
import json
import subprocess

from identity import sha


# Coordinates are in the iPhone 17e's 390 x 844 point display. Each measurement
# uses a 6 x 6 interior patch above the label and away from the patch edges.
CROP_Y = 80
WIDTH = 336
HEIGHT = 298
LANES = {"field": 100, "tabs": 226, "cancel": 352}
MARKER, BLACK, WHITE = 20, 44, 68
PANELS = {"field": (144,), "tabs": (144, 272), "cancel": (144, 272)}


def video_frames(path):
    timings = subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "v:0", "-show_frames",
        "-show_entries", "frame=best_effort_timestamp_time", "-of", "json", str(path),
    ], text=True)
    timestamps = [round(float(frame["best_effort_timestamp_time"]) * 1000)
                  for frame in json.loads(timings)["frames"]]
    extraction = ["ffmpeg", "-v", "error", "-i", str(path), "-an", "-fps_mode", "passthrough",
                  "-vf", f"scale=390:844,crop={WIDTH}:{HEIGHT}:0:{CROP_Y},format=gray,settb=1/60,setpts=N",
                  "-enc_time_base", "filter",
                  "-f", "rawvideo", "pipe:1"]
    rows = []
    with subprocess.Popen(extraction, stdout=subprocess.PIPE) as decoder:
        for timestamp in timestamps:
            frame = decoder.stdout.read(WIDTH * HEIGHT)
            assert len(frame) == WIDTH * HEIGHT, (path, timestamp)
            rows.append((timestamp, {lane: luma(frame, lane) for lane in LANES}))
        assert not decoder.stdout.read(1), path
        assert decoder.wait() == 0, path
    return timestamps, rows


def luma(frame, lane):
    y = LANES[lane] - CROP_Y

    def box(x):
        pixels = (frame[row * WIDTH + x - 3:row * WIDTH + x + 3] for row in range(y - 3, y + 3))
        return round(sum(map(sum, pixels)) / 36, 2)

    return [box(x) for x in (MARKER, BLACK, WHITE, *PANELS[lane])]


def calibrated(raw):
    _, black, white, *patches = raw
    assert black <= 30 and white >= 220, raw
    return [round((white - patch) / (white - black), 3) for patch in patches]


def observe(path, events):
    video_hash = sha(path.read_bytes())
    timestamps, rows = video_frames(path)
    marker_frames = {lane: [] for lane in LANES}
    marker_state = dict.fromkeys(LANES, False)
    tap_pts = {}
    for pts, frame in rows:
        for lane, raw in frame.items():
            marker, black, white, *_ = raw
            if black > 30 or white < 220:
                continue
            state = marker < (white + black) / 2
            if state != marker_state[lane]:
                marker_state[lane] = state
                marker_frames[lane].append(pts)

    for lane, actions in {"field": ("show", "hide"), "tabs": ("away",),
                          "cancel": ("away", "back")}.items():
        assert len(marker_frames[lane]) == len(actions), (lane, marker_frames)
        tap_pts.update(zip((f"{lane}-{action}" for action in actions), marker_frames[lane]))

    taps = {}
    for lane, event, at, detail in events:
        if event == "tap":
            action = detail if lane == "field" else {"one": "back", "two": "away"}[detail["value"]]
            taps[f"{lane}-{action}"] = at

    def sample(key, offset):
        pts = tap_pts[key] + offset
        index = bisect_right(timestamps, pts) - 1
        assert 0 <= index < len(rows) and pts <= timestamps[-1], (key, pts)
        at, frame = rows[index]
        lane = key.split("-")[0]
        raw = frame[lane]
        return {"requestedMs": pts, "frameMs": at, "luma": raw, "opacity": calibrated(raw)}

    measurements = {}
    for row, event, at, detail in events:
        if "-" not in event:
            continue
        action, phase = event.split("-", 1)
        if phase not in ("early", "middle", "settled"):
            continue
        lane = row.split("-")[0]
        key = f"{lane}-{action}"
        elapsed = at - taps[key]
        measurements[f"{row}-{event}"] = sample(key, elapsed)
        if detail:
            # Confirm the sampled patch is inside the Fabric host window.
            x = PANELS[lane][1 if row.endswith("-two") else 0]
            assert detail["x"] + 3 <= x <= detail["x"] + detail["width"] - 3, (row, event, detail)
            assert detail["y"] + 3 <= LANES[lane] <= detail["y"] + detail["height"] - 3, (row, event, detail)

    reference = {key: sample(key, -100) for key in taps}
    return {"sha256": video_hash, "tapMarkerFrameMs": tap_pts,
            "before": reference, "measuredFrames": measurements}
