"""Measure publicly rendered Tabs on the retained Fabric iOS simulator."""

import argparse
import json
import math
import os
from pathlib import Path
import subprocess
import time


def verify_longhands(check, before, after):
    def close(actual, expected):
        return math.isfinite(actual) and abs(actual - expected) <= 1

    def edges(box):
        return box["x"], box["y"], box["x"] + box["width"], box["y"] + box["height"]

    def same_edges(a, b):
        return a is not None and b is not None and all(close(x, y) for x, y in zip(edges(a), edges(b)))

    def offset(row):
        return tuple(row["active"][axis] - row["inactive"][axis] for axis in ("x", "y"))

    check("both receipts come from the same Fabric bundle",
          before["renderer"] == after["renderer"] == "Fabric" and before["bundle"] == after["bundle"])
    check("the candidates mount with their transforms applied", not before["transformed"] and after["transformed"])
    angle = math.radians(40)
    for line, dx, dy in (("382", 160 * math.cos(angle), 160 * math.sin(angle)),
                         ("392", -160, 0), ("446", 172, 4)):
        label = f"upstream line {line}"
        baseline, row = before["rows"][line], after["rows"][line]
        check(f"{label} measures an overlapping untransformed indicator",
              same_edges(baseline["active"], baseline["indicator"]) and offset(baseline) == (160, 0))
        check(f"{label} retains the third tab's 160,0,80,32 native layout",
              baseline["layout"] == row["layout"] == {"x": 160, "y": 0, "width": 80, "height": 32})
        check(f"{label} matches all four transformed edges within one point",
              same_edges(row["active"], row["indicator"]))
        check(f"{label} measures the expected native transform",
              all(close(actual, expected) for actual, expected in zip(offset(row), (dx, dy))))
        check(f"{label} rejects the inactive tab and the stale indicator rectangle",
              not same_edges(row["inactive"], row["active"])
              and not same_edges(baseline["indicator"], row["active"]))
        target_size = (80, 32)
        if line == "382":
            target_size = (80 * math.cos(angle) + 32 * math.sin(angle),
                           80 * math.sin(angle) + 32 * math.cos(angle))
        check(f"{label} has a visible indicator with the expected transformed size",
              row["indicator"] is not None and
              all(close(row["indicator"][dim], expected) for dim, expected in zip(("width", "height"), target_size)))
        left, top = (172, 4) if line == "446" else (160, 0)
        check(f"{label} reports the expected native indicator position and size",
              row["state"]["size"] == {"width": 80, "height": 32}
              and row["state"]["position"] is not None
              and all(close(row["state"]["position"][edge], expected)
                      for edge, expected in (("left", left), ("top", top))))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--udid", required=True)
    parser.add_argument("--bundle-id", required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--reuse-session", action="store_true")
    parser.add_argument("--probe", action="append", choices=("layout", "transforms", "scroll", "perf", "longhands"))
    args = parser.parse_args()
    metro = json.loads(args.metro.read_text())
    out = args.evidence.resolve()
    out.mkdir()
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
    summary = {"samples": {}, "failures": []}

    def device(*command):
        command = tuple(map(str, command))
        reply = subprocess.run([
            "agent-device", *command, "--platform", "ios", "--udid", args.udid,
            "--session", "rnbase-tabs-geometry", "--json",
        ], cwd=args.app, env=env, text=True, capture_output=True, timeout=110)
        payload = json.loads(reply.stdout) if reply.stdout.startswith("{") else reply.stdout
        with (out / "actions.ndjson").open("a") as trace:
            print(json.dumps({
                "command": command, "status": reply.returncode, "reply": payload,
                "stderr": reply.stderr,
            }), file=trace)
        if reply.returncode:
            raise RuntimeError(f"{command}: {payload}")
        return payload["data"]

    def tap(name):
        device("press", f"id={name}", "--settle", "--settle-quiet", 200, "--timeout", 8000)

    def latest_sample(after):
        reply = subprocess.run(
            ["stim", "logs", "--source", "client", "--grep", r"\[tabs-geometry\]", "--json"],
            cwd=args.app, check=True, capture_output=True, text=True, timeout=20,
        )
        for line in reversed(reply.stdout.splitlines()):
            row = json.loads(line)
            if row["ts"] >= after and "[tabs-geometry] {" in row["msg"]:
                return json.loads(row["msg"].split("[tabs-geometry] ", 1)[1])
        return None

    def save():
        (out / "observations.json").write_text(json.dumps(summary, indent=2) + "\n")

    def sample(name):
        after = time.time_ns() // 1_000_000
        tap("sample")
        deadline = time.monotonic() + 8
        data = latest_sample(after)
        while data is None and time.monotonic() < deadline:
            time.sleep(0.2)
            data = latest_sample(after)
        if data is None:
            raise AssertionError(f"{name}: missing Fabric measurement record")
        summary["samples"][name] = data
        save()
        print(f"{name}: {json.dumps(data, separators=(',', ':'))}", flush=True)
        return data

    def check(name, condition):
        if not condition:
            summary["failures"].append(name)
            save()
            print(f"FAILED: {name}", flush=True)

    def close(a, b, tolerance=1):
        return math.isfinite(a) and math.isfinite(b) and abs(a - b) <= tolerance

    def same_box(first, second):
        return first is not None and second is not None and all(
            close(first[key], second[key]) for key in ("x", "y", "width", "height")
        )

    def overlap(name, row):
        tab = row["tab"]
        check(name + " has a measurable tab", tab and tab["width"] > 1 and tab["height"] > 1)
        check(name + " both indicators match the active tab",
              len(row["indicators"]) == 2 and all(same_box(box, tab) for box in row["indicators"]))
        if row["value"] != "a" and row["inactive"]:
            check(name + " inactive tab is a negative control", not same_box(row["inactive"], tab))
        selected = row["layouts"][row["value"]]
        for index, state in enumerate(row["states"]):
            check(f"{name} indicator {index} publishes native layout dimensions",
                  state["size"] and all(close(state["size"][d], selected[d]) for d in ("width", "height")))

    def list_offsets(name, row):
        list_rect, tab, metrics = row["list"], row["tab"], row["listMetrics"]
        scale_x = list_rect["width"] / row["layouts"]["list"]["width"]
        scale_y = list_rect["height"] / row["layouts"]["list"]["height"]
        offset_x, offset_y = (row["scroll"][axis] if row["mode"] == "list-scroll" else 0
                              for axis in ("x", "y"))
        left = (tab["x"] - list_rect["x"]) / scale_x + offset_x - metrics["borderX"]
        top = (tab["y"] - list_rect["y"]) / scale_y + offset_y - metrics["borderY"]
        expected = {
            "left": left,
            "top": top,
            "right": metrics["contentWidth"] - left - row["layouts"][row["value"]]["width"],
            "bottom": metrics["contentHeight"] - top - row["layouts"][row["value"]]["height"],
        }
        for index, state in enumerate(row["states"]):
            check(f"{name} indicator {index} reports all four list offsets",
                  state["position"] and all(close(state["position"][edge], amount)
                                            for edge, amount in expected.items()))

    def moved(name, before, after, axis):
        check(name + " moves the real tab", abs(after["tab"][axis] - before["tab"][axis]) >= 5)
        check(name + " rejects the stale indicator rectangle",
              not same_box(before["indicators"][0], after["tab"]))
        overlap(name, after)

    def layout():
        for orientation, axis in (("horizontal", "x"), ("vertical", "y")):
            if orientation == "vertical":
                tap("axis")
            tap("plain")
            initial = sample(f"{orientation}-initial")
            overlap(f"{orientation} initial", initial)
            list_offsets(f"{orientation} initial", initial)
            tap("tab-a")
            first = sample(f"{orientation}-select-a")
            check(f"{orientation} touch selects A", first["value"] == "a")
            moved(f"{orientation} selection", initial, first, axis)
            expected = "left" if axis == "x" else "up"
            check(f"{orientation} reports activation direction {expected}",
                  first["states"][0]["direction"] == expected
                  and first["changes"][-1]["direction"] == expected)
            tap("select-c")
            restored = sample(f"{orientation}-select-c")
            overlap(f"{orientation} programmatic selection", restored)
            check(f"{orientation} controlled change restores C and its physical direction",
                  restored["value"] == "c"
                  and restored["states"][0]["direction"] == ("right" if axis == "x" else "down")
                  and restored["changes"] == first["changes"])
            tap("resize-list")
            resized = sample(f"{orientation}-resize-list")
            size = "width" if axis == "x" else "height"
            check(f"{orientation} list resized by 36 points",
                  close(resized["layouts"]["list"][size], restored["layouts"]["list"][size] + 36))
            check(f"{orientation} list resize changes the real selected tab size",
                  resized["tab"][size] > restored["tab"][size] + 10)
            overlap(f"{orientation} list resize", resized)
            list_offsets(f"{orientation} list resize", resized)
            tap("replace-host")
            replaced = sample(f"{orientation}-replace-host")
            check(f"{orientation} swapped the inactive B host",
                  replaced["siblingTag"] != resized["siblingTag"] and replaced["tag"] == resized["tag"])
            tap("resize-sibling")
            sibling = sample(f"{orientation}-resize-replacement")
            check(f"{orientation} resized the replacement host",
                  sibling["siblingTag"] == replaced["siblingTag"]
                  and sibling["layouts"]["b"] != replaced["layouts"]["b"])
            moved(f"{orientation} sibling resize", replaced, sibling, axis)
            tap("insert-tab")
            inserted = sample(f"{orientation}-insert-tab")
            moved(f"{orientation} insert", sibling, inserted, axis)
            tap("resize-inserted")
            resized_insert = sample(f"{orientation}-resize-insert")
            moved(f"{orientation} resize inserted tab", inserted, resized_insert, axis)
            tap("clear-selection")
            empty = sample(f"{orientation}-missing")
            check(f"{orientation} missing selection clears geometry",
                  empty["tab"] is None and all(state["position"] is None and state["size"] is None
                                              for state in empty["states"])
                  and all(not frame or frame["width"] == 0 or frame["height"] == 0
                          for frame in empty["indicators"]))
        tap("axis")
        tap("direction")
        rtl = sample("rtl-initial")
        overlap("RTL initial", rtl)
        check("RTL reverses visual order", rtl["tab"]["x"] < rtl["inactive"]["x"])
        tap("tab-a")
        first = sample("rtl-select-a")
        moved("RTL touch selection", rtl, first, "x")
        check("RTL reports rightward activation", first["value"] == "a"
              and first["states"][0]["direction"] == "right")
        tap("direction")

    def transforms():
        tap("plain")
        before = sample("translation-before")
        tap("translate")
        numeric = sample("translation-numeric")
        overlap("numeric translation", numeric)
        check("numeric translation moves the tab on both axes",
              close(numeric["tab"]["x"] - before["tab"]["x"], 12)
              and close(numeric["tab"]["y"] - before["tab"]["y"], 4))
        tap("translate")
        percent = sample("translation-percent")
        overlap("percentage translation", percent)
        check("percentage translation uses actual tab dimensions",
              close(percent["tab"]["x"] - before["tab"]["x"], before["tab"]["width"] * 0.5)
              and close(percent["tab"]["y"] - before["tab"]["y"], before["tab"]["height"] * 0.25))
        list_offsets("percentage translation and its overflow", percent)
        tap("translate")
        cleared = sample("translation-cleared")
        overlap("cleared translation", cleared)
        check("clearing translation restores the original content extent",
              cleared["listMetrics"] == before["listMetrics"])
        list_offsets("cleared percentage translation", cleared)
        for transform in ("rotate", "flip", "perspective", "collapsed"):
            tap("transform")
            current = sample(transform)
            check(f"{transform} reached its configured transform", current["transform"] == transform)
            if transform == "collapsed":
                check("scale zero collapses the painted tab",
                      close(current["tab"]["width"], 0) and close(current["tab"]["height"], 0))
                check("scale zero keeps finite untransformed indicator geometry",
                      current["states"] == before["states"])
            else:
                overlap(transform, current)
                check(f"{transform} is a real changed rectangle", not same_box(current["tab"], before["tab"]))
                check(f"{transform} preserves logical offsets", current["states"] == before["states"])
        tap("transform")
        tap("static-list")
        tap("transform")
        static = sample("different-containing-block")
        check("static list has a distinct indicator containing block", not static["containingBlockIsList"])
        check("static list retains list-relative indicator offsets", static["states"] == before["states"])
        overlap("static rotated list", static)

    def scroll():
        for orientation, axis in (("horizontal", "x"), ("vertical", "y")):
            if orientation == "vertical":
                tap("axis")
            for mode, control in (("nested", "nested-scroll"), ("list-scroll", "list-scroll")):
                tap(mode)
                baseline = sample(f"{orientation}-{control}-before")
                overlap(f"{orientation} {control} initial", baseline)
                if mode == "nested":
                    # Touch the actual viewport. The untouched selected tab must
                    # keep its local layout while its viewport rectangle moves.
                    frame = baseline["list"]
                    x, y, width, height = (frame[key] for key in ("x", "y", "width", "height"))
                    points = ((x + width * .76, y + height * .48, x + width * .28, y + height * .48)
                              if axis == "x" else
                              (x + width * .48, y + height * .76, x + width * .48, y + height * .28))
                    device("swipe", *map(round, points))
                else:
                    # The original scrollable-list case sets the scroll offset.
                    tap("scroll")
                after = sample(f"{orientation}-{control}-after")
                check(f"{orientation} {control} measured scroll offset changed",
                      abs(after["scroll"][axis] - baseline["scroll"][axis]) >= 40)
                moved(f"{orientation} {control} scroll", baseline, after, axis)
                check(f"{orientation} {control} scroll left tab layout unchanged",
                      baseline["layouts"]["c"] == after["layouts"]["c"] and after["value"] == "c")
                if control == "list-scroll":
                    check(f"{orientation} scrollable list preserves content-relative state",
                          baseline["states"] == after["states"])
                    list_offsets(f"{orientation} scrollable bordered list", after)
                else:
                    check(f"{orientation} nested scroller invalidates list-relative state",
                          baseline["states"][0]["position"] != after["states"][0]["position"])
        tap("axis")

    def perf():
        tap("perf")
        baseline = sample("perf-before")
        check("performance fixture laid out 100 tabs", len(baseline["layouts"]) == 101)
        tap("resize-sibling")
        after = sample("perf-after")
        moved("performance resize", baseline, after, "x")
        check("each native indicator renders fewer than five times after one resize",
              all(a - b < 5 for a, b in zip(after["renderCounts"], baseline["renderCounts"])))

    def longhands():
        tap("longhands")
        before = sample("longhands-baseline")
        tap("longhands-apply")
        after = sample("longhands-transformed")
        verify_longhands(check, before, after)
        device("screenshot", out / "longhands.png")

    probes = {"layout": layout, "transforms": transforms, "scroll": scroll, "perf": perf,
              "longhands": longhands}
    if not args.reuse_session:
        device("open", args.bundle_id, "--relaunch", "--foreground", "--metro-host", "127.0.0.1",
               "--metro-port", metro["port"], "--timeout", 90000)
    try:
        device("wait", "text", "Tabs geometry probe", 90000)
        for name in args.probe or probes:
            probes[name]()
    finally:
        if not args.reuse_session:
            device("close")
    if summary["failures"]:
        raise AssertionError(f"Geometry checks failed: {summary['failures']}")


if __name__ == "__main__":
    main()
