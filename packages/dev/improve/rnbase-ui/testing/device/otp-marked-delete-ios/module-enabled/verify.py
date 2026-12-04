"""Verify the eight stock UIKit OTP trials and their packed inputs."""
import argparse
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent


def check(actual, expected, label):
    if actual != expected:
        raise ValueError(f"{label}: expected {expected!r}, observed {actual!r}")


def checkpoint(fields, slots, focus, *, raw="", marked=None):
    names = [f"slot-{i}" for i in range(6)]
    check(set(fields), {"raw", *names}, "mounted editors")
    check([fields[n]["text"] for n in names], slots + [""] * (6 - len(slots)), "slot text")
    check(fields["raw"]["text"], raw, "stock TextInput")
    check([n for n, f in fields.items() if f["focused"]], [focus] if focus else [], "UIKit focus")
    check({n: f["mark"] for n, f in fields.items() if f["mark"] != [-1, -1]},
          marked or {}, "UIKit marked ranges")


def callbacks(events):
    return [(e["event"], e["value"], e["reason"]) for e in events if e["event"] in ("value", "invalid")]


def verify(record):
    for path, digest in record["files"].items():
        check(hashlib.sha256((HERE / path).read_bytes()).hexdigest(), digest, path)
    check(record["fixtureSha256"], record["files"]["App.jsx.template"], "Metro fixture")
    check([record["runtime"][name] for name in ("fabric", "hermes", "moduleAvailable")],
          [True, True, True], "runtime capabilities")
    check(record["packages"]["react"]["publicNativeExports"]["@rnbase-ui/react/otp-field"],
          "dist/native/@exports/otp-field/index.js", "public OTP export")
    baseline = json.loads((HERE.parent / "observations.json").read_text())
    check(record["restoredSha256"], baseline["restoredSha256"], "retained app and preferences")
    check(callbacks(baseline["trials"][0]["events"]),
          [("value", "12a", "input-change"), ("value", "12", "keyboard")], "baseline failure")
    otp, raw, ordinary, commit, numeric, veto, read_only, disabled = record["trials"]
    for trial, target in [(otp, "slot-2"), (raw, "raw"), (ordinary, "slot-2")]:
        checkpoint(trial["checkpoints"]["before"], ["1", "2"], target)
    for phase in ("mark", "afterMark"):
        checkpoint(otp["checkpoints"][phase], ["1", "2", "a"], "slot-2", marked={"slot-2": [0, 1]})
        checkpoint(raw["checkpoints"][phase], ["1", "2"], "raw", raw="a", marked={"raw": [0, 1]})
    checkpoint(otp["checkpoints"]["afterBackspace"], ["1", "2"], "slot-2")
    checkpoint(raw["checkpoints"]["afterBackspace"], ["1", "2"], "raw")
    checkpoint(ordinary["checkpoints"]["afterBackspace"], ["1"], "slot-1")
    check(callbacks(otp["events"]), [], "marked deletion")
    check([(e["slot"], e["key"]) for e in otp["events"] if e["event"] == "key"],
          [(2, "Backspace")], "HID destination")
    check([e["text"] for e in raw["events"] if e["event"] == "rawEdit"], ["a", ""], "raw deletion")
    check(callbacks(ordinary["events"]), [("value", "1", "keyboard")], "ordinary deletion")
    for trial, marks, end, focus, requests in [
        (commit, ["d", "dd", "ddd"], ["d", "d", "d"], "slot-3", [("value", "ddd")]),
        (numeric, ["1a"], ["1"], "slot-1", [("invalid", "1a"), ("value", "1")]),
        (veto, ["dd"], [], "slot-0", [("value", "dd")]),
    ]:
        snapshots = trial["snapshots"]
        check([s["mark"] for s in snapshots], [*marks, None], "marked edits and unmark")
        for sample in snapshots[:-1]:
            mark = sample["mark"]
            checkpoint(sample["fields"], [mark], "slot-0", marked={"slot-0": [0, len(mark)]})
            check(callbacks(sample["events"]), [], "buffered public callbacks")
        last = snapshots[-1]
        checkpoint(last["fields"], end, focus)
        check(callbacks(last["events"]), [(kind, text, "input-change") for kind, text in requests],
              "finish callbacks")
        check([e["text"] for e in last["events"] if e["event"] == "edit"],
              [*marks, marks[-1]], "unchanged stock finish")
    for trial, mode in [(read_only, "readOnly"), (disabled, "disabled")]:
        check(trial["mode"], mode, "field transition")
        for phase in ("mark", "buffered"):
            checkpoint(trial["checkpoints"][phase], ["a"], "slot-0", marked={"slot-0": [0, 1]})
        for phase in ("locked", "ended"):
            checkpoint(trial["checkpoints"][phase], [], None)
        check(callbacks(trial["events"]), [], mode + " callbacks")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("receipt", nargs="?", type=Path, default=HERE / "observations.json")
    verify(json.loads(parser.parse_args().receipt.read_text()))
    print("Verified all eight iOS OTP trials against the retained baseline")
