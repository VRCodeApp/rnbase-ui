"""Replay Combobox and Autocomplete autofill cases through the Android Autofill Framework."""
import argparse
import json
import subprocess
import sys
import time
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "upstream-e2e"))
from replay import Replay, require

APP = "com.rnbaseui.hoveraudit"
PROVIDER = "org.rnbaseui.audit.comboboxfill"
CA = {"country": "Canada", "code": "CA"}

# fill: text offered by the provider. focus: how the editor requests suggestions.
# value: expected final onValueChange payload (or None for no call).
# options: option identifiers and selected states once the list is open.
SCENES = {
    "open-stays": dict(fill="apple", focus="tap", value="apple", open=True, options={"apple": True, "banana": False, "cherry": False}),
    "object-value": dict(fill="CA", focus="tap", value=CA, open=True, options={"US": False, "CA": True}),
    "object-label": dict(fill="Canada", focus="tap", value=CA, open=True, options={"US": False, "CA": True}),
    "rendered-case": dict(fill="canada", value="CA", options={"US": False, "CA": True}),
    "serialized-first": dict(fill="US", value="US", options={"CA": False, "US": True}),
    "empty-label": dict(fill="Canada", value="CA", options={"US": False, "CA": True}),
    "items-rendered": dict(fill="Canada", value="CA", options={"US": False, "CA": True}),
    "no-force-mount": dict(fill="CA", value="CA", options={"US": False, "CA": True}, unmounted=True),
    "field-dirty": dict(fill="CA", value="CA", dirty=True),
    "replacement": dict(fill="B", value=None, initial="b", editor="B", options={"a": False, "b": True, "c": False}, unmounted=True),
    "multiple": dict(fill="apple", value=None, ignored=True),
    "unmatched": dict(fill="orange", value=None, ignored=True),
    "derived-value": dict(fill="2", value=2, editor="Bob"),
    "derived-label": dict(fill="Bob", value=2, editor="Bob"),
}
for lock in ("readOnly", "disabled", "unlocked"):
    for name, fill in ((f"combo-{lock}-field", "b"), (f"combo-{lock}-plain", "b"), (f"auto-{lock}", "beta")):
        SCENES[name] = dict(fill=fill, focus="anchor", lock=lock, value=fill if lock == "unlocked" else None)
    for place in ("field", "plain"):
        SCENES[f"number-{lock}-{place}"] = dict(fill="42", focus="anchor", lock=lock, number=True,
                                                value=42 if lock == "unlocked" else None)
OTP_FILL = "12a34b56"
OTP = {
    "otp-complete": dict(fill=OTP_FILL, focus="tap", value="123456"),
    "otp-normalize": dict(fill="ab-12 cd!", focus="tap", value="AB12CD"),
}
for lock in ("readOnly", "disabled", "unlocked"):
    for place in ("field", "plain"):
        OTP[f"otp-{lock}-{place}"] = dict(fill=OTP_FILL, focus="anchor", lock=lock,
                                          value="123456" if lock == "unlocked" else None)
SCENES.update({name: dict(spec, otp=True) for name, spec in OTP.items()})


class AutofillReplay(Replay):
    def adb(self, *args):
        return subprocess.check_output(["adb", "-s", self.args.serial, *args], text=True, timeout=30)

    def device(self, *args):
        reply = subprocess.run(["agent-device", *args, "--platform", "android", "--serial", self.args.serial,
                                "--session", self.args.session, "--json"], cwd=self.app, capture_output=True,
                               env=self.env, text=True, timeout=125)
        require(reply.returncode == 0, f"{args}: {reply.stdout} {reply.stderr}")
        return json.loads(reply.stdout)["data"]

    def events(self, pid):
        lines = self.adb("logcat", "-d", "--pid=" + pid, "-s", "ReactNativeJS:I").splitlines()
        return [json.loads(line.split("AUTOFILL_SAMPLE ", 1)[1]) for line in lines if "AUTOFILL_SAMPLE " in line]

    def app_nodes(self):
        return [{k: n[k] for k in ("identifier", "label", "text", "selected", "editable", "enabled", "hintShowing") if k in n}
                for n in self.device("snapshot")["nodes"] if n.get("bundleId") == APP]

    def picker(self, value):
        deadline = time.monotonic() + 40
        while time.monotonic() < deadline:
            nodes = self.device("snapshot")["nodes"]
            rows = [n for n in nodes if n.get("bundleId") == PROVIDER and n.get("label") == "RN fixture fill " + value]
            if len(rows) == 1 and any(n.get("identifier") == "android:id/autofill_dataset_picker" for n in nodes):
                return rows[0]
            time.sleep(.2)
        raise AssertionError(f"No system picker with the fixture dataset {value!r}")

    @staticmethod
    def find(nodes, identifier):
        return next((n for n in nodes if n.get("identifier") == identifier), None)

    @classmethod
    def editor(cls, nodes, identifier="target"):
        node = cls.find(nodes, identifier)
        require(node is not None, f"No {identifier}: {nodes}")
        return "" if node.get("hintShowing") else node.get("text") or node.get("label") or ""

    @staticmethod
    def texts(nodes):
        return [n.get("text") or n.get("label") for n in nodes if n.get("text") or n.get("label")]

    def options(self, nodes):
        return {n["identifier"].removeprefix("option-"): bool(n.get("selected"))
                for n in nodes if n.get("identifier", "").startswith("option-")}

    def launch(self, scene):
        self.adb("shell", "am", "force-stop", APP)
        self.device("open", APP, "--activity", ".MainActivity", "--metro-host", "10.0.2.2",
                    "--metro-port", str(self.port), "--no-test-ime", "--foreground")
        self.device("wait", "id=scene-" + scene, "90000")
        marker = f"start-{scene}-{time.monotonic_ns()}"
        self.adb("shell", "log", "-t", "RnFillStart", marker)
        self.device("press", "id=scene-" + scene)
        self.device("wait", "id=target", "30000")
        return marker, self.adb("shell", "pidof", APP).strip()

    def fill(self, scene, spec, marker, pid):
        focus = spec.get("focus", "tab")
        if focus == "tab":
            self.adb("shell", "input", "keyboard", "keyevent", "KEYCODE_TAB")
        else:
            self.device("press", "id=" + ("anchor" if focus == "anchor" else "target"))
        row = self.picker(spec["fill"])
        log = self.adb("logcat", "-d", "-s", "RnFillStart:I", "RnFixtureFill:I").split(marker)[-1]
        offers = [line.split("RnFixtureFill: ", 1)[1] for line in log.splitlines() if "RnFixtureFill: " in line]
        require("eventType=0 datasetId=" not in self.adb("shell", "dumpsys", "autofill"), "Stale dataset selection")
        before = self.events(pid)
        require(not any(e["event"] in ("value", "input", "validate", "anchor", "rejected", "complete") for e in before),
                str(before))
        rect = row["rect"]
        self.adb("shell", "input", "tap", str(int(rect["x"] + rect["width"] / 2)), str(int(rect["y"] + rect["height"] / 2)))
        # FillEventHistory.Event.TYPE_DATASET_SELECTED is 0.
        deadline = time.monotonic() + 10
        while "eventType=0 datasetId=" not in self.adb("shell", "dumpsys", "autofill"):
            require(time.monotonic() < deadline, "Android did not record a dataset selection")
            time.sleep(.15)
        time.sleep(1.5)
        return offers, before

    def slots(self, nodes):
        return [self.editor(nodes, "target" if index == 0 else f"slot{index}") for index in range(6)]

    @staticmethod
    def invalid_slots(events):
        latest = {e["index"]: e["ariaInvalid"] for e in events if e["event"] == "invalid"}
        return [latest.get(index, "unrendered") for index in range(6)]

    def check_otp(self, scene, spec, initial, before, pid):
        events = self.events(pid)
        after = events[len(before):]
        calls = {name: [(e["value"], e["reason"]) for e in after if e["event"] == name]
                 for name in ("value", "rejected", "complete")}
        reason = "input-change"
        filled = spec.get("lock") in (None, "unlocked")
        # Callbacks come first: a dropped fill leaves the system picker covering the editors.
        if filled:
            require(calls["value"] == [(spec["value"], reason)], f"Value calls: {calls}")
            require(calls["complete"] == [(spec["value"], reason)], f"Complete calls: {calls}")
            require(calls["rejected"] == [(spec["fill"], reason)], f"Invalid calls: {calls}")
        nodes = self.app_nodes()
        focus = [e["index"] for e in after if e["event"] == "slot-focus"]
        result = {"callbacks": [e for e in events if e["event"] not in ("ready", "invalid")],
                  "slots": self.slots(nodes), "focus": focus, "visible": self.texts(nodes),
                  "ariaInvalid": {"beforeFill": self.invalid_slots(before), "afterFill": self.invalid_slots(events)}}
        require(self.slots(initial) == [""] * 6, f"Initial slots: {self.slots(initial)}")
        lock = spec.get("lock")
        if lock:
            require([e["value"] for e in after if e["event"] == "anchor"] == [spec["fill"]], str(after))
            if lock != "unlocked":
                # A read-only slot under a Form error is invalid. A disabled one is not marked.
                expected = [True if lock == "readOnly" and scene.endswith("-field") else None] * 6
                require(self.invalid_slots(before) == expected, f"Invalid before the fill: {self.invalid_slots(before)}")
                if scene.endswith("-field"):
                    require("test" in self.texts(initial), f"No error before the fill: {initial}")
                    require("test" in result["visible"], f"The error did not stay: {result['visible']}")
                require(self.invalid_slots(events) == expected, f"Invalid after the fill: {self.invalid_slots(events)}")
                require(result["slots"] == [""] * 6, f"Slots: {result['slots']}")
                require(calls == {"value": [], "rejected": [], "complete": []}, f"Calls: {calls}")
                return result
        require(result["slots"] == list(spec["value"]), f"Slots: {result['slots']}")
        if not lock:
            require(focus and focus[-1] == 5, f"Focus: {focus}")
        return result

    def check(self, scene, spec, initial, before, pid):
        if spec.get("otp"):
            return self.check_otp(scene, spec, initial, before, pid)
        events = self.events(pid)
        after = events[len(before):]
        nodes = self.app_nodes()
        result = {"callbacks": [e for e in events if e["event"] != "ready"],
                  "visible": self.texts(nodes), "editor": self.editor(nodes)}
        values = [e for e in after if e["event"] == "value"]
        mounted = any(e["event"] == "list-mounted" for e in events)
        lock = spec.get("lock")
        if spec.get("number"):
            require(self.editor(initial) == "1", str(initial))
            require([e["value"] for e in after if e["event"] == "anchor"] == [spec["fill"]], str(after))
            invalid = [e["ariaInvalid"] for e in events if e["event"] == "invalid"]
            first = [e["ariaInvalid"] for e in before if e["event"] == "invalid"]
            result["ariaInvalid"] = {"beforeFill": first[-1], "afterFill": invalid[-1]}
            # The Field error and invalid state come first, so a control can fail them on their own.
            if scene.endswith("-field"):
                require("test" in self.texts(initial), f"No error before the fill: {initial}")
                if lock != "unlocked":
                    # A disabled control is not marked invalid.
                    expected = True if lock == "readOnly" else None
                    require(first[-1] == expected, f"Invalid state before the fill: {first}")
                    require("test" in result["visible"], f"The error did not stay: {result['visible']}")
                    require(invalid[-1] == expected, f"Invalid state after the fill: {invalid}")
            if lock == "unlocked":
                require([(e["value"], e["reason"]) for e in values] == [(spec["value"], "none")], str(after))
                require(result["editor"] == spec["fill"], str(result))
            else:
                require(not values, f"Value calls: {values}")
                require(result["editor"] == "1", f"Editor: {result['editor']}")
            return result
        if lock:
            require(self.editor(nodes, "anchor") == spec["fill"], f"The dataset never reached the anchor: {nodes}")
            require([e["value"] for e in after if e["event"] == "anchor"] == [spec["fill"]], str(after))
            inputs = [e for e in after if e["event"] == "input"]
            if lock == "unlocked":
                require([(e["value"], e["reason"]) for e in values] == [(spec["fill"], "none")], str(after))
                require(result["editor"] == spec["fill"], str(result))
            else:
                require(not values and not inputs, str(after))
                require(result["editor"] == "", str(result))
                if scene.startswith("combo"):
                    require("Selected: none" in result["visible"], str(result))
            if scene.endswith("-field"):
                require("server error" in self.texts(initial), str(initial))
                if lock != "unlocked":
                    require("server error" in result["visible"], str(result))
            return result
        if spec["value"] is None:
            require(not values, str(values))
        else:
            require(values and values[-1]["value"] == spec["value"] and values[-1]["reason"] == "none", str(values))
            require(len(values) == 1, str(values))
        if "editor" in spec:
            require(result["editor"] == spec["editor"], str(result))
        if spec.get("ignored"):
            require(self.find(nodes, "list") is None, str(nodes))
        if spec.get("open"):
            require(self.find(initial, "list") is not None and self.find(nodes, "list") is not None, str(nodes))
            require(not any(e["event"] == "open" and not e["open"] for e in events), str(events))
        elif spec.get("options") or spec.get("dirty"):
            require(self.find(nodes, "list") is None, str(nodes))
            require(not any(e["event"] == "open" for e in events), str(events))
        if spec.get("unmounted"):
            require(not mounted, f"The list mounted before opening: {events}")
        if spec.get("dirty"):
            require("Clean" in self.texts(initial) and "Dirty" in result["visible"], str(result))
            validated = [e["value"] for e in after if e["event"] == "validate"]
            require(validated and validated[-1] == "CA", str(after))
        if spec.get("options"):
            if not spec.get("open"):
                self.device("press", "id=target")
                self.device("wait", "id=list", "20000")
                self.device("wait", "stable")
                nodes = self.app_nodes()
            result["options"] = self.options(nodes)
            require(result["options"] == spec["options"], str(result["options"]))
        return result

    def scene(self, scene):
        spec = SCENES[scene]
        marker, pid = self.launch(scene)
        initial = self.app_nodes()
        if "initial" in spec:
            require(self.editor(initial) == spec["initial"], str(initial))
        offers, before = self.fill(scene, spec, marker, pid)
        entry = {"provider": offers, "initial": self.texts(initial)}
        self.report["cases"][scene] = entry
        try:
            entry.update(self.check(scene, spec, initial, before, pid))
            entry["status"] = "passed"
        except AssertionError as error:
            entry["status"], entry["failure"] = "failed", str(error)[:1500]
        self.save()
        if "metro" not in self.report:
            self.verify_bundle(next(e for e in before if e["event"] == "ready"),
                               ["combobox/input/ComboboxInput.native.js", "combobox/root/AriaCombobox.native.js",
                                "combobox/input/nativeComboboxInputProps.native.js",
                                "autocomplete/root/AutocompleteRoot.native.js",
                                "number-field/input/NumberFieldInput.native.js",
                                "otp-field/input/OTPFieldInput.native.js", "otp-field/root/OTPFieldRoot.native.js"],
                               platform="android", metro_host="10.0.2.2")
        print(scene, entry["status"], entry.get("failure", "")[:600], flush=True)
        return entry["status"] == "passed"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("app", "metro", "evidence"):
        parser.add_argument("--" + flag, type=Path, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--session", default="rn-combobox-fill")
    parser.add_argument("scenes", nargs="*")
    args = parser.parse_args()
    runner = AutofillReplay(args)
    require(runner.adb("shell", "settings", "get", "secure", "autofill_service").strip()
            == PROVIDER + "/.FixtureService", "Select the fixture provider on the test emulator")
    results = [runner.scene(scene) for scene in args.scenes or SCENES]
    sys.exit(0 if all(results) else 1)
