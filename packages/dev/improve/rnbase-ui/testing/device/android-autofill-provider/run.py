"""Replay real Android Autofill Framework suggestions on a dedicated emulator."""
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
PROVIDER = "org.rnbaseui.audit.autofill"
NUMBER_DATASETS = {"number-fill": "7", "number-cancel": "7", "number-clear": "empty", "number-quantity": "42"}
VALUES = {"select": "b", "country": "Canada", "field": "Canada", "veto": "Canada",
          "multiple": "b", "unmatched": "unmatched",
          "combobox": "b", "combobox-list": "b", "combobox-selection": "b", "autocomplete": "beta", **NUMBER_DATASETS}


class ProviderReplay(Replay):
    def adb(self, *args):
        return subprocess.check_output(["adb", "-s", self.args.serial, *args], text=True, timeout=30)

    def device(self, *args):
        reply = subprocess.run(["agent-device", *args, "--platform", "android", "--serial", self.args.serial,
                                "--session", self.args.session, "--json"], cwd=self.app, capture_output=True,
                               env=self.env, text=True, timeout=125)
        require(reply.returncode == 0, f"{args}: {reply.stdout} {reply.stderr}")
        return json.loads(reply.stdout)["data"]

    def picker(self, value):
        deadline = time.monotonic() + 40
        while time.monotonic() < deadline:
            nodes = self.device("snapshot")["nodes"]
            rows = [n for n in nodes if n.get("bundleId") == PROVIDER and n.get("label") == "RN fixture fill " + value]
            if len(rows) == 1 and any(n.get("identifier") == "android:id/autofill_dataset_picker" for n in nodes):
                return rows[0]
            time.sleep(.2)
        raise AssertionError(f"No system picker with the fixture dataset {value!r}")

    def events(self, pid):
        lines = self.adb("logcat", "-d", "--pid=" + pid, "-s", "ReactNativeJS:I").splitlines()
        return [json.loads(line.split("AUTOFILL_SAMPLE ", 1)[1]) for line in lines if "AUTOFILL_SAMPLE " in line]

    def app_nodes(self):
        return [{k: n[k] for k in ("identifier", "label", "text", "selected", "editable", "hintShowing") if k in n}
                for n in self.device("snapshot")["nodes"] if n.get("bundleId") == APP]

    def open_scene(self, scene):
        """Launch a scene and return the log marker that precedes its fill requests."""
        self.adb("shell", "am", "force-stop", APP)
        self.device("open", APP, "--activity", ".MainActivity", "--metro-host", "10.0.2.2",
                    "--metro-port", str(self.port), "--no-test-ime", "--foreground")
        self.device("wait", "id=scene-" + scene, "90000")
        marker = f"start-{scene}-{time.monotonic_ns()}"
        self.adb("shell", "log", "-t", "RnFillStart", marker)
        self.device("press", "id=scene-" + scene)
        self.device("wait", "id=target", "30000")
        return marker

    def offers(self, marker):
        log = self.adb("logcat", "-d", "-s", "RnFillStart:I", "RnFixtureFill:I").split(marker)[-1]
        return [line.split("RnFixtureFill: ", 1)[1] for line in log.splitlines() if "RnFixtureFill: " in line]

    def multiple_result(self):
        """A multiple Select offers Android nothing to fill, so no suggestion can change it."""
        marker = self.open_scene("multiple")
        pid = self.adb("shell", "pidof", APP).strip()
        initial = self.app_nodes()
        self.adb("shell", "input", "keyboard", "keyevent", "KEYCODE_TAB")
        try:
            row = self.picker("b")["label"]
        except AssertionError:
            row = None
        if row:
            # A broken package offers the list. Accept it so the callbacks show what changes.
            self.adb("shell", "input", "keyboard", "keyevent", "KEYCODE_ENTER")
            time.sleep(4)
        callbacks = [e for e in self.events(pid) if e["event"] != "ready"]
        offers = self.offers(marker)
        require(row is None and not callbacks and not any(line.startswith("offer ") for line in offers),
                f"picked={row} offers={offers} callbacks={callbacks}")
        closed = self.app_nodes()
        require(any((n.get("text") or n.get("label")) == "Choose" for n in closed), str(closed))
        # Enter opening the list shows that Tab had reached the trigger.
        self.adb("shell", "input", "keyboard", "keyevent", "KEYCODE_ENTER")
        self.device("wait", "id=option-b", "20000")
        opened = [e for e in self.events(pid) if e["event"] != "ready"]
        require([(e["event"], e.get("open")) for e in opened] == [("open", True)], str(opened))
        item = next(n for n in self.app_nodes() if n.get("identifier") == "option-b")
        require(not item["selected"], str(item))
        ready = next(e for e in self.events(pid) if e["event"] == "ready")
        return ready, {"provider": offers, "picked": None, "callbacksAfterTab": [],
                       "initialNodes": [n for n in initial if n.get("label") or n.get("text")],
                       "openedByEnter": opened, "openedOption": item}

    def accept_dataset(self, scene):
        marker = self.open_scene(scene)
        pid = self.adb("shell", "pidof", APP).strip()
        initial = self.app_nodes()
        self.adb("shell", "input", "keyboard", "keyevent", "KEYCODE_TAB")
        value = VALUES[scene]
        row = self.picker(value)
        offers = self.offers(marker)
        is_select = scene in ("select", "country", "field", "veto", "unmatched")
        option_type = 3 if is_select else 1
        require(any(line.startswith(f"offer {value} type={option_type} ") for line in offers), str(offers))
        if is_select:
            labels = "[a, b]" if scene in ("select", "unmatched") else "[United States, Canada]"
            hint = "postalCode" if scene == "unmatched" else "addressCountry"
            require(f"hints=[{hint}] options={labels}" in offers[-1], str(offers))
        history = self.adb("shell", "dumpsys", "autofill")
        require("eventType=5 datasetId=" in history and "eventType=0 datasetId=" not in history,
                "Expected a new shown dataset with no prior selection")
        before = self.events(pid)
        require(not any(e["event"] in ("open", "input", "value") for e in before), str(before))
        with (self.dir / (scene + "-picker.png")).open("wb") as capture:
            subprocess.run(["adb", "-s", self.args.serial, "exec-out", "screencap", "-p"], stdout=capture, check=True)
        # Keep keyboard focus on the system suggestion while accepting it.
        self.adb("shell", "input", "keyboard", "keyevent", "KEYCODE_ENTER")
        # Event type 0 is FillEventHistory.Event.TYPE_DATASET_SELECTED.
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            if "eventType=0 datasetId=" in self.adb("shell", "dumpsys", "autofill"):
                break
            time.sleep(.15)
        else:
            raise AssertionError("Android did not record a dataset selection")
        return pid, initial, before, offers, row

    def number_result(self, scene, pid, initial):
        canceled = scene == "number-cancel"
        value = None if scene == "number-clear" else int(NUMBER_DATASETS[scene])
        needs_validation = canceled or scene == "number-quantity"
        deadline = time.monotonic() + 8
        while True:
            callbacks = [e for e in self.events(pid) if e["event"] != "ready"]
            values = [e for e in callbacks if e["event"] == "value"]
            validations = [e["value"] for e in callbacks if e["event"] == "validate"]
            if (values and (validations or not needs_validation)) or time.monotonic() >= deadline:
                break
            time.sleep(.15)
        require([(e["value"], e["reason"], e["canceled"]) for e in values] == [(value, "none", canceled)], str(callbacks))
        require(validations == ([value] if needs_validation else []), str(callbacks))

        def editor(nodes):
            target = next(n for n in nodes if n.get("identifier") == "target")
            require(target["editable"], str(target))
            return "" if target["hintShowing"] else target.get("text") or target.get("label") or ""

        start, end = editor(initial), editor(self.app_nodes())
        require(start == ("5" if scene == "number-clear" else ""), repr(start))
        require(end == ("" if canceled or value is None else str(value)), repr(end))
        return {"callbacks": callbacks, "initialEditor": start, "filledEditor": end}

    def choice_result(self, scene, pid, initial):
        is_combo = scene in ("combobox", "combobox-list", "combobox-selection")
        is_editor = is_combo or scene == "autocomplete"
        value = VALUES[scene]
        dropped = self.args.dropped_select and scene == "select"
        deadline = time.monotonic() + (2 if dropped else 8)
        while time.monotonic() < deadline:
            after = self.events(pid)
            if not dropped and any(e["event"] in ("input", "value") for e in after):
                if scene not in ("field", "autocomplete") or any(e["event"] == "validate" for e in after):
                    break
            time.sleep(.15)
        closed = self.app_nodes()
        require(not any(e["event"] == "open" for e in after), str(after))
        require(all(n.get("identifier") != "list" for n in closed), str(closed))
        name = "input" if is_combo else "value"
        calls = [e for e in after if e["event"] == name]
        if dropped:
            require(not calls, str(calls))
        else:
            require(len(calls) == 1 and calls[0]["reason"] == "none", str(calls))
            if is_combo:
                require([e["value"] for e in after if e["event"] == "value" and e["reason"] == "none"] == [value], str(after))
            if is_editor:
                require(calls[0]["value"] == value, str(calls))
                editor = next(n for n in closed if n.get("identifier") == "target")
                require(editor["editable"] and not editor["hintShowing"] and
                        (editor.get("text") or editor.get("label")) == value, str(editor))
            else:
                require(calls[0]["sameOption"], str(calls))
        def visible(nodes, text):
            return any((n.get("text") or n.get("label")) == text for n in nodes)
        if not is_editor:
            require(visible(closed, "Choose" if scene == "veto" or dropped else value), str(closed))
        if scene in ("field", "veto", "autocomplete"):
            validated = [e["value"] for e in after if e["event"] == "validate"]
            expected = {"field": ["CA"], "veto": [], "autocomplete": ["beta"]}[scene]
            require(validated == expected, str(validated))
        if scene in ("field", "veto"):
            require(visible(initial, "Clean") and visible(closed, "Clean" if scene == "veto" else "Dirty"), str(closed))
            if scene == "veto":
                require(visible(initial, "server error") and visible(closed, "server error"), str(closed))
        receipt = {"callbacks": [
            e for e in after if e["event"] != "ready"], "closedNodes": [n for n in closed if n.get("label") or n.get("text")]}
        if scene != "autocomplete":
            self.device("press", "id=target")
            if scene in ("combobox-list", "combobox-selection"):
                require(not any(n.get("identifier", "").startswith("option-") for n in closed), str(closed))
                self.device("wait", "id=option-b", "20000")
                options = [n for n in self.app_nodes() if n.get("identifier", "").startswith("option-")]
                expected = ["option-a", "option-b", "option-c"] if scene == "combobox-list" else ["option-a", "option-b"]
                if scene == "combobox-list" and self.args.filtered_list:
                    expected = ["option-b"]
                require([n["identifier"] for n in options] == expected, str(options))
                require([n.get("label") for n in options] == [item.removeprefix("option-") for item in expected], str(options))
                require([n["identifier"] for n in options if n.get("selected")] == ["option-b"], str(options))
                receipt["openedOptions"] = options
                opens = [e for e in self.events(pid) if e["event"] == "open"]
                require([e["open"] for e in opens] == [True], str(opens))
                receipt["opening"] = opens[0]
            elif scene == "combobox":
                self.device("wait", "stable")
                screenshot = self.dir / (scene + "-opened.png")
                with screenshot.open("wb") as capture:
                    subprocess.run(["adb", "-s", self.args.serial, "exec-out", "screencap", "-p"], stdout=capture, check=True)
                words = subprocess.check_output(["tesseract", str(screenshot), "stdout", "--psm", "11"],
                                                text=True, timeout=30).splitlines()
                indicators = [line.strip() for line in words if line.strip().lower().startswith("selected")]
                require(indicators == ["Selected " + value], str(words))
                receipt["visibleIndicators"] = indicators
            else:
                self.device("wait", "id=option-" + value, "20000")
                item = next(n for n in self.app_nodes() if n.get("identifier") == "option-" + value)
                require(item["selected"] == (scene != "veto" and not dropped), str(item))
                receipt["openedOption"] = item
        return receipt

    def unmatched_result(self, scene, pid, initial):
        time.sleep(4)
        callbacks = [e for e in self.events(pid) if e["event"] != "ready"]
        require(not callbacks, str(callbacks))
        closed = self.app_nodes()
        require(all(n.get("identifier") != "list" for n in closed), str(closed))
        for nodes in (initial, closed):
            require(any((n.get("text") or n.get("label")) == "a" for n in nodes), str(nodes))
        self.device("press", "id=target")
        self.device("wait", "id=option-a", "20000")
        options = [n for n in self.app_nodes() if n.get("identifier", "").startswith("option-")]
        require([n["identifier"] for n in options if n.get("selected")] == ["option-a"], str(options))
        require(not [e for e in self.events(pid) if e["event"] == "value"], str(self.events(pid)))
        return {"callbacksAfterPick": [], "closedNodes": [n for n in closed if n.get("label") or n.get("text")],
                "openedOptions": options}

    def scene(self, scene):
        if scene == "multiple":
            ready, result = self.multiple_result()
            self.report["cases"][scene] = result
        else:
            pid, initial, before, offers, row = self.accept_dataset(scene)
            ready = next(e for e in before if e["event"] == "ready")
            check = (self.number_result if scene in NUMBER_DATASETS
                     else self.unmatched_result if scene == "unmatched" else self.choice_result)
            self.report["cases"][scene] = {"provider": offers, "picked": row["label"], "datasetSelected": True,
                                           **check(scene, pid, initial)}
        self.save()
        if "metro" not in self.report:
            self.verify_bundle(ready,
                               ["select/utils/nativeSelect.native.js", "combobox/input/ComboboxInput.native.js", "combobox/root/AriaCombobox.native.js",
                                "autocomplete/root/AutocompleteRoot.native.js", "number-field/input/NumberFieldInput.native.js"],
                               platform="android", metro_host="10.0.2.2")
        print(scene, "passed", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("app", "metro", "evidence"):
        parser.add_argument("--" + flag, type=Path, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--session", default="rn-autofill")
    parser.add_argument("--dropped-select", action="store_true", help="Expect the Select attempt to be dropped by the control archive")
    parser.add_argument("--filtered-list", action="store_true", help="Expect the filter control archive to show only b after autofill")
    parser.add_argument("scenes", nargs="*")
    args = parser.parse_args()
    runner = ProviderReplay(args)
    require(runner.adb("shell", "settings", "get", "secure", "autofill_service").strip()
            == PROVIDER + "/.FixtureService", "Select the fixture provider on the test emulator")
    for scene in args.scenes or VALUES:
        require(scene in VALUES, f"Unknown scene {scene}")
        runner.scene(scene)
