"""Replay Select highlight, Field, exit and alignment behaviour on an installed Android Fabric app."""
import argparse
import importlib.util
import json
import re
import sys
import time
from pathlib import Path

sys.dont_write_bytecode = True
here = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("select_keys", here.parent / "select-keys-android" / "run.py")
keys = importlib.util.module_from_spec(spec)
spec.loader.exec_module(keys)
require, calls = keys.require, keys.calls

TALKBACK = "com.google.android.marvin.talkback/com.google.android.marvin.talkback.TalkBackService"
MODULES = [
    "field/root/FieldRoot.native.js",
    "select/item/SelectItem.native.js",
    "select/popup/SelectPopup.native.js",
    "select/root/SelectRoot.native.js",
    "select/trigger/SelectTrigger.native.js",
    "select/input/SelectInput.native.js",
    "select/positioner/SelectPositioner.native.js",
    "select/utils/useNativeSelectAlignment.native.js",
]


class Replay(keys.Replay):
    template = here / "App.jsx.template"
    modules = MODULES

    # Helpers.

    def density(self):
        return self.d.events("ready")[-1]["density"]

    def bounds(self):
        found = self.d.events("measure")
        require(found, "No measurements")
        return found[-1]["bounds"]

    def states(self, events, target):
        return [e for e in events if e["event"] == "state" and e["target"] == target]

    def text(self, value, settle=1.2):
        self.d.adb("shell", "input", "text", value)
        self.d.settle(settle)
        return self.new()

    def backspace(self):
        self.d.adb("shell", "input", "keyevent", "67")
        self.d.settle(1.0)
        return self.new()

    def tap(self, identifier):
        self.d.tap(self.d.center(identifier))
        self.d.settle()
        return self.new()

    def reports(self):
        return [[e["value"], e["reason"], e["index"]] for e in self.d.events("highlight")]

    def wait_event(self, name, timeout=20):
        deadline = time.monotonic() + timeout
        while not self.d.events(name):
            require(time.monotonic() < deadline, f"No {name} record")
            time.sleep(.5)

    # Highlight.

    def root_7019(self):
        self.launch("reasons", 2.5)
        self.expect_focus("trigger")
        self.key("down", 2)
        self.expect_focus("option-a")
        self.key("down")
        self.expect_focus("option-b")
        popup = self.d.wait_node("popup")["rect"]
        c = self.d.center("option-c")
        outside = (popup["x"] + popup["width"] + 150, c[1])
        self.d.move(outside, c)
        self.d.settle()
        require(self.state("option-c")["highlighted"], "Hover did not highlight c")
        self.d.move(c, outside)
        self.d.settle()
        require(not self.state("option-c")["highlighted"], "c kept its highlight")
        self.key("up")
        self.expect_focus("option-c")
        self.key("escape", 2)
        require(self.d.find("popup") is None, "The list stayed open")
        reports = self.reports()
        expected = [["a", "none", 0], ["b", "keyboard", 1], ["c", "pointer", 2],
                    [None, "pointer", -1], ["c", "keyboard", 2], [None, "none", -1]]
        require(reports == expected, f"Reports {reports}")
        return {"reports": reports, "moves": [x for x in self.d.actions if "mouseMove" in x]}

    def root_7326(self):
        self.launch("edges", 2)
        self.d.mouse(self.d.center("trigger"), hover=True)
        self.d.settle(3)
        self.expect_focus("option-Item 15")
        before = self.bounds()
        popup = before["popup"]
        scale = self.density()
        rect = self.d.wait_node("popup")["rect"]
        # The fixture measures in points from the app window. Convert through the popup's own node.
        origin = (rect["x"] - popup[0] * scale, rect["y"] - popup[1] * scale)
        names = [n for n in before if n != "popup" and before[n]]
        visible = [n for n in names
                   if before[n][1] + before[n][3] > popup[1] + .5 and before[n][1] < popup[1] + popup[3] - .5]
        require(len(visible) >= 3, f"Visible items {visible}")
        # Upstream keeps 10 points from the window edge, here below the 24 point status bar. Checked first:
        # without the margin the popup also loses height under the bar, which would fail the next check instead.
        require(popup[1] >= self.status_bar_pixels() / scale + 10 - .5, f"The popup is under the margin: {popup}")
        require(abs(rect["height"] - popup[3] * scale) < 3, f"The popup is clipped: {rect} {popup}")
        record = {"before": {"popup": popup, "selected": before["option-Item 15"]}, "visible": visible,
                  "statusBar": self.status_bar_pixels() / scale}
        x = round(rect["x"] + rect["width"] / 2)
        outside = round(rect["x"] + rect["width"] + 150)
        for name in (visible[-1], visible[0]):
            item = before[name]
            top = max(item[1], popup[1])
            bottom = min(item[1] + item[3], popup[1] + popup[3])
            y = round(origin[1] + (top + bottom) / 2 * scale)
            self.d.move((outside, y), (x, y))
            self.d.settle(2)
            after = self.bounds()
            require(after["popup"] == popup, f"The popup moved: {popup} -> {after['popup']}")
            require(after["option-Item 15"] == before["option-Item 15"],
                    f"The list moved: {before['option-Item 15']} -> {after['option-Item 15']}")
            require(self.state(name)["highlighted"], f"Hover did not highlight {name}")
            record[name] = {"highlighted": True, "partial": item[1] < popup[1] or item[1] + item[3] > popup[1] + popup[3],
                            "popup": after["popup"], "selected": after["option-Item 15"]}
        return record

    # Field.

    def field_open(self, scene="field"):
        self.launch(scene, 2.5)
        self.expect_focus("trigger")
        self.new()
        opened = self.key("enter", 1.5)
        self.expect_focus("option-Option 1")
        return opened

    def root_4247(self):
        opened = self.field_open()
        require(not self.d.events("validate"), "Focus inside the popup validated")
        state = self.state("field")
        require(state["focused"] is True and state["touched"] is False and state["valid"] is None, f"Field {state}")
        return {"enter": opened, "validate": 0, "field": {k: state[k] for k in ("focused", "touched", "valid")}}

    def root_4288(self):
        opened = self.field_open("field-leave")
        require(not self.d.events("validate"), "Focus inside the popup validated")
        self.wait_event("request-focus")
        deadline = time.monotonic() + 15
        while len(self.d.events("request-focus")) < 2:
            require(time.monotonic() < deadline, "No outside focus request")
            time.sleep(.5)
        self.d.settle(2.5)
        events = self.new()
        self.expect_focus("outside")
        count = len(self.d.events("validate"))
        require(count == 1, f"validate ran {count} times: {events}")
        state = self.state("field")
        require(state["touched"] is True and state["focused"] is False and state["valid"] is False, f"Field {state}")
        return {"enter": opened, "leave": events, "validate": count,
                "field": {k: state[k] for k in ("focused", "touched", "valid")}}

    # Exit phase.

    def status_bar_pixels(self):
        found = re.search(r"type=statusBars frame=\[0,0\]\[\d+,(\d+)\]", self.d.adb("shell", "dumpsys", "window"))
        require(found, "No status bar inset")
        return int(found.group(1))

    def label(self, scene):
        self.launch(scene, 2.5)
        require(self.d.find("popup") is None, "The list started open")
        self.new()
        pressed = self.tap("label")
        self.d.settle(2)
        pressed += self.new()
        require(self.d.find("popup") is not None, f"The label press did not open the list: {pressed}")
        found = [(c["open"], c["reason"]) for c in calls(pressed, "select-open")]
        require(found == [(True, "trigger-press")], str(pressed))
        self.expect_focus("popup")
        return {"press": pressed, "focus": "popup"}

    def root_4676(self):
        return self.label("field-label")

    def root_4707(self):
        return self.label("field-label-id")

    def root_7611(self):
        self.launch("exit-highlight", 2.5)
        self.expect_focus("trigger")
        self.key("down", 2)
        self.expect_focus("option-a")
        self.key("down")
        self.expect_focus("option-b")
        a = self.d.center("option-a")
        popup = self.d.wait_node("popup")["rect"]
        outside = (popup["x"] + popup["width"] + 150, a[1])
        escaped = self.key("escape", 2)
        require(self.closed(escaped) == "escape-key", str(escaped))
        state = self.state("popup")
        require(state["open"] is False and state["transition"] == "ending", f"popup {state}")
        require(self.state("option-b")["highlighted"], "b lost its highlight on closing")
        self.d.move(outside, a)
        self.d.settle(2)
        moved = self.new()
        # The retained popup is inert, so the movement may never reach a. The control shows it can.
        require(self.d.find("popup"), "The popup did not stay mounted")
        require(self.state("option-b")["highlighted"], f"b lost its highlight to the movement: {moved}")
        require(not self.state("option-a")["highlighted"], "a took the highlight")
        return {"escape": escaped, "moveOverA": moved, "highlighted": "option-b", "transition": "ending"}

    def controlled_open(self, scene):
        self.launch(scene, 2.5)
        self.expect_focus("trigger")
        opened = self.key("enter", 1.5)
        require(self.state("popup")["open"], "The list did not open")
        return opened

    def popup_1999(self):
        opened = self.controlled_open("exit-escape")
        events = self.key("escape", 2)
        require(self.closed(events) == "escape-key", str(events))
        state = self.state("popup")
        require(state["open"] is False and state["transition"] == "ending" and state["instant"] == "dismiss",
                f"popup {state}")
        return {"enter": opened, "escape": events, "popup": {k: state[k] for k in ("open", "transition", "instant")}}

    def command(self):
        self.wait_event("command")
        self.d.settle(2.5)
        return self.new()

    def popup_2011(self):
        opened = self.controlled_open("exit-prop-close")
        state = self.state("popup")
        require(state["instant"] == "click", f"popup {state}")
        events = self.command()
        ending = [e for e in self.states(events, "popup") if e["transition"] == "ending"]
        require(ending, f"No ending phase: {events}")
        require(all(e["open"] is False and e["instant"] is None for e in ending), f"Ending {ending}")
        require(self.state("popup")["open"] is False, "The popup stayed open")
        return {"enter": opened, "propClose": events, "ending": {k: ending[0][k] for k in ("open", "transition", "instant")}}

    def popup_2024(self):
        opened = self.controlled_open("exit-prop-reopen")
        escaped = self.key("escape", 1.5)
        state = self.state("popup")
        require(state["open"] is False and state["transition"] == "ending", f"popup {state}")
        events = self.command()
        state = self.state("popup")
        require(state["open"] is True and state["instant"] is None, f"popup {state}")
        return {"enter": opened, "escape": escaped, "propReopen": events,
                "popup": {k: state[k] for k in ("open", "instant")}}

    def root_2109(self):
        self.launch("touch-exit", 2)
        trigger = self.d.center("trigger")
        self.d.tap(trigger)
        self.d.settle(2.5)
        opened = self.new()
        require(self.state("popup")["open"], f"The list did not open: {opened}")
        require(self.state("positioner-style")["position"] == "absolute", str(self.state("positioner-style")))
        before = self.bounds()
        self.d.tap(trigger)
        self.d.settle(2.5)
        closed = self.new()
        state = self.state("popup")
        require(state["open"] is False and state["transition"] == "ending", f"popup {state}: {closed}")
        require(self.state("positioner-style")["position"] == "absolute", str(self.state("positioner-style")))
        after = self.bounds()
        require(after["positioner"] == before["positioner"] and after["trigger"] == before["trigger"],
                f"The positioner moved: {before} -> {after}")
        require(after["positioner"][2] > 0, f"The positioner collapsed: {after}")
        return {"opened": opened, "closed": closed, "before": before, "ending": after}

    def root_2201(self):
        self.launch("reopen", 2.5)
        trigger = self.d.center("trigger")
        outside = self.d.center("outside")
        self.d.tap(trigger)
        self.d.settle(2.5)
        opened = self.new()
        require(self.state("positioner")["side"] == "top", f"{self.state('positioner')}: {opened}")
        first = self.bounds()
        self.d.tap(outside)
        self.d.settle(2.5)
        dismissed = self.new()
        require(self.state("trigger")["open"] is False, f"Still open: {dismissed}")
        require(any(c["open"] is False for c in calls(dismissed, "complete")), f"No close completion: {dismissed}")
        hidden = self.state("positioner-style")
        # Upstream's opacity gate: the closed positioner drops its old position before it shows again.
        require(hidden["opacity"] == 0, f"The closed positioner kept its position: {hidden}")
        require(self.d.find("list") is None, "The closed list stayed visible")
        self.d.tap(trigger)
        self.d.settle(2.5)
        reopened = self.new()
        require(self.d.find("list"), f"The list did not reopen: {reopened}")
        require(self.state("positioner")["side"] == "top", str(self.state("positioner")))
        second = self.bounds()
        shown = self.state("positioner-style")
        require(shown["opacity"] != 0, f"The reopened positioner is hidden: {shown}")
        require(second["list"][3] > 200, f"The list is short: {second}")
        require(second["positioner"] == first["positioner"], f"Position changed: {first} -> {second}")
        return {"first": first, "dismissed": dismissed, "reopened": reopened, "second": second}

    def arrows(self, scene):
        self.launch(scene, 2)
        trigger = self.d.center("trigger")
        self.d.mouse(trigger, hover=True)
        self.d.settle(3.5)
        opened = self.new()
        require(self.d.find("popup"), f"The list did not open: {opened}")
        require(any(e["event"] == "scroll" and e["y"] == 20 for e in opened), f"No native scroll: {opened}")
        require(self.state("up-arrow")["visible"], "The up arrow is not visible")
        require(self.state("down-arrow")["visible"], "The down arrow is not visible")
        self.d.mouse(trigger, hover=True)
        self.d.settle(1.5)
        closed = self.new()
        require(self.closed(closed) is not None, str(closed))
        unmounted = self.click("unmount")
        self.d.settle(2)
        unmounted += self.new()
        require(calls(unmounted, "unmount"), f"No unmount: {unmounted}")
        require(not self.state("up-arrow")["visible"], "The up arrow stayed visible")
        require(not self.state("down-arrow")["visible"], "The down arrow stayed visible")
        return {"opened": opened, "closed": closed, "unmounted": unmounted}

    def root_2450(self):
        return {"plain": self.arrows("arrows"), "strict": self.arrows("arrows-strict")}

    # Alignment, in points.

    def aligned(self, scene, edge, outer=("value", "item-text")):
        self.launch(scene, 3)
        self.d.settle(1)
        bounds = self.bounds()
        require(self.state("positioner")["side"] == "none", str(self.state("positioner")))
        a, b = (bounds[name] for name in outer)
        require(a and b and a[2] > 0 and b[2] > 0, f"Unmeasured {bounds}")
        left, right = a[0], a[0] + a[2]
        other = b[0] if edge == "left" else b[0] + b[2]
        mine = left if edge == "left" else right
        require(abs(mine - other) < 1, f"The {edge} edges differ by {mine - other}: {bounds}")
        return {"side": "none", "edge": edge, "difference": round(mine - other, 3), "bounds": bounds}

    def popup_274(self):
        return self.aligned("align-ltr", "left")

    def popup_336(self):
        return self.aligned("align-inset", "left")

    def popup_410(self):
        return self.aligned("align-rtl", "right")

    def popup_472(self):
        return self.aligned("align-rtl-empty", "right", ("trigger", "positioner"))

    def popup_528(self):
        self.launch("realign", 2)
        record = {}

        def check(step, name):
            self.d.settle(2.5)
            bounds = self.bounds()
            require(self.state("positioner")["side"] == "none", str(self.state("positioner")))
            value, item = bounds["value"], bounds[name]
            difference = value[1] + value[3] / 2 - (item[1] + item[3] / 2)
            require(abs(difference) < 1, f"{step}: centers differ by {difference}: {bounds}")
            record[step] = {"item": name, "difference": round(difference, 3), "bounds": bounds}

        self.click("trigger")
        check("first", "first-item-text")
        self.key("escape", 2)
        require(self.state("trigger")["open"] is False, "Still open")
        self.click("trigger")
        check("reopened", "first-item-text")
        self.click("option-banana")
        self.d.settle(1.5)
        require(self.state("trigger")["open"] is False, "Still open")
        self.click("trigger")
        check("selected", "selected-item-text")
        return record

    # The alignment fallback near the window edges, in points.

    def placed(self, scene):
        self.launch(scene, 3)
        self.d.settle(1)
        bounds = self.bounds()
        require(bounds["popup"] and bounds["popup"][2] > 0, f"Unmeasured {bounds}")
        return self.state("positioner")["side"], bounds["trigger"], bounds["popup"]

    def edge_fallback(self):
        side, trigger, popup = self.placed("fallback-top")
        record = {"statusBar": self.status_bar_pixels() / self.density()}
        require(trigger[1] < record["statusBar"] + 20, f"The trigger is not near the top: {trigger}")
        require(side == "bottom" and popup[1] >= trigger[1] + trigger[3] - 1, f"top: {side} {trigger} {popup}")
        record["top"] = {"side": side, "trigger": trigger, "popup": popup}
        side, trigger, popup = self.placed("fallback-bottom")
        require(side == "top" and popup[1] + popup[3] <= trigger[1] + 1, f"bottom: {side} {trigger} {popup}")
        record["bottom"] = {"side": side, "trigger": trigger, "popup": popup}
        side, trigger, popup = self.placed("fallback-left")
        require(trigger[0] < 1, f"The trigger is not at the left edge: {trigger}")
        require(side == "none" and popup[0] >= 4.5, f"left: {side} {trigger} {popup}")
        record["left"] = {"side": side, "trigger": trigger, "popup": popup}
        return record

    def popup_1711(self):
        self.launch("resize", 3)
        # Alignment lands after a measurement round trip, slowly on a busy machine.
        deadline = time.monotonic() + 30
        while self.state("positioner")["side"] != "none" and time.monotonic() < deadline:
            time.sleep(1)
        self.d.settle(1)
        require(self.state("positioner")["side"] == "none", str(self.state("positioner")))
        popup = self.bounds()["popup"]
        window = self.d.events("ready")[-1]["window"]
        gap = window["height"] - popup[1] - popup[3]
        record = {"popup": popup, "window": window["height"], "gap": round(gap, 2)}
        require(self.d.find("popup"), "The list is not open")
        self.new()
        size = self.d.adb("shell", "wm", "size").split()[-1]
        width, height = map(int, size.split("x"))
        try:
            self.d.adb("shell", "wm", "size", f"{width}x{height - 300}")
            self.d.settle(4)
            resized = self.new()
            require(self.d.find("popup") is None, f"The list stayed open: {resized}")
        finally:
            self.d.adb("shell", "wm", "size", "reset")
            self.d.settle(2)
        require(self.closed(resized) == "window-resize", str(resized))
        return {**record, "resized": resized}

    # Filter.

    def filter_open(self, scene):
        self.launch(scene, 2)
        self.click("trigger")
        self.d.settle(2)
        self.expect_focus("input")
        self.new()

    def input_text(self):
        node = self.d.wait_node("input")
        return node.get("text") or ""

    def typed(self):
        found = self.d.events("input-text")
        return found[-1]["text"] if found else None

    def filter_490(self):
        self.filter_open("filter-reopen")
        typed = self.text("ja")
        require(self.d.find("option-Japan") and not self.d.find("option-Germany"), f"Not filtered: {typed}")
        escaped = self.key("escape", 2)
        require(self.closed(escaped) == "escape-key", str(escaped))
        require(self.state("popup")["transition"] == "ending", str(self.state("popup")))
        reopened = self.click("trigger")
        self.d.settle(2)
        reopened += self.new()
        require(self.state("popup")["open"] is True, f"popup {self.state('popup')}")
        text = self.input_text()
        require(text in ("", "Filter countries"), f"The query stayed: {text!r}")
        options = [n["identifier"] for n in self.d.nodes() if str(n.get("identifier", "")).startswith("option-")]
        require(len(options) == 4, f"Options {options}")
        require(self.state("option-Germany")["highlighted"], "Germany is not highlighted")
        return {"typed": typed, "escape": escaped, "reopened": reopened, "inputText": text, "options": options}

    def filter_527(self):
        self.filter_open("filter-cleared-exit")
        typed = self.text("a")
        typed += self.backspace()
        require(self.input_text() in ("", "Filter countries"), self.input_text())
        require(not self.state("option-Germany")["highlighted"], "Germany is highlighted")
        mark = len(self.d.events("state"))
        escaped = self.key("escape", 2.5)
        require(self.closed(escaped) == "escape-key", str(escaped))
        require(calls(escaped, "unmount"), f"The exit never finished: {escaped}")
        require(self.d.find("popup") is None, "The popup stayed")
        later = [e for e in self.d.events("state")[mark:] if e.get("highlighted")]
        require(not later, f"Highlighted during the exit: {later}")
        return {"typed": typed, "escape": escaped, "highlightedWhileClosing": later}

    def filter_1517(self):
        self.filter_open("filter-external-exit")
        typed = self.text("jp")

        def options():
            return [n["identifier"] for n in self.d.nodes() if str(n.get("identifier", "")).startswith("option-")]

        require(options() == ["option-Japan"], f"Options {options()}")
        escaped = self.key("escape", 2.5)
        require(self.closed(escaped) == "escape-key", str(escaped))
        require(self.state("popup")["transition"] == "ending", str(self.state("popup")))
        during = options()
        require(during == ["option-Japan"], f"Options during the exit {during}")
        cleared = [e for e in self.d.events("query") if e["reason"] == "popup-close"]
        require(not cleared, f"The query cleared before the exit finished: {cleared}")
        finished = self.click("finish")
        self.d.settle(2)
        finished += self.new()
        require(self.d.find("popup") is None, "The popup stayed")
        queries = [(e["value"], e["reason"]) for e in self.d.events("query")]
        require(queries and queries[-1] == ("", "popup-close"), f"Queries {queries}")
        return {"typed": typed, "escape": escaped, "duringExit": during, "finished": finished, "queries": queries}

    def filter_1318(self):
        self.filter_open("filter-reopen")
        self.expect_focus("input")
        escaped = self.key("escape", 2)
        require(self.closed(escaped) == "escape-key", str(escaped))
        require(self.state("popup")["transition"] == "ending", str(self.state("popup")))
        self.expect_focus("input")
        require(not [e for e in escaped if e["event"] == "blur" and e["target"] == "input"], f"Input blurred: {escaped}")
        typed = self.text("j")
        values = calls(escaped + typed, "value")
        require(not values, f"Typing during the exit selected: {values}")
        require(self.state("popup")["transition"] == "ending", str(self.state("popup")))
        self.expect_focus("input")
        return {"escape": escaped, "typed": typed, "focus": "input", "values": []}

    # Pointer and screen reader presses.

    def reader_75(self):
        self.launch("screen-reader", 2)
        pressed = self.click("trigger", hover=False)
        self.d.settle(2.5)
        pressed += self.new()
        self.expect_focus("input")
        highlighted = [e for e in self.d.events("state") if e.get("highlighted")]
        require(not highlighted, f"A press highlighted an option: {highlighted}")
        return {"press": pressed, "focus": "input", "highlighted": []}

    def talkback(self, enabled):
        if enabled:
            self.d.adb("shell", "pm", "set-permission-flags", TALKBACK.split("/")[0],
                       "android.permission.POST_NOTIFICATIONS", "user-set", "user-fixed")
            self.d.adb("shell", "settings", "put", "secure", "enabled_accessibility_services", TALKBACK)
        else:
            self.d.adb("shell", "settings", "delete", "secure", "enabled_accessibility_services")
        self.d.adb("shell", "settings", "put", "secure", "accessibility_enabled", "1" if enabled else "0")
        self.d.settle(6 if enabled else 2)

    def contact(self, *points):
        """One finger on the emulator's own touchscreen, which TalkBack watches, through the points."""
        width, height = map(int, self.d.adb("shell", "wm", "size").split()[-1].split("x"))

        def position(point):
            return [f"EV_ABS:ABS_MT_POSITION_X:{point[0] * 32767 // width}",
                    f"EV_ABS:ABS_MT_POSITION_Y:{point[1] * 32767 // height}"]

        def send(*events):
            self.d.adb("emu", "event", "send", *events, "EV_SYN:0:0")

        send("EV_ABS:ABS_MT_SLOT:0", "EV_ABS:ABS_MT_TRACKING_ID:1", *position(points[0]),
             "EV_ABS:ABS_MT_PRESSURE:200", "EV_ABS:ABS_MT_TOUCH_MAJOR:100")
        for point in points[1:]:
            send(*position(point))
        send("EV_ABS:ABS_MT_PRESSURE:0", "EV_ABS:ABS_MT_TRACKING_ID:-1")

    def swipe_next(self):
        """TalkBack's next-item gesture, well below every control."""
        self.contact(*[(150 + 800 * step // 12, 1800) for step in range(13)])
        self.d.settle(3)
        return self.new()

    def double_tap(self):
        """TalkBack's activation gesture, away from every control."""
        for _ in range(2):
            self.contact((1020, 800))
        self.d.settle(4)
        return self.new()

    def reader_58(self):
        self.launch("screen-reader", 2)
        self.new()
        try:
            self.talkback(True)
            # TalkBack starts on the screen's first control, the trigger.
            self.new()
            activated = self.double_tap()
        finally:
            self.talkback(False)
        require([c["open"] for c in calls(activated, "select-open")] == [True], str(activated))
        self.d.settle(2)
        self.expect_focus("input")
        require(self.state("option-Australia")["highlighted"], "Australia is not highlighted")
        require(not self.state("option-France")["highlighted"], "France is highlighted")
        return {"activate": activated, "focus": "input", "highlighted": "option-Australia"}

    def reader_98(self):
        self.launch("screen-reader", 2)
        self.click("trigger")
        self.d.settle(2)
        self.expect_focus("input")
        self.new()
        require(not self.state("option-France")["highlighted"], "France is highlighted")
        try:
            self.talkback(True)
            self.new()
            # From the focused input, past Australia to France.
            navigated = self.swipe_next() + self.swipe_next()
            self.d.screenshot(str(self.args.evidence / "reader_98.png"))
            require(not [e for e in self.d.events("state") if e["target"] == "option-France" and e["highlighted"]],
                    "TalkBack navigation highlighted France")
            activated = self.double_tap()
        finally:
            self.talkback(False)
        values = [c["value"] for c in calls(navigated + activated, "value")]
        require(values == ["fr"], f"Values {values}: {navigated + activated}")
        require(not calls(navigated, "value"), f"Navigation selected: {navigated}")
        require(self.d.find("popup") is None, "The list stayed open")
        return {"navigate": navigated, "activate": activated, "values": values, "listOpen": False}


STOCK = ["root_4247", "root_4288", "root_4676", "root_4707", "popup_1999", "popup_2011", "popup_2024", "root_2109", "root_2201",
         "popup_274", "popup_336", "popup_410", "popup_472", "popup_528", "filter_490", "filter_527",
         "filter_1517", "filter_1318", "reader_58", "reader_98", "edge_fallback", "popup_1711"]
POINTER = ["root_7019", "root_7326", "root_7611", "root_2450", "reader_75"]

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("target", "session"):
        parser.add_argument("--" + flag, required=True)
    for flag in ("agent-state", "evidence", "app", "work"):
        parser.add_argument("--" + flag, type=Path, required=True)
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--host", choices=("stock", "pointer"), required=True)
    parser.add_argument("cases", nargs="*", choices=[[], *STOCK, *POINTER])
    args = parser.parse_args()
    args.evidence.mkdir(parents=True, exist_ok=True)
    replay, report, failed = Replay(args), {}, False
    replay.d.build_mouse(args.work)
    for name in args.cases or (STOCK if args.host == "stock" else POINTER):
        try:
            report[name] = {"status": "passed", **getattr(replay, name)()}
        except AssertionError as error:
            report[name], failed = {"status": "failed", "error": str(error)}, True
        if "served" not in report:
            report["served"] = replay.served()
        (args.evidence / f"{args.host}.json").write_text(json.dumps(report, indent=1) + "\n")
        print(name, report[name]["status"], report[name].get("error", "")[:600], flush=True)
    raise SystemExit(failed)
