"""Check the Android Tab destination after a portaled popup removes its trigger."""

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


class RemovedReferenceReplay(Replay):
    def adb(self, *command):
        return subprocess.check_output(
            ["adb", "-s", self.args.serial, *command], text=True, timeout=20
        )

    def tap(self, test_id):
        raw = subprocess.check_output(
            ["agent-device", "press", "id=" + test_id, "--platform", "android",
             "--serial", self.args.serial, "--session", self.args.session, "--json"],
            env=self.env, text=True, timeout=30,
        )
        require(json.loads(raw)["success"], f"Tap failed on {test_id}")

    def phase(self, scene, state):
        deadline = time.monotonic() + 10
        marker = "REMOVED_REFERENCE "
        while time.monotonic() < deadline:
            log = self.adb("logcat", "-d", "--pid=" + self.pid, "-s", "ReactNativeJS:I")
            for line in reversed(log.splitlines()):
                if marker in line:
                    sample = json.loads(line.split(marker, 1)[1])
                    if sample["scene"] == scene and sample["state"] == state:
                        return sample
                    break
            time.sleep(.1)
        raise AssertionError(f"{scene} did not reach {state}")

    def focus(self):
        dump = self.adb("shell", "dumpsys", "activity", "-a", self.args.app_id)
        match = re.search(r"(?:ReactViewGroup|ReactEditText)\{([0-9a-f]+) \S+ \.F\S+ [^}\n]*? #([0-9a-f]+)\b", dump)
        if match:
            return {"view": match[1], "tag": int(match[2], 16)}

    def run(self):
        self.pid = self.adb("shell", "pidof", self.args.app_id).strip()
        require(self.pid.isdecimal(), "Open the staged fixture before running the replay")
        self.report["androidApi"] = self.adb("shell", "getprop", "ro.build.version.sdk").strip()
        self.report["systemImage"] = self.adb("shell", "getprop", "ro.build.fingerprint").strip()
        paths = self.adb("shell", "pm", "path", self.args.app_id).splitlines()
        apk, = [p.removeprefix("package:") for p in paths if p.endswith("/base.apk")]
        self.report["apkSha256"] = self.adb("shell", "sha256sum", apk).split()[0]
        scenes = [
            ("modal", "fallback"), ("non-modal", "fallback"),
            ("disabled-modal", "next"), ("disabled-non-modal", "next"),
            ("earlier-modal", "earlier"), ("earlier-non-modal", "earlier"),
        ]
        for scene, expected in scenes:
            ready = self.phase(scene, "ready")
            require(ready["hermes"] and ready["fabric"], f"{scene} needs the Fabric renderer")
            if scene == "modal":
                self.verify_bundle(ready, [
                    "@exports/button/index.js", "@exports/host/index.js", "button/Button.native.js",
                    "utils/popups/interactions/useClick.native.js",
                    "utils/popups/floating-root/useFloatingRootStore.js",
                    "utils/popups/focus/FloatingFocusManager.native.js",
                    "utils/popups/focus/NativeOverlayFocusContext.native.js",
                    "utils/popups/portal/FloatingPortal.native.js",
                ], platform="android", metro_host="10.0.2.2", utils_modules=["useMergedRefs.js"])
            self.tap("reference")
            opened = self.phase(scene, "open")
            focus_open = self.focus()
            self.tap("remove")
            closed = self.phase(scene, "removed")
            focus_closed = self.focus()
            require(opened["calls"] == [[True, "trigger-press"]] and
                    closed["calls"] == [[True, "trigger-press"], [False, "remove"]], scene)
            for name in ("reference", "popup", "remove"):
                require(opened["views"][name]["connected"] and
                        closed["views"][name] == {**opened["views"][name], "connected": False},
                        f"{scene}: {name} must detach when Remove is activated")
            for name in {"fallback", expected}:
                require(ready["views"][name]["connected"] and
                        ready["views"][name] == opened["views"][name] == closed["views"][name],
                        f"{scene}: outside button {name} changed")
            require(focus_closed is None, f"{scene}: a React host already had focus before Tab")
            self.adb("shell", "input", "keyboard", "keyevent", "KEYCODE_TAB")
            deadline = time.monotonic() + 4
            focused = self.focus()
            while focused is None and time.monotonic() < deadline:
                time.sleep(.1)
                focused = self.focus()
            require(focused and focused["tag"] == closed["views"][expected]["tag"],
                    f"{scene}: Tab reached {focused}, expected {expected}")
            self.report["cases"][scene] = {
                "opened": opened["views"], "closed": closed["views"], "actions": closed["calls"],
                "focusOpen": focus_open, "focusClosed": focus_closed,
                "afterTab": {**focused, "button": expected},
            }
            self.save()
            if scene != scenes[-1][0]:
                self.tap("next" if scene.startswith("disabled-") else "fallback")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for option in ("app", "metro", "evidence"):
        parser.add_argument("--" + option, required=True, type=Path)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--session", required=True)
    parser.add_argument("--app-id", required=True)
    RemovedReferenceReplay(parser.parse_args()).run()
