"""Read stock Fabric host dimensions and focus scroll offsets on Android."""

import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import parse_qs, urlsplit

sys.dont_write_bytecode = True
from capture import package_identity, write_json


def capture(args):
    metro = json.loads(args.metro.read_text())
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}

    def device(*command):
        subprocess.run(["agent-device", *command, "--serial", args.serial, "--platform", "android",
                        "--session", args.session, "--json"], env=env, check=True,
                       stdout=subprocess.DEVNULL, timeout=90)

    def adb(*command):
        return subprocess.check_output(["adb", "-s", args.serial, *command], text=True, timeout=30).strip()

    port = metro["port"]
    device("open", args.app_id, "--relaunch", "--metro-host", "10.0.2.2", "--metro-port", str(port))
    try:
        device("wait", "id=start", "45000")
        pid = adb("shell", "pidof", args.app_id)
        device("press", "id=start")
        editors = []
        for name in ("visuallyHidden", "visuallyHiddenInputPinned", "visible"):
            for policy in ("stock", "optout"):
                button = f"id=continue-{name}-{policy}"
                device("wait", button, "45000")
                hierarchy = adb("shell", "dumpsys", "activity", "-a", args.app_id)
                # Android View.toString() prints the focused flag second in the private flags and
                # the Fabric tag in hex after '#'. Read the view while this exact scene is mounted.
                matches = re.findall(r"ReactEditText\{[0-9a-f]+ \S+ (\S+) [^}\n]*? #([0-9a-f]+)\b", hierarchy)
                if len(matches) != 1:
                    raise ValueError(f"{name} {policy}: expected one mounted ReactEditText, found {matches}")
                flags, tag = matches[0]
                editors.append({"scene": f"{name}-{policy}", "editorTag": int(tag, 16),
                                "focused": flags[1] == "F"})
                device("press", button)
        device("wait", "id=finished", "45000")
        lines = adb("logcat", "-d", "--pid=" + pid, "-s", "ReactNativeJS:I").splitlines()
        events = [json.loads(line.split("HIDDEN_METRICS ", 1)[1]) for line in lines if "HIDDEN_METRICS {" in line]
        start, = [event["data"] for event in events if event["event"] == "start"]
        rows = [event["data"] for event in events if event["event"] == "row"]
        url = urlsplit(start["bundle"])
        if not (url.hostname == "10.0.2.2" and url.port == port and parse_qs(url.query)["platform"] == ["android"]
                and start["fabric"] and start["hermes"] and len(rows) == start["count"]):
            raise ValueError("Unexpected bundle, runtime or number of measurements")
        identity = package_identity(args.app, url._replace(netloc=f"127.0.0.1:{port}").geturl(), port)
        apk, = [line.removeprefix("package:") for line in adb("shell", "pm", "path", args.app_id).splitlines()
                if line.endswith("/base.apk")]
        write_json(args.output, {"identity": identity, "api": adb("shell", "getprop", "ro.build.version.sdk"),
                                "apkSha256": adb("shell", "sha256sum", apk).split()[0], "density": start["density"],
                                "rows": rows, "androidEditors": editors})
    finally:
        device("close")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("app", "metro", "output"):
        parser.add_argument("--" + name, type=Path, required=True)
    for name in ("session", "serial", "app-id"):
        parser.add_argument("--" + name, required=True)
    args = parser.parse_args()
    if not args.serial.startswith("emulator-"):
        parser.error("Select an Android emulator")
    capture(args)
