import argparse
import json
import os
from pathlib import Path
import subprocess

from verify import VALUE, read_records, verify


def simctl(*args, input=None):
    return subprocess.check_output(["xcrun", "simctl", *args], input=input)


def device_state(udid):
    runtimes = json.loads(simctl("list", "devices", "--json"))["devices"]
    return next(device["state"] for devices in runtimes.values() for device in devices
                if device["udid"] == udid)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("run", type=Path, help="Scratch directory containing the staged app and Metro receipt")
    parser.add_argument("--udid", required=True)
    parser.add_argument("--app-id", required=True)
    parser.add_argument("--menu-gesture", nargs=6, metavar=("X1", "Y1", "X2", "Y2", "X3", "Y3"), required=True)
    args = parser.parse_args()
    args.run = args.run.resolve()
    metro = json.loads((args.run / "metro.json").read_text())
    source = (args.run / "source.txt").read_text().strip()
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}

    def device(name, *command):
        result = subprocess.run(
            ["agent-device", *command, "--platform", "ios", "--udid", args.udid,
             "--session", "rnbase-combobox-paste", "--json"],
            env=env, capture_output=True, text=True, check=False,
        )
        (args.run / f"{name}.json").write_text(result.stdout)
        if result.returncode:
            raise RuntimeError(result.stderr + result.stdout)
        return json.loads(result.stdout)

    def checkpoint(name, text):
        device(name, "wait", "text", text, "10000")
        device(f"{name}-no-option", "wait", "absent", "id=darlinghurst", "5000")

    def expect_editor_value(name):
        editor = device(name, "get", "attrs", "id=paste-editor")["data"]["node"]
        assert editor["value"] == VALUE and editor["focused"], editor

    def capture_client_log():
        result = subprocess.run(
            ["stim", "logs", "--source", "client", "--grep", "combobox-paste-device", "--json"],
            cwd=args.run / "app", capture_output=True, text=True, check=False,
        )
        log = args.run / "paste-client.ndjson"
        log.write_text(result.stdout)
        if result.returncode:
            (args.run / "paste-client-error.txt").write_text(result.stderr)
        return log

    before_state = device_state(args.udid)
    prefs = None
    before_prefs = None
    clipboard = None
    try:
        if before_state == "Shutdown":
            device("boot", "boot", "--timeout", "90000")
        app_data = Path(simctl("get_app_container", args.udid, args.app_id, "data").decode().strip())
        prefs = app_data / "Library" / "Preferences" / f"{args.app_id}.plist"
        before_prefs = prefs.read_bytes() if prefs.exists() else None
        device("open", "open", args.app_id, "--metro-port", str(metro["port"]),
               "--foreground", "--relaunch", "--timeout", "90000")
        checkpoint("initially-closed", "paste | focused | closed | empty")
        clipboard = simctl("pbpaste", args.udid)
        simctl("pbcopy", args.udid, input=VALUE.encode())
        assert simctl("pbpaste", args.udid) == VALUE.encode(), "Wrong simulator clipboard text"
        (args.run / "clipboard-seeded.txt").write_text(VALUE + "\n")
        device("show-system-edit-menu", "gesture", "tap", *args.menu_gesture)
        checkpoint("closed-before-paste", "paste | focused | closed | empty")
        device("edit-menu-image", "screenshot", str(args.run / "edit-menu.png"))
        menu = device("edit-menu", "snapshot", "-i")
        paste, = (node for node in menu["data"]["nodes"]
                  if node.get("role") == "UIKBUndoControl" and node.get("label") == "Paste")
        assert paste["enabled"], paste
        device("activate-paste", "press", f"@{paste['ref']}", "--settle")
        device("paste-opened", "wait", "text", "paste | focused | open | Darlinghurst", "10000")
        device("pasted-option", "wait", "id=darlinghurst", "5000")
        expect_editor_value("pasted-editor")
        device("pasted-image", "screenshot", str(args.run / "pasted.png"))

        device("select-typed", "press", "id=case-typed", "--settle")
        checkpoint("typed-initially-closed", "typed | focused | closed | empty")
        device("type-control", "type", VALUE)
        device("typed-opened", "wait", "id=darlinghurst", "5000")
        expect_editor_value("typed-editor")

        device("select-programmatic", "press", "id=case-programmatic", "--settle")
        checkpoint("programmatic-initially-closed", "programmatic | focused | closed | empty")
        device("programmatic-update", "press", "id=set-programmatic", "--settle")
        device("programmatic-stays-closed", "wait", "absent", "id=darlinghurst", "5000")
        expect_editor_value("programmatic-editor")

        observations = verify(read_records(capture_client_log()), source)
        (args.run / "verified.json").write_text(json.dumps(observations, indent=2) + "\n")
    finally:
        try:
            capture_client_log()
            if clipboard is not None:
                simctl("pbcopy", args.udid, input=clipboard)
                assert simctl("pbpaste", args.udid) == clipboard, "Clipboard restore failed"
                (args.run / "clipboard-restored.txt").write_text("Simulator clipboard restored\n")
        finally:
            device("close", "close", *(("--shutdown",) if before_state == "Shutdown" else ()))
            assert device_state(args.udid) == before_state, "Simulator boot state changed"
            if prefs is not None:
                if before_prefs is None:
                    prefs.unlink(missing_ok=True)
                else:
                    prefs.write_bytes(before_prefs)
                (args.run / "app-preferences-restored.txt").write_text("App preferences restored\n")


if __name__ == "__main__":
    main()
