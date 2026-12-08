"""Replay Combobox Field and Form focus cases on installed Android and iPhone apps."""
import argparse
import importlib.util
import os
import sys
import tempfile
import time
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("keys", HERE.parent / "combobox-keys" / "run.py")
keys = importlib.util.module_from_spec(spec)
spec.loader.exec_module(keys)
require = keys.require
keys.MODULES = ["combobox/trigger/ComboboxTrigger.native.js", "combobox/popup/ComboboxPopup.native.js",
                "utils/popups/focus/FloatingFocusManager.native.js"]


class FieldReplay(keys.KeysReplay):
    # `adb input mouse tap` reports no pressed button, which no primary click does.
    MOUSE = "/data/local/tmp/rnbase-field-mouse.jar"

    def __init__(self, args):
        super().__init__(args)
        if self.ios:
            return
        sdk = Path(os.environ.get("ANDROID_HOME", Path.home() / "Library/Android/sdk"))
        platform = sdk / "platforms/android-36/android.jar"
        with tempfile.TemporaryDirectory() as work:
            work = Path(work)
            self.run("javac", "--release", "8", "-cp", platform, "-d", work,
                     HERE.parent / "slider-otp" / "MouseInput.java")
            self.run(sdk / "build-tools/36.0.0/d8", "--min-api", "31", "--lib", platform,
                     "--output", work / "mouse.jar", work / "MouseInput.class")
            self.adb("push", str(work / "mouse.jar"), self.MOUSE)

    def tap(self, identifier):
        if self.ios:
            return super().tap(identifier)
        deadline = time.monotonic() + 12
        while (node := self.node(identifier, self.nodes())) is None:
            require(time.monotonic() < deadline, f"No {identifier} to tap")
        rect = node["rect"]
        self.adb("shell", "CLASSPATH=" + self.MOUSE, "app_process", "/data/local/tmp", "MouseInput", "primary",
                 str(int(rect["x"] + rect["width"] / 2)), str(int(rect["y"] + rect["height"] / 2)))
        self.note("primary mouse press " + identifier)
        time.sleep(1)

    def await_state(self, step, **wanted):
        deadline = time.monotonic() + 30
        while True:
            state = self.state()
            actual = {name: state.get(name) for name in wanted}
            if actual == wanted:
                self.steps.append({"step": step, **actual})
                return
            require(time.monotonic() < deadline, f"{step}: expected {wanted}, observed {actual}")
            time.sleep(.25)

    @staticmethod
    def attributes(focused=None, touched=None, invalid=None, aria=None):
        return {"focused": focused, "touched": touched, "invalid": invalid, "ariaInvalid": aria}

    def popup_boundary(self):
        # ComboboxRoot 13091: the focused trigger is pressed and focus moves into the popup.
        if not self.ios:
            self.key("tab")
            self.await_state("trigger focused", triggerFocused=True,
                             triggerAttributes=self.attributes(focused=""))
        self.tap("trigger")
        if not self.ios:
            self.await_state("focus entered the popup", popupFocused=True)
            require(not self.state().get("triggerFocused"), "The trigger kept focus")
        else:
            self.await_state("popup mounted", popupHost=True)
        time.sleep(1.5)
        self.check_calls("no validation on entry", "validate", [])
        self.await_state("entry", triggerAttributes=self.attributes(focused=None if self.ios else ""))
        self.screenshot("popup-entry")
        # ComboboxRoot 13134: focus leaves the popup for the outside control.
        if self.ios:
            self.tap("outside")
        else:
            # Android's own focus search moves down from the popup. Tab stays on the popup and trigger.
            self.key("down")
            self.await_state("focus left the popup", outsideFocused=True, popupFocused=False)
        self.await_state("left", triggerAttributes=self.attributes(touched="", invalid="", aria=True))
        time.sleep(1.5)
        self.check_calls("one validation", "validate", [{"value": None}])
        self.check_calls("closed by focus", "open", [{"open": True, "reason": "trigger-press"},
                                                   {"open": False,
                                                    "reason": "outside-press" if self.ios else "focus-out"}])

    def form_trigger(self):
        require(self.node("error", self.nodes()) is None, "The error rendered before submission")
        self.tap("submit")
        if not self.ios:
            self.await_state("trigger focused", triggerFocused=True)
        deadline = time.monotonic() + 20
        while (error := self.node("error", self.nodes())) is None:
            require(time.monotonic() < deadline, "No error after submission")
        nodes = self.nodes()
        error = self.node("error", nodes)
        text = error.get("label") or error.get("text") or next(
            (n.get("label") or n.get("text") for n in nodes if n.get("parentIndex") == error["index"]), None)
        require(text == "required", f"Error text: {text}")
        self.steps.append({"step": "error", "text": text})
        state = self.state()["triggerAttributes"]
        require(state["invalid"] == "", f"Trigger attributes: {state}")
        self.steps.append({"step": "invalid trigger", "triggerAttributes": state})
        self.check_calls("blocked", "submit", [])
        self.screenshot("form-invalid")
        self.tap("trigger")
        self.await_state("reopened", popupHost=True)
        if not self.ios:
            self.await_state("editor focused", inputFocused=True)
        editor = self.state()["inputAttributes"]
        require(editor["invalid"] is None, f"Input attributes: {editor}")
        self.steps.append({"step": "editor validity clear", "inputAttributes": editor})

    def exit_validation(self):
        self.await_state("open", popupHost=True)
        time.sleep(2)
        self.expect("committed query", editor="query")
        self.check_calls("idle", "validate", [])
        self.tap("outside")
        deadline = time.monotonic() + 20
        while self.node("input", self.nodes()) is not None:
            require(time.monotonic() < deadline, "The popup stayed open")
        self.steps.append({"step": "closed", "editor": None})
        time.sleep(1.5)
        self.check_calls("validated", "validate", [{"value": "query"}])
        self.steps.append({"step": "open calls", "openCalls": self.calls("open")})


SCENES = ["popup-boundary", "form-trigger", "exit-validation"]

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("app", "metro", "evidence"):
        parser.add_argument("--" + flag, type=Path, required=True)
    parser.add_argument("--platform", choices=("android", "ios"), required=True)
    parser.add_argument("--serial")
    parser.add_argument("--udid")
    parser.add_argument("--bundle-id", default="org.reactjs.native.example.HelloWorld")
    parser.add_argument("--hid-socket")
    parser.add_argument("--idb-python")
    parser.add_argument("--session", default="rn-sonnet-combobox-keys")
    parser.add_argument("scenes", nargs="*")
    args = parser.parse_args()
    runner = FieldReplay(args)
    results = [runner.scene(scene) for scene in args.scenes or SCENES]
    sys.exit(0 if all(results) else 1)
