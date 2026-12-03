import argparse
import json
import os
from pathlib import Path
import subprocess

from replay import read_state, send_hid


def replay(run, udid, session, phase):
    metro = json.loads((run / "metro.json").read_text())
    state_path = run / "uikit-state.json"
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"],
           "SIMCTL_CHILD_RNBASE_DIALOG_FOCUS_PROBE": str(state_path)}

    for mode in ("baseline", "scope"):
        state_path.unlink(missing_ok=True)
        command = ["xcrun", "simctl", "launch", "--terminate-running-process", udid,
                   "dev.improve.rnbase.dialog-tab-probe"]
        subprocess.run(command + (["baseline"] if mode == "baseline" else []),
                       env=env, check=True, timeout=35)
        output = run / f"uikit-{phase}-{mode}.json"
        steps = [{"step": "initial", "uikit": read_state(state_path, "initial")}]
        subprocess.run(["agent-device", "press", "id=first-input", "--settle", "--platform", "ios",
                        "--udid", udid, "--session", session, "--json"],
                       check=True, env=env, stdout=subprocess.DEVNULL, timeout=40)
        steps.append({"step": "touched editor", "uikit": read_state(state_path, "touched editor")})
        for label, usage, shift in [("a", 4, False), ("Tab", 43, False), ("Tab again", 43, False),
                                    ("Shift+Tab", 43, True), ("Shift+Tab again", 43, True)]:
            send_hid(run, udid, usage, shift)
            steps.append({"step": label, "uikit": read_state(state_path, label)})
            output.write_text(json.dumps(steps, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("run", type=Path)
    parser.add_argument("udid")
    parser.add_argument("session")
    parser.add_argument("phase")
    args = parser.parse_args()
    replay(args.run.resolve(), args.udid, args.session, args.phase)
