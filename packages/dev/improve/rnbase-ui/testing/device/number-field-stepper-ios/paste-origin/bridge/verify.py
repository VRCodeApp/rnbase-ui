"""Check public NumberField events against the retained UIKit replay."""

from pathlib import Path
import hashlib
import json
import sys

BASE = "4ea0cb049807777649f389bc48b404e672ae028d"
UPSTREAM = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
SCRIPTS = {
    "Persian": "۱۲۳",
    "Arabic-Indic": "١٢٣",
    "fullwidth": "１２３",
    "Han": "一二三",
}


def read(path):
    return json.loads(path.read_text())


def check(run):
    capture = read(run / "capture.json")
    records = read(run / "events.json")
    system = read(run / "system-restoration.json")
    assert capture["restored"]["fileHashesMatch"] and capture["restored"]["power"] == system["power"] == "Shutdown"
    assert (run / "pasteboard-restored.txt").is_file()
    runtimes = [entry["value"] for entry in records if entry["event"] == "ready"]
    assert [runtime["module"] for runtime in runtimes] == [False, True]
    trials = {row["case"]: row for row in capture["trials"] if row["steps"]}
    assert set(trials) == {
        "old-app", *SCRIPTS, "limit", "clipped", "identical",
        "veto", "consumer-veto", "toggle",
    }

    def step(case, action):
        row = trials[case]
        index = next(i for i, step in enumerate(row["steps"]) if step["action"] == action)
        data = row["steps"][index]
        start = row["steps"][index - 1]["eventCount"] if index else row["fromEvent"]
        return data["views"], records[start:data["eventCount"]]

    def events(case, action, kind):
        return [row["value"] for row in step(case, action)[1] if row["event"] == kind]

    def change(case, action, number, reason, field="a", canceled=False):
        observed, = events(case, action, "change")
        assert (observed["name"], observed["value"], observed["reason"], observed["canceled"]) == (
            field, number, reason, canceled,
        ), (case, action, observed)
        if reason in ("input-paste", "input-change"):
            edit, = events(case, action, "edit")
            assert (edit["name"], edit["target"], edit["eventCount"]) == (
                field, observed["target"], observed["eventCount"],
            )

    def text(case, action, expected, field="a"):
        assert step(case, action)[0]["number-" + field]["value"] == expected, (case, action)

    def commit(case, expected):
        result, = events(case, "blur", "commit")
        assert result["value"] == expected and result["reason"] == "input-blur", (case, result)

    change("old-app", "paste", 123, "input-change")
    for case, digits in SCRIPTS.items():
        change(case, "paste", 123, "input-paste")
        text(case, "paste", digits)
        text(case, "blur", "123")
        assert not events(case, "paste", "commit")
        commit(case, 123)

    assert not events("limit", "rejected-limit", "edit")
    assert not events("limit", "rejected-limit", "change")
    text("limit", "rejected-limit", "0")
    change("limit", "ordinary-4", 4, "input-change")
    commit("limit", 4)
    change("clipped", "clipped", 12, "input-paste")
    text("clipped", "clipped", "１２")
    commit("clipped", 12)

    change("identical", "clipboard-4", 4, "input-paste")
    change("identical", "typed-4-same-clipboard", 4, "input-change", "b")
    change("identical", "clipboard-fullwidth", 123, "input-paste")
    change("identical", "programmatic-insert-same-clipboard", 123, "input-change", "b")
    change("identical", "independent-b-paste", 8, "input-paste", "b")
    assert not events("identical", "programmatic-value", "change")
    assert step("identical", "programmatic-value")[0]["numeric-b"]["label"] == "Numeric B 123"
    outside, = events("identical", "unregistered-stock-paste", "edit")
    assert outside["name"] == "outside" and outside["text"] == "１２３"
    assert all(event["reason"] != "input-paste"
               for event in events("identical", "unregistered-stock-paste", "change"))

    change("veto", "vetoed", 123, "input-paste", canceled=True)
    assert step("veto", "vetoed")[0]["numeric-a"]["label"] == "Numeric A 0"
    assert not events("veto", "vetoed", "commit")
    change("veto", "ordinary-4", 4, "input-change")
    commit("veto", 4)
    assert not events("consumer-veto", "vetoed", "change")
    assert not events("consumer-veto", "vetoed", "commit")
    change("consumer-veto", "ordinary-4", 4, "input-change")
    commit("consumer-veto", 4)

    change("toggle", "opted-in", 7, "input-paste")
    change("toggle", "opted-out", 8, "input-change")
    change("toggle", "opted-in-again", 9, "input-paste")
    assert len({events("toggle", label, "change")[0]["target"]
               for label in ("opted-in", "opted-out", "opted-in-again")}) == 1
    identity = capture.get("identity")
    if identity is None:
        identity = read(run / "dynamic-bundle-identity.json")
        assert identity["runtime"] == runtimes[-1]
    return {
        "base": BASE,
        "upstream": {"revision": UPSTREAM, "file": "src/number-field/root/NumberFieldRoot.test.tsx",
                     "line": 2686, "title": "<NumberField /> › integration: exotic inputs and IME › pastes %s numerals through the input contract"},
        "capture": capture,
        "bundleIdentity": identity,
        "bundleIdentitySource": "during-capture" if "identity" in capture else "unchanged-staging-after-capture",
        "events": records,
        "systemRestoration": system,
        "clipboardItemsRestored": True,
        "packedLoadSha256": hashlib.sha256((run / "packed-paste.dylib").read_bytes()).hexdigest(),
    }


if __name__ == "__main__":
    print(json.dumps(check(Path(sys.argv[1])), ensure_ascii=False, indent=2))
