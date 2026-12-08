"""Installed Android input and observation for the Menu replay."""

import json
import os
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path

# adb subprocesses are forked while the mouse channel is open.
os.environ.setdefault("GRPC_ENABLE_FORK_SUPPORT", "0")
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "upstream-e2e"))
from android_mouse import AndroidMouse  # noqa: E402
from replay import require  # noqa: E402

APP = "com.rnbaseui.hoveraudit"
MOUSE_POSITION = re.compile(r"MOUSE\) at \((-?\d+(?:\.\d+)?), (-?\d+(?:\.\d+)?)\)")
BOUNDS = re.compile(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]")
LEFT, RIGHT = 1, 2


class Device:
    def __init__(self, serial, discovery):
        self.serial = serial
        self.mouse = AndroidMouse(discovery, serial)
        self.buttons = 0
        self.gain = 2.0416
        self.cursor = None
        self.inputs = []

    def adb(self, *args, timeout=60):
        return subprocess.check_output(["adb", "-s", self.serial, *args], text=True, timeout=timeout)

    def launch(self, scene):
        if self.buttons:
            self.release()
        self.adb("shell", "am", "force-stop", APP)
        self.adb("logcat", "-c")
        self.adb("shell", "am", "start", "-W", "-n", APP + "/.MainActivity")
        self.wait_node("scene-" + scene, timeout=120)
        self.pid = self.adb("shell", "pidof", APP).strip()
        require(self.pid.isdecimal(), "App process is missing")
        # Start with the cursor over the app, away from every fixture part.
        self.calibrate()
        self.move((1040, 2200), pause=0)
        self.inputs = []
        self.tap("scene-" + scene)
        self.wait_node("mounted-" + scene)

    def events(self):
        raw = self.adb("logcat", "-d", "--pid=" + self.pid, "-s", "ReactNativeJS:I")
        return [json.loads(line.split("MENU_SAMPLE ", 1)[1]) for line in raw.splitlines()
                if "MENU_SAMPLE " in line]

    def nodes(self, exposed_only=False):
        # A compressed dump leaves out views hidden from assistive technology.
        options = ["--compressed"] if exposed_only else []
        for _ in range(6):
            raw = self.adb("exec-out", "uiautomator", "dump", *options, "/dev/tty")
            start, end = raw.find("<?xml"), raw.rfind("</hierarchy>")
            if start >= 0 and end >= 0:
                break
            time.sleep(0.4)
        else:
            raise AssertionError("No accessibility hierarchy: " + raw[:300])
        found = {}
        for node in ET.fromstring(raw[start:end + len("</hierarchy>")]).iter("node"):
            name = node.get("resource-id")
            if not name:
                continue
            left, top, right, bottom = map(int, BOUNDS.match(node.get("bounds")).groups())
            found[name] = {"bounds": [left, top, right, bottom], "focused": node.get("focused") == "true",
                           "selected": node.get("selected") == "true", "text": node.get("text"),
                           "focusable": node.get("focusable") == "true",
                           "checked": node.get("checked") == "true"}
        return found

    def wait_node(self, name, present=True, timeout=20):
        deadline = time.monotonic() + timeout
        while True:
            nodes = self.nodes()
            if (name in nodes) == present:
                return nodes
            require(time.monotonic() < deadline,
                    f"{name} {'missing' if present else 'still present'}: {sorted(nodes)}")
            time.sleep(0.2)

    def focused(self):
        return sorted(name for name, node in self.nodes().items() if node["focused"])

    def wait_focus(self, name, timeout=15):
        deadline = time.monotonic() + timeout
        while True:
            focused = self.focused()
            if name in focused:
                return focused
            require(time.monotonic() < deadline, f"Expected focus on {name}, found {focused}")
            time.sleep(0.2)

    def center(self, name):
        left, top, right, bottom = self.wait_node(name)[name]["bounds"]
        return ((left + right) // 2, (top + bottom) // 2)

    def tap(self, name):
        x, y = self.center(name)
        self.adb("shell", "input", "touchscreen", "tap", str(x), str(y))

    def key(self, *codes):
        self.inputs.append({"keys": list(codes)})
        # Without an explicit source, keycombination injects events no keyboard handler accepts.
        command = "keyevent" if len(codes) == 1 else "keycombination"
        self.adb("shell", "input", "keyboard", command, *["KEYCODE_" + code for code in codes])
        time.sleep(0.4)

    def position(self):
        """InputDispatcher reports coordinates only while the mouse hovers."""
        match = MOUSE_POSITION.search(self.adb("shell", "dumpsys", "input"))
        if match:
            self.cursor = tuple(map(float, match.groups()))
        return self.cursor

    def send_to(self, destination):
        """One relative sample from the tracked cursor, like a direct hover onto the target."""
        delta = [round((d - c) / self.gain) for c, d in zip(self.cursor, destination)]
        # Samples sent back to back are accelerated, so one sample carries the whole distance.
        samples = max(1, -(-max(map(abs, delta)) // 400))
        sent = [0, 0]
        for sample in range(1, samples + 1):
            step = [round(total * sample / samples) - done for total, done in zip(delta, sent)]
            if sample > 1:
                time.sleep(0.3)
            self.mouse.send(step[0], step[1], self.buttons)
            sent = [done + part for done, part in zip(sent, step)]
        self.cursor = tuple(c + step * self.gain for c, step in zip(self.cursor, delta))

    def move(self, target, pause=0.5):
        """Move the real cursor to screen pixels or to the center of a test ID."""
        destination = self.center(target) if isinstance(target, str) else target
        self.position()
        self.send_to(destination)
        time.sleep(0.3)
        resent = 0
        if not self.buttons:
            for _ in range(3):
                if all(abs(a - b) <= 3 for a, b in zip(self.position(), destination)):
                    break
                resent += 1
                self.send_to(destination)
                time.sleep(0.15)
            require(all(abs(a - b) <= 3 for a, b in zip(self.position(), destination)),
                    f"Requested {destination}, reached {self.cursor}")
        # A resting hand still reports motion, so the destination sees a move after its enter.
        for nudge in (1, -1):
            time.sleep(0.15)
            self.mouse.send(nudge, 0, self.buttons)
        entry = {"move": target, "cursorPx": [round(v) for v in self.cursor], "buttons": self.buttons}
        self.inputs.append({**entry, "resent": resent} if resent else entry)
        time.sleep(pause)
        return self.cursor

    def fling(self, target):
        """Prepare a move that runs later without queries, for releases inside a timing window."""
        destination = self.center(target) if isinstance(target, str) else target

        def send():
            self.send_to(destination)
            self.inputs.append({"move": target, "buttons": self.buttons})

        return send

    def calibrate(self):
        """Measure InputReader's relative scale with a short step toward the display center."""
        if self.position() is None:
            self.mouse.send(1, 1, 0)
            time.sleep(0.3)
        before = self.position()
        require(before is not None, "Android InputDispatcher has no mouse position")
        step = [60 if before[0] < 540 else -60, 60 if before[1] < 1200 else -60]
        self.mouse.send(*step, 0)
        time.sleep(0.3)
        after = self.position()
        scale = [(after[axis] - before[axis]) / step[axis] for axis in (0, 1)]
        require(1 <= scale[0] <= 4 and abs(scale[0] - scale[1]) < 0.05,
                f"Unexpected mouse scale {before} to {after}")
        self.gain = scale[0]

    def press(self, button=LEFT, pause=0.4):
        self.buttons = button
        self.mouse.send(0, 0, button)
        self.inputs.append({"buttons": button})
        time.sleep(pause)

    def release(self, pause=0.5):
        self.buttons = 0
        self.mouse.send(0, 0, 0)
        self.inputs.append({"buttons": 0})
        time.sleep(pause)

    def click(self, target, button=LEFT):
        self.move(target)
        self.press(button, pause=0.08)
        self.release()
