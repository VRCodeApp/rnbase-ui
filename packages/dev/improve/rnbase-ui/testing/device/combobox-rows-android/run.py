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
KEY_INJECTOR = "/data/local/tmp/rnbase-key-injector.jar"
NODE_STATE = "/data/local/tmp/rnbase-choice-node-state.jar"
keys.MODULES = ["combobox/utils/nativeCombobox.native.js", "combobox/utils/ComboboxInternalDismissButton.native.js",
                "combobox/root/AriaCombobox.native.js", "combobox/item/ComboboxItem.native.js",
                "autocomplete/root/AutocompleteRoot.native.js", "combobox/input/ComboboxInput.native.js",
                "combobox/popup/ComboboxPopup.native.js", "combobox/chip-remove/ComboboxChipRemove.native.js",
                "internals/NativeHardwareKeyScope.native.js",
                "utils/popups/portal/NativePortalHost.native.js", "select/trigger/SelectTrigger.native.js",
                "menu/trigger/MenuTrigger.native.js", "popover/trigger/PopoverTrigger.native.js",
                "menubar/Menubar.native.js",
                "checkbox/root/CheckboxRoot.native.js", "switch/root/SwitchRoot.native.js",
                "radio/root/RadioRoot.native.js", "radio-group/RadioGroup.native.js",
                "internals/labelable-provider/resolveNativeChoiceLabel.native.js",
                "internals/composite/root/useCompositeRoot.native.js",
                "internals/composite/item/useCompositeItem.native.js",
                "form/Form.native.js", "form/useNativeFormSubmit.native.js",
                "field/label/FieldLabel.native.js"]


class RowsReplay(number.InputReplay):
    def __init__(self, args):
        super().__init__(args)
        sdk = Path(os.environ.get("ANDROID_HOME", Path.home() / "Library/Android/sdk"))
        platform = sdk / "platforms/android-36/android.jar"
        with tempfile.TemporaryDirectory() as work:
            work = Path(work)
            self.run("javac", "--release", "8", "-cp", platform, "-d", work,
                     HERE.parent / "select-installed" / "MouseGesture.java",
                     HERE / "KeyInjector.java")
            self.run(sdk / "build-tools/36.0.0/d8", "--min-api", "31", "--lib", platform,
                     "--output", work / "gesture.jar", work / "MouseGesture.class")
            self.run(sdk / "build-tools/36.0.0/d8", "--min-api", "31", "--lib", platform,
                     "--output", work / "keyinjector.jar", work / "KeyInjector.class")
            self.adb("push", str(work / "gesture.jar"), MOUSE_GESTURE)
            self.adb("push", str(work / "keyinjector.jar"), KEY_INJECTOR)
            self.run("javac", "--release", "8", "-cp", platform, "-d", work,
                     HERE.parent / "navigation-menu-rows-android" / "NodeState.java")
            self.run(sdk / "build-tools/36.0.0/d8", "--min-api", "31", "--lib", platform,
                     "--output", work / "node.jar", work / "NodeState.class")
            self.adb("push", str(work / "node.jar"), NODE_STATE)

    def key_combo(self, keycode, *mods):
        self.adb("shell", "CLASSPATH=" + KEY_INJECTOR, "app_process", "/data/local/tmp",
                 "KeyInjector", keycode, *mods)
        self.note("key_combo " + keycode + (" " + "+".join(mods) if mods else ""))
        time.sleep(.75)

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

    def blur_1876(self):
        self.expect_highlight("initial selection", ["banana"])
        self.tap("input")
        self.expect_focus("editor", "input")
        self.tap("change")
        self.expect_focus("the click moved focus to the button", "change")
        self.value("changed", True, "the value changed to cherry")
        self.value("active", None, "no active descendant")
        self.expect_highlight("no highlight after the value change", [])

    def blur_1925(self):
        self.tap("input")
        self.expect_focus("editor", "input")
        self.tap("blur-target")
        self.expect_focus("a click blurred the editor", "blur-target")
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

    def contact(self, *points, dwell=0):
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
        if dwell:
            time.sleep(dwell)
        send("EV_ABS:ABS_MT_PRESSURE:0", "EV_ABS:ABS_MT_TRACKING_ID:-1")

    def explore(self, point):
        """Put TalkBack's focus on the control under the finger."""
        self.contact((point[0] - 25, point[1]), point, (point[0] + 25, point[1]), dwell=0.5)
        self.note(f"TalkBack explore {point}")
        time.sleep(3)

    def swipe(self, forward, y=1000):
        """TalkBack's next-item or previous-item gesture in empty space above the IME."""
        xs = [150 + 800 * step // 12 for step in range(13)]
        self.contact(*[(x, y) for x in (xs if forward else xs[::-1])])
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

    def reader_dismiss(self, name, start, forward, expected="Dismiss"):
        """Screen-reader swipes from one control traverse expected nodes to a dismiss button, which closes the list."""
        self.present("the list is shown", "option-Apple")
        point = self.center(start)
        expected_steps = [expected] if isinstance(expected, str) else list(expected)
        before = len(self.opened())
        self.adb("shell", "pm", "disable-user", "--user", "0", "com.google.android.tts")
        spoken_steps = []
        try:
            def actions():
                self.explore(point)
                for _ in expected_steps:
                    self.adb("logcat", "-c")
                    self.swipe(forward)
                    log = self.adb("logcat", "-d")
                    spoken_steps.append(re.findall(r"talkback: SpeechControllerImpl.*?fragments:\[\{text:(.*?), earcons", log))
                self.capture(name + "-focus")
                self.double_tap()

            self.with_talkback(name, actions)
        finally:
            self.adb("shell", "pm", "enable", "com.google.android.tts")
        for index, (want, got) in enumerate(zip(expected_steps, spoken_steps)):
            require(any(want in text for text in got),
                    f"{name} step {index + 1}: expected {want!r} after swipe, observed {got} (all={spoken_steps})")
        require(self.opened()[before:] == [{"open": False, "reason": "close-press"}],
                f"{name}: {self.opened()[before:]}")
        self.present("the list closed", "option-Apple", False)
        self.steps.append({"step": f"{'next' if forward else 'previous'} items from {start} dismiss",
                           "utterances": spoken_steps,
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
        self.reader_dismiss("reader-1406-start", "input", False, "Dismiss")
        self.tap("trigger")
        self.present("the list reopened", "option-Apple")
        self.reader_dismiss("reader-1406-end", "input", True, ["Apple", "Banana", "Dismiss"])

    def reader_1453(self):
        self.tap("input")
        self.value("inputFocused", True, "editor")
        self.reader_dismiss("reader-1453-start", "input", False, "Dismiss")
        self.tap("input")
        self.present("the list reopened", "option-Apple")
        self.reader_dismiss("reader-1453-end", "input", True, ["Demo", "Apple", "Banana", "Dismiss"])


    # Touch scroll lock. Fingers come from the shell, as touch events.

    def finger(self, identifier):
        self.adb("shell", "input", "tap", *map(str, self.center(identifier)))
        self.note(f"finger tap {identifier}")
        time.sleep(2)

    def pan(self, identifier):
        x, y = self.center(identifier)
        self.adb("shell", "input", "swipe", *map(str, (x, y, x, y - 300, 700)))
        self.note(f"finger pan up from {identifier}")
        time.sleep(3)
        return self.state().get("offset", 0)

    def page_pan(self):
        self.finger("trigger")
        self.present("a touch opened the popup", "option-Apple")
        require([r["reason"] for r in self.records("open")] == ["trigger-press"], str(self.records("open")))
        time.sleep(2)
        offset = self.pan("input")
        self.steps.append({"step": "page offset after a pan on the editor", "offset": offset,
                           "open": [r["open"] for r in self.records("open")]})
        return offset

    def scroll_5195(self):
        offset = self.page_pan()
        require(offset == 0, f"The page scrolled to {offset} under a full-width popup")
        require(self.pan("input") == 0, "A second contact scrolled the page")
        require([r["open"] for r in self.records("open")] == [True], str(self.records("open")))
        self.adb("shell", "input", "keyevent", "111")
        time.sleep(2)
        require(not self.records("open")[-1]["open"], "Escape did not close the popup")
        released = self.pan("input")
        self.steps.append({"step": "page offset after the popup closed", "offset": released})
        require(released > 0, "The page stayed locked after the popup closed")

    def scroll_5224(self):
        offset = self.page_pan()
        require(offset > 0, "The page did not scroll under a narrow popup")

    def trigger_scroll_wide(self, trigger_id="trigger", open_key="open", extra_pan=None):
        self.finger(trigger_id)
        self.value(open_key, True, "a touch opened the popup")
        require([r["reason"] for r in self.records("open")] == ["trigger-press"], str(self.records("open")))
        time.sleep(1.5)
        offset = self.pan(trigger_id)
        self.steps.append({"step": f"page offset after a pan on {trigger_id}", "offset": offset,
                           "open": [r["open"] for r in self.records("open")]})
        require(offset == 0, f"The page scrolled to {offset} under a full-width popup")
        require(self.pan(trigger_id) == 0, "A second contact scrolled the page")
        if extra_pan:
            cutout_offset = self.pan(extra_pan)
            self.steps.append({"step": f"page offset after a pan on {extra_pan}", "offset": cutout_offset})
            require(cutout_offset == 0, f"The page scrolled to {cutout_offset} on {extra_pan}")
        require([r["open"] for r in self.records("open")] == [True], str(self.records("open")))
        self.key("escape")
        time.sleep(1.5)
        require(not self.records("open")[-1]["open"], "Escape did not close the popup")
        released = self.pan(trigger_id)
        self.steps.append({"step": "page offset after the popup closed", "offset": released})
        require(released > 0, "The page stayed locked after the popup closed")

    def trigger_scroll_narrow(self, trigger_id="trigger", open_key="open", extra_pan=None):
        self.finger(trigger_id)
        self.value(open_key, True, "a touch opened the popup")
        require([r["reason"] for r in self.records("open")] == ["trigger-press"], str(self.records("open")))
        time.sleep(1.5)
        offset = self.pan(trigger_id)
        self.steps.append({"step": f"page offset after a pan on {trigger_id}", "offset": offset})
        require(offset > 0, "The page did not scroll under a narrow popup")
        if extra_pan:
            extra_offset = self.pan(extra_pan)
            self.steps.append({"step": f"page offset after a pan on {extra_pan}", "offset": extra_offset})
            require(extra_offset > offset, f"The page did not scroll further on {extra_pan}: {extra_offset} vs {offset}")

    def scroll_select_wide(self):
        self.trigger_scroll_wide()

    def scroll_select_narrow(self):
        self.trigger_scroll_narrow()

    def scroll_menu_wide(self):
        self.trigger_scroll_wide()

    def scroll_menu_wide_kept(self):
        self.trigger_scroll_wide()

    def scroll_menu_narrow(self):
        self.trigger_scroll_narrow()

    def scroll_menu_narrow_kept(self):
        self.trigger_scroll_narrow()

    def scroll_popover_wide(self):
        self.trigger_scroll_wide()

    def scroll_popover_wide_kept(self):
        self.trigger_scroll_wide()

    def scroll_popover_narrow(self):
        self.trigger_scroll_narrow()

    def scroll_popover_narrow_kept(self):
        self.trigger_scroll_narrow()

    def scroll_menubar_wide(self):
        self.trigger_scroll_wide("file-trigger", open_key="fileOpen", extra_pan="blank")

    def scroll_menubar_wide_kept(self):
        self.trigger_scroll_wide("file-trigger", open_key="fileOpen", extra_pan="blank")

    def scroll_menubar_narrow(self):
        self.trigger_scroll_narrow("file-trigger", open_key="fileOpen", extra_pan="blank")

    def scroll_menubar_handoff(self):
        self.finger("file-trigger")
        self.value("fileOpen", True, "File menu opened")
        time.sleep(1.5)
        file_offset = self.pan("file-trigger")
        blank_offset = self.pan("blank")
        self.steps.append({"step": "page offset under wide File menu", "fileOffset": file_offset, "blankOffset": blank_offset})
        require(file_offset == 0 and blank_offset == 0, f"The page scrolled under the wide File menu: {(file_offset, blank_offset)}")
        self.finger("edit-trigger")
        self.value("editOpen", True, "Edit menu opened")
        self.value("fileOpen", False, "File menu closed")
        time.sleep(1.5)
        offset = self.pan("edit-trigger")
        self.steps.append({"step": "page offset after handoff to narrow Edit menu", "offset": offset})
        require(offset > 0, "The page stayed locked after handing off to the narrow Edit menu")

    # Choice controls (CheckboxGroup, Checkbox, Switch, RadioGroup, Radio, Form).

    def node_state(self, identifier):
        """The checked state and label Android's accessibility node exposes for a test ID."""
        deadline = time.monotonic() + 60
        while True:
            # Android allows one UiAutomation client. The next snapshot restarts agent-device's.
            self.adb("shell", "am", "force-stop", "com.callstack.agentdevice.snapshothelper")
            try:
                text = self.adb("shell", "CLASSPATH=" + NODE_STATE, "app_process", "/data/local/tmp",
                                "NodeState", identifier)
            except subprocess.CalledProcessError:
                text = ""
            found = re.search(
                re.escape(identifier)
                + r" .*?focused=(\w+) enabled=(\w+) checkable=(\w+) checked=(\w+) name=(.*?) labeledBy=(.*?) labeledByText=(.*?) tooltip=(.*)",
                text)
            if found:
                focused, enabled, checkable, checked, name, label, label_text, tooltip = found.groups()
                return {"focused": focused == "true", "enabled": enabled == "true",
                        "checkable": checkable == "true", "checked": checked == "true",
                        "name": name, "labeledBy": label, "labeledByText": label_text.strip(),
                        "tooltip": tooltip.strip()}
            require(time.monotonic() < deadline, f"No node state for {identifier}: {text!r}")
            time.sleep(.5)

    def expect_node(self, step, identifier, **wanted):
        deadline = time.monotonic() + 30
        while True:
            actual = self.node_state(identifier)
            if all(actual[key] == value for key, value in wanted.items()):
                break
            require(time.monotonic() < deadline, f"{step}: expected {identifier} {wanted}, observed {actual}")
        self.steps.append({"step": step, identifier: actual})

    def expect_name(self, step, identifier, label):
        """The node is checkable and Android names it from the label, by relation or description."""
        deadline = time.monotonic() + 30
        while True:
            actual = self.node_state(identifier)
            if actual["checkable"] and label in (actual["name"], actual["labeledByText"]):
                break
            require(time.monotonic() < deadline, f"{step}: expected {identifier} named {label!r}, observed {actual}")
        self.steps.append({"step": step, identifier: actual})

    def each_check(self, checks):
        """Runs every check, so a failing control shows each control that fails, not only the first."""
        failures = []
        for check, *args in checks:
            try:
                check(*args)
            except Exception as error:
                failures.append(str(error))
        require(not failures, " || ".join(failures))

    def choice_label_959(self):
        self.each_check([
            (lambda i, l: self.expect_node(f"{i} points labeledBy at {i}-label", i, checkable=True,
                                           labeledBy=f"{i}-label", labeledByText=l), identifier, label)
            for identifier, label in (("parent", "All"), ("fuji", "Fuji"), ("gala", "Gala"))
        ])

    def expect_exact_name(self, step, identifier, label):
        """An explicit name is the node's own description, with no label relation. "" is unnamed."""
        self.expect_node(step, identifier, checkable=True, name=label, labeledBy="", labeledByText="")

    def choice_name_precedence(self):
        self.each_check([(self.expect_exact_name, f"{identifier} keeps its explicit name", identifier, label)
                         for identifier, label in (("name-checkbox", "lease.pdf"), ("name-switch", "Wi-Fi"),
                                                   ("name-radio", "Apple"))])

    def choice_name_prop(self):
        self.choice_name_precedence()

    def choice_name_render(self):
        self.choice_name_precedence()

    def choice_name_blank(self):
        for index in range(3):
            self.expect_node(f"blank {index} under Field.Label", f"blank-field-{index}",
                             checkable=True, labeledBy=f"blank-label-{index}", labeledByText=f"Field label {index}")

    def dynamic_names(self, expected):
        for step, name in enumerate(expected):
            if step:
                self.tap("next")
                self.value("step", step, f"step {step}")
            if name == "Associated label":
                self.expect_node(f"step {step}: dynamic-field takes the label", "dynamic-field",
                                 checkable=True, labeledBy="dynamic-label", labeledByText=name)
            else:
                self.expect_exact_name(f"step {step}: dynamic-field is {name!r}", "dynamic-field", name)

    def choice_name_attribute(self):
        self.dynamic_names(["Associated label", "Custom name", "Associated label", "Custom name", "Associated label"])

    def choice_name_label(self):
        self.dynamic_names(["", "Associated label", "", "Custom name", "Custom name", "Custom name",
                            "Associated label"])

    def focus_via_tab(self, step, target):
        self.tap("start")
        self.expect_focus("start", "start")
        self.key_combo("TAB")
        self.expect_focus(step, target)

    def choice_766(self):
        self.choice_form_enter("Tab focuses Checkbox")
        self.check_calls("values", "values", [{"values": {"test-checkbox": False}}])

    def choice_895(self):
        self.choice_form_enter("Tab focuses nativeButton Pressable")

    def choice_form_enter(self, step):
        self.focus_via_tab(step, "checkbox")
        self.key_combo("ENTER")
        time.sleep(2)
        self.check_calls("one submit by the Submit button", "submit", [{"submitter": True}])
        self.check_calls("one Submit click", "buttonClick", [{"which": "default"}])
        require(self.state().get("checkboxChanged") is None, f"Checkbox changed: {self.state()}")
        self.expect_node("the checkbox stays unchecked", "checkbox", checkable=True, checked=False)

    def choice_1010(self):
        self.focus_via_tab("Tab focuses external Checkbox", "checkbox")
        self.key_combo("ENTER")
        time.sleep(2)
        self.check_calls("no inner submit", "inner", [])
        self.check_calls("one external submit by its button", "external", [{"submitter": True}])
        self.expect_node("the checkbox stays unchecked", "checkbox", checkable=True, checked=False)

    def choice_1936(self):
        self.expect_node("the supplied Pressable is the unchecked checkbox", "control", checkable=True, checked=False)
        self.focus_via_tab("Tab focuses custom Pressable checkbox", "control")
        self.key_combo("ENTER")
        self.value("checked", False, "Enter leaves unchecked")
        self.expect_node("Enter leaves the node unchecked", "control", checked=False)
        self.key_combo("SPACE")
        self.value("checked", True, "Space checks")
        self.expect_node("Space checks the node", "control", checked=True)
        self.tap("control")
        self.value("checked", False, "tap unchecks")
        self.expect_node("a press unchecks the node", "control", checked=False)
        self.check_calls("only Space and the press change the value", "change",
                         [{"checked": True}, {"checked": False}])

    def choice_1343(self):
        self.expect_node("the supplied Pressable is the unchecked switch", "control", checkable=True, checked=False)
        self.focus_via_tab("Tab focuses custom Pressable switch", "control")
        self.key_combo("ENTER")
        self.value("checked", True, "Enter checks")
        self.expect_node("Enter checks the node", "control", checked=True)
        self.key_combo("SPACE")
        self.value("checked", False, "Space unchecks")
        self.expect_node("Space unchecks the node", "control", checked=False)
        self.tap("control")
        self.value("checked", True, "tap checks")
        self.expect_node("a press checks the node", "control", checked=True)
        self.check_calls("Enter, Space, and tap each change once", "change",
                         [{"checked": True}, {"checked": False}, {"checked": True}])

    def ignored_arrow(self, scenario):
        self.focus_via_tab(f"{scenario}: Tab focuses radio a", "a")
        self.key_combo("DPAD_DOWN", *([] if scenario == "single" else [scenario]))
        self.expect_focus(f"{scenario}: Down stays on a", "a")
        self.expect_node(f"{scenario}: a stays unchecked", "radio-a", checkable=True, checked=False)
        self.key_combo("TAB")
        self.expect_focus(f"{scenario}: Tab leaves to outside", "outside")
        self.key_combo("TAB", "shift")
        self.expect_focus(f"{scenario}: Shift+Tab returns to a", "a")
        self.expect_node(f"{scenario}: a is still unchecked", "radio-a", checkable=True, checked=False)
        self.check_calls(f"{scenario}: no value change", "value", [])

    def choice_radio_819_meta(self):
        self.ignored_arrow("meta")

    def choice_radio_819_ctrl(self):
        self.ignored_arrow("ctrl")

    def choice_radio_819_alt(self):
        self.ignored_arrow("alt")

    def choice_radio_819_single(self):
        self.ignored_arrow("single")

    def choice_radio_866(self):
        def run_track(label, forward_horiz, backward_horiz, expected_vals):
            self.tap("before")
            self.expect_focus(f"{label}: before", "before")
            self.key_combo("TAB")
            self.expect_focus(f"{label}: Tab -> a", "a")
            for k, dest, v in (("DPAD_DOWN", "b", "b"), ("DPAD_DOWN", "c", "c"), ("DPAD_DOWN", "a", "a"),
                               ("DPAD_UP", "c", "c"), ("DPAD_UP", "b", "b"), ("DPAD_UP", "a", "a"),
                               (backward_horiz, "c", "c"), (forward_horiz, "a", "a"), (forward_horiz, "b", "b")):
                self.key_combo(k)
                self.expect_focus(f"{label}: {k} -> {dest}", dest)
                if expected_vals:
                    self.value("value", v, f"{label}: value {v}")
            self.key_combo("TAB")
            self.expect_focus(f"{label}: Tab -> after", "after")
            self.key_combo("TAB", "shift")
            self.expect_focus(f"{label}: Shift+Tab -> remembered b", "b")
            self.key_combo(forward_horiz)
            self.expect_focus(f"{label}: {forward_horiz} -> c", "c")
            self.key_combo("TAB", "shift")
            self.expect_focus(f"{label}: Shift+Tab -> before", "before")
            self.key_combo("TAB")
            self.expect_focus(f"{label}: Tab -> remembered c", "c")
            if not expected_vals:
                self.value("value", None, f"{label}: readOnly keeps unchecked")

        run_track("ltr", "DPAD_RIGHT", "DPAD_LEFT", True)
        self.tap("reset-rtl")
        run_track("rtl", "DPAD_LEFT", "DPAD_RIGHT", True)
        self.tap("reset-readonly")
        run_track("readonly", "DPAD_RIGHT", "DPAD_LEFT", False)

    def choice_radio_941(self):
        for label, tap_reset, horiz in (("ltr", False, "DPAD_RIGHT"), ("rtl", True, "DPAD_LEFT")):
            if tap_reset:
                self.tap("reset-rtl")
            self.tap("before")
            self.expect_focus(f"{label}: before", "before")
            self.key_combo("TAB")
            self.expect_focus(f"{label}: Tab -> a", "a")
            self.key_combo(horiz, "shift")
            self.expect_focus(f"{label}: Shift+{horiz} -> b", "b")
            self.value("value", "b", f"{label}: selected b")
            self.key_combo("DPAD_DOWN", "shift")
            self.expect_focus(f"{label}: Shift+Down -> c", "c")
            self.value("value", "c", f"{label}: selected c")

    def choice_radio_973_1061(self):
        self.focus_via_tab_from("before", "initial Tab focuses checked b (1061)", "b")
        self.key_combo("DPAD_DOWN")
        self.expect_focus("Down -> c", "c")
        self.focus_via_tab_from("before", "Tab returns to c, now the tab stop", "c")
        self.tap("remove-c")
        self.present("c is removed", "radio-c", False)
        self.focus_via_tab_from("before", "Tab after the removal focuses checked b, not a (973)", "b")
        self.key_combo("TAB")
        self.expect_focus("Tab leaves the group from b", "after")
        self.key_combo("TAB", "shift")
        self.expect_focus("Shift+Tab returns to b", "b")

    def focus_via_tab_from(self, start, step, target):
        self.tap(start)
        self.expect_focus(start, start)
        self.key_combo("TAB")
        self.expect_focus(step, target)

    def choice_radio_233(self):
        self.expect_node("a is disabled", "radio-a", checkable=True, enabled=False)
        self.expect_node("b is disabled", "radio-b", checkable=True, enabled=False)
        self.focus_via_tab_from("before", "Tab skips disabled RadioGroup -> after", "after")
        self.key_combo("TAB", "shift")
        self.expect_focus("Shift+Tab skips disabled RadioGroup -> before", "before")
        self.tap("radio-a")
        self.value("value", None, "tap does not select disabled radio")

    def choice_radio_255(self):
        self.expect_node("a is disabled", "radio-a", checkable=True, enabled=False)
        self.focus_via_tab_from("before", "Tab stops on disabled radio with tabIndex=0", "a")
        for key_name in ("SPACE", "ENTER"):
            self.key_combo(key_name)
            self.value("value", None, f"{key_name} keeps disabled radio unchecked")
        self.key_combo("TAB")
        self.expect_focus("Tab moves to after", "after")
        self.key_combo("TAB", "shift")
        self.expect_focus("Shift+Tab returns to disabled radio a", "a")
        self.check_calls("no value change", "value", [])

    def choice_radio_277(self):
        self.expect_node("a is checked and disabled", "radio-a", checkable=True, checked=True, enabled=False)
        self.expect_node("b is unchecked and enabled", "radio-b", checkable=True, checked=False, enabled=True)
        self.focus_via_tab_from("before", "Tab stops on disabled checked radio a", "a")
        for key_name in ("SPACE", "ENTER"):
            self.key_combo(key_name)
            self.value("value", "a", f"{key_name} preserves selection a")
        self.key_combo("TAB")
        self.expect_focus("Tab skips enabled unchecked sibling b -> after", "after")
        self.key_combo("TAB", "shift")
        self.expect_focus("Shift+Tab returns to disabled checked radio a", "a")
        self.check_calls("no value change", "value", [])

    def choice_radio_1307(self):
        self.focus_via_tab_from("before", "Tab focuses radio a", "a")
        self.value("fieldActive", True, "Field is focused while a is enabled")
        self.expect_node("a is focused and enabled", "radio-a", focused=True, enabled=True)
        self.value("firstDisabled", True, "first radio disabled")
        self.value("fieldActive", False, "Field releases focus when a becomes disabled")
        self.expect_node("a keeps focus while disabled", "radio-a", focused=True, enabled=False)
        before_enable_trace = list(self.records("focusTrace"))
        self.value("firstDisabled", False, "first radio re-enabled")
        self.value("fieldActive", True, "Field reacquires focus on re-enable")
        self.expect_node("a is focused and enabled after re-enable", "radio-a", focused=True, enabled=True)
        after_enable_trace = list(self.records("focusTrace"))
        new_trace = [{"target": item["target"], "kind": item["kind"]}
                     for item in after_enable_trace[len(before_enable_trace):]]
        require(not any(item["target"] == "a" for item in new_trace),
                f"re-enable emitted unexpected focus trace on a: {new_trace}")
        self.steps.append({"step": "focusTrace across disable/re-enable",
                           "beforeEnable": before_enable_trace,
                           "afterEnable": after_enable_trace})

    def choice_radio_1548(self):
        self.expect_node("group exposes Group description", "group", tooltip="Group description")
        self.expect_node("radio exposes Group description", "radio-fuji", checkable=True, tooltip="Group description")
        self.tap("update-desc")
        self.value("description", "Updated description", "description updated")
        self.expect_node("group updates tooltip", "group", tooltip="Updated description")
        self.expect_node("radio updates tooltip", "radio-fuji", checkable=True, tooltip="Updated description")
        self.tap("clear-desc")
        self.value("description", None, "description cleared")
        self.expect_node("group clears tooltip", "group", tooltip="")
        self.expect_node("radio clears tooltip", "radio-fuji", checkable=True, tooltip="")

keys.ANDROID_KEYS.update({"home": "MOVE_HOME", "end": "MOVE_END", "left": "DPAD_LEFT"})
SCENES = ["scroll-5195", "scroll-5224",
          "scroll-select-wide", "scroll-select-narrow",
          "scroll-menu-wide", "scroll-menu-wide-kept", "scroll-menu-narrow", "scroll-menu-narrow-kept",
          "scroll-popover-wide", "scroll-popover-wide-kept", "scroll-popover-narrow", "scroll-popover-narrow-kept",
          "scroll-menubar-wide", "scroll-menubar-wide-kept", "scroll-menubar-narrow", "scroll-menubar-handoff",
          "reader-515", "reader-89", "reader-1406", "reader-1453", "blur-1876", "blur-1925", "hover-2190", "hover-2233", "dialog-11819", "store-246", "touch-623",
          "escape-673", "escape-673-retained", "inline-626", "inline-626-editable", "caret-505", "caret-524", "tab-1284", "chip-10209",
          "choice-label-959", "choice-name-prop", "choice-name-render", "choice-name-blank", "choice-name-attribute",
          "choice-name-label", "choice-766", "choice-895", "choice-1010",
          "choice-1936", "choice-1343", "choice-radio-819-meta", "choice-radio-819-ctrl", "choice-radio-819-alt", "choice-radio-819-single", "choice-radio-866",
          "choice-radio-941", "choice-radio-973-1061",
          "choice-radio-233", "choice-radio-255", "choice-radio-277",
          "choice-radio-1307", "choice-radio-1548"]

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
