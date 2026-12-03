import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import time


MARKER = "OVERLAY_PAGE_PAN "
STATUS = re.compile(r"(Menu|Popover) (\d+) keep=(true|false) (open|closed) page=([0-9.]+) list=([0-9.]+)")
OUTSIDE = (350, 600)


def cases():
    for family in ("Menu", "Popover"):
        for wide in (True, False):
            for keep in (False, True):
                yield family, wide, keep, True, False, "trigger-pan"
            yield family, wide, True, True, False, "trigger-press"
            yield family, wide, False, True, False, "outside-pan"
            yield family, wide, True, True, True, "list-pan"
        yield family, True, False, False, False, "trigger-pan"
        yield family, True, False, True, False, "closed-pan"


def timestamp():
    return time.time_ns() // 1_000_000


def save(path, value):
    path.write_text(json.dumps(value, indent=2) + "\n")


def read_trace(lines):
    for line in lines.splitlines():
        row = json.loads(line)
        if row["msg"].startswith(MARKER):
            yield {"ts": row["ts"], **json.loads(row["msg"][len(MARKER):])}


def replay(args):
    def device(*command):
        start = timestamp()
        child = subprocess.run(
            ["agent-device", *map(str, command), "--platform", "ios", "--udid", args.udid,
             "--session", args.session, "--json"],
            env={**os.environ, "AGENT_DEVICE_STATE_DIR": args.state_dir},
            capture_output=True, text=True, timeout=35,
        )
        if not child.stdout:
            raise RuntimeError(child.stderr)
        result = json.loads(child.stdout)
        assert result["success"], result
        return {"command": command, "start": start, "end": timestamp(), "data": result["data"]}

    def gesture(*command):
        action = device(*command)
        return {k: action[k] for k in ("command", "start", "end")}

    def state():
        status, = [match for node in device("snapshot")["data"]["nodes"]
                   if (match := STATUS.fullmatch(node.get("label") or ""))]
        family, width, keep, open_state, page, list_offset = status.groups()
        return {"family": family, "width": int(width), "keepMounted": keep == "true",
                "open": open_state == "open", "page": float(page), "list": float(list_offset)}

    def rects(since):
        log = subprocess.check_output(
            ["stim", "logs", "--source", "client", "--grep", f"^{MARKER}", "--json"],
            cwd=args.out / "app", text=True,
        )
        return {row["name"]: row for row in read_trace(log)
                if row["kind"] == "rect" and row["ts"] >= since}

    actions = []
    current = ("Menu", True, False, True, False)
    if state()["open"]:
        device("press", *OUTSIDE)
    for family, wide, keep, modal, rendered_list, route in cases():
        choices = (family, "Wide" if wide else "Narrow", "Keep on" if keep else "Keep off",
                   "Modal" if modal else "Nonmodal", "List" if rendered_list else "Single")
        config = (family, wide, keep, modal, rendered_list)
        changes = [label for previous, update, label in zip(current, config, choices, strict=True)
                   if previous != update]
        first_action = timestamp()
        for label in changes or ["Reset"]:
            gesture("press", f'label="{label}"')
        current = config
        width = 380 if wide else 240
        device("wait", "text", f"{family} {width} keep={str(keep).lower()} closed page=0.00 list=0.00", 5000)
        closed_rect = rects(first_action)["trigger"]
        trigger = tuple(round(closed_rect[axis] + closed_rect[size] / 2)
                        for axis, size in zip(("x", "y"), ("width", "height"), strict=True))
        opening = None
        positioner = None
        if route != "closed-pan":
            opening = gesture("press", *trigger)
            device("wait", "text", f"{family} {width} keep={str(keep).lower()} open page=0.00 list=0.00", 5000)
            device("wait", "text", f"{family} item 1", 5000)
            measured = rects(opening["start"])
            positioner = measured["positioner"]
            assert positioner["width"] == width and positioner["height"] > 0, positioner
        before = state()
        assert before["open"] == bool(opening) and before["page"] == before["list"] == 0, before
        if route == "trigger-press":
            contact = gesture("press", *trigger)
        else:
            start = trigger
            if route == "outside-pan":
                start = OUTSIDE
            if route == "list-pan":
                start = (round(positioner["x"] + positioner["width"] / 2),
                         round(positioner["y"] + positioner["height"] - 28))
            contact = gesture("gesture", "pan", *start, 0, -105, 700)
        after = state()
        settled = timestamp()
        dismiss = gesture("press", *OUTSIDE) if after["open"] else None
        if dismiss:
            device("wait", "absent", f'text="{family} item 1"', 5000)
        closed = state()
        assert not closed["open"], closed
        closed_at = timestamp()
        recovery = None
        if route == "trigger-pan" and modal and wide:
            recovery = {"contact": gesture("gesture", "pan", *OUTSIDE, 0, -105, 700),
                        "state": state(), "settled": timestamp()}
        actions.append({"case": [*config, route], "start": first_action, "opening": opening,
                        "closedTriggerRect": closed_rect, "positionerRect": positioner,
                        "before": before, "contact": contact, "after": after, "settled": settled,
                        "dismiss": dismiss, "closed": closed, "closedAt": closed_at,
                        "recovery": recovery})
        save(args.out / "actions.json", actions)
        print(config, route, after, flush=True)


def analyze(args):
    events = list(read_trace((args.out / "trace.ndjson").read_text()))
    actions = json.loads((args.out / "actions.json").read_text())
    observations = []
    for action, case in zip(actions, cases(), strict=True):
        family, wide, keep, modal, rendered_list, route = case
        assert tuple(action["case"]) == case
        contact, after = action["contact"], action["after"]
        before = [event for event in events if action["start"] <= event["ts"] < contact["start"]]
        during = [event for event in events if contact["start"] <= event["ts"] <= action["settled"]]
        ready = [event for event in before if event["kind"] == "ready"][-1]
        assert (ready["family"], ready["wide"], ready["keepMounted"], ready["modal"], ready["list"]) == case[:5], ready
        assert (ready["viewportWidth"], ready["viewportHeight"]) == (390, 844), ready
        openings = [(event["open"], event["reason"]) for event in before if event["kind"] == "open-change"]
        assert openings == ([] if route == "closed-pan" else [(True, "trigger-press")]), openings
        if action["opening"]:
            assert any(event["ts"] >= action["opening"]["start"] and event["kind"] == "touch"
                       and event["scope"] == "trigger" and event["phase"] == "start" for event in before), before
            positioner = action["positionerRect"]
            assert positioner["width"] == (380 if wide else 240)
            assert positioner["height"] > 0

        touches = [event for event in during if event["kind"] == "touch"]
        start, = [event for event in touches if event["scope"] == "host" and event["phase"] == "start"]
        end, = [event for event in touches if event["scope"] == "host" and event["phase"] in ("end", "cancel")]
        scopes = {event["scope"] for event in touches if event["phase"] == "start"}
        x, y = contact["command"][1:3] if route == "trigger-press" else contact["command"][2:4]
        dy = 0 if route == "trigger-press" else -105
        assert abs(start["x"] - x) < 2 and abs(start["y"] - y) < 2, start
        assert abs(end["x"] - x) < 2 and abs(end["y"] - (y + dy)) < 2, end
        duration = end["timestamp"] - start["timestamp"]
        if dy:
            assert 600 <= duration <= 900, duration

        def offset(scope):
            samples = [event for event in during if event["kind"] == "offset" and event["scope"] == scope]
            assert all(event["trial"] == ready["trial"] for event in samples), samples
            value = samples[-1]["y"] if samples else 0
            assert abs(value - after[scope]) < 0.011, (samples, after)
            return value, any(event["phase"] == "begin" for event in samples)

        page, page_drag = offset("page")
        popup, list_drag = offset("list")
        changes = [(event["open"], event["reason"]) for event in during if event["kind"] == "open-change"]
        if route in {"trigger-pan", "closed-pan", "trigger-press"}:
            assert scopes == {"host", "page", "trigger"}, (case, scopes)
        if route in {"trigger-pan", "closed-pan"}:
            held = args.repaired and wide and modal and route == "trigger-pan"
            assert (not page_drag and page == 0) if held else (page_drag and page > 60), (case, page)
            assert after["open"] == (route == "trigger-pan") and not changes, (case, changes)
        else:
            assert not page_drag and page == 0, (case, page)
        if route == "trigger-press":
            assert not after["open"] and changes == [(False, "trigger-press")], (case, changes)
        if route == "outside-pan":
            assert y > positioner["y"] + positioner["height"] and scopes == {"host"}, (case, scopes)
            assert not after["open"] and changes == [(False, "outside-press")], (case, changes)
        if route == "list-pan":
            assert scopes == {"host", "list", "popup"} and list_drag and popup > 60, (case, scopes, popup)
            assert after["open"] and not changes, (case, changes)
        else:
            assert not list_drag and popup == 0, (case, popup)
        if action["dismiss"]:
            outside = [event["reason"] for event in events
                       if action["dismiss"]["start"] <= event["ts"] <= action["closedAt"]
                       and event["kind"] == "open-change" and not event["open"]]
            assert outside == ["outside-press"], (case, outside)
        recovery = action["recovery"]
        recovered_delta = round(recovery["state"]["page"] - action["closed"]["page"], 2) if recovery else None
        if recovery:
            assert recovered_delta > 60 and not recovery["state"]["open"], recovery
        observations.append({
            "family": family, "wide": wide, "keepMounted": keep, "modal": modal,
            "list": rendered_list, "route": route, "triggerRect": action["closedTriggerRect"],
            "positionerRect": action["positionerRect"],
            "startScopes": sorted(scopes), "target": start["target"], "endPhase": end["phase"],
            "durationMs": round(duration, 2), "pageOffset": page, "pageDrag": page_drag,
            "popupOffset": popup, "listDrag": list_drag, "openAfter": after["open"], "changes": changes,
            "dismissedOutsideAfterward": bool(action["dismiss"]), "recoveredPageDelta": recovered_delta,
        })
    save(args.out / "observations.json", observations)
    runtime = next(event for event in reversed(events) if event["kind"] == "runtime")
    save(args.out / "runtime.json", {name: value for name, value in runtime.items() if name != "ts"})


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    run = commands.add_parser("replay")
    run.add_argument("out", type=Path)
    run.add_argument("--udid", required=True)
    run.add_argument("--session", required=True)
    run.add_argument("--state-dir", required=True)
    inspect = commands.add_parser("analyze")
    inspect.add_argument("out", type=Path)
    inspect.add_argument("--repaired", action="store_true")
    args = parser.parse_args()
    (replay if args.command == "replay" else analyze)(args)
