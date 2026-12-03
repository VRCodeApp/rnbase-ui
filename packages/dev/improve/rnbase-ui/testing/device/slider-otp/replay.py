"""Exercise measured Slider movement and stock TextInput delivery on Android."""

import argparse
import json
import os
from pathlib import Path
from shutil import copyfile
import subprocess
import time


def run(command, **kwargs):
    result = subprocess.run(command, capture_output=True, text=True, timeout=115, **kwargs)
    if result.returncode:
        raise RuntimeError(f"{command}: {result.stdout} {result.stderr}")
    return result.stdout


def main(args):
    if not args.serial.startswith("emulator-"):
        raise ValueError("Use the serial of the owned Android emulator")
    metro = json.loads(args.metro.read_text())
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
    out = args.evidence.resolve()
    out.mkdir()
    started = time.time_ns() // 1_000_000

    def device(*command):
        reply = json.loads(run([
            "agent-device", *map(str, command), "--platform", "android", "--serial", args.serial,
            "--session", "rnbase-slider-otp", "--json",
        ], env=env))
        with (out / "actions.ndjson").open("a") as trace:
            print(json.dumps({"command": command, "reply": reply}), file=trace)
        return reply["data"]

    def capture(step, expected=lambda nodes, state: True):
        deadline = time.monotonic() + 40
        while True:
            snap = device("snapshot")
            nodes = {node.get("identifier"): node for node in snap["nodes"]}
            state = {}
            for scope in ("range", "otp"):
                node = nodes.get(f"{scope}-status", {})
                label = node.get("contentDescription") or node.get("label")
                if label:
                    state[scope] = json.loads(label)
            if len(state) == 2 and expected(nodes, state):
                (out / f"{step}.json").write_text(json.dumps(snap, indent=2) + "\n")
                print(f"{step}: {state}", flush=True)
                return nodes, state
            if time.monotonic() >= deadline:
                raise AssertionError(f"{step}: {state}")
            time.sleep(0.25)

    def point(node, fraction=0.5):
        rect = node["rect"]
        return round(rect["x"] + rect["width"] * fraction), round(rect["y"] + rect["height"] / 2)

    def keyboard_keys(nodes):
        return [node for node in nodes.values()
                if node.get("bundleId") == "com.google.android.inputmethod.latin"
                and node.get("label") == args.soft_key and node.get("hittable")]

    def client_records():
        raw = run(["stim", "logs", "--source", "client", "--grep", r"\[slider-otp\]", "--json"],
                  cwd=args.app)
        return [line for line in raw.splitlines() if json.loads(line)["ts"] >= started]

    def events():
        return [json.loads(json.loads(row)["msg"].split("[slider-otp] ", 1)[1])
                for row in client_records()]

    def android_input(*command):
        result = run(["adb", "-s", args.serial, *command])
        with (out / "actions.ndjson").open("a") as trace:
            print(json.dumps({"command": command, "source": "adb", "result": result}), file=trace)
        return result

    def secondary_mouse(track, before):
        # This optional probe is OS-level input injection. agent-device drives
        # the views and captures their state before and after the mouse event.
        dest = f"/data/local/tmp/rnbase-slider-otp-mouse-{os.getpid()}.dex"
        x, y = point(track, 0.41)
        event_count = len(events())
        android_input("push", str(args.mouse_dex.resolve()), dest)
        try:
            android_input("shell", f"CLASSPATH={dest}", "app_process", "/system/bin",
                          "MouseInput", "secondary", str(x), str(y))
            _, after = capture("after-secondary", lambda _, state:
                               not args.compatibility_touch
                               or state["range"]["commits"] > before["range"]["commits"])
        finally:
            android_input("shell", "rm", dest)
        rows = events()[event_count:]
        controls = [row for row in rows if row["type"] == "slider-control-pointer"
                    and row.get("pointerType") == "mouse" and row.get("button") == 2]
        ancestors = [row for row in rows if row["type"] == "slider-ancestor-pointer"
                     and row.get("pointerType") == "mouse" and row.get("button") == 2]
        if args.compatibility_touch:
            touches = [row for row in rows if row["type"] == "slider-touch"]
            changes = [row for row in rows if row["type"] == "slider-change"]
            assert len(touches) == len(changes) == 1, rows
            assert "button" not in touches[0] and "pointerType" not in touches[0], touches
            assert not controls and not ancestors, rows
            assert changes[0]["reason"] == "track-press" and changes[0]["index"] == 0, changes
            assert after["range"]["range"] == [41, before["range"]["range"][1]], after
            assert after["range"]["commits"] == before["range"]["commits"] + 1, after
            print("Reproduced the stock Android secondary click arriving as a touch and committing.")
            return
        assert after["range"] == before["range"], after
        assert len(controls) == len(ancestors) == 1, "No observable secondary mouse pointer delivery"
        assert controls[0]["identity"] == ancestors[0]["identity"]
        assert controls[0]["target"] == ancestors[0]["target"]

    try:
        device("open", args.bundle_id, "--activity", ".MainActivity", "--relaunch",
               "--metro-host", args.metro_host, "--metro-port", metro["port"],
               "--foreground", "--no-test-ime", "--timeout", 90000)
        nodes, _ = capture("initial", lambda nodes, state: state["range"]["width"] == 240)
        if args.tab_thumb:
            android_input("shell", "input", "keyboard", "keyevent", "KEYCODE_TAB")
            nodes, _ = capture("thumb-tab-focused", lambda nodes, _: nodes["thumb-0"].get("focused") is True)
        track = nodes["track-control"]
        initial_thumb_x, _ = point(nodes["thumb-1"])
        device("press", *point(track, 0.72))
        nodes, state = capture("after-track-press", lambda nodes, state: state["range"]["commits"] == 1)
        value = state["range"]["range"]
        assert value[0] == 20 and 68 <= value[1] <= 76, state
        pressed_thumb = point(nodes["thumb-1"])
        assert pressed_thumb[0] > initial_thumb_x, (pressed_thumb, initial_thumb_x)
        device("swipe", *pressed_thumb, *point(nodes["track-control"], 0.9))
        nodes, state = capture("after-thumb-drag", lambda nodes, state: state["range"]["commits"] == 2)
        value = state["range"]["range"]
        assert value[0] == 20 and 85 <= value[1] <= 95, state
        assert point(nodes["thumb-1"])[0] > pressed_thumb[0], (nodes["thumb-1"], pressed_thumb)
        device("press", *point(nodes["slot-0"]))
        nodes, _ = capture("first-slot-focused", lambda nodes, _: nodes["slot-0"].get("focused") is True)
        device("press", *point(nodes["slot-2"]))
        capture("after-canceled-slot-press")
        device("press", *point(nodes["slot-0"]))
        nodes, _ = capture("entry-focused", lambda nodes, _: nodes["slot-0"].get("focused") is True
                           and (not args.soft_key or len(keyboard_keys(nodes)) == 1))
        if args.soft_key:
            device("press", *point(keyboard_keys(nodes)[0]))
        elif args.ime_key:
            device("press", *args.ime_key)
        else:
            device("type", args.character)
        nodes, state = capture("after-text-delivered", lambda nodes, state:
                               state["otp"]["code"] != "1" and nodes["slot-1"].get("focused") is True)
        rows = events()
        commits = [row for row in rows if row["type"] == "slider-commit"]
        assert [row["reason"] for row in commits] == ["track-press", "drag"], commits
        canceled = [row for row in rows if row["type"] == "otp-press-in" and row["index"] == 2]
        assert len(canceled) == 1 and canceled[0]["prevented"], canceled
        changes = [row for row in rows if row["type"] == "otp-change" and row["index"] == 0]
        assert changes and isinstance(changes[-1].get("eventCount"), int), changes
        values = [row for row in rows if row["type"] == "otp-value"]
        assert values and values[-1]["value"] == state["otp"]["code"], values
        assert values[-1]["identity"] == changes[-1]["identity"], (values[-1], changes[-1])
        if args.soft_key:
            keys = [row for row in rows if row["type"] == "otp-key" and row["index"] == 0]
            assert keys and keys[-1]["key"] == args.soft_key, keys
        if args.mouse_dex:
            secondary_mouse(nodes["track-control"], state)
        for name in ("source-commit.txt", "package-sha256.txt", "resolution.ndjson"):
            copyfile(args.app / name, out / name)
        print("Verified measured native track press, thumb drag, and TextInput delivery.")
    finally:
        try:
            (out / "client.ndjson").write_text("\n".join(client_records()) + "\n")
        finally:
            device("close")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--metro-host", default="127.0.0.1")
    parser.add_argument("--serial", required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--bundle-id", default="com.helloworld")
    parser.add_argument("--character", default="a")
    ime = parser.add_mutually_exclusive_group()
    ime.add_argument("--ime-key", type=int, nargs=2, metavar=("X", "Y"))
    ime.add_argument("--soft-key", help="Tap a labeled key on the Android Google keyboard")
    parser.add_argument("--mouse-dex", type=Path)
    parser.add_argument("--compatibility-touch", action="store_true",
                        help="Reproduce stock Android's known secondary-button fallback to touch")
    parser.add_argument("--tab-thumb", action="store_true",
                        help="Send an Android keyboard Tab and check the first thumb has input focus")
    args = parser.parse_args()
    if args.compatibility_touch and not args.mouse_dex:
        parser.error("--compatibility-touch requires --mouse-dex")
    main(args)
