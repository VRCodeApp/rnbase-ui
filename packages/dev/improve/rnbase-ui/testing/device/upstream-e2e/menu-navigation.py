"""Drive the pinned Menu link paths through the retained Fabric app."""

import argparse
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import subprocess
import sys
import threading
import time
from urllib.parse import urlsplit

sys.dont_write_bytecode = True
from replay import Replay, identified, label, require

DESTINATIONS = {
    "link-one": ("/e2e-fixtures/menu/PageOne", "Page one"),
    "link-two": ("/e2e-fixtures/menu/PageTwo", "Page two"),
}
MODULES = [
    "@exports/menu/index.js",
    "menu/link-item/MenuLinkItem.native.js",
    "menu/trigger/MenuTrigger.native.js",
    "menu/popup/MenuPopup.native.js",
    "menu/item/useNativeMenuItemProps.native.js",
    "internals/use-button/useButton.native.js",
    "rn-host.native.js",
]

class MenuReplay(Replay):
    def __init__(self, args):
        super().__init__(args)
        self.origin = json.loads((self.app / "menu-origin.json").read_text())
        request_log = self.dir / "http.ndjson"

        class DestinationHandler(BaseHTTPRequestHandler):
            def do_GET(handler):
                page = dict(DESTINATIONS.values()).get(urlsplit(handler.path).path)
                status = 200 if page else 404
                with request_log.open("a") as output:
                    output.write(json.dumps({
                        "path": handler.path, "status": status,
                        "userAgent": handler.headers.get("User-Agent"),
                        "at": time.time(),
                    }) + "\n")
                html = (
                    '<!doctype html><html><head><meta name="viewport" content="width=device-width">'
                    f'<title>{page or "Missing page"}</title></head><body>'
                    f'<h1 data-testid="test-page">{page or "Missing page"}</h1></body></html>'
                ).encode()
                handler.send_response(status)
                handler.send_header("Content-Type", "text/html; charset=utf-8")
                handler.send_header("Cache-Control", "no-store")
                handler.send_header("Content-Length", str(len(html)))
                handler.end_headers()
                handler.wfile.write(html)

            def log_message(self, *args):
                pass

        endpoint = urlsplit(self.origin)
        require(endpoint.scheme == "http" and endpoint.hostname == "127.0.0.1", "Expected local HTTP origin")
        self.server = ThreadingHTTPServer((endpoint.hostname, endpoint.port), DestinationHandler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def capture(self, name):
        snap = self.device("snapshot")
        (self.dir / f"{name}.snapshot.json").write_text(json.dumps(snap, indent=2) + "\n")
        raw = label(identified(snap, "menu-navigation-trace"))
        require(raw, f"Missing fixture trace at {name}")
        trace = json.loads(raw)
        require(trace["renderer"] == "Fabric", f"Expected Fabric at {name}")
        return trace, snap

    def launch_app(self, relaunch=False):
        result = self.device("open", self.args.bundle_id, "--metro-host", "127.0.0.1",
                             "--metro-port", self.port, "--foreground",
                             *(["--relaunch"] if relaunch else []))
        self.device("wait", "id=menu-navigation-trace", 15000)
        return result

    def requests(self):
        file = self.dir / "http.ndjson"
        return [json.loads(line) for line in file.read_text().splitlines()] if file.exists() else []

    def enter_mode(self, mode):
        previous, _ = self.capture(f"before-{mode}")
        if previous["open"]:
            self.press("menu-trigger")
        self.press(f"case-{mode}")
        trace, _ = self.capture(f"{mode}-initial")
        require(trace["mode"] == mode and not trace["events"], f"Fixture did not enter {mode}")
        return trace

    def click(self, item, *, handoff=False):
        self.press("menu-trigger")
        self.device("wait", f"id={item}", 8000)
        if handoff:
            self.device("press", f"id={item}")
        else:
            self.press(item)

    def screenshot_text(self, name):
        output = self.dir / f"{name}.png"
        size = self.device("screenshot", str(output))
        result = subprocess.run(
            ["swift", str(Path(__file__).with_name("menu-screenshot-text.swift")), str(output)],
            capture_output=True, text=True, timeout=90, check=True,
        )
        lines = json.loads(result.stdout)
        (self.dir / f"{name}.ocr.json").write_text(json.dumps(lines, indent=2) + "\n")
        return size, lines

    def browser_page(self, target):
        path, title = DESTINATIONS[target]
        deadline = time.monotonic() + 12
        matches = []
        while time.monotonic() < deadline:
            matches = [row for row in self.requests()
                       if row["path"] == path and row["status"] == 200
                       and "Safari/" in (row["userAgent"] or "")]
            if matches:
                break
            time.sleep(0.2)
        require(matches, f"No real Safari request for {path}")
        # Safari can stall the iOS AX bridge. Read the real display without activating a target.
        size, lines = self.screenshot_text(f"safari-{target}")
        require(any(line["text"] == title for line in lines), f"Safari did not display {title}: {lines}")
        require(any("127.0.0.1" in line["text"] for line in lines), "Safari did not display the fixture origin")
        returns = [line for line in lines if "Hello App" in line["text"] and line["y"] < 0.08]
        require(len(returns) == 1, f"Could not locate the system return affordance: {lines}")
        point = [round(returns[0][axis] * size[dimension])
                 for axis, dimension in (("x", "logicalWidth"), ("y", "logicalHeight"))]
        return {"request": matches[-1], "observedURL": self.origin + matches[-1]["path"],
                "visibleTitle": title, "screen": f"safari-{target}.png",
                "visibleScreenText": lines, "systemReturnPoint": point}

    def links(self, trace):
        return [row["url"] for row in trace["events"] if row["kind"] == "linking"]

    def touches(self, trace):
        return [row["target"] for row in trace["events"] if row["kind"] == "touch"
                and isinstance(row.get("pageX"), (float, int)) and isinstance(row.get("pageY"), (float, int))]

    def stock(self):
        trace = self.enter_mode("stock")
        self.report["handlers"] = trace["handlers"]
        row = self.report["cases"]["stock"] = {"sourceLine": 235, "destinations": []}
        for index, target in enumerate(DESTINATIONS):
            start = len(self.requests())
            self.click(target, handoff=True)
            page = self.browser_page(target)
            require(len(self.requests()) > start, f"Safari request did not advance for {target}")
            row["destinations"].append(page)
            self.save()

            self.device("press", *page["systemReturnPoint"])
            _, returned = self.screenshot_text(f"stock-return-{target}")
            require(any(line["text"] == "Menu with Link Items" for line in returned),
                    "The iOS status bar return did not display the native heading")
            trace, snapshot = self.capture(f"stock-return-{target}")
            require(label(identified(snapshot, "page-heading")) == "Menu with Link Items", "Heading did not return")
            require(self.links(trace) == [self.origin + DESTINATIONS[item][0]
                                         for item in list(DESTINATIONS)[:index + 1]],
                    "Unexpected native Linking sequence")
            require(self.touches(trace)[-2:] == ["menu-trigger", target], "Native touch targets differ")
            require(any(e["kind"] == "app-state" and e["state"] == "background" for e in trace["events"]),
                    "Native app did not report backgrounding")
            page["return"] = {"method": "iOS status bar return", "trace": trace,
                              "screen": f"stock-return-{target}.png"}
            self.save()
            if index == 0 and trace["open"]:
                # The retained native menu can still be open when iOS returns to the app.
                self.press("menu-trigger")
                closed, _ = self.capture("stock-extra-close")
                require(not closed["open"], "Returned native popup did not toggle closed")
                row["resetAfterReturn"] = {"target": "menu-trigger", "trace": closed}
                self.save()
        print("Stock handoff captured", flush=True)

    def custom(self):
        self.enter_mode("custom")
        row = self.report["cases"]["custom"] = {"sourceLine": 283, "destinations": []}
        count = len(self.requests())
        for index, (target, (path, title)) in enumerate(DESTINATIONS.items()):
            self.click(target)
            self.device("wait", "id=test-page", 8000)
            trace, snapshot = self.capture(f"custom-{target}")
            require(label(identified(snapshot, "test-page")) == title, f"Missing custom destination {title}")
            require(label(identified(snapshot, "route")) == path, "Native fixture path differs")
            require(self.touches(trace)[-2:] == ["menu-trigger", target], "Missing delivered touch")
            require(not self.links(trace) and len(self.requests()) == count, "Custom link unexpectedly left the app")
            require([e["path"] for e in trace["events"] if e["kind"] == "router"]
                    == [item[0] for item in list(DESTINATIONS.values())[:index + 1]], "Custom route sequence differs")
            row["destinations"].append({"path": path, "title": title, "trace": trace})
            self.save()
            if index == 0:
                self.press("router-back")
                back, snapshot = self.capture("custom-back")
                require(label(identified(snapshot, "page-heading")) == "Menu with React Router Link Items"
                        and back["route"] is None, "Custom router did not restore the menu")
                row["return"] = back
        self.save()
        # Restore the case selector after the captured second destination.
        self.press("router-back")
        print("Custom native consumer route captured", flush=True)

    def relative(self):
        self.enter_mode("relative")
        count = len(self.requests())
        self.click("link-one")
        trace, _ = self.capture("relative-control")
        require(self.touches(trace)[-2:] == ["menu-trigger", "link-one"] and not self.links(trace)
                and len(self.requests()) == count, "Relative URL unexpectedly produced a native handoff")
        self.report["relativeControl"] = trace
        self.save()

    def keyboard(self):
        self.enter_mode("stock")
        self.press("request-trigger-focus")
        trace, snapshot = self.capture("keyboard-focus-request")
        row = self.report["cases"]["enter"] = {"sourceLine": 258, "initial": trace, "attempts": []}
        for keys in [("keyboard", "enter"), ("type", "\uf701"), ("keyboard", "enter")]:
            try:
                result = self.device(*keys)
            except AssertionError as error:
                result = {"error": str(error)}
            reading, snapshot = self.capture(f"keyboard-attempt-{len(row['attempts']) + 1}")
            row["attempts"].append({"command": keys, "tool": result, "trace": reading,
                                    "focused": [n.get("identifier") for n in snapshot["nodes"] if n.get("focused")]})
            self.save()
        print("Keyboard probe recorded with independent delivery evidence", flush=True)

    def run(self):
        try:
            opened = self.launch_app(relaunch=True)
            self.report["device"] = {key: opened[key] for key in ("device_udid", "model", "osVersion", "appBundleId")}
            initial, _ = self.capture("initial")
            self.verify_bundle(initial, MODULES)
            for name in self.args.case:
                getattr(self, name)()
        finally:
            self.server.shutdown()
            self.thread.join()
            self.server.server_close()
            self.save()


class AndroidMenuEnterReplay(MenuReplay):
    def command(self, argv, timeout=90):
        result = subprocess.run(argv, env=self.env, capture_output=True, text=True, timeout=timeout)
        with (self.dir / "actions.ndjson").open("a") as log:
            print(json.dumps({"command": argv, "exit": result.returncode,
                              "stdout": result.stdout, "stderr": result.stderr}), file=log)
        require(result.returncode == 0, f"{argv}: {result.stdout} {result.stderr}")
        return result.stdout

    def device(self, *args):
        output = self.command(["agent-device", *map(str, args), "--platform", "android", "--serial",
                               self.args.serial, "--session", self.args.session, "--json"], timeout=105)
        return json.loads(output)["data"]

    def adb(self, *args):
        return self.command(["adb", "-s", self.args.serial, *args], timeout=15)

    def key(self, code):
        # The focused-TextInput Return helper cannot deliver the full hardware sequence.
        self.adb("shell", "input", "keyboard", "keyevent", code)

    def activity(self):
        activities = self.adb("shell", "dumpsys", "activity", "activities")
        return next((line.strip() for line in activities.splitlines() if "topResumedActivity=" in line), "")

    def checkpoint(self, case, name, focus, open_, key=None):
        if key:
            self.key(key)
        expected = [focus] if focus else []
        deadline = time.monotonic() + 8
        while True:
            trace, snapshot = self.capture(name)
            focused = [node.get("identifier") for node in snapshot["nodes"]
                       if node.get("bundleId") == self.args.bundle_id and node.get("focused")]
            callbacks = [event["target"] for event in trace["events"] if event["kind"] == "focus"]
            if focused == expected and trace["open"] is open_ and callbacks[-1:] == expected:
                break
            if time.monotonic() >= deadline:
                break
        picture = self.dir / f"{name}.png"
        self.device("screenshot", str(picture))
        case[name] = {"androidKeycode": key, "focused": focused, "trace": trace,
                      "screenSha256": hashlib.sha256(picture.read_bytes()).hexdigest(),
                      "requests": self.requests()}
        self.save()
        require(focused == expected and callbacks[-1:] == expected,
                f"{name}: Android input focus {focused}, app focus callbacks {callbacks}")
        require(trace["mode"] == "stock" and trace["open"] is open_, f"{name}: unexpected Menu state")
        require(not self.links(trace) and not any(e["kind"] == "touch" for e in trace["events"])
                and not self.requests(),
                f"{name}: unexpected navigation or touch before the final Enter")
        return trace, snapshot

    def launch_app(self, relaunch=False):
        opened = self.device("open", self.args.bundle_id, "--activity", ".MainActivity",
                             "--metro-host", self.args.metro_host, "--metro-port", self.port,
                             "--foreground", "--no-test-ime", "--timeout", 90000,
                             *(["--relaunch"] if relaunch else []))
        self.device("wait", "id=menu-navigation-trace", 30000)
        return opened

    def focus_second_link(self, case, trial):
        initial, snapshot = self.checkpoint(case, f"{trial}-initial", None, False)
        require(label(identified(snapshot, "page-heading")) == "Menu with Link Items", "Missing fixture heading")
        require(label(identified(snapshot, "menu-trigger")) == "Open Menu", "Missing original trigger")
        self.checkpoint(case, f"{trial}-tab", "menu-trigger", False, "KEYCODE_TAB")
        _, snapshot = self.checkpoint(case, f"{trial}-enter", "link-one", True, "KEYCODE_ENTER")
        require(all(label(identified(snapshot, target)) == title for target, (_, title) in DESTINATIONS.items()),
                "Link IDs or labels differ from the pinned fixture")
        self.checkpoint(case, f"{trial}-down", "link-two", True, "KEYCODE_DPAD_DOWN")
        return initial

    def destination(self, case):
        path, title = DESTINATIONS["link-two"]
        self.key("KEYCODE_ENTER")
        case["destination"] = {"androidKeycode": "KEYCODE_ENTER"}
        deadline = time.monotonic() + 15
        while not self.requests() and time.monotonic() < deadline:
            time.sleep(0.2)
        activity = self.activity()
        _, lines = self.screenshot_text("destination")
        if self.requests() and not any(line["text"] == title for line in lines):
            _, lines = self.screenshot_text("destination")
        requests = [row for row in self.requests() if row["path"] in {p for p, _ in DESTINATIONS.values()}]
        case["destination"].update({"activity": activity, "requests": requests, "screenText": lines,
                                    "screenSha256": hashlib.sha256((self.dir / "destination.png").read_bytes()).hexdigest()})
        self.save()
        require(activity, "Android did not report a foreground activity")
        if self.args.bundle_id not in activity:
            self.launch_app()
        trace, _ = self.capture("returned-app")
        case["returnedTrace"] = trace
        self.save()
        require(len(requests) == 1 and requests[0]["path"] == path and requests[0]["status"] == 200
                and "Android" in (requests[0]["userAgent"] or ""), f"Expected one Android request for {path}")
        require(self.args.bundle_id not in activity, f"Destination did not take foreground: {activity}")
        require(any(line["text"] == title for line in lines), f"Destination did not display {title}: {lines}")
        events = trace["events"]
        require(self.links(trace) == [self.origin + path] and not any(e["kind"] == "touch" for e in events),
                "Unexpected native activation")
        handoff_index = next(index for index, event in enumerate(events) if event["kind"] == "linking")
        before_handoff = events[:handoff_index]
        require([e["target"] for e in before_handoff if e["kind"] == "focus"] ==
                ["menu-trigger", "link-one", "link-two"], "Native focus callbacks disagreed with Android input focus")
        require([(e["target"], e["key"]) for e in before_handoff
                 if e["kind"] == "key" and e["key"] == "ArrowDown"] == [("link-one", "ArrowDown")],
                "ArrowDown did not reach the first native link")
        require([e["reason"] for e in before_handoff if e["kind"] == "open" and e["open"]] == ["trigger-press"],
                "The trigger Enter did not open the Menu exactly once")
        require([e["url"] for e in events if e["kind"] == "linking-resolved"] == [self.origin + path],
                "The native URL handoff did not resolve exactly once")

    def run(self):
        opened = False
        try:
            self.report["device"] = self.launch_app()
            opened = True
            controls = self.report["cases"]["negativeControls"] = {}
            initial = self.focus_second_link(controls, "control")
            self.verify_bundle(initial, [*MODULES, "internals/NativeHardwareKeyScope.native.js"],
                               platform="android", metro_host=self.args.metro_host,
                               utils_modules=["useStableCallback.js"])
            before_shift, _ = self.checkpoint(controls, "no-input", "link-two", True)
            after_shift, _ = self.checkpoint(controls, "shift-only", "link-two", True, "KEYCODE_SHIFT_LEFT")
            require(before_shift == controls["control-down"]["trace"] == after_shift,
                    "Idle or Shift-only control changed the application trace")

            self.launch_app(relaunch=True)
            case = self.report["cases"]["navigates on Enter key press"] = {"sourceLine": 258}
            self.focus_second_link(case, "original")
            self.destination(case)
            case["passed"] = True
        finally:
            if opened:
                try:
                    self.device("close")
                except (AssertionError, subprocess.TimeoutExpired) as error:
                    self.report["closeError"] = str(error)
            self.server.shutdown()
            self.thread.join()
            self.server.server_close()
            self.save()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True)
    target = parser.add_mutually_exclusive_group(required=True)
    target.add_argument("--udid")
    target.add_argument("--serial")
    parser.add_argument("--metro-host", default="10.0.2.2")
    parser.add_argument("--bundle-id", required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--session", default="upstream-e2e-menu-navigation")
    parser.add_argument("--case", choices=("stock", "custom", "relative", "keyboard"),
                        nargs="+", default=["stock", "custom", "relative", "keyboard"])
    args = parser.parse_args()
    if args.serial and not args.serial.startswith("emulator-"):
        parser.error("Use the serial of the assigned Android emulator")
    replay = AndroidMenuEnterReplay if args.serial else MenuReplay
    replay(args).run()
