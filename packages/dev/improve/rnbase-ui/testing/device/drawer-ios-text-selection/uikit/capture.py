"""Measure stock paragraph and UITextInput contacts inside and outside Drawer."""

import json
import os
from pathlib import Path
import runpy
import subprocess
import time

HERE = Path(__file__).resolve().parent
DEVICE = HERE.parents[1]
SHARED = runpy.run_path(str(DEVICE / "trigger-disabled-ios/capture.py"))
DRIVER = SHARED["DRIVER"]
shutdown = runpy.run_path(str(DEVICE / "menubar-ios-page-pan/arrangements/capture.py"))["shutdown"]


def milliseconds():
    return time.time_ns() // 1_000_000


def measure(args, device, records, trials):
    run, udid = args.run, args.udid
    latest = run / "native-latest.json"
    pending = run / "command.json"
    answer = run / "ack.json"
    for path in (latest, pending, answer, run / "native-trace.ndjson"):
        path.unlink(missing_ok=True)
    env = dict(os.environ, SIMCTL_CHILD_DYLD_INSERT_LIBRARIES=str(run / "selection-probe.dylib"),
               SIMCTL_CHILD_RNBASE_DRAWER_SELECTION_PROBE=str(run))
    subprocess.run(["xcrun", "simctl", "launch", "--terminate-running-process", udid, args.app_id],
                   check=True, timeout=45, env=env)
    command_id = 0

    def wait(read, predicate, timeout=12, optional=False):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            value = json.loads(read.read_text()) if read.exists() else None
            if value is not None and predicate(value):
                return value
            time.sleep(0.05)
        if not optional:
            raise TimeoutError(f"No qualifying sample from {read}")
        return None

    def sample():
        return wait(latest, lambda row: row.get("trial") is not None)

    def command(action):
        nonlocal command_id
        command_id += 1
        draft = pending.with_suffix(".tmp")
        draft.write_text(json.dumps({"id": command_id, "action": action}))
        draft.replace(pending)
        response = wait(answer, lambda ack: ack["id"] == command_id)
        assert response["ok"], response
        return response

    def start(mode, name):
        command("dismiss-controls")
        prior = sample()["trial"]
        current = None
        for _ in range(2):
            button = "setup-" + mode
            try:
                device("press", "id=" + button)
            except RuntimeError as error:
                if '"reason": "selector_not_found"' not in str(error) or '"dispatched": "no"' not in str(error):
                    raise
                device("press", *point(button))
            current = wait(latest, lambda row: row.get("trial") != prior
                           and row.get("trial", "").endswith(":" + mode),
                           timeout=5, optional=True)
            if current:
                break
        assert current, (mode, prior)
        trial = {"mode": mode, "name": name, "id": current["trial"], "steps": []}
        trials.append(trial)
        return trial

    def point(view, offset=None):
        x, y, width, height = sample()["views"][view]["frame"]
        dx, dy = offset or (width / 2, height / 2)
        return round(x + dx), round(y + dy)

    def run_step(trial, name, *args):
        before = sample()
        started = milliseconds()
        response = device(*args)
        ended = milliseconds()
        time.sleep(0.5)
        after = sample()
        assert before["trial"] == after["trial"] == trial["id"]
        step = {"name": name, "started": started, "ended": ended, "before": before,
                "after": after, "dispatch": response, "request": list(args)}
        trial["steps"].append(step)
        positions = {view: [item.get("range") for item in after["views"][view]["textInputs"]]
                     for view in ("stock-paragraph", "readonly-control", "editable-control")}
        print(trial["mode"], trial["name"], name, positions, flush=True)
        return step

    def copy_menu():
        ax = device("snapshot", "--raw", "--observe-only")
        return [node for node in ax["nodes"] if
                any(node.get(key) == "Copy" for key in ("label", "text", "value", "identifier"))]

    def selection(editor):
        candidates = sample()["views"][editor]["textInputs"]
        return next((view for view in candidates if len(view.get("range", [])) == 2
                     and view["range"][0] != view["range"][1]), None)

    def select(trial, editor):
        origin = point(editor, (105, 16))
        run_step(trial, "double-tap", "press", *origin, "--double-tap")
        view = selection(editor)
        if not view:
            run_step(trial, "long-press", "longpress", *origin, 1100)
            view = selection(editor)
        return view

    def end_handle(selection_rect):
        x, y, width, height = selection_rect
        candidates = [
            node["frame"] for node in sample()["selectionViews"]
            if node["class"].endswith("SelectionLollipopView")
        ]
        if not candidates:
            return None
        return min(candidates, key=lambda frame:
                   abs(frame[0] - (x + width)) + abs((frame[1] + frame[3] / 2) - (y + height / 2)))

    def drag_handle(mode, editor):
        trial = start(mode, editor)
        view = select(trial, editor)
        if not view:
            return
        end = next((rect["frame"] for rect in view["rects"] if rect["end"]), None)
        frame = end_handle(end) if end else None
        if frame is None:
            return
        x, y, width, height = frame
        drag = run_step(trial, "end-handle", "gesture", "pan",
                        round(x + width), round(y + height + 2), 88, -11, 1050)
        drag["selectionEndRect"] = end
        drag["handleFrame"] = frame
        current = selection(editor)
        if current and current["range"] == view["range"]:
            alternate = run_step(trial, "handle-alternate", "gesture", "pan",
                                 round(x + width / 2), round(y + height / 2), 88, -6, 1050,
                                 "--hold-ms", 140)
            alternate["selectionEndRect"] = end
            alternate["handleFrame"] = frame

    wait(latest, lambda row: row.get("trial") == "0:drawer", timeout=50)
    try:
        if os.environ.get("RNBASE_DRAWER_EDITABLE_ONLY") == "1":
            drag_handle("drawer", "editable-control")
            return
        ordinary = start("drawer", "ordinary-swipe")
        run_step(ordinary, "surface-pan", "gesture", "pan", *point("ordinary-surface"), 0, 107, 1200)

        for mode in ("drawer", "plain", "nonselectable"):
            trial = start(mode, "stock-text")
            command("seed")
            menu = run_step(trial, "word-long-press", "longpress", *point("stock-paragraph", (105, 15)), 1100)
            choices = copy_menu()
            menu["copyMenu"] = bool(choices)
            if choices:
                copied = run_step(trial, "copy", "press", "role=cell text=Copy")
                copied["clipboard"] = command("read-copy")["copy"]
            else:
                menu["clipboard"] = command("read-copy")["copy"]
            if mode != "nonselectable":
                run_step(trial, "stationary-surface", "longpress", *point("ordinary-surface"), 1350)
                run_step(trial, "word-drag", "gesture", "pan",
                         *point("stock-paragraph", (105, 15)), 36, 62, 950, "--hold-ms", 1050)

        held = start("drawer", "readonly-held")
        select(held, "readonly-control")
        run_step(held, "surface-start", "longpress", *point("ordinary-surface"), 1100)

    finally:
        restored = command("restore")
        (run / "clipboard.json").write_text(json.dumps(restored, indent=2) + "\n")
        (run / "clipboard.original.archive").unlink(missing_ok=True)
        (run / "events.json").write_text(json.dumps(records(), indent=2) + "\n")


if __name__ == "__main__":
    args = DRIVER["arguments"](__doc__)
    with SHARED["preserve_preferences"](args.run, args.udid):
        DRIVER["capture"](
            args, HERE, ("drawer", "host"), "trial-marker", "DRAWER_UIKIT_SELECTION ",
            lambda device, records, trials: measure(args, device, records, trials),
            open_timeout=240_000, open_flags=("--no-post-gesture-stabilization",),
            shutdown=lambda device, state: shutdown(device, state, args.udid),
        )
