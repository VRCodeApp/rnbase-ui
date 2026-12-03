"""Verify the retained device results and print their relevant checkpoints."""

import argparse
import json
from pathlib import Path
import re


ARCHIVES = {
    "39a66b9e1a55f5c4e38de29de5a203835f8630f7": "416fba717bfed1a091a7b9a0e277e04b6f73526cf17f34245dc999afaf3f0d6c",
    "93cb8b1ee69d59ee7399548e6bc824b9f5ebe72d": "e28c85d6a8488d26d1f0e2b609a06745a4b34a12fc11c7c913aae00d6be1ad14",
}
UTILS = "5767dd91626874f135f96587dbc281306131311a87a313e388cc246a91f8cd07"
KERNEL_KEY = re.compile(r"\[\s*(\d+\.\d+)] EV_KEY\s+KEY_(SPACE|ENTER)\s+(DOWN|UP)")
SUBMITTERS = {"submit", "plain-submit", "veto-key"}


def read(path):
    return json.loads(path.read_text())


def target_node(path, target):
    node, = [node for node in read(path)["nodes"] if node.get("identifier") == target]
    return {"inputFocused": node.get("focused", False), "enabled": node["enabled"], "role": node["kind"]}


def accepted(events, target, ready):
    submits = [event for event in events if event["kind"] == "submit"]
    values = [event for event in events if event["kind"] == "values"]
    assert len(submits) == len(values) == int(target in SUBMITTERS), events
    if submits:
        submit, = submits
        value, = values
        assert submit["control"] == target and submit["formTarget"] and submit["formCurrentTarget"], submit
        assert submit["preventedAfter"] and not submit["prevented"], submit
        assert submit["submitterTag"] == value["submitter"] == ready["hosts"][target], (submit, value)
        assert value["values"] == {"name": "Alice"}, value


def summarize(directory):
    identity = read(directory / "identity.json")
    assert identity["archives"] == {"react": ARCHIVES[identity["source"]], "utils": UTILS}
    history = read(directory / "events.json")
    ready, = [event for event in history if event["kind"] == "ready"]
    assert ready["fabric"] and ready["bridgeless"], ready
    restoration = read(directory / "restoration.json")
    assert all(restoration["sameFields"].values()) and not restoration["claims"], restoration
    assert identity["apkSha256"] == restoration["apkSha256"]
    kernel = iter(KERNEL_KEY.findall((directory / "kernel-key-events.txt").read_text()))
    trials = read(directory / "trials.json")
    accounted_for = []
    for name, trial in trials.items():
        target = trial["target"]
        if name.endswith("-touch"):
            trial["state"] = target_node(directory / f"{name}-before.snapshot.json", target)
            events = trial["touch"]
            accepted(events, target, ready)
            if target == "disabled":
                assert not trial["state"]["enabled"] and not events, trial
            else:
                assert {"press-in", "press-out"} <= {event["kind"] for event in events}, trial
        else:
            snapshots = sorted(directory.glob(f"{name}-focus-*.snapshot.json"))
            states = [target_node(path, target) for path in snapshots]
            trial["state"] = states[-1]
            if target == "disabled":
                assert not trial["focusReached"] and all(not node["inputFocused"] for node in states), trial
                assert all(not node["enabled"] for node in states), trial
                continue
            assert trial["focusReached"] and trial["state"]["inputFocused"], trial
            assert target_node(directory / f"{name}-after-up.snapshot.json", target)["inputFocused"], trial
            down, key, phase = next(kernel)
            up, up_key, up_phase = next(kernel)
            assert (phase, up_phase) == ("DOWN", "UP") and key == up_key and key.lower() in name, name
            trial["kernel"] = {"key": key, "downSeconds": float(down), "upSeconds": float(up)}
            focus = [event for event in history if event["kind"] in ("focus", "blur")
                     and event["logcatMonotonicSeconds"] < float(down)][-1]
            assert focus["kind"] == "focus" and focus["control"] == target, (name, focus)
            trial["focusCallback"] = focus
            assert not trial["beforeRelease"] and float(down) < float(up), trial
            events = trial["afterRelease"]
            assert all(event["logcatMonotonicSeconds"] >= float(up) - 0.001 for event in events), trial
            assert not {"key-down", "key-up", "key-veto", "press-in", "press-out"}.intersection(
                event["kind"] for event in events
            ), trial
            accepted(events, target, ready)
        clicks = [event for event in events if event["kind"] == "click"]
        assert len(clicks) == int(target not in ("plain-submit", "disabled")), trial
        for click in clicks:
            assert click["type"] == ("responderRelease" if name.endswith("-touch") else "click"), click
            assert click["key"] is None, click
        veto = [event for event in events if event["kind"] == "click-veto"]
        assert len(veto) == int(target == "veto-click") and all(event["prevented"] for event in veto), trial
        accounted_for.extend(event["sequence"] for event in events if event["kind"] not in ("focus", "blur"))
    assert next(kernel, None) is None
    assert accounted_for == [event["sequence"] for event in history
                             if event["kind"] not in ("ready", "focus", "blur")]
    held = trials["submit-space-held"]["kernel"]
    assert held["upSeconds"] - held["downSeconds"] > 0.75, held
    held_dump = (directory / "submit-space-held-before-up.input.txt").read_text()
    queue = held_dump.split("RecentQueue:", 1)[1].split("PendingEvent:", 1)[0]
    ages = [int(age) for age in re.findall(r"KeyEvent, age=(\d+)ms", queue)]
    assert len(ages) >= 5, ages
    return {
        "source": identity["source"], "archives": identity["archives"],
        "fixtureSha256": identity["fixtureSha256"], "apkSha256": identity["apkSha256"],
        "verifiedBundledModules": len(identity["bundledModules"]), "fabricReady": ready,
        "heldInputDispatcherKeyEventAgesMs": ages, "trials": trials, "restoration": restoration,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("baseline", type=Path)
    parser.add_argument("candidate", type=Path)
    args = parser.parse_args()
    baseline, candidate = map(summarize, (args.baseline, args.candidate))
    assert baseline["source"] != candidate["source"]
    assert baseline["fixtureSha256"] == candidate["fixtureSha256"]
    print(json.dumps({"baseline": baseline, "candidate": candidate}, indent=2))


if __name__ == "__main__":
    main()
