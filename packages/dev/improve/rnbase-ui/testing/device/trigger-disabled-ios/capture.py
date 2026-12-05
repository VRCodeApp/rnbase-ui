"""Replay public Dialog and Popover trigger eligibility on the retained iPhone."""

from contextlib import contextmanager
import json
import os
from pathlib import Path
import plistlib
import runpy
import shutil
import subprocess
import tempfile
import time

HERE = Path(__file__).resolve().parent
DRIVER = runpy.run_path(str(HERE.parent / "retained-field-capture.py"))
HID = HERE.parent / "dialog-ios-trap-tab/hid.py"
CASES = ("editor-control",) + tuple(
    f"{family}-{host}-{state}"
    for family in ("dialog", "popover")
    for host in ("stock", "view")
    for state in ("enabled", "disabled")
)
SYSTEM_DOMAINS = (
    "com.apple.Accessibility.plist", "com.apple.Preferences.plist", "com.apple.keyboard.plist",
    "com.apple.keyboard.preferences.plist", "com.apple.springboard.plist", ".GlobalPreferences.plist",
    "com.apple.FullKeyboardAccess.plist", "com.apple.accessibility.api.plist",
)


def accessibility_signals(data):
    ids = {"trigger", "popup", "popup-title", "before-editor", "after-editor", "open-status"}
    fields = ("identifier", "label", "enabled", "hittable", "type", "kind", "role", "subrole", "rect", "value")
    return [{key: node[key] for key in fields if key in node}
            for node in data["nodes"] if node.get("identifier") in ids]


def device_state(udid):
    groups = json.loads(subprocess.check_output(["xcrun", "simctl", "list", "devices", "-j"]))["devices"]
    return next(row["state"] for group in groups.values() for row in group if row["udid"] == udid)


@contextmanager
def preserve_preferences(run, udid):
    assert device_state(udid) == "Shutdown"
    library = Path.home() / f"Library/Developer/CoreSimulator/Devices/{udid}/data/Library/Preferences"
    original = run / "system-preferences"
    original.mkdir()

    def hashes(directory):
        return {name: DRIVER["sha"](directory / name) if (directory / name).is_file() else None
                for name in SYSTEM_DOMAINS}

    for name in SYSTEM_DOMAINS:
        if (library / name).is_file():
            shutil.copy2(library / name, original / name)
    expected = hashes(original)
    accessibility = plistlib.loads((original / "com.apple.Accessibility.plist").read_bytes())
    focus_preferences = {key: value for key, value in accessibility.items()
                         if "fullkeyboard" in key.lower() or "fka" in key.lower()}
    try:
        yield
    finally:
        assert device_state(udid) == "Shutdown"
        before_restore = hashes(library)
        for name, digest in expected.items():
            if before_restore[name] != digest:
                if digest is None:
                    (library / name).unlink()
                else:
                    shutil.copy2(original / name, library / name)
        assert hashes(library) == expected
        (run / "system-restoration.json").write_text(json.dumps({
            "power": "Shutdown", "matchingPreferences": expected, "fullKeyboardAccessEntries": focus_preferences,
            "restoredDomains": [name for name in expected if before_restore[name] != expected[name]],
        }, indent=2) + "\n")


@contextmanager
def companion(run, udid):
    developer = Path(subprocess.check_output(["xcode-select", "-p"], text=True).strip())
    with tempfile.TemporaryDirectory(prefix="rnbase-trigger-", dir="/tmp") as scratch:
        contents = Path(scratch) / "Contents"
        sdk = contents / "Developer"
        frameworks = sdk / "Library/PrivateFrameworks"
        frameworks.mkdir(parents=True)
        (contents / "Info.plist").symlink_to(developer.parent / "Info.plist")
        (sdk / "usr").symlink_to(developer / "usr")
        (frameworks / "SimulatorKit.framework").symlink_to(developer.parent / "SharedFrameworks/SimulatorKit.framework")
        socket = Path(scratch) / "hid.sock"
        with (run / "hid.log").open("w") as output:
            process = subprocess.Popen(
                ["idb_companion", "--udid", udid, "--only", "simulator", "--grpc-domain-sock", str(socket)],
                env=dict(os.environ, DEVELOPER_DIR=str(sdk)), stdout=output, stderr=output,
            )
            try:
                deadline = time.monotonic() + 35
                while process.poll() is None and not socket.exists() and time.monotonic() < deadline:
                    time.sleep(0.15)
                assert socket.exists() and process.poll() is None
                yield socket
            finally:
                if process.poll() is None:
                    process.terminate()
                    process.wait(timeout=15)


def replay(args, device, records, trials):
    run, udid = args.run, args.udid
    probe = run / "native-state.json"
    probe.unlink(missing_ok=True)
    env = dict(os.environ, SIMCTL_CHILD_DYLD_INSERT_LIBRARIES=str(run / "focus-probe.dylib"),
               SIMCTL_CHILD_RNBASE_TRIGGER_IOS_PROBE=str(probe))
    subprocess.run(["xcrun", "simctl", "launch", "--terminate-running-process", udid, args.app_id],
                   env=env, check=True, timeout=45)
    device("wait", "id=before-editor", 45_000)
    idb = Path(shutil.which("idb"))
    interpreter = idb.read_text().splitlines()[0].removeprefix("#!")

    def fresh():
        settled = time.time() + 0.32
        deadline = time.monotonic() + 12
        while time.monotonic() < deadline:
            if probe.exists() and probe.stat().st_mtime >= settled:
                return json.loads(probe.read_text())
            time.sleep(0.08)
        raise TimeoutError("No fresh UIKit snapshot from the installed app")

    def accessibility(mode, point):
        data = device("snapshot", "--raw", "--observe-only")
        (run / f"{mode}-{point}-ax.json").write_text(json.dumps(data, indent=2) + "\n")
        return accessibility_signals(data)

    with companion(run, udid) as socket:
        def key(usage, shift=False):
            cmd = [interpreter, str(HID), str(socket), udid, str(usage), "--hold-ms", "100"]
            subprocess.run(cmd + (["--shift"] if shift else []), check=True, timeout=25)

        for index, mode in enumerate(CASES):
            if index:
                device("press", "id=next")
            device("wait", "text", mode, 18_000)
            trial = {"mode": mode, "keyboard": []}
            trials.append(trial)

            def keyboard_sample(action, usage=None, shift=False):
                if usage is not None:
                    key(usage, shift)
                state = fresh()
                trial["keyboard"].append({
                    "action": action, "usage": usage, "shift": shift, "focusSystem": state["focusSystem"],
                    "firstResponder": state["firstResponder"], "firstResponderClass": state["firstResponderClass"],
                    "focusedItem": state["focusedItem"], "focusedItemClass": state["focusedItemClass"],
                    "text": {name: state["items"][name]["text"] for name in ("before-editor", "after-editor")},
                })
                print(mode, action, state["firstResponder"], state["focusedItem"], flush=True)

            device("press", "id=before-editor")
            keyboard_sample("touch-before")
            keyboard_sample("type-a", 4)
            keyboard_sample("Tab", 43)
            keyboard_sample("type-b", 5)
            device("press", "id=after-editor")
            keyboard_sample("touch-after")
            keyboard_sample("Shift-Tab", 43, shift=True)
            keyboard_sample("type-c", 6)

            if mode != "editor-control":
                trial["beforeTap"] = {"uiKit": fresh(), "ax": accessibility(mode, "before")}
                trigger = trial["beforeTap"]["uiKit"]["items"]["trigger"]
                x, y, width, height = trigger["frame"]
                point = [round(x + width / 2), round(y + height / 2)]
                action = device("press", *point)
                assert [action["x"], action["y"]] == point, action
                trial["tapPoint"] = point
                trial["afterTap"] = {"uiKit": fresh(), "ax": accessibility(mode, "after")}
                if any(node["identifier"] == "popup-title" for node in trial["afterTap"]["ax"]):
                    device("press", "id=close-popup")
                    device("wait", "text", "Closed", 15_000)
                    trial["afterClose"] = {"uiKit": fresh(), "ax": accessibility(mode, "closed")}
                trial["events"] = [row for row in records() if row.get("value", {}).get("mode") == mode]
            (run / "partial-trials.json").write_text(json.dumps(trials, indent=2) + "\n")

    errors = subprocess.check_output(["stim", "logs", "--errors", "--json"], cwd=run / "app", text=True)
    (run / "runtime-errors.jsonl").write_text(errors)
    assert not errors.strip(), errors


if __name__ == "__main__":
    args = DRIVER["arguments"](__doc__)
    with preserve_preferences(args.run, args.udid):
        DRIVER["capture"](args, HERE, ("dialog", "host", "popover"), "mode", "TRIGGER_IOS ",
                          lambda device, records, trials: replay(args, device, records, trials),
                          open_timeout=240_000)
