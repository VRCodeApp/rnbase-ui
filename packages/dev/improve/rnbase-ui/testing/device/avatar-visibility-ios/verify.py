"""Check the saved Avatar visibility comparison without launching a simulator."""

import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
from visibility import CASES


def verify(receipt):
    baseline, repaired = (receipt["runs"][name] for name in ("baseline", "repaired"))
    assert baseline["sourceCommit"].startswith("422bcb86")
    assert repaired["sourceCommit"].startswith("d8239f68")
    assert baseline["device"] == repaired["device"]
    assert baseline["device"]["model"] == "iPhone 17e"
    assert baseline["reactNative"] == repaired["reactNative"] == "0.88.1"
    assert baseline["runtime"] == repaired["runtime"] == {"renderer": "Fabric", "hermes": True}
    assert baseline["assets"] == repaired["assets"]
    assert baseline["metro"]["fixtureSha256"] == repaired["metro"]["fixtureSha256"]
    modules = baseline["metro"]["modules"]
    assert modules.keys() == repaired["metro"]["modules"].keys()
    assert [name for name in modules if modules[name] != repaired["metro"]["modules"][name]] == [
        "avatar/image/AvatarImage.native.js",
    ]
    assert baseline["packages"]["react"] != repaired["packages"]["react"]
    assert receipt["archiveDiff"] == {
        "react": [
            "package/dist/avatar/image/AvatarImage.native.tsx",
            "package/dist/native/avatar/image/AvatarImage.native.js",
        ],
        "utils": [],
    }

    # Keep paint and XCUITest exposure separate. A Boolean aria opt-out can
    # expose the laid-out Image while iOS still omits a fully transparent view.
    fallback = {"fallback": "Avatar fallback", "image": None}
    for name, run in receipt["runs"].items():
        trials = run["cases"]
        assert set(trials) == set(CASES)
        assert all(row["requests"]["heldMs"] > 250 for mode, row in trials.items()
                   if mode != "placeholder-as-source")
        for mode in ("cold-default", "cold-explicit", "loaded-opacity"):
            assert trials[mode]["pendingHosts"] == fallback
            assert trials[mode]["colors"]["pink"] > 0
        assert trials["placeholder-default"]["pendingHosts"] == fallback
        assert trials["placeholder-explicit"]["pendingHosts"] == {
            **fallback,
            "image": "Avatar image" if name == "repaired" else None,
        }
        for mode in ("placeholder-default", "placeholder-explicit", "stock-placeholder"):
            assert trials[mode]["colors"]["placeholder-background"] > 0
            assert trials[mode]["colors"].get("placeholder-data", 0) == 0
        assert trials["placeholder-as-source"]["colors"]["placeholder-data"] > 0
        assert any(event["phase"] == "image-load" and event["width"] == event["height"] == 96
                   for event in trials["placeholder-as-source"]["events"])
        assert trials["loaded-opacity"]["last"]["tile"] == "caller-opacity"
        assert trials["cold-default"]["last"]["tile"] == "image"
        assert trials["fail"]["requests"]["status"] == 404
        assert trials["fail"]["pendingHosts"] == trials["fail"]["finalHosts"] == fallback
        assert trials["fail"]["last"]["tile"] == "pink"
        assert trials["fail"]["blankSamples"] == trials["fail"]["previousSamples"] == 0
        assert all(event["phase"] != "exit-start" for event in trials["fallback-exit"]["events"])
        for mode, final in (("replace", "loaded"), ("fail", "error")):
            statuses = [event["status"] for event in trials[mode]["events"] if event["phase"] == "status"]
            assert statuses == ["loading", "loaded", "loading", final]
        for mode in ("replace", "fallback-exit"):
            row = trials[mode]
            assert row["pendingHosts"] == fallback
            assert row["beforeLoaded"]["tile"] == "pink"
            assert row["firstLoaded"]["leftTile"] == "waiting"
            assert row["overlapSamples"] == row["blankSamples"] == row["previousSamples"] == 0
            assert row["finalHosts"] == {"fallback": None, "image": "Avatar image"}
    cases = receipt["apiMatrix"]
    assert len(cases) == 4
    for name in ("baseline", "repaired"):
        controls = {row["fixturePhase"]: row for row in cases if row["package"] == name}
        assert controls["cold"]["sourceCommit"] == controls["loaded"]["sourceCommit"]
        assert controls["cold"]["sourceCommit"] == receipt["runs"][name]["sourceCommit"]
        assert controls["cold"]["result"] == "failed" and controls["cold"]["observedOpacity"] == 0
        assert controls["loaded"]["result"] == "passed" and controls["loaded"]["observedOpacity"] == 0.375
    assert receipt["restored"] == {
        "simulatorShutdown": True,
        "preferencesByteIdentical": True,
        "metroReleased": True,
        "applicationBytesMatch": True,
    }


if __name__ == "__main__":
    report = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_name("observations.json")
    verify(json.loads(report.read_text()))
    print("Verified the paired visibility, loaded style, placeholder, and handoff evidence.")
