"""Verify retained UIKit OTP clipboard captures or their portable observations."""
import argparse
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
# For each paste, name its clipboard input, six-slot result, final first responder and callbacks.
EXPECTED = {
    "231": [("ab-12 cd!", "AB12CD", 6, [("invalid", "ab-12 cd!"), ("change", "AB12CD"), ("complete", "AB12CD")])],
    "391": [("12a34", "1234", 5, [("invalid", "12a34"), ("change", "1234")])],
    "405": [("1209", "120", 4, [("invalid", "1209"), ("change", "120")])],
    "440": [("123456", "123456", 6, [("change", "123456"), ("complete", "123456")])],
    "453": [(code, code, slot, events) for code, slot, events in [
        ("123456", 6, [("change", "123456"), ("complete", "123456")]),
        ("654321", 6, [("change", "654321"), ("complete", "654321")]),
        ("654321", 1, [("complete", "654321")]),
    ]],
    "472": [("3456", "123456", 6, [("change", "123456"), ("complete", "123456")])],
    "490": [("123456", "", 1, [("change", "123456")])],
    "829": [("123456", "123456", 6, [("change", "123456"), ("complete", "123456")])],
    "794": [("1234", "", 1, [("change", "1234")])],
    "815": [("99", "129956", 5, [("change", "129956"), ("complete", "129956")])],
    "typed": [("123456", "123456", 6, [("change", "123456"), ("complete", "123456")])],
    "invalid": [("abc", "", 1, [("invalid", "abc")])],
    "unrelated": [("123456", "", 0, [("ordinary-edit", "123456")])],
}


def read(path):
    return json.loads(path.read_text())


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def extract(run):
    capture = read(run / "capture.json")
    runtime = read(run / "runtime.json")
    identity = capture["identity"]
    assert runtime["scriptURL"] == identity["runtime"]["scriptURL"]
    assert runtime["fabric"] and runtime["hermes"]
    assert capture["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
    assert read(run / "clipboard.json")["matches"]
    restoration = read(run / "system-restoration.json")
    assert restoration["power"] == "Shutdown" and len(restoration["matchingPreferences"]) == 8
    module = run / "otp-paste-module.dylib"
    assert runtime["pasteModule"] == module.is_file()
    archive_hashes = {}
    for name, package in identity["packages"].items():
        archive, = (run / "archives").glob(f"rnbase-ui-{name}-*.tgz")
        archive_hashes[name] = digest(archive)
        assert archive_hashes[name] == package["archiveSha256"] and package["verifiedRegularFiles"] > 0

    trials = {}
    for trial in capture["trials"]:
        mode = trial["mode"]
        assert mode not in trials
        samples = []
        for sample in trial["samples"]:
            before, action, after = (sample[name] for name in ("before", "action", "after"))
            assert action["ok"] and action["before"] == before
            assert before["trial"] == after["trial"] == trial["trial"]
            assert before["slots"].keys() == after["slots"].keys()
            for name, editor in before["slots"].items():
                assert editor["visible"] and editor["class"] == "RCTUITextField"
                assert editor["identity"] == after["slots"][name]["identity"]
            events = []
            for event in sample["events"]:
                value = event["value"]
                assert value["trial"] == trial["trial"] and value["at"] >= action["at"]
                events.append([event["event"], value["value"], value.get("reason")])
            if mode != "typed":
                assert action["clipboardMatches"] and action["canPaste"]
            samples.append({
                "input": sample["text"], "initialFocus": before["focus"], "focus": after["focus"],
                "selection": action.get("selection"), "delegate": action.get("pasteDelegate"),
                "slots": [after["slots"][f"slot-{n}"]["text"] for n in range(1, 7)],
                "events": events,
            })
            if mode == "unrelated":
                assert after["slots"]["email"]["text"] == sample["text"]
        trials[mode] = samples
    return {
        "archiveSha256": archive_hashes, "reactNative": identity["reactNativeVersion"],
        "react": identity["reactVersion"], "device": capture["device"]["model"],
        "iOS": capture["device"]["osVersion"], "fixtureSha256": identity["fixtureSha256"],
        "sourceMapSha256": identity["mapSha256"], "observerSha256": digest(run / "otp-clipboard.dylib"),
        "moduleSha256": digest(module) if module.is_file() else None,
        "captureSha256": digest(run / "capture.json"), "trials": trials,
    }


def verify(pair):
    matched, fallback = pair["matched"], pair["moduleAbsent"]
    for k in ("archiveSha256", "reactNative", "react", "device", "iOS", "fixtureSha256", "sourceMapSha256", "observerSha256"):
        assert matched[k] == fallback[k], k
    assert matched["moduleSha256"] and fallback["moduleSha256"] is None
    assert matched["fixtureSha256"] == digest(HERE / "App.jsx.template")
    for lane, capture in pair.items():
        linked = lane == "matched"
        assert capture["trials"].keys() == EXPECTED.keys()
        for mode, expected in EXPECTED.items():
            samples = capture["trials"][mode]
            assert len(samples) == len(expected), mode
            for index, (sample, (text, result, focused, events)) in enumerate(zip(samples, expected)):
                assert sample["input"] == text
                if not linked and mode == "453" and index:
                    events = [("change", text)] if index == 1 else []
                if not linked and mode == "815":
                    result, focused, events = "123996", 6, [("change", "123996")]
                assert sample["slots"] == [*result, *([""] * (6 - len(result)))], (lane, mode, sample)
                assert sample["focus"] == (f"slot-{focused}" if focused else "email"), (lane, mode)
                initial = "email" if mode == "unrelated" else ("slot-3" if mode in ("472", "815") else "slot-1")
                assert sample["initialFocus"] == initial
                if mode == "815":
                    assert sample["selection"] == [1, 1]
                expect_delegate = linked and mode not in ("typed", "unrelated")
                assert sample["delegate"] == ("RnbaseOtpPaste" if expect_delegate else None)
                reason = None if mode == "unrelated" else ("input-paste" if linked and mode != "typed" else "input-change")
                assert sample["events"] == [[event, value, reason] for event, value in events], (lane, mode, sample)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("captures", type=Path, nargs="*", metavar="RUN")
    parser.add_argument("--write", type=Path)
    args = parser.parse_args()
    if len(args.captures) not in (0, 2):
        parser.error("Supply both the linked run and the module-absent run")
    pair = dict(zip(("matched", "moduleAbsent"), map(extract, args.captures))) if args.captures else read(HERE / "observations.json")
    verify(pair)
    if args.write:
        args.write.write_text(json.dumps(pair, indent=2) + "\n")
    print("Verified ten original OTP clipboard cases and three controls in each UIKit configuration.")
