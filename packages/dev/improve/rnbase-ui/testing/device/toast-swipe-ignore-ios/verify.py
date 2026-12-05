"""Check physical contacts, their UIKit motion and the package delta."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import runpy
import subprocess
import tarfile

HERE = Path(__file__).resolve().parent
SOURCE = "57c9080b147d83aa9c36354deaf47ed3278d1edf"
UPSTREAM = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
SUBMODULE = "repos/com/github/mui/base-ui"
FILE = "packages/react/src/toast/root/ToastRoot.test.tsx"
LINE = 1454
TITLE = "does not start swiping from elements with the data-base-ui-swipe-ignore attribute"
NATIVE_DELTA = {
    "package/dist/native/toast/root/ToastRoot.native.js",
    "package/dist/native/toast/utils/ToastNativeParts.native.js",
}


def json_file(path):
    return json.loads(path.read_text())


def members(lane, package):
    archive, = (lane / "archives").glob(f"rnbase-ui-{package}-*.tgz")
    with tarfile.open(archive) as source:
        return {member.name: source.extractfile(member).read() for member in source if member.isfile()}


def package_delta(baseline, candidate):
    base, changed = (members(lane, "react") for lane in (baseline, candidate))
    assert base.keys() == changed.keys()
    assert members(baseline, "utils") == members(candidate, "utils")
    delta = sorted(name for name in base if base[name] != changed[name])
    assert {name for name in delta if name.startswith("package/dist/native/")} == NATIVE_DELTA
    web = [name for name in delta if name.startswith(("package/dist/web/", "package/dist/web-cjs/"))]
    for name in web:
        path_comment = rb"(?m)^// [^\n]*/node_modules/[^\n]*$"
        assert re.sub(path_comment, b"", base[name]) == re.sub(path_comment, b"", changed[name]), name
    return {"nativeRuntime": sorted(NATIVE_DELTA), "generatedWebPathComments": web, "changedFiles": delta}


def renderer_receipt(run):
    result = json_file(run / "jest.json")
    exact, = [case for suite in result["testResults"] for case in suite["assertionResults"] if case["title"] == TITLE]
    assert result["success"] and exact["status"] == "passed"
    return {"suitesPassed": result["numPassedTestSuites"], "testsPassed": result["numPassedTests"],
            "exactTitle": exact["fullName"]}


def lane_receipt(run, retained, cases):
    capture = json_file(run / "capture.json")
    preferences = json_file(run / "system-restoration.json")
    assert capture["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
    assert preferences["power"] == "Shutdown" and len(preferences["matchingPreferences"]) == 8
    assert not (run / "runtime-errors.jsonl").read_text().strip()
    assert tuple(trial["mode"] for trial in capture["trials"]) == cases
    receipts = []
    for trial in capture["trials"]:
        mode, start = trial["mode"], trial["before"]
        hit = start["hitPath"][0]
        assert hit["id"] == "hit-leaf" and trial["point"] == [141, 354]
        assert start["root"] == [36, 310, 210, 88] and start["leaf"] == [56, 330, 170, 48]
        touch = [row["value"] for row in trial["events"] if row["event"] == "touch"]
        assert all(row["target"] == row["publicTargetTag"] == hit["tag"] and row["publicTargetType"] == 1
                   and [row["pageX"], row["pageY"]] == trial["point"] for row in touch), mode
        has_declaration = mode in {"declared", "unmarked", "declared-opaque-child", "custom-forwards"}
        expected_receivers = ["leaf", "tile", *(["declared-callback"] if has_declaration else []), "toast-root"]
        assert [row["receiver"] for row in touch] == expected_receivers, mode
        assert touch[-1]["currentTargetTag"] == start["rootTag"], mode
        roots = [[round(frame["time"] - start["time"], 2), frame["root"]]
                 for frame in trial["frames"] if frame["time"] >= start["time"]]
        distance = max(start["root"][1] - bounds[1] for _, bounds in roots if bounds is not None)
        swiping = [row["value"] for row in trial["events"] if row["event"] == "state"]
        callbacks = [row["event"] for row in trial["events"] if row["event"] in ("close", "remove")]
        if mode in retained:
            assert distance == 0 and not callbacks and roots[-1][1] == start["root"], mode
            assert swiping and all(not row["swiping"] for row in swiping), mode
        else:
            assert distance > 40 and callbacks == ["close", "remove"] and roots[-1][1] is None, mode
            assert any(row["swiping"] and row.get("direction") == "up" for row in swiping), mode
        receipts.append({
            "mode": mode, "start": start, "gesture": trial["gesture"], "touch": touch, "state": swiping,
            "rootSamplesElapsedMs": roots, "maxUpwardPoints": round(distance, 3),
            "removed": roots[-1][1] is None, "callbacks": callbacks,
        })
    return {"device": capture["device"], "identity": capture["identity"], "trials": receipts,
            "renderer": renderer_receipt(run),
            "restoration": {"app": capture["restored"], "appFiles": capture["retainedSha256"],
                            "preferences": preferences}}


def verify(run):
    baseline, candidate = run / "baseline", run / "candidate"
    assert (baseline / "source-revision.txt").read_text().strip() == SOURCE
    assert subprocess.check_output(["git", "rev-parse", f"{SOURCE}:{SUBMODULE}"], text=True).strip() == UPSTREAM
    original = subprocess.check_output(["git", "-C", SUBMODULE, "show", f"{UPSTREAM}:{FILE}"])
    assert f"'{TITLE}'" in original.decode().splitlines()[LINE - 1]
    cases = runpy.run_path(str(HERE / "capture.py"))["CASES"]
    base_retained = {"declared", "declared-opaque-child", "custom-forwards"}
    base = lane_receipt(baseline, base_retained, cases)
    repaired = lane_receipt(candidate, base_retained | {"internal-adapted"}, cases)
    assert base["identity"]["fixtureSha256"] == repaired["identity"]["fixtureSha256"]
    assert base["device"] == repaired["device"] and base["restoration"]["appFiles"] == repaired["restoration"]["appFiles"]
    assert base["restoration"]["preferences"]["matchingPreferences"] == repaired["restoration"]["preferences"]["matchingPreferences"]
    probe = (baseline / "probe.dylib").read_bytes()
    assert probe == (candidate / "probe.dylib").read_bytes()
    return {
        "sourceCommit": SOURCE, "original": {"revision": UPSTREAM, "file": FILE, "line": LINE,
                                               "title": TITLE, "sha256": hashlib.sha256(original).hexdigest()},
        "nativePatchSha256": hashlib.sha256((candidate / "native.patch").read_bytes()).hexdigest(),
        "probeSha256": hashlib.sha256(probe).hexdigest(),
        "packDelta": package_delta(baseline, candidate), "baseline": base, "candidate": repaired,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=Path)
    args = parser.parse_args()
    print(json.dumps(verify(args.run), ensure_ascii=False, indent=2))
