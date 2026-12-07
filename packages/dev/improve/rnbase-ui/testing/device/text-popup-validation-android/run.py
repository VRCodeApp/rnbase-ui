"""Replay the pinned text-popup Field validation modes on installed Android Fabric."""
import argparse
import json
import re
from pathlib import Path
import subprocess
import sys
import time

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "upstream-e2e"))
from replay import Replay, identified, require

SCENES = {f"{family}-{mode}": line for family, lines in (
    ("autocomplete", (3182, 3227, 3260)), ("combobox", (13312, 13359, 13398)))
    for mode, line in zip(("onSubmit", "onChange", "onBlur"), lines)}


class AndroidValidation(Replay):
    def adb(self, *args):
        return subprocess.check_output(["adb", "-s", self.args.serial, *args], text=True, timeout=30).strip()

    def device(self, *args):
        result = subprocess.run(["agent-device", *map(str, args), "--session", self.args.session,
                                 "--platform", "android", "--serial", self.args.serial, "--json"],
                                env=self.env, text=True, capture_output=True, timeout=120)
        require(result.returncode == 0, f"{args}: {result.stdout} {result.stderr}")
        return json.loads(result.stdout)["data"]

    def events(self):
        lines = self.adb("logcat", "-d", "--pid=" + self.pid, "-s", "ReactNativeJS:I")
        return [json.loads(line.split("FIELD_TRIAL ", 1)[1]) for line in lines.splitlines() if "FIELD_TRIAL {" in line]

    def key(self, *names):
        self.adb("shell", "input", "keyboard", "keyevent", *["KEYCODE_" + name for name in names])

    def capture(self, stage, error=None, *, text=None, focused=None):
        deadline = time.monotonic() + 7
        while True:
            snap = self.device("snapshot")
            editor = identified(snap, "editor")
            events = self.events()
            states = [e for e in events if e["type"] == "validity"]
            messages = [name for name in ("missing", "custom") if identified(snap, name).get("visibleToUser")]
            observed = {"text": editor.get("value") or editor.get("text") or "", "focused": bool(editor.get("focused")),
                        "errors": messages, "valid": states[-1].get("valid") if states else None,
                        "validated": [e["value"] for e in events if e["type"] == "validate"],
                        "editCount": sum(e["type"] == "edit" for e in events)}
            if (states and editor and messages == ([error] if error else []) and
                    (observed["valid"] is False) == bool(error) and
                    (text is None or observed["text"] == text) and (focused is None or observed["focused"] == focused)):
                break
            if time.monotonic() >= deadline:
                self.case["observedFailure"] = {"stage": stage, **observed}
                self.save()
                raise AssertionError(f"{self.scene} {stage}: {observed}")
            time.sleep(.12)
        self.adb("shell", "am", "force-stop", "com.callstack.agentdevice.snapshothelper")
        result = self.adb("shell", "uiautomator", "runtest", "/system/framework/android.test.runner.jar",
                          "/system/framework/android.test.base.jar", self.args.jar, "-c",
                          "rnbase.audit.FieldValidityTest#testEditor", "-e", "app", self.args.bundle_id)
        match = re.search(r"fieldValidity=(\{[^\n]+\})", result)
        require(match and "OK (1 test)" in result, f"Editor accessibility observation failed: {result}")
        node = observed["node"] = json.loads(match[1])
        mounted, = [e for e in events if e["type"] == "mounted"]
        hierarchy = self.adb("shell", "dumpsys", "activity", "-a", self.args.bundle_id)
        host, = re.findall(r"ReactEditText\{([0-9a-f]+) [^}\n]*? #" + format(mounted["tag"], "x") + r"\b", hierarchy)
        observed["editorView"] = host
        require(node["focused"] == observed["focused"], f"Editor focus observations disagree: {node}")
        require(node["contentInvalid"] == (bool(error) and not self.args.legacy_editor),
                f"{self.scene} {stage}: field error and editor validity disagree: {observed}")
        self.case["stages"][stage] = observed
        self.save()
        print(self.scene, stage, observed, flush=True)
        return observed

    def run_scene(self):
        family, mode = self.scene.split("-")
        self.device("open", self.args.bundle_id, "--metro-host", "10.0.2.2", "--metro-port", self.port,
                    "--foreground", "--relaunch", "--timeout", 90000)
        self.device("wait", "id=" + self.scene, 30000)
        self.pid = self.adb("shell", "pidof", self.args.bundle_id)
        self.press(self.scene)
        self.device("wait", "id=editor", 10000)
        self.capture("initial", text="")
        mounted, = [r for r in self.events() if r["type"] == "mounted"]
        require(mounted["fabric"] and mounted["tag"], "Expected a mounted Fabric editor")
        require(mounted["linkedValidity"] == (not self.args.legacy_editor),
                "The linked editor capability does not match the selected replay")
        self.case["tag"] = mounted["tag"]
        if "metro" not in self.report:
            self.verify_bundle(mounted, ["combobox/input/ComboboxInput.native.js", "combobox/root/AriaCombobox.native.js",
                                         "field/root/FieldRoot.native.js", "field/root/useFieldValidation.native.js",
                                         "form/useNativeFormSubmit.native.js"], platform="android", metro_host="10.0.2.2")
        if mode == "onSubmit":
            self.press("submit")
            self.capture("required", "missing", text="")
        self.press("editor")
        if family == "autocomplete":
            if mode == "onSubmit":
                for index, word in enumerate(("two", "one", "three")):
                    if index:
                        self.key("DEL", "DEL", "DEL")
                        self.capture("before-" + word, "missing", text="", focused=True)
                    self.device("type", word)
                    self.capture(word, "custom" if word == "one" else None, text=word, focused=True)
            else:
                self.device("type", "invali")
                self.capture("prefix", text="invali", focused=True)
                self.device("type", "d")
                self.capture("typed", "custom" if mode == "onChange" else None, text="invalid", focused=True)
        else:
            self.key("DPAD_DOWN")
            if mode == "onSubmit":
                self.key("DPAD_DOWN")
            self.key("ENTER")
            self.capture("selected", "custom" if mode == "onChange" else None, text="b" if mode == "onSubmit" else "1", focused=True)
            if mode == "onSubmit":
                self.press("clear")
                self.capture("cleared", "missing", text="", focused=True)
                self.key("TAB")
                self.capture("tab", "missing", text="", focused=False)
        if mode == "onBlur":
            before = list(self.case["stages"].values())[-1]
            require(not before["validated"], "Validation ran before blur")
            self.key("TAB")
            blurred = self.capture("blur", "custom", focused=False)
            require(blurred["validated"] == (["invalid"] if family == "autocomplete" else ["1"]),
                    "Expected one validation after blur")
        self.case["events"] = [{k: v for k, v in r.items() if k not in ("family", "mode", "bundle")}
                               for r in self.events() if r["type"] != "validity"]
        self.save()

    def run(self):
        self.report["systemImage"] = self.adb("shell", "getprop", "ro.build.fingerprint")
        apk, = [row.removeprefix("package:") for row in self.adb("shell", "pm", "path", self.args.bundle_id).splitlines()
                if row.endswith("/base.apk")]
        self.report["apkSha256"] = self.adb("shell", "sha256sum", apk).split()[0]
        for self.scene in self.args.scene or SCENES:
            self.case = self.report["cases"][self.scene] = {"line": SCENES[self.scene], "stages": {}}
            try:
                self.run_scene()
            finally:
                self.report["ime"] = self.adb("shell", "settings", "get", "secure", "default_input_method")
                self.save()
                self.device("close")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("app", "metro", "evidence"):
        parser.add_argument("--" + name, type=Path, required=True)
    for name in ("session", "bundle-id", "serial", "jar"):
        parser.add_argument("--" + name, required=True)
    parser.add_argument("--legacy-editor", action="store_true", help="Expect the earlier bridge to omit the invalid bit")
    parser.add_argument("--scene", choices=SCENES, action="append")
    args = parser.parse_args()
    if not args.serial.startswith("emulator-"):
        parser.error("Select an Android emulator")
    AndroidValidation(args).run()
