"""Capture first-responder, selected range and replacement typing after an invalid Form submit."""
import re
import subprocess
from pathlib import Path
import runpy

HERE = Path(__file__).resolve().parent
driver = runpy.run_path(str(HERE.parent / "retained-field-capture.py"))


def measure(args, device, records, trials):
    processes = subprocess.check_output(
        ["xcrun", "simctl", "spawn", args.udid, "launchctl", "list"], text=True
    )
    pid, = [line.split()[0] for line in processes.splitlines()
            if "UIKitApplication:" + args.app_id in line and line.split()[0].isdigit()]
    probe = (HERE.parent / "number-field-stepper-ios/editor.lldb").read_text()
    script = args.run / "editor.lldb"

    def checkpoint(phase):
        editors = {}
        for key in ("number", "required", "outside"):
            script.write_text(probe.replace('@"number"', f'@"{key}"'))
            result = subprocess.run(
                ["xcrun", "lldb", "--batch", "-p", pid, "-s", str(script)],
                check=True, capture_output=True, text=True, timeout=65,
            )
            match = re.search(r"^FIELD[|]([^|]+)[|]([01])[|]([^|]*)[|](-?\d+)[|](-?\d+)$", result.stdout, re.M)
            if not match:
                raise RuntimeError(f"Missing native editor measurement for {key}")
            kind, focused, text, left, right = match.groups()
            editors[key] = dict(kind=kind, focused=focused == "1", text=text, selection=[int(left), int(right)])
        trials.append(dict(phase=phase, editors=editors, events=records()))

    device("press", "id=outside", "--settle")
    device("press", "id=submit", "--settle")
    checkpoint("invalid")
    device("type", "7")
    checkpoint("replacement")
    device("press", "id=submit", "--settle")
    checkpoint("next-invalid")
    device("type", "8")
    device("press", "id=submit", "--settle")
    checkpoint("accepted")


if __name__ == "__main__":
    from functools import partial

    args = driver["arguments"](__doc__)
    driver["capture"](args, HERE, ("form", "field", "button"), "submit", "FORM_SELECTION ", partial(measure, args))
