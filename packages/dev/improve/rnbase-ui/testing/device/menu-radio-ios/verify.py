"""Check the persisted device replay and compare both stock package versions."""

import json
from pathlib import Path
import sys


def pair(elements, prefix, checked="a"):
    for option in ("a", "b"):
        node = elements[f"{prefix}-{option}"]
        expected_value = "checked" if option == checked else "unchecked"
        assert node["label"].endswith(" " + option.upper())
        assert node["value"] == f"radio button, {expected_value}"
        assert node.get("checked") is (option == checked)
        assert not node.get("selected", False)
        assert node["type"] == "Other"


def both(snapshots):
    assert not snapshots["truncated"] and not snapshots["privateAX"]["truncated"]
    return snapshots["elements"], snapshots["privateAX"]["elements"]


def selectable(check, target):
    assert check["action"]["selector"] == "dispatched", (target, check["action"])
    assert "geometryTap" not in check["action"]


def verify(report):
    original, controls, baseline, current, candidate, repaired = (report["runs"][k] for k in
        ("original", "controls", "baseline", "currentOriginal", "candidate", "repairedOriginal"))
    assert original["sourceCommit"].startswith("d47a0424")
    assert baseline["sourceCommit"].startswith("3986bcbc")
    assert candidate["sourceCommit"] == repaired["sourceCommit"]
    assert candidate["sourceCommit"] != baseline["sourceCommit"]
    assert original["packages"] == controls["packages"]
    assert baseline["packages"] == current["packages"]
    assert candidate["packages"] == repaired["packages"]
    assert len({run["packages"]["utils"] for run in report["runs"].values()}) == 1
    assert report["archiveDiff"] == {"react": ["package/dist/menu/popup/MenuPopup.native.tsx",
        "package/dist/native/menu/popup/MenuPopup.native.js"], "utils": []}
    assert original["device"] == {"model": "iPhone 17e", "osVersion": "27.2",
                                  "appBundleId": "dev.improve.rnbase.fabric21dff9"}
    for run in report["runs"].values():
        assert run["device"] == original["device"]
        assert run["reactNative"] == "0.88.1"
        assert run["runtime"] == {"renderer": "Fabric", "hermes": True}
    assert original["metro"]["fixtureSha256"] == current["metro"]["fixtureSha256"] == repaired["metro"]["fixtureSha256"]
    assert baseline["metro"]["fixtureSha256"] == candidate["metro"]["fixtureSha256"]
    assert [name for name, checksum in baseline["metro"]["modules"].items()
            if candidate["metro"]["modules"][name] != checksum] == ["menu/popup/MenuPopup.native.js"]

    for measured in (original, current):
        nested = measured["cases"]["menu-none"]
        for snapshot in (*both(nested["before"]), nested["regularDepth20"]["elements"]):
            assert snapshot["menu-popup"]["label"] == "Menu checkbox, Radio A, Radio B"
            assert {"radio-a", "radio-b"}.isdisjoint(snapshot)
        assert all(action["reason"] == "selector_not_found"
                   for action in nested["selectors"].values())
    for case in (original["cases"]["menu-flat-none"], current["cases"]["menu-flat-none"], *repaired["cases"].values()):
        for snapshot in both(case["before"]):
            pair(snapshot, "radio")
        for snapshot in both(case["after"]):
            pair(snapshot, "radio", "b")
        assert {step["selector"] for step in case["selectors"].values()} == {"dispatched"}
    for measured in (original, current, repaired):
        for case in measured["cases"].values():
            assert case["connectedBefore"] == [True, True]
            assert case["connectedAfter"] == [False, False]
    for snapshot in both(repaired["cases"]["menu-none"]["before"]):
        assert not snapshot["menu-popup"].get("label")

    active = controls["cases"]["menu-none"]["activations"]
    assert active["callbacks"] == ["b", "a"]
    for key in ("radio-a", "radio-b"):
        assert active[key]["action"]["reason"] == "selector_not_found"
        assert len(active[key]["action"]["geometryTap"]) == 2
    for case in ("outer-ungroup", "inner-ungroup", "inner-identifier"):
        trial = controls["cases"][case]
        for snapshot in both(trial["before"]):
            pair(snapshot, "radio")
        assert trial["activations"]["callbacks"] == ["b", "a"]
        for key in ("radio-a", "radio-b"):
            selectable(trial["activations"][key], key)
    old_outer = controls["cases"]["outer-ungroup"]["before"]["elements"]["menu-popup"]
    assert not old_outer.get("label")
    assert controls["cases"]["inner-identifier"]["before"]["elements"]["named-inner"]["label"] == "Radio A, Radio B"

    for measured in (baseline, candidate):
        cases = measured["cases"]
        for mode in ("flat", "two-popups", "grouped"):
            trial = cases[mode]
            for snapshot in both(trial["before"]):
                pair(snapshot, "main")
            for key in ("main-a", "main-b"):
                selectable(trial[key], key)
                pair(trial[key]["elements"], "main", key[-1])
        for mode, group in (("submenu", "sub"), ("siblings", "front")):
            trial = cases[mode]
            for snapshot in both(trial["opened"]):
                pair(snapshot, "main")
                pair(snapshot, group)
            for option in ("a", "b"):
                key = f"{group}-{option}"
                selectable(trial[key], key)
                pair(trial[key]["elements"], group, option)
            for snapshot in both(trial["closed"]):
                assert f"{group}-a" not in snapshot
        modal = cases["modal"]
        for snapshot in both(modal["opened"]):
            assert {"main-a", "main-b", "outside"}.isdisjoint(snapshot)
            pair(snapshot, "front")
            assert snapshot["front-b"]["enabled"] is False
        for action in modal["underlay"].values():
            assert action["action"]["reason"] == "selector_not_found"
        assert modal["events"] == ["front:press:a", "front:a", "main:press:b", "main:b", "main:press:a", "main:a"]
        selectable(modal["front-a"], "front-a")
        for snapshot in both(modal["closed"]):
            pair(snapshot, "main")
            assert snapshot["outside"]["type"] == "Button"
        standalone = cases["standalone"]
        for snapshot in both(standalone["before"]):
            pair(snapshot, "public")
            pair(snapshot, "stock")
            assert snapshot["selected-button"]["type"] == "Button"
            assert snapshot["selected-button"]["selected"] is True
        for group in ("public", "stock"):
            for option in ("a", "b"):
                key = f"{group}-{option}"
                selectable(standalone[key], key)
                pair(standalone[key]["elements"], group, option)
    for snapshot in both(candidate["cases"]["grouped"]["before"]):
        assert snapshot["outer"]["label"] == "Menu checkbox, Radio A, Radio B"

    assert report["restoration"] == {"simulatorShutdown": True, "noRemainingClaim": True,
                                      "metroPortsReleased": True, "preferencesByteIdentical": True,
                                      "applicationBytesMatch": True}


if __name__ == "__main__":
    filename = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_name("observations.json")
    verify(json.loads(filename.read_text()))
    print("Verified the packed Menu radio replay, activation controls, and modal isolation.")
