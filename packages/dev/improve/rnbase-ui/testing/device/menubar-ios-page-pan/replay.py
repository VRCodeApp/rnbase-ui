import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import time


MARKER = "MENUBAR_PAGE_PAN "
STATUS = re.compile(
    r"(Wide|Narrow|Nonmodal) keep=(true|false) (File|Edit|closed)"
    r" page=(-?[0-9.]+) file=(-?[0-9.]+) edit=(-?[0-9.]+)"
)
OUTSIDE = (350, 670)


def cases():
    for keep in (False, True):
        for mode in ("Wide", "Narrow", "Nonmodal"):
            for route in ("blank", "trigger", "list"):
                yield mode, keep, route
        for route in ("blank", "trigger", "list"):
            yield "Wide", keep, f"handoff-{route}"
    for keep in (False, True):
        yield "Wide", keep, "inactive-trigger"


def save(path, value):
    path.write_text(json.dumps(value, indent=2) + "\n")


def trace(lines):
    for line in lines.splitlines():
        row = json.loads(line)
        if row["msg"].startswith(MARKER):
            yield {"ts": row["ts"], **json.loads(row["msg"][len(MARKER):])}


def center(rect):
    return round(rect["x"] + rect["width"] / 2), round(rect["y"] + rect["height"] / 2)


def replay(args):
    metro = json.loads((args.run / "metro.json").read_text())
    client_log = Path(metro["logsDir"], "client.ndjson")

    def device(*command):
        start = time.time_ns() // 1_000_000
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
        return {"command": command, "start": start, "end": time.time_ns() // 1_000_000,
                "data": result["data"]}

    def action(*command):
        receipt = device(*command)
        return {key: receipt[key] for key in ("command", "start", "end")}

    def snapshot():
        nodes = device("snapshot")["data"]["nodes"]
        status, = [match for node in nodes
                   if (match := STATUS.fullmatch(node.get("label") or ""))]
        mode, keep, open_name, page, file, edit = status.groups()
        status = {"mode": mode, "keepMounted": keep == "true", "open": open_name,
                  "page": float(page), "File": float(file), "Edit": float(edit)}
        frames = {node["identifier"]: node["rect"] for node in nodes
                  if node.get("identifier") in ("File-popup", "Edit-popup")}
        return status, frames

    def events():
        contents = client_log.read_text()
        return list(trace(contents[:contents.rfind("\n") + 1]))

    def rects(since, names):
        for _ in range(20):
            measured = {event["name"]: event for event in events()
                        if event["kind"] == "rect" and event["ts"] >= since}
            if all(name in measured for name in names):
                return {name: measured[name] for name in names}
            time.sleep(0.15)
        raise AssertionError((names, measured))

    actions_file = args.run / "actions.json"
    actions = json.loads(actions_file.read_text()) if args.resume else []
    if snapshot()[0]["open"] != "closed":
        action("press", *OUTSIDE)
        assert snapshot()[0]["open"] == "closed"
    for mode, keep, route in list(cases())[len(actions):]:
        control = action("press", f'label="{mode} keep {"on" if keep else "off"}"')
        closed, closed_frames = snapshot()
        assert list(closed.values()) == [mode, keep, "closed", 0, 0, 0], closed
        assert not closed_frames, closed_frames
        geometry = rects(control["start"], ("File-trigger", "Edit-trigger", "bar", "blank"))
        opening = action("press", *center(geometry["File-trigger"]))
        open_state, open_frames = snapshot()
        assert open_state == {**closed, "open": "File"}, open_state
        assert set(open_frames) == {"File-popup"}, open_frames
        geometry.update(rects(opening["start"], ("File-positioner", "File-popup")))
        assert geometry["File-popup"]["y"] >= geometry["bar"]["y"] + geometry["bar"]["height"], geometry
        menu = "File"
        handoff = None
        if route.startswith("handoff-"):
            handoff = action("press", *center(geometry["Edit-trigger"]))
            open_state, open_frames = snapshot()
            assert open_state == {**closed, "open": "Edit"}, open_state
            assert set(open_frames) == {"Edit-popup"}, open_frames
            geometry.update(rects(handoff["start"], ("Edit-positioner", "Edit-popup")))
            assert geometry["Edit-popup"]["y"] >= geometry["bar"]["y"] + geometry["bar"]["height"], geometry
            menu = "Edit"
        target = route.removeprefix("handoff-")
        if target == "list":
            popup = geometry[f"{menu}-popup"]
            x, y = round(popup["x"] + popup["width"] / 2), round(popup["y"] + popup["height"] - 30)
        else:
            source = {"blank": "blank", "trigger": f"{menu}-trigger",
                      "inactive-trigger": "Edit-trigger"}[target]
            x, y = center(geometry[source])
        contact = action("gesture", "pan", x, y, 0, -105, 700)
        after, after_frames = snapshot()
        settled = time.time_ns() // 1_000_000
        close = None
        if after["open"] != "closed":
            if target == "list":
                close = action("press", *center(geometry[f"{menu}-trigger"]))
            else:
                close = action("press", *OUTSIDE)
        closed_after, closed_after_frames = snapshot()
        actions.append({"case": [mode, keep, route], "control": control, "closedBefore": closed,
                        "geometry": geometry, "opening": opening, "handoff": handoff,
                        "before": open_state, "beforeFrames": open_frames,
                        "contact": contact, "after": after, "afterFrames": after_frames,
                        "settled": settled,
                        "close": close, "closedAfter": closed_after,
                        "closedAt": time.time_ns() // 1_000_000})
        save(actions_file, actions)
        print(mode, keep, route, after, closed_after["open"], flush=True)
        assert closed_after["open"] == "closed" and not closed_after_frames, actions[-1]


def analyze(args):
    events = list(trace((args.run / "trace.ndjson").read_text()))
    actions = json.loads((args.run / "actions.json").read_text())
    observations = []
    deviations = []

    def window(action, until):
        return [event for event in events if action["start"] <= event["ts"] < until]

    def changes(samples):
        return [(event["name"], event["open"], event["reason"])
                for event in samples if event["kind"] == "open-change"]

    def touches(samples):
        return [event for event in samples if event["kind"] == "touch"]

    def check_contact(samples, x, y, dy, scopes):
        touch = touches(samples)
        start, = [event for event in touch if event["scope"] == "host" and event["phase"] == "start"]
        end, = [event for event in touch if event["scope"] == "host" and event["phase"] in ("end", "cancel")]
        assert {event["scope"] for event in touch if event["phase"] == "start"} == set(scopes), touch
        assert abs(start["x"] - x) < 2 and abs(start["y"] - y) < 2, start
        assert abs(end["x"] - x) < 2 and abs(end["y"] - y - dy) < 2, end
        assert start["identifier"] == end["identifier"] and start["target"] == end["target"], touch
        duration = end["timestamp"] - start["timestamp"]
        if dy:
            assert 600 <= duration <= 900, duration
        return {"start": [start["x"], start["y"]], "finish": [end["x"], end["y"]],
                "durationMs": duration, "finishPhase": end["phase"], "scopes": sorted(scopes)}

    for action, expected in zip(actions, cases(), strict=True):
        mode, keep, route = expected
        assert tuple(action["case"]) == expected
        geometry = action["geometry"]
        file_width = 240 if mode == "Narrow" else 380
        assert geometry["File-positioner"]["width"] == geometry["File-popup"]["width"] == file_width
        assert geometry["File-popup"]["height"] > 0
        opening, handoff, contact = action["opening"], action["handoff"], action["contact"]
        setup = window(action["control"], opening["start"])
        ready, = [event for event in setup if event["kind"] == "ready"]
        assert (ready["width"], ready["keepMounted"], ready["viewportWidth"], ready["viewportHeight"]) == (
            mode, keep, 390, 844), ready
        opened = window(opening, (handoff or contact)["start"])
        assert changes(opened) == [("File", True, "trigger-press")], opened
        check_contact(opened, *opening["command"][1:], 0, ("host", "page", "bar", "File-trigger"))
        swapped = None
        if handoff:
            assert geometry["Edit-positioner"]["width"] == geometry["Edit-popup"]["width"] == 240
            assert geometry["Edit-popup"]["height"] > 0
            swapped = window(handoff, contact["start"])
            assert sorted(changes(swapped)) == [
                ("Edit", True, "trigger-press"), ("File", False, "sibling-open"),
            ], swapped
            check_contact(swapped, *handoff["command"][1:], 0,
                          ("host", "page", "bar", "Edit-trigger"))

        menu = "Edit" if handoff else "File"
        target = route.removeprefix("handoff-")
        scope = {"blank": "blank", "trigger": f"{menu}-trigger",
                 "inactive-trigger": "Edit-trigger", "list": f"{menu}-list"}[target]
        scopes = ("host", f"{menu}-list", f"{menu}-popup") if target == "list" else (
            "host", "page", "bar", scope)
        samples = window(contact, action["settled"] + 1)
        pan = check_contact(samples, *contact["command"][2:4], -105, scopes)
        after = action["after"]
        offsets, begins = {}, {}
        for offset in ("page", "File", "Edit"):
            relevant = [event for event in samples if event["kind"] == "offset" and event["scope"] == offset]
            assert all(event["trial"] == ready["id"] for event in relevant), relevant
            offsets[offset] = relevant[-1]["y"] if relevant else 0
            begins[offset] = any(event["phase"] == "begin" for event in relevant)
            assert abs(offsets[offset] - after[offset]) < 0.011, (offsets, after)

        close_changes = []
        if action["close"]:
            close_window = window(action["close"], action["closedAt"] + 1)
            close_changes = changes(close_window)
            if target == "list":
                check_contact(close_window, *action["close"]["command"][1:], 0,
                              ("host", "page", "bar", f"{menu}-trigger"))
                assert close_changes == [(menu, False, "trigger-press")], close_changes
        assert action["closedAfter"]["open"] == "closed"
        assert after["open"] == menu and not changes(samples), (action["case"], after, changes(samples))
        before_frames, after_frames = action["beforeFrames"], action["afterFrames"]
        popup_id = f"{menu}-popup"
        assert set(before_frames) == set(after_frames) == {popup_id}, (before_frames, after_frames)
        popup_before, popup_after = before_frames[popup_id], after_frames[popup_id]
        for key in ("x", "y", "width", "height"):
            assert abs(popup_before[key] - geometry[popup_id][key]) < 1, (popup_before, geometry)
        for key in ("x", "width", "height"):
            assert abs(popup_after[key] - popup_before[key]) < 1, (popup_after, popup_before)
        assert abs(popup_after["y"] - popup_before["y"] + offsets["page"]) < 1, (
            popup_after, popup_before, offsets)

        if target == "list":
            assert offsets["page"] == 0 and not begins["page"], (offsets, begins)
            assert offsets[menu] > 60 and begins[menu], (offsets, begins)
        else:
            assert offsets["File"] == offsets["Edit"] == 0 and not begins["File"] and not begins["Edit"], (
                offsets, begins)
            expected_hold = mode == "Wide" and not handoff
            held = offsets["page"] == 0 and not begins["page"]
            assert held or (offsets["page"] > 60 and begins["page"]), (offsets, begins)
            if held != expected_hold:
                deviations.append(action["case"])

        observations.append({
            "case": action["case"], "trial": ready["id"], "pan": pan,
            "before": action["before"], "after": after, "nativeOffsets": offsets, "nativeDragBegan": begins,
            "frame": {name: {key: item[key] for key in ("x", "y", "width", "height")}
                      for name, item in geometry.items()},
            "nativePopupFrameBefore": popup_before, "nativePopupFrameAfter": popup_after,
            "openChanges": changes(opened), "handoffChanges": changes(swapped) if swapped else None,
            "changesDuringPan": changes(samples), "closeChanges": close_changes,
        })

    save(args.run / "observations.json", {"deviations": deviations, "cases": observations})
    print(f"{len(observations)} matched device routes, {len(deviations)} deviations from desired behavior")
    if args.assert_behavior:
        assert not deviations, deviations


def compare(args):
    baseline, candidate = (args.run / name for name in ("baseline", "candidate"))
    observations = [json.loads((path / "observations.json").read_text())
                    for path in (baseline, candidate)]
    identities = [json.loads((path / "identity.json").read_text())
                  for path in (baseline, candidate)]
    assert identities[0]["fixtureSha256"] == identities[1]["fixtureSha256"]
    assert identities[0]["upstreamFileSha256"] == identities[1]["upstreamFileSha256"]
    assert identities[0]["bundleSha256"] != identities[1]["bundleSha256"]
    assert identities[0]["packages"]["utils"]["archiveSha256"] == (
        identities[1]["packages"]["utils"]["archiveSha256"])
    assert identities[0]["packages"]["react"]["archiveSha256"] != (
        identities[1]["packages"]["react"]["archiveSha256"])
    actions = [json.loads((path / "actions.json").read_text()) for path in (baseline, candidate)]
    rows = []
    for before, after, left, right in zip(
        *(entry["cases"] for entry in observations), *actions, strict=True,
    ):
        assert before["case"] == after["case"] == left["case"] == right["case"]
        assert before["frame"] == after["frame"]
        for contact in ("opening", "handoff", "contact", "close"):
            assert (left[contact] or {}).get("command") == (right[contact] or {}).get("command")
        for point in ("start", "finish"):
            assert all(abs(a - b) < 2 for a, b in zip(before["pan"][point], after["pan"][point], strict=True))
        assert before["pan"]["scopes"] == after["pan"]["scopes"]
        rows.append({"case": before["case"], "command": left["contact"]["command"],
                     "parent": before["nativeOffsets"], "candidate": after["nativeOffsets"]})
    save(args.run / "comparison.json", {
        "matchedRoutes": len(rows), "parentDeviations": observations[0]["deviations"],
        "candidateDeviations": observations[1]["deviations"], "rows": rows,
    })


def main():
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="command", required=True)
    run = sub.add_parser("replay")
    run.add_argument("run", type=Path)
    run.add_argument("--udid", required=True)
    run.add_argument("--session", required=True)
    run.add_argument("--state-dir", required=True)
    run.add_argument("--resume", action="store_true")
    check = sub.add_parser("analyze")
    check.add_argument("run", type=Path)
    check.add_argument("--assert-behavior", action="store_true")
    match = sub.add_parser("compare")
    match.add_argument("run", type=Path)
    args = parser.parse_args()
    {"replay": replay, "analyze": analyze, "compare": compare}[args.command](args)


if __name__ == "__main__":
    main()
