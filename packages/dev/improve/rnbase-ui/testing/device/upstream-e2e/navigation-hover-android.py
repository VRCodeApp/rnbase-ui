"""Replay the pinned NavigationMenu handoff through the Android emulator mouse."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tarfile
import time
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit, urlunsplit
from urllib.request import urlopen

import grpc
from emulator_controller_pb2 import MouseEvent
from emulator_controller_pb2_grpc import EmulatorControllerStub
from google.protobuf.empty_pb2 import Empty

sys.dont_write_bytecode = True
from replay import Replay, identified, mapped_sources, require

PARTS = {
    "trigger-product": "Product",
    "trigger-developers": "Developers",
    "trigger-systems": "Design systems",
    "trigger-composition": "Composition",
    "content-developers": "Build product UI without giving up control",
    "content-composition": "Composition popup",
    "content-systems": "Sibling panel",
    "outside-probe": "Input control",
}
MOUSE_POSITION = re.compile(r"MOUSE\) at \((\d+(?:\.\d+)?), (\d+(?:\.\d+)?)\)")
MOUSE_TOLERANCE_PX = 1.1
HOST_MODULES = {
    "dist/native/@exports/host/index.js",
    "dist/native/host/index.native.js",
    "dist/native/rn-host.native.js",
    "dist/native/utils/popups/portal/NativePortalHost.native.js",
}


def value_changes(stage):
    return [(event["target"], event["value"], event["reason"]) for event in stage["events"]
            if event["event"] == "value"]


def input_control_pressed(stage):
    return any(event["event"] == "pressable" and event["phase"] == "press"
               for event in stage["events"])


class AndroidMouse:
    def __init__(self, discovery, serial):
        facts = dict(line.split("=", 1) for line in discovery.read_text().splitlines() if "=" in line)
        require(facts["port.serial"] == serial.removeprefix("emulator-"),
                "Emulator discovery record must match the selected serial")
        os.kill(int(discovery.stem.removeprefix("pid_")), 0)
        self.channel = grpc.insecure_channel("127.0.0.1:" + facts["grpc.port"])
        self.rpc = EmulatorControllerStub(self.channel)
        self.headers = (("authorization", "Bearer " + facts["grpc.token"]),)
        require(rejection(self.rpc) == grpc.StatusCode.UNAUTHENTICATED,
                "Emulator endpoint must reject unauthenticated clients")
        require(self.rpc.getStatus(Empty(), metadata=self.headers, timeout=3).booted,
                "Expected the selected, authenticated emulator to be booted")

    def send(self, dx, dy, buttons):
        self.rpc.sendMouse(MouseEvent(x=dx, y=dy, buttons=buttons), metadata=self.headers, timeout=3)


def rejection(rpc):
    try:
        rpc.getStatus(Empty(), timeout=3)
    except grpc.RpcError as error:
        return error.code()
    return None


class NavigationHoverReplay(Replay):
    def command(self, argv, timeout=55):
        result = subprocess.run(argv, env=self.env, capture_output=True, text=True, timeout=timeout)
        with (self.dir / "actions.ndjson").open("a") as log:
            print(json.dumps({"command": argv, "exit": result.returncode,
                              "stdout": result.stdout, "stderr": result.stderr}), file=log)
        require(result.returncode == 0, f"{argv}: {result.stdout} {result.stderr}")
        return result.stdout

    def adb(self, *args):
        return self.command(["adb", "-s", self.args.serial, *args])

    def device(self, *args):
        argv = ["agent-device", *map(str, args), "--platform", "android", "--serial",
                self.args.serial, "--session", self.args.session, "--json"]
        return json.loads(self.command(argv, timeout=105))["data"]

    def events(self):
        raw = self.adb("logcat", "-d", f"--pid={self.pid}", "-s", "ReactNativeJS:I")
        return [json.loads(line.split("NAV_HOVER ", 1)[1]) for line in raw.splitlines()
                if "NAV_HOVER " in line]

    def capture(self, name, *bounds):
        deadline = time.monotonic() + 8
        while True:
            events = self.events()
            rects = next((event["rects"] for event in reversed(events) if event["event"] == "bounds"), {})
            if all(rects.get(key, {}).get("width", 0) > 0 for key in bounds):
                break
            require(time.monotonic() < deadline, f"{name}: missing measured bounds for {bounds}")
            time.sleep(0.15)

        snapshot = self.device("snapshot", "--timeout", 45000)
        (self.dir / f"{name}.snapshot.json").write_text(json.dumps(snapshot, indent=2) + "\n")
        dispatch = self.adb("shell", "dumpsys", "input")
        (self.dir / f"{name}.input.txt").write_text(dispatch)
        window = next((line for line in dispatch.splitlines() if "hoveringPointers=" in line
                       and self.args.bundle_id + "/" in line), "")
        match = MOUSE_POSITION.search(window)
        visible = {key: any(node.get("bundleId") == self.args.bundle_id
                            and node.get("visibleToUser") is True
                            and (node.get("label") == title or node.get("text") == title)
                            for node in snapshot["nodes"])
                   for key, title in PARTS.items()}
        visible["content-product"] = visible["trigger-developers"] and visible["trigger-systems"]
        stage = {"visible": visible, "rects": rects, "events": events,
                 "osMousePx": [float(axis) for axis in match.groups()] if match else None}
        self.report["cases"][name] = stage
        self.save()
        print(name, {key: value for key, value in visible.items() if value}, flush=True)
        return stage, snapshot

    def check_os_position(self, state, name):
        state["mouseAtSentPosition"] = (
            state["osMousePx"] is not None
            and all(abs(a - b) <= MOUSE_TOLERANCE_PX
                    for a, b in zip(state["osMousePx"], self.last_point))
        )
        self.save()
        require(state["mouseAtSentPosition"], f"{name}: requested {self.last_point}, "
                f"Android routed {state['osMousePx']} to the app")

    def open(self, relaunch=False):
        flags = ["--relaunch"] if relaunch else []
        self.device("open", self.args.bundle_id, "--activity", ".MainActivity", *flags,
                    "--metro-host", "10.0.2.2", "--metro-port", self.port,
                    "--foreground", "--no-test-ime", "--timeout", 90000)
        self.device("wait", "text", "Navigation hover replay ready", 30000)
        pid = self.adb("shell", "pidof", self.args.bundle_id).strip()
        require(pid.isdecimal() and getattr(self, "pid", None) != pid,
                "Every control must start in a fresh app process")
        self.pid = pid

    def send(self, point, buttons=0, *, advance=False):
        destination = tuple(coordinate * self.scale + origin
                            for coordinate, origin in zip(point, self.origin))
        corrections = []
        starting_x = self.cursor[0]
        for _ in range(8):
            must_move = advance and self.cursor[0] <= starting_x
            if not must_move and all(abs(a - b) <= MOUSE_TOLERANCE_PX
                                     for a, b in zip(self.cursor, destination)):
                break
            # InputReader scales relative counts. Check the real cursor before advancing.
            previous = self.cursor
            dx, dy = (round((target - current) / self.gain)
                      for target, current in zip(destination, previous))
            delta = (max(1, dx) if must_move else dx, dy)
            self.mouse.send(*delta, 0)
            time.sleep(0.02)
            self.cursor = self.os_position()
            corrections.append({"delta": delta, "osMousePx": self.cursor})
            axis = max(range(2), key=lambda index: abs(delta[index]))
            if delta[axis]:
                self.gain = abs((self.cursor[axis] - previous[axis]) / delta[axis]) or self.gain
        require(all(abs(a - b) <= MOUSE_TOLERANCE_PX for a, b in zip(self.cursor, destination)),
                f"Requested {destination}, reached {self.cursor}")
        if buttons != self.buttons:
            self.mouse.send(0, 0, buttons)
            self.buttons = buttons
        self.last_point = destination
        record = {"pointDp": list(point), "screenPx": destination, "buttons": buttons,
                  "osMousePx": self.cursor, "corrections": corrections,
                  "clockMs": round((time.monotonic() - self.start) * 1000, 1)}
        with (self.dir / "mouse.ndjson").open("a") as log:
            print(json.dumps(record), file=log)
        return record

    def os_position(self):
        dispatch = subprocess.check_output(["adb", "-s", self.args.serial, "shell", "dumpsys", "input"],
                                           text=True, timeout=5)
        match = MOUSE_POSITION.search(dispatch)
        require(match is not None, "Android InputDispatcher has no mouse position")
        return tuple(float(axis) for axis in match.groups())

    def at(self, state, key):
        rect = state["rects"][key]
        return (rect["x"] + rect["width"] / 2, rect["y"] + rect["height"] / 2)

    def verify_bundle(self, stage):
        ready = next(event for event in stage["events"] if event["event"] == "ready")
        bundle = urlsplit(ready["bundle"])
        params = dict(parse_qsl(bundle.query))
        require(ready["renderer"] == "Fabric" and bundle.port == self.port
                and bundle.hostname == "10.0.2.2" and params.get("platform") == "android",
                "App must use the staged Android Fabric bundle")
        map_url = urlunsplit(bundle._replace(netloc=f"127.0.0.1:{self.port}",
                                            path=bundle.path.removesuffix(".bundle") + ".map",
                                            query=urlencode({**params, "excludeSource": "false"})))
        with urlopen(map_url, timeout=50) as response:
            sources = {unquote(name): body for name, body in mapped_sources(json.load(response))}
        fixture = [body for name, body in sources.items() if name.endswith("/App.jsx")]
        require(len(fixture) == 1 and fixture[0].encode() == (self.app / "App.jsx").read_bytes(),
                "Metro and staged fixture bytes differ")
        rows = [json.loads(line) for line in (self.app / "resolution.ndjson").read_text().splitlines()]
        resolutions = {row["path"]: row for row in rows if row["platform"] == "android"}
        base = "node_modules/@rnbase-ui/react/"
        modules = {}
        with tarfile.open(self.app / "rnbase-ui-react-0.1.0.tgz") as archive:
            for path, row in resolutions.items():
                if not path.startswith(base + "dist/native/"):
                    continue
                suffix = path.removeprefix(base)
                if "/navigation-menu/" not in suffix and suffix not in HOST_MODULES:
                    continue
                matched = [body for name, body in sources.items() if name.endswith("/" + path)]
                require(len(matched) == 1, f"Expected one bundled source for {path}")
                digest = hashlib.sha256(matched[0].encode()).hexdigest()
                require(digest == row["sha256"]
                        == hashlib.sha256(archive.extractfile("package/" + suffix).read()).hexdigest(),
                        f"Metro and archive bytes differ for {path}")
                modules[suffix] = digest
        utils = "node_modules/@rnbase-ui/utils/dist/native/useStableCallback.js"
        with tarfile.open(self.app / "rnbase-ui-utils-0.1.0.tgz") as archive:
            bundled = [body for name, body in sources.items() if name.endswith("/" + utils)]
            require(len(bundled) == 1, f"Expected one bundled source for {utils}")
            digest = hashlib.sha256(bundled[0].encode()).hexdigest()
            require(digest == resolutions[utils]["sha256"] == hashlib.sha256(
                archive.extractfile("package/dist/native/useStableCallback.js").read()).hexdigest(),
                "Metro and archive bytes differ for Utils useStableCallback")
            modules["@rnbase-ui/utils/dist/native/useStableCallback.js"] = digest
        for name in ("host", "navigation-menu"):
            path = f"dist/native/@exports/{name}/index.js"
            require(path in modules and resolutions[base + path]["name"] == f"@rnbase-ui/react/{name}",
                    f"Expected native public export {name}")
        self.report["metro"] = {"bundle": bundle.geturl(), "sourceMap": map_url, "modules": modules,
                                "fixtureSha256": hashlib.sha256(fixture[0].encode()).hexdigest()}
        self.save()

    def cross_gap(self, stage, name):
        trigger = stage["rects"]["trigger-composition"]
        popup = stage["rects"]["positioner-composition"]
        right = trigger["x"] + trigger["width"]
        gap = popup["x"] - right
        require(abs(gap - 10) < 1, f"Expected a measured right-side 10 dp gap, got {gap}")
        start = (right - 2, self.at(stage, "trigger-composition")[1])
        end = (popup["x"] + 8, self.at(stage, "positioner-composition")[1])
        points = [tuple(a + (b - a) * step / 24 for a, b in zip(start, end))
                  for step in range(25)]
        path = []
        for index, point in enumerate(points):
            path.append(self.send(point, advance=index > 0))
            time.sleep(0.016)
        actual_x = [(sample["osMousePx"][0] - self.origin[0]) / self.scale for sample in path]
        gap_times = [sample["clockMs"] for x, sample in zip(actual_x, path) if right < x < popup["x"]]
        require(len(gap_times) > 1 and actual_x[0] < right and actual_x[-1] > popup["x"]
                and all(a < b for a, b in zip(actual_x, actual_x[1:])),
                "Android mouse must travel forward from trigger to gap to popup")
        self.report[name] = {"gapDp": gap, "startDp": start, "endDp": end, "steps": 24,
                             "gapSamples": len(gap_times), "gapSpanMs": round(gap_times[-1] - gap_times[0], 1),
                             "path": path}
        time.sleep(0.2)
        stage, _ = self.capture(name)
        self.device("screenshot", self.dir / f"{name}.png")
        self.check_os_position(stage, name)
        return stage

    def run(self):
        self.mouse = AndroidMouse(self.args.discovery, self.args.serial)
        self.start = time.monotonic()
        self.open()
        initial, snapshot = self.capture("initial", "trigger-product", "outside-probe")
        require(not initial["visible"]["content-product"] and not value_changes(initial),
                "Hover trial must start closed and idle")
        self.verify_bundle(initial)
        self.scale = int(re.findall(r"density: (\d+)", self.adb("shell", "wm", "density"))[-1]) / 160
        native = initial["rects"]["trigger-product"]
        os_rect = identified(snapshot, "trigger-product")["rect"]
        self.origin = tuple(os_rect[axis] - round(native[axis] * self.scale) for axis in ("x", "y"))
        require(all(abs(os_rect[axis] - native[axis] * self.scale) <= 1
                    for axis in ("width", "height")), "OS and Fabric trigger sizes must agree")
        self.report["screenCoordinates"] = {"densityScale": self.scale, "originPx": self.origin,
                                            "productOSRectPx": os_rect}

        self.buttons = 0
        self.gain = 2
        self.mouse.send(-3000, -3000, 0)
        time.sleep(0.1)
        self.cursor = self.os_position()
        self.report["mouseCalibration"] = {"initialCornerPx": self.cursor}
        neutral = (180, 490)
        self.send(neutral)
        self.send(self.at(initial, "outside-probe"))
        time.sleep(0.22)
        outside, _ = self.capture("raw-host-hover")
        self.check_os_position(outside, "raw-host-hover")
        self.send(neutral)
        self.send(self.at(initial, "trigger-product"))
        time.sleep(0.22)
        product, _ = self.capture("product-hover")
        self.check_os_position(product, "product-hover")
        hover_gap = None
        if product["visible"]["content-developers"]:
            self.send(self.at(product, "trigger-composition"))
            time.sleep(0.3)
            composition, _ = self.capture("composition-hover")
            self.check_os_position(composition, "composition-hover")
            if composition["visible"]["content-composition"]:
                hover_gap = self.cross_gap(composition, "hover-gap")

        self.send(neutral)
        self.open(relaunch=True)
        fresh, _ = self.capture("mouse-press-initial", "trigger-product", "outside-probe")
        require(not fresh["visible"]["content-product"] and not value_changes(fresh),
                "Mouse press control must start closed and idle")
        xy = self.at(fresh, "outside-probe")
        self.send(xy, buttons=1)
        time.sleep(0.08)
        self.send(xy)
        time.sleep(0.24)
        mouse_host, _ = self.capture("raw-host-mouse-press")
        self.check_os_position(mouse_host, "raw-host-mouse-press")
        xy = self.at(fresh, "trigger-product")
        self.send(xy, buttons=1)
        time.sleep(0.08)
        self.send(xy)
        time.sleep(0.25)
        mouse_product, _ = self.capture("product-mouse-press")
        self.check_os_position(mouse_product, "product-mouse-press")

        self.send(neutral)
        self.open(relaunch=True)
        fresh, _ = self.capture("touch-initial", "trigger-product")
        require(not fresh["visible"]["content-product"] and not value_changes(fresh),
                "Touch press control must start closed and idle")
        self.device("press", "id=outside-probe", "--settle")
        touch_host, _ = self.capture("raw-host-touch")
        self.device("press", "id=trigger-product", "--settle")
        product, _ = self.capture("product-touch", "trigger-composition", "trigger-systems")
        self.device("press", "id=trigger-composition", "--settle")
        opened, _ = self.capture("composition-touch", "positioner-composition")
        self.device("screenshot", self.dir / "composition-touch.png")
        self.send(self.at(opened, "trigger-composition"))
        press_gap = self.cross_gap(opened, "press-opened-gap")
        self.send(self.at(product, "trigger-systems"))
        time.sleep(0.25)
        sibling, _ = self.capture("systems-hover")
        self.check_os_position(sibling, "systems-hover")
        self.device("press", "id=trigger-systems", "--settle")
        touch, _ = self.capture("systems-touch", "content-systems")

        branch = ("content-product", "content-developers", "content-composition")
        self.report["outcome"] = {
            "exactHover": bool(hover_gap and all(hover_gap["visible"][key] for key in branch)
                               and value_changes(hover_gap) == [("product", "product", "trigger-hover"),
                                                                ("composition", "composition", "trigger-hover")]
                               and any(event.get("phase") == "pointer-enter"
                                       and event.get("target") == "viewport-composition"
                                       and event.get("pointerType") == "mouse"
                                       for event in hover_gap["events"])),
            "pressOpenedBranchVisibleAfterCrossing": all(press_gap["visible"][key] for key in branch),
            "mousePressControlsPassed": input_control_pressed(mouse_host)
                                        and value_changes(mouse_product) == [("product", "product", "trigger-press")]
                                        and mouse_product["visible"]["content-developers"],
            "touchControlsPassed": input_control_pressed(touch_host)
                                   and value_changes(touch) == [("product", "product", "trigger-press"),
                                                                ("composition", "composition", "trigger-press"),
                                                                ("inline", "systems", "trigger-press")]
                                   and touch["visible"]["content-systems"],
        }
        self.save()
        require(self.report["outcome"]["mousePressControlsPassed"], "Mouse press control callbacks diverged")
        require(self.report["outcome"]["touchControlsPassed"], "Touch control callbacks diverged")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--discovery", type=Path, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--agent-state", type=Path)
    parser.add_argument("--session", default="rnbase-navigation-hover")
    parser.add_argument("--bundle-id", default="com.helloworld")
    args = parser.parse_args()
    if not args.serial.startswith("emulator-"):
        parser.error("Use the serial of the assigned Android emulator")
    replay = NavigationHoverReplay(args)
    if args.agent_state:
        replay.env["AGENT_DEVICE_STATE_DIR"] = str(args.agent_state.resolve())
    try:
        replay.run()
    finally:
        if hasattr(replay, "mouse"):
            replay.mouse.channel.close()


if __name__ == "__main__":
    main()
