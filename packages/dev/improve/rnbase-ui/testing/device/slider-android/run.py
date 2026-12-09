"""Replay Slider focus, pointer and stacking behaviour on an installed Android Fabric app."""
import argparse
import importlib.util
import os
import json
import struct
import subprocess
import sys
import time
import zlib
from pathlib import Path

sys.dont_write_bytecode = True
here = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("select_keys", here.parent / "select-keys-android" / "run.py")
keys = importlib.util.module_from_spec(spec)
spec.loader.exec_module(keys)
require, calls = keys.require, keys.calls

MODULES = [
    "field/root/FieldRoot.native.js",
    "slider/control/SliderControl.native.js",
    "slider/root/SliderRoot.native.js",
    "slider/thumb/SliderThumb.native.js",
]
DEVICE_JAR = "/data/local/tmp/rnss-contact.jar"


def pixel(path, x, y):
    """One pixel of an 8 bit RGB or RGBA PNG, as screencap writes it."""
    data = path.read_bytes()
    width, = struct.unpack(">I", data[16:20])
    bpp = {2: 3, 6: 4}[data[25]]
    stream, offset = b"", 8
    while offset < len(data):
        size, = struct.unpack(">I", data[offset:offset + 4])
        if data[offset + 4:offset + 8] == b"IDAT":
            stream += data[offset + 8:offset + 8 + size]
        offset += size + 12
    raw, stride = zlib.decompress(stream), width * bpp
    previous = bytearray(stride)
    for row in range(y + 1):
        start = row * (stride + 1)
        kind, line = raw[start], bytearray(raw[start + 1:start + 1 + stride])
        for i in range(stride):
            left = line[i - bpp] if i >= bpp else 0
            up = previous[i]
            corner = previous[i - bpp] if i >= bpp else 0
            if kind == 1:
                line[i] = (line[i] + left) & 255
            elif kind == 2:
                line[i] = (line[i] + up) & 255
            elif kind == 3:
                line[i] = (line[i] + (left + up) // 2) & 255
            elif kind == 4:
                estimate = left + up - corner
                best = min((left, up, corner), key=lambda c: abs(estimate - c))
                line[i] = (line[i] + best) & 255
        previous = line
    return tuple(previous[x * bpp:x * bpp + 3])


class Replay(keys.Replay):
    template = here / "App.jsx.template"
    modules = MODULES

    def build_contact(self, work):
        sdk = Path(os.environ.get("ANDROID_HOME", Path.home() / "Library/Android/sdk"))
        classes = Path(work) / "contact-classes"
        classes.mkdir(parents=True, exist_ok=True)
        platform = sdk / "platforms/android-36/android.jar"
        env = {**os.environ}
        env["PATH"] = f"{env['JAVA_HOME']}/bin{os.pathsep}{env['PATH']}"
        subprocess.run([Path(env["JAVA_HOME"]) / "bin/javac", "--release", "8", "-cp", platform, "-d", classes,
                        here / "Contact.java"], cwd=classes, env=env, check=True)
        jar = Path(work) / "contact.jar"
        subprocess.run([sdk / "build-tools/36.0.0/d8", "--min-api", "31", "--lib", platform,
                        "--output", jar, *classes.glob("*.class")], cwd=classes, env=env, check=True)
        self.d.adb("push", str(jar), DEVICE_JAR)

    # Helpers.

    def geometry(self):
        """Control bounds in pixels. The app window starts at the screen origin."""
        density = self.d.events("ready")[-1]["density"]
        bounds = self.d.events("measure")[-1]["bounds"]
        thumb = self.d.wait_node("thumb")["rect"]
        # The accessibility bounds are clipped to the control, so one side of an end thumb moves.
        left, top, width, _ = (v * density for v in bounds["thumb"])
        require(abs(thumb["y"] - top) < 3
                and min(abs(thumb["x"] - left), abs(thumb["x"] + thumb["width"] - left - width)) < 3,
                f"Origin differs: {thumb} {bounds}")
        return [v * density for v in bounds["control"]]

    def point(self, fraction, height=.5):
        left, top, width, tall = self.control
        # One pixel inside the edges, so that both ends stay on the control.
        x = min(max(left + fraction * width, left + 1), left + width - 1)
        return round(x), round(top + tall * height)

    def contact(self, tool, *points, button="primary", ending="up", settle=1.5):
        args = [",".join(map(str, p)) for p in points]
        self.d.actions.append({"contact": tool, "button": button, "ending": ending, "points": args})
        self.d.adb("shell", f"CLASSPATH={DEVICE_JAR}", "app_process", "/system/bin", "Contact",
                   tool, button, ending, *args)
        self.d.settle(settle)
        return self.new()

    def open_scene(self, scene):
        self.launch(scene, 2)
        self.d.settle(1)
        self.control = self.geometry()
        self.new()

    def changes(self, events):
        return [[c["value"], c["reason"], c["index"]] for c in calls(events, "change")]

    def commits(self, events):
        return [[c["value"], c["reason"]] for c in calls(events, "commit")]

    def focus_of(self, events):
        return [(e["event"], e["target"]) for e in events if e["event"] in ("focus", "blur")]

    def field(self):
        return self.state("field")["focused"]

    def command(self, step):
        deadline = time.monotonic() + 25
        while len(self.d.events("command")) < step:
            require(time.monotonic() < deadline, f"No command {step}")
            time.sleep(.5)
        self.d.settle(1.5)
        return self.new()

    # Field focus.

    def focused_scene(self, scene, tabs):
        self.launch(scene, 2)
        require(self.field() is False, "The field started focused")
        self.new()
        events = []
        for _ in range(tabs):
            events += self.key("tab", .3)
        require(self.field() is True, f"The field is not focused: {events}")
        require(not self.d.events("command"), "The command ran before the focus check")
        return events

    def root_3462(self):
        events = self.focused_scene("focus-disable", 1)
        after = self.command(1)
        require(self.field() is False, f"The field kept its focus: {after}")
        return {"tab": events, "disabled": after, "field": [False, True, False]}

    def root_3476(self):
        events = self.focused_scene("focus-unmount", 1)
        after = self.command(1)
        require(self.d.find("thumb") is None, "The thumb stayed mounted")
        require(self.field() is False, f"The field kept its focus: {after}")
        return {"tab": events, "unmounted": after, "field": [False, True, False]}

    def root_3492(self):
        events = self.focused_scene("focus-sibling", 2)
        self.expect_focus("thumb-1")
        after = self.command(1)
        require(self.field() is True, f"The field lost its focus: {after}")
        self.expect_focus("thumb-1")
        return {"tab": events, "disabled": after, "field": [False, True, True], "focus": "thumb-1"}

    def root_3511(self):
        events = self.focused_scene("focus-both", 2)
        self.expect_focus("thumb-1")
        disabled = self.command(1)
        require(self.field() is True, f"The field lost its focus on disable: {disabled}")
        unmounted = self.command(2)
        require(self.d.find("thumb") is None, "The sibling stayed mounted")
        require(self.field() is True, f"The field lost its focus on unmount: {unmounted}")
        self.expect_focus("thumb-1")
        return {"tab": events, "disabled": disabled, "unmounted": unmounted, "focus": "thumb-1"}

    def root_287(self):
        events = self.focused_scene("blur-disable", 1)
        self.expect_focus("thumb")
        after = self.command(1)
        require(("blur", "thumb") in self.focus_of(after), f"No blur: {after}")
        require("thumb" not in self.focused(), f"The disabled thumb kept focus: {self.focused()}")
        return {"tab": events, "disabled": after}

    # Contacts.

    def root_866(self):
        record = {}
        for tool in ("finger", "stylus"):
            self.open_scene("tap")
            events = self.contact(tool, self.point(.5))
            require(self.commits(events) == [[50, "track-press"]], f"{tool}: {events}")
            record[tool] = events
        return record

    def root_990(self):
        record = {}
        for tool in ("mouse", "stylus", "finger"):
            self.open_scene("cancel")
            cancelled = self.contact(tool, self.point(.5), ending="cancel")
            require(self.changes(cancelled) and self.changes(cancelled)[-1][0] == 50, f"{tool}: {cancelled}")
            fresh = self.contact("finger", self.point(.3))
            require(calls(fresh, "prevented"), f"{tool}: the second pointer down was not prevented: {fresh}")
            require(self.changes(fresh) and self.changes(fresh)[-1][0] == 30, f"{tool}: {fresh}")
            require([c[0] for c in self.commits(fresh)] == [30], f"{tool}: {fresh}")
            record[tool] = {"cancelled": cancelled, "fresh": fresh}
        return record

    def root_1061(self):
        record = {}
        for tool in ("finger", "stylus"):
            self.open_scene("step3")
            events = self.contact(tool, self.point(1))
            require(not self.changes(events), f"{tool}: the thumb tap changed the value: {events}")
            track = self.contact(tool, self.point(.3))
            require(self.changes(track) and self.changes(track)[-1][0] == 30, f"{tool}: {track}")
            record[tool] = {"thumb": events, "track": track}
        return record

    def root_1765(self):
        self.open_scene("focus30")
        require("thumb" not in self.focused(), "The thumb started focused")
        events = self.contact("finger", self.point(0))
        self.expect_focus("thumb")
        return {"touch": events, "focus": "thumb"}

    def root_1780(self):
        self.open_scene("step10")
        require("thumb" not in self.focused(), "The thumb started focused")
        events = self.contact("mouse", self.point(.01), self.point(.5))
        require(self.changes(events), f"The drag changed nothing: {events}")
        self.expect_focus("thumb")
        return {"drag": events, "focus": "thumb"}

    def root_1959(self):
        self.open_scene("right")
        events = self.contact("mouse", self.point(.41), button="secondary")
        require(not self.changes(events) and not self.commits(events), f"A right click reacted: {events}")
        primary = self.contact("mouse", self.point(.41))
        require(self.changes(primary) and self.changes(primary)[-1][0] == 41, str(primary))
        return {"secondary": events, "primary": primary}

    def swapped(self, height):
        self.open_scene("swap")
        events = self.contact("mouse", self.point(.2, height), (*self.point(.7, height), "jump"))
        changes = self.changes(events)
        require(changes and changes[-1][0] == [40, 70] and changes[-1][2] == 1, f"Changes {changes}")
        require(self.commits(events) == [[[40, 70], "drag"]], str(events))
        self.expect_focus("thumb-1")
        return {"drag": events, "focus": "thumb-1"}

    def root_2119(self):
        # At 20% the thumb covers the middle of the 44 point control, not its top.
        return {"thumb": self.swapped(.5), "track": self.swapped(.1)}

    def root_2181(self):
        self.open_scene("veto")
        self.key("tab")
        self.expect_focus("thumb")
        self.new()
        events = self.contact("mouse", self.point(.2), (*self.point(.7), "jump"), (*self.point(.3), "jump"))
        changes = self.changes(events)
        require([[40, 70], "drag", 1] in changes, f"No vetoed proposal: {changes}")
        require(changes[-1][0] == [30, 40] and changes[-1][2] == 0, f"Changes {changes}")
        require(self.commits(events) == [[[30, 40], "drag"]], str(events))
        require(("focus", "thumb-1") not in self.focus_of(events), f"Focus moved: {self.focus_of(events)}")
        self.expect_focus("thumb")
        return {"drag": events, "focus": "thumb"}

    def root_146(self):
        # A drag from either end moves the thumb nearest it, from its value clamped into 20 to 40.
        record = {}
        for start, end, expected in ((1, .2, [20, 24]), (0, .2, [24, 40])):
            self.open_scene("out-of-range")
            events = self.contact("finger", self.point(start), self.point(end))
            changes = self.changes(events)
            require(changes and changes[-1][0] == expected, f"Changes from {start}: {changes}")
            require(self.d.find("thumb") and self.d.find("thumb-1"), "A thumb is missing")
            record[f"from {start}"] = events
        return {"sliders": 2, **record}

    def root_1734(self):
        self.open_scene("dropped")
        events = self.contact("mouse", self.point(.01), (*self.point(.1), "jump"), (*self.point(.11), "released"))
        values = [c[0] for c in self.changes(events)]
        require(values == [1, 10], f"Changes {values}")
        return {"drag": events, "values": values}

    def control_258(self):
        self.open_scene("text")
        events = self.contact("finger", self.point(.6, .15))
        require([60, "track-press", 0] in self.changes(events), f"{events}")
        return {"touch": events}

    # Thumb.

    def thumb_300(self):
        self.open_scene("events")
        pressed = self.contact("mouse", self.point(.4))
        self.expect_focus("thumb")
        require(self.focus_of(pressed) == [("focus", "thumb")], f"Events {pressed}")
        key = self.key("right")
        require([c[0] for c in self.changes(key)] == [41], f"The key did not step: {key}")
        require(not self.focus_of(key), f"Extra events {key}")
        self.expect_focus("thumb")
        return {"press": pressed, "key": key}

    def script(self, tool, *steps, settle=1.5):
        """Several contacts at once; see Contact.java for the steps."""
        self.d.actions.append({"contact": tool, "script": list(steps)})
        self.d.adb("shell", f"CLASSPATH={DEVICE_JAR}", "app_process", "/system/bin", "Contact", "script", tool, *steps)
        self.d.settle(settle)
        return self.new()

    def beside(self):
        """The centre of the box beside the control, in pixels."""
        density = self.d.events("ready")[-1]["density"]
        x, y, width, height = self.d.events("measure")[-1]["bounds"]["elsewhere"]
        return round((x + width / 2) * density), round((y + height / 2) * density)

    def dragging(self, events):
        return [e["dragging"] for e in events if e["event"] == "state" and e["target"] == "dragging"]

    def wait_commands(self, count):
        deadline = time.monotonic() + 25
        while len(self.d.events("command")) < count:
            require(time.monotonic() < deadline, f"No command {count}")
            time.sleep(.5)
        self.d.settle(1)
        return self.new()

    def after(self, events, name):
        """The records that follow the first one of that name."""
        names = [e["event"] for e in events]
        require(name in names, f"No {name} record in {events}")
        return events[names.index(name) + 1:]

    # Contacts that end or overlap.

    def control_353(self):
        record = {}
        for end in ("u", "c"):
            self.open_scene("gestures")
            first, second, last = self.point(.4), self.point(.7), self.point(.8)
            other = self.beside()
            events = self.script("finger", f"d1@{first[0]},{first[1]}", f"m1@{second[0]},{second[1]}",
                                 f"d2@{other[0]},{other[1]}", f"{end}2", f"m1@{last[0]},{last[1]}", "x")
            touches = [(i, e) for i, e in enumerate(events) if e["event"] == "touch"]
            landed = [i for i, e in touches if e["phase"] == "start" and e["down"] == 2]
            require(landed, f"The second finger never landed: {events}")
            changes = self.changes(events)
            require(changes and changes[-1][0] == 80, f"Changes {changes}")
            require(self.commits(events) == [[80, "drag"]], f"Commits {self.commits(events)}")
            moved = max(i for i, e in enumerate(events) if e["event"] == "change")
            commit = [i for i, e in enumerate(events) if e["event"] == "commit"][0]
            lifts = [i for i, e in touches if e["phase"] in ("end", "cancel") and landed[0] < i < moved]
            require(lifts, f"The second finger never lifted before the last move: {events}")
            require(lifts[-1] < moved < commit, f"The drag ended with the other finger: {events}")
            require(self.dragging(events) == [True, False], f"Dragging {self.dragging(events)}")
            record["touchEnd" if end == "u" else "touchCancel"] = events
        return record

    def cancelled(self, tool, scene="gestures"):
        self.open_scene(scene)
        first, second = self.point(.4), self.point(.7)
        return first, second

    def control_425(self):
        record = {}
        for tool in ("mouse", "stylus"):
            first, second = self.cancelled(tool)
            events = self.script(tool, f"d1@{first[0]},{first[1]}", f"m1@{second[0]},{second[1]}", "x")
            require(self.changes(events) and self.changes(events)[-1][0] == 70, f"{tool}: {events}")
            require(self.commits(events) == [[70, "drag"]], f"{tool}: commits {self.commits(events)}")
            require(self.dragging(events) == [True, False], f"{tool}: dragging {self.dragging(events)}")
            other = self.beside()
            outside = self.script(tool, f"d1@{other[0]},{other[1]}", f"m1@{other[0] + 40},{other[1]}",
                                  f"u1")
            require(not self.changes(outside) and not self.commits(outside), f"{tool}: {outside}")
            record[tool] = {"cancelled": events, "outside": outside}
        return record

    def control_387(self):
        record = {}
        for tool in ("mouse", "stylus"):
            self.open_scene("gestures-disable")
            first = self.point(.4)
            touch = self.script("finger", f"d1@{first[0]},{first[1]}", "w1500", "x", settle=.5)
            require(not self.commits(touch), f"The disabled touch committed: {touch}")
            self.wait_commands(2)
            start, end = self.point(.5), self.point(.7)
            events = self.script(tool, f"d1@{start[0]},{start[1]}", f"m1@{end[0]},{end[1]}", "x")
            require(self.changes(events) and self.changes(events)[-1][0] == 70, f"{tool}: {events}")
            require(self.commits(events) == [[70, "drag"]], f"{tool}: commits {self.commits(events)}")
            require(self.dragging(events)[-1:] == [False], f"{tool}: dragging {self.dragging(events)}")
            other = self.beside()
            outside = self.script(tool, f"d1@{other[0]},{other[1]}", f"m1@{other[0] + 40},{other[1]}", "u1")
            require(not self.changes(outside) and not self.commits(outside), f"{tool}: {outside}")
            record[tool] = {"touch": touch, "cancelled": events, "outside": outside}
        return record

    def control_452(self):
        first, second = self.cancelled("finger")
        events = self.script("finger", f"d1@{first[0]},{first[1]}", f"m1@{second[0]},{second[1]}", "x")
        require(self.changes(events) and self.changes(events)[-1][0] == 70, f"{events}")
        require(self.commits(events) == [[70, "drag"]], f"Commits {self.commits(events)}")
        require(self.dragging(events) == [True, False], f"Dragging {self.dragging(events)}")
        other = self.beside()
        outside = self.script("finger", f"d1@{other[0]},{other[1]}", f"m1@{other[0] + 40},{other[1]}", "u1")
        require(not self.changes(outside) and not self.commits(outside), f"{outside}")
        return {"cancelled": events, "outside": outside}

    def control_493(self):
        self.open_scene("shrink")
        thumb, move = self.point(.3), self.point(.5)
        events = self.script("mouse", f"d1@{thumb[0]},{thumb[1]}", f"m1@{move[0]},{move[1]}", "w2500",
                             f"m1@{move[0] + 20},{move[1]}", "u1", settle=2)
        before = events[:[e["event"] for e in events].index("resize")]
        require(self.changes(before) and self.changes(before)[-1][0] == [10, 20, 50], f"Changes {self.changes(before)}")
        later = self.after(events, "resize")
        require(not self.changes(later) and not self.commits(later), f"After the shrink: {later}")
        require(self.d.find("thumb-2") is None and self.d.find("thumb-1"), "The range did not shrink")
        return {"events": events}

    def control_619(self):
        self.open_scene("grow")
        thumb, move = self.point(.2), self.point(.4)
        events = self.script("mouse", f"d1@{thumb[0]},{thumb[1]}", f"m1@{move[0]},{move[1]}", "w2500", "u1",
                             settle=2)
        before = events[:[e["event"] for e in events].index("resize")]
        require(self.changes(before) and self.changes(before)[-1][0] == [10, 40], f"Changes {self.changes(before)}")
        later = self.after(events, "resize")
        require(not self.commits(later), f"A stale value committed: {later}")
        require(self.d.find("thumb-2"), "The range did not grow")
        third, end = self.point(.3), self.point(.8)
        fresh = self.script("mouse", f"d1@{third[0]},{third[1]}", f"m1@{end[0]},{end[1]}", "u1")
        require(self.changes(fresh) and self.changes(fresh)[-1][0] == [10, 20, 80], f"Changes {self.changes(fresh)}")
        require(self.commits(fresh) == [[[10, 20, 80], "drag"]], f"Commits {self.commits(fresh)}")
        return {"grown": events, "fresh": fresh}

    def root_303(self):
        self.open_scene("gestures-disabled")
        down, move = self.point(.21), self.point(.3)
        events = self.script("finger", f"d1@{down[0]},{down[1]}", "w1500", f"m1@{move[0]},{move[1]}", "u1")
        require(self.changes(events) == [[21, "track-press", 0]], f"Changes {self.changes(events)}")
        require(("blur", "thumb") in self.focus_of(self.after(events, "command")), f"No blur: {events}")
        require("thumb" not in self.focused(), f"The thumb kept focus: {self.focused()}")
        require(not self.commits(events), f"Commits {self.commits(events)}")
        return {"events": events}

    # Tab sequence and labels.

    def thumb_529(self):
        self.launch("events", 2)
        self.key("tab")
        self.expect_focus("thumb")
        self.launch("tab-out", 2)
        events = self.key("tab")
        self.expect_focus("outside")
        require(("focus", "thumb") not in self.focus_of(events), f"The thumb took focus: {events}")
        return {"tab": events}

    def thumb_666(self):
        self.launch("stack", 2)

        colours = []
        for focus, expected in (("thumb", "red"), ("thumb-1", "blue"), ("outside", "blue")):
            self.key("tab")
            self.expect_focus(focus)
            colours.append(self.on_top("stack_" + focus))
            require(colours[-1] == expected, f"With focus on {focus} the top thumb is {colours[-1]}")
        # Shift+Tab walks back through the same thumbs, in the same order.
        back = []
        for focus in ("thumb-1", "thumb"):
            self.shift_tab()
            self.expect_focus(focus)
            back.append(focus)
        require(self.on_top("stack_back") == "red", "The first thumb is not on top")
        return {"focus": ["thumb", "thumb-1", "outside"], "onTop": colours, "back": back}

    def on_top(self, name):
        """The colour drawn where the two thumbs overlap, beside the focus outline."""
        path = self.args.evidence / f"{name}.png"
        self.d.screenshot(str(path))
        node = self.d.wait_node("thumb")["rect"]
        x = round(node["x"] + node["width"] / 2)
        y = round(node["y"] + node["height"] / 2)
        red, green, blue = pixel(path, x, y)
        if red > 200 and blue < 60:
            return "red"
        if blue > 200 and red < 60:
            return "blue"
        return f"rgb({red}, {green}, {blue})"


STOCK = ["root_3462", "root_3476", "root_3492", "root_3511", "root_287", "root_866", "root_1061", "root_1765",
         "root_146", "control_258", "thumb_666", "control_353", "control_452", "root_303", "thumb_529"]
POINTER = ["control_387", "control_425", "control_493", "control_619", "root_990", "root_1780", "root_1959", "root_2119", "root_2181", "root_1734", "thumb_300"]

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
    replay.build_contact(args.work)
    for name in args.cases or (STOCK if args.host == "stock" else POINTER):
        try:
            report[name] = {"status": "passed", **getattr(replay, name)()}
        except (AssertionError, KeyError, IndexError) as error:
            report[name], failed = {"status": "failed", "error": repr(error)}, True
        print(name, report[name]["status"], report[name].get("error", "")[:600], flush=True)
        if "served" not in report and replay.d.events("ready"):
            report["served"] = replay.served()
        (args.evidence / f"{args.host}.json").write_text(json.dumps(report, indent=1) + "\n")
    raise SystemExit(failed)
