"""Replay the two pinned Field onChange scenarios using real iOS input."""

import argparse
from pathlib import Path
import json
import sys
import time

sys.dont_write_bytecode = True
from replay import Replay, identified, label, require

ERRORS = {
    "valueMissing": "valueMissing error",
    "tooShort": "tooShort error",
    "customError": "custom error",
    "one": "error one",
    "three": "error three",
}
FIELD_EDITS = [
    ("a", "a", "tooShort"),
    ("Backspace", "", "valueMissing"),
    ("a", "a", "tooShort"),
    ("b", "ab", "tooShort"),
    ("c", "abc", None),
    ("d", "abcd", "customError"),
    ("Backspace", "abc", None),
    ("Backspace", "ab", "tooShort"),
    ("Backspace", "a", "tooShort"),
    ("Backspace", "", "valueMissing"),
]
SELECT_CHOICES = [
    ("one", "one", "one"),
    ("two", "two", None),
    ("select", None, "valueMissing"),
    ("three", "three", "three"),
    ("four", "four", None),
]
MODULES = [
    "@exports/field/index.js",
    "field/root/FieldRoot.native.js",
    "field/control/FieldControl.native.js",
    "field/error/FieldError.native.js",
    "field/validity/FieldValidity.js",
    "@exports/select/index.js",
    "select/root/SelectRoot.native.js",
    "select/trigger/SelectTrigger.native.js",
    "select/item/SelectItem.native.js",
]


def errors_on_screen(snapshot):
    messages = {label(node) for node in snapshot["nodes"]}
    return [text for text in ERRORS.values() if text in messages]


def validate_checkpoint(trace, snapshot, invalid, initial=False):
    expected_errors = [] if invalid is None else [ERRORS[invalid]]
    require(errors_on_screen(snapshot) == expected_errors, f"Expected visible errors {expected_errors}")
    valid = None if initial else invalid is None
    require(trace["state"]["valid"] is valid, f"Unexpected field state {trace['state']}")
    require(trace["validity"]["valid"] is valid, f"Unexpected validity {trace['validity']}")
    for reason in ("valueMissing", "tooShort", "customError"):
        expected = reason == invalid or (reason == "customError" and invalid in ("one", "three"))
        require(trace["validity"][reason] is expected, f"Unexpected {reason} flag")


def field_focus(trace):
    return (
        trace["state"]["focused"] is True
        and trace["hostFocus"] is True
        and trace["focusedInput"] is True
        and [event["kind"] for event in trace["events"] if event["kind"] in ("focus", "blur")]
        == ["focus"]
    )


def check_field_edits(trace, edits):
    expected_values = [value for _, value, _ in edits]
    expected_keys = [key for key, _, _ in edits]
    changes = [event for event in trace["events"] if event["kind"] == "edit"]
    keys = [event["key"] for event in trace["events"] if event["kind"] == "key"]
    require([event["text"] for event in changes] == expected_values, "Unexpected TextInput edit sequence")
    counts = [event.get("count") for event in changes]
    require(all(type(count) is int for count in counts), "TextInput event counts were not delivered")
    require(all(new > old for old, new in zip(counts, counts[1:])), "TextInput event counts did not increase")
    require(keys == expected_keys, f"Unexpected native onKeyPress sequence: {keys}")


def check_selection(trace, choices):
    values = [value for _, value, _ in choices]
    require([event["value"] for event in trace["events"] if event["kind"] == "option-touch"] == values,
            "Native option touches did not correspond to the requested options")
    require([(event["value"], event["reason"]) for event in trace["events"] if event["kind"] == "select"]
            == [(value, "item-press") for value in values], "Select did not activate the touched option")
    require([(event["value"], event["reason"]) for event in trace["events"] if event["kind"] == "open"]
            == [(state, reason) for _ in choices for state, reason in
                ((True, "trigger-press"), (False, "item-press"))], "Unexpected Select open/close sequence")


class ValidationReplay(Replay):
    def checkpoint(self, case, name, verify):
        trace_id = f"{case}-trace"
        deadline = time.monotonic() + 15
        failure = f"missing {trace_id}"
        while time.monotonic() < deadline:
            snapshot = self.device("snapshot")
            raw = label(identified(snapshot, trace_id))
            if raw:
                trace = json.loads(raw)
                try:
                    verify(trace, snapshot)
                except AssertionError as error:
                    failure = str(error)
                else:
                    (self.dir / f"{name}.snapshot.json").write_text(json.dumps(snapshot, indent=2) + "\n")
                    require(trace["renderer"] == "Fabric", "The fixture is not running on Fabric")
                    return trace, snapshot
            time.sleep(0.15)
        (self.dir / f"{name}.failed.json").write_text(json.dumps(snapshot, indent=2) + "\n")
        raise AssertionError(f"{name}: {failure}")

    def press_key(self, key):
        # XCTest interprets ASCII backspace as Delete for the focused native input.
        self.device("type", "\b" if key == "Backspace" else key)

    def field(self):
        self.press("case-field")

        def initial(trace, snapshot):
            node = identified(snapshot, "field-control")
            require(node and (node.get("value") or "") == "", "Expected an empty native input")
            require(not trace["state"]["focused"] and not trace["focusedInput"] and not trace["events"],
                    "The input started focused or already edited")
            validate_checkpoint(trace, snapshot, None, initial=True)

        trace, _ = self.checkpoint("field", "field-initial", initial)
        self.report["cases"]["field"] = {"line": 70, "initial": trace, "steps": []}
        self.verify_bundle(trace, MODULES)
        self.press("field-control")

        def focused(trace, snapshot):
            require(field_focus(trace), "The actual TextInput did not gain and retain focus")
            require(identified(snapshot, "field-control").get("focused") is True,
                    "The iOS accessibility tree does not report input focus")
            validate_checkpoint(trace, snapshot, None, initial=True)

        focused_trace, focused_snapshot = self.checkpoint("field", "field-focused", focused)
        keyboard = self.device("keyboard", "status")
        self.report["cases"]["field"]["focus"] = {
            "trace": focused_trace,
            "keyboard": keyboard,
            "nativeInput": identified(focused_snapshot, "field-control"),
        }
        self.save()

        for index, (key, value, invalid) in enumerate(FIELD_EDITS, 1):
            self.press_key(key)

            def validate(trace, snapshot):
                require(field_focus(trace), "TextInput lost focus during the edit")
                node = identified(snapshot, "field-control")
                require(node.get("focused") is True, "The iOS accessibility tree reports lost focus")
                require((node.get("value") or "") == value, f"Expected native text {value!r}")
                check_field_edits(trace, FIELD_EDITS[:index])
                validate_checkpoint(trace, snapshot, invalid)

            trace, snapshot = self.checkpoint("field", f"field-edit-{index:02}", validate)
            self.report["cases"]["field"]["steps"].append({
                "key": key, "value": value, "errors": errors_on_screen(snapshot), "trace": trace,
                "nativeInput": identified(snapshot, "field-control"),
            })
            self.save()
        print("PASS line 70: all ten focused TextInput edits and validation checkpoints", flush=True)

    def select(self):
        self.press("case-select")

        def initial(trace, snapshot):
            require(label(identified(snapshot, "select-trigger")) == "select", "Expected select placeholder")
            require(not trace["events"], "Unexpected initial Select events")
            require(not identified(snapshot, "field-control") and
                    not any(node.get("editable") and node.get("focused") for node in snapshot["nodes"]),
                    "An input is still visible or focused after navigating to Select")
            require(not identified(snapshot, "select-popup"), "Select opened before a touch")
            validate_checkpoint(trace, snapshot, None, initial=True)

        trace, _ = self.checkpoint("select", "select-initial", initial)
        self.report["cases"]["select"] = {"line": 116, "initial": trace, "steps": []}
        if self.args.case == "select":
            self.verify_bundle(trace, MODULES)
        self.save()
        for index, (option, _, invalid) in enumerate(SELECT_CHOICES, 1):
            self.press("select-trigger")
            self.device("wait", "id=select-popup", 10000)
            opened = self.device("snapshot")
            node = identified(opened, f"option-{option}")
            require(label(node) == option and node.get("hittable"), f"Missing hittable native {option} option")
            require({item.get("identifier") for item in opened["nodes"] if
                     (item.get("identifier") or "").startswith("option-")} ==
                    {f"option-{name}" for name, _, _ in SELECT_CHOICES}, "Not all five native options mounted")
            (self.dir / f"select-open-{index:02}.snapshot.json").write_text(json.dumps(opened, indent=2) + "\n")
            self.press(f"option-{option}")

            def validate(trace, snapshot):
                require(not identified(snapshot, "select-popup"), "Popup is still visible after option activation")
                require(label(identified(snapshot, "select-trigger")) == option, f"Expected trigger text {option}")
                require(not trace["focusedInput"] and
                        not any(node.get("editable") and node.get("focused") for node in snapshot["nodes"]),
                        "An unrelated TextInput has focus after selection")
                check_selection(trace, SELECT_CHOICES[:index])
                validate_checkpoint(trace, snapshot, invalid)

            trace, snapshot = self.checkpoint("select", f"select-picked-{index:02}", validate)
            self.report["cases"]["select"]["steps"].append({
                "label": option,
                "selectedOption": node,
                "trigger": identified(snapshot, "select-trigger"),
                "errors": errors_on_screen(snapshot),
                "trace": trace,
            })
            self.save()
        print("PASS line 116: five real option activations and validation checkpoints", flush=True)

    def run(self):
        opened = self.device("open", self.args.bundle_id, "--metro-host", "127.0.0.1",
                             "--metro-port", self.port, "--foreground", "--relaunch", "--timeout", 90000)
        self.report["device"] = {key: opened[key] for key in ("device_udid", "model", "osVersion", "appBundleId")}
        self.save()
        try:
            self.device("wait", "id=case-field", 30000)
            if self.args.case in ("all", "field"):
                self.field()
            if self.args.case in ("all", "select"):
                self.select()
        finally:
            self.device("close", *(["--shutdown"] if self.args.shutdown else []))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--udid", required=True)
    parser.add_argument("--bundle-id", required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--session", default="upstream-e2e-validation")
    parser.add_argument("--case", choices=("all", "field", "select"), default="all")
    parser.add_argument("--shutdown", action="store_true")
    ValidationReplay(parser.parse_args()).run()
