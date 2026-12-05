"""Drive AccordionPanel exit and Activity trials in the retained Fabric app."""
from contextlib import contextmanager
import json
from pathlib import Path
import runpy
import signal
import subprocess
import time


HERE = Path(__file__).resolve().parent
DRIVER = runpy.run_path(str(HERE.parent / "retained-field-capture.py"))


@contextmanager
def record(udid, path):
    # Use the simulator framebuffer recorder while agent-device owns input and app lifecycle.
    assert not path.exists(), path
    with path.with_suffix(".record.log").open("wb") as receipt:
        process = subprocess.Popen(
            ["xcrun", "simctl", "io", udid, "recordVideo", "--codec=h264", str(path)],
            stdout=receipt, stderr=receipt,
        )
        try:
            deadline = time.monotonic() + 40
            while not path.exists() and process.poll() is None and time.monotonic() < deadline:
                time.sleep(0.1)
            assert path.exists() and process.poll() is None, path
            time.sleep(0.4)
            yield
        finally:
            if process.poll() is None:
                process.send_signal(signal.SIGINT)
                try:
                    process.wait(timeout=60)
                except subprocess.TimeoutExpired:
                    process.terminate()
                    process.wait(timeout=10)
                    raise
    assert path.stat().st_size > 0, path


def replay(run, udid, device, records, trials):
    names = ("switch",) if run.name == "no-exit-hold" else ("switch", "activity", "activity-replay")
    for name in names:
        if name != "switch":
            device("press", "id=next-trial")
            device("wait", "text", "Activity ready", 8000)
        actions = []
        with record(udid, run / f"{name}.mp4"):
            if name == "switch":
                actions.append(device("wait", "text", "First panel", 8000))
                actions.append(device("press", "id=switch-second"))
                actions.append(device("wait", "text", "Switch sampled", 8000))
                actions.append(device("wait", "text", "Second panel", 8000))
            else:
                actions.append(device("press", "id=activity-trigger"))
                actions.append(device("wait", "text", "This is panel content", 8000))
                time.sleep(0.25)
                actions.append(device("press", "id=toggle-activity"))
                actions.append(device("wait", "text", "Activity hidden", 8000))
                actions.append(device("wait", "absent", 'label="This is panel content"', 8000))
                actions.append(device("press", "id=toggle-activity"))
                actions.append(device("wait", "text", "Activity revealed", 8000))
                actions.append(device("wait", "text", "This is panel content", 8000))
        (run / f"{name}-actions.json").write_text(json.dumps(actions, indent=2) + "\n")
        (run / "trace.json").write_text(json.dumps(records(), indent=2) + "\n")
        trials.append({"name": name, "records": [row for row in records() if row.get("trial") == name]})
    errors = subprocess.check_output(["stim", "logs", "--errors", "--json"], cwd=run / "app", text=True)
    (run / "runtime-errors.jsonl").write_text(errors)
    assert not errors.strip(), errors


if __name__ == "__main__":
    args = DRIVER["arguments"](__doc__)
    DRIVER["capture"](
        args, HERE, ("accordion",), "next-trial", "ACCORDION_PANEL ",
        lambda device, records, trials: replay(args.run, args.udid, device, records, trials),
        open_timeout=240_000,
    )
