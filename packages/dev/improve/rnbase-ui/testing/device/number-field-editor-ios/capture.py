"""Replay NumberField through the retained iOS simulator's stock TextInput."""
import argparse
from functools import partial
import json
import os
from pathlib import Path
import re
import runpy
import subprocess
import time

HERE = Path(__file__).resolve().parent
DRIVER = runpy.run_path(str(HERE.parent / "retained-field-capture.py"))
PREFIX = "NUMBER_EDITOR "


def measure(args, device, records, trials):
    runtime = next(event["value"] for event in records() if event["event"] == "ready")
    metro = json.loads((args.run / "metro.json").read_text())
    identity = DRIVER["bundle_identity"](
        args.run / "app", args.run / "archives", runtime, metro["port"], HERE, ("number-field",)
    )
    (args.run / "identity.json").write_text(json.dumps(identity, indent=2) + "\n")
    processes = subprocess.check_output(
        ["xcrun", "simctl", "spawn", args.udid, "launchctl", "list"], text=True
    )
    pid, = [line.split()[0] for line in processes.splitlines()
            if "UIKitApplication:" + args.app_id in line and line.split()[0].isdigit()]
    socket = args.run / "editor-hid.sock"
    developer = Path(subprocess.check_output(["xcode-select", "-p"], text=True).strip())
    isolated = args.run / "idb-xcode" / "Contents" / "Developer"
    frameworks = isolated / "Library" / "PrivateFrameworks"
    frameworks.mkdir(parents=True, exist_ok=True)
    for link, source in (
        (isolated.parent / "Info.plist", developer.parent / "Info.plist"),
        (isolated / "usr", developer / "usr"),
        (frameworks / "SimulatorKit.framework", developer.parent / "SharedFrameworks/SimulatorKit.framework"),
    ):
        if not link.is_symlink():
            link.symlink_to(source)
    env = dict(os.environ, DEVELOPER_DIR=str(isolated))
    with (args.run / "hid.log").open("w") as log:
        companion = subprocess.Popen(
            ["idb_companion", "--udid", args.udid, "--only", "simulator", "--grpc-domain-sock", str(socket)],
            env=env, stdout=log, stderr=subprocess.STDOUT,
        )
        try:
            deadline = time.monotonic() + 10
            while not socket.exists():
                if companion.poll() is not None or time.monotonic() >= deadline:
                    raise RuntimeError("HID companion did not start. See hid.log.")
                time.sleep(0.05)
            replay(args, device, records, trials, pid, socket)
        finally:
            companion.terminate()
            companion.wait(timeout=10)
            socket.unlink(missing_ok=True)


def replay(args, device, records, trials, pid, socket):
    script = args.run / "editor.lldb"
    setup = (HERE / "editors.lldb").read_text()
    state = (HERE / "state.lldb").read_text()
    hid = HERE.parent / "dialog-ios-trap-tab" / "hid.py"
    cursor = 0
    current = None

    def probe(operation=""):
        script.write_text(setup + "\n" + operation + "\n" + state + "\nprocess detach\n")
        command = ["xcrun", "lldb", "--batch", "-p", pid, "-s", str(script)]
        try:
            result = subprocess.run(command, capture_output=True, text=True, timeout=55)
        except subprocess.TimeoutExpired:
            if operation:
                raise
            result = subprocess.run(command, capture_output=True, text=True, timeout=55)
        match = re.search(r"^NUMBER_UIKIT (.+)$", result.stdout, re.M)
        if result.returncode or not match:
            raise RuntimeError(result.stdout + result.stderr)
        editors = json.loads(match[1])
        assert set(editors) == {"number", "outside"}, editors
        assert all(row["kind"] == "RCTUITextField" for row in editors.values()), editors
        return editors

    def sample(step, action, immediate=None):
        nonlocal cursor
        editors = probe()
        events = records()
        trial = dict(step=step, action=action, editors=editors,
                     events=[row for row in events[cursor:] if row["name"] == current])
        if immediate is not None:
            trial["immediate"] = immediate
        trials[-1]["steps"].append(trial)
        cursor = len(events)
        print(current, step, editors["number"], flush=True)

    def press(target, step):
        device("press", f"id={target}", "--settle")
        sample(step, {"tap": target})

    def start(name, focus="number"):
        nonlocal current
        if current is not None:
            device("press", "id=next", "--settle")
        current = name
        trials.append({"name": name, "steps": []})
        device("wait", f"id={name}", 15000)
        press(focus, "focus")

    def key(step, *usages):
        events = []
        for entry in usages:
            usage, modifier = (entry, None) if isinstance(entry, int) else entry
            command = [args.idb_python, str(hid), str(socket), args.udid, str(usage)]
            if modifier:
                command.append("--" + modifier)
            subprocess.run(command, check=True, timeout=25)
            events.append(dict(usage=usage, modifier=modifier))
        sample(step, {"hid": events})

    def editor(step, method, text=None, target="number"):
        quoted = json.dumps(text, ensure_ascii=False) if text is not None else None
        length = len((text or "").encode("utf-16-le")) // 2
        invocation = {
            "insert": f"insertText:@{quoted}",
            "mark": f"setMarkedText:@{quoted} selectedRange:NSMakeRange({length},0)",
            "unmark": "unmarkText",
        }[method]
        immediate = probe(f"expression -l objc++ -- (void)[${target} {invocation}]")
        sample(step, {"uikit": method, "text": text, "target": target}, immediate)

    select_all = (4, "meta")
    percent = (34, "shift")
    open_paren, close_paren = (38, "shift"), (39, "shift")

    def signed_trials():
        start("sign-repeat")
        key("end", select_all, 79)
        key("rejected-sign", 45)
        key("middle", 80)
        key("rejected-middle-sign", 45)
        key("ordinary-digit", 37)

        start("sign-replace")
        key("selected-sign", select_all, 80, (79, "shift"))
        key("replacement-sign", 45)
        key("ordinary-digit", 37)

        start("sign-replace-all")
        key("selected-value", select_all)
        key("replacement-sign", 45)
        key("typed-negative", 36)
        press("outside", "blur")

    def earlier_trials():
        start("percent")
        editor("unicode-minus", "insert", "−")
        key("select-minus", select_all)
        editor("fullwidth-plus", "insert", "＋")
        editor("fullwidth-digit", "insert", "１")
        editor("permille", "insert", "‰")
        press("outside", "blur-permille")
        press("number", "refocus")
        key("ascii-percent", select_all, 30, percent)
        press("outside", "blur-percent")

        start("decimal-scale")
        key("middle", select_all, 80, 79)
        key("rejected-percent", percent)
        editor("rejected-permille", "insert", "‰")
        key("middle-digit", 38)
        press("outside", "blur")

        for name in ("accounting-negative", "accounting-out-of-range",
                     "accounting-nonnegative", "currency-standard"):
            start(name)
            key("open", open_paren)
            key("digit", 34)
            key("close", close_paren)
            press("outside", "blur")

        start("german")
        key("comma", select_all, 79, 54)
        key("repeated-comma", 54)
        key("first-group", 80, 55)
        key("second-group", 55)
        key("fraction", 79, 31)
        press("outside", "blur")

        start("polish")
        key("group-space", 30, 44)
        key("group-digits", 31, 32, 33)
        press("outside", "blur")

        start("nan")
        press("outside", "blur")

    if args.from_sign:
        for name in (
            "decimal-scale", "accounting-negative", "accounting-out-of-range",
            "accounting-nonnegative", "currency-standard", "german", "polish", "nan", "sign-repeat",
        ):
            device("press", "id=next")
            device("wait", f"id={name}", 15000)
    else:
        earlier_trials()

    signed_trials()
    press("number", "refocus")
    key("select-for-unkeyed-dash", select_all)
    editor("unkeyed-dash", "insert", "—5")

    start("focus-selection", "outside")
    key("outside-digit", 37)
    press("focus-number", "focus-with-stock-selection")
    key("replace-selected-value", 36)
    press("outside", "blur")

    start("mark-number")
    editor("marked-valid", "mark", "１")
    editor("extended-mark", "mark", "１２")
    editor("committed-mark", "unmark")
    editor("marked-invalid", "mark", "a")
    key("delete-invalid-mark", 42)
    key("digits-after-mark", 32)
    press("outside", "blur")

    start("raw-control", "outside")
    key("raw-ascii", percent, open_paren, 45)
    editor("raw-permille", "insert", "‰", "outside")
    editor("raw-mark", "mark", "a", "outside")
    key("raw-delete-mark", 42)

    start("decimal-bulk")
    key("select", select_all)
    editor("bulk-scaled-insert", "insert", "25%")
    press("outside", "blur")

    start("english-space")
    key("group-space", 30, 44)
    key("ordinary-digits", 31, 32, 33)
    press("outside", "blur")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=lambda p: Path(p).resolve())
    parser.add_argument("--udid", required=True)
    parser.add_argument("--app-id", default="dev.improve.rnbase.fabric21dff9")
    parser.add_argument("--idb-python", required=True)
    parser.add_argument("--from-sign", action="store_true")
    args = parser.parse_args()
    DRIVER["capture"](
        args, HERE, ("number-field",), "percent", PREFIX, partial(measure, args),
        open_timeout=240000, open_flags=("--no-post-gesture-stabilization",),
    )
