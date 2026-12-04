"""Capture the ignored-arrow sequence in a staged iPhone app with Full Keyboard Access on."""

import argparse
import json
import os
from pathlib import Path
import subprocess
import time


HERE = Path(__file__).resolve().parent


def probe(pid, filename, marker):
    output = subprocess.check_output(
        ["xcrun", "lldb", "--batch", "-p", str(pid), "-s", str(HERE.parent / filename)],
        text=True, stderr=subprocess.STDOUT, timeout=60,
    )
    for line in output.splitlines():
        if line.startswith(marker + "|"):
            return line.split("|")[1:]
    raise RuntimeError(f"Missing {marker} in LLDB output: {output[-1000:]}")


def fresh_sample(log, step, timeout=45):
    deadline = time.monotonic() + timeout
    with log.open("rb") as stream:
        stream.seek(0, os.SEEK_END)
        while time.monotonic() < deadline:
            position = stream.tell()
            line = stream.readline()
            if not line.endswith(b"\n"):
                stream.seek(position)
                time.sleep(0.05)
                continue
            message = json.loads(line).get("msg", "")
            if message.startswith("RADIO_ARROWS "):
                row = json.loads(message.removeprefix("RADIO_ARROWS "))
                if row.get("event") == "sample" and row["step"] == step:
                    return row
    raise TimeoutError(f"No fresh RadioGroup sample at step {step}")


def touch(session, *args):
    for attempt in range(4):
        proc = subprocess.run(
            ["agent-device", *args, "--settle", "--session", session, "--json"],
            text=True, capture_output=True, timeout=150,
        )
        if proc.returncode == 0:
            return
        if attempt == 3 or "RUNNER_BUSY" not in proc.stdout or '"dispatched": "no"' not in proc.stdout:
            raise RuntimeError(proc.stdout[-2000:] + proc.stderr[-300:])
        time.sleep(1)


def replay(args):
    args.out.mkdir(parents=True, exist_ok=True)
    trials = []

    def sample(step, label):
        observed = fresh_sample(args.client_log, step)
        filename = f"{step}-{label}.png"
        subprocess.run(["xcrun", "simctl", "io", args.udid, "screenshot", str(args.out / filename)],
                       check=True, capture_output=True, timeout=30)
        scene, responder_class, responder, item_class, item = probe(args.pid, "focus.lldb", "RADIO_FOCUS")
        if scene != "1":
            raise RuntimeError("No active UIKit window scene")
        trials.append({"label": label, "screenshot": filename, "observed": observed, "uikit": {
            "firstResponderClass": responder_class, "firstResponderID": responder,
            "focusedItemClass": item_class, "focusedItemID": item,
        }})
        print(f"{observed['scenario']} {label}: {item}", flush=True)

    def key(step, label, usage, modifier=None):
        command = [
            args.idb_python, str(HERE.parents[1] / "dialog-ios-trap-tab/hid.py"),
            str(args.socket), args.udid, str(usage), "--hold-ms", str(args.hold_ms),
        ]
        if modifier:
            command.append("--" + modifier)
        subprocess.run(command, check=True, timeout=30)
        sample(step, label)

    for step, modifier in enumerate(("meta", "ctrl", "alt", None, None)):
        fresh_sample(args.client_log, step)
        system, view, previous, immediate = probe(args.pid, "request-initial-focus.lldb", "RADIO_SEED")
        sample(step, "initial-focus")
        trials[-1]["request"] = {"system": system, "class": view, "previous": previous, "immediate": immediate}
        if step < 4:
            key(step, "arrow", 81, modifier)
        key(step, "tab", 43)
        key(step, "back-tab", 43, "shift")
        if step < 4:
            touch(args.session, "press", "id=outside")
        else:
            key(step, "second-tab", 43)
            key(step, "space", 44)
            touch(args.session, "longpress", "id=outside", "900")

    fresh_sample(args.client_log, 5)
    touch(args.session, "press", "id=outside")
    sample(5, "tapped-outside")
    key(5, "typed-a", 4)
    key(5, "back-tab", 43, "shift")
    key(5, "typed-b", 5)
    (args.out / "trials.json").write_text(json.dumps(trials, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--client-log", type=Path, required=True)
    parser.add_argument("--session", required=True)
    parser.add_argument("--pid", type=int, required=True)
    parser.add_argument("--udid", required=True)
    parser.add_argument("--socket", type=Path, required=True)
    parser.add_argument("--idb-python", required=True)
    parser.add_argument("--hold-ms", type=int, default=0)
    parser.add_argument("--out", type=Path, required=True)
    replay(parser.parse_args())
