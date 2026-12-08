"""Replay hardware keys on focused Views in an installed iOS Fabric app."""
import argparse
import hashlib
import json
import subprocess
import sys
import tarfile
from pathlib import Path
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit, urlunsplit
from urllib.request import urlopen

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "select-installed"))
from device import Device, IOS_APP, require  # noqa: E402

MODULES = [
    "rn-host.native.js",
    "internals/use-button/useButton.native.js",
    "select/root/SelectRoot.native.js",
    "select/trigger/SelectTrigger.native.js",
    "select/popup/SelectPopup.native.js",
    "select/item/SelectItem.native.js",
]
# USB HID usages: the key code, then the key and code a browser would report.
KEYS = {
    "a": (4, "a", "KeyA"),
    "enter": (40, "Enter", "Enter"),
    "escape": (41, "Escape", "Escape"),
    "tab": (43, "Tab", "Tab"),
    "space": (44, " ", "Space"),
    "home": (74, "Home", "Home"),
    "end": (77, "End", "End"),
    "right": (79, "ArrowRight", "ArrowRight"),
    "left": (80, "ArrowLeft", "ArrowLeft"),
    "down": (81, "ArrowDown", "ArrowDown"),
    "up": (82, "ArrowUp", "ArrowUp"),
}
NAVIGATION = ("down", "up", "left", "right", "home", "end", "enter", "space", "escape", "tab")


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def mapped_sources(source_map):
    if "sections" in source_map:
        for section in source_map["sections"]:
            yield from mapped_sources(section["map"])
    else:
        yield from zip(source_map["sources"], source_map["sourcesContent"])


def of(events, kind):
    return [e for e in events if e["event"] == kind]


def moves(events):
    """The focus targets reached, without repeats."""
    targets = [e["target"] for e in of(events, "focus")]
    return [t for i, t in enumerate(targets) if i == 0 or t != targets[i - 1]]


def opens(events):
    return [(e["open"], e["reason"]) for e in of(events, "select-open")]


def values(events):
    return [(e["value"], e["reason"]) for e in of(events, "value")]


class Replay:
    def __init__(self, args):
        self.args = args
        self.d = Device("ios", args.target, args.port, args.metro_logs, args.agent_state, args.session)
        self.seen = 0
        self.trace = []

    def new(self):
        """Fixture records since the previous call."""
        events = self.d.events()
        fresh, self.seen = events[self.seen:], len(events)
        return [{k: v for k, v in e.items() if k != "scene"} for e in fresh if e["event"] != "ready"]

    def step(self, name, events):
        self.trace.append({"step": name, "events": events})
        return events

    def launch(self, scene):
        self.d.launch(scene)
        self.seen = 0
        self.step("launch " + scene, self.new())

    def tap(self, identifier):
        self.d.tap(self.d.center(identifier))
        self.d.settle()
        return self.step("tap " + identifier, self.new())

    def key(self, name, target):
        """Send one key and require its down and up on the focused target."""
        usage, key, code = KEYS[name]
        subprocess.run(["idb", "--companion", str(self.args.hid_socket), "ui", "key", str(usage),
                        "--udid", self.args.target], check=True, capture_output=True, timeout=60)
        self.d.settle(.9)
        events = self.step("key " + name, self.new())
        for kind in ("keydown", "keyup"):
            got = [e for e in of(events, kind) if e["target"] == target]
            # A keyup follows focus, so a press that moves focus may report it on the next target.
            moved = kind == "keyup" and not got and moves(events)
            if not moved:
                require([(e["key"], e["code"]) for e in got] == [(key, code)], f"{name} {kind} on {target}: {events}")
        return events

    def items(self):
        return {n["identifier"][7:]: {"selected": bool(n.get("selected"))} for n in self.d.nodes()
                if str(n.get("identifier", "")).startswith("option-")}

    def highlight(self, events, value, selected=None, highlighted=None):
        states = [e for e in of(events, "state") if e["target"] == "option-" + value]
        require(states, f"No state change for {value}: {events}")
        if selected is not None:
            require(states[-1]["selected"] is selected, f"{value} selected: {states}")
        if highlighted is not None:
            require(states[-1]["highlighted"] is highlighted, f"{value} highlighted: {states}")

    def uikit(self):
        """What UIKit holds for the focused View, read from the running process."""
        listed = subprocess.check_output(["xcrun", "simctl", "spawn", self.args.target, "launchctl", "list"], text=True)
        pid = next(line.split()[0] for line in listed.splitlines() if IOS_APP in line)
        window = '((id)[[UIApplication sharedApplication] valueForKey:@"keyWindow"])'
        responder = f"(id)[(id){window} performSelector:@selector(firstResponder)]"
        system = f'[(Class)NSClassFromString(@"UIFocusSystem") performSelector:@selector(focusSystemForEnvironment:) withObject:{window}]'
        expressions = {
            "firstResponder": f'expr -l objc -O -- (id)[{responder} valueForKey:@"accessibilityIdentifier"]',
            "firstResponderClass": f"expr -l objc -O -- (id)NSStringFromClass((Class)[{responder} class])",
            "focusSystem": f"expr -l objc -O -- (id){system}",
            "canBecomeFocused": f"expr -l objc -- (BOOL)[{responder} canBecomeFocused]",
        }
        found = {}
        for name, expression in expressions.items():
            out = subprocess.run(["xcrun", "lldb", "--batch", "-p", pid, "-o", expression],
                                 capture_output=True, text=True, timeout=120).stdout
            tail = [line.strip() for line in out.split(expression)[-1].splitlines() if line.strip()]
            require(tail, out[-800:])
            found[name] = tail[0].split("= ")[-1]
        return found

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
            native = archive.extractfile("package/ios/RnbaseViewKeys.mm").read()
        require(native == (app / "node_modules/@rnbase-ui/react/ios/RnbaseViewKeys.mm").read_bytes(), "Stale native source")
        fixture = bundled("App.jsx")
        require(fixture == Path(__file__).with_name("App.jsx.template").read_bytes(), "Served fixture is not the template")
        return {"packages": {n: sha256((app / f"rnbase-ui-{n}-0.1.0.tgz").read_bytes()) for n in ("react", "utils")},
                "nativeSourceSha256": sha256(native), "fixtureSha256": sha256(fixture), "modules": modules,
                "flags": ready["flags"]}

    # Delivery to ordinary React Native views.

    def delivery(self):
        self.launch("delivery")
        result = {}
        for ask, target in (("ask-pressable", "stock-pressable"), ("ask-view", "stock-view")):
            require(moves(self.tap(ask)) == [target], f"{target} did not take focus")
            for name in NAVIGATION:
                events = self.key(name, target)
                _, key, code = KEYS[name]
                for kind in ("bubbled-keydown", "bubbled-keyup"):
                    require([(e["key"], e["code"]) for e in of(events, kind)] == [(key, code)], f"{kind}: {events}")
        result["uikit"] = self.uikit()
        require(result["uikit"]["firstResponder"] == "stock-view", str(result["uikit"]))
        return result

    def editor(self):
        """A TextInput keeps React Native's own events. No View key events appear for it."""
        self.launch("delivery")
        require(moves(self.tap("ask-input")) == ["stock-input"], "The editor did not take focus")
        result = {}
        for name in ("a", "left", "down", "escape", "enter"):
            subprocess.run(["idb", "--companion", str(self.args.hid_socket), "ui", "key", str(KEYS[name][0]),
                            "--udid", self.args.target], check=True, capture_output=True, timeout=60)
            self.d.settle(.9)
            result[name] = self.step("key " + name, self.new())
            require(not [e for e in result[name] if "keydown" in e["event"] or "keyup" in e["event"]], str(result[name]))
        require(of(result["a"], "text") == [{"event": "text", "target": "stock-input", "text": "a"}], str(result["a"]))
        require(of(result["enter"], "submit"), str(result["enter"]))
        return result

    # Select.

    def select(self, scene="select"):
        self.launch(scene)
        require(moves(self.tap("ask-trigger")) == ["select-trigger"], "The trigger did not take focus")
        trigger = "select-trigger"
        for name in ("home", "end", "left", "right", "escape", "tab"):
            events = self.key(name, trigger)
            require(not opens(events) and not moves(events), f"{name} on the closed trigger: {events}")

        def open_with(name, reason, focused):
            events = self.key(name, trigger)
            require(opens(events) == [(True, reason)] and moves(events) == [focused], f"{name}: {events}")

        def move(name, source, target):
            events = self.key(name, "option-" + source)
            require(moves(events) == ["option-" + target] and not opens(events), f"{name}: {events}")

        def close(name, source, reason, value=None):
            events = self.key(name, "option-" + source)
            require(opens(events) == [(False, reason)] and moves(events) == [trigger], f"{name}: {events}")
            require(values(events) == ([] if value is None else [(value, "item-press")]), f"{name}: {events}")

        open_with("down", "list-navigation", "option-one")
        move("down", "one", "two")
        move("down", "two", "three")
        move("up", "three", "two")
        move("end", "two", "four")
        move("home", "four", "one")
        for name in ("right", "left"):
            events = self.key(name, "option-one")
            require(not opens(events) and not moves(events), f"{name} left the list: {events}")
        close("enter", "one", "item-press", "one")
        open_with("enter", "trigger-press", "option-one")
        move("down", "one", "two")
        move("down", "two", "three")
        close("space", "three", "item-press", "three")
        open_with("up", "list-navigation", "option-three")
        close("escape", "three", "escape-key")
        open_with("space", "trigger-press", "option-three")
        close("tab", "three", "focus-out")
        self.d.wait_node("option-three", present=False)
        return {"closed": True}

    def select_inline(self):
        return self.select("select-inline")

    def controlled_removal(self, scene, initial, final):
        """SelectRoot.test.tsx:644."""
        self.launch(scene)
        self.highlight(self.trace[0]["events"], "dave", selected=True)
        require({n.get("identifier"): n.get("label") for n in self.d.nodes()}.get("value") == initial, "initial value")
        focused = self.tap("focus-alice")
        require(moves(focused) == ["option-alice"], str(focused))
        self.highlight(focused, "alice", highlighted=True)
        updated = self.tap("update")
        self.highlight(updated, "bob", selected=True)
        require(not values(updated) and not of(updated, "blur") and not moves(updated), str(updated))
        require(not [e for e in of(updated, "state") if e["target"] == "option-alice"], str(updated))
        visible = {n.get("identifier"): n.get("label") for n in self.d.nodes()}
        require(visible.get("value") == final, f"value {visible.get('value')}")
        require("option-dave" not in visible and "option-carol" not in visible, str(visible))
        moved = self.key("down", "option-alice")
        require(moves(moved) == ["option-bob"] and not values(moved), str(moved))
        return {"value": visible["value"], "items": self.items()}

    def root_644_single(self):
        return self.controlled_removal("removal-single", '"dave"', '"bob"')

    def root_644_multiple(self):
        return self.controlled_removal("removal-multiple", '["dave"]', '["bob"]')

    def anchored(self, scene):
        self.launch(scene)
        opened = self.tap("select-trigger")
        require(opens(opened) == [(True, "trigger-press")] and moves(opened) == ["option-b"], str(opened))
        self.highlight(opened, "b", selected=True, highlighted=True)
        self.highlight(opened, "c", highlighted=False)

    def root_6488(self):
        """SelectRoot.test.tsx:6488."""
        self.anchored("anchor")
        down = self.key("down", "option-b")
        require(moves(down) == ["option-c"], str(down))
        self.highlight(down, "c", highlighted=True)
        up = self.key("up", "option-c")
        require(moves(up) == ["option-b"], str(up))
        self.highlight(up, "b", highlighted=True)
        require(not values(down + up), str(down + up))
        return {"items": self.items()}

    def root_6529(self):
        """SelectRoot.test.tsx:6529."""
        self.anchored("deselect")
        events = self.key("enter", "option-b")
        require(values(events) == [(["c"], "item-press")] and not opens(events) and not of(events, "blur"), str(events))
        self.highlight(events, "b", selected=False, highlighted=True)
        items = self.items()
        require(items["b"] == {"selected": False} and items["c"] == {"selected": True}, str(items))
        return {"items": items}


CASES = ["delivery", "editor", "select", "select_inline", "root_644_single", "root_644_multiple",
         "root_6488", "root_6529"]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--target", required=True)
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--metro-logs", required=True)
    parser.add_argument("--agent-state", required=True)
    parser.add_argument("--session", required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--hid-socket", type=Path, required=True)
    parser.add_argument("--control", help="Name of a broken package. Failures are recorded instead of raised.")
    parser.add_argument("cases", nargs="*", default=CASES)
    args = parser.parse_args()
    args.evidence.mkdir(parents=True, exist_ok=True)
    replay = Replay(args)
    result = {"control": args.control, "cases": {}}
    for case in args.cases or CASES:
        replay.trace = []
        try:
            state = getattr(replay, case)()
            result["cases"][case] = {"passed": True, "state": state, "steps": replay.trace}
        except AssertionError as error:
            if not args.control:
                (args.evidence / f"{case}-failed.json").write_text(json.dumps(replay.trace, indent=1))
                raise
            result["cases"][case] = {"passed": False, "failure": str(error)[:600],
                                     **({"steps": replay.trace} if case == "editor" else {})}
        replay.d.screenshot(args.evidence / f"{case}.png")
        print(case, "passed" if result["cases"][case]["passed"] else "failed")
    result["served"] = replay.served()
    (args.evidence / "result.json").write_text(json.dumps(result, indent=1) + "\n")


if __name__ == "__main__":
    main()
