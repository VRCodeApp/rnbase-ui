"""Measure accessibility exposure and row activation from public packed choices on iOS."""

import argparse
import json
from pathlib import Path
import subprocess
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "upstream-e2e"))
from replay import Replay, identified, label, require


MODES = ("flat", "two-popups", "outer-only", "inner-only", "grouped", "submenu", "siblings", "modal", "standalone")
HOSTS = ("outside", "checkbox", "outer", "inner", "main-a", "main-b", "submenu-trigger",
         "submenu-popup", "sub-a", "sub-b", "front-popup", "front-a", "front-b",
         "public-a", "public-b", "stock-a", "stock-b", "selected-button",
         "menu-popup", "menu-checkbox", "radio-a", "radio-b", "named-inner")
MODULES = ("@exports/menu/index.js", "@exports/radio/index.js", "@exports/radio-group/index.js",
           "menu/popup/MenuPopup.native.js", "menu/radio-item/MenuRadioItem.native.js",
           "menu/portal/MenuPortal.native.js", "utils/popups/portal/NativePortalHost.native.js",
           "radio/root/RadioRoot.native.js", "rn-host.native.js")


class AccessibilityReplay(Replay):
    def read(self):
        self.device("press", "id=read")
        snapshot = self.device("snapshot")
        return json.loads(label(identified(snapshot, "receipt")))

    def snapshot(self, name, *flags):
        snapshot = self.device("snapshot", *flags)
        data = {"truncated": snapshot.get("truncated"), "elements": {}}
        for name_or_id in HOSTS:
            element = identified(snapshot, name_or_id)
            if element:
                data["elements"][name_or_id] = {field: element[field] for field in
                    ("label", "role", "type", "value", "checked", "enabled", "hittable", "selected", "rect", "actions")
                    if field in element}
        (self.dir / f"{name}.snapshot.json").write_text(json.dumps(snapshot, indent=2) + "\n")
        return data

    def checkpoint(self, name, read_private=False):
        data = self.snapshot(name, "--raw")
        if read_private:
            data["privateAX"] = self.snapshot(f"{name}-private", "--actions")
        return data

    def selector(self, target):
        command = ["agent-device", "press", f"id={target}", "--platform", "ios", "--udid",
                   self.args.udid, "--session", self.args.session, "--json"]
        result = subprocess.run(command, env=self.env, capture_output=True, text=True, timeout=100)
        data = json.loads(result.stdout)
        with (self.dir / "actions.ndjson").open("a") as log:
            print(json.dumps({"command": command, "stdout": result.stdout, "stderr": result.stderr}), file=log)
        if result.returncode:
            require(not data["success"], data)
            error = data["error"]
            return {"selector": error["code"], "reason": (error.get("details") or {}).get("reason")}
        return {"selector": "dispatched"}

    def tap(self, name, target, geometry=None):
        action = self.selector(target)
        if action.get("reason") == "selector_not_found" and geometry:
            self.device("screenshot", str(self.dir / f"{name}.png"))
            point = [round(geometry[axis] + geometry[size] / 2) for axis, size in (("x", "width"), ("y", "height"))]
            self.device("press", *point)
            action["geometryTap"] = point
        return {"action": action, **self.checkpoint(name)}

    def pair(self, row, mode, name, geometry=None):
        for option in ("b", "a"):
            target = f"{name}-{option}"
            row[target] = self.tap(f"{mode}-{target}", target, (geometry or {}).get(target))

    def trial(self, mode):
        self.press(f"mode-{mode}")
        reading = self.read()
        require(reading["mode"] == mode and not reading["events"], reading)
        row = self.report["cases"][mode] = {
            "geometry": reading["geometry"], "before": self.checkpoint(f"{mode}-before", read_private=True),
        }
        if mode == "standalone":
            self.pair(row, mode, "public")
            self.pair(row, mode, "stock")
            row["selected-button"] = self.tap(f"{mode}-button", "selected-button")
        elif mode in ("siblings", "modal", "submenu"):
            front = mode != "submenu"
            self.press("front-trigger" if front else "submenu-trigger")
            row["opened"] = self.checkpoint(f"{mode}-opened", read_private=True)
            if mode == "modal":
                row["underlay"] = {target: self.tap(f"{mode}-covered-{target}", target)
                                   for target in ("outside", "main-a", "main-b")}
                for target in ("front-a", "front-b"):
                    row[target] = self.tap(f"{mode}-{target}", target)
            else:
                self.pair(row, mode, "front" if front else "sub")
                if front:
                    self.pair(row, mode, "main")
            sibling_closed_by_main_press = mode == "siblings" and "front-popup" not in row["main-a"]["elements"]
            if not sibling_closed_by_main_press:
                self.press("close-front" if front else "close-submenu")
            row["closed"] = self.checkpoint(f"{mode}-closed", read_private=True)
            if mode != "siblings":
                self.pair(row, mode, "main")
        else:
            self.pair(row, mode, "main", reading["geometry"])
        row["events"] = self.read()["events"]
        self.save()
        print(mode, [name for name in row["before"]["elements"]], row["events"], flush=True)
        return reading

    def original(self):
        self.device("wait", "id=case-menu-none", 45000)
        modes = ("menu-none", "menu-flat-none", "outer-ungroup", "inner-ungroup", "inner-identifier") if self.args.control else (
            "menu-none", "menu-flat-none")
        for mode in modes:
            self.press(f"case-{mode}")
            self.press("report")
            reading = json.loads(label(identified(self.device("snapshot"), "receipt")))
            require(reading["checked"] and all(reading["connected"]), reading)
            if "metro" not in self.report:
                require(reading["renderer"] == "Fabric" and reading["hermes"], reading)
                self.report["runtime"] = {key: reading[key] for key in ("renderer", "hermes")}
                self.verify_bundle(reading, ("@exports/menu/index.js", "menu/popup/MenuPopup.native.js",
                    "menu/radio-item/MenuRadioItem.native.js", "rn-host.native.js"),
                    utils_modules=("useStableCallback.js",))
            row = {"before": self.checkpoint(f"{mode}-before", read_private=True),
                   "regularDepth20": self.snapshot(f"{mode}-depth20", "--depth", 20),
                   "connectedBefore": reading["connected"], "slots": reading["slots"]}
            if self.args.control:
                # The A indicator slot is inside its row, and B is the next
                # equally tall row in this fixture.
                slot = reading["slots"][1]
                row["activations"] = {target: self.tap(f"{mode}-{target}", target, {**slot, "y": slot["y"] + offset})
                                      for target, offset in (("radio-b", slot["height"]), ("radio-a", 0))}
                self.press("report")
                returned = json.loads(label(identified(self.device("snapshot"), "receipt")))
                row["activations"]["callbacks"] = [event[3] for event in returned["events"] if event[0] == "radio-action"]
                require(returned["checked"] and row["activations"]["callbacks"] == ["b", "a"], row)
            else:
                row["selectors"] = {target: self.selector(target) for target in ("radio-b", "radio-a")}
            self.press("clear")
            self.press("report")
            final = json.loads(label(identified(self.device("snapshot"), "receipt")))
            require(not final["checked"] and not any(final["connected"]), final)
            row.update(after=self.checkpoint(f"{mode}-after", read_private=True), connectedAfter=final["connected"])
            self.report["cases"][mode] = row
            self.save()
            print(mode, list(row["before"]["elements"]), row.get("selectors", row.get("activations", {}).get("callbacks")), flush=True)

    def run(self):
        opened = json.loads(self.args.open.read_text())["data"]
        self.report["device"] = {key: opened.get(key) for key in ("model", "osVersion", "appBundleId")}
        self.report["reactNative"] = json.loads((self.app / "node_modules/react-native/package.json").read_text())["version"]
        if self.args.original or self.args.control:
            self.original()
            return
        self.device("wait", "id=mode-flat", 45000)
        for mode in self.args.mode:
            reading = self.trial(mode)
            if "metro" not in self.report:
                require(reading["renderer"] == "Fabric" and reading["hermes"], reading)
                self.report["runtime"] = {key: reading[key] for key in ("renderer", "hermes")}
                self.verify_bundle(reading, MODULES, utils_modules=("useStableCallback.js",))
                self.save()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("app", "metro", "open", "evidence"):
        parser.add_argument("--" + key, type=Path, required=True)
    parser.add_argument("--udid", required=True)
    parser.add_argument("--session", default="menu-radio-ios")
    parser.add_argument("--mode", nargs="+", choices=MODES, default=MODES)
    parser.add_argument("--original", action="store_true")
    parser.add_argument("--control", action="store_true")
    AccessibilityReplay(parser.parse_args()).run()
