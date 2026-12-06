"""Check the retained Menu and Select filter editors on a running Fabric emulator."""
import argparse
import json
from pathlib import Path
import re
import subprocess
import sys
import time

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "upstream-e2e"))
from replay import Replay, require

KEYS = {"ArrowDown": "DPAD_DOWN", "ArrowUp": "DPAD_UP", "Enter": "ENTER", "End": "MOVE_END", "m": "M"}
OPTIONS = ["Alpha", "Beta", "Gamma"]


class FilterReplay(Replay):
    def adb(self, *args):
        return subprocess.check_output(["adb", "-s", self.args.serial, *args], text=True, timeout=30)

    def key(self, name):
        # Send paired Android keyboard events through the input dispatcher.
        self.adb("shell", "input", "keyboard", "keyevent", "KEYCODE_" + name)

    def events(self):
        raw = self.adb("logcat", "-d", "--pid=" + self.pid, "-s", "ReactNativeJS:I")
        entries = [json.loads(line.split("RETAINED_FILTER ", 1)[1]) for line in raw.splitlines()
                   if "RETAINED_FILTER " in line]
        return [e for e in entries if e["run"] == self.run_id]

    def snapshot(self):
        raw = subprocess.check_output(
            ["agent-device", "snapshot", "--platform", "android", "--serial", self.args.serial,
             "--session", self.args.session, "--json"], text=True, timeout=30,
        )
        all_nodes = json.loads(raw)["data"]["nodes"]
        nodes = {n["identifier"]: n for n in all_nodes
                 if n.get("identifier") and n.get("visibleToUser") and n.get("bundleId") == self.args.bundle_id}
        trigger = nodes.get("filter-trigger", {})
        editor = nodes.get("filter-editor", {})
        options = [name for name in OPTIONS if "option-" + name in nodes]
        def dp(node, dimension):
            return round(node.get("rect", {}).get(dimension, 0) / self.density)
        focused = next((n.get("identifier") or n.get("label") or n["type"] for n in all_nodes
                        if n.get("focused") and n.get("bundleId") == self.args.bundle_id), None)
        return {"focus": focused, "triggerWidth": dp(trigger, "width"), "triggerFocused": bool(trigger.get("focused")),
                "editorFocused": bool(editor.get("focused")), "editorType": editor.get("type"),
                "text": editor.get("value", editor.get("text")), "options": options,
                "highlighted": [name for name in options if dp(nodes["option-" + name], "height") == 48]}

    def focused_editor(self):
        hierarchy = self.adb("shell", "dumpsys", "activity", "-a", self.args.bundle_id)
        # View.toString() emits the Java identity, focus flag and hex View ID.
        found = re.findall(r"ReactEditText\{([0-9a-f]+) \S+ \.F\S* [^}\n]*? #([0-9a-f]+)\b", hierarchy)
        require(len(found) == 1, f"{self.run_id}: expected one focused ReactEditText, found {found}")
        identity, tag = found[0]
        return {"identity": identity, "tag": int(tag, 16)}

    def wait_for(self, read, matches, label, seconds=6):
        deadline = time.monotonic() + seconds
        while True:
            result = read()
            if matches(result):
                return result
            require(time.monotonic() < deadline, f"{self.run_id}: {label}: {result}")
            time.sleep(0.08)

    def focus_trigger(self, frame):
        for _ in range(3):
            if frame["triggerFocused"]:
                return
            previous = frame["focus"]
            self.key("TAB")
            frame = self.wait_for(self.snapshot, lambda s: s["focus"] != previous, "Tab advances focus")
        require(frame["triggerFocused"], f"{self.run_id}: Tab did not reach the trigger: {frame}")

    def scenario(self, family, key, query):
        name = f"{family}-{key}-{'prefilled' if query else 'empty'}"
        self.run_id = f"{name}-{time.time_ns()}"
        query_path = "prefilled" if query else "empty"
        self.adb("shell", "am", "start", "-W", "-a", "android.intent.action.VIEW", "-d",
                 f"rnbasee2e://retained/{family}/{query_path}/{self.run_id}", self.args.bundle_id)
        ready = self.wait_for(self.events, lambda rows: any(e["event"] == "ready" for e in rows), "start")[-1]
        require(ready["fabric"] and ready["family"] == family and ready["query"] == query, "Wrong mounted fixture")
        self.density = ready["density"]
        if "metro" not in self.report:
            self.verify_bundle(ready, ["@exports/menu/index.js", "@exports/select/index.js",
                               "menu/input/MenuInput.native.js", "select/input/SelectInput.native.js",
                               "internals/NativeHardwareKeyScope.native.js", "rn-host.native.js"],
                               platform="android", metro_host="10.0.2.2", utils_modules=["useMergedRefs.js"])
        case = self.report["cases"][name] = {"family": family, "key": key, "query": query}
        self.save()
        before = self.wait_for(self.snapshot, lambda s: s["triggerWidth"] == 180 and not s["options"], "closed trigger")
        self.focus_trigger(before)
        self.key("DPAD_DOWN")
        rows = ["Alpha"] if query else OPTIONS
        opened = self.wait_for(self.snapshot, lambda s: s["triggerWidth"] == 220 and s["editorFocused"] and
                               s["editorType"] == "android.widget.EditText" and s["text"] == query and
                               s["options"] == rows and s["highlighted"] == ["Alpha"], "keyboard opening")
        case["open"] = opened
        case["editor"] = self.focused_editor()
        self.save()
        exit_start = time.monotonic()
        self.key("ESCAPE")
        closing = self.wait_for(self.snapshot, lambda s: s["triggerWidth"] == 180 and s["editorFocused"] and
                                s["options"] == rows and s["text"] == query, "retained exit")
        case["closing"] = closing
        prior = self.wait_for(self.events, lambda es: any(e["event"] == "popup-layout" and abs(e["width"] - 212) < 1
                                                        for e in es), "native ending style")
        require(self.focused_editor() == case["editor"], "Escape replaced the focused editor")
        require([e["tag"] for e in prior if e["event"] == "editor-focus"] == [case["editor"]["tag"]],
                "Android focus and the public focus callback identify different editors")
        self.key(KEYS[key])
        # Let the native dispatch and a Fabric commit finish inside the 10-second exit animation.
        time.sleep(0.2)
        case["afterKey"] = self.snapshot()
        events = self.events()
        case["events"] = [{k: v for k, v in e.items() if k not in ("run", "bundle")} for e in events]
        self.save()
        require(case["afterKey"] == closing, f"{name}: retained editor or options changed: {case['afterKey']}")
        require(self.focused_editor() == case["editor"], "The key replaced the focused editor")
        require([e for e in events if e["event"] != "popup-layout"] == [e for e in prior if e["event"] != "popup-layout"], f"{name}: input during exit produced a callback")
        require([(e["open"], e["reason"]) for e in events if e["event"] == "open"] ==
                [(True, "list-navigation"), (False, "escape-key")], f"{name}: unexpected open requests")
        require(len([e for e in events if e["event"] == "editor-focus"]) == 1 and
                not any(e["event"] in ("activate", "editor-blur", "exit-complete") for e in events),
                f"{name}: focus or activation changed during retention")

        if key == "m" and not query:
            self.wait_for(self.events, lambda es: any(e["event"] == "exit-complete" for e in es), "animation finish", 12)
            case["observedExitMs"] = round((time.monotonic() - exit_start) * 1000)
            released = self.wait_for(self.snapshot, lambda s: not s["options"] and not s["editorFocused"], "released popup")
            self.focus_trigger(released)
            self.key("DPAD_DOWN")
            self.wait_for(self.snapshot, lambda s: s["editorFocused"] and s["highlighted"] == ["Alpha"], "reopened popup")
            case["reopenedEditor"] = self.focused_editor()
            require(case["reopenedEditor"]["identity"] != case["editor"]["identity"], "The released editor was reused")
            self.key("B")
            case["liveEdit"] = self.wait_for(self.snapshot, lambda s: s["editorFocused"] and s["text"] == "b"
                                             and s["options"] == ["Beta"], "live editor accepts b")
            later = self.events()[len(prior):]
            require(any(e["event"] == "query" and e["value"] == "b" and e["reason"] == "input-change"
                        for e in later), "Missing accepted input callback")
            require(any(e["event"] == "native-text" and e["text"] == "b" for e in later), "Missing native edit")
            case["afterRelease"] = [{k: v for k, v in e.items() if k != "run"} for e in later]
        case["passed"] = True
        self.save()
        print("Passed", name, flush=True)

    def run(self):
        self.pid = self.adb("shell", "pidof", self.args.bundle_id).strip()
        require(self.pid.isdecimal(), "Start the staged app on the emulator")
        self.run_id = "fixture"
        self.wait_for(self.events, lambda rows: any(e["event"] == "listening" for e in rows), "app listening", 60)
        for family in self.args.family or ("menu", "select"):
            for key in self.args.key or KEYS:
                for query in (("", "al") if key == "m" else ("",)):
                    if self.args.query is None or query == ("al" if self.args.query == "prefilled" else ""):
                        self.scenario(family, key, query)
        require(self.report["cases"], "No matching scenarios")
        self.report["passed"] = True
        self.save()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--family", choices=("menu", "select"), action="append")
    parser.add_argument("--key", choices=KEYS, action="append")
    parser.add_argument("--query", choices=("empty", "prefilled"))
    for name in ("app", "metro", "evidence"):
        parser.add_argument("--" + name, type=Path, required=True)
    for name in ("serial", "session", "bundle-id"):
        parser.add_argument("--" + name, required=True)
    args = parser.parse_args()
    if not args.serial.startswith("emulator-"):
        parser.error("Supply an Android emulator serial")
    FilterReplay(args).run()
