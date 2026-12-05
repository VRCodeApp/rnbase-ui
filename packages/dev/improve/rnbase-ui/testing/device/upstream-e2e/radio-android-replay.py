"""Replay the pinned public Radio focus loop and RadioGroup arrows on Android."""

import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tarfile
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit, urlunsplit
from urllib.request import urlopen

sys.dont_write_bytecode = True
from replay import Replay, identified, label, mapped_sources, require

RADIOS = ("one", "two", "three")
VALUES = dict(zip(RADIOS, ("fuji-apple", "gala-apple", "granny-smith-apple")))
KEYS = (
    ("Tab", "KEYCODE_TAB", "one"),
    ("ArrowRight", "KEYCODE_DPAD_RIGHT", "two"),
    ("ArrowLeft", "KEYCODE_DPAD_LEFT", "one"),
    ("ArrowLeft", "KEYCODE_DPAD_LEFT", "three"),
)
MODULES = (
    "@exports/field/index.js",
    "@exports/radio/index.js",
    "@exports/radio-group/index.js",
    "radio/root/RadioRoot.native.js",
    "radio-group/RadioGroup.native.js",
    "field/root/FieldRoot.native.js",
)
SELECTION_CASES = {
    "accepted": (788, "<RadioGroup /> › should automatically select radio upon navigation"),
    "canceled": (166, "<RadioGroup /> › prop: onValueChange › does not change state when canceled via arrow key navigation"),
    "readOnly": (None, "Read-only group arrow control"),
    "disabled": (None, "Disabled destination arrow control"),
}


class AndroidRadioReplay(Replay):
    def command(self, argv, timeout=110):
        result = subprocess.run(argv, env=self.env, capture_output=True, text=True, timeout=timeout)
        with (self.dir / "actions.ndjson").open("a") as log:
            print(json.dumps({"command": argv, "exit": result.returncode,
                              "stdout": result.stdout, "stderr": result.stderr}), file=log)
        require(result.returncode == 0, f"{argv}: {result.stdout} {result.stderr}")
        return result.stdout

    def device(self, *args):
        stdout = self.command(["agent-device", *map(str, args), "--platform", "android", "--serial",
                               self.args.serial, "--session", self.args.session, "--json"])
        return json.loads(stdout)["data"]

    def key(self, key):
        # agent-device's keyboard command has no Tab or DPAD transport.
        self.command(["adb", "-s", self.args.serial, "shell", "input", "keyboard", "keyevent", key])

    def capture(self, name, ids=RADIOS):
        snapshot = self.device("snapshot", "--timeout", 45000)
        (self.dir / f"{name}.snapshot.json").write_text(json.dumps(snapshot, indent=2) + "\n")
        radios = {key: identified(snapshot, key) for key in ids}
        require(all(radios.values()), f"{name}: missing radio host")
        trace = json.loads(label(identified(snapshot, "radio-trace")))
        require(trace["renderer"] == "Fabric", f"{name}: expected Fabric")
        focused = [node.get("identifier") for node in snapshot["nodes"]
                   if node.get("bundleId") == self.args.bundle_id and node.get("focused") is True]
        checked = [key for key, node in radios.items() if node.get("checked") is True]
        reading = {"name": name, "focused": focused, "checked": checked, "trace": trace}
        print(f"{name}: OS focus {focused}, checked {checked}, app value {trace['value']}", flush=True)
        return reading

    def selection(self, mode):
        line, title = SELECTION_CASES[mode]
        ids = ("a", "b")
        self.press(f"case-{mode}")
        initial = self.capture(f"{mode}-initial", ids)
        case = {"sourceLine": line, "initial": initial, "steps": []}
        self.report["cases"][title] = case
        self.save()
        require(initial["trace"]["mode"] == mode, f"Expected {mode} fixture")
        require(not any(id in initial["focused"] for id in ids), "Expected neutral radio focus")
        initial_hosts = initial["trace"]["hosts"]
        require(all(initial_hosts[id]["tag"] > 0 for id in ids)
                and initial_hosts["a"]["tag"] != initial_hosts["b"]["tag"], "Expected two distinct host tags")

        def check(reading, focused, selected, keys, values, focus_events, blur_events):
            trace = reading["trace"]
            state = selected is not None
            require(trace["hosts"] == initial_hosts
                    and all(row["stable"] and row["aliases"] for row in trace["hosts"].values()),
                    f"{mode}: forwarded and input refs must keep their original native hosts")
            require(trace["value"] == selected and reading["checked"] == ([selected] if state else []),
                    f"{mode}: unexpected checked state or accepted value")
            require([trace[prop] for prop in ("touched", "dirty", "filled")] == [state] * 3,
                    f"{mode}: unexpected Field state after {reading['name']}")
            if focused:
                require(reading["focused"] == [focused], f"{mode}: expected native focus on {focused}")
            events = trace["events"]
            require([(row["id"], row["key"]) for row in events if row["kind"] == "down"] == keys,
                    f"{mode}: arrows did not reach the focused radio once each")
            for kind, expected in (("focus", focus_events), ("blur", blur_events)):
                actual = [row for row in events if row["kind"] == kind]
                require([row["id"] for row in actual] == expected
                        and all(row["sameHost"] and row["target"] == initial_hosts[row["id"]]["tag"]
                                for row in actual), f"{mode}: wrong {kind} host or callback identity")
            require([(row["value"], row["key"], row["isCanceled"], row["reason"])
                     for row in events if row["kind"] == "select"]
                    == [(value, key, mode == "canceled", "none") for value, key in values],
                    f"{mode}: missing, repeated or unexpected change requests")

        check(initial, None, None, [], [], [], [])
        self.press("focus-a")
        entry = self.capture(f"{mode}-focus-a", ids)
        case["entry"] = entry
        self.save()
        check(entry, "a", None, [], [], ["a"], [])

        keys, values, focus_events, blur_events = [], [], ["a"], []
        focused = "a"
        for key, code, destination in (
            ("ArrowDown", "KEYCODE_DPAD_DOWN", "b"),
            ("ArrowUp", "KEYCODE_DPAD_UP", "a"),
        ):
            self.key(code)
            reading = self.capture(f"{mode}-{key}", ids)
            case["steps"].append({**reading, "key": key, "androidKeycode": code})
            self.save()
            keys.append((focused, key))
            if mode in ("accepted", "canceled"):
                values.append((destination, key))
            if mode != "disabled":
                blur_events.append(focused)
                focus_events.append(destination)
                focused = destination
            selected = focused if mode == "accepted" else None
            check(reading, focused, selected, keys, values, focus_events, blur_events)
        case["passed"] = True
        self.save()

    def verify_android_bundle(self, trace):
        bundle = urlsplit(trace["bundle"])
        require(bundle.hostname == self.args.metro_host and bundle.port == self.port
                and bundle.path.endswith(".bundle"), f"Expected the assigned Metro bundle, got {bundle.geturl()}")
        params = dict(parse_qsl(bundle.query))
        require(params.get("platform") == "android", "Expected the Android Metro bundle")
        params["excludeSource"] = "false"
        map_url = urlunsplit(bundle._replace(netloc=f"127.0.0.1:{self.port}",
                                            path=bundle.path.removesuffix(".bundle") + ".map",
                                            query=urlencode(params)))
        with urlopen(map_url, timeout=50) as response:
            sources = {unquote(path): body for path, body in mapped_sources(json.load(response))}
        rows = [json.loads(line) for line in (self.app / "resolution.ndjson").read_text().splitlines()]
        paths = {row["path"]: row for row in rows if row["platform"] == "android"}
        modules = {}
        with tarfile.open(self.app / "rnbase-ui-react-0.1.0.tgz") as archive:
            for suffix in MODULES:
                path = "node_modules/@rnbase-ui/react/dist/native/" + suffix
                matches = [body for name, body in sources.items() if name.endswith("/" + path)]
                require(len(matches) == 1, f"Expected one bundled source for {path}")
                digest = hashlib.sha256(matches[0].encode()).hexdigest()
                original = archive.extractfile("package/dist/native/" + suffix).read()
                require(digest == paths[path]["sha256"] == hashlib.sha256(original).hexdigest(),
                        f"Android bundle and package bytes differ for {path}")
                if suffix.startswith("@exports/"):
                    require(paths[path]["name"] == "@rnbase-ui/react/" + suffix.split("/")[1],
                            f"Expected the Android public export for {suffix}")
                modules[suffix] = digest
        fixture = [body for name, body in sources.items() if name.endswith("/App.jsx")]
        require(len(fixture) == 1 and fixture[0].encode() == (self.app / "App.jsx").read_bytes(),
                "Android bundle and staged app fixture differ")
        self.report["metro"] = {"bundle": bundle.geturl(), "sourceMap": map_url, "modules": modules,
                                "fixtureSha256": hashlib.sha256(fixture[0].encode()).hexdigest()}
        self.save()

    def run(self):
        opened = False
        try:
            relaunch = [] if self.args.no_relaunch else ["--relaunch"]
            self.device("open", self.args.bundle_id, "--activity", ".MainActivity", *relaunch,
                        "--metro-host", self.args.metro_host, "--metro-port", self.port,
                        "--foreground", "--no-test-ime", "--timeout", 90000)
            opened = True
            self.device("wait", "text", "Radio replay ready", 30000)
            initial = self.capture("initial")
            idle = self.capture("no-input-control")
            case = {"sourceLine": 169, "initial": initial, "noInputControl": idle, "steps": []}
            self.report["cases"]["Radio loops focus by default"] = case
            self.save()
            require(not initial["focused"] and not initial["trace"]["events"],
                    "Expected neutral input focus and no callbacks before Tab")
            require(initial["checked"] == ["one"] and initial["trace"]["value"] == VALUES["one"],
                    "Expected only the original default Fuji selection")

            for number, (key, code, expected) in enumerate(KEYS, 1):
                self.key(code)
                reading = self.capture(f"{number}-{key}")
                case["steps"].append({**reading, "key": key, "androidKeycode": code, "expectedFocus": expected})
                self.save()

            self.key("KEYCODE_SHIFT_LEFT")
            modifier = self.capture("unbound-modifier-control")
            case["unboundModifierControl"] = modifier
            last = case["steps"][-1]

            def focus_and_selection(reading):
                trace = reading["trace"]
                return (reading["focused"], reading["checked"], trace["value"],
                        [event for event in trace["events"] if event[0] in ("focus", "blur", "select")])

            expected = [row[2] for row in KEYS]
            focus_callbacks = [event[1] for event in last["trace"]["events"] if event[0] == "focus"]
            case["exactFocusPassed"] = (
                [step["focused"] for step in case["steps"]] == [[item] for item in expected]
                and focus_callbacks == expected
            )
            case["selectionAgrees"] = all(
                step["checked"] == [step["expectedFocus"]]
                and step["trace"]["value"] == VALUES[step["expectedFocus"]]
                for step in case["steps"]
            )
            case["negativeControlsPassed"] = (
                focus_and_selection(initial) == focus_and_selection(idle)
                and focus_and_selection(last) == focus_and_selection(modifier)
            )
            self.save()
            self.verify_android_bundle(initial["trace"])
            require(case["exactFocusPassed"], "Android input focus or app callbacks diverged from the pinned order")
            require(case["selectionAgrees"], "Checked state or app selection diverged from the expected radio")
            require(case["negativeControlsPassed"], "The no-input or unbound modifier control changed focus or selection")
            for mode in SELECTION_CASES:
                self.selection(mode)
        finally:
            if opened:
                try:
                    self.device("close")
                except (AssertionError, subprocess.TimeoutExpired) as error:
                    self.report["closeError"] = str(error)
                self.save()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--session", default="rnbase-radio-android-e2e")
    parser.add_argument("--bundle-id", default="com.helloworld")
    parser.add_argument("--metro-host", default="10.0.2.2")
    parser.add_argument("--no-relaunch", action="store_true")
    args = parser.parse_args()
    if not args.serial.startswith("emulator-"):
        parser.error("Use the serial of the assigned Android emulator")
    AndroidRadioReplay(args).run()


if __name__ == "__main__":
    main()
