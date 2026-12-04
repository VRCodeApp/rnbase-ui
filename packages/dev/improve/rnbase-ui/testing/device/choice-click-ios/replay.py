import argparse
import hashlib
import itertools
import json
import os
from pathlib import Path
import subprocess
import time


CASES = [
    *itertools.product(("Checkbox", "Switch", "Radio"), (False, True), (False, True)),
    ("Pressable", True, False),
]


def verify(trials):
    assert len(trials) == len(CASES)
    for step, ((name, native_button, stop), trial) in enumerate(zip(CASES, trials)):
        assert (trial["step"], trial["name"], trial["nativeButton"], trial["stop"]) == (
            step, name, native_button, stop,
        )
        events = trial["events"]
        expected = ["touchStart", "child", "touchEnd"]
        if name == "Pressable":
            assert trial["initialChecked"] is None and trial["checked"] is None
        else:
            expected.insert(2, "change")
            assert trial["initialChecked"] is False and trial["checked"] is True, trial
            assert [e["value"] for e in events if e["type"] == "change"] == [
                "a" if name == "Radio" else True
            ]
        assert [e["type"] for e in events] == expected, trial
        start = events[0]
        assert isinstance(start["target"], int) and isinstance(start["identifier"], int)
        for event in events:
            if event["type"] != "change":
                assert (event["target"], event["identifier"]) == (start["target"], start["identifier"])


def records(log):
    result = []
    for line in log.read_text().splitlines() if log.is_file() else []:
        try:
            message = json.loads(line).get("msg", "")
        except json.JSONDecodeError:
            continue
        if message.startswith("CHOICE_TAP "):
            event = json.loads(message.removeprefix("CHOICE_TAP "))
            if event["event"] == "ready" and event["step"] == 0:
                result.clear()
            result.append(event)
    return result


def replay(metro, session, udid):
    log = Path(metro["logsDir"]) / "client.ndjson"

    def wait_for(kind, step):
        deadline = time.monotonic() + 45
        while time.monotonic() < deadline:
            for row in reversed(records(log)):
                if row["event"] == kind and row["step"] == step:
                    return row
            time.sleep(0.2)
        raise RuntimeError((kind, step, records(log)[-4:]))

    def press(test_id):
        subprocess.run(
            ["agent-device", "press", "id=" + test_id, "--settle", "--session", session,
             "--platform", "ios", "--udid", udid, "--json"],
            env={**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]},
            check=True, timeout=60, stdout=subprocess.DEVNULL,
        )

    trials = []
    for step in range(len(CASES)):
        ready = wait_for("ready", step)
        assert ready["fabric"]
        press("choice")
        press("read")
        trials.append({**wait_for("sample", step), "initialChecked": ready["checked"]})
        if step + 1 < len(CASES):
            press("next")
    return trials


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("observations", type=Path)
    parser.add_argument("--metro", type=Path, help="Stim JSON for the running fixture")
    parser.add_argument("--session")
    parser.add_argument("--udid")
    args = parser.parse_args()
    if args.metro:
        if not args.session or not args.udid:
            parser.error("--metro requires --session and --udid")
        trials = replay(json.loads(args.metro.read_text()), args.session, args.udid)
        verify(trials)
        args.observations.write_text(json.dumps({"trials": trials}, indent=2) + "\n")
    else:
        receipt = json.loads(args.observations.read_text())
        if "fixtureSha256" in receipt:
            fixture = Path(__file__).with_name("App.jsx.template")
            assert hashlib.sha256(fixture.read_bytes()).hexdigest() == receipt["fixtureSha256"]
        verify(receipt["trials"])
    print("Verified twelve choice taps and one stock Pressable tap.")
