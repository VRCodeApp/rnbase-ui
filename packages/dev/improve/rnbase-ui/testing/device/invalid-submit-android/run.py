"""Compare invalid Form submissions with focused Views in an installed Android app."""
import argparse
import json
from pathlib import Path
import re
import subprocess
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "upstream-e2e"))
from replay import Replay, require

SCENES = ("ordered", "radios", "fieldset", "number", "second-radio", "no-error")


class FormReplay(Replay):
    def adb(self, *args):
        return subprocess.check_output(["adb", "-s", self.args.serial, *args], text=True, timeout=30)

    def device(self, *args):
        raw = subprocess.check_output(["agent-device", *args, "--platform", "android",
                                      "--serial", self.args.serial, "--session", self.args.session, "--json"],
                                     text=True, timeout=90)
        return json.loads(raw)["data"]

    def events(self):
        raw = self.adb("logcat", "-d", "--pid=" + self.pid, "-s", "ReactNativeJS:I")
        events = [json.loads(line.partition("FORM_FOCUS ")[2]) for line in raw.splitlines() if "FORM_FOCUS " in line]
        return [e for e in events if e["scene"] == self.scene]

    def capture(self, label):
        snap = self.device("snapshot")
        events = self.events()
        commit = next(e for e in reversed(events) if e["event"] == "commit")
        dump = self.adb("shell", "dumpsys", "activity", "-a", self.args.bundle_id)
        controls = {}
        for name, tag in commit["tags"].items():
            if tag is None:
                continue
            node, = [n for n in snap["nodes"] if n.get("bundleId") == self.args.bundle_id
                     and n.get("identifier") == name and n.get("visibleToUser")]
            view, = re.findall(r"(ReactEditText|ReactViewGroup)\{([0-9a-f]+) \S+ (\S+) [^\n}]*? #"
                               + format(tag, "x") + r"\b", dump)
            focused = bool(node.get("focused"))
            require(focused == (view[2][1] == "F"), f"{name}: Android focus observations disagree")
            controls[name] = {"tag": tag, "identity": view[1], "class": view[0], "focused": focused,
                              "enabled": node["enabled"], "checked": node.get("checked"), "top": node["rect"]["y"],
                              "value": node.get("value") or node.get("text") or None}
        error_nodes = set()
        errors = []
        for node in snap["nodes"]:
            if node.get("bundleId") != self.args.bundle_id or not node.get("visibleToUser"):
                continue
            if node.get("identifier") == "error" or node.get("parentIndex") in error_nodes:
                error_nodes.add(node["index"])
                message = node.get("text") or node.get("label")
                if message:
                    errors.append(message)
        actions = [{k: v for k, v in e.items() if k != "scene"} for e in events if e["event"] != "commit"]
        row = {"controls": controls, "error": errors, "actions": actions}
        self.report["cases"][self.scene][label] = row
        self.save()
        return row

    def check_focus(self, row, name):
        actual = [key for key, value in row["controls"].items() if value["focused"]]
        require(actual == ([name] if name else []), f"{self.scene}: expected {name} focus, got {actual}")

    def check_identity(self, before, after):
        for name, current in after["controls"].items():
            for prop in ("tag", "identity"):
                require(current[prop] == before["controls"][name][prop], f"{self.scene}: replaced {name}")

    def check_order(self, row, first, second):
        require(row["controls"][first]["top"] < row["controls"][second]["top"], "Unexpected window order")

    def submit(self, label):
        self.press("submit")
        return self.capture(label)

    def ordered(self, start):
        self.check_order(start, "a", "b")
        self.press("reorder")
        reordered = self.capture("reordered")
        self.check_identity(start, reordered)
        self.check_order(reordered, "b", "a")
        self.check_focus(reordered, None)
        invalid = self.submit("both-invalid")
        self.check_identity(start, invalid)
        self.check_focus(invalid, "b")
        self.press("b")
        invalid = self.submit("only-a-invalid")
        self.check_identity(start, invalid)
        require(invalid["controls"]["b"]["checked"] is True and not invalid["controls"]["a"]["checked"],
                "Expected b to be checked")
        self.check_focus(invalid, "a")
        require([e["event"] for e in invalid["actions"]] == ["submit-click"] * 2, "Invalid form submitted")

    def radio(self, start):
        require(all(not n["enabled"] for n in start["controls"].values()), "Radios must start disabled")
        self.press("enable")
        enabled = self.capture("enabled")
        self.check_identity(start, enabled)
        second = self.scene == "second-radio"
        require(enabled["controls"]["a"]["enabled"] == (not second) and enabled["controls"]["b"]["enabled"],
                "Unexpected enabled radios")
        self.check_focus(enabled, None)
        invalid = self.submit("invalid")
        self.check_identity(start, invalid)
        target = "b" if second else "a"
        self.check_focus(invalid, target)
        require(all(n["checked"] is False for n in invalid["controls"].values()), "Submit checked a radio")
        require(invalid["actions"] == [{"event": "submit-click"}], "Invalid RadioGroup allowed submission")
        if self.scene == "fieldset":
            require(invalid["error"] == ["required"], "Required feedback is missing")
        self.press(target)
        valid = self.submit("valid")
        require(valid["controls"][target]["checked"] is True and not valid["error"], "Selected radio stayed invalid")
        require([e["event"] for e in valid["actions"]] == ["submit-click", "submit-click", "submit", "values"],
                f"Expected a single valid submission, got {valid['actions']}")
        require(valid["actions"][-1]["values"] == {"test": target}, "Unexpected submitted radio value")

    def number(self, start):
        require(start["controls"]["number"]["value"] == "1", "Wrong initial editor value")
        final = self.submit("submitted")
        self.check_identity(start, final)
        has_error = self.scene == "number"
        self.check_focus(final, "number" if has_error else None)
        require(final["controls"]["number"]["value"] == "1" and final["error"] == (["server error"] if has_error else []),
                "Unexpected NumberField state")
        require([e["event"] for e in final["actions"]] == ["submit-click", "submit"], "Expected one canceled submit")

    def run(self):
        self.pid = self.adb("shell", "pidof", self.args.bundle_id).strip()
        require(self.pid.isdecimal(), "Expected a fresh launch of the installed fixture")
        self.report["systemImage"] = self.adb("shell", "getprop", "ro.build.fingerprint").strip()
        package_path, = [p.removeprefix("package:") for p in self.adb("shell", "pm", "path", self.args.bundle_id)
                         .splitlines() if p.endswith("/base.apk")]
        self.report["apkSha256"] = self.adb("shell", "sha256sum", package_path).split()[0]
        self.device("wait", "id=open-ordered", "60000")
        for scene in self.args.scene or SCENES:
            self.scene = scene
            require(not self.events(), f"Relaunch the app before rerunning {scene}")
            self.press("open-" + scene)
            self.device("wait", "id=submit")
            ready = self.events()[-1]
            require(ready["event"] == "commit" and ready["fabric"] and ready["hermes"], "Expected mounted Fabric scene")
            if "metro" not in self.report:
                self.verify_bundle(ready, ["@exports/form/index.js", "form/Form.native.js",
                                           "form/useNativeFormSubmit.native.js", "radio/root/RadioRoot.native.js",
                                           "number-field/input/NumberFieldInput.native.js",
                                           "internals/composite/list/compareNativeOrder.native.js"],
                                   platform="android", metro_host="10.0.2.2")
            self.report["cases"][scene] = {}
            start = self.capture("initial")
            self.check_focus(start, None)
            require(not start["error"] and not start["actions"], "Unexpected starting validation")
            if scene == "ordered":
                self.ordered(start)
            elif scene in ("number", "no-error"):
                self.number(start)
            else:
                self.radio(start)
            print("Passed", scene, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("app", "metro", "evidence"):
        parser.add_argument("--" + name, type=Path, required=True)
    for name in ("session", "serial", "bundle-id"):
        parser.add_argument("--" + name, required=True)
    parser.add_argument("--scene", choices=SCENES, action="append")
    FormReplay(parser.parse_args()).run()
