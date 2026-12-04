import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import time

from PIL import Image


def verify(trials, window, directory):
    expected = [("Select", 8), ("Combobox", 8), ("Select", 0), ("Combobox", 0)] * 2
    assert [(row["name"], row["selected"]) for row in trials] == expected
    for step, trial in enumerate(trials):
        name, selected = expected[step]
        assert (trial["step"], trial["highlighted"]) == (step, [selected]), (name, trial)
        viewport, first, row = (trial[key] for key in ("viewport", "first", "row"))
        assert (viewport["height"], row["height"], trial["content"]) == (100, 30, 360)
        assert row["y"] == first["y"] + selected * row["height"]
        assert viewport["y"] - first["y"] == trial["offset"]
        assert viewport["y"] - 1 <= row["y"], trial
        assert row["y"] + row["height"] <= viewport["y"] + viewport["height"] + 1, trial
        if selected == 0:
            assert trial["offset"] == 0
        with Image.open(directory / f"step-{step}.png") as image:
            scale_x = image.width / window["width"]
            scale_y = image.height / window["height"]
            x = round((row["x"] + row["width"] - 12) * scale_x)
            pixels = image.convert("RGB")
            for y in (row["y"] + 2, row["y"] + row["height"] / 2, row["y"] + row["height"] - 2):
                assert pixels.getpixel((x, round(y * scale_y))) == (0, 160, 96), (step, y)
            neighbor_y = row["y"] + (-15 if selected else row["height"] + 15)
            assert pixels.getpixel((x, round(neighbor_y * scale_y))) == (221, 221, 221), step


def replay(metro, session, udid, directory):
    log = Path(metro["logsDir"]) / "client.ndjson"
    marker = "POPUP_REVEAL "

    def events():
        found = []
        for line in log.read_text().splitlines() if log.exists() else []:
            try:
                message = json.loads(line).get("msg", "")
            except json.JSONDecodeError:
                continue
            if message.startswith(marker):
                event = json.loads(message[len(marker):])
                if event["event"] == "ready" and event["step"] == 0:
                    found.clear()
                found.append(event)
        return found

    def wait_for(kind, step, *, count=1, **fields):
        deadline = time.monotonic() + 35
        while time.monotonic() < deadline:
            matches = [
                event for event in events()
                if event["event"] == kind and event["step"] == step
                and all(event.get(key) == value for key, value in fields.items())
            ]
            if len(matches) >= count:
                return matches[-1]
            time.sleep(0.15)
        raise AssertionError((kind, step, events()[-4:]))

    def device(*args):
        subprocess.run(
            ["agent-device", *map(str, args), "--platform", "ios", "--udid", udid,
             "--session", session, "--json"],
            env={**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]},
            check=True, stdout=subprocess.DEVNULL, timeout=60,
        )

    directory.mkdir(parents=True, exist_ok=True)
    runtime = wait_for("ready", 0, fabric=True)
    trials = []
    for step in range(8):
        wait_for("ready", step)
        device("press", "id=trigger", "--settle")
        wait_for("open", step, next=True)
        trial = wait_for("geometry", step, count=4)
        device("screenshot", directory / f"step-{step}.png")
        trials.append(trial)
        if step < 7:
            view = trial["viewport"]
            device("press", round(view["x"] + view["width"] / 2), round(view["y"] + 16), "--settle")
            wait_for("open", step, next=False)
            device("press", "id=next", "--settle")
    receipt = {"runtime": runtime, "trials": trials}
    (directory / "observations.json").write_text(json.dumps(receipt, indent=2) + "\n")
    return receipt


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path, help="Directory containing observations.json and the screenshots")
    parser.add_argument("--metro", type=Path, help="Stim start JSON for live capture")
    parser.add_argument("--session")
    parser.add_argument("--udid")
    args = parser.parse_args()
    if args.metro:
        if not args.session or not args.udid:
            parser.error("Live capture requires --session and --udid")
        receipt = replay(json.loads(args.metro.read_text()), args.session, args.udid, args.directory)
    else:
        receipt = json.loads((args.directory / "observations.json").read_text())
        if "fixtureSha256" in receipt:
            fixture = Path(__file__).with_name("App.jsx.template").read_bytes()
            assert hashlib.sha256(fixture).hexdigest() == receipt["fixtureSha256"]
    assert receipt["runtime"]["fabric"]
    verify(receipt["trials"], receipt["runtime"]["window"], args.directory)
    print("Verified eight popup openings, selected-row bounds and painted highlights.")
