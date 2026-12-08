"""Replay Combobox and Autocomplete keyboard and chip cases on installed Android."""
import argparse
import importlib.util
import sys
import time
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("number", HERE.parent / "number-otp-input-android" / "run.py")
number = importlib.util.module_from_spec(spec)
spec.loader.exec_module(number)
keys = number.keys
require = number.require
keys.MODULES = ["autocomplete/root/AutocompleteRoot.native.js", "combobox/input/ComboboxInput.native.js",
                "combobox/popup/ComboboxPopup.native.js", "combobox/chip-remove/ComboboxChipRemove.native.js"]


class RowsReplay(number.InputReplay):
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
SCENES = ["inline-626", "inline-626-editable", "caret-505", "caret-524", "tab-1284", "chip-10209"]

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
