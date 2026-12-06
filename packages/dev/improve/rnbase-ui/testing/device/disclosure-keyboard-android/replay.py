"""Verify installed Accordion and Collapsible activation through Android's input dispatcher."""
import argparse
import json
from pathlib import Path
import re
import subprocess
import sys
import time

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "upstream-e2e"))
from replay import Replay, require


class DisclosureReplay(Replay):
    def adb(self, *args):
        return subprocess.check_output(["adb", "-s", self.args.serial, *args], text=True, timeout=20)

    def agent(self, *args):
        raw = subprocess.check_output(
            ["agent-device", *map(str, args), "--platform", "android", "--serial", self.args.serial,
             "--session", self.args.session, "--json"], text=True, timeout=30)
        return json.loads(raw)["data"]

    def event(self, kind, step):
        limit = ["-t", "160"] if kind == "sample" else []
        rows = self.adb("logcat", "-d", *limit, "-v", "epoch", "--pid=" + self.pid, "-s", "ReactNativeJS:I").splitlines()
        for line in reversed(rows):
            if "DISCLOSURE " in line:
                sample = json.loads(line.split("DISCLOSURE ", 1)[1])
                if sample["step"] == step and sample["event"] == kind:
                    return {**sample, "logTime": float(line.split()[0])}

    def wait(self, read, predicate, label):
        deadline = time.monotonic() + 8
        while True:
            value = read()
            if value is not None and predicate(value):
                return value
            require(time.monotonic() < deadline, f"{label}: last observation {value}")
            time.sleep(.12)

    def snapshot(self):
        nodes = self.agent("snapshot")["nodes"]
        ours = {n["identifier"]: n for n in nodes if n.get("bundleId") == self.args.bundle_id
                and n.get("visibleToUser") and n.get("identifier")}
        trigger = ours["trigger"]
        return {"focused": bool(trigger.get("focused")), "enabled": trigger.get("enabled"),
                "visiblePanel": "panel-content" in ours}

    def focused_view(self):
        dump = self.adb("shell", "dumpsys", "activity", "-a", self.args.bundle_id)
        match = re.search(r"ReactViewGroup\{([0-9a-f]+) \S+ (\.F\S+) [^}\n]*? #([0-9a-f]+)\b", dump)
        if match:
            return {"identity": match[1], "tag": int(match[3], 16), "flags": match[2]}

    def observed(self, step, changes, presses=0):
        opened = bool(changes and changes[-1])
        return self.wait(lambda: self.event("sample", step),
                         lambda s: s["changes"] == changes and s["mounted"] == s["expanded"] == opened
                         and s["presses"] == presses, "panel state and callbacks")

    def run(self):
        self.pid = self.adb("shell", "pidof", self.args.bundle_id).strip()
        require(self.pid.isdecimal(), "Launch the installed disclosure fixture before replay")
        self.report["androidApi"] = self.adb("shell", "getprop", "ro.build.version.sdk").strip()
        package_paths = self.adb("shell", "pm", "path", self.args.bundle_id).splitlines()
        base_apk, = [line.removeprefix("package:") for line in package_paths if line.endswith("/base.apk")]
        self.report["apkSha256"] = self.adb("shell", "sha256sum", base_apk).split()[0]
        self.report["systemImage"] = self.adb("shell", "getprop", "ro.build.fingerprint").strip()
        dpi = int(self.adb("shell", "wm", "density").split()[-1])
        for step, name in enumerate(("accordion", "accordion-view", "collapsible", "disabled", "pressable")):
            self.agent("press", "id=start")
            ready = self.wait(lambda: self.event("ready", step), lambda r: r["scenario"] == name, name)
            require(ready["hermes"] and ready["fabric"], "Expected installed Hermes and Fabric")
            if step == 0:
                self.verify_bundle({"bundle": ready["scriptURL"]}, [
                    "@exports/accordion/index.js", "@exports/collapsible/index.js",
                    "accordion/trigger/AccordionTrigger.js", "accordion/panel/AccordionPanel.native.js",
                    "collapsible/trigger/CollapsibleTrigger.js", "collapsible/panel/CollapsiblePanel.native.js",
                ], platform="android", metro_host="10.0.2.2")

            changes = []
            self.observed(step, changes)
            self.adb("shell", "input", "keyboard", "keyevent", "KEYCODE_TAB")
            initial = self.snapshot()
            require(initial["focused"] == (name != "disabled") and initial["enabled"] == (name != "disabled")
                    and not initial["visiblePanel"], str(initial))
            view = self.focused_view()
            result = {"tab": initial, "view": view, "keys": []}
            self.report["cases"][name] = result
            presses = 0
            for key in ("SPACE", "ENTER"):
                for _ in range(2):
                    row = {"key": key}
                    if key == "SPACE" and name != "disabled":
                        cmd = ["adb", "-s", self.args.serial, "shell", "input", "keyboard", "keyevent",
                               "--duration", "4000", "KEYCODE_SPACE"]
                        with subprocess.Popen(cmd) as holding:
                            pressed = self.wait(self.focused_view, lambda v: v["flags"][3] == "P", "native key down")
                            require(pressed["identity"] == view["identity"], "A different View received the key")
                            initial_time = self.event("sample", step)["logTime"]
                            held = self.wait(lambda: self.event("sample", step),
                                             lambda s: s["logTime"] > initial_time, "fresh sample during key down")
                            during = self.focused_view()
                            require(holding.poll() is None and during and during["identity"] == pressed["identity"]
                                    and during["flags"][3] == "P", f"{name}: released before the held sample")
                            require(held["changes"] == changes and held["presses"] == presses
                                    and held["expanded"] == held["mounted"] == bool(changes and changes[-1]),
                                    f"{name} changed during the held key: {held}")
                            row["held"] = {"flags": during["flags"], "changes": held["changes"],
                                           "mounted": held["mounted"], "presses": held["presses"]}
                            require(holding.wait(timeout=5) == 0, "Android key injection failed")
                    else:
                        self.adb("shell", "input", "keyboard", "keyevent", "KEYCODE_" + key)
                    if name == "pressable":
                        presses += 1
                    elif name != "disabled":
                        changes = [*changes, not changes[-1] if changes else True]
                    settled = self.observed(step, changes, presses)
                    snapshot = self.snapshot()
                    require(snapshot["visiblePanel"] == settled["mounted"] and snapshot["focused"] == initial["focused"],
                            f"{name} {key}: {snapshot}, {settled}")
                    if initial["focused"]:
                        current = self.focused_view()
                        require(current and current["identity"] == view["identity"] and current["flags"][3] != "P",
                                f"Unexpected View after release: {current}")
                    row.update(changes=settled["changes"], expanded=settled["expanded"],
                               presses=settled["presses"], **snapshot)
                    result["keys"].append(row)
                    self.save()
            print("Passed", name, flush=True)
            if step < 4:
                # The shared iPhone fixture hides its Next trial touch region from keyboard traversal.
                self.agent("press", round(78 * dpi / 160), round(555 * dpi / 160))
                self.wait(lambda: self.event("start", step + 1), lambda _: True, "next trial")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("app", "metro", "evidence"):
        parser.add_argument("--" + flag, required=True, type=Path)
    for flag in ("serial", "session", "bundle-id"):
        parser.add_argument("--" + flag, required=True)
    DisclosureReplay(parser.parse_args()).run()
