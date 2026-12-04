"""Check the source mapping, packed artifacts, UIKit observations and public callbacks."""
import hashlib
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
BASE_UI = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
UPSTREAM_BLOB = "b77f47745df8ff1e4cfcfe8462ba70b18c52a707"
SOURCE = "src/number-field/input/NumberFieldInput.test.tsx"
COMPLETE_EDIT_LINES = {448, 533, 564, 2053, 2059, 2065}
LINES = {408, 429, 448, 533, 564, 1829, 2053, 2059, 2065, 2073}


def read(path):
    return json.loads(Path(path).read_text())


def verify_receipt(receipt):
    assert receipt["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
    assert receipt["device"]["device_udid"] == "4666C682-63EE-49D9-84ED-2CAF3C2BDFD0"
    identity = receipt["identity"]
    assert identity["reactNativeVersion"] == "0.88.1"
    assert identity["runtime"]["fabric"] and identity["runtime"]["hermes"]
    assert identity["runtime"]["formatToParts"] == "undefined"
    assert hashlib.sha256((HERE / "App.jsx.template").read_bytes()).hexdigest() == identity["fixtureSha256"]
    assert len(identity["packages"]["react"]["archiveSha256"]) == 64
    assert len(identity["packages"]["utils"]["archiveSha256"]) == 64
    for package in identity["packages"].values():
        assert len(package["archiveSha256"]) == 64
        assert 0 < package["metroMatchedNativeModules"] < package["verifiedRegularFiles"]
    assert len(receipt["retainedSha256"]) == 4


def verify_mapping(mapping, trials, inventory=None):
    assert mapping["upstreamCommit"] == BASE_UI and mapping["blob"] == UPSTREAM_BLOB
    assert mapping["file"] == SOURCE
    declarations = mapping["declarations"]
    assert len(declarations) == len(LINES) and {row["line"] for row in declarations} == LINES
    assert sum(len(row["rows"]) for row in declarations) == 13
    for row in declarations:
        for item in row["rows"]:
            assert set(item["steps"]) <= trials[item["trial"]].keys()
    if inventory:
        report = read(inventory)
        assert report["upstreamCommit"] == BASE_UI
        upstream = {r["line"]: r for r in report["cases"]
                    if isinstance(r, dict) and r.get("file") == SOURCE and r["line"] in LINES}
        for row in declarations:
            original = upstream[row["line"]]
            assert original["title"] == row["title"]
            assert original["nativeTitle"] == row["title"]
            assert original["nativeFile"] == row["nativeFile"]
            assert original["parameterRows"] == len(row["rows"])
            expected = "dedicated" if row["line"] in COMPLETE_EDIT_LINES else "dedicated-partial"
            assert original["status"] == expected, (row["line"], original["status"], expected)
            assert {(result["fullName"], result["status"]) for result in original["nativeResults"]} == {
                (item["rendererTitle"], "passed") for item in row["rows"]
            }


def compare_callbacks(trials):
    for trial in trials.values():
        events = [event for step in trial.values() for event in step["events"]]
        raw = {e["value"]["id"]: e for e in events if e["event"] in ("onChange", "onBlur")}
        for event in events:
            if event["event"] not in ("change", "commit"):
                continue
            details = event["value"]
            source = raw[details["id"]]
            expected = "onBlur" if event["event"] == "commit" or details["reason"] == "input-blur" else "onChange"
            assert source["event"] == expected, (event, source)
            payload = source["value"]
            assert payload["editor"] == "number", (event, source)
            assert all(details.get(key) == payload.get(key)
                       for key in ("text", "target", "eventCount", "selection")), (event, source)


def check_editing(trials):
    def editor(trial, step, text, selection, focused=True, marked=None, name="number"):
        sample = trials[trial][step]["editors"][name]
        assert sample == dict(kind="RCTUITextField", text=text, selection=selection,
                              focused=focused, marked=marked), (trial, step, sample)

    def public(trial, step, *expected):
        events = trials[trial][step]["events"]
        actual = [(e["event"], e["value"]["number"], e["value"]["reason"]) for e in events
                  if e["event"] in ("change", "commit")]
        assert actual == list(expected), (trial, step, actual)

    def payload(trial, step, name, **fields):
        values = [event["value"] for event in trials[trial][step]["events"] if event["event"] == name]
        assert any(all(value.get(key) == wanted for key, wanted in fields.items()) for value in values), (
            trial, step, name, fields, values
        )

    for step, text, caret in (
        ("unicode-minus", "−", 1), ("fullwidth-plus", "＋", 1),
        ("fullwidth-digit", "＋１", 2), ("permille", "＋１‰", 3),
    ):
        editor("percent", step, text, [caret, caret])
        events = trials["percent"][step]["events"]
        assert not any(e["event"] == "onKeyPress" for e in events), (step, events)
    public("percent", "unicode-minus")
    public("percent", "fullwidth-plus")
    public("percent", "fullwidth-digit", ("change", 0.01, "input-change"))
    public("percent", "permille", ("change", 0.001, "input-change"))
    public("percent", "blur-permille", ("commit", 0.001, "input-blur"))
    editor("percent", "ascii-percent", "1%", [2, 2])
    payload("percent", "ascii-percent", "onKeyPress", key="%")

    editor("decimal-scale", "middle", "12", [1, 1])
    for step, attempted in (("rejected-percent", "1%2"), ("rejected-permille", "1‰2")):
        editor("decimal-scale", step, "12", [1, 1])
        payload("decimal-scale", step, "onChange", text=attempted)
        public("decimal-scale", step)
    payload("decimal-scale", "rejected-percent", "onKeyPress", key="%")
    editor("decimal-scale", "middle-digit", "192", [2, 2])
    public("decimal-scale", "middle-digit", ("change", 192, "input-change"))
    public("decimal-scale", "blur", ("commit", 192, "input-blur"))

    for name, negative in (
        ("accounting-negative", True), ("accounting-out-of-range", True),
        ("accounting-nonnegative", False), ("currency-standard", False),
    ):
        for step, character in (("open", "("), ("close", ")")):
            payload(name, step, "onKeyPress", key=character)
        editor(name, "open", "(" if negative else "", [1, 1] if negative else [0, 0])
        public(name, "open")
        editor(name, "digit", "(5" if negative else "5", [2, 2] if negative else [1, 1])
        public(name, "digit", ("change", -5 if negative else 5, "input-change"))
        editor(name, "close", "(5)" if negative else "5", [3, 3] if negative else [1, 1])
        public(name, "close", *([("change", -5, "input-change")] if negative else []))
        canonical = "($5.00)" if negative else "$5.00"
        editor(name, "blur", canonical, [len(canonical)] * 2, focused=False)
        public(name, "blur", ("commit", -5 if negative else 5, "input-blur"))

    for step, text, caret, value in (
        ("comma", "1,", 2, 1), ("first-group", "1.,", 2, 1),
        ("second-group", "1..,", 3, 1), ("fraction", "1..,2", 5, 1.2),
    ):
        editor("german", step, text, [caret, caret])
        public("german", step, ("change", value, "input-change"))
    editor("german", "repeated-comma", "1,", [2, 2])
    payload("german", "repeated-comma", "onKeyPress", key=",")
    payload("german", "repeated-comma", "onChange", text="1,,")
    public("german", "repeated-comma")
    editor("german", "blur", "1,2", [3, 3], focused=False)
    public("german", "blur", ("commit", 1.2, "input-blur"))

    editor("polish", "group-space", "1 ", [2, 2])
    payload("polish", "group-space", "onKeyPress", key=" ")
    editor("polish", "group-digits", "1 234", [5, 5])
    public("polish", "group-digits", *[("change", value, "input-change") for value in (12, 123, 1234)])
    editor("polish", "blur", "1234", [4, 4], focused=False)
    public("polish", "blur", ("commit", 1234, "input-blur"))

    editor("nan", "focus", "NaN", [3, 3])
    editor("nan", "blur", "NaN", [3, 3], focused=False)
    payload("nan", "blur", "onBlur", editor="number", text="NaN")
    public("nan", "focus")
    public("nan", "blur")

    if "unkeyed-dash" not in trials.get("sign-replace-all", {}):
        return
    editor("sign-repeat", "end", "-5", [2, 2])
    editor("sign-repeat", "rejected-sign", "-5", [2, 2])
    payload("sign-repeat", "rejected-sign", "onChange", text="-5-")
    public("sign-repeat", "rejected-sign")
    editor("sign-repeat", "middle", "-5", [1, 1])
    editor("sign-repeat", "rejected-middle-sign", "-5", [1, 1])
    payload("sign-repeat", "rejected-middle-sign", "onKeyPress", key="-")
    payload("sign-repeat", "rejected-middle-sign", "onChange", text="—5", selection={"start": 1, "end": 1})
    public("sign-repeat", "rejected-middle-sign")
    editor("sign-repeat", "ordinary-digit", "-85", [2, 2])
    public("sign-repeat", "ordinary-digit", ("change", -10, "input-change"))

    editor("sign-replace", "selected-sign", "-5", [0, 1])
    editor("sign-replace", "replacement-sign", "-5", [1, 1])
    payload("sign-replace", "replacement-sign", "onKeyPress", key="-")
    public("sign-replace", "replacement-sign", ("change", -5, "input-change"))
    editor("sign-replace", "ordinary-digit", "-85", [2, 2])

    editor("sign-replace-all", "selected-value", "-5", [0, 2])
    editor("sign-replace-all", "replacement-sign", "-", [1, 1])
    public("sign-replace-all", "replacement-sign")
    editor("sign-replace-all", "typed-negative", "-7", [2, 2])
    public("sign-replace-all", "typed-negative", ("change", -7, "input-change"))
    public("sign-replace-all", "blur", ("commit", -7, "input-blur"))
    editor("sign-replace-all", "unkeyed-dash", "—5", [2, 2])
    public("sign-replace-all", "unkeyed-dash", ("change", -5, "input-change"))
    assert trials["sign-replace-all"]["unkeyed-dash"]["action"]["uikit"] == "insert"

    editor("focus-selection", "outside-digit", "8", [1, 1], name="outside")
    untouched = trials["focus-selection"]["outside-digit"]["editors"]["number"]
    assert not untouched["focused"] and untouched["text"] == "100"
    public("focus-selection", "outside-digit")
    editor("focus-selection", "focus-with-stock-selection", "100", [0, 3])
    editor("focus-selection", "focus-with-stock-selection", "8", [1, 1], focused=False, name="outside")
    public("focus-selection", "focus-with-stock-selection")
    editor("focus-selection", "replace-selected-value", "7", [1, 1])
    public("focus-selection", "replace-selected-value", ("change", 7, "input-change"))
    public("focus-selection", "blur", ("commit", 7, "input-blur"))

    for step, text, marked, number in (
        ("marked-valid", "１", [0, 1], 1),
        ("extended-mark", "１２", [0, 2], 12),
        ("committed-mark", "１２", None, 12),
    ):
        editor("mark-number", step, text, [len(text)] * 2, marked=marked)
        immediate = trials["mark-number"][step]["immediate"]["number"]
        assert immediate["text"] == text and immediate["marked"] == marked
        public("mark-number", step, ("change", number, "input-change"))
    marked_invalid = trials["mark-number"]["marked-invalid"]["immediate"]["number"]
    assert marked_invalid["text"] == "１２a" and marked_invalid["marked"] == [2, 3]
    editor("mark-number", "marked-invalid", "１２", [2, 2])
    public("mark-number", "marked-invalid")
    editor("mark-number", "delete-invalid-mark", "１", [1, 1])
    payload("mark-number", "delete-invalid-mark", "onKeyPress", key="Backspace")
    public("mark-number", "delete-invalid-mark", ("change", 1, "input-change"))
    public("mark-number", "blur", ("commit", 13, "input-blur"))

    for step, text, marked in (
        ("raw-ascii", "%(-", None), ("raw-permille", "%(-‰", None),
        ("raw-mark", "%(-‰a", [4, 5]), ("raw-delete-mark", "%(-‰", None),
    ):
        editor("raw-control", step, text, [len(text)] * 2, marked=marked, name="outside")
        editor("raw-control", step, "", [0, 0], focused=False)
        public("raw-control", step)

    editor("decimal-bulk", "bulk-scaled-insert", "25%", [3, 3])
    assert trials["decimal-bulk"]["bulk-scaled-insert"]["action"]["uikit"] == "insert"
    public("decimal-bulk", "bulk-scaled-insert", ("change", 0.25, "input-change"))
    editor("decimal-bulk", "blur", "0.25", [4, 4], focused=False)
    public("decimal-bulk", "blur", ("commit", 0.25, "input-blur"))

    editor("english-space", "group-space", "1", [1, 1])
    payload("english-space", "group-space", "onKeyPress", key=" ")
    public("english-space", "group-space", ("change", 1, "input-change"))
    editor("english-space", "ordinary-digits", "1234", [4, 4])
    public("english-space", "blur", ("commit", 1234, "input-blur"))


def main(baseline_path, repaired_path, inventory=None):
    baseline, repaired = read(baseline_path), read(repaired_path)
    for receipt in (baseline, repaired):
        verify_receipt(receipt)

    assert baseline["retainedSha256"] == repaired["retainedSha256"]
    before, after = (r["identity"]["packages"] for r in (baseline, repaired))
    assert before["react"]["archiveSha256"] != after["react"]["archiveSha256"]
    assert before["utils"]["archiveSha256"] == after["utils"]["archiveSha256"]
    assert baseline["identity"]["fixtureSha256"] == repaired["identity"]["fixtureSha256"]

    prior, current = (
        {r["name"]: {s["step"]: s for s in r["steps"]} for r in receipt["trials"]}
        for receipt in (baseline, repaired)
    )
    for run in (prior, current):
        compare_callbacks(run)
    trials = {**prior, **current}
    assert len(trials) == 17
    assert "unkeyed-dash" in current["sign-replace-all"]
    verify_mapping(read(HERE / "cases.json"), trials, inventory)
    check_editing(trials)
    bad = prior["sign-repeat"]["rejected-middle-sign"]
    assert bad["editors"]["number"]["text"] == "—5"
    assert [(e["value"]["number"], e["value"]["reason"]) for e in bad["events"]
            if e["event"] == "change"] == [(-5, "input-change")]
    good = current["sign-repeat"]["rejected-middle-sign"]
    for sample in (bad, good):
        key = next(e["value"] for e in sample["events"] if e["event"] == "onKeyPress")
        change = next(e["value"] for e in sample["events"] if e["event"] == "onChange")
        assert key["target"] == change["target"]
        assert key["eventCount"] + 1 == change["eventCount"]
    print("Verified 13 pinned rows, stock editor controls, callback identity and simulator restoration.")


if __name__ == "__main__":
    main(*(sys.argv[1:] or [HERE / "baseline.json", HERE / "repaired.json"]))
