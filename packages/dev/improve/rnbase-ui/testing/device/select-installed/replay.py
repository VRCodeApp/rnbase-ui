"""Replay upstream Select declarations on an installed Android or iOS Fabric app."""
import argparse
import hashlib
import json
import sys
import tarfile
from pathlib import Path
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit, urlunsplit
from urllib.request import urlopen

sys.dont_write_bytecode = True
from device import ANDROID_APP, Device, require

# Points far from every trigger and popup in the scenes.
OUTSIDE = {"android": (900, 1900), "ios": (320, 700)}


# Packed modules whose served bytes each run checks against the installed tarball.
MODULES = [
    "select/root/SelectRoot.native.js",
    "select/trigger/SelectTrigger.native.js",
    "select/positioner/SelectPositioner.native.js",
    "select/popup/SelectPopup.native.js",
    "select/item/SelectItem.native.js",
    "select/utils/nativeSelect.native.js",
    "select/utils/useNativeSelectScroll.native.js",
    "utils/popups/viewport/nativeListViewport.native.js",
    "popover/root/PopoverRoot.native.js",
    "utils/popups/interactions/useDismiss.native.js",
    "utils/popups/portal/NativeOverlayLayer.native.js",
    "utils/popups/portal/NativePortalHost.native.js",
    "internals/itemEquality.js",
]


def mapped_sources(source_map):
    if "sections" in source_map:
        for section in source_map["sections"]:
            yield from mapped_sources(section["map"])
    else:
        yield from zip(source_map["sources"], source_map["sourcesContent"])


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def served(device, app):
    """Compare what Metro serves this launch with the staged tarball and fixture."""
    ready = device.events("ready")
    require(ready, "No ready record")
    bundle = urlsplit(ready[-1]["bundle"])
    require(bundle.port == device.port and bundle.path.endswith(".bundle"), f"Unexpected bundle {bundle.geturl()}")
    params = {**dict(parse_qsl(bundle.query)), "excludeSource": "false"}
    require(params["platform"] == device.platform, str(params))
    url = urlunsplit(bundle._replace(netloc=f"127.0.0.1:{device.port}",
                                     path=bundle.path.removesuffix(".bundle") + ".map", query=urlencode(params)))
    with urlopen(url, timeout=180) as response:
        sources = {unquote(path): body.encode() for path, body in mapped_sources(json.load(response))}

    def bundled(suffix):
        found = [body for path, body in sources.items() if path.endswith("/" + suffix)]
        require(len(found) == 1, f"Expected one bundled source for {suffix}")
        return found[0]

    modules = {}
    with tarfile.open(app / "rnbase-ui-react-0.1.0.tgz") as archive:
        for module in MODULES:
            body = bundled("node_modules/@rnbase-ui/react/dist/native/" + module)
            require(body == archive.extractfile("package/dist/native/" + module).read(),
                    f"Served and packed bytes differ for {module}")
            modules[module] = sha256(body)
    fixture = bundled("App.jsx")
    require(fixture == (app / "App.jsx").read_bytes(), "Served and staged fixtures differ")
    require(fixture == Path(__file__).with_name("App.jsx.template").read_bytes(), "Staged fixture is not the template")
    return {"packages": {name: sha256((app / f"rnbase-ui-{name}-0.1.0.tgz").read_bytes()) for name in ("react", "utils")},
            "fixtureSha256": sha256(fixture), "modules": modules}


def calls(device, name):
    return [(e["open"], e["reason"]) for e in device.events(name)]


def values(device):
    return [(e["value"], e["reason"]) for e in device.events("value")]


def latest(device):
    measured = device.events("measure")
    require(measured, "No measurements")
    return measured[-1]


def inside(point, rect):
    x, y = point
    return rect["x"] <= x <= rect["x"] + rect["width"] and rect["y"] <= y <= rect["y"] + rect["height"]


def has(device, identifier):
    return device.find(identifier) is not None


class Scenes:
    def __init__(self, device, evidence):
        self.d, self.evidence = device, Path(evidence)
        # The upstream tests click with a mouse. iOS simulators deliver touch only.
        self.pointer = "mouse" if device.android else "touch"
        self.outside = OUTSIDE[device.platform]

    def press(self, identifier):
        self.d.tap(self.d.center(identifier), self.pointer)

    def held_outside(self):
        self.d.mouse(self.outside, hold=50) if self.d.android else self.d.tap(self.outside)
        self.d.settle()

    def shot(self, name):
        self.d.screenshot(self.evidence / f"{self.d.platform}-{name}.png")

    def aligned_reopen(self, selected):
        """Press the trigger, hold until the aligned popup covers it, and release on the selected row."""
        trigger = self.d.wait_node("select-trigger")["rect"]
        # The aligned row can be narrower than the trigger, so press over its value text.
        point = (trigger["x"] + 60, trigger["y"] + trigger["height"] // 2) if self.d.android else self.d.center("select-trigger")
        before = (calls(self.d, "select-open"), values(self.d))
        if not self.d.android:
            self.d.tap(point)
            return None
        # Stay inside the 400 ms delay after which releasing on the selected row selects it.
        self.d.mouse(point, hold=150)
        row = self.d.wait_node("option-" + selected)
        require(inside(point, row["rect"]), f"Release point {point} misses {row}")
        require(values(self.d) == before[1], str(values(self.d)))
        require(calls(self.d, "select-open") == before[0] + [(True, "trigger-press")], str(calls(self.d, "select-open")))
        require(latest(self.d)["state"]["positioner"]["side"] == "none", str(latest(self.d)["state"]))
        return {"releasePoint": point, "row": row["rect"], "side": "none"}

    def popover_dismissal(self, result):
        require(has(self.d, "popover-popup") and not has(self.d, "select-popup"), str(self.d.nodes()))
        require(not any(not opened for opened, _ in calls(self.d, "popover-open")), str(calls(self.d, "popover-open")))
        self.shot(result["scene"] + "-selected")
        self.held_outside()
        require(not has(self.d, "popover-popup"), "The Popover stayed open after the outside press")
        closes = [call for call in calls(self.d, "popover-open") if not call[0]]
        require(closes == [(False, "outside-press")], str(closes))
        result.update(popover=calls(self.d, "popover-open"), select=calls(self.d, "select-open"), values=values(self.d))

    def popover_gala(self):
        result = {"scene": "popover-gala"}
        self.d.launch("popover-gala")
        require(has(self.d, "popover-popup"), "No default-open Popover")
        result["heldRelease"] = self.aligned_reopen("Gala")
        self.press("option-Fuji")
        require(values(self.d) == [("fuji", "item-press")], str(values(self.d)))
        self.popover_dismissal(result)
        return result

    def popover_reopen(self):
        result = {"scene": "popover-reopen"}
        self.d.launch("popover-reopen")
        require(not has(self.d, "popover-popup"), "Popover started open")
        self.press("popover-trigger")
        self.d.wait_node("popover-popup")
        self.press("select-trigger")
        self.press("option-Gala")
        require(values(self.d) == [("gala", "item-press")] and not has(self.d, "select-popup"), str(values(self.d)))
        result["heldRelease"] = self.aligned_reopen("Gala")
        self.press("option-Fuji")
        require(values(self.d) == [("gala", "item-press"), ("fuji", "item-press")], str(values(self.d)))
        self.popover_dismissal(result)
        return result

    def popover_drag(self):
        """Drag a modal Select's opening press outside every popup, then press outside once."""
        self.d.launch("popover-drag")
        require(has(self.d, "popover-popup"), "No default-open Popover")
        start = self.d.center("select-trigger")
        self.d.mouse(start, self.outside, hold=600)
        self.d.settle()
        opened = calls(self.d, "select-open")
        require(opened == [(True, "trigger-press"), (False, "cancel-open")], str(opened))
        require(not has(self.d, "select-popup"), "The Select stayed open")
        require(has(self.d, "popover-popup"), "The drag release closed the Popover")
        require(calls(self.d, "popover-open") == [] and values(self.d) == [], str(calls(self.d, "popover-open")))
        self.shot("popover-drag-released")
        self.press_outside()
        require(not has(self.d, "popover-popup"), "The Popover stayed open after the next outside press")
        require(calls(self.d, "popover-open") == [(False, "outside-press")], str(calls(self.d, "popover-open")))
        return {"drag": [start, list(self.outside)], "select": opened, "popover": calls(self.d, "popover-open"), "values": []}

    def popover_modal(self):
        self.d.launch("popover-modal")
        require(has(self.d, "popover-popup"), "No default-open Popover")
        self.press("select-trigger")
        self.d.wait_node("option-Two")
        self.shot("popover-modal-open")
        self.press("option-Two")
        self.d.settle()
        require(not has(self.d, "select-popup"), "The Select stayed open")
        require(has(self.d, "popover-popup"), "The modal Popover closed")
        require(values(self.d) == [("two", "item-press")], str(values(self.d)))
        require(calls(self.d, "popover-open") == [], str(calls(self.d, "popover-open")))
        return {"select": calls(self.d, "select-open"), "values": values(self.d), "popover": []}

    def apple_listed(self):
        """Whether the portalled scene still shows its list."""
        if self.d.android:
            return has(self.d, "option-Apple")
        # iOS exposes only the later overlay to accessibility here, so read the row's public ref.
        measured = latest(self.d)
        return "option-Apple" in measured["bounds"] and measured["state"]["trigger"]["open"]

    def portalled(self):
        self.d.launch("portalled")
        node = self.d.wait_node("portalled")
        self.d.settle()
        require(self.apple_listed(), "The Select list did not open")
        self.shot("portalled-open")
        self.press("portalled")
        self.d.settle()
        require(len(self.d.events("portalled-press")) == 1, "The portalled button did not receive one press")
        require(self.apple_listed(), "The Select list closed")
        require(calls(self.d, "select-open") == [], str(calls(self.d, "select-open")))
        self.shot("portalled-pressed")
        listed = latest(self.d)
        return {"portalled": node["rect"], "presses": 1, "select": [], "listOpen": True,
                "option": listed["bounds"]["option-Apple"], "optionInAccessibilityTree": has(self.d, "option-Apple")}

    def reach(self, identifier):
        """Scroll the open popup until a row is wholly inside it."""
        for _ in range(30):
            nodes = self.d.nodes()
            row, popup = self.d.find(identifier, nodes), self.d.find("select-popup", nodes)
            require(popup, "No popup to scroll")
            box = popup["rect"]
            if row and row["rect"]["y"] >= box["y"] and row["rect"]["y"] + row["rect"]["height"] <= box["y"] + box["height"] - 2:
                return row
            x = round(box["x"] + box["width"] / 2)
            low, high = round(box["y"] + box["height"] * .75), round(box["y"] + box["height"] * .25)
            if self.d.android:
                self.d.adb("shell", "input", "swipe", str(x), str(low), str(x), str(high), "500")
            else:
                self.d.agent("gesture", "pan", str(x), str(low), "0", str(high - low), "500")
            self.d.settle()
        raise AssertionError(f"Could not reach {identifier}")

    def replacement(self, scene):
        self.d.launch(scene)
        self.press("select-trigger")
        self.d.wait_node("option-a-0")
        row = self.reach("option-a-35")
        self.d.settle()
        scrolled = latest(self.d)["bounds"]
        offset = scrolled["popup"][1] - scrolled["first-option"][1]
        require(offset > 0, str(scrolled))
        self.d.tap(self.d.center("option-a-35"), self.pointer)
        require(values(self.d) == [("a-35", "item-press")], str(values(self.d)))
        self.d.wait_node("select-popup", present=False)
        marker = len(self.d.events())
        self.press("replace")
        if scene == "replace-closed":
            require(not has(self.d, "select-popup"), "Replacement opened the popup")
            self.press("select-trigger")
        self.d.wait_node("option-b-0")
        self.d.settle(2)
        nodes = self.d.nodes()
        first, positioner = self.d.find("option-b-0", nodes), self.d.find("positioner", nodes) or self.d.find("select-popup", nodes)
        measured = latest(self.d)
        bounds = measured["bounds"]
        require(measured["state"]["trigger"]["open"], str(measured["state"]))
        later = [e["y"] for e in self.d.events()[marker:] if e["event"] == "scroll"]
        require(not later or later[-1] == 0, str(later))
        require(first["rect"]["y"] >= positioner["rect"]["y"], f"{first} above {positioner}")
        # A zero offset leaves only the popup's one-point border above the first row.
        require(0 <= bounds["first-option"][1] - bounds["popup"][1] <= 2, str(bounds))
        require(not self.d.find("option-a-0", nodes), "Old options remain")
        self.shot(scene + "-reopened")
        return {"selectedRow": row["rect"], "offsetBeforeSelection": round(offset, 2), "offsetsAfterReplacement": later,
                "firstOption": first["rect"], "positioner": positioner["rect"],
                "measured": {k: bounds[k] for k in ("first-option", "popup", "positioner", "trigger")},
                "state": measured["state"], "select": calls(self.d, "select-open"), "values": values(self.d)}

    def filter_scroll(self):
        self.d.launch("filter-scroll")
        self.press("select-trigger")
        self.d.wait_node("option-c50")
        self.d.settle(2)
        offsets = [e["y"] for e in self.d.events("scroll")]
        nodes = self.d.nodes()
        bounds = latest(self.d)["bounds"]
        require(offsets and offsets[-1] > 0, str(offsets))
        listing, selected = bounds["list"], bounds["selected-option"]
        require(selected[1] >= listing[1] - .5 and selected[1] + selected[3] <= listing[1] + listing[3] + .5, str(bounds))
        visible = self.d.find("option-c50", nodes)
        require(visible and visible.get("selected", True), str(visible))
        self.shot("filter-scroll-open")
        return {"offset": offsets[-1], "list": listing, "selected": selected, "node": visible["rect"]}

    def side_right(self):
        self.d.launch("side-right")
        before = latest(self.d)["state"]["trigger"]
        require(before["popupSide"] is None, str(before))
        self.press("select-trigger")
        self.d.wait_node("option-apple")
        self.d.settle()
        opened = latest(self.d)
        require(opened["state"]["trigger"]["popupSide"] == "right", str(opened["state"]))
        trigger, popup = opened["bounds"]["trigger"], opened["bounds"]["popup"]
        require(popup[0] >= trigger[0] + trigger[2] - .5, str(opened["bounds"]))
        self.shot("side-right-open")
        self.press_outside()
        require(not has(self.d, "option-apple"), "The popup stayed open")
        closed = latest(self.d)["state"]["trigger"]
        require(closed == {"open": False, "popupSide": None}, str(closed))
        require(calls(self.d, "select-open") == [(True, "trigger-press"), (False, "outside-press")],
                str(calls(self.d, "select-open")))
        return {"before": before, "open": opened["state"]["trigger"], "bounds": {"trigger": trigger, "popup": popup},
                "closed": closed, "select": calls(self.d, "select-open")}

    def press_outside(self):
        self.d.tap(self.outside, self.pointer)
        self.d.settle()

    def side_aligned(self):
        self.d.launch("side-aligned")
        self.press("select-trigger")
        self.d.wait_node("option-apple")
        self.d.settle()
        opened = latest(self.d)
        require(opened["state"]["positioner"]["side"] == "none", str(opened["state"]))
        require(opened["state"]["trigger"]["popupSide"] == "bottom", str(opened["state"]))
        self.shot("side-aligned-open")
        return {"state": {k: opened["state"][k] for k in ("trigger", "positioner")},
                "bounds": {k: opened["bounds"][k] for k in ("trigger", "positioner")}}

    def first_selected(self):
        self.d.launch("first-selected")
        self.press("select-trigger")
        self.d.wait_node("option-opt-10")
        self.d.settle(2)
        opened = latest(self.d)
        state, bounds = opened["state"], opened["bounds"]
        require(state["option-opt-10"]["highlighted"], str(state["option-opt-10"]))
        require(state["positioner"]["side"] == "none", str(state["positioner"]))
        center = lambda r: r[1] + r[3] / 2
        gap = abs(center(bounds["option-opt-10"]) - center(bounds["trigger"]))
        require(gap <= 1, str((gap, bounds["option-opt-10"], bounds["trigger"])))
        self.shot("first-selected-open")
        return {"positioner": state["positioner"], "anchorItem": state["option-opt-10"], "centerGap": round(gap, 3),
                "bounds": {k: bounds[k] for k in ("trigger", "option-opt-10")}}

    def release_later(self):
        self.d.launch("release-later")
        self.press("select-trigger")
        row = self.d.wait_node("option-a")
        self.d.settle()
        opened = calls(self.d, "select-open")
        require(opened == [(True, "trigger-press")], str(opened))
        start = (round(row["rect"]["x"] + row["rect"]["width"] / 2), round(row["rect"]["y"] + row["rect"]["height"] / 2))
        # A later press that starts inside the popup and is released off it.
        self.d.mouse(start, (26, 90), hold=500)
        self.d.settle()
        require(has(self.d, "option-a"), "The popup closed")
        require(latest(self.d)["state"]["trigger"]["open"], str(latest(self.d)["state"]))
        require(calls(self.d, "select-open") == opened and values(self.d) == [], str(calls(self.d, "select-open")))
        return {"drag": [start, [26, 90]], "select": calls(self.d, "select-open"), "values": [], "open": True}


BOTH = ["popover-gala", "popover-reopen", "popover-modal", "portalled", "replace-closed", "replace-reset",
        "replace-stale", "filter-scroll", "side-right"]
MOUSE_ONLY = ["popover-drag", "side-aligned", "first-selected", "release-later"]


def run(scenes, name):
    if name.startswith("replace-"):
        return scenes.replacement(name)
    return getattr(scenes, name.replace("-", "_"))()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--platform", choices=("android", "ios"), required=True)
    parser.add_argument("--target", required=True, help="Emulator serial or simulator UDID")
    parser.add_argument("--port", type=int, required=True, help="Metro port")
    parser.add_argument("--metro-logs", type=Path, required=True, help="Stim client.ndjson")
    parser.add_argument("--agent-state", type=Path, required=True)
    parser.add_argument("--session", required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--app", type=Path, required=True, help="Staged app directory holding the tarballs")
    parser.add_argument("scenes", nargs="*")
    args = parser.parse_args()
    args.evidence.mkdir(parents=True, exist_ok=True)
    device = Device(args.platform, args.target, args.port, args.metro_logs, args.agent_state, args.session)
    if device.android:
        device.build_mouse(args.evidence)
    scenes = Scenes(device, args.evidence)
    report = args.evidence / f"{args.platform}.json"
    results = json.loads(report.read_text()) if report.exists() else {}
    device.launch("side-right")
    results["served"] = served(device, args.app.resolve())
    failed = []
    for name in args.scenes or BOTH + (MOUSE_ONLY if device.android else []):
        try:
            results[name] = {"status": "passed", **run(scenes, name), "inputs": device.actions}
        except (AssertionError, KeyError) as error:
            results[name] = {"status": "failed", "error": str(error)[:600], "inputs": device.actions}
            failed.append(name)
        report.write_text(json.dumps(results, indent=1) + "\n")
        print(name, results[name]["status"], results[name].get("error", ""), flush=True)
    if device.android:
        # A running app keeps logging to Metro, which is where the iOS records are read.
        device.adb("shell", "am", "force-stop", ANDROID_APP)
    sys.exit(1 if failed else 0)
