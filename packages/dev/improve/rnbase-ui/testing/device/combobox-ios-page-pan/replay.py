import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import time


EDITOR = (195, 329)
TRIGGER = (195, 265)
OUTSIDE = (340, 478)
LIST = (195, 500)
MARKER = "COMBOBOX_PAGE_PAN "
STATUS = re.compile(r"(Wide|Narrow|Nonmodal|List|List240|Closed) (open|closed) page=([0-9.]+) list=([0-9.]+) editor=(focused|idle)")

# Run the same contacts in both builds, including a closed control at each page route.
CASES = [
    ("Closed", False, "editor"),
    ("Closed", False, "trigger"),
    ("Closed", False, "outside"),
    ("Wide", True, "editor"),
    ("Narrow", True, "editor"),
    ("Wide", True, "editor"),
    ("Narrow", True, "editor"),
    ("Nonmodal", True, "editor"),
    ("Wide", True, "trigger"),
    ("Narrow", True, "trigger"),
    ("Wide", True, "outside"),
    ("Narrow", True, "outside"),
    ("Wide", True, "edit"),
    ("Narrow", True, "edit"),
    ("List", True, "list"),
    ("List240", True, "list"),
]
ROUTES = {"editor": EDITOR, "trigger": TRIGGER, "outside": OUTSIDE, "list": LIST}


def now():
    return time.time_ns() // 1_000_000


def save(path, value):
    path.write_text(json.dumps(value, indent=2) + "\n")


def replay(args):
    def device(*command):
        start = now()
        child = subprocess.run([
            "agent-device", *map(str, command), "--platform", "ios", "--udid", args.udid,
            "--session", args.session, "--json",
        ], env={**os.environ, "AGENT_DEVICE_STATE_DIR": args.state_dir},
            capture_output=True, text=True, timeout=30)
        result = json.loads(child.stdout)
        assert result["success"], result
        return {"command": command, "start": start, "end": now(), "receipt": result["data"]}

    def state():
        capture = device("snapshot")
        status, = [match for node in capture["receipt"]["nodes"]
                   if (match := STATUS.fullmatch(node.get("label") or ""))]
        mode, open_state, page, list_offset, focus = status.groups()
        return {"mode": mode, "open": open_state == "open", "page": float(page),
                "list": float(list_offset), "focused": focus == "focused"}

    actions = []
    if state()["open"]:
        device("press", *OUTSIDE)
    for mode, opened, route in CASES:
        reset = device("press", f"label={mode}")
        device("wait", "text", f"{mode} closed page=0.00 list=0.00 editor=idle", 5000)
        opening = None
        if opened:
            # The visual trigger has a measured frame. Some native snapshots expose its
            # visible text without an actionable accessibility label.
            opening = device("press", *TRIGGER)
            device("wait", "text", "Fruit 1" if route == "list" else "Apple", 5000)
        before = state()
        assert before["open"] == opened and before["page"] == before["list"] == 0, before
        screenshot = route == "editor" and mode in {"Wide", "Narrow"} and not any(
            row["mode"] == mode and row["route"] == route for row in actions
        )
        if screenshot:
            device("screenshot", str(args.out / f"{mode.lower()}-before.png"))
        if route == "edit":
            contact = device("press", *EDITOR)
            device("wait", "text", f"{mode} open page=0.00 list=0.00 editor=focused", 5000)
            typing = device("type", "A")
        else:
            # The exact endpoints and requested 700 ms duration are identical at both widths.
            contact = device("gesture", "pan", *ROUTES[route], 0, -105, 700)
            typing = None
        after = state()
        settled = now()
        if screenshot:
            device("screenshot", str(args.out / f"{mode.lower()}-after.png"))
        dismiss = None
        if after["open"]:
            dismiss = device("press", *((340, 605) if route == "list" else OUTSIDE))
            device("wait", "absent", "text=\"Fruit 1\"" if route == "list" else "text=Apple", 5000)
        after_dismiss = state()
        assert not after_dismiss["open"], after_dismiss
        closed_at = now()
        pan_after_close = None
        if mode == "Wide" and route == "editor":
            next_contact = device("gesture", "pan", *OUTSIDE, 0, -105, 700)
            pan_after_close = {"contact": next_contact, "state": state(), "settled": now()}
        action = {
            "mode": mode, "route": route, "reset": reset, "opening": opening,
            "before": before, "contact": contact, "typing": typing, "after": after, "settled": settled,
            "dismiss": dismiss, "afterDismiss": after_dismiss, "closedAt": closed_at,
            "panAfterClose": pan_after_close,
        }
        actions.append(action)
        save(args.out / "actions.json", actions)
        print(mode, route, before, after, flush=True)


def analyze(args):
    records = [json.loads(line) for line in (args.out / "trace.ndjson").read_text().splitlines()]
    events = [
        {"ts": raw["ts"], **json.loads(raw["msg"][len(MARKER):])}
        for raw in records if raw["msg"].startswith(MARKER)
    ]
    actions = json.loads((args.out / "actions.json").read_text())
    rows = []
    for action, (mode, opened, route) in zip(actions, CASES, strict=True):
        assert action["mode"] == mode and action["route"] == route
        contact, after = action["contact"], action["after"]
        before = [e for e in events if action["reset"]["start"] <= e["ts"] < contact["start"]]
        during = [e for e in events if contact["start"] <= e["ts"] <= action["settled"]]
        ready, = [e for e in before if e["kind"] == "ready"]
        trial = ready["trial"]
        assert ready["mode"] == mode and ready["viewportWidth"] == 390
        page_contacts = [e for e in during if e["kind"] == "touch"]
        start_scopes = sorted({e["scope"] for e in page_contacts if e["phase"] == "start"})
        start, = [e for e in page_contacts if e["scope"] == "host" and e["phase"] == "start"]
        end, = [e for e in page_contacts if e["scope"] == "host" and e["phase"] in {"end", "cancel"}]
        x, y = EDITOR if route == "edit" else ROUTES[route]
        dy = 0 if route == "edit" else -105
        assert abs(start["x"] - x) < 2 and abs(start["y"] - y) < 2, start
        assert abs(end["x"] - x) < 2 and abs(end["y"] - (y + dy)) < 2, end
        duration = end["timestamp"] - start["timestamp"]
        if route != "edit":
            assert 600 <= duration <= 900, duration

        def final_offset(scope):
            offsets = [e for e in during if e["kind"] == "offset" and e["scope"] == scope]
            assert all(e["trial"] == trial for e in offsets)
            moved = any(e["phase"] == "begin" for e in offsets)
            value = offsets[-1]["y"] if offsets else 0
            assert abs(after[scope] - value) < 0.011, (after, offsets)
            return value, moved

        page, page_drag = final_offset("page")
        list_offset, list_drag = final_offset("list")
        open_events = [e for e in before if e["kind"] == "open-change"]
        positioner = None
        if opened:
            assert [(e["open"], e["reason"]) for e in open_events] == [(True, "trigger-press")], open_events
            assert any(e["kind"] == "touch" and e["scope"] == "trigger" and e["phase"] == "start"
                       for e in before if e["ts"] >= action["opening"]["start"])
            positioner = [e for e in before if e["kind"] == "rect" and e["name"] == "positioner"][-1]
            assert positioner["width"] == (240 if mode in {"Narrow", "List240"} else 380)
            assert positioner["y"] >= 350 and positioner["height"] > 0, positioner
        else:
            assert not open_events and not after["open"] and not after["focused"], (before, after)

        closing = [e["reason"] for e in during if e["kind"] == "open-change" and not e["open"]]
        tap_closing = []
        if action["dismiss"]:
            tap_closing = [e["reason"] for e in events if action["dismiss"]["start"] <= e["ts"] <= action["closedAt"]
                           and e["kind"] == "open-change" and not e["open"]]
            assert tap_closing == ["outside-press"], tap_closing
        elif opened:
            assert closing == ["outside-press"], (mode, route, closing, after)

        held_editor = args.fixed and mode == "Wide" and route == "editor"
        if not opened or (route == "editor" and not held_editor):
            assert page_drag and page > 60 and "page" in start_scopes, (action, during)
            if opened:
                assert after["open"], (action, during)
        else:
            assert not page_drag and page == 0, (action, during)
        if route in {"editor", "edit"}:
            assert "editor" in start_scopes and after["open"] == opened, (mode, route, during)
        if route == "list":
            assert list_drag and list_offset > 60 and "list" in start_scopes and after["open"], (action, during)
        else:
            assert not list_drag and list_offset == 0, (action, during)
        if opened and route in {"trigger", "outside"}:
            assert "page" not in start_scopes, (action, during)
        if route == "edit":
            assert after["focused"] and any(e["kind"] == "input" and e["value"] == "A" for e in during), during

        after_close_delta = None
        if action["panAfterClose"]:
            check = action["panAfterClose"]
            after_close = [
                e for e in events if check["contact"]["start"] <= e["ts"] <= check["settled"]
                and e["kind"] == "offset" and e["scope"] == "page"
            ]
            assert any(e["phase"] == "begin" and not e["open"] for e in after_close), after_close
            after_close_delta = round(after_close[-1]["y"] - action["afterDismiss"]["page"], 2)
            assert after_close_delta > 60 and not check["state"]["open"], check

        rows.append({
            "trial": trial, "mode": mode, "route": route, "openBefore": opened, "openAfter": after["open"],
            "positionerRect": positioner, "startScopes": start_scopes, "durationMs": round(duration, 2),
            "pageOffset": page, "pageDrag": page_drag, "listOffset": list_offset, "listDrag": list_drag,
            "editorFocusedBefore": action["before"]["focused"], "editorFocusedAfter": after["focused"],
            "swipeDismissalReasons": closing, "tapDismissalReasons": tap_closing,
            "pagePanAfterDismissalDelta": after_close_delta,
        })
    save(args.out / "observations.json", rows)
    runtime = next(e for e in reversed(events) if e["kind"] == "runtime")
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
    inspect.add_argument("--fixed", action="store_true")
    args = parser.parse_args()
    (replay if args.command == "replay" else analyze)(args)
