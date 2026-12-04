"""Check the observed NumberField edits and individual touch lifetimes."""
import hashlib
import json
from pathlib import Path


HERE = Path(__file__).resolve().parent


def values(rows, event):
    return [row["value"] for row in rows if row["event"] == event]


def verify_stepper(data):
    baseline, repair = data["baseline"], data["repair"]
    for receipt in (baseline, repair):
        assert receipt["ready"]["fabric"] and receipt["ready"]["hermes"]
        assert receipt["ready"]["formatToParts"] == "undefined"
        assert receipt["ready"]["format"] == "function"
        assert receipt["fixtureSha256"] == hashlib.sha256((HERE / "App.jsx.template").read_bytes()).hexdigest()
        assert "@rnbase-ui/react/number-field" in receipt["packages"]["react"]["publicNativeExports"]
    assert baseline["restoredSha256"] == repair["restoredSha256"]
    assert baseline["packages"]["react"]["archiveSha256"] != repair["packages"]["react"]["archiveSha256"]
    assert baseline["packages"]["utils"]["archiveSha256"] == repair["packages"]["utils"]["archiveSha256"]
    assert baseline["stack"][1]["fn"] == "formatPartsOf"
    assert baseline["stack"][1]["file"].endswith("/number-field/utils/parse.js")
    assert all(row.get("text") != "-" for row in baseline["trials"][-1]["events"])
    trials = {trial["action"]: trial["events"] for trial in repair["trials"]}
    previous = 0
    for name, step in (("tap-increase", 1), ("hold-increase", 1), ("hold-decrease", -1)):
        rows = trials[name]
        down, up = [r for r in rows if r["event"] in ("down", "up")]
        assert (down["contacts"], up["contacts"]) == (1, 0)
        assert down["identifier"] == up["identifier"] and down["timestamp"] < up["timestamp"]
        changes = values(rows, "change")
        assert len(changes) == 1 if name.startswith("tap") else len(changes) > 1
        assert changes == list(range(previous + step, changes[-1] + step, step))
        assert values(rows, "commit") == [changes[-1]]
        previous = changes[-1]
    assert [r["text"] for r in trials["dirty"] if r["event"] == "edit"] == ["", "-"]
    assert values(trials["dirty"], "change") == [None]
    vetoed, = [r for r in trials["vetoed-hold"] if r["event"] == "change"]
    assert vetoed["canceled"] and values(trials["vetoed-hold"], "commit") == []
    assert values(trials["fresh-tap"], "commit") == [vetoed["value"]]
    assert values(trials["edit-number"], "change") == [None, 2, 23]


def verify_edits(stepper):
    for file, fixture in (("paste", "Paste"), ("keyboard", "Keyboard")):
        receipt = json.loads((HERE / (file + ".json")).read_text())
        assert receipt["fixtureSha256"] == hashlib.sha256((HERE / (fixture + ".jsx.template")).read_bytes()).hexdigest()
        assert receipt["ready"]["hermes"] and receipt["ready"]["fabric"]
        for name in ("react", "utils"):
            assert receipt["packages"][name]["archiveSha256"] == stepper["packages"][name]["archiveSha256"]
        assert receipt["restoredSha256"] == stepper["restoredSha256"]
        if file == "paste":
            expected = [
                ("valid", "123", "", "123", "123", [123]),
                ("invalid", "abc", "", "", "", []),
                ("selected", "abc", "1", "1", "1", []),
                ("read-only", "9", "1", "1", "1", []),
                *[(name, text, "0", text, "123", [123]) for name, text in
                  (("Persian", "۱۲۳"), ("Arabic-Indic", "١٢٣"), ("fullwidth", "１２３"), ("Han", "一二三"))],
            ]
            for row, (name, clip, initial, pasted, blurred, numbers) in zip(receipt["trials"], expected, strict=True):
                assert row["name"] == name and row["clipboard"] == clip
                assert all(row[phase]["editor"] == "RCTUITextField" for phase in ("before", "after", "blur"))
                editable = name != "read-only"
                assert row["before"]["focused"] == row["after"]["focused"] == editable
                assert row["before"]["selection"] == [0 if editable else 1, len(initial)]
                assert [row[phase]["text"] for phase in ("before", "after", "blur")] == [initial, pasted, blurred]
                assert not row["blur"]["focused"]
                assert values(row["events"], "change") == numbers
                assert all(e["reason"] == "input-change" for e in row["events"] if e["event"] == "change")
        else:
            expected = [
                ("decimal", "12.3", [1, 4], [(55, ".", "1.", [1])]),
                ("backspace", "12,34\u00a0€", [7, 7], [(42, "Backspace", "12,34\u00a0", [12.34])]),
                ("negative", "", [0, 0], [(45, "-", "-", []), (30, "1", "-1", [-1])]),
            ]
            for row, (name, initial, selection, edits) in zip(receipt["trials"], expected, strict=True):
                assert row["name"] == name and row["before"]["text"] == initial
                assert row["before"]["focused"] and row["before"]["selection"] == selection
                for key, (usage, pressed, text, numbers) in zip(row["keys"], edits, strict=True):
                    assert key["usage"] == usage and key["editor"]["text"] == text
                    assert key["editor"]["focused"] and key["editor"]["selection"] == [len(text), len(text)]
                    assert [e["key"] for e in key["events"] if e["event"] == "keypress"] == [pressed]
                    assert values(key["events"], "change") == numbers


if __name__ == "__main__":
    data = json.loads((HERE / "stepper.json").read_text())
    verify_stepper(data)
    verify_edits(data["repair"])
    print("Verified the Hermes regression, touch steps, eight system pastes and three keyboard trials.")
