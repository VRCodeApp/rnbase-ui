"""Replay NumberFieldRoot 2686 on the installed Android app with the system clipboard."""
import argparse
import subprocess
import sys
import time
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / "upstream-e2e"))
from replay import Replay, require  # noqa: E402
from run import NUMERALS, Collector  # noqa: E402

APP = "com.rnbaseui.hoveraudit"
MODULES = ["number-field/input/useNativeNumberFieldInput.native.js",
           "number-field/input/NumberFieldInput.native.js"]
CTRL, KEY_A, KEY_V = "113", "29", "50"


class PasteReplay(Replay):
    def __init__(self, args):
        super().__init__(args)
        self.collector = Collector(8896)
        self.report["platform"] = "android"

    def adb(self, *args):
        return subprocess.check_output(["adb", "-s", self.args.serial, *args], text=True, timeout=90)

    def nodes(self):
        reply = subprocess.run(["agent-device", "snapshot", "--platform", "android", "--serial", self.args.serial,
                                "--session", self.args.session, "--json"], env=self.env, capture_output=True,
                               text=True, timeout=180)
        require(reply.returncode == 0, reply.stdout + reply.stderr)
        import json
        return json.loads(reply.stdout)["data"]["nodes"]

    def node(self, identifier):
        deadline = time.monotonic() + 90
        while True:
            node = next((n for n in self.nodes() if n.get("identifier") == identifier), None)
            if node is not None:
                return node
            require(time.monotonic() < deadline, "No " + identifier)

    def tap(self, identifier):
        rect = self.node(identifier)["rect"]
        self.adb("shell", "input", "mouse", "tap", str(int(rect["x"] + rect["width"] / 2)),
                 str(int(rect["y"] + rect["height"] / 2)))
        self.steps.append({"action": "tap " + identifier})
        time.sleep(1.5)

    def combination(self, key):
        self.adb("shell", "input", "keyboard", "keycombination", CTRL, key)
        self.steps.append({"action": "Ctrl+" + {KEY_A: "A", KEY_V: "V"}[key]})
        time.sleep(1.5)

    def records(self, event):
        unique = {e["seq"]: e for e in self.collector.events if e["event"] == event}
        return [unique[seq] for seq in sorted(unique)]

    def changes(self):
        return [{"value": e["value"], "reason": e["reason"]} for e in self.records("change")]

    def number(self):
        for name, text in NUMERALS.items():
            self.tap("reset")
            self.tap("copy-" + name)
            self.tap("number")
            before = self.changes()
            self.combination(KEY_A)
            self.combination(KEY_V)
            wanted = [*before, {"value": 123, "reason": "input-paste"}]
            deadline = time.monotonic() + 30
            while True:
                shown = self.node("number")
                shown = shown.get("text") or shown.get("label")
                if shown == text and self.changes() == wanted:
                    break
                require(time.monotonic() < deadline,
                        f"{name}: expected {text} {wanted}, observed {shown} {self.changes()}")
            self.steps.append({"step": name, "number": shown, "change": wanted[-1]})

    def run(self):
        self.steps = []
        entry = self.report["cases"]["number"] = {"steps": self.steps}
        try:
            self.adb("shell", "am", "force-stop", APP)
            subprocess.run(["agent-device", "open", APP, "--activity", ".MainActivity", "--metro-host", "10.0.2.2",
                            "--metro-port", str(self.port), "--no-test-ime", "--foreground", "--platform", "android",
                            "--serial", self.args.serial, "--session", self.args.session],
                           env=self.env, check=True, capture_output=True, timeout=240)
            self.node("number")
            self.number()
            entry["status"] = "passed"
        except AssertionError as error:
            entry["status"], entry["failure"] = "failed", str(error)[:900]
        entry["callbacks"] = self.changes()
        if ready := self.records("ready"):
            self.verify_bundle(ready[-1], MODULES, platform="android", metro_host="10.0.2.2")
        self.save()
        print("number", entry["status"], entry.get("failure", ""), flush=True)
        return entry["status"] == "passed"

    def save(self):
        import json
        (self.dir / "report.json").write_text(json.dumps(self.report, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("app", "metro", "evidence"):
        parser.add_argument("--" + flag, type=Path, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--session", default="rn-sonnet-combobox-text-android")
    sys.exit(0 if PasteReplay(parser.parse_args()).run() else 1)
