"""Replay Select keyboard, focus and mouse-drag behaviour on an installed Android Fabric app."""
import argparse
import hashlib
import json
import sys
import tarfile
import time
from pathlib import Path
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit, urlunsplit
from urllib.request import urlopen

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "select-installed"))
from device import ANDROID_APP, Device, require  # noqa: E402

MODULES = [
    "internals/NativeHardwareKeyScope.native.js",
    "internals/itemEquality.js",
    "select/utils/nativeSelect.native.js",
    "select/item/SelectItem.native.js",
    "select/popup/SelectPopup.native.js",
    "select/root/SelectRoot.native.js",
    "select/trigger/SelectTrigger.native.js",
    "select/utils/useNativeSelectAlignment.native.js",
    "utils/popups/interactions/nativePopupItemMetadata.native.js",
    "utils/popups/portal/NativeOverlayLayer.native.js",
    "utils/popups/portal/NativePortalHost.native.js",
]
KEYS = {"tab": 61, "enter": 66, "escape": 111, "up": 19, "down": 20, "left": 21, "right": 22}


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def mapped_sources(source_map):
    if "sections" in source_map:
        for section in source_map["sections"]:
            yield from mapped_sources(section["map"])
    else:
        yield from zip(source_map["sources"], source_map["sourcesContent"])


def calls(events, name):
    return [{k: v for k, v in e.items() if k != "event"} for e in events if e["event"] == name]


class Replay:
    template = Path(__file__).with_name("App.jsx.template")
    modules = MODULES

    def __init__(self, args):
        self.args = args
        self.d = Device("android", args.target, args.port, "/dev/null", args.agent_state, args.session)
        self.seen = 0

    def launch(self, scene, settle=1.2):
        self.d.launch(scene)
        self.d.settle(settle)
        self.seen = 0
        return self.new()

    def new(self):
        """Fixture records since the previous call."""
        events = self.d.events()
        fresh, self.seen = events[self.seen:], len(events)
        return [{k: v for k, v in e.items() if k != "scene"} for e in fresh if e["event"] not in ("ready", "measure")]

    def state(self, target):
        found = [e for e in self.d.events("state") if e["target"] == target]
        require(found, f"No state for {target}")
        return found[-1]

    def key(self, name, settle=1.0):
        self.d.adb("shell", "input", "keyevent", str(KEYS[name]))
        self.d.settle(settle)
        return self.new()

    def keyboard(self, name, settle=1.5):
        """A key with a hardware keyboard source, which the registered popup Escape route requires."""
        self.d.adb("shell", "input", "keyboard", "keyevent", str(KEYS[name]))
        self.d.settle(settle)
        return self.new()

    def shift_tab(self):
        self.d.adb("shell", "input", "keycombination", "59", "61")
        self.d.settle(1.0)
        return self.new()

    def click(self, identifier, hover=False):
        """A primary mouse click, with the pointer first moved onto the target when hover is set."""
        self.d.mouse(self.d.center(identifier), hover=hover)
        self.d.settle()
        return self.new()

    def focused(self):
        return [n.get("identifier") or n.get("label") for n in self.d.nodes() if n.get("focused")]

    def expect_focus(self, identifier):
        found = self.focused()
        require(found == [identifier], f"Focus is on {found}, not {identifier}")
        return identifier

    def closed(self, events):
        found = [(c["open"], c["reason"]) for c in calls(events, "select-open")]
        require(found and found[-1][0] is False, f"The list did not close: {events}")
        return found[-1][1]

    def popup_96(self):
        self.launch("boundary", 2)
        opened = self.key("enter", 1.2)
        first = self.focused()
        self.d.settle(2.5)
        moved = opened + self.new()
        require(any(e["event"] == "request-focus" and e["target"] == "select-all" for e in moved), str(moved))
        self.expect_focus("select-all")
        require(self.state("option-a")["highlighted"], "a lost its highlight")
        to_a = self.key("down")
        self.expect_focus("option-a")
        to_b = self.key("down")
        self.expect_focus("option-b")
        return {"focusAfterEnter": first, "enter": moved, "down": to_a, "secondDown": to_b, "focus": "option-b"}

    def popup_1734(self):
        self.launch("final-focus", 2)
        self.expect_focus("trigger")
        opened = self.key("down")
        self.expect_focus("option-a")
        chosen = self.key("enter", 1.5)
        require(self.closed(chosen) == "item-press", str(chosen))
        types = [c["type"] for c in calls(chosen, "final-focus")]
        require(types and types[-1] == "keyboard", f"finalFocus got {types}")
        self.expect_focus("trigger")
        return {"opened": opened, "chosen": chosen, "finalFocus": types[-1]}

    def open_with_mouse(self):
        self.launch("instant")
        opened = self.click("trigger")
        require(self.d.find("popup"), "The list did not open")
        return opened

    def closing(self, events):
        found = calls(events, "closing")
        require(found, f"No closing render: {events}")
        require(self.state("popup")["open"] is False, "The popup stayed open")
        return found[0]["instant"]

    def popup_1824(self):
        opened = self.open_with_mouse()
        events = self.key("escape")
        instant = self.closing(events)
        require(instant == "dismiss", f"instant={instant}")
        return {"opened": opened, "escape": events, "closingInstant": instant}

    def popup_1848(self):
        self.open_with_mouse()
        down = self.key("down")
        self.expect_focus("option-a")
        events = self.key("enter")
        instant = self.closing(events)
        require(instant == "click", f"instant={instant}")
        require([c["value"] for c in calls(events, "value")] == ["a"], str(events))
        labels = [n.get("label") for n in self.d.nodes() if n.get("identifier") == "trigger"]
        require(labels and "a" in (labels[0] or ""), f"Trigger shows {labels}")
        return {"down": down, "enter": events, "closingInstant": instant, "triggerLabel": labels[0]}

    def popup_1864(self):
        self.open_with_mouse()
        events = self.click("option-a")
        instant = self.closing(events)
        require(instant is None, f"instant={instant}")
        require([c["value"] for c in calls(events, "value")] == ["a"], str(events))
        labels = [n.get("label") for n in self.d.nodes() if n.get("identifier") == "trigger"]
        require(labels and "a" in (labels[0] or ""), f"Trigger shows {labels}")
        return {"click": events, "closingInstant": instant, "triggerLabel": labels[0]}

    def popup_1904(self):
        self.launch("controlled")
        self.click("trigger")
        require(self.d.find("popup"), "The list did not open")
        escaped = self.key("escape")
        require(self.closing(escaped) == "dismiss", str(escaped))
        require(self.state("popup")["instant"] == "dismiss", str(self.state("popup")))
        reopened = self.click("open-externally")
        popup = self.state("popup")
        require(popup["open"] and popup["instant"] is None, f"popup {popup}")
        require(self.d.find("popup"), "The popup is not exposed")
        return {"escape": escaped, "reopened": reopened, "popup": {"open": True, "instant": None}}

    def root_2525(self):
        self.launch("kept-mounted", 1.5)
        self.click("trigger")
        self.d.settle(2)
        self.new()
        self.expect_focus("option-1")
        tabbed = self.key("tab", 1.5)
        require(self.closed(tabbed) == "focus-out", str(tabbed))
        self.expect_focus("after")
        require(self.state("popup")["open"] is False, "The popup stayed open")
        require(self.d.find("popup"), "The closed popup did not stay mounted")
        back = self.shift_tab()
        found = self.focused()
        require(found == ["trigger"], f"Shift+Tab reached {found}")
        require(not any(e["event"] == "focus" and e["target"].startswith("option") for e in back), str(back))
        return {"tab": tabbed, "shiftTab": back, "retained": True, "focus": found}

    def root_2906(self):
        self.launch("popover", 1.5)
        opened = self.click("trigger")
        require(self.d.find("popup"), "The list did not open")
        events = self.key("escape", 1.5)
        require(self.closed(events) == "escape-key", str(events))
        require(self.d.find("popup") is None, "The list stayed open")
        require(not calls(events, "popover-open"), f"The Popover changed: {events}")
        require(self.d.find("popover-popup"), "The Popover closed")
        return {"opened": opened, "escape": events, "listOpen": False, "popoverOpen": True}

    def disabled_start(self, scene):
        self.launch(scene)
        trigger = self.d.wait_node("trigger")
        require(trigger.get("enabled") is False, f"Trigger {trigger}")
        require(self.state("trigger")["disabled"] is True, "No disabled state")
        tabbed = self.key("tab")
        require("trigger" not in self.focused(), "Tab focused the disabled trigger")
        pressed = self.click("trigger")
        require(not calls(tabbed + pressed, "select-open"), str(pressed))
        require(self.d.find("popup") is None, "The disabled list opened")
        return {"enabled": False, "tab": tabbed, "click": pressed}

    def root_3120(self):
        return self.disabled_start("disabled")

    def root_3150(self):
        result = self.disabled_start("disabled-toggle")
        toggled = self.click("toggle")
        trigger = self.d.wait_node("trigger")
        require(trigger.get("enabled") is not False, f"Trigger {trigger}")
        require(self.state("trigger")["disabled"] is False, "Still disabled")
        tabbed = self.key("tab")
        self.expect_focus("trigger")
        pressed = self.click("trigger")
        require([c["open"] for c in calls(pressed, "select-open")] == [True], str(pressed))
        return {**result, "toggled": toggled, "secondTab": tabbed, "secondClick": pressed}

    def root_6459(self):
        self.launch("first-selected-key")
        tabbed = self.key("tab")
        self.expect_focus("trigger")
        opened = self.key("down", 1.5)
        require(self.state("option-b")["highlighted"], "b is not highlighted")
        require(not self.state("option-c")["highlighted"], "c is highlighted")
        self.expect_focus("option-b")
        return {"tab": tabbed, "down": opened, "focus": "option-b"}

    def focus_open(self, scene):
        before = self.launch(scene, .2)
        require(self.d.find("popup"), f"The list is not open: {before + self.new()}")
        side = self.state("positioner")["side"]
        # The fixture asks for focus ten seconds after mounting, after the checks above.
        require(not self.d.events("request-focus"), "The focus request came before the first check")
        deadline = time.monotonic() + 15
        while not self.d.events("request-focus"):
            require(time.monotonic() < deadline, "No focus request")
            time.sleep(.5)
        self.d.settle(2)
        events = self.new()
        order = [(e["event"], e.get("target")) for e in before + events]
        require(("request-focus", "trigger") in order, str(order))
        require(("focus", "trigger") in order[order.index(("request-focus", "trigger")):], f"No trigger focus: {order}")
        return side, before + events

    def trigger_29(self):
        side, events = self.focus_open("focus-aligned")
        require(side == "none", f"side={side}")
        require(self.closed(events) == "none", str(events))
        require(self.state("trigger")["open"] is False, "Trigger still expanded")
        require(self.d.find("popup") is None, "The list stayed open")
        return {"side": side, "events": events, "listOpen": False}

    def trigger_72(self):
        side, events = self.focus_open("focus-side")
        require(side != "none", f"side={side}")
        require(not calls(events, "select-open"), str(events))
        require(self.state("trigger")["open"] is True, "Trigger collapsed")
        require(self.d.find("popup"), "The list closed")
        return {"side": side, "events": events, "listOpen": True}

    def popup_49(self):
        self.launch("toolbar", 2)
        self.expect_focus("trigger")
        opened = self.key("enter", 1.5)
        self.expect_focus("option-a")
        right = self.key("right", 1.5)
        require(not calls(opened + right, "toolbar-key"), f"The Toolbar saw a key: {opened + right}")
        require(not any(e["event"] == "focus" and e["target"] == "next" for e in right), str(right))
        found = self.focused()
        require("next" not in found, "ArrowRight focused the next toolbar button")
        return {"enter": opened, "right": right, "focusAfterRight": found}

    def growth_bounds(self):
        found = self.d.events("measure")
        require(found, "No measurements")
        return found[-1]["bounds"]

    def inside_popup(self, bounds, name):
        _, top, _, height = bounds["popup"]
        _, y, _, item = bounds["option-" + name]
        require(y >= top - 1.5 and y + item <= top + height + 1.5, f"{name} is outside the popup: {bounds}")

    def root_7358(self):
        self.launch("growth", 2.5)
        self.expect_focus("trigger")
        self.key("down", 2)
        self.expect_focus("option-Item 1")
        initial = self.growth_bounds()
        height = initial["popup"][3]
        record = {"initial": initial}
        for index in range(2, 26):
            self.key("down", .7)
            if index not in (9, 25):
                continue
            self.d.settle(1.5)
            bounds = self.growth_bounds()
            self.expect_focus(f"option-Item {index}")
            self.inside_popup(bounds, f"Item {index}")
            grown = bounds["popup"][3]
            if index == 9:
                require(grown > height, f"The popup did not grow: {bounds}")
                self.inside_popup(bounds, "Item 0")
            else:
                require(grown > height + 100, f"The popup did not keep growing: {bounds}")
            record[f"item{index}"] = bounds
        return record

    def root_7419(self):
        self.launch("carry", 2)
        self.expect_focus("trigger")
        opened = self.key("up", 1.5)
        self.expect_focus("option-b")
        escaped = self.key("escape", 1.5)
        require(self.closed(escaped) == "escape-key", str(escaped))
        require(self.state("trigger")["open"] is False, "Trigger still expanded")
        cleared = self.click("clear")
        require(calls(cleared, "clear"), str(cleared))
        reopened = self.click("trigger")
        self.d.settle(1)
        reopened += self.new()
        self.expect_focus("popup")
        require(not self.state("option-c")["highlighted"], "c is highlighted")
        return {"arrowUp": opened, "escape": escaped, "clear": cleared, "reopened": reopened, "focus": "popup"}

    def escape_return(self):
        """Closing a modal list leaves the returned focus on its trigger."""
        result = {}
        for scene in ("controlled", "carry"):
            self.launch(scene)
            self.click("trigger")
            require(self.d.find("popup"), "The list did not open")
            events = self.key("escape", 2)
            require(self.closed(events) == "escape-key", str(events))
            self.expect_focus("trigger")
            result[scene] = {"escape": events, "focus": "trigger"}
        return result

    def stays(self, name, identifier):
        events = self.key(name)
        require(not calls(events, "select-open"), f"{name} changed the open state: {events}")
        require(self.d.find("popup"), f"{name} closed the list: {events}")
        self.expect_focus(identifier)
        return events

    def arrows(self, scene):
        self.launch(scene, 2.5)
        self.expect_focus("trigger")
        record = {"enter": self.key("enter", 1.5)}
        self.expect_focus("option-a")
        for name in ("right", "left", "up"):
            record[name] = self.stays(name, "option-a")
        for identifier in ("option-b", "option-c"):
            record["downTo" + identifier[-1].upper()] = self.key("down")
            self.expect_focus(identifier)
        record["downOnLast"] = self.stays("down", "option-c")
        return record

    def arrows_portal(self):
        return self.arrows("side-keys")

    def arrows_inline(self):
        return self.arrows("side-keys-inline")

    def escapes(self, scene):
        self.launch(scene, 2.5)
        self.expect_focus("trigger")
        opened = self.key("enter", 1.5)
        require(self.d.find("popup"), "The list did not open")
        events = self.keyboard("escape")
        require(self.closed(events) == "escape-key", str(events))
        require(self.d.find("popup") is None, "The list stayed open")
        self.expect_focus("trigger")
        return {"enter": opened, "escape": events, "focus": "trigger"}

    def escape_portal(self):
        return self.escapes("side-keys")

    def escape_inline(self):
        return self.escapes("side-keys-inline")

    def escape_toolbar(self):
        return self.escapes("toolbar")

    def escape_inline_popover(self):
        self.launch("inline-popover", 3)
        opened = self.click("trigger") + self.key("down")
        require(self.d.find("popup"), "The list did not open")
        first = self.keyboard("escape")
        require(self.closed(first) == "escape-key", str(first))
        require(not calls(first, "popover-open"), f"The Popover changed: {first}")
        require(self.d.find("popup") is None, "The list stayed open")
        second = self.keyboard("escape")
        require([(c["open"], c["reason"]) for c in calls(second, "popover-open")] == [(False, "escape-key")], str(second))
        return {"opened": opened, "firstEscape": first, "secondEscape": second}

    # Pointer-event host.

    def press_focus(self, scene):
        self.launch(scene, 2.5)
        record = {"open": self.click("trigger", hover=True)}
        self.d.settle(1)
        require(self.d.find("popup"), "The list did not open")
        record["press"] = self.click("option-b", hover=True)
        require(calls(record["press"], "value"), str(record["press"]))
        self.expect_focus("option-b")
        record["down"] = self.key("down")
        self.expect_focus("option-c")
        record["up"] = self.key("up")
        self.expect_focus("option-b")
        require(self.d.find("popup"), "The list closed")
        return record

    def press_focus_portal(self):
        return self.press_focus("press-focus")

    def press_focus_inline(self):
        return self.press_focus("press-focus-inline")

    def root_7195(self):
        self.launch("leave-disabled", 2.5)
        popup = self.d.find("popup")
        require(popup, "The list is not open")
        a = self.d.center("option-a")
        outside = (a[0], 40)
        self.d.move(outside, a)
        hovered = self.new()
        self.expect_focus("popup")
        down = self.key("down", 1.5)
        self.expect_focus("option-a")
        require(self.state("option-a")["highlighted"], "ArrowDown did not highlight a")
        self.d.move(a, outside)
        self.d.settle(1.5)
        left = self.new()
        require(any(e["event"] == "pointer-leave" and e["target"] == "option-a" for e in left),
                f"The pointer did not leave a: {left}")
        require(self.state("option-a")["highlighted"], "a lost its highlight")
        require(self.d.find("popup"), "The list closed")
        return {"hover": hovered, "down": down, "moveOut": left, "highlighted": "option-a",
                "moves": [x for x in self.d.actions if "mouseMove" in x][-2:]}


    def root_6198(self):
        self.launch("deselect")
        self.click("trigger", hover=True)
        self.d.settle(1.5)
        self.new()
        presses = []
        for _ in range(2):
            events = self.click("option-b", hover=True)
            self.d.settle(1.5)
            events += self.new()
            require(calls(events, "value"), f"No press: {events}")
            require(self.state("option-b")["highlighted"], "b lost its highlight")
            require(self.state("option-a")["selected"], "a is not selected")
            presses.append(events)
        return {"presses": presses, "highlighted": "option-b"}

    def root_7135(self):
        self.launch("first-aligned")
        x, y = self.d.center("trigger")
        self.d.mouse((x - 80, y), hold=150)
        self.d.settle(2)
        events = self.new()
        require([c["open"] for c in calls(events, "select-open")] == [True], str(events))
        require(self.state("positioner")["side"] == "none", str(self.state("positioner")))
        require(self.state("option-a")["highlighted"], "a is not highlighted")
        return {"gesture": self.d.actions[-1], "events": events, "side": "none"}

    def item_956(self):
        self.launch("drag-focus")
        x, y = self.d.center("trigger")
        self.d.mouse((x - 80, y), hold=150)
        self.d.settle()
        two = self.d.center("option-two")
        self.launch("drag-focus")
        self.d.mouse((x - 80, y), two, hold=600)
        self.d.settle(1.5)
        events = self.new()
        require([c["value"] for c in calls(events, "value")] == [["two"]], str(events))
        order = [(e["event"], e.get("target")) for e in events]
        require(("focus", "option-two") in order, f"No item focus: {order}")
        value_at = next(i for i, e in enumerate(events) if e["event"] == "value")
        require(order.index(("focus", "option-two")) > value_at, f"Focused before release: {order}")
        require(self.state("option-two")["selected"], "two is not selected")
        self.expect_focus("option-two")
        down = self.key("down")
        self.expect_focus("option-three")
        return {"gesture": self.d.actions[-1], "events": events, "down": down, "focus": "option-three"}

    def filter_1259(self):
        self.launch("filter-drag")
        trigger = self.d.center("trigger")
        self.d.mouse(trigger, hold=150)
        self.d.settle()
        germany = self.d.center("option-Germany")
        self.expect_focus("input")
        self.launch("filter-drag")
        self.d.mouse(trigger, germany, hold=450)
        self.d.settle(1.5)
        events = self.new()
        require([c["value"] for c in calls(events, "value")] == [["de"]], str(events))
        require(self.state("option-Germany")["selected"], "Germany is not selected")
        self.expect_focus("input")
        return {"gesture": self.d.actions[-1], "events": events, "focus": "input"}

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
            for module in self.modules:
                body = bundled("node_modules/@rnbase-ui/react/dist/native/" + module)
                require(body == archive.extractfile("package/dist/native/" + module).read(), f"Stale {module}")
                modules[module] = sha256(body)
        fixture = bundled("App.jsx")
        require(fixture == self.template.read_bytes(), "Served fixture is not the template")
        apk = self.d.adb("shell", "pm", "path", ANDROID_APP).split(":", 1)[1].strip()
        return {"packages": {n: sha256((app / f"rnbase-ui-{n}-0.1.0.tgz").read_bytes()) for n in ("react", "utils")},
                "apkSha256": self.d.adb("shell", "sha256sum", apk).split()[0],
                "fixtureSha256": sha256(fixture), "modules": modules}


STOCK = ["popup_96", "popup_1734", "popup_1824", "popup_1848", "popup_1864", "popup_1904", "root_2525",
         "root_2906", "root_3120", "root_3150", "root_6459", "trigger_29", "trigger_72",
         "popup_49", "root_7358", "root_7419", "escape_return", "arrows_portal", "arrows_inline",
         "escape_portal", "escape_inline", "escape_toolbar", "escape_inline_popover"]
POINTER = ["root_6198", "root_7135", "item_956", "filter_1259", "press_focus_portal",
           "press_focus_inline", "root_7195"]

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
        print(name, report[name]["status"], report[name].get("error", "")[:400], flush=True)
    raise SystemExit(failed)
