"""Validate the replay receipt and stamp its original declarations."""

import argparse
import hashlib
import json
from pathlib import Path
import runpy
import subprocess

HERE = Path(__file__).resolve().parent
SOURCE = "227962234452546d3c917e72d94a6c1870d846c6"
UPSTREAM = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
SUBMODULE = "repos/com/github/mui/base-ui"
DECLARATIONS = {
    "packages/react/src/dialog/trigger/DialogTrigger.test.tsx": {
        35: "disables the dialog",
        59: "custom element",
    },
    "packages/react/src/popover/trigger/PopoverTrigger.test.tsx": {
        48: "disables the popover",
        71: "custom element",
    },
}


def read(path):
    return json.loads(path.read_text())


def summarize(run):
    source = (run / "source-revision.txt").read_text().strip()
    assert source == SOURCE
    assert subprocess.check_output(["git", "rev-parse", f"{source}:{SUBMODULE}"], text=True).strip() == UPSTREAM
    originals = {}
    for file, declarations in DECLARATIONS.items():
        original = subprocess.check_output(["git", "-C", SUBMODULE, "show", f"{UPSTREAM}:{file}"])
        lines = original.decode().splitlines()
        assert all(f"'{title}'" in lines[line - 1] for line, title in declarations.items())
        originals[file] = {"sha256": hashlib.sha256(original).hexdigest(),
                           "suite": "prop: disabled", "declarations": declarations}

    capture = read(run / "capture.json")
    settings = read(run / "system-restoration.json")
    assert capture["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
    assert settings["power"] == "Shutdown" and len(settings["matchingPreferences"]) == 8
    assert not (run / "runtime-errors.jsonl").read_text().strip()
    fixture = runpy.run_path(str(HERE / "capture.py"))
    cases = fixture["CASES"]
    trials = capture["trials"]
    assert tuple(trial["mode"] for trial in trials) == cases
    expected_actions = ("touch-before", "type-a", "Tab", "type-b", "touch-after", "Shift-Tab", "type-c")
    for trial in trials:
        keyboard = trial["keyboard"]
        assert tuple(step["action"] for step in keyboard) == expected_actions
        if trial["mode"] != "editor-control":
            assert trial["tapPoint"] and trial["beforeTap"]["uiKit"]["items"]["trigger"]
            for capture_key, raw_key in (("beforeTap", "before"), ("afterTap", "after"), ("afterClose", "closed")):
                if capture_key in trial:
                    raw_ax = read(run / f"{trial['mode']}-{raw_key}-ax.json")
                    trial[capture_key]["ax"] = fixture["accessibility_signals"](raw_ax)
    hid_count = (run / "hid.log").read_text().splitlines().count("Success of hid")
    assert hid_count == 5 * len(cases)
    return {
        "sourceCommit": source,
        "upstream": {"revision": UPSTREAM, "originals": originals},
        "device": capture["device"],
        "identity": capture["identity"],
        "passiveProbeSourceSha256": hashlib.sha256((HERE / "probe.m").read_bytes()).hexdigest(),
        "simulatorHid": {"holdMs": 100, "completed": hid_count},
        "trials": trials,
        "restoration": {"app": capture["restored"], "appFileHashes": capture["retainedSha256"],
                        "settings": settings},
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=Path)
    args = parser.parse_args()
    print(json.dumps(summarize(args.run), ensure_ascii=False, indent=2))
