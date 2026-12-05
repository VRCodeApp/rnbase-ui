"""Observe UIKit focus separately from AX, native bounds and the packed focus registry."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import plistlib
import runpy
import subprocess
import tempfile
import time


HERE = Path(__file__).resolve().parent
DRIVER = runpy.run_path(str(HERE.parent / "retained-field-capture.py"))
HID = HERE.parent / "dialog-ios-trap-tab/hid.py"
PHASES = ("visible", "hidden", "shown", "zero", "clipped")


@contextmanager
def companion(run, udid):
    developer = Path(subprocess.check_output(["xcode-select", "-p"], text=True).strip())
    with tempfile.TemporaryDirectory(prefix="rnbase-tab-", dir="/tmp") as temp:
        scratch = Path(temp)
        contents = scratch / "Contents"
        sdk = contents / "Developer"
        frameworks = sdk / "Library/PrivateFrameworks"
        frameworks.mkdir(parents=True)
        (contents / "Info.plist").symlink_to(developer.parent / "Info.plist")
        (sdk / "usr").symlink_to(developer / "usr")
        (frameworks / "SimulatorKit.framework").symlink_to(developer.parent / "SharedFrameworks/SimulatorKit.framework")
        socket = scratch / "hid.sock"
        with (run / "hid.log").open("w") as output:
            process = subprocess.Popen(
                ["idb_companion", "--udid", udid, "--only", "simulator", "--grpc-domain-sock", str(socket)],
                env=dict(os.environ, DEVELOPER_DIR=str(sdk)), stdout=output, stderr=output,
            )
            try:
                deadline = time.monotonic() + 40
                while process.poll() is None and not socket.exists() and time.monotonic() < deadline:
                    time.sleep(0.2)
                assert socket.exists() and process.poll() is None, (run / "hid.log").read_text()
                yield socket
            finally:
                if process.poll() is None:
                    process.terminate()
                    process.wait(timeout=15)


def app_pid(udid, app_id):
    path = Path(subprocess.check_output(["xcrun", "simctl", "get_app_container", udid, app_id, "app"], text=True).strip())
    executable = path / plistlib.loads((path / "Info.plist").read_bytes())["CFBundleExecutable"]
    processes = subprocess.check_output(["ps", "-ww", "-o", "pid=,comm=", "-ax"], text=True)
    pid, = [line.split(maxsplit=1)[0] for line in processes.splitlines() if line.strip().endswith(str(executable))]
    return pid


def uikit(run, pid, label, seed=""):
    probe = run / "probe.lldb"
    assert seed in ("", "candidate", "sibling", "raw-candidate", "hidden-control")
    probe.write_text((HERE / "probe.lldb.template").read_text().replace("SEED_TARGET", seed))
    result = subprocess.run(["xcrun", "lldb", "--batch", "-p", pid, "-s", str(probe)],
                            text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=80)
    (run / f"{label}.lldb.log").write_text(result.stdout)
    reports = [line.removeprefix("TABBABLE_UIKIT|") for line in result.stdout.splitlines()
               if line.startswith("TABBABLE_UIKIT|")]
    if result.returncode != 0 or len(reports) != 1:
        raise RuntimeError(result.stdout[-2500:])
    return json.loads(reports[0])


def replay(args, device, records, trials):
    run, udid = args.run, args.udid
    pid = app_pid(udid, args.app_id)
    idb = Path(subprocess.check_output(["which", "idb"], text=True).strip())
    interpreter = idb.read_text().splitlines()[0].removeprefix("#!")
    assert Path(interpreter).is_file(), interpreter
    actions = []

    def snapshot(phase):
        data = device("snapshot", "-i")
        (run / f"{phase}-ax.json").write_text(json.dumps(data, indent=2) + "\n")
        if phase in ("zero", "clipped"):
            raw = device("snapshot", "--raw", "--observe-only")
            (run / f"{phase}-ax-raw.json").write_text(json.dumps(raw, indent=2) + "\n")
        wanted = {"candidate", "raw-candidate", "sibling", "hidden-control"}
        return sorted({node["identifier"] for node in data["nodes"] if node.get("identifier") in wanted})

    def phase_record(phase):
        deadline = time.monotonic() + 25
        while time.monotonic() < deadline:
            matches = [row["value"] for row in records() if row["event"] == "phase" and row["value"]["phase"] == phase]
            if matches:
                return matches[-1]
            time.sleep(0.25)
        raise TimeoutError(f"No mounted phase record for {phase}")

    def advance(previous):
        x, y, width, height = previous["geometry"]["phase-control"]["bounds"]
        action = device("press", round(x + width / 2), round(y + height / 2))
        actions.append(action)

    with companion(run, udid) as socket:
        def key(usage, shift=False):
            cmd = [interpreter, str(HID), str(socket), udid, str(usage), "--hold-ms", "140"]
            subprocess.run(cmd + (["--shift"] if shift else []), check=True, timeout=30)

        for index, phase in enumerate(PHASES):
            if index:
                advance(trials[-1]["fabric"])
            device("wait", "text", f"Phase {phase}", 12_000)
            trial = {"phase": phase, "fabric": phase_record(phase), "axIdentifiers": snapshot(phase), "focus": {}}
            trials.append(trial)

            def observe(label, seed=""):
                result = uikit(run, pid, f"{phase}-{label}", seed)
                assert result["scene"]
                trial["focus"][label] = result
                print(f"{phase} {label} {result['focused']}", flush=True)

            observe("entered")
            observe("request-candidate", "candidate")
            key(43)
            observe("Tab")
            observe("request-sibling", "sibling")
            key(43, shift=True)
            observe("Shift-Tab")
            if phase == "visible":
                observe("before-hide", "candidate")

            (run / "partial-trials.json").write_text(json.dumps(trials, indent=2) + "\n")

        advance(trials[-1]["fabric"])
        device("wait", "text", "Phase editor-control", 12_000)
        actions.append(device("press", "id=keyboard-editor"))
        key(4)
        control = {"phase": "editor-control", "focus": uikit(run, pid, "editor-control"),
                   "text": [row["value"] for row in records() if row["event"] == "editor"]}
        trials.append(control)

    (run / "actions.json").write_text(json.dumps(actions, indent=2) + "\n")
    (run / "trace.json").write_text(json.dumps(records(), indent=2) + "\n")
    errors = subprocess.check_output(["stim", "logs", "--errors", "--json"], cwd=run / "app", text=True)
    (run / "runtime-errors.jsonl").write_text(errors)
    assert not errors.strip(), errors


if __name__ == "__main__":
    args = DRIVER["arguments"](__doc__)
    DRIVER["capture"](
        args, HERE, ("button", "host"), "phase-heading", "TABBABLE_IOS ",
        lambda device, records, trials: replay(args, device, records, trials), open_timeout=240_000,
    )
