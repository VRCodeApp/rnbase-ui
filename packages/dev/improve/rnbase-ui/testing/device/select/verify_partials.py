"""Check the native measurements and emit a portable summary of the Select captures."""

import argparse
import json
from pathlib import Path

from partials import PARTIAL_PREFIX, REGISTRATION_PREFIX
from replay import near, nodes, require, visible


def trace(directory, prefix):
    for line in (directory / "device-client.ndjson").read_text().splitlines():
        record = json.loads(line)
        if record["msg"].startswith(prefix):
            yield record["ts"], json.loads(record["msg"].removeprefix(prefix))


def alignment(directory):
    results = {}
    for _, row in trace(directory, PARTIAL_PREFIX):
        if row["name"] != "inline alignment":
            continue

        value, item = row["valueRect"], row["itemRect"]
        require(row["side"] == "none" and abs(value["width"] - item["width"]) > 2, row)
        left_delta = abs(value["x"] - item["x"])
        right_delta = abs(value["x"] + value["width"] - item["x"] - item["width"])
        inline_end = row["direction"] == "rtl"
        require(near(right_delta if inline_end else left_delta, 0), row)
        require((left_delta if inline_end else right_delta) > 2, row)
        results[row["direction"]] = {**row, "leftDelta": left_delta, "rightDelta": right_delta}
    require(set(results) == {"rtl", "ltr"}, results)
    return results


def manual_unmount(directory):
    rows = [event for _, event in trace(directory, PARTIAL_PREFIX) if "strict" in event]
    starts = [index for index, row in enumerate(rows)
              if row["name"] == "controlled open" or (row["name"] == "open request" and row["next"])]
    results = []
    for start, stop in zip(starts, starts[1:] + [len(rows)]):
        opened = rows[start]
        strict, modal = opened["strict"], opened["modal"]
        primed = opened["name"] == "controlled open"
        events = rows[start:stop]
        counts = [row for row in events if row["name"] == "manual scroll"]
        require(any(all(near(row[key], value) for key, value in
                        {"offset": 20, "height": 50, "content": 100}.items()) for row in counts), events)
        close = next(row for row in events if row["name"] == "open request" and not row["next"])
        finish = next(row for row in events if row["name"] == "imperative unmount")
        require(close["reason"] == "trigger-press", events)
        require(any(row["name"] == "trigger contact" and row["phase"] == "start"
                    for row in events[:events.index(close)]), events)
        require(finish["hadList"] and events.index(finish) > events.index(close), events)
        require(any(row["name"] == "list attachment" and not row["mounted"]
                    for row in events[events.index(finish) + 1:]), events)
        arrows = {row["direction"] for row in events[:events.index(close)]
                  if row["name"] == "arrow visibility" and row["visible"]}
        cleared = {row["direction"] for row in events[events.index(close):events.index(finish)]
                   if row["name"] == "arrow visibility" and not row["visible"]}
        if primed:
            require(arrows == cleared == {"up", "down"}, events)
        else:
            require(not arrows, events)

        scenario = f"manual-{str(strict).lower()}-{str(modal).lower()}-{'primed' if primed else 'touch'}"
        snapshot = json.loads((directory / f"{scenario}-after-second-press.json").read_text())
        require("manual-list" not in nodes(snapshot), scenario)
        results.append({
            "strict": strict, "modal": modal, "opening": "controlled" if primed else "trigger-press",
            "viewportEvent": next({key: row[key] for key in ("offset", "height", "content")}
                                  for row in counts if near(row["offset"], 20)),
            "closeReason": close["reason"], "arrowsVisibleBeforeClose": sorted(arrows),
            "arrowsClearedBeforeUnmount": sorted(cleared), "listRetainedUntilUnmount": finish["hadList"],
        })
    return results


def keyboard(directory):
    traces = list(trace(directory, PARTIAL_PREFIX))

    def read_hid(label):
        path = directory / f"hid-{label}.json"
        return json.loads(path.read_text()) if path.exists() else {"status": None, "started": 0, "finished": 0}

    editor_hid = read_hid("editor")
    trigger_hid = read_hid("trigger")
    selections = [(ts, row) for ts, row in traces if row["name"] == "editor selection"]
    before = [row for ts, row in selections if ts < editor_hid["started"]]
    after = [row for ts, row in selections if editor_hid["started"] <= ts < trigger_hid["started"]]
    after_trigger_request = [row for ts, row in selections
                             if trigger_hid["started"] <= ts <= trigger_hid["finished"] + 1500]
    snapshot = directory / "hardware-after-down.json"
    observed = nodes(json.loads(snapshot.read_text())) if snapshot.exists() else {}

    geometry = {row["stage"]: row for _, row in trace(directory, REGISTRATION_PREFIX)
                if row["name"] == "geometry" and row["stage"] in ("open", "nine", "twenty-five")}
    one, nine, twenty_five = (geometry[stage] for stage in ("open", "nine", "twenty-five"))
    heights = [row["positionerRect"]["height"] for row in (one, nine, twenty_five)]
    require([row["active"] for row in (one, nine, twenty_five)] == [1, 9, 25], geometry)
    require(heights[1] > heights[0] and heights[2] > heights[0] + 100, heights)
    require(visible(one, 1) and visible(nine, 0) and visible(nine, 9) and visible(twenty_five, 25), geometry)
    require(near(one["offset"], 0) and near(nine["offset"], 0) and twenty_five["offset"] > 0, geometry)
    received_keys = [row["key"] for ts, row in traces if row["name"] == "trigger key"
                     and trigger_hid["started"] <= ts <= trigger_hid["finished"] + 1500]
    physical_focus = [row["name"] for ts, row in traces if row["name"] in ("trigger focus", "item focus")]
    return {
        "editorHidStatus": editor_hid["status"], "triggerHidStatus": trigger_hid["status"],
        "editorSelectionBeforeHid": before[-1] if before else None, "editorSelectionAfterHid": after,
        "editorSelectionDuringTriggerHid": after_trigger_request,
        "editorStillFocusedAfterTriggerRequest": observed.get("key-control", {}).get("focused"),
        "triggerKeysObservedAfterHid": received_keys,
        "triggerFocusRequested": any(row["name"] == "focus requested" for _, row in traces),
        "popupOpenedAfterHid": "select-popup" in observed if snapshot.exists() else None,
        "focusEvents": physical_focus, "fixtureDispatchedGeometry": geometry,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("evidence", type=Path, help="Directory containing inline, unmount and keyboard captures")
    args = parser.parse_args()
    root = args.evidence
    grouped = (root / "inline").is_dir()
    inline, unmount, keys = ((root / "inline", root / "unmount", root / "keyboard")
                             if grouped else (root, root, root))
    alternate = root / "keyboard-compatible"
    actions = (json.loads(line) for line in (inline / "actions.ndjson").read_text().splitlines())
    device = next(action["reply"]["data"] for action in actions if action["command"][0] == "open")
    archives = {filename: sha for sha, filename in
                (line.split() for line in (inline / "package-sha256.txt").read_text().splitlines())}
    sources = {
        "packageSource": (inline / "source-commit.txt").read_text().strip(),
        "upstreamCommit": (inline / "upstream-commit.txt").read_text().strip(),
        "fixtureSha256": (inline / "fixture-sha256.txt").read_text().split()[0],
        "archiveSha256": archives,
    }
    initial_keys = keyboard(keys)
    verified_keys = keyboard(alternate) if alternate.is_dir() else initial_keys
    if alternate.is_dir():
        verified_keys["standardCompanionStatuses"] = {
            "editor": initial_keys["editorHidStatus"], "trigger": initial_keys["triggerHidStatus"],
        }
    print(json.dumps({
        **sources,
        "runtime": {"platform": "iOS", "model": device["model"], "osVersion": device["osVersion"],
                    "reactNative": "0.88.1", "renderer": "Fabric"},
        "popupLine410": alignment(inline),
        "rootLine2450": manual_unmount(unmount) + (manual_unmount(keys) if grouped else []),
        "rootLine7358": verified_keys,
    }, indent=2))
