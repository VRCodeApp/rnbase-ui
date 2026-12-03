import argparse
import json
import os
from pathlib import Path
import subprocess
import time


MARKER = "SELECT_PAGE_SCROLL "
TRIGGER = (195, 287)
OUTSIDE = (340, 560)
ROUTES = {
    "trigger": TRIGGER,
    "below": OUTSIDE,
    "narrow-gutter": (366, 334),
}


def now():
    return time.time_ns() // 1_000_000


def write_json(path, value):
    path.write_text(json.dumps(value, indent=2) + "\n")


def replay(args):
    args.out.mkdir(parents=True, exist_ok=True)
    actions = []

    def device(*command):
        start = now()
        result = json.loads(subprocess.check_output([
            "agent-device", *map(str, command), "--platform", "ios", "--udid", args.udid,
            "--session", args.session, "--json",
        ], env={**os.environ, "AGENT_DEVICE_STATE_DIR": args.state_dir}))
        assert result["success"], result
        return {"command": list(command), "start": start, "end": now(), "receipt": result["data"]}

    # Start with the installed app open and its initial Page fixture visible.
    device("wait", "text", "Page closed  y=0.00", 5000)
    for route, point in ROUTES.items():
        conditions = [("Page", False), ("Wide", False), ("Narrow", False), ("Wide", True), ("Narrow", True)]
        if route == "trigger":
            conditions += [("Wide", True), ("Narrow", True)]
        for mode, opened in conditions:
            reset = device("press", f"label={mode}")
            device("wait", "text", f"{mode} closed  y=0.00", 5000)
            opening = None
            capture = opened and route == "trigger" and not any(
                action["mode"] == mode and action["opened"] for action in actions
            )
            if opened:
                opening = device("press", *TRIGGER)
                device("wait", "text", "1", 5000)
                snapshot = device("snapshot")["receipt"]["nodes"]
                opening["itemRect"], = [node["rect"] for node in snapshot if node.get("label") == "1"]
                if capture:
                    device("screenshot", args.out / f"{mode.lower()}-before.png")

            # The requested endpoints are shared by all conditions for this route.
            # Wait beyond release for a possible close callback or inertial scroll.
            drag = device("gesture", "pan", *point, 0, -105, 700)
            time.sleep(1.2)
            end = now()
            if capture:
                device("screenshot", args.out / f"{mode.lower()}-after.png")
            trigger_tap = args.expect_wide_lock and opened and mode == "Wide" and route == "trigger" and not capture
            dismiss = device("press", *(TRIGGER if trigger_tap else OUTSIDE)) if opened else None
            if opened:
                if trigger_tap:
                    device("wait", "text", "Wide closed  y=0.00", 5000)
                else:
                    device("wait", "text", "Open Select", 5000)
            action = {
                "route": route, "mode": mode, "opened": opened, "reset": reset,
                "opening": opening, "drag": drag, "settled": end,
                "outsideTap": dismiss if not trigger_tap else None,
                **({"triggerTap": dismiss} if trigger_tap else {}),
                "afterTap": now(),
            }
            actions.append(action)
            write_json(args.out / "actions.json", actions)
            print(route, mode, "open" if opened else "closed", flush=True)


def read_events(path):
    result = []
    for line in path.read_text().splitlines():
        record = json.loads(line)
        if record["msg"].startswith(MARKER):
            result.append({"ts": record["ts"], **json.loads(record["msg"][len(MARKER):])})
    return result


def analyze(args):
    events = read_events(args.out / "trace.ndjson")
    actions = json.loads((args.out / "actions.json").read_text())
    rows = []
    for action in actions:
        route, mode, opened = (action[name] for name in ("route", "mode", "opened"))
        drag = action["drag"]
        before = [event for event in events if action["reset"]["start"] <= event["ts"] < drag["start"]]
        during = [event for event in events if drag["start"] <= event["ts"] <= action["settled"]]
        ready, = [event for event in before if event["kind"] == "ready" and event["mode"] == mode]
        trial = ready["trial"]
        offsets = [event for event in during if event["kind"] == "offset" and event["trial"] == trial]
        before_y = [event["y"] for event in before if event.get("trial") == trial and "y" in event][-1]
        assert before_y == 0, action
        pre_open = [event for event in before if event["kind"] == "open-complete"]
        assert bool(pre_open and pre_open[-1]["open"]) == opened, action
        close_reasons = [event["reason"] for event in during if event["kind"] == "open-change" and not event["open"]]
        contacts = [event for event in during if event["kind"] == "touch"]
        start_scopes = {event["scope"] for event in contacts if event["phase"] == "start"}
        start, = [event for event in contacts if event["scope"] == "host" and event["phase"] == "start"]
        end, = [event for event in contacts if event["scope"] == "host" and event["phase"] in ("end", "cancel")]
        x, y = ROUTES[route]
        assert abs(start["x"] - x) < 2 and abs(start["y"] - y) < 2, start
        assert abs(end["x"] - x) < 2 and abs(end["y"] - (y - 105)) < 2, end
        duration = end["timestamp"] - start["timestamp"]
        assert 600 <= duration <= 900, (start, end)
        after_y = offsets[-1]["y"] if offsets else before_y
        page_drag = any(event["phase"] == "begin" for event in offsets)
        after_open = opened and not close_reasons
        if opened:
            item = action["opening"]["itemRect"]
            width = ready["viewportWidth"] - 10 if mode == "Wide" else 240
            positioner = [
                {key: event[key] for key in ("x", "y", "width", "height")}
                for event in before if event["kind"] == "rect" and event["name"] == "positioner"
            ][-1]
            assert abs(item["width"] + 2 - width) < 1, item
            assert positioner["width"] == width and abs(item["y"] - positioner["y"] - 1) < 1, positioner
            assert positioner["y"] > TRIGGER[1], positioner
            if route == "narrow-gutter":
                assert (item["x"] < x < item["x"] + item["width"]) == (mode == "Wide"), item
        else:
            item = None
            positioner = None
        if "popup" in start_scopes:
            target = "popup"
        elif "page" in start_scopes:
            target = "page"
        else:
            target = "host-only"

        tap_reasons = []
        trigger_tap = action.get("triggerTap")
        tap = trigger_tap or action["outsideTap"]
        if tap:
            tap_reasons = [
                event["reason"] for event in events
                if tap["start"] <= event["ts"] <= action["afterTap"]
                and event["kind"] == "open-change" and not event["open"]
            ]
        locked_trigger = args.expect_wide_lock and opened and mode == "Wide" and route == "trigger"
        if locked_trigger:
            assert target == "page" and not page_drag and after_y == before_y and after_open, (
                action, offsets, contacts,
            )
        elif not opened or route == "trigger":
            assert page_drag and target == "page" and after_y > 60, (action, offsets, contacts)
            if opened:
                assert after_open and all(event["open"] for event in offsets), action
        else:
            assert not page_drag and after_y == before_y and target != "page", action
            if route == "below":
                assert target == "host-only" and close_reasons == ["outside-press"], action
            else:
                assert after_open and target == ("popup" if mode == "Wide" else "host-only"), action
        if after_open:
            assert tap_reasons == ["trigger-press" if trigger_tap else "outside-press"], (
                action, tap_reasons,
            )

        rows.append({
            "trial": trial, "route": route, "mode": mode, "positionerRect": positioner, "itemRect": item,
            "gestureTarget": target, "touchDurationMs": round(duration, 2),
            "touchStartScopes": sorted(start_scopes), "beforeY": before_y, "afterY": after_y,
            "pageDrag": page_drag, "openBefore": opened, "openAfter": after_open,
            "swipeCloseReasons": close_reasons,
            "outsideTapCloseReasons": [] if trigger_tap else tap_reasons,
            **({"triggerTapCloseReasons": tap_reasons} if trigger_tap else {}),
        })

    assert len(rows) == 17, len(rows)
    write_json(args.out / "observations.json", rows)
    runtime = [event for event in events if event["kind"] == "runtime"][-1]
    write_json(args.out / "runtime.json", {name: value for name, value in runtime.items() if name != "ts"})


def main():
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    run = commands.add_parser("replay")
    run.add_argument("out", type=Path)
    run.add_argument("--udid", required=True)
    run.add_argument("--session", required=True)
    run.add_argument("--state-dir", required=True)
    run.add_argument("--expect-wide-lock", action="store_true")
    inspect = commands.add_parser("analyze")
    inspect.add_argument("out", type=Path)
    inspect.add_argument("--expect-wide-lock", action="store_true")
    args = parser.parse_args()
    (replay if args.command == "replay" else analyze)(args)


if __name__ == "__main__":
    main()
