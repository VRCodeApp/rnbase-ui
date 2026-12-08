"""Replay Select focus and key delivery on an installed iOS Fabric app."""
import argparse
import hashlib
import json
import subprocess
import sys
import tarfile
import time
from pathlib import Path
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit, urlunsplit
from urllib.request import urlopen

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "select-installed"))
from device import Device, IOS_APP, require  # noqa: E402

MODULES = [
    "select/label/SelectLabel.native.js",
    "select/popup/SelectPopup.native.js",
    "select/trigger/SelectTrigger.native.js",
    "select/item/SelectItem.native.js",
    "utils/popups/focus/FloatingFocusManager.native.js",
]
# USB HID usages: a, Tab, Space, Return, Down Arrow, Escape.
KEYS = {"a": 4, "tab": 43, "space": 44, "return": 40, "down": 81, "escape": 41}


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def mapped_sources(source_map):
    if "sections" in source_map:
        for section in source_map["sections"]:
            yield from mapped_sources(section["map"])
    else:
        yield from zip(source_map["sources"], source_map["sourcesContent"])


class Replay:
    def __init__(self, args):
        self.args = args
        self.d = Device("ios", args.target, args.port, args.metro_logs, args.agent_state, args.session)
        self.seen = 0

    def launch(self, scene):
        self.d.launch(scene)
        self.seen = len(self.d.events())

    def new(self):
        """Fixture records since the previous call."""
        events = self.d.events()
        fresh, self.seen = events[self.seen:], len(events)
        return [{k: v for k, v in e.items() if k != "scene"} for e in fresh if e["event"] != "ready"]

    def tap(self, identifier):
        self.d.tap(self.d.center(identifier))
        self.d.settle()
        return self.new()

    def key(self, name):
        subprocess.run(["idb", "--companion", str(self.args.hid_socket), "ui", "key", str(KEYS[name]),
                        "--udid", self.args.target], check=True, capture_output=True, timeout=60)
        self.d.settle(.8)
        return self.new()

    def first_responder(self):
        """The testID of UIKit's first responder, read from the running process."""
        listed = subprocess.check_output(["xcrun", "simctl", "spawn", self.args.target, "launchctl", "list"], text=True)
        pid = next(line.split()[0] for line in listed.splitlines() if IOS_APP in line)
        expression = ('expr -l objc -O -- (id)[(id)[(id)[[UIApplication sharedApplication] valueForKey:@"keyWindow"] '
                      'performSelector:@selector(firstResponder)] valueForKey:@"accessibilityIdentifier"]')
        out = subprocess.run(["xcrun", "lldb", "--batch", "-p", pid, "-o", expression],
                             capture_output=True, text=True, timeout=90).stdout
        lines = [line for line in out.split('accessibilityIdentifier"]')[-1].splitlines() if line.strip()]
        require(lines, out[-800:])
        return None if lines[0].strip() in ("nil", "<nil>") else lines[0].strip()

    def served(self):
        ready = self.d.events("ready")[-1]
        bundle = urlsplit(ready["bundle"])
        require(bundle.port == self.args.port, bundle.geturl())
        params = {**dict(parse_qsl(bundle.query)), "excludeSource": "false"}
        url = urlunsplit(bundle._replace(netloc=f"127.0.0.1:{self.args.port}",
                                         path=bundle.path.removesuffix(".bundle") + ".map", query=urlencode(params)))
        with urlopen(url, timeout=180) as response:
            sources = {unquote(path): body.encode() for path, body in mapped_sources(json.load(response))}

        def bundled(suffix):
            found = [body for path, body in sources.items() if path.endswith("/" + suffix)]
            require(len(found) == 1, f"Expected one bundled source for {suffix}")
            return found[0]

        app = self.args.app
        modules = {}
        with tarfile.open(app / "rnbase-ui-react-0.1.0.tgz") as archive:
            for module in MODULES:
                body = bundled("node_modules/@rnbase-ui/react/dist/native/" + module)
                require(body == archive.extractfile("package/dist/native/" + module).read(), f"Stale {module}")
                modules[module] = sha256(body)
        fixture = bundled("App.jsx")
        require(fixture == Path(__file__).with_name("App.jsx.template").read_bytes(), "Served fixture is not the template")
        return {"packages": {n: sha256((app / f"rnbase-ui-{n}-0.1.0.tgz").read_bytes()) for n in ("react", "utils")},
                "fixtureSha256": sha256(fixture), "modules": modules, "flags": ready["flags"]}

    def delivery(self):
        """Compare stock hosts and the Select trigger under focus requests and hardware keys."""
        focus_host = self.args.host == "focus"
        self.launch("delivery")
        result = {"requests": {}, "keys": {}}
        for ask, target in (("ask-pressable", "stock-pressable"), ("ask-trigger", "select-trigger"),
                            ("ask-input", "stock-input")):
            events = self.tap(ask)
            focused = [e["target"] for e in events if e["event"] == "focus"]
            expected = [target] if focus_host or target == "stock-input" else []
            require(focused == expected, f"{ask}: {events}")
            result["requests"][target] = {"events": events, "firstResponder": self.first_responder()}
        # Typing reaches the editor, so the simulator delivers the hardware keys.
        typed = self.key("a")
        require(any(e["event"] == "keypress" and e["key"] == "a" for e in typed), str(typed))
        result["keys"]["stock-input"] = {"a": typed}
        if not focus_host:
            return result
        for ask, target in (("ask-pressable", "stock-pressable"), ("ask-trigger", "select-trigger")):
            self.tap(ask)
            require(self.first_responder() == target, f"{target} is not first responder")
            result["keys"][target] = {name: self.key(name) for name in KEYS}
            require(not any(result["keys"][target].values()), f"{target} received keys: {result['keys'][target]}")
        return result

    def opener(self):
        """SelectRoot.test.tsx:2943."""
        self.launch("opener")
        opened = self.tap("opener")
        require([e["target"] for e in opened if e["event"] == "focus"] == ["opener"], str(opened))
        self.d.wait_node("option-two")
        require(not any(e["event"] == "select-open" for e in opened), str(opened))
        chosen = self.tap("option-two")
        moves = [(e["event"], e["target"]) for e in chosen if e["event"] in ("focus", "blur")]
        require(moves[:2] == [("blur", "opener"), ("focus", "option-two")], str(moves))
        self.d.settle()
        events = chosen + self.new()
        moves = [(e["event"], e["target"]) for e in events if e["event"] in ("focus", "blur")]
        require(self.d.find("select-popup") is None, "The list stayed open")
        require(self.d.find("popover-popup") is not None, "The Popover closed")
        require(moves[-1] == ("focus", "opener"), f"Focus did not return to the opener: {moves}")
        responder = self.first_responder()
        require(responder == "opener", f"First responder is {responder}")
        return {"opened": opened, "chosen": events, "listOpen": False, "popoverOpen": True, "firstResponder": responder}

    def select_label(self):
        """SelectRoot.test.tsx:4652."""
        self.launch("select-label")
        before = self.tap("outside")
        require(self.first_responder() == "outside", str(before))
        pressed = self.tap("label")
        require([e["target"] for e in pressed if e["event"] == "focus"] == ["select-trigger"], str(pressed))
        require(not any(e["event"] == "select-open" for e in pressed), str(pressed))
        require(self.d.find("select-popup") is None, "The label opened the list")
        responder = self.first_responder()
        require(responder == "select-trigger", f"First responder is {responder}")
        return {"label": pressed, "listOpen": False, "firstResponder": responder}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("target", "session"):
        parser.add_argument("--" + flag, required=True)
    for flag in ("metro-logs", "agent-state", "evidence", "app", "hid-socket"):
        parser.add_argument("--" + flag, type=Path, required=True)
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--host", choices=("stock", "focus"), required=True)
    parser.add_argument("scenes", nargs="+", choices=("delivery", "opener", "select-label"))
    args = parser.parse_args()
    args.evidence.mkdir(parents=True, exist_ok=True)
    replay, report, failed = Replay(args), {}, False
    for name in args.scenes:
        try:
            report[name] = {"status": "passed", **getattr(replay, name.replace("-", "_"))()}
        except AssertionError as error:
            report[name], failed = {"status": "failed", "error": str(error)}, True
        if "served" not in report:
            report["served"] = replay.served()
            require(report["served"]["flags"]["enableImperativeFocus"] == (args.host == "focus"), "Wrong host")
        (args.evidence / "ios.json").write_text(json.dumps(report, indent=1) + "\n")
        print(name, report[name]["status"], report[name].get("error", ""), flush=True)
    raise SystemExit(failed)
