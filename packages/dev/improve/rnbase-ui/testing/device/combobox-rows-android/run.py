"""Replay Combobox and Autocomplete keyboard and chip cases on installed Android."""
import argparse
import importlib.util
import os
import re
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
TALKBACK = "com.google.android.marvin.talkback/com.google.android.marvin.talkback.TalkBackService"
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

    # Screen reader. The accessibility tree is read only while TalkBack is off, because reading it
    # unbinds the service.

    def talkback(self, enabled):
        if enabled:
            self.adb("shell", "pm", "set-permission-flags", TALKBACK.split("/")[0],
                     "android.permission.POST_NOTIFICATIONS", "user-set", "user-fixed")
            self.adb("shell", "settings", "put", "secure", "enabled_accessibility_services", TALKBACK)
        else:
            self.adb("shell", "settings", "delete", "secure", "enabled_accessibility_services")
        self.adb("shell", "settings", "put", "secure", "accessibility_enabled", "1" if enabled else "0")
        time.sleep(8 if enabled else 3)

    def contact(self, *points):
        """One finger on the emulator's own touchscreen, which TalkBack watches, through the points."""
        width, height = map(int, self.adb("shell", "wm", "size").split()[-1].split("x"))

        def position(point):
            return [f"EV_ABS:ABS_MT_POSITION_X:{point[0] * 32767 // width}",
                    f"EV_ABS:ABS_MT_POSITION_Y:{point[1] * 32767 // height}"]

        def send(*events):
            self.adb("emu", "event", "send", *events, "EV_SYN:0:0")

        send("EV_ABS:ABS_MT_SLOT:0", "EV_ABS:ABS_MT_TRACKING_ID:1", *position(points[0]),
             "EV_ABS:ABS_MT_PRESSURE:200", "EV_ABS:ABS_MT_TOUCH_MAJOR:100")
        for point in points[1:]:
            send(*position(point))
        send("EV_ABS:ABS_MT_PRESSURE:0", "EV_ABS:ABS_MT_TRACKING_ID:-1")

    def explore(self, point):
        """Put TalkBack's focus on the control under the finger."""
        self.contact(point)
        self.note(f"TalkBack explore {point}")
        time.sleep(3)

    def swipe(self, forward):
        """TalkBack's next-item or previous-item gesture, below every control."""
        xs = [150 + 800 * step // 12 for step in range(13)]
        self.contact(*[(x, 1800) for x in (xs if forward else xs[::-1])])
        self.note("TalkBack swipe " + ("next" if forward else "previous"))
        time.sleep(3)

    def double_tap(self):
        """TalkBack's activation gesture, away from every control."""
        for _ in range(2):
            self.contact((1020, 1300))
        self.note("TalkBack double tap")
        time.sleep(5)

    def capture(self, name):
        (self.dir / f"{name}.png").write_bytes(subprocess.check_output(
            ["adb", "-s", self.args.serial, "exec-out", "screencap", "-p"], timeout=60))

    def with_talkback(self, name, actions):
        try:
            self.talkback(True)
            actions()
            self.capture(name)
        finally:
            self.talkback(False)

    def opened(self):
        return [{"open": r["open"], "reason": r["reason"]} for r in self.records("open")]

    def reader_515(self):
        trigger = self.center("trigger")

        def actions():
            self.explore(trigger)
            require(not self.opened(), f"Exploring opened the popup: {self.opened()}")
            self.double_tap()

        self.with_talkback("reader-515", actions)
        require(self.opened() == [{"open": True, "reason": "trigger-press"}], f"Opening: {self.opened()}")
        self.present("the list is shown", "option-Apple")
        self.expect_focus("the input has focus after the screen reader press", "input")

    def reader_89(self):
        trigger = self.center("trigger")
        # Without a speech engine TalkBack logs each utterance it would have spoken.
        self.adb("shell", "pm", "disable-user", "--user", "0", "com.google.android.tts")
        try:
            def actions():
                # TalkBack first announces the screen's first node, which is the label itself.
                self.adb("logcat", "-c")
                self.explore(trigger)

            self.with_talkback("reader-89", actions)
        finally:
            self.adb("shell", "pm", "enable", "com.google.android.tts")
        log = self.adb("logcat", "-d")
        (self.dir / "reader-89.logcat.txt").write_text(log)
        # The utterance TalkBack queued for the control under the finger.
        spoken = [text for text in re.findall(r"talkback: SpeechControllerImpl.*?fragments:\[\{text:(.*?), earcons", log)
                  if "Combo" in text or "Button" in text or "collapsed" in text]
        require(spoken and "Fruit" in spoken[0], f"TalkBack did not name the trigger Fruit: {spoken}")
        self.steps.append({"step": "TalkBack on the trigger", "utterance": spoken[0]})

    def reader_dismiss(self, name, start, forward):
        """A screen-reader swipe from one control reaches a dismiss button, which closes the list."""
        self.present("the list is shown", "option-Apple")
        point = self.center(start)
        before = len(self.opened())

        def actions():
            self.explore(point)
            self.swipe(forward)
            self.capture(name + "-focus")
            self.double_tap()

        self.with_talkback(name, actions)
        require(self.opened()[before:] == [{"open": False, "reason": "close-press"}],
                f"{name}: {self.opened()[before:]}")
        self.present("the list closed", "option-Apple", False)
        self.steps.append({"step": f"{'next' if forward else 'previous'} item from {start} dismisses",
                           "openChange": self.opened()[before:]})

    def reader_outside(self):
        """TalkBack cannot reach the control behind a modal popup."""
        inside, outside = self.center("input"), self.center("outside")
        before = len(self.opened())

        def actions():
            self.explore(inside)
            self.explore(outside)
            self.double_tap()

        self.with_talkback("reader-1406-outside", actions)
        require(not self.records("press"), f"TalkBack activated the outside button: {self.records('press')}")
        require(self.opened()[before:] == [], f"The popup changed: {self.opened()[before:]}")
        self.steps.append({"step": "TalkBack explore and double tap at the outside button", "outsidePresses": 0})

    def reader_1406(self):
        self.present("open on mount", "option-Apple")
        self.tap("input")
        self.expect_focus("editor", "input")
        self.key("tab")
        self.expect_focus("Tab skips both dismiss buttons", "input")
        self.reader_outside()
        self.reader_dismiss("reader-1406-end", "option-Banana", True)

    def reader_1453(self):
        self.tap("input")
        self.value("inputFocused", True, "editor")
        self.reader_dismiss("reader-1453-start", "input", False)


keys.ANDROID_KEYS.update({"home": "MOVE_HOME", "end": "MOVE_END", "left": "DPAD_LEFT"})
SCENES = ["reader-515", "reader-89", "reader-1406", "reader-1453", "blur-1876", "blur-1925", "hover-2190", "hover-2233", "dialog-11819", "store-246", "touch-623",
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
