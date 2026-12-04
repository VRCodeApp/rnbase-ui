"""Verify the saved UIKit observations and compare the OTP trial with its controls."""
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent


def check(actual, expected, description):
    if actual != expected:
        raise ValueError(f"{description}: expected {expected!r}, observed {actual!r}")


def verify(path):
    record = json.loads(path.read_text())
    for name, fingerprint in record["fixtureSha256"].items():
        check(hashlib.sha256((HERE / name).read_bytes()).hexdigest(), fingerprint, name)
    for package in record["packages"].values():
        if package["metroMatchedNativeModules"] < 1 or package["verifiedRegularFiles"] < 1:
            raise ValueError("Missing packed module evidence")
    check(record["packages"]["react"]["publicNativeExports"]["@rnbase-ui/react/otp-field"],
          "dist/native/@exports/otp-field/index.js", "public OTP export")
    check([record["runtime"][key] for key in ("fabric", "hermes")], [True, True], "runtime")
    otp, raw, ordinary = record["trials"]
    check([(trial["target"], trial["mark"]) for trial in record["trials"]],
          [("slot-2", True), ("raw", True), ("slot-2", False)], "trials")

    def sample(trial, phase, focus, digits, raw_text="", mark=None):
        observed = trial["checkpoints"][phase]
        check(observed["focus"], focus, phase + " focus")
        check(observed["slots"], list(digits) + [""] * (6 - len(digits)), phase + " slots")
        check(observed["raw"], raw_text, phase + " raw editor")
        check(observed["marks"], {mark: [0, 1]} if mark else {}, phase + " marks")

    for trial in record["trials"]:
        sample(trial, "before", trial["target"], "12")
    sample(otp, "mark", "slot-2", "12a", mark="slot-2")
    sample(otp, "afterMark", "slot-3", "12a", mark="slot-2")
    sample(otp, "afterBackspace", "slot-2", "12")
    sample(raw, "mark", "raw", "12", "a", "raw")
    sample(raw, "afterMark", "raw", "12", "a", "raw")
    sample(raw, "afterBackspace", "raw", "12")
    sample(ordinary, "afterBackspace", "slot-1", "1")
    for trial, changes in [(otp, [("12a", "input-change"), ("12", "keyboard")]),
                           (raw, []), (ordinary, [("1", "keyboard")])]:
        actual = [(e["value"], e["reason"]) for e in trial["events"] if e["event"] == "value"]
        check(actual, changes, trial["target"] + " callbacks")
    check([e["text"] for e in raw["events"] if e["event"] == "rawEdit"], ["a", ""], "raw edits")
    check([(e["slot"], e["key"]) for e in otp["events"] if e["event"] == "key"],
          [(3, "Backspace")], "key destination")


def verify_notifications():
    baseline = json.loads((HERE / "observations.json").read_text())
    signals = json.loads((HERE / "notifications.json").read_text())
    for name in ("react", "utils"):
        check(signals["verifiedArchives"][name], baseline["packages"][name]["archiveSha256"], name)
    check(signals["restoredSha256"], baseline["restoredSha256"], "restored app and preferences")
    edits = [("mark", "a", [0, 1]), ("extend", "ab", [0, 2]), ("finish", "ab", [-1, -1]),
             ("ordinary", "abd", [-1, -1]), ("remark", "abde", [3, 4]), ("erase", "abd", [-1, -1])]
    expected = [("before", "checkpoint", "", [-1, -1], True)]
    for op, text, mark in edits:
        expected.extend((op, event, text, mark, True)
                        for event in ("editingChanged", "textDidChange", "returned"))
    check([(r["op"], r["signal"], r["text"], r["mark"], r["focused"]) for r in signals["events"]],
          expected, "UIKit notifications and checkpoints")
    check(signals["rawEdit"], [text for _, text, _ in edits], "stock TextInput callbacks")


if __name__ == "__main__":
    verify(HERE / "observations.json")
    verify_notifications()
    print("Verified the OTP trials, stock editor callbacks and UIKit mark notifications")
