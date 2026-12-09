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
         "root_146", "control_258", "thumb_666"]
POINTER = ["root_990", "root_1780", "root_1959", "root_2119", "root_2181", "root_1734", "thumb_300"]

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
