import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import time


APP = "dev.improve.rnbase.fabric21dff9"


def read_state(path, label):
    deadline = time.monotonic() + 8
    settled_at = time.time() + 0.3
    while not path.exists() or path.stat().st_mtime < settled_at:
        if time.monotonic() >= deadline:
            raise TimeoutError(f"No fresh UIKit state for {label}")
        time.sleep(0.06)
    return json.loads(path.read_text())


def send_hid(run, udid, usage, shift):
    command = [sys.executable, str(Path(__file__).with_name("hid.py")),
               str(run / "dialog-hid.sock"), udid, str(usage)]
    subprocess.run(command + (["--shift"] if shift else []), check=True, timeout=20)


def labelled_node(nodes, identifier):
    by_index = {node["index"]: node for node in nodes}
    node = next(node for node in nodes if node.get("identifier") == identifier)
    while node.get("inheritsLabel") and "label" not in node:
        node = by_index[node["parentIndex"]]
    return node["label"]


def assert_cycle(steps):
    assert steps[0]["uikit"]["firstResponder"] == "first-input", steps[0]
    original_text = steps[1]["uikit"]["items"]["first-input"]["text"]
    assert original_text == "a", steps[1]
    failures = []
    for step, expected in zip(steps[2:6], ("second-button", "first-input") * 2, strict=True):
        state = step["uikit"]
        responder, focused = state["firstResponder"], state["focusedItem"]
        if expected == "first-input":
            correct = responder == expected
        else:
            correct = responder == expected or (focused == expected and responder != "first-input")
        text = state["items"]["first-input"]["text"]
        if not correct or text != original_text:
            failures.append(f"{step['step']}: expected {expected}, responder={responder}, "
                            f"focusedItem={focused}, text={text!r}")
    assert not failures, "\n".join(failures)


def replay(run, udid, session, mode, phase, screenshots=False):
    metro = json.loads((run / "metro.json").read_text())
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
    state_path = run / "native-state.json"
    output = run / f"{phase}-{mode}.json"
    steps = []

    def device(*args):
        command = ["agent-device", *args, "--platform", "ios", "--udid", udid,
                   "--session", session, "--json"]
        return json.loads(subprocess.check_output(command, env=env, timeout=105))["data"]

    def sample(label, usage=None, shift=False):
        if usage is not None:
            send_hid(run, udid, usage, shift)
        state = read_state(state_path, label)
        steps.append({"step": label, "hidUsage": usage, "shift": shift, "uikit": state})
        output.write_text(json.dumps(steps, indent=2) + "\n")
        if screenshots:
            device("screenshot", str(run / f"{phase}-{mode}-{len(steps)}.png"))

    def launch():
        state_path.unlink(missing_ok=True)
        child = {**os.environ, "SIMCTL_CHILD_DYLD_INSERT_LIBRARIES": str(run / "focus-probe.dylib"),
                 "SIMCTL_CHILD_RNBASE_DIALOG_FOCUS_PROBE": str(state_path)}
        subprocess.run(["xcrun", "simctl", "launch", "--terminate-running-process", udid, APP],
                       check=True, timeout=30, env=child)
        device("wait", f"id={mode}", "45000")
        nodes = device("snapshot")["nodes"]
        bundle = labelled_node(nodes, "bundle")
        runtime = json.loads(bundle)
        assert runtime["fabric"] and f":{metro['port']}/" in runtime["url"], runtime
        (run / "runtime.json").write_text(json.dumps(runtime, indent=2) + "\n")

    launch()
    device("press", f"id={mode}", "--settle")
    sample("initial")
    if mode == "raw" and steps[-1]["uikit"]["firstResponder"] != "first-input":
        device("press", "id=first-input", "--settle")
        sample("touched-raw-editor")
    if mode in {"raw", "trap"}:
        sample("a", 4)
        sample("Tab", 43)
        sample("Tab again", 43)
        sample("Shift+Tab", 43, shift=True)
        sample("Shift+Tab again", 43, shift=True)
        sample("b", 5)
    elif mode == "explicit":
        sample("a", 4)
        sample("Tab", 43)
    elif mode == "nonmodal":
        device("press", "id=outside-editor", "--settle")
        sample("outside multiline focused")
        sample("a", 4)
        sample("Tab", 43)
        sample("Shift+Tab", 43, shift=True)
    elif mode == "nested":
        device("press", "id=open-nested", "--settle")
        sample("nested open")
        sample("nested Tab", 43)
        sample("nested Shift+Tab", 43, shift=True)
        device("press", "id=close-nested", "--settle")
        sample("nested closed")
    elif mode == "eligibility":
        sample("Tab with disabled button", 43)
        device("press", "id=remove-second", "--settle")
        sample("second unmounted")
        sample("Tab after unmount", 43)
        sample("Shift+Tab after unmount", 43, shift=True)
    return steps


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("run", type=Path)
    parser.add_argument("udid")
    parser.add_argument("session")
    parser.add_argument("phase")
    parser.add_argument("modes", nargs="+", choices=["trap", "raw", "explicit", "nonmodal", "nested", "eligibility"])
    parser.add_argument("--assert-cycle", action="store_true")
    parser.add_argument("--screenshots", action="store_true")
    args = parser.parse_args()
    for mode in args.modes:
        steps = replay(args.run.resolve(), args.udid, args.session, mode, args.phase, args.screenshots)
        if mode == "trap" and args.assert_cycle:
            assert_cycle(steps)
