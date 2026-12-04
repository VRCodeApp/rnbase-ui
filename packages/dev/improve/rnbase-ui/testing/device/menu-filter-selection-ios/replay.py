"""Check native iOS Menu filter accessibility snapshots and delivered focus transitions."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import time

HERE = Path(__file__).parent
STEPS = (
    ("opened", "filter", "apple"),
    ("focused", "filter", "apple"),
    ("blurred", "other", None),
    ("refocused", "filter", "apple"),
    ("filtered", "filter", "banana"),
    ("filtered-blur", "other", None),
)


def verify_run(build, run):
    observations = run["observations"]
    assert len(observations) == len(STEPS)
    assert [event["query"] for event in run["events"] if "query" in event] == ["B", "Ba", "Ban"]
    for observed, (step, focus, selected) in zip(observations, STEPS):
        assert (observed["step"], observed["focused"]) == (step, focus), observed
        nodes = observed["nodes"]
        assert nodes["open"]["value"] == "expanded", observed
        assert nodes["calibration"]["selected"] is True, observed
        if build == "baseline":
            assert set(nodes) == {"open", "calibration"}, observed
            continue
        filtered = step.startswith("filtered")
        expected = {"open", "calibration", "other", "filter", "banana"}
        if not filtered:
            expected.add("apple")
        assert set(nodes) == expected, observed
        assert nodes["filter"]["label"] == "Filter actions", observed
        assert nodes["filter"].get("value", "") == ("Ban" if filtered else ""), observed
        assert nodes["banana"].get("value") == "checkbox, checked", observed
        marked = {key for key in expected - {"calibration"} if nodes[key].get("selected")}
        assert marked == ({selected} if selected else set()), observed


def verify(receipt, fixture):
    baseline = receipt["baseline"]
    candidate = receipt["candidate"]
    for build in ("baseline", "candidate"):
        run = receipt[build]
        assert run["fixtureSha256"] == hashlib.sha256(fixture).hexdigest()
        assert all(pkg["metroMatchedNativeModules"] > 0 for pkg in run["packages"].values())
        verify_run(build, run)
    assert baseline["events"] == candidate["events"]
    assert baseline["editorFrames"] == candidate["editorFrames"]
    assert baseline["packages"]["react"]["archiveSha256"] != candidate["packages"]["react"]["archiveSha256"]
    assert baseline["packages"]["utils"] == candidate["packages"]["utils"]


def capture(session):
    def device(*args):
        raw = subprocess.check_output(["agent-device", *args, "--session", session, "--json"], timeout=60)
        result = json.loads(raw)
        assert result["success"], result
        return result["data"]

    def events():
        raw = subprocess.check_output(
            ["stim", "logs", "--source", "client", "--grep", "MENU_FILTER_IOS", "--json"], timeout=30
        )
        entries = [json.loads(json.loads(line)["msg"].removeprefix("MENU_FILTER_IOS ")) for line in raw.splitlines()]
        start = max(i for i, entry in enumerate(entries) if entry.get("scriptURL"))
        return entries[start:]

    def editors(focus):
        for _ in range(20):
            found = {entry["id"]: entry for entry in events() if "rect" in entry}
            if (set(found) == {"filter", "other"} and
                    all(node["rect"]["width"] > 0 and node["rect"]["height"] > 0 for node in found.values()) and
                    [key for key, node in found.items() if node["focused"]] == [focus]):
                return found
            time.sleep(0.25)
        raise AssertionError(f"Expected focus on {focus}, measured {found}")

    snapshots = []
    hosts = editors("filter")
    for step, focus, _ in STEPS:
        if step == "filtered":
            device("type", "Ban")
        elif step != "opened":
            rect = hosts[focus]["rect"]
            device("press", str(round(rect["x"] + rect["width"] / 2)), str(round(rect["y"] + rect["height"] / 2)))
        hosts = editors(focus)
        snapshot = device("snapshot", "--raw")
        assert not snapshot.get("truncated"), step
        nodes = {n["identifier"]: n for n in snapshot["nodes"]
                 if n.get("identifier") in {"open", "calibration", "other", "filter", "apple", "banana"}}
        snapshots.append({"step": step, "focused": focus, "nodes": nodes})
    return {"observations": snapshots, "events": events()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--session", help="Open iOS agent-device session running the fixture at its initial state")
    parser.add_argument("--build", choices=("baseline", "candidate"), default="candidate")
    args = parser.parse_args()
    if args.session:
        verify_run(args.build, capture(args.session))
        print(f"Verified six live iOS accessibility checkpoints on the {args.build}.")
    else:
        verify(json.loads((HERE / "receipt.json").read_text()), (HERE / "App.jsx.template").read_bytes())
        print("Verified six matched iOS accessibility checkpoints on each packed build.")
