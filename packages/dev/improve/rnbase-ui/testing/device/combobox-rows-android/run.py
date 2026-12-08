"""Replay Combobox and Autocomplete keyboard and chip cases on installed Android."""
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
spec = importlib.util.spec_from_file_location("number", HERE.parent / "number-otp-input-android" / "run.py")
number = importlib.util.module_from_spec(spec)
spec.loader.exec_module(number)
keys = number.keys
require = number.require
MOUSE_GESTURE = "/data/local/tmp/rnbase-mouse-gesture.jar"
keys.MODULES = ["combobox/utils/nativeCombobox.native.js", "combobox/root/AriaCombobox.native.js",
                "combobox/item/ComboboxItem.native.js", "autocomplete/root/AutocompleteRoot.native.js", "combobox/input/ComboboxInput.native.js",
                "combobox/popup/ComboboxPopup.native.js", "combobox/chip-remove/ComboboxChipRemove.native.js"]


class RowsReplay(number.InputReplay):
    def __init__(self, args):
        super().__init__(args)
        sdk = Path(os.environ.get("ANDROID_HOME", Path.home() / "Library/Android/sdk"))
        platform = sdk / "platforms/android-36/android.jar"
        with tempfile.TemporaryDirectory() as work:
            work = Path(work)
            self.run("javac", "--release", "8", "-cp", platform, "-d", work,
                     HERE.parent / "select-installed" / "MouseGesture.java")
            self.run(sdk / "build-tools/36.0.0/d8", "--min-api", "31", "--lib", platform,
                     "--output", work / "gesture.jar", work / "MouseGesture.class")
            self.adb("push", str(work / "gesture.jar"), MOUSE_GESTURE)

    def gesture(self, start, end, hold_ms=0, kind=None):
        """A primary mouse drag, or with kind "move" a buttonless pointer move."""
        extra = [kind] if kind else []
        self.adb("shell", "CLASSPATH=" + MOUSE_GESTURE, "app_process", "/data/local/tmp", "MouseGesture",
                 *map(str, (*start, *end, hold_ms, *extra)))
        self.note(f"mouse {kind or 'drag'} {start} to {end}")
        time.sleep(1.2)

    def value(self, name, expected, step):
        deadline = time.monotonic() + 20
        while (actual := self.state().get(name)) != expected:
            require(time.monotonic() < deadline, f"{step}: expected {name} {expected!r}, observed {actual!r}")
            time.sleep(.25)
        time.sleep(.8)
        require(self.state().get(name) == expected, f"{step}: {name} moved on to {self.state().get(name)!r}")
        self.steps.append({"step": step, name: expected})

    def no_scroll(self, step):
        moved = [record["y"] for record in self.records("scroll") if record["y"] != 0]
        require(not moved, f"{step}: the list scrolled to {moved}")
        self.steps.append({"step": step, "listScrolled": False})

    def present(self, step, identifier, expected=True):
        deadline = time.monotonic() + 20
        while (self.node(identifier, self.nodes()) is not None) != expected:
            require(time.monotonic() < deadline, f"{step}: {identifier} present should be {expected}")
        self.steps.append({"step": step, identifier + "Present": expected})

    def leave_by_tab(self):
        self.key("tab")
        self.value("inputFocused", False, "Tab left the editor")

    def blur_1876(self):
        self.expect_highlight("initial selection", ["banana"])
        self.tap("input")
        self.expect_focus("editor", "input")
        self.leave_by_tab()
        self.tap("change")
        self.value("changed", True, "the value changed to cherry")
        self.value("active", None, "no active descendant")
        self.expect_highlight("no highlight after the value change", [])

    def blur_1925(self):
        self.tap("input")
        self.expect_focus("editor", "input")
        self.leave_by_tab()
        self.tap("resolve")
        self.value("resolved", True, "the selection resolved")
        self.value("active", None, "no active descendant")
        self.expect_highlight("banana is not highlighted", [])
        self.no_scroll("no scroll to the resolved selection")

    def hover(self):
        outside, apple = self.center("outside"), self.center("option-apple")
        self.gesture(outside, apple, kind="move")
        self.expect_highlight("pointer over apple", ["apple"])
        return apple, outside

    def hover_2190(self):
        self.hover()
        self.value("resolved", True, "banana arrived")
        self.expect_highlight("the pointer highlight stays", ["apple"])
        active = self.state().get("active")
        # Apple stays at index 0, and item ids end in their index.
        require(str(active).endswith("-0"), f"Active descendant is not apple: {active!r}")
        self.steps.append({"step": "active descendant is apple", "active": active})
        self.no_scroll("no scroll to the resolved selection")

    def hover_2233(self):
        apple, outside = self.hover()
        self.gesture(apple, outside, kind="move")
        self.expect_highlight("pointer left", [])
        require(not self.state().get("resolved"), "banana arrived before the pointer left")
        self.value("resolved", True, "banana arrived")
        self.expect_highlight("no highlight returns", [])
        self.value("active", None, "no active descendant")
        self.no_scroll("no scroll to the resolved selection")

    def dialog_11819(self):
        self.tap("dialog-trigger")
        self.present("the dialog opened", "dialog")
        label = self.node("dialog", self.nodes()).get("label")
        require(label == "Fruit chooser", f"Dialog name: {label!r}")
        self.steps.append({"step": "dialog name", "label": label})
        self.tap("input")
        self.expect_focus("editor", "input")
        self.type("ap")
        self.value("inputText", "ap", "typed")
        self.present("Banana is filtered out", "option-Banana", False)
        self.tap("option-Apple")
        self.present("the dialog closed", "dialog", False)
        self.value("triggerText", "Apple", "trigger text")

    def store_246(self):
        self.value("anchor", "input", "anchored to the input on mount")
        self.tap("trigger")
        self.value("open", True, "a trigger press opened the popup")
        self.value("anchor", "input", "the anchor stays on the input")
        self.key("escape")
        self.value("open", False, "Escape closed the popup")
        self.value("anchor", "input", "the anchor stays after close")
        self.tap("clear-positioning")
        self.value("anchor", None, "clearPositioning removed the anchor")
        self.tap("input")
        self.value("open", True, "pressing the input reopened")
        self.value("anchor", "input", "the anchor is restored")

    def touch_623(self):
        self.tap("trigger")
        self.value("open", True, "open")
        alpha, beta = self.center("option-alpha"), self.center("option-beta")
        self.gesture(beta, alpha, kind="move")
        self.expect_highlight("Alpha highlighted", ["alpha"])
        self.inject("two", *alpha, *beta)
        time.sleep(2)
        self.check_calls("one commit of alpha", "value", [{"value": "alpha", "reason": "item-press"}])

    def escape_673(self):
        self.tap("trigger")
        self.value("open", True, "open")
        alpha, trigger = self.center("option-alpha"), self.center("trigger")
        held = subprocess.Popen(["adb", "-s", self.args.serial, "shell", "input", "swipe",
                                 *map(str, (*alpha, *alpha, 8000))])
        try:
            time.sleep(1.5)
            self.key("escape")
            self.value("open", False, "Escape closed the popup under the held finger")
            require(held.poll() is None, "The finger lifted before Escape")
        finally:
            held.wait(timeout=30)
        time.sleep(1)
        self.check_calls("no commit from the unreleased press", "value", [])
        self.gesture(trigger, alpha, hold_ms=2000)
        time.sleep(1)
        self.check_calls("the drag selection commits once", "value", [{"value": "alpha", "reason": "item-press"}])

    escape_673_retained = escape_673
    def highlighted(self):
        return sorted(name.removesuffix("Highlighted") for name, value in self.state().items()
                      if name.endswith("Highlighted") and value)

    def expect_highlight(self, step, expected):
        deadline = time.monotonic() + 20
        while (actual := self.highlighted()) != expected:
            require(time.monotonic() < deadline, f"{step}: expected {expected} highlighted, observed {actual}")
            time.sleep(.25)
        time.sleep(.8)
        require(self.highlighted() == expected, f"{step}: highlight moved on to {self.highlighted()}")
        self.steps.append({"step": step, "highlighted": expected})

    def editor_text(self):
        node = self.node("input", self.nodes())
        return "" if node.get("hintShowing") else node.get("text") or node.get("label") or ""

    def expect_text(self, step, expected):
        time.sleep(1)
        actual = self.editor_text()
        require(actual == expected, f"{step}: expected editor text {expected!r}, observed {actual!r}")
        self.steps.append({"step": step, "editorText": actual})

    def arrows(self, text):
        self.tap("focus-input")
        self.expect_focus("focused by ref", "input")
        self.key("down")
        self.key("down")
        self.expect_highlight("two Down presses", ["alpha"])
        self.expect_text("editor after highlighting", text)

    def inline_626(self):
        self.arrows("")
        self.check_calls("no value change", "value", [])

    def inline_626_editable(self):
        self.arrows("alpha")

    def typed(self, text):
        self.tap("input")
        self.expect_focus("editor", "input")
        self.type(text)
        end = [len(text), len(text)]
        self.settled("typed", inputText=text, inputSelection=end)
        return end

    def caret_505(self):
        self.typed("banana")
        self.key("home")
        self.settled("Home", inputSelection=[0, 0], inputText="banana")

    def caret_524(self):
        end = self.typed("apple")
        self.key("end")
        self.settled("End at the end", inputSelection=end)
        self.key("left")
        self.key("left")
        self.settled("caret moved inside", inputSelection=[3, 3])
        self.key("end")
        self.settled("End", inputSelection=end, inputText="apple")

    def tab_1284(self):
        self.tap("input")
        self.expect_focus("editor", "input")
        self.key("tab")
        self.expect_focus("Tab", "extra")
        self.key("tab")
        self.expect_focus("Tab from the last control returns to the editor", "input")

    def chip_10209(self):
        self.tap("input")
        self.expect_focus("editor", "input")
        self.key("down")
        deadline = time.monotonic() + 20
        while len(highlighted := self.highlighted()) != 1:
            require(time.monotonic() < deadline, f"ArrowDown highlighted {highlighted}")
            time.sleep(.25)
        name = highlighted[0]
        self.settled("ArrowDown highlighted an item", highlight=name)
        self.tap("remove-" + name)
        self.expect_highlight("removing the highlighted chip", [])
        self.settled("highlight cleared", highlight=None)
        remaining = [other for other in ["JavaScript", "TypeScript"] if other != name]
        self.check_calls("one removal", "value", [{"value": remaining, "reason": "chip-remove-press"}])


keys.ANDROID_KEYS.update({"home": "MOVE_HOME", "end": "MOVE_END", "left": "DPAD_LEFT"})
SCENES = ["blur-1876", "blur-1925", "hover-2190", "hover-2233", "dialog-11819", "store-246", "touch-623",
          "escape-673", "escape-673-retained", "inline-626", "inline-626-editable", "caret-505", "caret-524", "tab-1284", "chip-10209"]

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("app", "metro", "evidence"):
        parser.add_argument("--" + flag, type=Path, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--session", default="rn-sonnet-combobox-number")
    parser.add_argument("scenes", nargs="*")
    args = parser.parse_args()
    args.platform, args.udid = "android", None
    runner = RowsReplay(args)
    results = [runner.scene(scene) for scene in args.scenes or SCENES]
    sys.exit(0 if all(results) else 1)
