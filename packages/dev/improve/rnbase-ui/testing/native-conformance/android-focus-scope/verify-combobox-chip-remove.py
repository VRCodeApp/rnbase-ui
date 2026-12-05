"""Verify the packed ComboboxChipRemove window replays and condense their receipts."""

import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tarfile


BASE = "2b5f1ce369177f010f1a1ffdeedcf1cbb054acb8"
PIN = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
FILE = "packages/react/src/combobox/chip-remove/ComboboxChipRemove.test.tsx"
BLOB = "6998c35de2b41d400dc0fe2bbbd0c568efd4599f"
TITLES = {
    181: "should focus input after removing chip",
    202: "should keep the popup open while removing a chip",
    235: "keeps a popup input focused when removing a chip rendered outside the popup",
}
RESTORED = [[[], "chip-remove-press", False]]
OPEN = [[True, "trigger-press"]]
root = Path(sys.argv[1]).resolve()


def read(name):
    return json.loads((root / name).read_text())


def digest(data):
    return hashlib.sha256(data).hexdigest()


def archive(stage, package):
    return root / f"{stage}-pack/rnbase-ui-{package}-0.1.0.tgz"


def members(stage):
    with tarfile.open(archive(stage, "react")) as archive_file:
        return {member.name: digest(archive_file.extractfile(member).read()) for member in archive_file if member.isfile()}


def status(lane, passed, failed):
    result = read(f"{lane}/receipt.json")
    assert (result["android"], result["fabric"], result["passed"], result["failed"]) == (0, int(bool(failed)), passed, failed)
    resolutions = [json.loads(line) for line in (root / lane / "resolution.ndjson").read_text().splitlines()]
    assert resolutions and all(Path(row["resolved"]).is_relative_to(result["stage"]) for row in resolutions)
    return result


def tag(frame, part):
    return frame["tags"][part]


def node(frame, number):
    return next((row for row in frame["frame"]["nodes"] if row["tag"] == number), None)


def events(frame):
    return [[entry["type"], entry["tag"]] for entry in frame["frame"]["events"]]


def value(frame):
    return [[entry["value"], entry["reason"], entry["canceled"]] for entry in frame["calls"]["value"]]


def opens(frame):
    return [[entry["open"], entry["reason"]] for entry in frame["calls"]["open"]]


def contact(trace, part, source):
    down, up, after = (trace[f"{part} {phase}"] for phase in ("down", "up", "settled"))
    target = tag(down, part)
    first, last = (stage["frame"]["tapInput"] for stage in (down, up))
    assert down["frame"]["hit"] == up["frame"]["hit"] == target
    assert first["point"] == last["point"] and first["downTime"] == last["downTime"]
    assert [first["action"], last["action"]] == [0, 1]
    assert first["source"] == last["source"] == (4098 if source == "touch" else 8194)
    assert first["tool"] == last["tool"] == (1 if source == "touch" else 3)
    box = node(down, target)["bounds"]
    assert first["point"] == [box[0] + box[2] / 2, box[1] + box[3] / 2]
    assert ["topTouchStart", target] in events(down) and ["topTouchEnd", target] in events(up)
    return down, up, after, {"tag": target, "bounds": box, "point": first["point"], "source": first["source"],
                             "downTime": first["downTime"], "releaseEvents": events(up)}


def positive(lane, scene, source):
    trace = {frame["label"]: frame for frame in read(f"{lane}/{scene}-{source}-trace.json")}
    if scene == "outside":
        _, _, after, tap = contact(trace, "outside", source)
        assert opens(after) == [*OPEN, [False, "outside-press"]] and value(after) == []
        assert not after["frame"]["popupVisible"] and not after["calls"]["remove"]
        return {"outside": tap, "openChanges": opens(after)}
    before = trace["initial" if scene == "181" else "open before chip interaction"]
    down, up, after, tap = contact(trace, "remove-apple", source)
    remove_tag, chip_tag, editor = (tag(before, part) for part in ("remove-apple", "chip-apple", "input"))
    expected = [[[], "chip-remove-press", True]] if scene == "veto" else RESTORED
    assert value(down) == [] and value(after) == expected and len(after["calls"]["remove"]) == 1
    assert after["frame"]["focus"] == editor
    release = next(event["payload"] for event in up["frame"]["events"] if event["type"] == "topTouchEnd" and event["tag"] == remove_tag)
    assert after["calls"]["value"][0]["event"] == release == after["calls"]["remove"][0]
    editor_before, editor_after = (node(frame, editor) for frame in (before, after))
    assert editor_before["viewClass"] == editor_after["viewClass"] == "ReactEditText"
    assert editor_before["identity"] == editor_after["identity"] and editor_after["focused"]
    row = {"tap": tap, "focusTags": [frame["frame"]["focus"] for frame in (before, down, up, after)],
           "editorIdentity": editor_after["identity"], "editorNode": editor_after["sourceNodeId"],
           "values": value(after), "openChanges": opens(after), "removeClicks": len(after["calls"]["remove"])}
    if scene == "181":
        assert opens(after) == [] and not after["frame"]["popupVisible"]
        return row
    popup, option, listing = (tag(before, part) for part in ("popup", "option-apple", "list"))
    assert trace["trigger down"]["frame"]["tapInput"]["source"] == 8194
    assert [frame["frame"]["focus"] for frame in (before, down, up, after)] == [editor] * 4
    assert opens(after) == OPEN and not after["calls"]["inputBlur"]
    for phase in (before, down, up, after):
        assert phase["frame"]["popupVisible"] and phase["frame"]["listVisible"]
        assert node(phase, popup)["identity"] == node(before, popup)["identity"]
        assert node(phase, listing)["identity"] == node(before, listing)["identity"]
    x, y, width, height = node(before, popup)["bounds"]
    tap_x, tap_y = tap["point"]
    assert not (x <= tap_x < x + width and y <= tap_y < y + height)
    old_option, new_option = (node(frame, option) for frame in (before, after))
    assert old_option["role"] == new_option["role"] == "OPTION"
    assert old_option["identity"] == new_option["identity"] and old_option["selected"]
    assert new_option["selected"] == (scene == "veto")
    row.update({"popup": {"tag": popup, "identity": node(after, popup)["identity"], "bounds": [x, y, width, height]},
                "listIdentity": node(after, listing)["identity"], "option": {"tag": option, "identity": new_option["identity"],
                "selected": [old_option["selected"], new_option["selected"]]}, "chipAttached": node(after, chip_tag) is not None})
    if scene == "235":
        assert node(after, remove_tag) is None and node(after, chip_tag) is None
        _, _, selected, option_tap = contact(trace, "option-apple", source)
        assert value(selected) == [*RESTORED, [["apple"], "item-press", False]] and opens(selected) == OPEN
        assert node(selected, option)["selected"] and tag(selected, "remove-apple") != remove_tag
        row["reselection"] = {"tap": option_tap, "optionSelected": True, "replacementRemoveTag": tag(selected, "remove-apple")}
    else:
        assert node(after, remove_tag)["identity"] == node(before, remove_tag)["identity"]
    return row


upstream = ["git", "-C", "repos/com/github/mui/base-ui"]
assert subprocess.check_output([*upstream, "rev-parse", f"{PIN}:{FILE}"], text=True).strip() == BLOB
source = subprocess.check_output([*upstream, "show", f"{PIN}:{FILE}"], text=True).splitlines()
assert all(f"it('{title}'" in source[line - 1] for line, title in TITLES.items())
assert (root / "base-commit").read_text().strip() == BASE
archives = {stage: {package: digest(archive(stage, package).read_bytes()) for package in ("react", "utils")}
            for stage in ("base", "final", "outside", "boundary", "focus", "selection")}
assert archives["base"] == archives["final"] and len({stage["utils"] for stage in archives.values()}) == 1
reference = members("final")
mutation_members = {
    "outside": "package/dist/native/combobox/root/AriaCombobox.native.js",
    "boundary": "package/dist/native/combobox/chips/ComboboxChips.native.js",
    "focus": "package/dist/native/combobox/chip-remove/ComboboxChipRemove.native.js",
    "selection": "package/dist/native/combobox/chip-remove/ComboboxChipRemove.native.js",
}
for stage, member in mutation_members.items():
    mutant = members(stage)
    assert {name for name in reference.keys() | mutant.keys() if reference.get(name) != mutant.get(name)} == {member}
    extracted = root / f"{stage}-pack/node_modules/@rnbase-ui/react" / member.removeprefix("package/")
    assert digest(extracted.read_bytes()) == mutant[member]

profiles = {}
for lane in ("scoped-baseline", "scoped-baseline-legacy", "final", "final-legacy"):
    status(lane, 10, 0)
    cases = {f"{scene}-{device}": positive(lane, scene, device) for scene in ("181", "202", "235", "veto", "outside")
             for device in ("touch", "mouse")}
    profiles[lane] = cases if lane.startswith("final") else {"passed": len(cases)}

focus = status("focus", 8, 2)
assert set(focus["failures"]) == {"181-touch", "181-mouse"}
selection = status("selection", 2, 8)
assert set(selection["failures"]) == {f"{scene}-{device}" for scene in ("181", "202", "235", "veto") for device in ("touch", "mouse")}
outside = status("outside-legacy", 10, 0)
boundary = status("boundary-legacy", 4, 6)
assert set(boundary["failures"]) == {f"{scene}-{device}" for scene in ("202", "235", "veto") for device in ("touch", "mouse")}
boundary_end = read("boundary-legacy/235-touch-trace.json")[-1]
assert opens(boundary_end) == [*OPEN, [False, "outside-press"]]
assert value(boundary_end) == RESTORED and not boundary_end["frame"]["popupVisible"]

def key(row):
    return (row.get("file"), row.get("line"), row.get("title"))


before_catalog = {key(row): row for row in read("catalog-base.json")["cases"]}
after_catalog = {key(row): row for row in read("catalog-final.json")["cases"]}
assert before_catalog.keys() == after_catalog.keys()
catalog = []
for line, name in TITLES.items():
    lookup = (f"src/{FILE.removeprefix('packages/react/src/')}", line, f"<Combobox.ChipRemove /> › interaction behavior › {name}")
    before, after = before_catalog[lookup], after_catalog[lookup]
    assert before["status"] == ("generated-partial" if line == 235 else "generated-behavior")
    assert after["status"] == "generated-partial" and after["nativeTitle"] == after["title"]
    assert before["nativeFile"] == after["nativeFile"]
    assert after["platformEvidence"]["scene"] == f"{line}-touch"
    assert [row["status"] for row in after["nativeResults"]] == ["passed"]
    catalog.append({"line": line, "title": after["title"], "previous": before["status"], "current": after["status"]})
assert {row[1] for row in before_catalog if before_catalog[row]["status"] != after_catalog[row]["status"]} == {181, 202}

neighbors = {lane: status(lane, count, 0)["passed"] for lane, count in (("chips-mouse", 7), ("chip-focus", 9), ("composition", 14))}
renderer = read("renderer.json")
assert renderer["numFailedTests"] == 0
resolutions = (root / "renderer-resolution.ndjson").read_text().splitlines()
assert resolutions and all(Path(json.loads(line)["resolved"]).is_relative_to(root / "final-pack") for line in resolutions)
for log in ("types-fixture-final.log", "types-native-final.log"):
    assert (root / log).read_text() == ""
print(json.dumps({"base": BASE, "upstream": {"pin": PIN, "file": FILE, "blob": BLOB},
                  "catalog": catalog, "archives": archives, "profiles": profiles,
                  "faults": {"focus": focus["failures"], "selection": selection["failures"],
                             "outside": outside["failures"], "boundary": {"failures": boundary["failures"],
                             "235-touch": {"openChanges": opens(boundary_end), "values": value(boundary_end)}}},
                  "mutationMembers": mutation_members, "neighbors": neighbors,
                  "renderer": {"passed": renderer["numPassedTests"], "suites": renderer["numPassedTestSuites"]}}, indent=2))
