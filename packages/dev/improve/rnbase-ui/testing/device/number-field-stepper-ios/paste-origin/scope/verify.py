"""Verify the provenance observations for stock and instrumented Fabric editors."""

import argparse
import hashlib
import json
from pathlib import Path
import subprocess

HERE = Path(__file__).resolve().parent


def sha(content):
    return hashlib.sha256(content).hexdigest()


def verify_upstream(checkout, upstream):
    source = subprocess.check_output(
        ["git", "-C", str(checkout), "show", f"{upstream['commit']}:{upstream['file']}"],
    )
    assert sha(source) == upstream["sha256"]
    lines = source.decode().splitlines()
    assert lines[2685].strip() == "it.each(["
    assert lines[2686:2690] == [
        f"      ['{name}', '{text}', 123]," for name, text in upstream["cases"].items()
    ]
    assert [lines[line - 1].strip() for line in upstream["assertions"]] == [
        "expect(input).toHaveValue(text);",
        "expect(onValueChange.mock.lastCall?.[0]).toBe(value);",
        "expect(onValueChange.mock.lastCall?.[1].reason).toBe(REASONS.inputPaste);",
    ]


def editor(trial, stage, text, start, end, focused=True):
    assert trial["snapshots"][stage] == [text, start, end, focused]


def phases(trial, stage="pasted"):
    latest = []
    for snapshot in trial["snapshots"]:
        latest = trial["traces"].get(snapshot, latest)
        if snapshot == stage:
            return latest
    raise AssertionError(stage)


def edits(trial, field="number"):
    return [entry for entry in trial["edits"] if entry["field"] == field]


def verify(data):
    identity = data["identity"]
    original = json.loads((HERE.parent / "observations.json").read_text())["stock"]
    assert identity["sourceCommit"] == original["sourceCommit"]
    assert identity["upstream"]["declaration"] == 2686
    assert identity["upstream"]["assertions"] == [2700, 2701, 2702]
    assert identity["probeSourceSha256"] == sha((HERE / "Probe.mm").read_bytes())
    assert identity["fixtureSha256"] == sha((HERE / "App.jsx.template").read_bytes())
    bootstrap = HERE.parents[2] / "otp-marked-delete-ios/module-enabled/index.js.template"
    assert identity["bootstrapSha256"] == sha(bootstrap.read_bytes())
    for name, package in identity["packages"].items():
        assert package["archiveSha256"] == original["packages"][name]["archiveSha256"]
        assert package["verifiedRegularFiles"] == original["packages"][name]["verifiedRegularFiles"]
        assert package["metroMatchedNativeModules"] > 0
    assert identity["packages"]["react"]["publicNativeExports"]["@rnbase-ui/react/number-field"] == (
        "dist/native/@exports/number-field/index.js"
    )
    for name in ("Info.plist", "HelloWorld", "HelloWorld.debug.dylib"):
        assert identity["shellSha256"][name] == original["restoredSha256"][name]

    trials = {(trial["mode"], trial["name"]): trial for trial in data["trials"]}
    assert len(trials) == len(data["trials"]) == 24
    assert len({trial["tag"] for trial in trials.values()}) == len(trials)
    for trial in trials.values():
        assert trial["module"] and trial["fabric"] and trial["hermes"]
        assert trial["watching"] == (trial["mode"] != "stock")
        attachment = trial["attachment"]
        assert not attachment["defaultPerformer"]
        assert attachment["delegate"] == (trial["mode"] == "combine")
        assert attachment["kind"] == (
            "RnbasePasteProbe_RCTUITextField" if trial["watching"] else "RCTUITextField"
        )
        assert trial["outside"]["kind"] == "RCTUITextField" and not trial["outside"]["delegate"]
        assert all(
            detach["kind"] == "RCTUITextField" and not detach["delegate"]
            for detach in trial["detach"]
        )
        assert all(edit["target"] == trial["tag"] for edit in edits(trial))
        assert all(edit["origin"] is None for edit in edits(trial, "outside"))

    numerals = {"Persian": "۱۲۳", "Arabic-Indic": "١٢٣", "fullwidth": "１２３", "Han": "一二三"}
    assert identity["upstream"]["cases"] == numerals
    for mode in ("stock", "combine"):
        for name, text in numerals.items():
            trial = trials[mode, name]
            editor(trial, "before", "0", 0, 1)
            editor(trial, "pasted", text, 3, 3)
            editor(trial, "blurred", "123", 3, 3, focused=False)
            assert [(entry["text"], entry["eventCount"]) for entry in edits(trial)] == [(text, 1)]
            assert trial["callbacks"] == [[123, "input-change"]]
            if mode == "combine":
                assert phases(trial) == ["paste-enter", "transform", "paste-exit", "combine", "expire", "change"]
                assert edits(trial)[0]["origin"] == dict(action=0, providers=0, combine=0, cached=True)

    accepted = trials["bracket", "fullwidth"]
    rejected = trials["bracket", "at-limit"]
    assert phases(accepted) == ["paste-enter", "paste-exit", "change"]
    assert phases(rejected) == ["paste-enter", "paste-exit"]
    assert phases(rejected, "typed") == phases(accepted)
    editor(accepted, "pasted", "１２３", 3, 3)
    editor(rejected, "pasted", "0", 1, 1)
    editor(rejected, "typed", "4", 1, 1)
    expected = {"action": 0, "providers": 0, "combine": 0, "cached": True}
    assert edits(accepted)[0]["origin"] == edits(rejected)[0]["origin"] == expected
    assert rejected["callbacks"] == [[4, "input-change"]]

    for name in ("at-limit", "empty"):
        trial = trials["combine", name]
        editor(trial, "before", "0", 1, 1)
        editor(trial, "pasted", "0", 1, 1)
        editor(trial, "typed", "4", 1, 1)
        assert phases(trial) == ["paste-enter", "transform", "paste-exit", "combine", "expire"]
        assert phases(trial, "typed") == phases(trial) + ["change"]
        assert [(entry["text"], entry["origin"]) for entry in edits(trial)] == [("4", expected)]
        assert trial["callbacks"] == [[4, "input-change"]]

    stock_empty = trials["stock", "empty"]
    editor(stock_empty, "pasted", "0", 1, 1)
    assert [entry["text"] for entry in edits(stock_empty)] == ["0 ", "4"]
    assert stock_empty["callbacks"] == [[4, "input-change"]]
    empty_board = trials["combine", "empty-board"]
    assert phases(empty_board) == []
    assert phases(empty_board, "typed") == ["change"]
    assert [entry["text"] for entry in edits(empty_board)] == ["4"]
    assert edits(empty_board)[0]["origin"] == dict(expected, cached=False)

    for mode in ("bracket", "combine"):
        changed = trials[mode, "changed-source"]
        assert [edit["text"] for edit in edits(changed)] == ["7", "4", "8"]
        assert [edit["origin"]["cached"] for edit in edits(changed)] == [True, False, True]
        assert changed["callbacks"] == [[7, "input-change"], [4, "input-change"], [8, "input-change"]]
        editor(changed, "second-paste", "8", 1, 1)

    same = trials["combine", "same"]
    assert [entry["text"] for entry in edits(same)] == ["0", "4"]
    assert [entry["origin"]["cached"] for entry in edits(same)] == [True, False]
    typed = trials["combine", "bulk-type"]
    assert phases(typed) == ["change"]
    assert [entry["text"] for entry in edits(typed)] == ["１２３"]
    assert edits(typed)[0]["origin"] == dict(expected, cached=False)
    assert typed["callbacks"] == [[123, "input-change"]]
    assert trials["combine", "invalid"]["callbacks"] == [[4, "input-change"]]

    cleanup = trials["combine", "cleanup"]
    first, second = edits(cleanup)
    assert first["text"] == "7" and first["origin"] is not None
    assert second["text"] == "8" and second["origin"] is None
    assert cleanup["detach"][0]["detached"] and not cleanup["detach"][1]["detached"]
    assert [entry["text"] for entry in edits(cleanup, "outside")] == ["１２３"]
    assert cleanup["outside"]["snapshot"] == ["１２３", 3, 3, True]

    menu = trials["combine", "menu"]
    ordinary_key, = edits(trials["combine", "at-limit"])
    menu_paste, provider_paste = edits(menu)
    for key in ("text", "origin", "eventCount"):
        assert menu_paste[key] == ordinary_key[key]
    assert phases(menu) == phases(trials["combine", "at-limit"], "typed")
    editor(menu, "before", "0", 0, 1)
    editor(menu, "pasted", "4", 1, 1)
    editor(menu, "provider", "8", 1, 1)
    assert phases(menu, "provider") == phases(menu) + [
        "providers-enter", "transform", "providers-exit", "combine", "expire", "change",
    ]
    assert provider_paste["origin"] == dict(expected, cached=False)
    assert menu["callbacks"] == [[4, "input-change"], [8, "input-change"]]


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--upstream", type=Path)
    parser.add_argument("--archives", type=Path)
    args = parser.parse_args()
    data = json.loads((HERE / "observations.json").read_text())
    verify(data)
    if args.upstream:
        verify_upstream(args.upstream, data["identity"]["upstream"])
    if args.archives:
        for name, package in data["identity"]["packages"].items():
            archive, = args.archives.glob(f"rnbase-ui-{name}-*.tgz")
            assert sha(archive.read_bytes()) == package["archiveSha256"]
    print("Verified the pinned paste rows, scoped UIKit action timing, edit controls and package identities.")
