"""Verify native focus and hit identity independently from the AX visibility control."""

import argparse
import hashlib
import json
from pathlib import Path
import runpy
import subprocess
import tarfile

HERE = Path(__file__).resolve().parent
SOURCE = "de4615c41b9eba684374c7a1abc0bb0549f6d43a"
UPSTREAM = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
REPO = "repos/com/github/mui/base-ui"
TEST = "packages/react/src/combobox/root/ComboboxRoot.test.tsx"
LINE = 1343
TITLE = "hides the trigger when popup is open with input outside the popup"


def load(path):
    return json.loads(path.read_text())


def package_modules(run, package):
    path, = (run / "archives").glob(f"rnbase-ui-{package}-*.tgz")
    with tarfile.open(path) as archive:
        return {file.name: archive.extractfile(file).read() for file in archive if file.isfile()}


def renderer(run, exposed):
    result = load(run / "jest.json")
    case, = [case for suite in result["testResults"] for case in suite["assertionResults"]
             if case["title"] == TITLE]
    assert case["status"] == ("failed" if exposed else "passed")
    if exposed:
        source = HERE.parents[1] / "native-conformance/combobox-external-editor-a11y.native.test.tsx"
        failure_line, = [i for i, line in enumerate(source.read_text().splitlines(), 1)
                         if "expect(isHiddenFromAccessibility(hiddenTrigger)).toBe(true)" in line]
        message = case["failureMessages"][0]
        assert f"{source.name}:{failure_line}:" in message
        assert "Expected: true\nReceived: false" in message
    return {"title": case["fullName"], "status": case["status"]}


def receipt(run, exposed=False):
    capture = load(run / "capture.json")
    settings = load(run / "system-restoration.json")
    assert capture["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
    assert settings["power"] == "Shutdown" and len(settings["matchingPreferences"]) == 8
    assert not (run / "runtime-errors.jsonl").read_text().strip()
    steps = {trial["checkpoint"]: trial for trial in capture["trials"]}
    assert list(steps) == [
        "closed-initial", "open-editor-press", "filtered", "after-Escape", "closed-by-option",
        "open-for-outside", "closed-by-outside", "open-for-trigger", "after-open-trigger-touch",
        "after-restored-trigger-touch", "closed-final",
    ]
    views = {name: trial["uiKit"]["views"] for name, trial in steps.items()}
    opening = {"open-editor-press", "filtered", "after-Escape", "open-for-outside",
               "open-for-trigger", "after-restored-trigger-touch"}
    identity = steps["closed-initial"]["uiKit"]["views"]["trigger"]
    text_field = steps["closed-initial"]["uiKit"]["views"]["text-field"]
    for name, step in steps.items():
        owned = views[name]
        ax = {node["identifier"] for node in step["ax"]}
        assert {"input", "outside"} <= ax
        editor_ax = next(node for node in step["ax"] if node["identifier"] == "input")
        assert bool(editor_ax.get("focused")) is (name != "closed-initial")
        assert ({"list", "apple"} <= ax) is (name in opening)
        assert ("banana" in ax) is (name in opening and name not in {"filtered", "after-Escape"})
        assert ("trigger" in ax) is (exposed or name not in opening), name
        trigger = owned["trigger"]
        assert (trigger["address"], trigger["tag"], trigger["frame"]) == (
            identity["address"], identity["tag"], identity["frame"]
        )
        assert (owned["text-field"]["address"], owned["text-field"]["tag"]) == (
            text_field["address"], text_field["tag"]
        )
        assert bool(trigger["accessibilityHiddenInAncestry"]) is (name in opening and not exposed)
        assert trigger["hits"]["right"]["owner"] == "trigger" and trigger["userInteractionEnabled"]
        assert (trigger["hits"]["center"]["owner"] == "trigger") is (name not in opening)
        assert owned["outside"]["hits"]["center"]["owner"] == "outside"
        assert owned["input"]["hits"]["center"]["owner"] == "input"
        if name in opening:
            assert owned["apple"]["hits"]["center"]["owner"] == "apple"
            assert owned["list"]["hits"]["center"]["owner"] in {"apple", "banana", "list"}
        if "banana" in ax:
            assert owned["banana"]["hits"]["center"]["owner"] == "banana"
        assert step["uiKit"]["firstResponder"] == (None if name == "closed-initial" else "input")
    assert views["filtered"]["text-field"]["text"] == views["after-Escape"]["text-field"]["text"] == "ap"
    assert views["closed-by-option"]["text-field"]["text"] == "Apple"
    actions = load(run / "actions.json")
    assert [(a["key"], a["usage"]) for a in actions if "key" in a] == [("a", 4), ("p", 19), ("Escape", 41)]
    trace = load(run / "trace.json")
    assert [(e["value"], e["reason"]) for e in trace if e["event"] == "open"] == [
        (True, "input-press"), (False, "item-press"), (True, "input-press"), (False, "outside-press"),
        (True, "input-press"), (False, "trigger-press"), (True, "trigger-press"), (False, "outside-press"),
    ]
    touches = [event for event in trace if event["event"] == "touch"]
    taps = [action for action in actions if "tap" in action]
    assert len(taps) == len(touches) == 8
    for tap, touch in zip(taps, touches, strict=True):
        assert tap["tap"] == tap["expectedHit"]["owner"] == touch["owner"]
        assert tap["point"] == [touch["pageX"], touch["pageY"]]
        if tap["tap"] == "trigger":
            assert touch["target"] == tap["expectedHit"]["tag"]
    assert sum(e["event"] == "outside-press" for e in trace) == 2
    return {"device": capture["device"], "identity": capture["identity"], "renderer": renderer(run, exposed),
            "trials": capture["trials"], "actions": actions, "trace": trace,
            "restoration": {"app": capture["restored"], "appFiles": capture["retainedSha256"], "settings": settings}}


def verify(base):
    assert (base / "source-revision.txt").read_text().strip() == SOURCE
    assert subprocess.check_output(["git", "rev-parse", f"{SOURCE}:{REPO}"], text=True).strip() == UPSTREAM
    original = subprocess.check_output(["git", "-C", REPO, "show", f"{UPSTREAM}:{TEST}"])
    assert f"'{TITLE}'" in original.decode().splitlines()[LINE - 1]
    baseline, exposed = base / "baseline", base / "exposed-trigger"
    old, new = (package_modules(run, "react") for run in (baseline, exposed))
    assert old.keys() == new.keys()
    changed, = [name for name in old if old[name] != new[name]]
    control = runpy.run_path(str(HERE / "make-visibility-control.py"))
    assert changed == control["MODULE"] and old[changed].replace(control["HIDE"], control["EXPOSE"]) == new[changed]
    assert package_modules(baseline, "utils") == package_modules(exposed, "utils")
    before, after = receipt(baseline), receipt(exposed, exposed=True)
    assert before["device"] == after["device"]
    assert before["restoration"]["appFiles"] == after["restoration"]["appFiles"]
    assert before["restoration"]["settings"]["matchingPreferences"] == after["restoration"]["settings"]["matchingPreferences"]
    assert before["identity"]["fixtureSha256"] == after["identity"]["fixtureSha256"]
    before_taps, after_taps = ([(a["tap"], a["point"]) for a in lane["actions"] if "tap" in a]
                               for lane in (before, after))
    assert before_taps == after_taps
    return {"sourceCommit": SOURCE, "original": {"revision": UPSTREAM, "file": TEST, "line": LINE, "title": TITLE,
                                                "sha256": hashlib.sha256(original).hexdigest()},
            "changedArchiveModule": changed, "baseline": before, "exposedTrigger": after}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=Path)
    args = parser.parse_args()
    print(json.dumps(verify(args.run), indent=2))
