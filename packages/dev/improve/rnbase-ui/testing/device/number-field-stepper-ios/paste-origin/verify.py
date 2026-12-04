"""Check the observed native events against the iPhone editing actions in the fixture."""

import hashlib
import json
from pathlib import Path
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent


def editor(snapshot, text, start, end, focused=True):
    assert snapshot == {
        "kind": "RCTUITextField", "focused": focused, "text": text, "start": start, "end": end,
    }, snapshot


def events(row, expected):
    changes = [e for e in row["events"] if e["event"] == "change"]
    flags = [e for e in row["events"] if e["event"] == "flag"]
    values = [value for _, value, _ in expected if value is not None]
    assert [e["reason"] for e in changes] == ["input-change"] * len(values), changes
    assert [e["value"] for e in changes] == values, changes
    assert [(e["text"], e["textWasPasted"]) for e in flags] == [
        (text, pasted) for text, _, pasted in expected
    ], flags
    assert [e["eventCount"] for e in flags] == list(range(1, len(expected) + 1)), flags
    assert all(e["target"] == row["tag"] for e in flags), flags


def verify(data):
    stock, delegate = data["stock"], data["insertDelegate"]
    source = "npm/@rnbase-ui/react/ios/RnbaseOtpMarkedText.mm"
    original = subprocess.check_output(["git", "show", f"{stock['sourceCommit']}:{source}"], cwd=HERE)
    with tempfile.TemporaryDirectory() as directory:
        probe = Path(directory) / "probe.mm"
        probe.write_bytes(original)
        subprocess.run(["patch", "-s", "-i", str(HERE / "observer.patch"), str(probe)], check=True)
        patched = probe.read_bytes()
    assert hashlib.sha256(patched).hexdigest() == stock["probeSourceSha256"]
    assert hashlib.sha256((HERE / "App.jsx.template").read_bytes()).hexdigest() == stock["fixtureSha256"]
    assert stock["sourceCommit"] == delegate["sourceCommit"]
    assert stock["packages"] == delegate["packages"]
    assert stock["restoredSha256"] == delegate["restoredSha256"]
    for run in (stock, delegate):
        assert run["fabric"] and run["hermes"]
        for name in ("react", "utils"):
            package = run["packages"][name]
            assert package["metroMatchedNativeModules"] > 0 and package["verifiedRegularFiles"] > 0
        assert "@rnbase-ui/react/number-field" in run["packages"]["react"]["publicNativeExports"]

    rows = {row["name"]: row for row in stock["trials"]}
    numerals = {"Persian": "۱۲۳", "Arabic-Indic": "١٢٣", "fullwidth": "１２３", "Han": "一二三"}
    assert len(rows) == len(stock["trials"]) == 10
    assert len({row["tag"] for row in rows.values()}) == 10
    for name, text in numerals.items():
        row = rows[name]
        editor(row["before"], "0", 0, 1)
        editor(row["pasted"], text, 3, 3)
        assert not row["blurred"]["focused"] and row["blurred"]["text"] == "123"
        events(row, [(text, 123, True)])

    for name in ("at-limit", "after-direct"):
        row = rows[name]
        editor(row["before"], "0", 1, 1)
        editor(row["pasted"], "0", 1, 1)
        editor(row["after"], "4", 1, 1)
        events(row, [("4", 4, True)])

    row = rows["empty-text"]
    editor(row["before"], "0", 1, 1)
    editor(row["pasted"], "0", 1, 1)
    editor(row["after"], "4", 1, 1)
    events(row, [("0 ", None, True), ("4", 4, False)])

    for name, text in (("single", "7"), ("same", "0")):
        row = rows[name]
        editor(row["before"], "0", 0, 1)
        editor(row["pasted"], text, 1, 1)
        events(row, [(text, int(text), True), ("4", 4, False)])

    row = rows["bulk-type"]
    editor(row["before"], "0", 0, 1)
    editor(row["pasted"], "１２３", 3, 3)
    events(row, [("１２３", 123, False)])

    trials = {row["name"]: row for row in delegate["trials"]}
    for name, text, value in (("at-limit", "07", 7), ("empty-text", "0", 0)):
        row = trials[name]
        editor(row["pasted"], text, len(text), len(text))
        flags = [e for e in row["events"] if e["event"] == "flag"]
        changes = [e for e in row["events"] if e["event"] == "change"]
        assert [e["text"] for e in flags] == [text, "4"]
        assert all(e["flag"]["installed"] for e in flags)
        assert [e["flag"]["fresh"] for e in flags] == [True, False]
        assert [(e["value"], e["reason"]) for e in changes] == [(value, "input-change"), (4, "input-change")]


if __name__ == "__main__":
    verify(json.loads((HERE / "observations.json").read_text()))
    print("Verified ten stock editor trials and the paste delegate's length and empty-text regressions.")
