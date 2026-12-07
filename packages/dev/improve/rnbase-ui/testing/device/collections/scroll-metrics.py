"""Measure Autocomplete list scrollTop on installed Android and iOS Fabric hosts."""
import argparse
import hashlib
import json
import plistlib
import runpy
import shutil
from pathlib import Path
import subprocess
import sys
import time

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "upstream-e2e"))
from replay import Replay, identified, require


MODULES = [
    "@exports/autocomplete/index.js", "combobox/root/AriaCombobox.native.js", "combobox/list/ComboboxList.native.js",
    "utils/popups/viewport/nativeListViewport.native.js", "utils/popups/viewport/useNativeListHighlightScroll.native.js",
]


class FabricReplay(Replay):
    platform = None

    def rows(self, scene, kind):
        return [row for row in self.events() if row["case"] == scene and row["type"] == kind]

    def measure(self, scene, label):
        before = len(self.rows(scene, "measurement"))
        self.press("measure-list")
        deadline = time.monotonic() + 10
        while True:
            readings = self.rows(scene, "measurement")
            if len(readings) == before + 1:
                break
            require(time.monotonic() < deadline, f"Missing fresh measurement for {scene} {label}")
            time.sleep(.08)
        row = readings[-1].copy()
        bundle = row.pop("bundle")
        if "metro" not in self.report:
            host = "10.0.2.2" if self.platform == "android" else "127.0.0.1"
            modules = MODULES
            if self.args.ios_module:
                modules = [*modules, "combobox/input/ComboboxInput.native.js",
                           "utils/popups/portal/NativeOverlayLayer.native.js"]
            self.verify_bundle({"bundle": bundle}, modules, platform=self.platform, metro_host=host)
        editor = identified(self.device("snapshot"), "editor")
        row["editorValue"] = editor.get("value") or editor.get("text") or ""
        if self.platform == "android":
            row["androidFocus"] = editor.get("focused")
        self.report["cases"].setdefault(scene, {})[label] = row
        self.save()
        print(scene, label, row["scrollTop"], row["editorValue"], flush=True)


class AndroidReplay(FabricReplay):
    platform = "android"

    def device(self, *args):
        result = subprocess.run(["agent-device", *map(str, args), "--platform", "android",
                                 "--serial", self.args.serial, "--session", self.args.session, "--json"],
                                env=self.env, text=True, capture_output=True, timeout=100)
        require(result.returncode == 0, f"{args}: {result.stdout} {result.stderr}")
        return json.loads(result.stdout)["data"]

    def adb(self, *args):
        return subprocess.check_output(["adb", "-s", self.args.serial, *args], text=True, timeout=30).strip()

    def events(self):
        lines = self.adb("logcat", "-d", "--pid=" + self.pid, "-s", "ReactNativeJS:I")
        prefix = "[collection-device] "
        return [json.loads(line.partition(prefix)[2]) for line in lines.splitlines() if prefix + "{" in line]

    def wait_row(self, scene, kind, predicate):
        deadline = time.monotonic() + 10
        while True:
            rows = self.rows(scene, kind)
            if rows and predicate(rows[-1]):
                return rows[-1]
            require(time.monotonic() < deadline, f"{scene}: missing {kind}, last rows {rows[-2:]}")
            time.sleep(0.08)

    def run(self):
        self.device("open", self.args.bundle_id, "--metro-host", "10.0.2.2", "--metro-port", self.port,
                    "--foreground", "--no-test-ime", "--relaunch", "--timeout", 90000)
        try:
            self.device("wait", "id=reset", 45000)
            self.pid = self.adb("shell", "pidof", self.args.bundle_id)
            apk, = [line.removeprefix("package:") for line in self.adb("shell", "pm", "path", self.args.bundle_id)
                    .splitlines() if line.endswith("/base.apk")]
            self.report["apkSha256"] = self.adb("shell", "sha256sum", apk).split()[0]
            self.report["androidApi"] = self.adb("shell", "getprop", "ro.build.version.sdk")
            self.press("reset")
            self.press("editor")
            self.device("wait", "id=measure-list", 8000)
            self.press("prime-scroll")
            self.wait_row("reset", "listScroll", lambda r: abs(r["offset"] - 40) < 1)
            self.measure("reset", "beforeTyping")
            self.adb("shell", "input", "keyboard", "keyevent", "KEYCODE_B")
            self.wait_row("reset", "matches", lambda r: r["first"] == "beta-0" and r["count"] == 25)
            self.measure("reset", "afterTyping")

            self.press("inline")
            self.press("editor")
            self.adb("shell", "input", "keyboard", "keyevent", "KEYCODE_I", "KEYCODE_T", "KEYCODE_E", "KEYCODE_M")
            self.wait_row("inline", "valueChange", lambda r: r["query"] == "item")
            self.press("prime-scroll")
            self.measure("inline", "beforeKeys")
            for index in range(20):
                self.adb("shell", "input", "keyboard", "keyevent", "KEYCODE_DPAD_DOWN")
                self.wait_row("inline", "highlight", lambda r: r["item"] == f"item-{index}" and r["reason"] == "keyboard")
            self.measure("inline", "afterKeys")
            self.report["keyHighlights"] = [r["item"] for r in self.rows("inline", "highlight") if r["reason"] == "keyboard"]
            self.report["nativeText"] = {s: [r["text"] for r in self.rows(s, "nativeChange")] for s in ("reset", "inline")}
            self.save()
        finally:
            self.device("close")


class IOSReplay(FabricReplay):
    platform = "ios"

    def events(self):
        out = subprocess.check_output(["stim", "logs", "--source", "client", "--grep", "collection-device", "--json"],
                                      cwd=self.app, text=True, timeout=20)
        prefix = "[collection-device] "
        messages = (row["msg"] for row in map(json.loads, out.splitlines()) if row["ts"] >= self.started)
        return [json.loads(m[len(prefix):]) for m in messages if m.startswith(prefix)]

    def run(self):
        self.started = time.time_ns() // 1_000_000
        shared = runpy.run_path(str(Path(__file__).resolve().parents[1] / "trigger-disabled-ios/capture.py"))
        udid = self.args.udid
        containers = Path.home() / "Library/Developer/CoreSimulator/Devices" / udid / "data/Containers"
        prefs, = (containers / "Data/Application").glob(f"*/Library/Preferences/{self.args.bundle_id}.plist")
        interpreter = Path(shutil.which("idb")).read_text().splitlines()[0][2:]
        with shared["preserve_preferences"](self.dir, udid):
            original = prefs.read_bytes()
            try:
                settings = plistlib.loads(original)
                settings.update(RCT_jsLocation=f"127.0.0.1:{self.port}", RCT_packager_scheme="http")
                prefs.write_bytes(plistlib.dumps(settings, fmt=plistlib.FMT_BINARY))
                opened = self.device("open", self.args.bundle_id, "--foreground", "--relaunch", "--metro-host", "127.0.0.1",
                                     "--metro-port", self.port, "--timeout", 120000)
                self.report["device"] = {k: opened[k] for k in ("model", "osVersion", "appBundleId")}
                if self.args.ios_module:
                    self.device("wait", "id=begin", 30000)
                    pid, = subprocess.check_output(["pgrep", "-f", f"{udid}/.*/HelloWorld.app/HelloWorld$"], text=True).split()
                    module = self.args.ios_module.resolve()
                    loaded = subprocess.run(["xcrun", "lldb", "--batch", "-p", pid,
                                             "-o", f'process load "{module}"', "-o", "process detach"],
                                            text=True, capture_output=True, timeout=60)
                    (self.dir / "module-load.log").write_text(loaded.stdout + loaded.stderr)
                    require(loaded.returncode == 0 and "Image 0 loaded." in loaded.stdout, "Module load failed")
                    self.report["moduleSha256"] = hashlib.sha256(module.read_bytes()).hexdigest()
                    self.press("begin")
                self.device("wait", "id=reset", 45000)
                with shared["companion"](self.dir, udid) as sock:
                    def hid(usage):
                        subprocess.run([interpreter, shared["HID"], str(sock), udid, str(usage), "--hold-ms", "95"],
                                       check=True, timeout=15)
                    self.press("reset")
                    self.press("editor")
                    self.device("wait", "id=measure-list", 10000)
                    self.press("prime-scroll")
                    self.measure("reset", "beforeTyping")
                    hid(5)  # b
                    self.measure("reset", "afterTyping")
                    self.press("inline")
                    self.press("editor")
                    for usage in (12, 23, 8, 16):  # item
                        hid(usage)
                    self.press("prime-scroll")
                    self.measure("inline", "beforeKeys")
                    for _ in range(20):
                        hid(81)  # Down
                    self.measure("inline", "afterKeys")
                    self.report["downUsages"] = 20
                    self.report["nativeHighlights"] = [r["item"] for r in self.events()
                        if r["case"] == "inline" and r["type"] == "highlight" and r["reason"] == "keyboard"]
                    self.save()
                    if self.args.expect_list_keys:
                        hid(82)  # Up
                        self.measure("inline", "afterUp")
                    elif not self.report["nativeHighlights"]:
                        self.device("press", "id=dispatch-down", "--count", 20, "--interval-ms", 300)
                        self.measure("inline", "afterHandlerControl")
            finally:
                try:
                    if shared["device_state"](udid) != "Shutdown":
                        try:
                            self.device("close", "--shutdown")
                        finally:
                            # A timed-out open can boot this reserved simulator before creating its session.
                            if shared["device_state"](udid) == "Booted":
                                subprocess.run(["xcrun", "simctl", "shutdown", udid], check=True)
                finally:
                    prefs.write_bytes(original)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for name in ("app", "metro", "evidence"):
        p.add_argument("--" + name, type=Path, required=True)
    for name in ("bundle-id", "session"):
        p.add_argument("--" + name, required=True)
    device = p.add_mutually_exclusive_group(required=True)
    device.add_argument("--serial", help="Android emulator serial")
    device.add_argument("--udid", help="Retained iOS simulator UUID")
    p.add_argument("--control", choices=["no-reset", "no-reveal"], help="Expected Android package control")
    p.add_argument("--ios-module", type=Path, help="Load a packed responder in the retained Debug app at Begin")
    p.add_argument("--expect-list-keys", action="store_true", help="Verify UIKit navigation via the packed responder")
    args = p.parse_args()
    if (args.ios_module and not args.udid) or (args.expect_list_keys and not args.ios_module):
        p.error("UIKit responder checks need an iOS device and module")
    if args.serial and not args.serial.startswith("emulator-"):
        p.error("Supply an Android emulator serial")
    if args.udid and args.control:
        p.error("--control identifies an Android package")
    runner = AndroidReplay(args) if args.serial else IOSReplay(args)
    runner.run()
    expectation = "ios-list-keys" if args.expect_list_keys else (args.control or runner.platform)
    subprocess.run(["node", Path(__file__).resolve().parents[2] / "native-conformance/autocomplete-scroll-metrics.node-test.cjs", expectation,
                    runner.dir / "checks.json"], check=True)
