"""Extract the layout, accessibility, registry and UIKit checkpoints from a completed replay."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess


SOURCE = "df5566ac8dc91b1a0f4d105ef3270132a008189f"
UPSTREAM = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
UPSTREAM_REPO = "repos/com/github/mui/base-ui"
UPSTREAM_FILE = "packages/react/src/utils/popups/focus/tabbable.test.ts"
DECLARATIONS = {
    224: "excludes descendants of display: none ancestors from the tab order",
    293: "keeps zero-size elements in the tab order",
    307: "keeps visuallyHidden elements in the tab order",
}
PHASES = ("visible", "hidden", "shown", "zero", "clipped", "editor-control")


def load(path):
    return json.loads(path.read_text())


def raw_accessibility(run, phase):
    snapshot = load(run / f"{phase}-ax-raw.json")
    nodes = snapshot.get("data", snapshot)["nodes"]
    assert any(node.get("identifier") == "phase-heading" and node.get("label") == f"Phase {phase}"
               for node in nodes), phase
    return [
        {key: node.get(key) for key in ("identifier", "label", "rect")}
        for node in nodes if node.get("identifier") in ("candidate", "raw-candidate", "sibling", "hidden-control")
    ]


def compact_trial(trial):
    phase = trial["phase"]
    if phase == "editor-control":
        return trial
    metrics = trial["focus"]["entered"]["views"]
    focus = {}
    for label, observation in trial["focus"].items():
        snapshot = {key: value for key, value in observation.items() if key != "views"}
        differences = {key: value for key, value in observation["views"].items() if value != metrics[key]}
        if differences:
            snapshot["changedViews"] = differences
        focus[label] = snapshot
    return {"phase": phase, "fabric": trial["fabric"], "axIdentifiers": trial["axIdentifiers"],
            "uiKitViewsOnEntry": metrics, "focus": focus}


def summarize(run):
    capture = load(run / "capture.json")
    source = (run / "source-revision.txt").read_text().strip()
    assert source == SOURCE
    upstream = subprocess.check_output(["git", "rev-parse", f"{source}:{UPSTREAM_REPO}"], text=True).strip()
    assert upstream == UPSTREAM
    original = subprocess.check_output(["git", "-C", UPSTREAM_REPO, "show", f"{upstream}:{UPSTREAM_FILE}"])
    lines = original.decode().splitlines()
    for line, title in DECLARATIONS.items():
        assert f"'{title}'" in lines[line - 1], line

    def settings(stage):
        return load(run / f"settings-fka-{stage}.json")["data"]["nodes"]

    switches = {
        status: next(row["value"] for row in settings(status)
                     if row.get("identifier") == "FKAEnabledSwitch" and "value" in row)
        for status in ("before", "after")
    }
    labels = {node.get("label") or "" for node in settings("after")}
    commands = sorted({label.strip() for label in labels if "To move " in label})
    assert switches == {"before": "0", "after": "1"}
    assert commands == ["To move backward: ⇧ ⇥", "To move forward: ⇥"]

    restored = capture["restored"]
    settings_restored = load(run / "settings-restoration.json")
    assert restored == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
    assert settings_restored["power"] == "Shutdown"
    assert settings_restored["preferences"] == load(run / "settings-original/hashes.json")
    assert not (run / "runtime-errors.jsonl").read_text().strip()
    hid_commands = (run / "hid.log").read_text().splitlines().count("Success of hid")
    assert hid_commands == 2 * (len(PHASES) - 1) + 1
    trace = load(run / "trace.json")
    public_focus_callbacks = [row for row in trace if row["event"] in ("focus", "blur")]
    passing = [assertion["title"] for suite in load(run / "jest.json")["testResults"]
               for assertion in suite["assertionResults"] if assertion["status"] == "passed"]
    assert set(passing) == set(DECLARATIONS.values())
    assert tuple(tr["phase"] for tr in capture["trials"]) == PHASES
    return {
        "sourceCommit": source,
        "upstream": {"revision": upstream, "file": UPSTREAM_FILE,
                     "fileSha256": hashlib.sha256(original).hexdigest(), "declarations": DECLARATIONS},
        "device": capture["device"],
        "identity": capture["identity"],
        "fullKeyboardAccess": {"switch": switches, "commands": commands, "hidHoldMs": 140,
                               "hidCommandsCompleted": hid_commands},
        "rendererPassed": passing,
        "trials": [compact_trial(trial) for trial in capture["trials"]],
        "rawAccessibilityControls": {phase: raw_accessibility(run, phase) for phase in ("zero", "clipped")},
        "publicFocusCallbacks": public_focus_callbacks,
        "restoration": {"app": restored, "settings": settings_restored,
                        "retainedAppFileSha256": capture["retainedSha256"]},
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=Path)
    args = parser.parse_args()
    print(json.dumps(summarize(args.run), ensure_ascii=False, indent=2))
