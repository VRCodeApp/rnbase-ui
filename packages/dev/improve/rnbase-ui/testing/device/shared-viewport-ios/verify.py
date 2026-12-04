"""Check the packed renderer, Fabric bounds, transition ownership and recorded pixels."""
import argparse
import hashlib
from itertools import groupby
import json
from pathlib import Path
import subprocess
import tarfile


FOCUS_TITLES = (
    "sets `data-activation-direction` from the previous to the new trigger",
    "creates morphing containers after a kept-mounted popup closes and reopens",
    "shows the latest content after rapid trigger changes",
)
SWITCHES = (("A", "B", "right down"), ("A", "B", "right down"),
            ("B", "C", "left up"), ("C", "A", "right up"))
SIZES = {"A": (116, 64), "B": (152, 86), "C": (100, 52)}
RENDERER_FAILURES = {
    "baseline": (),
    "geometry": FOCUS_TITLES[1:],
    "interruption": FOCUS_TITLES + (
        "creates morphing containers during transitions",
        "keeps the latest transition active during rapid trigger changes",
        "cleans up the transition when a lagging payload remounts the current container",
    ),
}
HOOK = "package/dist/native/utils/popups/viewport/useNativePopupViewport.native.js"


def renderer(run, mode):
    report = json.loads((run / "jest.json").read_text())
    cases = report["testResults"][0]["assertionResults"]
    assert len(cases) == 88 and report["numPendingTests"] == 0
    failure_names = RENDERER_FAILURES[mode]
    assert report["numFailedTests"] == len(failure_names) * 4
    for row in cases:
        assert row["status"] == ("failed" if row["title"] in failure_names else "passed"), row
    titles = [row["fullName"] for row in cases if row["title"] in FOCUS_TITLES]
    assert len(set(titles)) == len(titles) == 12
    return {"passed": report["numPassedTests"], "failed": report["numFailedTests"], "auditedTitles": titles}


def measure(trial, duration, mode):
    records = trial["records"]
    events = [row["value"] for row in records if row["event"] == "touch"]
    samples = [row["value"] for row in records if row["event"] == "sample"]
    assert "".join(e["id"] for e in events) == "ABABCA"
    assert all(abs(event[axis] - point) <= 1 for event in events
               for axis, point in zip(("x", "y"), trial["points"][event["id"]]))
    trigger_reason = "trigger-press" if trial["activation"] == "press" else "trigger-hover"
    opens = [row["value"]["reason"] for row in records if row["event"] == "open-change" and row["value"]["value"]]
    assert opens == [trigger_reason] * 6
    close, = [row["value"] for row in records if row["event"] == "close"]
    assert all(len(row["current"]) <= 1 and len(row["previous"]) <= 1 for row in samples)
    boundaries = [event["ms"] for event in events] + [float("inf")]
    phases = [[row for row in samples if start <= row["ms"] < end]
              for start, end in zip(boundaries, boundaries[1:])]

    def active(phase, label):
        return [row for row in phase if row["open"] and row["current"]
                and row["current"][0]["label"] == label and row["viewport"] and row["viewport"][2] > 0]

    active_phases = [active(phase, label) for phase, label in zip(phases, "ABABCA")]
    assert all(active_phases), [len(rows) for rows in active_phases]
    initial, first_b, reopened, rapid_b, rapid_c, final_a = active_phases
    switch_gaps = [round(later[0]["ms"] - earlier[0]["ms"])
                   for earlier, later in ((rapid_b, rapid_c), (rapid_c, final_a))]
    assert all(0 < gap < duration - 200 for gap in switch_gaps), switch_gaps
    assert not initial[-1]["transitioning"] and not initial[-1]["previous"]
    assert not first_b[-1]["transitioning"] and not first_b[-1]["previous"]
    closed = next(row for row in phases[1] if row["ms"] >= close["ms"] and not row["open"]
                  and row["popup"] == [0, 0, 0, 0])
    assert initial[-1]["popupId"] == closed["popupId"] == reopened[-1]["popupId"]
    assert not reopened[-1]["transitioning"] and not reopened[-1]["previous"]
    assert not final_a[-1]["transitioning"] and not final_a[-1]["previous"]

    switches = []
    for (from_, to, direction), preceding, phase in zip(
        SWITCHES, (initial, reopened, rapid_b, rapid_c), (first_b, rapid_b, rapid_c, final_a)
    ):
        measured = [row for row in phase if row["direction"] == direction and row["popup"] == row["positioner"]
                    and row["popup"] == row["viewport"] == row["current"][0]["bounds"]
                    and tuple(row["popup"][2:]) == SIZES[to]]

        def aligned(row):
            x, y, w, _ = row["popup"]
            tx, ty, tw, th = row["triggers"][to]
            return abs((x + w / 2) - (tx + tw / 2)) <= 1 and abs(y - (ty + th)) <= 1

        stable = [row for row in measured if aligned(row)]
        assert stable, trial["name"]
        row = stable[0]
        transitional = [entry for entry in stable if entry["transitioning"] and entry["previous"]]
        item = {"from": from_, "to": to, "direction": direction, "current": row["current"][0],
                "previous": None, "relativePrevious": None, "firstAlignedSampleMs": round(row["ms"]),
                "pendingSamplesAtTarget": len(transitional),
                "preAlignmentBounds": [entry["popup"] for entry in measured if entry["ms"] < row["ms"]]}
        if transitional:
            shown = transitional[0]
            previous, = shown["previous"]
            assert previous["label"] == from_
            assert previous["host"] == preceding[-1]["current"][0]["host"]
            assert tuple(previous["bounds"][2:]) == SIZES[from_]
            relative = [round(previous["bounds"][i] - shown["viewport"][i], 2) for i in (0, 1)]
            assert relative == ([9, 0] if mode == "geometry" else [0, 0]), (mode, shown)
            item.update(previous=previous, relativePrevious=relative)
        switches.append(item)

    old_deadline = rapid_c[0]["ms"] + duration
    after_superseded = [row for row in final_a if row["transitioning"] and row["previous"]
                        and row["ms"] >= old_deadline + 100]
    if mode == "interruption":
        assert not after_superseded
        assert all(item["pendingSamplesAtTarget"] == 0 for item in switches), switches
    else:
        assert all(item["previous"] for item in switches), switches
        assert after_superseded and after_superseded[-1]["previous"][0]["label"] == "C"
        assert final_a[-1]["current"][0]["host"] == after_superseded[-1]["current"][0]["host"]
    return {
        "activation": trial["activation"], "triggerBounds": initial[-1]["triggers"],
        "triggerReason": trigger_reason,
        "popupIdBeforeCloseClosedReopened": [initial[-1]["popupId"], closed["popupId"], reopened[-1]["popupId"]],
        "closedBounds": closed["popup"], "switches": switches,
        "rapidTouchGapsMs": [round(events[i]["ms"] - events[i - 1]["ms"]) for i in (4, 5)],
        "rapidContentSampleGapsMs": switch_gaps,
        "latestSurvivedOldDeadline": bool(after_superseded),
        "pendingBeyondOldDeadlineMs": round(after_superseded[-1]["ms"] - old_deadline) if after_superseded else None,
        "settledCurrent": final_a[-1]["current"][0],
    }


def paint(recording, switches):
    points = []
    for index in (0, 3, 2):
        x, y, w, h = switches[index]["current"]["bounds"]
        points.append((round(x + w / 2), round(y + min(h, 48) - 8)))
    (ax, ay), (bx, by), (cx, cy) = points
    crop = (
        "scale=390:844:flags=neighbor,format=rgb24,split=3[first][last][previous];"
        f"[first]crop=1:1:{ax}:{ay}[a];[last]crop=1:1:{bx}:{by}[b];[previous]crop=1:1:{cx}:{cy}[c];"
        "[a][b][c]vstack=inputs=3[pixels]"
    )

    def pixels_from(timing):
        return subprocess.check_output([
            "ffmpeg", "-v", "error", "-threads", "2", "-i", str(recording), "-filter_complex_threads", "2",
            "-filter_complex", f"[0:v]{timing},{crop}", "-map", "[pixels]", "-pix_fmt", "rgb24",
            "-fps_mode", "passthrough", "-enc_time_base", "1:15", "-f", "rawvideo", "-",
        ])

    frames = pixels_from("fps=15")
    # Renumber the source frames so low-motion recordings retain their last encoded update.
    encoded = pixels_from("settb=1/15,setpts=N")
    tail = encoded[-9:]
    observations = []
    for index, mix in enumerate(((0, 1), (0, 2))):
        offset = index * 3
        pixels = [list(frames[i:i+3]) for i in range(offset, len(frames), 9)]
        unused, = set(range(3)) - set(mix)

        def blends(channels):
            return min(channels[c] for c in mix) > channels[unused] + 32

        mixed_indices = [i for i, channels in enumerate(pixels)
                         if blends(channels)]
        groups = [[i for _, i in group] for _, group in
                  groupby(enumerate(mixed_indices), key=lambda pair: pair[1] - pair[0])]
        chosen = (groups[0] if index == 0 else groups[-1]) if groups else []
        mixed = [{"frameAt15fps": i, "rgb": pixels[i]} for i in chosen]
        observations.append({"pixel": points[index], "mixedFrameCount": len(mixed),
                             "mixedExamples": mixed[::max(1, (len(mixed) + 2) // 3)],
                             "encodedMixedFrameCount": sum(blends(encoded[i:i+3])
                                                          for i in range(offset, len(encoded), 9)),
                             "lastSampledRgb": pixels[-1],
                             "lastEncodedRgb": list(tail[offset:offset+3])})
    return {"mp4Sha256": hashlib.sha256(recording.read_bytes()).hexdigest(), "samples": observations,
            "encodedFrames": len(encoded) // 9,
            "previousOriginAtEnd": {"pixel": points[2], "lastEncodedRgb": list(tail[-3:])}}


def verify_archives(run, identity):
    for package, matched in identity["packages"].items():
        archive_path, = (run / "archives").glob(f"rnbase-ui-{package}-*.tgz")
        assert hashlib.sha256(archive_path.read_bytes()).hexdigest() == matched["archiveSha256"]
        assert matched["metroMatchedNativeModules"] > 0
    archive_path, = (run / "archives").glob("rnbase-ui-react-*.tgz")
    with tarfile.open(archive_path) as archive:
        return {member.name: hashlib.sha256(archive.extractfile(member).read()).hexdigest()
                for member in archive if member.isfile()}


def verify(root):
    result = {}
    baseline_members = None
    baseline_utils = None
    baseline_device = None
    retained_files = None
    for mode in RENDERER_FAILURES:
        run = root / mode
        capture = json.loads((run / "capture.json").read_text())
        assert capture["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
        assert not (run / "runtime-errors.jsonl").read_text().strip()
        identity = capture["identity"]
        assert identity["runtime"]["fabric"] and identity["runtime"]["hermes"]
        assert identity["fixtureSha256"] == hashlib.sha256(Path(__file__).with_name("App.jsx.template").read_bytes()).hexdigest()
        duration = identity["runtime"]["duration"]
        assert duration == 3200 and identity["reactNativeVersion"] == "0.88.1"
        members = verify_archives(run, identity)
        if mode == "baseline":
            baseline_members = members
            baseline_utils = identity["packages"]["utils"]["archiveSha256"]
            baseline_device = capture["device"]
            retained_files = capture["retainedSha256"]
        else:
            assert members.keys() == baseline_members.keys()
            assert [name for name in members if members[name] != baseline_members[name]] == [HOOK]
            assert identity["packages"]["utils"]["archiveSha256"] == baseline_utils
            assert capture["device"] == baseline_device and capture["retainedSha256"] == retained_files
        device = {}
        for trial in capture["trials"]:
            name = trial["name"]
            measured = measure(trial, duration, mode)
            measured["paint"] = paint(run / f"{name}.mp4", measured["switches"])
            paint_samples = measured["paint"]["samples"]
            mixed_counts = [sample["mixedFrameCount"] for sample in paint_samples]
            if mode == "interruption":
                assert mixed_counts == [0, 0], measured
                assert all(sample["encodedMixedFrameCount"] == 0 for sample in paint_samples), measured
            else:
                assert all(count >= 3 for count in mixed_counts), measured
            red, green, blue = paint_samples[-1]["lastEncodedRgb"]
            assert red >= 240 and green <= 15 and blue <= 15, measured
            assert all(channel >= 240 for channel in measured["paint"]["previousOriginAtEnd"]["lastEncodedRgb"])
            device[name] = measured
        assert set(device) == {"Menu", "Popover", "PreviewCard", "Tooltip"}
        result[mode] = {k: v for k, v in capture.items() if k != "trials"} | {
            "viewportModuleSha256": members[HOOK], "renderer": renderer(run, mode), "families": device,
        }
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    options = parser.parse_args()
    print(json.dumps(verify(options.root), indent=2))
