"""Replay OTP composition cases on installed Android with an installed composing input method."""
import argparse
import hashlib
import importlib.util
import sys
import time
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("keys", HERE.parent / "combobox-keys" / "run.py")
keys = importlib.util.module_from_spec(spec)
spec.loader.exec_module(keys)
require = keys.require
keys.MODULES = ["otp-field/input/OTPFieldInput.native.js", "otp-field/root/OTPFieldRoot.native.js"]
IME = "org.rnbaseui.audit.otpime/.FixtureIme"
COMMAND = "org.rnbaseui.audit.otpime.COMMAND"


class OtpReplay(keys.KeysReplay):
    def ime(self, op, text=""):
        self.adb("logcat", "-c")
        self.adb("shell", "am", "broadcast", "-a", COMMAND, "--es", "op", op, *(["--es", "text", text] if text else []))
        deadline = time.monotonic() + 15
        while True:
            lines = [line.split("RnFixtureIme: ", 1)[1] for line in
                     self.adb("logcat", "-d", "-s", "RnFixtureIme:I").splitlines() if "RnFixtureIme: " in line]
            if lines:
                break
            require(time.monotonic() < deadline, "The input method never received the command")
            time.sleep(.2)
        require(" sent=true " in lines[-1] and "editor=com.rnbaseui.hoveraudit" in lines[-1], lines[-1])
        self.note(f"ime {op} {text}".strip())
        self.steps.append({"ime": lines[-1]})
        time.sleep(1.5)

    def slots(self):
        nodes = self.nodes()
        values = []
        for index in range(6):
            node = self.node(f"slot-{index}", nodes)
            require(node is not None, f"No slot {index}")
            values.append("" if node.get("hintShowing") else node.get("text") or node.get("value") or "")
        return values

    def focused(self):
        state = self.state()
        return [index for index in range(6) if state.get(f"slot{index}Focused")]

    def expect_slots(self, step, values, focused):
        deadline = time.monotonic() + 20
        while True:
            actual = (self.slots(), self.focused())
            if actual == (values, [focused]):
                self.steps.append({"step": step, "slots": values, "focusedSlot": focused})
                return
            require(time.monotonic() < deadline, f"{step}: expected {(values, [focused])}, observed {actual}")
            time.sleep(.25)

    def focus_slot(self, index):
        self.tap(f"slot-{index}")
        deadline = time.monotonic() + 15
        while self.focused() != [index]:
            require(time.monotonic() < deadline, f"Slot {index} never focused: {self.focused()}")
            time.sleep(.25)
        time.sleep(1)

    def values(self):
        return [call["value"] for call in self.calls("value")]

    def otp_174(self):
        self.focus_slot(0)
        for text in ("d", "dd", "ddd"):
            self.ime("compose", text)
        require(self.values() == [], f"Committed while composing: {self.values()}")
        self.expect_slots("composing", ["ddd", "", "", "", "", ""], 0)
        self.ime("finish")
        self.expect_slots("finished", ["d", "d", "d", "", "", ""], 3)
        require(self.values() == ["ddd"], f"Value calls: {self.values()}")
        self.steps.append({"step": "one commit", "valueCalls": self.calls("value")})

    def otp_206(self):
        self.focus_slot(0)
        self.ime("compose", "1a")
        require(self.calls("invalid") == [], f"Rejected while composing: {self.calls('invalid')}")
        self.ime("finish")
        self.expect_slots("finished", ["1", "", "", "", "", ""], 1)
        self.check_calls("reported", "invalid", [{"value": "1a", "reason": "input-change"}])
        require(self.values() == ["1"], f"Value calls: {self.values()}")
        self.steps.append({"step": "one commit", "valueCalls": self.calls("value")})

    def otp_235(self):
        self.focus_slot(2)
        self.ime("compose", "a")
        self.expect_slots("composing", ["1", "2", "a", "", "", ""], 2)
        # A real Backspace key arrives while the mark is open, as in the upstream keydown.
        self.adb("logcat", "-c")
        self.key("backspace")
        require("handled Backspace while composing" in self.adb("logcat", "-d", "-s", "RnFixtureIme:I"),
                "The input method never received Backspace")
        require(self.slots() == ["1", "2", "a", "", "", ""], f"Slots: {self.slots()}")
        require(self.values() == [], f"Backspace changed the value: {self.values()}")
        require(self.focused() == [2], f"Focus moved: {self.focused()}")
        self.steps.append({"step": "Backspace while composing", "slots": self.slots(), "focusedSlot": 2})
        self.ime("erase")
        self.expect_slots("composition ended empty", ["1", "2", "", "", "", ""], 2)
        require(self.values() == [], f"Value calls: {self.values()}")

    def locked_composition(self):
        self.focus_slot(0)
        self.ime("compose", "abc")
        deadline = time.monotonic() + 15
        while not self.records("locked"):
            require(time.monotonic() < deadline, "The field never locked")
            time.sleep(.25)
        time.sleep(1.5)
        # A disabled editor drops its connection, so the finish may have no editor to reach.
        self.adb("logcat", "-c")
        self.adb("shell", "am", "broadcast", "-a", COMMAND, "--es", "op", "finish")
        self.note("ime finish")
        time.sleep(2.5)
        lines = [line.split("RnFixtureIme: ", 1)[1] for line in
                 self.adb("logcat", "-d", "-s", "RnFixtureIme:I").splitlines() if "op=finish" in line]
        require(lines, "The input method never received the finish")
        self.steps.append({"ime": lines[-1]})
        require(self.slots() == [""] * 6, f"Slots: {self.slots()}")
        require(self.values() == [], f"Value calls: {self.values()}")
        self.steps.append({"step": "nothing committed", "slots": self.slots(), "valueCalls": []})

    def otp_270_disabled(self):
        self.locked_composition()

    def otp_270_readOnly(self):
        self.locked_composition()


SCENES = ["otp-174", "otp-206", "otp-235", "otp-270-disabled", "otp-270-readOnly"]

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("app", "metro", "evidence", "ime-apk"):
        parser.add_argument("--" + flag, type=Path, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--session", default="rn-sonnet-combobox-otp")
    parser.add_argument("scenes", nargs="*")
    args = parser.parse_args()
    args.platform, args.udid = "android", None
    runner = OtpReplay(args)
    previous = runner.adb("shell", "settings", "get", "secure", "default_input_method").strip()
    runner.adb("install", "-r", str(args.ime_apk))
    # Android registers an installed input method shortly after the install returns.
    deadline = time.monotonic() + 30
    while IME not in runner.adb("shell", "ime", "list", "-a", "-s").split():
        require(time.monotonic() < deadline, "Android never listed the input method")
        time.sleep(.5)
    runner.adb("shell", "ime", "enable", IME)
    runner.adb("shell", "ime", "set", IME)
    runner.report["imeApkSha256"] = hashlib.sha256(args.ime_apk.read_bytes()).hexdigest()
    try:
        results = [runner.scene(scene) for scene in args.scenes or SCENES]
    finally:
        runner.adb("shell", "ime", "set", previous)
        runner.adb("uninstall", IME.split("/")[0])
    sys.exit(0 if all(results) else 1)
