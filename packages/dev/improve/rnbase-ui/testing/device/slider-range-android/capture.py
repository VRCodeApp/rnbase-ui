"""Read the stock adjustable node and public callback across each pinned Slider key sequence."""

import argparse
import json
import math
from pathlib import Path
import re
import subprocess
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "upstream-e2e"))
from replay import Replay, require


class RangeReplay(Replay):
    def agent(self, *command):
        reply = subprocess.run(["agent-device", *command, "--platform", "android", "--serial",
                                self.args.serial, "--session", self.args.session, "--json"],
                               env=self.env, capture_output=True, text=True, timeout=60)
        require(reply.returncode == 0, reply.stdout + reply.stderr)

    def adb(self, *command):
        return subprocess.check_output(["adb", "-s", self.args.serial, *command], text=True, timeout=45)

    def capture(self, scene, key):
        self.agent("open", self.args.app_id, "--relaunch", "--metro-host", "10.0.2.2",
                   "--metro-port", str(self.port))
        self.agent("wait", "id=choose-" + scene, "25000")
        self.agent("press", "id=choose-" + scene)
        self.agent("wait", "id=thumb", "10000")
        pid = self.adb("shell", "pidof", self.args.app_id).strip()
        self.adb("shell", "am", "force-stop", "com.callstack.agentdevice.snapshothelper")
        log = self.adb("shell", "uiautomator", "runtest", "/system/framework/android.test.runner.jar",
                       "/system/framework/android.test.base.jar", self.args.jar, "-c",
                       "rnbase.audit.SliderRangeTest#testRange", "-e", "app", self.args.app_id,
                       "-e", "key", "KEYCODE_DPAD_" + key.upper())
        require("OK (1 test)" in log, log)
        nodes = json.loads(re.search(r"sliderRange=(\{[^\n]+\})", log)[1])
        logs = self.adb("logcat", "-d", "--pid=" + pid, "-s", "ReactNativeJS:I")
        marker = "SLIDER_RANGE "
        events = [json.loads(line.split(marker, 1)[1]) for line in logs.splitlines() if marker in line]
        ready = next(e["data"] for e in events if e["event"] == "ready")
        require(ready["scene"] == scene and ready["fabric"] and ready["hermes"], str(ready))
        if "metro" not in self.report:
            self.verify_bundle(ready, ["@exports/slider/index.js", "slider/root/SliderRoot.native.js",
                                       "slider/thumb/SliderThumb.native.js", "slider/control/SliderControl.native.js",
                                       "internals/NativeHardwareKeyScope.native.js"],
                               platform="android", metro_host="10.0.2.2")
        return {"nodes": nodes, "changes": [e["data"] for e in events if e["event"] == "change"]}

    def validate(self, result, off_step):
        nodes = result["nodes"]
        before, after, maximum = (5.4698, 6, 10) if off_step else (.2, .3, 1)
        require(result["changes"] == [{"value": after, "reason": "keyboard"}], str(result["changes"]))
        require(nodes["sameNode"] and nodes["refreshed"] == nodes["after"], str(nodes))
        for phase, expected in (("initial", before), ("tab", before), ("after", after), ("refreshed", after)):
            sample = nodes[phase]
            range_type = 0 if self.args.stock_range or expected == int(expected) else 1
            current = int(expected) if self.args.stock_range else expected
            require(sample["type"] == range_type and math.isclose(sample["current"], current, abs_tol=1e-6)
                    and sample["min"] == 0 and sample["max"] == maximum, f"{phase}: {sample}")
            require(sample["class"] == "android.widget.SeekBar", str(sample))
            require(sample["focused"] == (phase != "initial"), f"{phase}: {sample}")

    def run(self):
        self.report["androidApi"] = self.adb("shell", "getprop", "ro.build.version.sdk").strip()
        apk, = [line.removeprefix("package:") for line in self.adb("shell", "pm", "path", self.args.app_id).splitlines()
                if line.endswith("/base.apk")]
        self.report["apkSha256"] = self.adb("shell", "sha256sum", apk).split()[0]
        self.report["stockRangeControl"] = self.args.stock_range
        cases = [(f"{direction}-{orientation}", key) for direction in ("ltr", "rtl")
                 for orientation in ("horizontal", "vertical")
                 for key in (("right" if direction == "ltr" else "left"), "up")]
        for scene, key in [*cases, ("off-step", "right")]:
            name = scene + "-" + key
            result = self.capture(scene, key)
            self.report["cases"][name] = result
            self.save()
            self.validate(result, scene == "off-step")
            print(name, "passed", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("app", "metro", "evidence"):
        parser.add_argument("--" + name, type=Path, required=True)
    for name in ("serial", "session", "app-id", "jar"):
        parser.add_argument("--" + name, required=True)
    parser.add_argument("--stock-range", action="store_true", help="Expect RN's integer range from the isolated control")
    args = parser.parse_args()
    if not args.serial.startswith("emulator-"):
        parser.error("Select an Android emulator")
    RangeReplay(args).run()
