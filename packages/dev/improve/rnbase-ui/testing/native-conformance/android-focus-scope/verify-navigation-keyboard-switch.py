"""Verify and condense the packed API 35 NavigationMenuRoot 1725 exchange."""

from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
import tarfile


BASE = "d16c43a77a6c10679d47c8b799c61cf30f12d586"
PIN = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
FILE = "packages/react/src/navigation-menu/root/NavigationMenuRoot.test.tsx"
BLOB = "ac9d785476bac24c567ccadf452963bf3a1a2c9b"
TITLE = "does not emit a duplicate onValueChange when switching items via keyboard"
TRIGGER = "package/dist/native/navigation-menu/trigger/NavigationMenuTrigger.native.js"
OPEN = [["item-1", "trigger-press"]]
SWITCH = [*OPEN, ["item-2", "list-navigation"]]
LEAVE = [*OPEN, [None, "trigger-hover"]]
root = Path(sys.argv[1]).resolve()


def read(path):
    return json.loads((root / path).read_text())


def path(stage, package):
    return root / stage / f"rnbase-ui-{package}-0.1.0.tgz"


def digest(data):
    return sha256(data).hexdigest()


def members(stage):
    with tarfile.open(path(stage, "react")) as archive:
        return {entry.name: digest(archive.extractfile(entry).read()) for entry in archive if entry.isfile()}


def changed(first, second):
    return sorted(name for name in first.keys() | second.keys() if first.get(name) != second.get(name))


def receipt(lane, passed, failed):
    result = read(f"{lane}/receipt.json")
    assert (result["android"], result["fabric"], result["passed"], result["failed"]) == (0, int(bool(failed)), passed, failed)
    resolutions = [json.loads(line) for line in (root / lane / "resolution.ndjson").read_text().splitlines()]
    assert resolutions and all(Path(row["resolved"]).is_relative_to(result["stage"]) for row in resolutions)
    return result


def without_noise(frame):
    return {
        "focus": [frame["focus"], frame["focusTag"]],
        "events": [[event["type"], event["target"], event["payload"].get("target")] for event in frame["events"]],
        "values": frame["values"],
        **({"key": frame["keyInput"]} if "keyInput" in frame else {}),
    }


def switch(lane, expect_hold, matching=True):
    case = read(f"verified-{lane}/root-1725-result.json")
    trace = case["trace"]
    down, up = (next(frame for frame in trace if frame.get("action") == phase) for phase in ("mouse-down", "mouse-up"))
    right, arrow_down = ([frame for frame in trace if frame.get("key") == key] for key in ("ArrowRight", "ArrowDown"))
    assert len(right) == len(arrow_down) == 2
    assert trace[trace.index(right[0]) - 1]["focus"] == "trigger-1" and right[0]["focus"] == "trigger-2"
    assert down["hit"] == up["hit"] == "trigger-1" and up["values"] == OPEN
    assert any(event["type"] == "topPointerLeave" for event in up["events"]) is not matching
    assert right[-1]["values"] == (OPEN if matching else LEAVE)
    final = trace[-1]
    assert final["values"] == (SWITCH if matching else [*LEAVE, SWITCH[-1]])
    if matching:
        assert trace[trace.index(right[0]) - 1]["accessibility"]["trigger-1"]["collapse"]
    assert final["accessibility"]["trigger-2"]["collapse"] and final["accessibility"]["trigger-1"]["expand"]
    assert [frame["focus"] for frame in (*arrow_down, final)] == (
        ["trigger-2"] * 3 if expect_hold else ["link-1-1", "trigger-1", "trigger-1"]
    )
    for trigger in ("trigger-1", "trigger-2"):
        assert trace[0]["accessibility"][trigger]["identity"] == final["accessibility"][trigger]["identity"]
    assert case["results"]["down-switches-once"]["passed"] == matching
    return {
        "failedAssertions": [key for key, result in case["results"].items() if not result["passed"]],
        "mouse": {"hits": [down["hit"], up["hit"]], "input": [*down["mouseInput"], *up["mouseInput"]],
                  "release": without_noise(up)},
        "right": [without_noise(frame) for frame in right],
        "down": [without_noise(frame) for frame in arrow_down],
        "triggerNodes": {"initial": trace[0]["accessibility"], "afterRight": right[-1]["accessibility"],
                         "afterDown": final["accessibility"]},
    }


def departure(lane):
    case = read(f"verified-{lane}/control-switch-real-leave-result.json")
    assert all(result["passed"] for result in case["results"].values())
    trace = case["trace"]
    leave = next(frame for frame in trace if frame.get("action") == "hover")
    assert leave["hit"] == "outside" and leave["values"] == OPEN
    assert (trace[-2]["jsTime"], trace[-2]["values"], trace[-1]["jsTime"], trace[-1]["values"]) == (49, OPEN, 50, LEAVE)
    return {"hit": leave["hit"], "input": leave["mouseInput"], "events": without_noise(leave)["events"],
            "deadlines": [[frame["jsTime"], frame["values"]] for frame in trace[-2:]]}


git = ["git", "-C", "repos/com/github/mui/base-ui"]
assert subprocess.check_output([*git, "rev-parse", f"{PIN}:{FILE}"], text=True).strip() == BLOB
original = subprocess.check_output([*git, "show", f"{PIN}:{FILE}"], text=True).splitlines()[1724]
assert f"it('{TITLE}'" in original and (root / "base-commit").read_text().strip() == BASE
stages = ("base-pack", "candidate-pack", "focus-rollback-pack")
base, candidate, rollback = map(members, stages)
assert changed(candidate, rollback) == [TRIGGER]
for stage, archive in zip(stages, (base, candidate, rollback)):
    extracted = root / stage / "node_modules/@rnbase-ui/react" / TRIGGER.removeprefix("package/")
    assert digest(extracted.read_bytes()) == archive[TRIGGER]
archives = {stage: {package: digest(path(stage, package).read_bytes()) for package in ("react", "utils")}
            for stage in stages}
assert len({archive["utils"] for archive in archives.values()}) == 1
cases = {}
for lane, passed, failed, holds, matching in (
    ("base", 1, 1, False, True), ("candidate", 2, 0, True, True),
    ("candidate-stock", 2, 0, True, True), ("focus-rollback", 0, 1, False, True),
    ("candidate-omit-hover", 0, 1, True, False), ("candidate-other-hover-pointer", 0, 1, True, False),
):
    receipt(f"verified-{lane}", passed, failed)
    cases[lane] = switch(lane, holds, matching)
geometry = receipt("candidate-geometry", 8, 0)
menu = receipt("candidate-menu-held", 4, 0)
navigation = receipt("candidate-neighbors", 30, 0)
chips = receipt("candidate-chip", 9, 0)
stock_chips = receipt("candidate-chip-stock", 8, 0)
renderer = read("candidate-renderer.json")
assert (renderer["numPassedTests"], renderer["numFailedTests"], renderer["numPassedTestSuites"]) == (121, 0, 10)
print(json.dumps({
    "base": BASE, "upstream": {"pin": PIN, "file": FILE, "blob": BLOB, "line": 1725, "title": TITLE},
    "platform": {"androidApi": 35, "reactNative": "0.88.1", "scope": "Mounted JVM Window with projected packed ReactFabric hosts"},
    "archives": archives, "changedArchiveMembers": changed(base, candidate), "rollbackMember": TRIGGER,
    "cases": cases, "realDeparture": {lane: departure(lane) for lane in ("base", "candidate", "candidate-stock")},
    "neighbors": {"navigation": navigation["passed"], "geometry": geometry["passed"], "menu3423": menu["passed"],
                  "comboboxChip": chips["passed"], "comboboxChipStock": stock_chips["passed"],
                  "renderer": renderer["numPassedTests"], "rendererSuites": renderer["numPassedTestSuites"]},
}, indent=2))
