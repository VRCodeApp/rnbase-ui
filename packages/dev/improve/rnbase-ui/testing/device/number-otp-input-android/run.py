"""Replay NumberField and OTPField keyboard, mouse, wheel, touch and paste cases on installed Android."""
import argparse
import importlib.util
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("field", HERE.parent / "combobox-field-focus" / "run.py")
field = importlib.util.module_from_spec(spec)
spec.loader.exec_module(field)
keys = field.keys
require = keys.require
keys.ANDROID_KEYS.update({"left": "DPAD_LEFT", "right": "DPAD_RIGHT", "home": "MOVE_HOME", "end": "MOVE_END",
                          "forward-delete": "FORWARD_DEL", "paste": "PASTE"})
keys.MODULES = ["number-field/input/NumberFieldInput.native.js",
                "number-field/input/useNativeNumberFieldInput.native.js",
                "number-field/root/NumberFieldRoot.native.js",
                "number-field/root/useNumberFieldStepperButton.native.js",
                "number-field/scrub-area/NumberFieldScrubArea.native.js",
                "otp-field/root/OTPFieldRoot.native.js", "otp-field/input/OTPFieldInput.native.js",
                "otp-field/root/nativeOTPFocus.native.js",
                "internals/NativeHardwareKeyScope.native.js"]
INPUT = "/data/local/tmp/rnbase-number-input.jar"


class InputReplay(field.FieldReplay):
    def __init__(self, args):
        super().__init__(args)
        sdk = Path(os.environ.get("ANDROID_HOME", Path.home() / "Library/Android/sdk"))
        platform = sdk / "platforms/android-36/android.jar"
        with tempfile.TemporaryDirectory() as work:
            work = Path(work)
            self.run("javac", "--release", "8", "-cp", platform, "-d", work, HERE / "Input.java")
            self.run(sdk / "build-tools/36.0.0/d8", "--min-api", "31", "--lib", platform,
                     "--output", work / "input.jar", work / "Input.class")
            self.adb("push", str(work / "input.jar"), INPUT)

    def center(self, identifier):
        deadline = time.monotonic() + 20
        while (node := self.node(identifier, self.nodes())) is None:
            require(time.monotonic() < deadline, f"No {identifier}")
        rect = node["rect"]
        return int(rect["x"] + rect["width"] / 2), int(rect["y"] + rect["height"] / 2)

    def inject(self, *args):
        self.adb("shell", "CLASSPATH=" + INPUT, "app_process", "/data/local/tmp", "Input", *map(str, args))
        self.note("inject " + " ".join(map(str, args)))
        time.sleep(1.2)

    def hold(self, identifier, hold_ms):
        """Start a primary mouse press that stays down while the caller observes."""
        x, y = self.center(identifier)
        process = subprocess.Popen(["adb", "-s", self.args.serial, "shell", "CLASSPATH=" + self.MOUSE,
                                    "app_process", "/data/local/tmp", "MouseInput", "primary", str(x), str(y),
                                    str(hold_ms)])
        self.note(f"primary mouse down {identifier} for {hold_ms}ms")
        return process

    def settled(self, step, **wanted):
        """The state matches and still matches a moment later."""
        self.await_state(step, **wanted)
        time.sleep(1)
        state = self.state()
        actual = {name: state.get(name) for name in wanted}
        require(actual == wanted, f"{step}: moved on to {actual}")

    def focused(self):
        return sorted(name.removesuffix("Focused") for name, value in self.state().items()
                      if name.endswith("Focused") and value)

    def expect_focus(self, step, name):
        deadline = time.monotonic() + 20
        while (actual := self.focused()) != [name]:
            require(time.monotonic() < deadline, f"{step}: expected {name} focused, observed {actual}")
            time.sleep(.25)
        time.sleep(.8)
        require(self.focused() == [name], f"{step}: focus moved on to {self.focused()}")
        self.steps.append({"step": step, "focused": name})

    # OTPField

    def otp_93(self):
        self.tap("focus-slot")
        self.expect_focus("the fifth slot ref lands on the third slot", "slot2")
        self.check_calls("no value change", "value", [])

    def otp_298(self):
        press = self.hold("slot0", 12000)
        try:
            self.settled("selected while the button is down", slot0Selection=[0, 1])
            require(press.poll() is None, "The button was released before the selection was read")
        finally:
            press.wait(timeout=30)

    def slot_focuses(self):
        return [record["name"] for record in self.records("state")
                if record["name"].startswith("slot") and record["name"].endswith("Focused") and record["value"]]

    def press_and_watch(self, identifier, held, released):
        """Slot focus while a mouse button is down and after it comes up."""
        before = len(self.slot_focuses())
        press = self.hold(identifier, 8000)
        try:
            time.sleep(4)
            actual = self.focused()
            require(press.poll() is None, "The button was released before focus was read")
            require(actual == held, f"held: expected {held} focused, observed {actual}")
            self.steps.append({"step": f"mouse button down on {identifier}", "focused": actual})
        finally:
            press.wait(timeout=30)
        time.sleep(3)
        self.expect_released(f"after the mouse release on {identifier}", released, before)

    def expect_released(self, step, released, before):
        actual, events = self.focused(), self.slot_focuses()[before:]
        require(actual == released, f"{step}: expected {released} focused, observed {actual} after {events}")
        self.steps.append({"step": step, "focused": actual, "slotFocusEvents": events})

    def touch(self, identifier, hold_ms, released):
        before = len(self.slot_focuses())
        x, y = self.center(identifier)
        self.adb("shell", "input", "swipe", *map(str, (x, y, x, y, hold_ms)))
        self.note(f"touch {identifier} for {hold_ms}ms")
        time.sleep(3)
        self.expect_released(f"after a {hold_ms}ms touch on {identifier}", released, before)

    def otp_309(self):
        self.press_and_watch("slot0", [], [])
        self.touch("slot0", 60, [])
        self.touch("slot0", 900, [])
        self.check_calls("every press was vetoed", "press-in", [{"prevented": True}] * 3)
        require(not self.slot_focuses(), f"A slot took focus: {self.slot_focuses()}")
        self.check_calls("no value change", "value", [])
        # A veto stops the press, not a focus request.
        self.tap("focus-slot")
        self.expect_focus("the public ref still focuses the vetoed slot", "slot0")

    def otp_309_accept(self):
        self.press_and_watch("slot0", [], ["slot0"])
        self.key("tab")
        self.expect_focus("left the field", "next")
        self.touch("slot0", 60, ["slot0"])
        self.check_calls("neither press was vetoed", "press-in", [{"prevented": False}] * 2)

    def otp_309_later(self):
        self.tap("focus-slot")
        self.expect_focus("first slot", "slot0")
        self.press_and_watch("slot2", ["slot0"], ["slot0"])
        self.touch("slot2", 60, ["slot0"])
        require(self.slot_focuses() == ["slot0Focused"], f"Focus moved: {self.slot_focuses()}")
        self.check_calls("both presses were vetoed", "press-in", [{"prevented": True}] * 2)

    def otp_672(self):
        self.tap("focus-slot")
        self.expect_focus("first slot", "slot0")
        self.type("1")
        self.expect_focus("typing advanced", "slot1")
        self.key("tab")
        self.expect_focus("Tab left the field", "next")

    # NumberField keys. Each stock scene proves what the platform does with the same keys.

    def trace(self, step, **wanted):
        self.settled(step, **wanted)

    def navigation(self):
        self.tap("focus-target")
        self.expect_focus("editor", "target")
        self.type("123")
        self.trace("typed", targetText="123", targetSelection=[3, 3])
        self.key("left")
        self.trace("ArrowLeft", targetSelection=[2, 2])
        self.key("backspace")
        self.trace("Backspace", targetText="13", targetSelection=[1, 1])
        self.key("forward-delete")
        self.trace("Delete", targetText="1", targetSelection=[1, 1])
        self.key("left")
        self.trace("ArrowLeft again", targetSelection=[0, 0])
        self.key("right")
        self.trace("ArrowRight", targetSelection=[1, 1])
        self.key("tab")
        self.expect_focus("Tab", "next")
        self.tap("focus-target")
        self.expect_focus("editor again", "target")
        self.check_calls("no submit before Enter", "submitted", [])
        self.key("enter")
        deadline = time.monotonic() + 15
        while not self.records("submitted"):
            require(time.monotonic() < deadline, "Enter did not submit")
            time.sleep(.2)
        self.check_calls("Enter submitted once", "submitted", [{}])

    stock_keys = number_keys = navigation

    def ends(self):
        self.tap("focus-target")
        self.expect_focus("editor", "target")
        self.key("home")
        self.trace("Home", targetSelection=[0, 0], targetText="5")
        self.key("end")
        self.trace("End", targetSelection=[1, 1], targetText="5")

    stock_ends = number_ends = ends

    # NumberField buttons and scrub area

    def inc_34(self):
        self.tap("increment", hold_ms=150)
        self.await_state("stepped once", targetValue="1")
        time.sleep(3)
        require(self.state()["targetValue"] == "1", f"The hold continued: {self.state()['targetValue']}")
        require(self.records("ancestor-pointerup"), "The ancestor never saw pointer-up")
        self.check_calls("one change", "value", [{"value": 1, "reason": "increment-press"}])
        self.check_calls("one commit", "committed", [{"value": 1, "reason": "increment-press"}])

    def caret_on_press(self, value):
        press = self.hold("increment", 9000)
        try:
            self.await_state("focused with the caret at the end while the button is down",
                             targetFocused=True, targetSelection=[len(value), len(value)])
            require(self.state()["targetValue"] != str(int(value) - 1), "The press did not step")
            require(press.poll() is None, "The button was released before the caret was read")
        finally:
            press.wait(timeout=30)

    def inc_133(self):
        self.tap("anchor")
        self.caret_on_press("101")

    def inc_133_digit(self):
        self.tap("anchor")
        self.caret_on_press("10")

    def scrub_128(self):
        press = self.hold("scrub", 9000)
        try:
            self.settled("the onFocus selection stays while the button is down",
                         targetFocused=True, targetSelection=[0, 3])
            require(press.poll() is None, "The button was released before the selection was read")
        finally:
            press.wait(timeout=30)

    def step_438(self):
        for step, identifier, value in (("one mouse press increments once", "increment", "6"),
                                        ("one mouse press decrements once", "decrement", "5")):
            self.tap(identifier, hold_ms=100)
            time.sleep(2)
            self.settled(step, targetValue=value)
        for step, identifier, value in (("one touch increments once", "increment", "6"),
                                        ("one touch decrements once", "decrement", "5")):
            x, y = self.center(identifier)
            self.adb("shell", "input", "swipe", *map(str, (x, y, x, y, 100)))
            time.sleep(2)
            self.settled(step, targetValue=value)
        values = [call["value"] for call in self.calls("value")]
        require(values == [6, 5, 6, 5], f"Changes: {values}")
        require(len(self.records("click")) == 2, f"Increment clicks: {len(self.records('click'))}")
        self.steps.append({"step": "four presses, four changes", "values": values})

    def cursors(self, areas):
        names = [f"cursor{index}" for index in areas]
        time.sleep(1)
        require(not any(self.state().get(name) for name in names), "A cursor is mounted before the press")
        press = self.hold("area1", 9000)
        try:
            time.sleep(4)
            mounted = [name for name in names if self.state().get(name)]
            require(press.poll() is None, "The button was released before the cursor was read")
            require(mounted == ["cursor1"], f"Mounted cursors while the button is down: {mounted}")
            self.steps.append({"step": "mouse button down on the first area", "mounted": mounted})
        finally:
            press.wait(timeout=30)
        self.settled("released", cursor1=False)

    def cursor_64(self):
        self.cursors([1])

    def cursor_94(self):
        self.cursors([1, 2])

    def click(self):
        self.tap("scrub", hold_ms=100)
        time.sleep(2)

    def click_641(self):
        self.click()
        self.check_calls("one click", "area-click", [{}])
        self.check_calls("no change", "value", [])

    def click_667(self):
        self.tap("label", hold_ms=100)
        time.sleep(2)
        self.check_calls("one child click", "label-click", [{}])
        self.check_calls("one area click", "area-click", [{}])

    # Wheel. Android's vertical axis is the opposite of a DOM deltaY, as is its horizontal one.

    def wheel(self, step, identifier, delta_x, delta_y, shift, value=None, scroll=0):
        x, y = self.center(identifier)
        self.inject("wheel", x, y, -delta_y, -delta_x, int(shift))
        if value is not None:
            self.settled(step, targetValue=value)
        offset = self.state().get("scrollY", 0)
        require(offset == scroll, f"{step}: the page moved to {offset}")
        self.steps.append({"step": step, "scrollY": offset})

    def focus_wheel(self, value):
        self.tap("focus-target")
        self.expect_focus("editor", "target")
        self.await_state("initial", targetValue=value)

    def page_scrolls(self):
        x, y = self.center("peer")
        self.inject("wheel", x, y, -1, 0, 0)
        offset = self.state().get("scrollY", 0)
        require(offset > 0, "The wheel never scrolls this page")
        self.steps.append({"step": "the same wheel beside the editor scrolls the page", "scrollY": offset})

    def wheel_1502(self):
        self.focus_wheel("5")
        self.wheel("down with horizontal noise", "target", -.5, 1, False, "4")
        self.wheel("up with horizontal noise", "target", .5, -1, False, "5")
        self.wheel("down", "target", 0, 1, False, "4")
        self.page_scrolls()

    def wheel_1519(self):
        self.focus_wheel("0")
        self.wheel("shift left", "target", -1, 0, True, "10")
        self.wheel("shift right", "target", 1, 0, True, "0")
        self.wheel("shift left with opposing noise", "target", -1, .5, True, "10")
        self.wheel("shift right with opposing noise", "target", 1, -.5, True, "0")
        self.page_scrolls()

    def wheel_1474(self):
        """Android's positive horizontal axis scrolls right, a DOM deltaX of the opposite sign."""
        self.focus_wheel("5")
        offset = 0
        for step, vertical, horizontal, moves in (("sideways right", 0, 1, 1), ("sideways left", 0, -1, -1),
                                                  ("right with vertical noise", -.5, 1, 1),
                                                  ("left with vertical noise", .5, -1, -1)):
            x, y = self.center("target")
            self.inject("wheel", x, y, vertical, horizontal, 0)
            self.settled(step, targetValue="5")
            now = self.state().get("scrollX", 0)
            require((now - offset) * moves > 0, f"{step}: the page moved from {offset} to {now}")
            self.steps.append({"step": step + " scrolled the page", "scrollX": now})
            offset = now
        self.check_calls("no value change", "value", [])
        self.check_calls("no commit", "committed", [])

    # Touch

    def drag(self, identifier, fingers, dx, dy):
        x, y = self.center(identifier)
        self.inject("drag", fingers, x - 60, y, dx, dy)
        return self.state().get("scrollY", 0)

    def touch_75(self):
        offset = self.drag("scrub", 1, 90, -180)
        require(offset == 0, f"The page scrolled to {offset} under a single-finger scrub")
        changes = self.calls("value")
        require(changes and changes[-1]["value"] > 0 and changes[-1]["reason"] == "scrub", f"Scrub calls: {changes}")
        self.steps.append({"step": "scrubbed without scrolling", "scrollY": offset, "valueCalls": changes})
        offset = self.drag("peer", 1, 90, -180)
        require(offset > 0, "The same drag beside the area does not scroll")
        self.steps.append({"step": "the same drag beside the area scrolls", "scrollY": offset})

    def touch_83(self):
        offset = self.drag("scrub", 2, 0, -180)
        require(offset > 0, "Two fingers on the area did not scroll the page")
        self.check_calls("no scrub change", "value", [])
        self.check_calls("no scrub commit", "committed", [])
        self.steps.append({"step": "two fingers scrolled the page", "scrollY": offset})

    # Paste

    def paste(self):
        self.tap("focus-target")
        self.expect_focus("editor", "target")
        self.await_state("selected", targetSelection=[0, 1])
        time.sleep(1)
        self.key("paste")
        time.sleep(2)

    def editor_text(self):
        node = self.node("target", self.nodes())
        return node.get("text") or node.get("label")

    def paste_readonly(self):
        self.paste()
        require(self.editor_text() == "1", f"Editor: {self.editor_text()}")
        self.check_calls("no text change", "text", [])
        self.check_calls("no value change", "value", [])
        self.steps.append({"step": "unchanged", "editor": "1"})

    def paste_editable(self):
        self.paste()
        require(self.editor_text() == "9", f"Editor: {self.editor_text()}")
        self.check_calls("value pasted", "value", [{"value": 9, "reason": "input-paste"}])
        self.steps.append({"step": "pasted", "editor": "9"})


SCENES = ["otp-93", "otp-298", "otp-309", "otp-309-accept", "otp-309-later", "otp-672", "stock-keys", "number-keys", "stock-ends", "number-ends",
          "inc-34", "inc-133", "inc-133-digit", "scrub-128", "step-438", "cursor-64", "cursor-94",
          "wheel-1502", "wheel-1519", "wheel-1474",
          "click-641", "click-667", "touch-75", "touch-83", "paste-readonly", "paste-editable"]

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("app", "metro", "evidence"):
        parser.add_argument("--" + flag, type=Path, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--session", default="rn-sonnet-combobox-number")
    parser.add_argument("scenes", nargs="*")
    args = parser.parse_args()
    args.platform, args.udid = "android", None
    runner = InputReplay(args)
    results = [runner.scene(scene) for scene in args.scenes or SCENES]
    sys.exit(0 if all(results) else 1)
