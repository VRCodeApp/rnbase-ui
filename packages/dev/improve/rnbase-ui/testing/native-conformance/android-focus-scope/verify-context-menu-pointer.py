"""Verify the packed Activity exchanges and print the checked-in ContextMenu receipt."""

import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tarfile


UPSTREAM = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
SOURCE = "packages/react/src/context-menu/root/ContextMenuRoot.test.tsx"
BLOB = "bb43620b18e732de479dd327985669fefb0f2794"
LINES = (41, 101, 151, 187, 223)
FIXTURE = "context-menu-pointer-window.native.test.tsx"
SUITE = "<ContextMenu.Root /> › interactions › "
ITEM = "package/dist/native/menu/item/useNativeMenuItemProps.native.js"
TRIGGER = "package/dist/native/context-menu/trigger/useNativeContextMenuTrigger.native.js"


def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


def digest(value):
    return hashlib.sha256(value).hexdigest()


def read(path):
    return json.loads(path.read_text())


def archive(path):
    with tarfile.open(path, "r:gz") as tar:
        return {member.name: digest(tar.extractfile(member).read()) for member in tar if member.isfile()}


def verify_resolution(run, stage):
    resolutions = [json.loads(line) for line in (run / "fabric.ndjson").read_text().splitlines()]
    assert resolutions
    installed = stage / "node_modules" / "@rnbase-ui"
    for entry in resolutions:
        assert Path(entry["resolved"]).is_relative_to(installed), entry
    for request in ("@rnbase-ui/react/context-menu", "@rnbase-ui/react/host", "@rnbase-ui/utils/platform"):
        assert any(entry["request"] == request for entry in resolutions), request


def verify_window(run):
    log = (run / "jvm.log").read_text()
    assert "BUILD SUCCESSFUL" in log or "OK (1 test)" in log, run


def verify_neighbors(run):
    counts = {}
    for label, passed in (("release", 5), ("ordinary-off", 7), ("ordinary-on", 7), ("tab-off", 12), ("tab-on", 12)):
        exchange = run / f"neighbor-{label}"
        verify_window(exchange)
        result = read(exchange / "results.json")
        assert result["numPassedTests"] == passed and result["numFailedTests"] == 0
        counts[label] = passed
    result = read(run / "packed-neighbors.json")
    assert result["numPassedTests"] == 75 and result["numFailedTests"] == 0
    assert result["numPassedTestSuites"] == 7
    return {"mounted": counts, "renderer": {"suites": 7, "passed": 75}}


def read_motion(step, last_down):
    action, receipt, labels = (step[key] for key in ("action", "receipt", "labels"))
    name = action["name"]
    packet = receipt["input"]
    assert packet["point"] == action["point"]
    assert packet["action"] == {"down": 0, "up": 1, "move": 2, "cancel": 3}[name]
    assert (packet["source"], packet["tool"], packet["buttons"]) == (8194, 3, 2 if name in ("down", "move") else 0)
    assert packet["eventTime"] - packet["downTime"] == action["elapsed"]
    assert receipt["hitPath"][0] == receipt["hit"]
    if name == "down":
        assert last_down is None or packet["downTime"] > last_down
        last_down = packet["downTime"]
    assert packet["downTime"] == last_down
    pointer = next(event for event in receipt["events"] if event["type"] == "topPointer" + name.title())
    sample = pointer["payload"]
    assert sample["pointerId"] == 0 and sample["pointerType"] == "mouse"
    assert pointer["tag"] == receipt["hit"] == sample["target"]
    pointer_point = [sample["clientX"], sample["clientY"]]
    assert pointer_point == ([0, 0] if name == "cancel" else action["point"])
    assert sample["timeStamp"] == packet["eventTime"]
    return last_down, {
        "phase": name,
        "point": action["point"],
        **({"pointerPoint": pointer_point} if name == "cancel" else {}),
        "elapsedMs": action["elapsed"],
        "hit": labels.get(str(receipt["hit"]), "unlabelled View"),
        "targetTag": receipt["hit"],
        "path": [labels[str(tag)] for tag in receipt["hitPath"] if str(tag) in labels],
        "button": sample["button"],
        "buttonState": packet["buttons"],
        "dispatch": [event["type"] for event in receipt["events"] if event["type"] != "topLayout"],
    }


def collect(run, stage, expected_failures, *, mac):
    result = read(run / "results.json")
    assert len(result["testResults"]) == 1
    rows = {row["title"]: row for row in result["testResults"][0]["assertionResults"]}
    assert len(rows) == 12
    verify_window(run)
    verify_resolution(run, stage)
    scenes = {}
    for case in read(run / "scenarios.json")["ids"]:
        record = read(run / f"{case}-summary.json")
        assert record["macPolicy"] == mac
        row = rows[record["title"]]
        assert row["status"] == ("failed" if case in expected_failures else "passed"), (run, case, row["status"])
        if case in expected_failures:
            assert expected_failures[case] in row["failureMessages"][0], (run, case)
        last_down = None
        motions = []
        frames = {}
        for step in record["trace"]:
            if step["action"]["name"] != "settle":
                last_down, motion = read_motion(step, last_down)
                motions.append(motion)
            for tag, label in step["labels"].items():
                if tag in step["receipt"]["bounds"]:
                    frames[label] = step["receipt"]["bounds"][tag]
        assert motions[0]["hit"] == "pointer-trigger"
        assert motions[-1]["phase"] in ("up", "cancel")
        scenes[case] = {
            "status": row["status"],
            "title": SUITE + record["title"],
            "frames": {label: frame for label, frame in frames.items() if label != "surface"},
            "motion": motions,
            "itemPointerUpTargets": record["upOwners"],
            "activationTargets": record["clickOwners"],
            "rootChanges": [[change["open"], change["reason"]] for change in record["root"]],
            "submenuChanges": [[change["open"], change["reason"]] for change in record["submenu"]],
            "mounted": record["mounted"],
        }
        if case in expected_failures:
            scenes[case]["failure"] = expected_failures[case]
    return scenes


def main(run):
    packed = {lane: run / (lane + "-pack") for lane in ("base", "rebase", "final", "no-payload")}
    archives = {
        lane: {name: digest((stage / f"rnbase-ui-{name}-0.1.0.tgz").read_bytes()) for name in ("react", "utils")}
        for lane, stage in packed.items()
    }
    assert len({entry["utils"] for entry in archives.values()}) == 1
    contents = {lane: archive(stage / "rnbase-ui-react-0.1.0.tgz") for lane, stage in packed.items()}
    for lane, stage in packed.items():
        installed = stage / "node_modules" / "@rnbase-ui" / "react"
        for entry in (ITEM, TRIGGER):
            assert digest((installed / entry.removeprefix("package/")).read_bytes()) == contents[lane][entry]

    def diff(first, second):
        return sorted(name for name in first.keys() | second.keys() if first.get(name) != second.get(name))

    item_source = ITEM.replace("dist/native/", "dist/").replace(".js", ".ts")
    trigger_source = TRIGGER.replace("dist/native/", "dist/").replace(".js", ".ts")
    trigger_types = TRIGGER.replace("dist/native/", "dist/types/native/").replace(".js", ".d.ts")
    assert diff(contents["base"], contents["rebase"]) == sorted([ITEM, item_source])
    assert diff(contents["rebase"], contents["final"]) == sorted([TRIGGER, trigger_source, trigger_types])
    assert diff(contents["final"], contents["no-payload"]) == [ITEM]
    assert contents["base"][ITEM] == contents["no-payload"][ITEM]
    crash = "Invalid value used as weak map key"
    baseline_stock = collect(run / "base-stock", packed["base"], {}, mac=False)
    baseline_mac = collect(run / "base-mac-qualified", packed["base"],
                           dict.fromkeys(("41", "223", "bare", "child", "outside-499"), crash), mac=True)
    no_capture = collect(run / "rebase-mac", packed["rebase"],
                         dict.fromkeys(("bare", "outside-499"), "toHaveBeenCalledTimes"), mac=True)
    no_payload = collect(run / "no-payload-mac", packed["no-payload"],
                         dict.fromkeys(("41", "223", "child"), crash), mac=True)
    final_stock = collect(run / "final-stock", packed["final"], {}, mac=False)
    final_mac = collect(run / "final-mac", packed["final"], {}, mac=True)
    assert baseline_stock == final_stock
    assert no_capture["bare"]["rootChanges"] == no_capture["outside-499"]["rootChanges"] == [[True, "trigger-press"], [False, "item-press"]]
    assert final_mac["41"]["submenuChanges"] == [[False, "item-press"]]
    assert final_mac["child"]["itemPointerUpTargets"][0][0] != final_mac["child"]["activationTargets"][0]

    upstream = ["-C", "repos/com/github/mui/base-ui"]
    assert git(*upstream, "rev-parse", f"{UPSTREAM}:{SOURCE}") == BLOB
    pinned = git(*upstream, "show", f"{UPSTREAM}:{SOURCE}").splitlines()
    mapped = {}
    for line in LINES:
        name = re.search(r"it\('([^']+)'", pinned[line - 1]).group(1)
        assert final_mac[str(line)]["title"] == SUITE + name
        mapped[str(line)] = {"title": SUITE + name, "status": "passed"}

    return {
        "upstream": {"commit": UPSTREAM, "file": SOURCE, "blob": BLOB, "mapped": mapped},
        "base": git("rev-parse", "e3c974dc"),
        "fixture": FIXTURE,
        "platform": {"sdk": 35, "reactNative": "0.88.1", "layout": "w400dp-h720dp-mdpi", "source": "SOURCE_MOUSE"},
        "archives": archives,
        "nativeChanges": {key: contents["final"][key] for key in (ITEM, TRIGGER)},
        "final": {"stockAndroid": final_stock, "macPolicy": final_mac},
        "neighbors": verify_neighbors(run),
        "controls": {label: {case: row for case, row in scenes.items() if row["status"] == "failed"}
                     for label, scenes in (("baselineMacPolicy", baseline_mac), ("withoutCapture", no_capture), ("withoutPayload", no_payload))},
    }


if __name__ == "__main__":
    print(json.dumps(main(Path(sys.argv[1]).resolve()), indent=2))
