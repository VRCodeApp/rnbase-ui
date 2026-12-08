"""Replay Combobox chip keys, trigger typeahead, mouse vetoes and Clear motion on installed Android."""
import argparse
import importlib.util
import struct
import subprocess
import sys
import time
import zlib
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("field", HERE.parent / "combobox-field-focus" / "run.py")
field = importlib.util.module_from_spec(spec)
spec.loader.exec_module(field)
keys = field.keys
require = keys.require
keys.ANDROID_KEYS.update({"left": "DPAD_LEFT", "right": "DPAD_RIGHT", "up": "DPAD_UP", "space": "SPACE",
                          "delete": "FORWARD_DEL"})
keys.IOS_KEYS.update({"left": 80, "right": 79, "up": 82, "space": 44, "delete": 76})
keys.MODULES = ["combobox/chip/ComboboxChip.native.js", "combobox/chips/ComboboxChips.native.js",
                "combobox/input/ComboboxInput.native.js", "combobox/trigger/ComboboxTrigger.native.js",
                "combobox/clear/ComboboxClear.native.js"]
FOCUSABLE = ("input", "apple", "banana", "cherry", "trigger")


def pixel(png, x, y):
    """The red, green and blue of one pixel of an 8 bit screencap."""
    require(png[:8] == b"\x89PNG\r\n\x1a\n", "Not a PNG")
    offset, data = 8, b""
    while offset < len(png):
        length, kind = struct.unpack(">I4s", png[offset:offset + 8])
        body = png[offset + 8:offset + 8 + length]
        if kind == b"IHDR":
            width, height, depth, color = struct.unpack(">IIBB", body[:10])
        elif kind == b"IDAT":
            data += body
        offset += length + 12
    require(depth == 8 and color in (2, 6), f"Unexpected PNG format {depth} {color}")
    size = 4 if color == 6 else 3
    raw, stride, previous = zlib.decompress(data), width * size, bytearray(width * size)
    for row in range(y + 1):
        start = row * (stride + 1)
        kind, line = raw[start], bytearray(raw[start + 1:start + 1 + stride])
        for i in range(stride):
            left = line[i - size] if i >= size else 0
            up = previous[i]
            corner = previous[i - size] if i >= size else 0
            if kind == 1:
                line[i] = (line[i] + left) & 255
            elif kind == 2:
                line[i] = (line[i] + up) & 255
            elif kind == 3:
                line[i] = (line[i] + (left + up) // 2) & 255
            elif kind == 4:
                guess = left + up - corner
                near = min((abs(guess - left), 0, left), (abs(guess - up), 1, up), (abs(guess - corner), 2, corner))
                line[i] = (line[i] + near[2]) & 255
        previous = line
    return list(previous[x * size:x * size + 3])


class ChipsReplay(field.FieldReplay):
    def focused(self):
        state = self.state()
        return [name for name in FOCUSABLE if state.get(name + "Focused")]

    def expect_focus(self, step, name):
        deadline = time.monotonic() + 20
        while (actual := self.focused()) != [name]:
            require(time.monotonic() < deadline, f"{step}: expected {name} focused, observed {actual}")
            time.sleep(.25)
        # A second move would follow within a frame or two.
        time.sleep(.6)
        require(self.focused() == [name], f"{step}: focus moved on to {self.focused()}")
        self.steps.append({"step": step, "focused": name})

    def options(self):
        return [n["identifier"].removeprefix("option-") for n in self.nodes()
                if n.get("identifier", "").startswith("option-")]

    def await_options(self, step, wanted):
        deadline = time.monotonic() + 20
        while (actual := self.options()) != wanted:
            require(time.monotonic() < deadline, f"{step}: expected options {wanted}, observed {actual}")
        self.steps.append({"step": step, "options": actual})

    def chips_306(self):
        self.tap("focus-input")
        self.expect_focus("input focused", "input")
        self.key("left")
        self.expect_focus("Left", "apple")
        self.key("down")
        self.await_options("Down", ["banana"])
        self.tap("focus-input")
        self.expect_focus("input focused again", "input")
        self.key("left")
        self.expect_focus("Left again", "apple")

    def input_611(self):
        self.tap("focus-input")
        self.expect_focus("input focused", "input")
        self.key("left", "left")
        self.expect_focus("Left Left", "banana")
        self.tap("focus-input")
        self.expect_focus("input focused again", "input")
        self.key("left")
        self.expect_focus("Left", "cherry")

    def input_1114(self):
        self.tap("input")
        self.expect_focus("input pressed", "input")
        self.key("left")
        self.expect_focus("Left", "cherry")
        self.key("tab")
        self.expect_focus("Tab", "input")
        self.key("left")
        self.expect_focus("Left again", "cherry")

    def chip_36(self):
        self.tap("focus-first-chip")
        self.expect_focus("disabled apple focused", "apple")
        self.key("right")
        self.expect_focus("Right stays on disabled apple", "apple")

    def chip_243(self):
        self.await_options("initially open", ["a", "b"])
        self.tap("input")
        self.expect_focus("input focused", "input")
        self.await_options("still open", ["a", "b"])
        deadline = time.monotonic() + 15
        while not self.records("focusing-chip"):
            require(time.monotonic() < deadline, "The chip focus script never ran")
            time.sleep(.25)
        self.expect_focus("chip focused", "apple")
        self.await_options("closed by chip focus", [])
        self.check_calls("focus-out close", "open", [{"open": False, "reason": "focus-out"}])

    def chip_276(self):
        self.tap("focus-first-chip")
        self.expect_focus("apple focused", "apple")
        self.key("right")
        self.expect_focus("Right to banana", "banana")
        self.key("right")
        self.expect_focus("Right to cherry", "cherry")
        self.key("right")
        self.expect_focus("Right to input", "input")
        self.tap("focus-first-chip")
        self.expect_focus("apple focused again", "apple")
        self.key("left")
        self.expect_focus("Left to input", "input")

    def chip_318(self):
        self.tap("focus-first-chip")
        self.expect_focus("apple for Enter", "apple")
        self.key("enter")
        self.expect_focus("Enter", "input")
        self.await_options("Enter keeps list closed", [])
        self.tap("focus-first-chip")
        self.expect_focus("apple for Space", "apple")
        self.key("space")
        self.expect_focus("Space", "input")
        self.await_options("Space keeps list closed", [])
        self.tap("focus-first-chip")
        self.expect_focus("apple for Down", "apple")
        self.key("down")
        self.expect_focus("Down", "input")
        self.await_options("Down opened", ["banana"])
        self.key("escape")
        self.await_options("Escape closed", [])
        self.tap("focus-first-chip")
        self.expect_focus("apple for Up", "apple")
        self.key("up")
        self.expect_focus("Up", "input")
        self.await_options("Up opened", ["banana"])
        self.key("escape")
        self.await_options("Escape closed again", [])
        self.tap("focus-first-chip")
        self.expect_focus("apple for a", "apple")
        self.type("a")
        self.expect_focus("typed a", "input")

    def chip_365(self, reopen_key):
        self.await_options("initially open", ["banana"])
        self.tap("input")
        self.expect_focus("input focused", "input")
        self.key("left")
        self.expect_focus("Left to chip", "apple")
        deadline = time.monotonic() + 15
        while self.node("input", self.nodes()) is not None:
            require(time.monotonic() < deadline, "The conditional input stayed mounted")
        self.await_options("closed", [])
        self.key(reopen_key)
        self.expect_focus(f"{reopen_key} focused mounted input", "input")
        self.await_options(f"{reopen_key} reopened", ["banana"])

    def chip_365_down(self):
        self.chip_365("down")

    def chip_365_up(self):
        self.chip_365("up")

    def chip_450(self):
        self.tap("focus-first-chip")
        self.expect_focus("banana focused", "banana")
        self.key("delete")
        self.expect_focus("Delete focused cherry", "cherry")
        require(self.node("chip-banana", self.nodes()) is None, "Banana chip stayed mounted")
        self.check_calls("removed banana", "value", [{"value": ["apple", "cherry"], "reason": "none"}])

    def chip_476(self):
        self.tap("focus-input")
        self.expect_focus("input focused", "input")
        self.key("right")
        self.expect_focus("Right", "banana")
        self.key("right")
        self.expect_focus("Right again", "apple")
        self.key("right")
        self.expect_focus("Right to the editor", "input")
        self.tap("focus-first-chip")
        self.expect_focus("the first chip focused by script", "apple")
        self.key("left")
        self.expect_focus("Left", "banana")
        self.key("left")
        self.expect_focus("Left to the editor", "input")

    def trigger_text(self):
        nodes = self.nodes()
        node = self.node("value", nodes) or self.node("trigger", nodes)
        return None if node is None else node.get("label") or node.get("text")

    def typeahead(self, reorder=False):
        self.tap("trigger")
        self.await_options("opened", ["apple", "apricot", "banana"])
        self.key("escape")
        self.await_options("Escape", [])
        self.expect_focus("trigger focused", "trigger")
        require(self.trigger_text() == "apple", f"Trigger text: {self.trigger_text()}")
        if reorder:
            deadline = time.monotonic() + 15
            while not self.records("reordered"):
                require(time.monotonic() < deadline, "The items never reordered")
                time.sleep(.25)
            time.sleep(1)
            self.expect_focus("focus kept through the reorder", "trigger")
        self.type("a")
        deadline = time.monotonic() + 20
        while (text := self.trigger_text()) != "apricot":
            require(time.monotonic() < deadline, f"Trigger text: {text}")
        self.steps.append({"step": "typed a", "triggerText": text})
        self.check_calls("committed", "value", [{"value": "apricot", "reason": "none"}])

    def trigger_1058_unmounted(self):
        self.typeahead()

    def trigger_1058_mounted(self):
        self.typeahead()

    def trigger_1100(self):
        self.typeahead(reorder=True)

    def hold(self, identifier, dx=None):
        """Presses and holds the primary button, sampling while it is down."""
        node = self.node(identifier, self.nodes())
        require(node is not None, f"No {identifier} to press")
        rect = node["rect"]
        # The container's own area is its left padding, clear of the chip and the editor.
        x = rect["x"] + (rect["width"] / 2 if dx is None else dx)
        y = rect["y"] + rect["height"] / 2
        press = subprocess.Popen(["adb", "-s", self.args.serial, "shell", "CLASSPATH=" + self.MOUSE, "app_process",
                                  "/data/local/tmp", "MouseInput", "primary", str(int(x)), str(int(y)), "3000"])
        time.sleep(2)
        during = {"held": press.poll() is None, "focused": self.focused(), "list": bool(self.state().get("list"))}
        require(press.wait(timeout=20) == 0, "The press failed")
        time.sleep(2)
        self.note(f"primary mouse press {identifier} held 3000ms")
        return during

    def veto(self, identifier, dx=None):
        self.check_calls("idle", "open", [])
        during = self.hold(identifier, dx)
        require(during["held"], "The sample missed the held button")
        require(during["focused"] == [] and not during["list"], f"While held: {during}")
        after = {"focused": self.focused(), "list": bool(self.state().get("list")), "options": self.options()}
        require(after == {"focused": [], "list": False, "options": []}, f"After release: {after}")
        self.check_calls("one down", "down", [{"pointerType": "mouse", "button": 0}])
        self.check_calls("never opened", "open", [])
        require(not any(r["name"] in ("inputFocused", "list") and r["value"] for r in self.records("state")),
                "The editor or list appeared during the press")
        self.steps.append({"step": "vetoed", "whileHeld": during, "afterRelease": after})

    def chips_96(self):
        self.veto("chips", dx=14)

    def chips_134(self):
        self.veto("chip-apple")

    def chips_allowed(self):
        # The same two presses without a veto focus the editor and open the list.
        self.tap("chip-apple")
        self.expect_focus("chip pressed", "input")
        self.await_options("opened", ["apple", "banana"])

    def shade(self, point):
        png = subprocess.check_output(["adb", "-s", self.args.serial, "exec-out", "screencap", "-p"], timeout=60)
        return pixel(png, *point)[0]

    def motion(self, phase):
        return [(r["state"], r.get("finished")) for r in self.records("motion") if r["phase"] == phase]

    def await_motion(self, phase, wanted):
        deadline = time.monotonic() + 30
        while (actual := self.motion(phase)) != wanted:
            require(time.monotonic() < deadline, f"{phase} motion: expected {wanted}, observed {actual}")
            time.sleep(.2)

    def clear_centre(self):
        node = self.node("clear", self.nodes())
        require(node is not None, "No clear button")
        rect = node["rect"]
        return int(rect["x"] + rect["width"] / 2), int(rect["y"] + rect["height"] / 2)

    def clear_256(self):
        require(self.node("clear", self.nodes()) is None, "Clear rendered before a value")
        self.tap("input")
        self.await_options("opened", ["a"])
        self.tap("option-a")
        self.await_motion("enter", [("started", None)])
        point = self.clear_centre()
        during = self.shade(point)
        self.await_motion("enter", [("started", None), ("ended", True)])
        time.sleep(1)
        after = self.shade(point)
        require(self.node("clear", self.nodes()) is not None, "Clear left after the animation")
        require(during > after + 20 and after < 20, f"Paint did not fade in: {during} then {after}")
        self.screenshot("clear-entered")
        self.steps.append({"step": "entered", "redWhileEntering": during, "redAfter": after})

    def clear_312(self):
        point = self.clear_centre()
        before = self.shade(point)
        require(before < 20, f"Clear is not painted before the press: {before}")
        self.tap("clear")
        self.await_motion("exit", [("started", None)])
        during = self.shade(point)
        self.await_motion("exit", [("started", None), ("ended", True)])
        time.sleep(1)
        after = self.shade(point)
        require(before + 20 < during < after and after > 235, f"Paint did not fade out: {before}, {during}, {after}")
        self.check_calls("cleared", "value", [{"value": None, "reason": "clear-press"}])
        self.steps.append({"step": "exited", "redBefore": before, "redWhileExiting": during, "redAfter": after})


SCENES = ["chips-306", "input-611", "input-1114", "chip-36", "chip-243", "chip-276", "chip-318",
          "chip-365-down", "chip-365-up", "chip-450", "chip-476",
          "trigger-1058-unmounted", "trigger-1058-mounted",
          "trigger-1100", "chips-96", "chips-134", "chips-allowed", "clear-256", "clear-312"]
IOS_SCENES = ["chip-36", "chip-243", "chip-276", "chip-318", "chip-450"]

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("app", "metro", "evidence"):
        parser.add_argument("--" + flag, type=Path, required=True)
    parser.add_argument("--platform", choices=("android", "ios"), default="android")
    parser.add_argument("--serial")
    parser.add_argument("--udid")
    parser.add_argument("--bundle-id", default="org.reactjs.native.example.HelloWorld")
    parser.add_argument("--hid-socket")
    parser.add_argument("--idb-python")
    parser.add_argument("--session", default="rn-sonnet-combobox-chips")
    parser.add_argument("scenes", nargs="*")
    args = parser.parse_args()
    runner = ChipsReplay(args)
    results = [runner.scene(scene) for scene in args.scenes or (IOS_SCENES if args.platform == "ios" else SCENES)]
    sys.exit(0 if all(results) else 1)
