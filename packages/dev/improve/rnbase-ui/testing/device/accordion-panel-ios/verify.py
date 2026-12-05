"""Verify retained native hosts, measured layout and recorded paint."""
from collections import defaultdict
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tarfile


HERE = Path(__file__).resolve().parent
MODULE = "package/dist/native/accordion/panel/AccordionPanel.native.js"
SWITCH = "keeps the closing panel visible until its exit transition completes when switching items"
ACTIVITY = "does not replay open keyframe animations from inline styles when revealing a panel opened by the user"
MARKS = {"initial": (22, 22, 22), "switched": (252, 198, 16), "hidden": (175, 16, 187), "revealed": (16, 199, 199)}
COLORS = {"first": (255, 35, 0), "second": (0, 208, 49), "activity": (25, 93, 255)}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def selected(records, event):
    return [row for row in records if row["event"] == event]


def event_times(records, event):
    return [round(row["ms"], 1) for row in selected(records, event)]


def panel_height(row, name):
    bounds = row["panels"][name]["bounds"]
    return bounds[3] if bounds else 0


def paint(recording, panels):
    top, bottom, x = 80, 480, 162
    height = bottom - top
    # Keep every encoded frame, including the last update in a low-motion recording.
    filters = f"settb=1/60,setpts=N,scale=390:844:flags=neighbor,format=rgb24,crop=1:{height}:{x}:{top}"
    data = subprocess.check_output([
        "ffmpeg", "-v", "error", "-threads", "2", "-i", str(recording), "-vf", filters,
        "-pix_fmt", "rgb24", "-fps_mode", "passthrough", "-enc_time_base", "1:60", "-f", "rawvideo", "-",
    ])
    assert data and len(data) % (height * 3) == 0

    def near(pixel, color):
        return max(abs(actual - target) for actual, target in zip(pixel, color, strict=True)) <= 48

    painted = defaultdict(list)
    for offset in range(0, len(data), height * 3):
        colors = [data[offset + row * 3:offset + (row + 1) * 3] for row in range(height)]
        marker = colors[102 - top]
        phase = next((phase for phase, color in MARKS.items() if near(marker, color)), None)
        if phase is None:
            continue
        spans = {}
        for name in panels:
            occupied = [y for y, pixel in enumerate(colors[170 - top:], 170) if near(pixel, COLORS[name])]
            # The label can interrupt the colored column inside a fully painted panel.
            spans[name] = occupied[-1] - occupied[0] + 1 if occupied else 0
        painted[phase].append(spans)
    return {"sha256": sha(recording), "encodedFrames": len(data) // (height * 3), "column": x, "phases": dict(painted)}


def actual_switch(records, painted, broken):
    frames = selected(records, "frame")
    values = selected(records, "value")
    touch, = selected(records, "touch")
    change, = values
    assert touch["name"] == "second" and touch["ms"] < change["ms"]
    assert change["reason"] == "trigger-press" and change["value"] == [1]
    first = [row for row in frames if row["phase"] == "initial"][-1]
    final = [row for row in frames if row["phase"] == "switched"][-1]
    assert first["panels"]["first"]["open"] and panel_height(first, "first") == 96
    assert panel_height(first, "second") == 0
    assert panel_height(final, "first") == 0 and not final["panels"]["first"]["ending"]
    assert panel_height(final, "second") == 72 and final["panels"]["second"]["open"]
    assert all(panel["connected"] and panel["host"] == first["panels"][name]["host"]
               for name, panel in final["panels"].items())
    assert final["panels"]["first"]["display"] == "none"

    start, = selected(records, "exit-start")
    finish, = selected(records, "exit-finish")
    assert start["duration"] == 300 and finish["finished"] == (not broken)
    before_completion = [row for row in frames if start["ms"] <= row["ms"] < finish["ms"]]
    middle = [row for row in before_completion if 0 < panel_height(row, "first") < 96]
    for row in middle:
        old, new = (row["panels"][name] for name in ("first", "second"))
        assert old["host"] == first["panels"]["first"]["host"] and old["connected"]
        assert old["ending"] and not old["open"] and old["display"] != "none"
        assert old["pointerEvents"] == "none" and new["open"] and panel_height(row, "second") == 72

    colors = painted["phases"]
    assert colors["initial"][-1]["first"] >= 94
    assert colors["switched"][-1]["first"] == 0 and colors["switched"][-1]["second"] >= 70
    red_and_green = [row["first"] for row in colors["switched"] if 2 <= row["first"] <= 94 and row["second"] >= 70]
    if broken:
        assert not middle and not red_and_green
    else:
        assert len({round(panel_height(row, "first")) for row in middle}) >= 3
        assert len(set(red_and_green)) >= 3
    return {"initial": first["panels"], "final": final["panels"], "exitFinished": finish["finished"],
            "exitElapsedMs": round(finish["ms"] - start["ms"], 1),
            "intermediateNativeHeights": [round(panel_height(row, "first"), 2) for row in middle],
            "intermediatePaintedHeightsWithSecondPanel": red_and_green}


def actual_activity(records, painted, replay):
    frames = selected(records, "frame")
    touch, = selected(records, "touch")
    change, = selected(records, "value")
    assert touch["name"] == "trigger" and touch["ms"] < change["ms"]
    assert change["reason"] == "trigger-press" and change["value"] == [0]
    hide, reveal = selected(records, "activity-toggle")
    assert (hide["next"], reveal["next"]) == ("hidden", "revealed")
    assert len(selected(records, "enter-start")) == (2 if replay else 1)
    finishes = selected(records, "enter-finish")
    assert len(finishes) == (2 if replay else 1) and all(row["finished"] for row in finishes)
    assert finishes[0]["ms"] < hide["ms"] < reveal["ms"]
    initial = [row for row in frames if row["phase"] == "initial"]
    full = initial[-1]["panels"]["activity"]
    final = frames[-1]["panels"]["activity"]
    assert not initial[0]["panels"]["activity"]["open"] and panel_height(initial[0], "activity") == 0
    assert full["open"] and full["bounds"][3] == 96 and full["connected"]
    assert final == full and not final["starting"]
    hidden = [row["panels"]["activity"] for row in frames if row["phase"] == "hidden"]
    revealed = [row for row in frames if row["phase"] == "revealed"]
    assert hidden and revealed
    assert all(row["panels"]["activity"]["host"] == full["host"] and row["panels"]["activity"]["open"]
               and not row["panels"]["activity"]["starting"] for row in revealed)
    small = [round(panel_height(row, "activity"), 2) for row in revealed if 0 < panel_height(row, "activity") < 96]
    phases = {phase: [row["activity"] for row in group] for phase, group in painted["phases"].items()}
    opening = [height for height in phases["initial"] if 2 <= height <= 94]
    reveal_paint = [height for height in phases["revealed"] if 2 <= height <= 94]
    assert opening and phases["initial"][-1] >= 94
    assert set(phases["hidden"]) == {0} and phases["revealed"][-1] >= 94
    if replay:
        assert small and reveal_paint
    else:
        assert not small and not reveal_paint
    return {"beforeHide": full, "hiddenFrames": hidden, "afterReveal": final,
            "enterStartsMs": event_times(records, "enter-start"), "enterFinishesMs": event_times(records, "enter-finish"),
            "openingIntermediatePaintedHeights": opening, "revealIntermediateNativeHeights": small,
            "revealIntermediatePaintedHeights": reveal_paint}


def renderer(run, broken):
    report = json.loads((run / "jest.json").read_text())
    entries = [row for suite in report["testResults"] for row in suite["assertionResults"]
               if "<Accordion.Panel />" in row["fullName"] and row["title"] in (SWITCH, ACTIVITY)]
    assert len(entries) == 2
    cases = {row["title"]: row["status"] for row in entries}
    assert cases == {SWITCH: "failed" if broken else "passed", ACTIVITY: "passed"}, cases
    return cases


def verify(root):
    lanes = {}
    baseline_files = None
    for mode in ("baseline", "no-exit-hold"):
        run = root / mode
        capture = json.loads((run / "capture.json").read_text())
        identity = capture["identity"]
        assert identity["fixtureSha256"] == sha(HERE / "App.jsx.template")
        assert identity["reactNativeVersion"] == "0.88.1" and identity["runtime"]["fabric"] and identity["runtime"]["hermes"]
        assert capture["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
        assert not (run / "runtime-errors.jsonl").read_text().strip()
        for package, verified in identity["packages"].items():
            path, = (run / "archives").glob(f"rnbase-ui-{package}-*.tgz")
            assert sha(path) == verified["archiveSha256"] and verified["metroMatchedNativeModules"] > 0
        react, = (run / "archives").glob("rnbase-ui-react-*.tgz")
        with tarfile.open(react) as archive:
            files = {member.name: hashlib.sha256(archive.extractfile(member).read()).hexdigest()
                     for member in archive if member.isfile()}
        if mode == "baseline":
            baseline_files = files
        else:
            assert files.keys() == baseline_files.keys()
            assert [name for name in files if files[name] != baseline_files[name]] == [MODULE]
            baseline = lanes["baseline"]
            assert baseline["device"] == capture["device"] and baseline["retainedSha256"] == capture["retainedSha256"]
            assert identity["packages"]["utils"] == baseline["identity"]["packages"]["utils"]
        trials = {}
        for trial in capture["trials"]:
            name = trial["name"]
            panels = ("first", "second") if name == "switch" else ("activity",)
            painted = paint(run / f"{name}.mp4", panels)
            measured = (actual_switch(trial["records"], painted, mode == "no-exit-hold") if name == "switch"
                        else actual_activity(trial["records"], painted, name == "activity-replay"))
            trials[name] = {"layout": measured, "paint": painted}
        assert set(trials) == ({"switch", "activity", "activity-replay"} if mode == "baseline" else {"switch"})
        lanes[mode] = {key: value for key, value in capture.items() if key != "trials"} | {
            "panelModuleSha256": files[MODULE], "renderer": renderer(run, mode == "no-exit-hold"), "observations": trials,
        }
    return lanes


if __name__ == "__main__":
    print(json.dumps(verify(Path(sys.argv[1])), indent=2))
