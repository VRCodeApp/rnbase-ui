"""Check the paired packed iPhone Combobox replays."""
import hashlib
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
MODES = ("hidden", "visible", "transparent", "contents")
KEYS = ["ArrowDown", *["ArrowRight"] * 4, "ArrowDown", "ArrowDown"]


def verify(baseline, candidate):
    assert baseline["device"] == candidate["device"]
    assert baseline["retainedSha256"] == candidate["retainedSha256"]
    fixture_sha = hashlib.sha256((HERE / "App.jsx.template").read_bytes()).hexdigest()
    for repaired, capture in ((False, baseline), (True, candidate)):
        identity = capture["identity"]
        assert identity["fixtureSha256"] == fixture_sha
        assert identity["runtime"]["fabric"] and identity["runtime"]["hermes"]
        assert identity["reactNativeVersion"] == "0.88.1"
        assert capture["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
        for package in identity["packages"].values():
            assert package["verifiedRegularFiles"] >= package["metroMatchedNativeModules"] > 0
        assert [trial["mode"] for trial in capture["trials"]] == list(MODES)
        for trial in capture["trials"]:
            mode = trial["mode"]
            last = "13" if repaired and mode in ("hidden", "contents") else "14"
            assert trial["cells"] == [f"cell-{i}" for i in range(15 if mode == "visible" else 14)]
            events = trial["events"]
            assert [row["event"] for row in events] == ["fixtureKey", "highlight"] * 7 + ["selection"]
            keys = [row["value"] for row in events[:-1:2]]
            assert keys == [{"mode": mode, "key": key, "focused": True} for key in KEYS]
            highlighted = [row["value"] for row in events[1:-1:2]]
            assert highlighted == [{"mode": mode, "item": item, "reason": "keyboard"}
                                   for item in ("0", "1", "2", "3", "4", "9", last)]
            assert events[-1]["value"] == {"mode": mode, "item": last, "reason": "item-press"}
    before = baseline["identity"]["packages"]
    after = candidate["identity"]["packages"]
    assert before["react"]["archiveSha256"] != after["react"]["archiveSha256"]
    assert before["utils"]["archiveSha256"] == after["utils"]["archiveSha256"]


if __name__ == "__main__":
    if len(sys.argv) == 1:
        saved = json.loads((HERE / "observations.json").read_text())
        verify(saved["baseline"], saved["candidate"])
    elif len(sys.argv) == 3:
        verify(*(json.loads(Path(path).read_text()) for path in sys.argv[1:]))
    else:
        raise SystemExit("Usage: verify.py [baseline/capture.json candidate/capture.json]")
    print("Verified all eight iPhone grid trials, package identities and simulator restoration.")
