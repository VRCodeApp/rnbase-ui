"""Verify the saved short-contact matrix or summarize a fresh capture and packed controls."""

import argparse
import hashlib
import json
from pathlib import Path
import tarfile

HERE = Path(__file__).resolve().parent
SOURCE = "4cbb57f79cc52d70c70b381f95f6d7034ab41e04"
UPSTREAM = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
FAST_MEMBER = "package/dist/native/number-field/root/useNumberFieldStepperButton.native.js"
FAST_BLOCK = (b"            if (step(nativeEvent, reason, direction))\n"
              b"                commitNativeNumberFieldStep(root, reason, nativeEvent);")
ORDER = "always steps on quick touch"
FIRST = "fires onValueCommitted once on first soft tap (touch)"
CONTACT = {"touch-start", "touch-end", "touch-cancel", "activation"}


def read(path):
    return json.loads(path.read_text())


def sha(content):
    return hashlib.sha256(content).hexdigest()


def archive_files(path):
    with tarfile.open(path) as archive:
        return {item.name: archive.extractfile(item).read() for item in archive if item.isfile()}


def jest_tests(report):
    return {result["fullName"]: result for suite in report["testResults"]
            for result in suite["assertionResults"]}


def targeted(jest, title):
    return {name: result for name, result in jest.items()
            if name.startswith("useNumberFieldStepperButton <NumberField.") and title in name}


def verify_resolution(run, lane, app, member):
    with (run / f"{lane}-resolution.ndjson").open() as log:
        entries = [json.loads(line) for line in log]
    react = app / "node_modules/@rnbase-ui/react"
    exports = {Path(entry["resolved"]) for entry in entries
               if entry["request"] == "@rnbase-ui/react/number-field"}
    assert exports == {react.resolve() / "dist/native/@exports/number-field/index.js"}
    assert (react / FAST_MEMBER.removeprefix("package/")).read_bytes() == member


def summarize(run):
    capture = read(run / "capture.json")
    system = read(run / "system-restoration.json")
    events = read(run / "events.json")
    positive = read(run / "positive.json")
    assert positive["numFailedTests"] == 0 and positive["numPassedTests"] == positive["numTotalTests"]
    assert len(targeted(jest_tests(positive), ORDER)) == 4
    assert len(targeted(jest_tests(positive), FIRST)) == 2

    trials = {}
    for trial in capture["trials"]:
        scene = trial["scene"]
        before = trial["before"]
        mounts = [e["value"]["initial"] for e in events
                  if e["event"] == "mount" and e["value"]["scene"] == scene]
        steps = []
        for step in trial["steps"]:
            contact, callbacks, order = [], [], []
            for event in step["events"]:
                name, data = event["event"], event["value"]
                if name in CONTACT:
                    contact.append([name, data["timestamp"], data.get("identifier"),
                                    data.get("contacts"), data["target"]])
                if name in ("change", "commit"):
                    callbacks.append([name, data["value"], data["reason"], data.get("canceled")])
                if name != "scroll":
                    order.append(name)
            steps.append({
                "action": step["action"],
                "display": step["after"]["editor"]["value"],
                "contact": contact,
                "callbacks": callbacks,
                "order": order,
                **({"scrollPeak": max(e["value"]["y"] for e in step["events"] if e["event"] == "scroll")}
                   if step["action"] == "swipe" else
                   {"requestedContactMs": step["dispatch"]["durationMs"]}),
            })
        trials[scene] = {"role": before["stepper"]["type"], "label": before["stepper"]["label"],
                         "editor": before["editor"]["type"], "initial": before["editor"]["value"],
                         "mounts": mounts, "steps": steps}

    react, = (run / "archives").glob("*-react-*.tgz")
    utils, = (run / "archives").glob("*-utils-*.tgz")
    original = archive_files(react)
    verify_resolution(run, "positive", run / "app", original[FAST_MEMBER])
    assert sha(react.read_bytes()) == capture["identity"]["packages"]["react"]["archiveSha256"]
    assert sha(utils.read_bytes()) == capture["identity"]["packages"]["utils"]["archiveSha256"]
    faults = {}
    for label, replacement in (("fault", b"            step(nativeEvent, reason, direction);"),
                               ("step-fault", b"            return;")):
        control = run / label / "archives"
        assert (control / utils.name).read_bytes() == utils.read_bytes()
        altered = archive_files(control / react.name)
        assert original.keys() == altered.keys()
        assert [name for name in original if original[name] != altered[name]] == [FAST_MEMBER]
        assert original[FAST_MEMBER].count(FAST_BLOCK) == 1
        assert altered[FAST_MEMBER] == original[FAST_MEMBER].replace(FAST_BLOCK, replacement)
        verify_resolution(run, label, run / label / "app", altered[FAST_MEMBER])
        report = read(run / f"{label}.json")
        tests = jest_tests(report)
        first, order = targeted(tests, FIRST), targeted(tests, ORDER)
        assert len(first) == 2 and len(order) == 4
        assert all(t["status"] == "failed" for t in (*first.values(), *order.values()))
        if label == "fault":
            assert all("Received number of calls: 0" in t["failureMessages"][0] for t in first.values())
            assert all("Received  + 1" in t["failureMessages"][0] and
                       "Array []" in t["failureMessages"][0] for t in order.values())
        else:
            assert all("Expected instance to have display value:" in t["failureMessages"][0] and
                       "Received:\n  0" in t["failureMessages"][0] for t in (*first.values(), *order.values()))
        cancel = [test for name, test in tests.items() if "keeps a canceled decrement hold" in name]
        assert len(cancel) == 1 and cancel[0]["status"] == "passed"
        faults[label] = {
            "archiveSha256": sha((control / react.name).read_bytes()),
            "modifiedMemberSha256": sha(altered[FAST_MEMBER]),
            "passed": report["numPassedTests"], "failed": report["numFailedTests"],
            "targetFailures": sorted((*first, *order)),
        }

    return {
        "sourceCommit": SOURCE, "upstreamCommit": UPSTREAM, "device": capture["device"],
        "identity": capture["identity"], "retainedSha256": capture["retainedSha256"],
        "restored": capture["restored"], "systemRestoration": system,
        "cases": trials,
        "renderer": {
            "suites": positive["numPassedTestSuites"], "passed": positive["numPassedTests"],
            "targetPasses": sorted((*targeted(jest_tests(positive), ORDER),
                                    *targeted(jest_tests(positive), FIRST))),
            "originalMember": FAST_MEMBER, "originalMemberSha256": sha(original[FAST_MEMBER]),
            "faults": faults,
        },
    }


def validate(receipt):
    assert receipt["sourceCommit"] == SOURCE and receipt["upstreamCommit"] == UPSTREAM
    assert receipt["device"]["model"] == "iPhone 17e"
    identity = receipt["identity"]
    assert identity["runtime"]["hermes"] and identity["runtime"]["fabric"]
    assert identity["reactNativeVersion"] == "0.88.1"
    assert identity["fixtureSha256"] == sha((HERE / "App.jsx.template").read_bytes())
    assert all(package["metroMatchedNativeModules"] > 0 for package in identity["packages"].values())
    assert receipt["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
    system = receipt["systemRestoration"]
    assert system["power"] == "Shutdown" and len(system["matchingPreferences"]) == 8

    cases = receipt["cases"]
    assert len(cases) == 7
    for scene, trial in cases.items():
        expected_label = "Decrease" if scene.endswith("decrease") else "Increase"
        assert (trial["role"], trial["label"], trial["editor"], trial["initial"], trial["mounts"]) == (
            "Button", expected_label, "TextField", "0", [0])
        for step in trial["steps"]:
            start, *_, end = step["contact"]
            assert start[0] == "touch-start" and end[0] == "touch-end"
            assert start[2] == end[2] and start[3] == 1 and end[3] == 0
            assert start[4] == end[4]
            if step["action"] == "tap":
                assert 0 < end[1] - start[1] < 50
                assert step["order"] == ["touch-start", "activation", "change", "commit", "touch-end"]
                activate = step["contact"][1]
                assert activate[1] == end[1] and activate[4] == start[4]

    for label, direction, reason in (("increase", 1, "increment-press"),
                                     ("decrease", -1, "decrement-press")):
        quick = cases[f"quick-{label}"]["steps"]
        assert len(quick) == 2
        assert quick[0]["contact"][0][4] == quick[1]["contact"][0][4]
        for index, step in enumerate(quick, 1):
            value = direction * index
            assert step["action"] == "tap" and step["display"] == str(value)
            assert step["callbacks"] == [["change", value, reason, False], ["commit", value, reason, None]]

        held, = cases[f"hold-{label}"]["steps"]
        assert held["action"] == "hold"
        value = int(held["display"])
        assert value * direction > 1
        expected_steps = [["change", direction * step, reason, False]
                          for step in range(1, abs(value) + 1)]
        assert held["callbacks"] == expected_steps + [["commit", value, reason, None]]

        veto, next_tap = cases[f"veto-{label}"]["steps"]
        assert veto["action"] == "hold" and veto["display"] == "0"
        assert veto["callbacks"] == [["change", direction, reason, True]]
        assert next_tap["action"] == "tap" and next_tap["display"] == str(direction)
        assert next_tap["callbacks"] == [
            ["change", direction, reason, False], ["commit", direction, reason, None],
        ]

    scroll, = cases["scroll-cancel"]["steps"]
    assert scroll["action"] == "swipe" and scroll["scrollPeak"] > 100
    assert scroll["order"] == ["touch-start", "touch-end"]
    assert scroll["display"] == "0" and scroll["callbacks"] == []


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw-run", type=Path, help="Compare the saved receipt with raw run files.")
    parser.add_argument("--record", type=Path, help="Write a validated receipt from a new raw run.")
    args = parser.parse_args()
    observation = HERE / "observations.json"
    if args.record:
        result = summarize(args.record)
        validate(result)
        observation.write_text(json.dumps(result, indent=2) + "\n")
    else:
        result = read(observation)
        validate(result)
        if args.raw_run:
            assert result == summarize(args.raw_run)
    print("Verified two first taps, both quick display trajectories, and repeat, veto and swipe controls.")
