"""Verify the pinned mappings and independently replayed private list receipts."""

import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tarfile


PIN = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
FILE = "packages/react/src/utils/popups/interactions/useListNavigation.test.tsx"
BLOB = "50032c6b6f6a7b58f25dd5b9e528c01f367ee878"
LINES = (606, 614, 746, 801, 813, 825, 835)
MODULE = "package/dist/native/utils/popups/interactions/useListNavigation.native.js"
SOURCE = "package/dist/utils/popups/interactions/useListNavigation.native.ts"


def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


def read(file):
    return json.loads(file.read_text())


def digest(data):
    return hashlib.sha256(data).hexdigest()


def members(archive):
    with tarfile.open(archive, "r:gz") as tar:
        return {entry.name: digest(tar.extractfile(entry).read()) for entry in tar if entry.isfile()}


def check_jvm(lane):
    log = (lane / "jvm.log").read_text()
    assert "OK (1 test)" in log or "BUILD SUCCESSFUL" in log, lane


def results(lane, stage, fails, stock_only=False):
    check_jvm(lane)
    outcomes = read(lane / "results.json")["testResults"][0]["assertionResults"]
    assert len(outcomes) == 9
    by_title = {row["title"]: row["status"] for row in outcomes}
    resolutions = [json.loads(line) for line in (lane / "fabric.ndjson").read_text().splitlines()]
    assert all(Path(row["resolved"]).is_relative_to(stage) for row in resolutions)
    assert any(row["resolved"].endswith(MODULE.removeprefix("package")) for row in resolutions)
    cases = {}
    for scene in read(lane / "leave-scenarios.json"):
        line = scene.removeprefix("private-")
        record = read(lane / f"{scene}-summary.json")
        status = "failed" if line in fails else "passed"
        assert by_title[record["title"]] == status, (lane.name, line, by_title[record["title"]])
        assert record["stockOnly"] == stock_only
        [opening] = record["openings"]
        assert (opening["pointerType"], opening["button"], opening["buttons"]) == ("mouse", 0, 0)
        assert opening.get("type") is None
        tags = {tag: identity["testID"] for step in record["trace"]
                for tag, identity in step["receipt"]["identities"].items()}
        down = None
        phases = {}
        focused_views = {}
        for step in record["trace"]:
            label, receipt = step["label"], step["receipt"]
            motion = receipt["input"]
            if "source" in motion:
                assert (motion["source"], motion["tool"]) == (8194, 3)
            if label == "down":
                down = motion["downTime"]
                assert (motion["buttons"], motion["action"]) == (1, 0)
            if label == "up":
                assert (motion["buttons"], motion["action"], motion["downTime"]) == (0, 1, down)
                assert receipt["hit"] == opening["target"]
            for tag, identity in receipt["identities"].items():
                saved = focused_views.setdefault(tag, identity["nodeId"])
                assert saved == identity["nodeId"]
            phases[label] = {
                "focus": tags.get(str(receipt["focus"])),
                "activeIndex": step["active"],
                "navigate": [row["index"] for row in step["navigation"]],
                **({"hit": tags.get(str(receipt["hit"])), "point": [motion["x"], motion["y"]]}
                   if "x" in motion else {}),
                **({"focusCommands": [[cmd["name"], tags.get(str(cmd["args"][0] if cmd["args"] else cmd["tag"]))]
                                      for cmd in step["commands"]]} if step["commands"] else {}),
                **({"pointerEvents": [[evt["type"], tags.get(str(evt["tag"]))] for evt in receipt["events"]
                                      if evt["type"].startswith("topPointer")]}
                   if "x" in motion else {}),
            }
        terminal = record["trace"][-1]
        callback_targets = [{"index": row["index"], "target": tags.get(str(row.get("target"))),
                             "currentTarget": tags.get(str(row.get("currentTarget")))}
                            for row in terminal["navigation"]]
        frames = {tags[tag]: frame for tag, frame in terminal["receipt"]["bounds"].items()
                  if tag in tags and tags[tag] in ("floating", "item-0", "item-1", "item-child", "item-2")}
        if line == "835":
            [x, y] = phases["leave"]["point"]
            for label in ("item-1", "floating"):
                left, top, width, height = frames[label]
                assert (left <= x < left + width and top <= y < top + height) == (label == "item-1")
            assert ["topPointerLeave", "item-1"] in phases["leave"]["pointerEvents"]
        cases[line] = {"title": record["title"], "status": status, "phases": phases,
                       "callbacks": callback_targets, "frames": frames,
                       "hosts": {label: {"tag": int(tag), "nodeId": focused_views[tag]}
                                 for tag, label in tags.items()}}
    return cases


def main(root):
    archive_names = ("react", "utils")
    stage = {lane: root / f"{lane}-pack" for lane in ("base", "final", "click", "leave", "hover")}
    archives = {lane: {name: directory / f"rnbase-ui-{name}-0.1.0.tgz" for name in archive_names}
                for lane, directory in stage.items()}
    hashes = {lane: {name: digest(path.read_bytes()) for name, path in files.items()}
              for lane, files in archives.items()}
    assert len({row["utils"] for row in hashes.values()}) == 1
    expected = members(archives["final"]["react"])
    for lane, files in archives.items():
        data = members(files["react"])
        changed = {name for name in data.keys() | expected.keys() if data.get(name) != expected.get(name)}
        assert changed == ({MODULE, SOURCE} if lane == "base" else {MODULE} if lane != "final" else set()), changed
        actual = stage[lane] / "node_modules/@rnbase-ui/react" / MODULE.removeprefix("package/")
        assert digest(actual.read_bytes()) == data[MODULE]

    baseline = results(root / "qualified-base", stage["base"], {"606", "746", "delayed"})
    repaired = results(root / "qualified-final", stage["final"], set())
    stock = results(root / "qualified-stock", stage["final"], set(), stock_only=True)
    faults = {lane: results(root / f"fault-{lane}", stage[lane], fails) for lane, fails in (
        ("click", {"606", "746", "delayed"}), ("leave", {"746"}), ("hover", {"825"}),
    )}
    assert baseline["746"]["phases"]["before-frame"]["focus"] == "item-0"
    race = faults["leave"]["746"]["phases"]["first-frame"]
    assert race["focusCommands"] == [["focusPopupView", "item-0"], ["focusPopupView", "floating"]]
    assert repaired["746"]["phases"]["first-frame"]["focus"] is None
    assert repaired["delayed"]["phases"]["before-delayed-leave"]["focus"] == "item-0"
    assert stock["801"]["phases"]["after-hover"]["focus"] is None

    upstream = ["-C", "repos/com/github/mui/base-ui"]
    assert git(*upstream, "rev-parse", f"{PIN}:{FILE}") == BLOB
    lines = git(*upstream, "show", f"{PIN}:{FILE}").splitlines()
    mapped = {}
    for line in LINES:
        declaration = lines[line - 1] if line != 746 else lines[line]
        exact = re.search(r"'([^']+)'", declaration).group(1)
        assert repaired[str(line)]["title"] == exact
        prop = "focusItemOnOpen" if line < 746 else "focusItemOnHover"
        mapped[str(line)] = {"title": f"useListNavigation › prop: {prop} › {exact}", "status": "passed"}

    check_jvm(root / "qualified-public")
    public = read(root / "qualified-public/results.json")
    renderer = read(root / "renderer-neighbors.json")
    assert public["numFailedTests"] == renderer["numFailedTests"] == 0
    assert (public["numPassedTests"], renderer["numPassedTests"]) == (15, 80)
    return {"upstream": {"commit": PIN, "file": FILE, "blob": BLOB, "mapped": mapped},
            "base": git("rev-parse", "33efef6f"), "fixture": "private-list-mouse-window.native.test.tsx",
            "platform": {"sdk": 35, "reactNative": "0.88.1", "source": "SOURCE_MOUSE"},
            "archives": hashes, "withFocusBridge": repaired, "stockView": stock,
            "neighbors": {"publicMounted": 15, "packedRenderer": 80},
            "controls": {lane: {case: row for case, row in rows.items() if row["status"] == "failed"}
                         for lane, rows in {"baseline": baseline, **faults}.items()}}


if __name__ == "__main__":
    print(json.dumps(main(Path(sys.argv[1]).resolve()), indent=2))
