"""Replay a Menu.LinkItem rendered with React Router Native's Link on an emulator."""
import argparse
from contextlib import closing
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tarfile
import time
from urllib.parse import unquote
from urllib.request import urlopen

sys.dont_write_bytecode = True
from android_mouse import AndroidMouse
from replay import Replay, mapped_sources, require

SCENARIOS = {
    "stock": ("/e2e-fixtures/menu/LinkItemNavigation", "Menu with Link Items"),
    "custom": ("/e2e-fixtures/menu/ReactRouterLinkItemNavigation", "Menu with React Router Link Items"),
}
PAGES = [
    ("link-one", "/e2e-fixtures/menu/PageOne", "Page one"),
    ("link-two", "/e2e-fixtures/menu/PageTwo", "Page two"),
]


class RouterReplay(Replay):
    def adb(self, *args):
        return subprocess.check_output(["adb", "-s", self.args.serial, *args], text=True, timeout=45)

    def visible(self, stage, identifier, title):
        deadline = time.monotonic() + 8
        while True:
            output = subprocess.check_output(["agent-device", "snapshot", "--platform", "android", "--serial",
                                              self.args.serial, "--session", self.args.session, "--json"],
                                             text=True, timeout=45)
            snapshot = json.loads(output)["data"]
            (self.dir / (stage + ".snapshot.json")).write_text(json.dumps(snapshot, indent=2) + "\n")
            hits = [node for node in snapshot["nodes"] if node.get("identifier") == identifier
                    and node.get("bundleId") == self.args.bundle_id and node.get("visibleToUser")
                    and title in (node.get("text"), node.get("label"))]
            if len(hits) == 1:
                return hits[0]
            require(time.monotonic() < deadline, f"{stage}: expected visible {identifier} with text {title}")
            time.sleep(0.1)

    def events(self):
        raw = self.adb("logcat", "-d", "--pid=" + self.pid, "-s", "ReactNativeJS:I")
        return [json.loads(line.split("MENU_ROUTER ", 1)[1]) for line in raw.splitlines() if "MENU_ROUTER " in line]

    def click(self, mouse, stage, identifier, title):
        rect = self.visible(stage, identifier, title)["rect"]
        center = (rect["x"] + rect["width"] / 2, rect["y"] + rect["height"] / 2)
        for _ in range(8):
            state = self.adb("shell", "dumpsys", "input")
            pos = re.search(r"MOUSE\) at \(([0-9.]+), ([0-9.]+)\)", state)
            require(pos is not None, "Android did not report a mouse position")
            actual = tuple(map(float, pos.groups()))
            if all(abs(target - value) < 3 for target, value in zip(center, actual)):
                break
            mouse.send(*(round((target - value) / 2) for target, value in zip(center, actual)), 0)
            time.sleep(0.05)
        else:
            raise AssertionError(f"Android mouse did not reach {identifier} at {center}")
        mouse.send(0, 0, 1)
        time.sleep(0.08)
        mouse.send(0, 0, 0)
        self.report["clicks"].append({"target": identifier, "screenPx": actual})

    def verify_sources(self):
        ready = next(e for e in self.events() if e["event"] == "ready")
        require(ready["fabric"], "The fixture must be running on Fabric")
        self.verify_bundle(ready, ["@exports/menu/index.js", "menu/link-item/MenuLinkItem.native.js",
                                   "menu/trigger/MenuTrigger.native.js", "rn-host.native.js"],
                           platform="android", metro_host="10.0.2.2", utils_modules=["useStableCallback.js"])
        with urlopen(self.report["metro"]["sourceMap"], timeout=45) as response:
            links = [body for name, body in mapped_sources(json.load(response))
                     if unquote(name).endswith("/node_modules/react-router-native/dist/index.js")]
        with tarfile.open(self.args.router_archive) as archive:
            version = json.load(archive.extractfile("package/package.json"))["version"]
            module = archive.extractfile("package/dist/index.js").read()
        require(len(links) == 1 and links[0].encode() == module, "Metro must bundle the archived Link implementation")
        self.report["router"] = {"version": version, "archiveSha256": hashlib.sha256(self.args.router_archive.read_bytes()).hexdigest(),
                                 "moduleSha256": hashlib.sha256(module).hexdigest()}

    def run(self):
        self.pid = self.adb("shell", "pidof", self.args.bundle_id).strip()
        require(self.pid.isdecimal(), "Start the staged app on the assigned emulator")
        start_path, heading = SCENARIOS[self.args.case]
        self.report["scenario"] = self.args.case
        subprocess.run(["agent-device", "press", "id=case-" + self.args.case, "--platform", "android",
                        "--serial", self.args.serial, "--session", self.args.session, "--json"],
                       stdout=subprocess.DEVNULL, check=True, timeout=45)
        self.visible("ready", "page-heading", heading)
        self.verify_sources()
        self.report["clicks"] = []
        mouse = AndroidMouse(self.args.discovery, self.args.serial)
        try:
            with closing(mouse.channel):
                mouse.send(-3000, -3000, 0)
                time.sleep(0.1)
                for index, (identifier, path, title) in enumerate(PAGES):
                    start = "initial" if index == 0 else "after-back"
                    self.visible(start + "-heading", "page-heading", heading)
                    self.visible(start + "-route", "location", start_path)
                    self.click(mouse, start + "-trigger", "menu-trigger", "Open Menu")
                    self.click(mouse, identifier, identifier, title)
                    self.visible(identifier + "-page", "test-page", title)
                    self.visible(identifier + "-route", "location", path)
                    if index == 0:
                        self.adb("shell", "input", "keyevent", "KEYCODE_BACK")
        finally:
            self.report["events"] = self.events()
            self.save()

        events = self.report["events"]
        routes = [event for event in events if event["event"] == "route"]
        expected = [(start_path, "POP"), (PAGES[0][1], "PUSH"), (start_path, "POP"), (PAGES[1][1], "PUSH")]
        require([(e["pathname"], e["action"]) for e in routes] == expected, "Unexpected router history")
        require(routes[0]["key"] == routes[2]["key"] and len({e["key"] for e in routes}) == 3,
                "Back must restore the original history entry")
        require([e["from"] for e in events if e["event"] == "back"] == [PAGES[0][1]], "Expected Android Back on Page one")
        if self.args.case == "custom":
            require([e["target"] for e in events if e["event"] == "link-press"] == ["link-one", "link-two"],
                    "Both rendered Link components must receive their press")
        else:
            urls = [e["url"] for e in events if e["event"] == "android-url"]
            require(urls == ["rnbasee2e://" + page[1] for page in PAGES], "Expected both Android deep links")
        require(len([e for e in events if e["event"] == "screen-down" and e["pointerType"] == "mouse"
                     and e["buttons"] == 1]) == 4, "Expected four primary mouse clicks")
        self.report["passed"] = True
        self.save()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--case", choices=SCENARIOS, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--bundle-id", required=True)
    parser.add_argument("--session", required=True)
    for name in ("evidence", "discovery", "app", "metro", "router-archive"):
        parser.add_argument("--" + name, type=Path, required=True)
    args = parser.parse_args()
    if not args.serial.startswith("emulator-"):
        parser.error("Supply an Android emulator serial")
    RouterReplay(args).run()
