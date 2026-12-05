"""Verify the preserved Fabric timelines and the one-module lost-trigger rollback."""

import argparse
import hashlib
import json
from pathlib import Path
import runpy
import subprocess
import tarfile

HERE = Path(__file__).resolve().parent
SOURCE = "28b7254efe412540a23bf575cc8abb250e6f6773"
PACK_SOURCE = "d984fbd7c2d438bb465caa87d25fa98245e386f4"
UPSTREAM = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
SUBMODULE = "repos/com/github/mui/base-ui"
TITLE = "keeps a default-open root open while a detached trigger migrates after the initial commit"
ORIGINALS = {
    "packages/react/src/preview-card/root/PreviewCardRoot.detached-triggers.test.tsx": 169,
    "packages/react/src/tooltip/root/TooltipRoot.detached-triggers.test.tsx": 342,
}
FAMILIES = {"preview-card": "Link", "tooltip": "Button"}
SCENARIOS = ("open", "closed", "missing", "remove")
LATER_SAMPLES = ("layout-microtask", "passive-microtask", "task-1", "frame", "task-2", "settled")


def load(file):
    return json.loads(file.read_text())


def sha(data):
    return hashlib.sha256(data).hexdigest()


def archive(run, package):
    path, = (run / "archives").glob(f"rnbase-ui-{package}-*.tgz")
    with tarfile.open(path) as source:
        files = {entry.name: source.extractfile(entry).read() for entry in source if entry.isfile()}
    return sha(path.read_bytes()), files


def originals(run):
    assert (run / "source.txt").read_text().strip() == SOURCE
    assert (run / "pack-source.txt").read_text().strip() == PACK_SOURCE
    subprocess.run(["git", "diff", "--exit-code", PACK_SOURCE, SOURCE, "--", ".",
                    ":(exclude)packages/dev/improve/rnbase-ui/testing/**"], check=True)
    pinned = subprocess.check_output(["git", "rev-parse", f"{SOURCE}:{SUBMODULE}"], text=True).strip()
    assert pinned == UPSTREAM
    result = {}
    for file, line in ORIGINALS.items():
        body = subprocess.check_output(["git", "-C", SUBMODULE, "show", f"{UPSTREAM}:{file}"])
        assert f"'{TITLE}'" in body.decode().splitlines()[line - 1]
        result[file] = {"line": line, "title": TITLE, "sourceSha256": sha(body)}
    return result


def verify_case(case, rollback):
    mode = case["mode"]
    family, scenario = mode.rsplit("-", 1)
    trace = case["trace"]
    end, = [i for i, row in enumerate(trace) if row["value"].get("point") == "settled"]
    timeline = trace[:end + 1]
    samples = [row["value"] for row in timeline if row["event"] == "sample"]
    by_point = {row["point"]: row for row in samples}
    later = [by_point[point] for point in LATER_SAMPLES]
    changes = [(row["value"]["open"], row["value"]["reason"])
               for row in timeline if row["event"] == "change"]
    final = case["settled"]
    ax = {item["identifier"]: item for item in case["settledAX"]}
    assert ax["mode"]["label"] == mode
    assert by_point["settled"] == final
    assert by_point["root-subtree-layout"]["trigger"] is None
    assert by_point["root-subtree-layout"]["handleOpen"] is (scenario != "closed")

    if scenario != "missing":
        points = [row["point"] for row in samples]
        assert points.count("trigger-ref") == 1 and "trigger-detach" not in points
        initial = by_point["trigger-ref"]
        mounted = initial["trigger"]
        assert points.index("root-subtree-layout") < points.index("trigger-ref") < points.index("scene-layout")
        assert mounted["connected"] and mounted["nativeTag"] is not None
        assert initial["triggerState"] == {"open": False} and initial["registeredToken"] is None
        assert by_point["scene-passive"]["registeredToken"] is None
        assert points[0] == "trigger-style" and samples[0]["storeToken"] != initial["storeToken"]
        for checkpoint in later:
            trigger = checkpoint["trigger"]
            assert (trigger["token"], trigger["nativeTag"]) == (mounted["token"], mounted["nativeTag"])
            assert trigger["connected"] and checkpoint["registeredToken"] == mounted["token"]
        assert final["trigger"]["bounds"] == [72, 300, 120, 42]
        assert ax["trigger"]["type"] == FAMILIES[family] and ax["trigger"]["hittable"]
    else:
        assert "trigger-ref" not in by_point and "trigger" not in ax
        assert all(row["trigger"] is None and row["registeredToken"] is None for row in later)

    if scenario in {"open", "remove"}:
        assert points.count("popup-ref") == 1 and "popup-detach" not in points
        popup = by_point["popup-ref"]["popup"]
        assert by_point["popup-ref"]["activeToken"] == mounted["token"]
        assert points.index("scene-passive") < points.index("popup-ref") < points.index("layout-microtask")
        for checkpoint in later:
            assert checkpoint["handleOpen"] and checkpoint["activeId"] == "trigger"
            assert checkpoint["activeToken"] == mounted["token"]
            assert checkpoint["triggerState"] == {"open": True} and checkpoint["popupState"]["open"]
            assert checkpoint["popup"]["connected"]
            assert (checkpoint["popup"]["token"], checkpoint["popup"]["nativeTag"]) == (popup["token"], popup["nativeTag"])
        assert ax["popup"]["hittable"] and final["popup"]["bounds"][2] > 0
        assert not changes and final["changes"] == 0
    elif scenario == "closed":
        assert all(not row["handleOpen"] and row["popup"] is None for row in later)
        assert final["triggerState"] == {"open": False}
        assert "popup-ref" not in by_point and "popup" not in ax
        assert not changes and final["changes"] == 0
    else:
        assert "popup" not in ax
        assert by_point["popup-ref"]["popupState"]["open"]
        assert all(row["activeToken"] is None for row in later)
        if rollback:
            assert changes == [(False, "none")] and final["changes"] == 1
            assert all(not row["handleOpen"] for row in later) and final["popup"] is None
        else:
            assert all(row["handleOpen"] and row["activeId"] == "trigger" for row in later)
            assert final["popup"]["connected"] and final["popupState"]["open"]
            assert final["popup"]["bounds"][:2] == [0, 0]
            assert not changes and final["changes"] == 0

    after_settled = [row for row in trace[end + 1:] if row["event"] == "change"]
    result = {"mode": mode, "settledAX": case["settledAX"], "timeline": timeline,
              "afterSettledChanges": after_settled}
    if scenario == "remove":
        removed = case["removed"]
        assert not removed["handleOpen"] and removed["trigger"] is None and removed["popup"] is None
        assert [row["value"]["reason"] for row in after_settled] == ["outside-press"]
        result.update(removed=removed, removedAX=case["removedAX"])
    return result


def lane(run, rollback, hashes):
    capture = load(run / "capture.json")
    settings = load(run / "system-restoration.json")
    renderer = load(run / "jest.json")
    assert capture["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
    assert settings["power"] == "Shutdown" and len(settings["matchingPreferences"]) == 8
    assert not (run / "runtime-errors.jsonl").read_text().strip()
    cases = capture["trials"]
    assert [case["mode"] for case in cases] == [
        f"{family}-{scenario}" for family in FAMILIES for scenario in SCENARIOS
    ]
    renderer_titles = [assertion["fullName"] for suite in renderer["testResults"]
                       for assertion in suite["assertionResults"] if assertion["status"] == "passed"]
    assert renderer["success"] and len(renderer_titles) == 2
    assert all(title.endswith(TITLE) for title in renderer_titles)
    identity = capture["identity"]
    assert identity["runtime"]["fabric"] and identity["runtime"]["hermes"]
    assert identity["fixtureSha256"] == sha((HERE / "App.jsx.template").read_bytes())
    assert {name: info["archiveSha256"] for name, info in identity["packages"].items()} == hashes
    return {"device": capture["device"], "identity": identity, "rendererPassed": renderer_titles,
            "cases": [verify_case(case, rollback) for case in cases],
            "restoration": {"app": capture["restored"], "appHashes": capture["retainedSha256"],
                            "settings": settings}}


def verify(run):
    declarations = originals(run)
    baseline, rollback = run / "baseline", run / "premature-loss"
    base_react, old = archive(baseline, "react")
    control_react, new = archive(rollback, "react")
    utils, base_utils = archive(baseline, "utils")
    control_utils, control_files = archive(rollback, "utils")
    assert utils == control_utils and base_utils == control_files and old.keys() == new.keys()
    changed, = [name for name in old if old[name] != new[name]]
    control = runpy.run_path(str(HERE / "make-lost-trigger-control.py"))
    guard = control["PENDING_GUARD"]
    assert changed == control["MODULE"] and old[changed].count(guard) == 1
    assert old[changed].replace(guard, control["PREMATURE_LOSS"]) == new[changed]
    published = lane(baseline, False, {"react": base_react, "utils": utils})
    fault = lane(rollback, True, {"react": control_react, "utils": utils})
    assert published["device"] == fault["device"]
    first_restore, second_restore = published["restoration"], fault["restoration"]
    assert first_restore["appHashes"] == second_restore["appHashes"]
    assert first_restore["settings"]["matchingPreferences"] == second_restore["settings"]["matchingPreferences"]
    return {"sourceCommit": SOURCE, "packSourceCommit": PACK_SOURCE,
            "upstream": {"revision": UPSTREAM, "declarations": declarations},
            "changedArchiveModule": changed, "baseline": published, "prematureLoss": fault}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=Path)
    args = parser.parse_args()
    print(json.dumps(verify(args.run), indent=2))
