import hashlib
import json
from pathlib import Path
import sys


def read(path):
    return json.loads(path.read_text())


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def tests(report):
    return {
        row["title"]: row["status"]
        for suite in read(report)["testResults"]
        for row in suite["assertionResults"]
        if row["status"] in ("failed", "passed")
    }


def native_trace(path):
    checkpoints = []
    visible = None
    for step in read(path):
        action = step["action"]
        if action == "settle" and step["popup"] == visible and not step["reading"]["events"]:
            continue
        visible = step["popup"]
        observed = step["reading"]
        checkpoint = {
            "action": action,
            "popup": visible,
            "editor": observed["editor"],
            "focus": observed["focus"],
        }
        if observed["originalEditor"] and observed["originalEditor"].get("tag") != observed["editor"].get("tag"):
            checkpoint["originalEditor"] = observed["originalEditor"]
        for field in ("inputAction", "windowStages"):
            if observed[field]:
                checkpoint[field] = observed[field]
        if observed["events"]:
            checkpoint["events"] = observed["events"]
        if step["changes"]:
            checkpoint["openChanges"] = [
                {"open": change["open"], "reason": change["reason"]} for change in step["changes"]
            ]
        checkpoints.append(checkpoint)
    return checkpoints


def evidence(audit):
    web = {}
    for name in ("original", "drop-end-tick", "drop-mark"):
        run = audit / f"web-{name}"
        web[name] = {"tests": tests(run / "jest.json")}
        if name == "original":
            web[name]["trace"] = [json.loads(line) for line in (run / "trace.jsonl").read_text().splitlines()]

    android = {}
    for name in ("baseline", "drop-mark", "forget-contact"):
        stage = audit / name
        run = audit / f"final-{name}"
        app = stage / "app"
        [entry] = {
            str(Path(row["resolved"]).relative_to(app))
            for line in (run / "resolution.jsonl").read_text().splitlines()
            if (row := json.loads(line))["request"] == "@rnbase-ui/react/combobox"
        }
        assert "/dist/native/" in entry
        android[name] = {
            "reactTarball": sha(stage / "rnbase-ui-react-0.1.0.tgz"),
            "utilsTarball": sha(stage / "rnbase-ui-utils-0.1.0.tgz"),
            "keyScope": sha(app / "node_modules/@rnbase-ui/react/android/src/main/java/com/rnbaseui/keyboard/RnbaseHardwareKeyScope.java"),
            "publicEntrypoint": entry,
            "tests": tests(run / "jest.json"),
        }
        if name == "baseline":
            android[name]["traces"] = {
                path.name.removesuffix("-trace.json"): native_trace(path)
                for path in sorted(run.glob("*-trace.json"))
            }
        else:
            android[name]["betweenPhasesKeys"] = [
                step for step in native_trace(run / "between-phases-trace.json")
                if step["action"] in ("down", "up")
            ]
    assert list(web["original"]["tests"].values()) == ["passed"] * 4
    assert list(android["baseline"]["tests"].values()) == ["passed"] * 5
    assert list(web["drop-end-tick"]["tests"].values()).count("failed") == 1
    assert list(web["drop-mark"]["tests"].values()).count("failed") == 2
    for name in ("drop-mark", "forget-contact"):
        assert list(android[name]["tests"].values()).count("failed") == 3
    harness = Path(__file__).parent
    return {
        "upstream": "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601",
        "upstreamBlob": "aaf18d12662f1b216fd5d3e2ad9280c78bfe5890",
        "upstreamImplementationBlob": "967b3915fb616bdef5a9327cffaf06278d791e1b",
        "source": "ce08fca066d89885b1000d358b3b314208bc03b6",
        "runtime": {"react": "19.3.1", "reactNative": "0.88.1", "androidApi": 35, "robolectric": "4.14.1"},
        "fixtureSHA256": {
            "Fabric": sha(harness.parent / "popup-ime-reopen-window.native.test.tsx"),
            "Window": sha(harness / "src/test/java/com/rnbaseui/keyboard/PopupImeReopenWindowTest.java"),
        },
        "webJsdom": web,
        "mountedAndroid": android,
    }


if __name__ == "__main__":
    print(json.dumps(evidence(Path(sys.argv[1]).resolve()), indent=2))
