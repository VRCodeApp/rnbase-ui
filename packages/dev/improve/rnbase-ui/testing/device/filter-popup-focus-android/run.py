"""Replay FilterDropdown popup focus behaviour on an installed Android Fabric app."""
import argparse
import importlib.util
import json
import sys
from pathlib import Path

sys.dont_write_bytecode = True
here = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("select_keys", here.parent / "select-keys-android" / "run.py")
keys = importlib.util.module_from_spec(spec)
spec.loader.exec_module(keys)
require = keys.require


class Replay(keys.Replay):
    template = here / "App.jsx.template"
    modules = [
        "filter-dropdown/popup/useFilterDropdownPopup.native.js",
        "filter-dropdown/input/FilterDropdownInput.native.js",
    ]

    def command(self, name):
        self.d.tap(self.d.center(name))
        self.d.settle(2)
        events = self.new()
        require(any(e["event"] == "command" and e["name"] == name for e in events), f"No {name}: {events}")
        return events

    def hover(self, identifier):
        rect = self.d.wait_node(identifier)["rect"]
        inside = (round(rect["x"] + rect["width"] - 20), round(rect["y"] + rect["height"] - 20))
        outside = (inside[0] + 300, inside[1])
        self.d.move(outside, inside)
        self.d.settle(2)
        return self.new()

    def root_75(self):
        self.launch("pointer-entry", 3)
        before = self.command("go-outside")
        self.expect_focus("outside")
        hovered = self.hover("parent-popup")
        self.expect_focus("parent-editor")
        again = self.command("go-outside")
        self.expect_focus("outside")
        asked = self.command("focus-popup")
        self.expect_focus("parent-editor")
        return {"outside": before, "hover": hovered, "again": again, "popupFocus": asked,
                "focus": "parent-editor"}

    def nested(self, scene):
        self.launch(scene, 3)
        parent = self.command("go-parent")
        self.expect_focus("parent-editor")
        hovered = self.hover("child-popup")
        self.expect_focus("child-editor")
        return {"parent": parent, "hover": hovered, "focus": "child-editor"}

    def root_105(self):
        return self.nested("nested-portal")

    def root_133(self):
        return self.nested("nested-inline")


CASES = ["root_75", "root_105", "root_133"]

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("target", "session"):
        parser.add_argument("--" + flag, required=True)
    for flag in ("agent-state", "evidence", "app", "work"):
        parser.add_argument("--" + flag, type=Path, required=True)
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--host", choices=("pointer",), default="pointer")
    parser.add_argument("cases", nargs="*", choices=[[], *CASES])
    args = parser.parse_args()
    args.evidence.mkdir(parents=True, exist_ok=True)
    replay, report, failed = Replay(args), {}, False
    replay.d.build_mouse(args.work)
    for name in args.cases or CASES:
        try:
            report[name] = {"status": "passed", **getattr(replay, name)()}
        except AssertionError as error:
            report[name], failed = {"status": "failed", "error": str(error)}, True
        if "served" not in report:
            report["served"] = replay.served()
        (args.evidence / f"{args.host}.json").write_text(json.dumps(report, indent=1) + "\n")
        print(name, report[name]["status"], report[name].get("error", "")[:600], flush=True)
    raise SystemExit(failed)
