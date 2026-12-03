"""Observe physical Toolbar activation in a retained Android binary with Stim Metro."""

import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tarfile
import time
from urllib.request import urlopen

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parent / "drawer-android-selection"))
from replay import EmulatorController, field, grpc_frame, run as controller_run  # noqa: E402


APP = "com.helloworld"
SESSION = "toolbar-form-space"
APK = "54b7e3c8800101878fe3e4244c020b379be6290a8725472d5017d380e65fa2ae"
PREFERENCES = ("ReactNativeDevPrefs.xml", "com.helloworld_preferences.xml")
CONTROLS = ("submit", "plain-submit", "adjacent", "veto-click", "veto-key", "disabled", "toolbar-action")
KEYS = {"Tab": 15, "Enter": 28, "Space": 57}


def run(*command, **options):
    return subprocess.run(command, capture_output=True, text=True, timeout=90, check=True, **options).stdout


def write(path, value):
    path.write_text(json.dumps(value, indent=2) + "\n")


def digest(bytes_):
    return sha256(bytes_).hexdigest()


def map_sources(source_map):
    if "sections" in source_map:
        for section in source_map["sections"]:
            yield from map_sources(section["map"])
    else:
        yield from zip(source_map["sources"], source_map["sourcesContent"])


def packages(app, port):
    resolution = [json.loads(line) for line in (app / "resolution.ndjson").read_text().splitlines()]
    with urlopen(f"http://127.0.0.1:{port}/index.map?platform=android&dev=true&minify=false", timeout=90) as response:
        source_map = json.load(response)
    bundle = dict(map_sources(source_map))
    checked = {}
    archives = {}
    for package in ("react", "utils"):
        prefix = f"node_modules/@rnbase-ui/{package}/"
        archive = app / f"rnbase-ui-{package}-0.1.0.tgz"
        archives[package] = digest(archive.read_bytes())
        with tarfile.open(archive) as packed:
            for module in resolution:
                path = module["path"]
                if module["platform"] != "android" or not path.startswith(prefix):
                    continue
                content = packed.extractfile("package/" + path.removeprefix(prefix)).read()
                assert digest(content) == module["sha256"] and content == (app / path).read_bytes(), path
                sources = [code for name, code in bundle.items() if name.endswith("/" + path) or name == path]
                assert len(sources) == 1 and sources[0].encode() == content, path
                checked[path] = module["sha256"]
    for suffix in ("ToolbarButton.native.js", "/button/Button.native.js", "useButton.native.js",
                   "/form/Form.native.js", "useNativeFormSubmit.native.js", "rn-host.native.js",
                   "NativeHardwareKeyScope.native.js", "getDefaultFormSubmitter.js"):
        assert any(name.endswith(suffix) for name in checked), suffix
    fixture = (app / "App.jsx").read_bytes()
    sources = [code for name, code in bundle.items() if name.endswith("/App.jsx") or name == "App.jsx"]
    assert len(sources) == 1 and sources[0].encode() == fixture
    assert fixture == (HERE / "App.jsx.template").read_bytes()
    return {"source": (app / "source-commit.txt").read_text().strip(), "archives": archives,
            "fixtureSha256": digest(fixture), "bundledModules": checked}


class Replay:
    def __init__(self, args):
        self.serial = args.serial
        self.evidence = args.evidence.resolve()
        self.evidence.mkdir()
        self.app = Path.cwd()
        metro = json.loads(args.metro.read_text())
        self.port = str(metro["port"])
        self.env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
        self.android = ("adb", "-s", self.serial)
        self.endpoint = f"tcp:{self.port}"
        self.controller = EmulatorController(self.serial)
        self.pid = None
        self.results = {}

    def adb(self, *command, **options):
        return run(*self.android, *command, **options).strip()

    def shell(self, *command, **options):
        return self.adb("shell", *command, **options)

    def action(self, **row):
        with (self.evidence / "actions.ndjson").open("a") as output:
            print(json.dumps({"hostMonotonicNs": time.monotonic_ns(), **row}), file=output)

    def claim(self):
        return json.loads(run("agent-device", "device", "status", "--platform", "android", "--serial",
                              self.serial, "--json", env=self.env))["data"]["claims"]

    def agent(self, *command):
        command = tuple(map(str, command))
        process = subprocess.run(("agent-device", *command, "--platform", "android", "--serial",
                                  self.serial, "--session", SESSION, "--json"),
                                 capture_output=True, text=True, timeout=90, env=self.env)
        result = json.loads(process.stdout)
        self.action(agentCommand=command, success=result["success"], error=result.get("error"))
        assert result["success"], result
        return result["data"]

    def process(self):
        return subprocess.run((*self.android, "shell", "pidof", APP), capture_output=True, text=True,
                              timeout=10).stdout.strip()

    def state(self):
        path = self.shell("pm", "path", APP).removeprefix("package:")
        assert path.endswith("/base.apk"), path
        foreground = self.shell("dumpsys", "activity", "activities")
        prefs = {}
        for name in PREFERENCES:
            result = subprocess.run((*self.android, "exec-out", "run-as", APP, "cat", "shared_prefs/" + name),
                                    capture_output=True, timeout=10)
            assert result.returncode == 0 and b"<map" in result.stdout, name
            prefs[name] = result.stdout.decode()
        return {
            "apkSha256": self.shell("sha256sum", path).split()[0],
            "foreground": re.search(r"topResumedActivity=.*? u\d+ ([^ ]+)", foreground)[1],
            "pid": self.process(), "reverse": self.adb("reverse", "--list"), "preferences": prefs,
            "secure": {name: self.shell("settings", "get", "secure", name) for name in (
                "default_input_method", "enabled_input_methods", "selected_input_method_subtype",
                "show_ime_with_hard_keyboard", "accessibility_enabled", "enabled_accessibility_services",
            )},
        }

    def snapshot(self, name, previous=None):
        data = previous or self.agent("snapshot", "--force-full")
        write(self.evidence / f"{name}.snapshot.json", data)
        nodes = {node.get("identifier"): node for node in data["nodes"] if node.get("identifier")}
        assert all(control in nodes for control in (*CONTROLS, "name")), list(nodes)
        return data, nodes

    def events(self):
        raw = self.adb("logcat", "-d", "--pid", self.pid, "-v", "long", "-v", "monotonic", "ReactNativeJS:I", "*:S")
        (self.evidence / "react-native-js.log").write_text(raw + "\n")
        result = []
        log_seconds = None
        for line in raw.splitlines():
            header = re.match(r"^\[\s*(\d+\.\d+)\s+", line)
            if header:
                log_seconds = float(header[1])
            marker = line.find("TOOLBAR_FORM_SPACE ")
            if marker >= 0:
                event = line[marker + len("TOOLBAR_FORM_SPACE "):].strip()
                # Some RN log sinks enclose single string arguments in quotes.
                row = json.loads(event.rstrip("'"))
                result.append({"logcatMonotonicSeconds": log_seconds, **row})
        return result

    def key(self, key, phase):
        phase_id = {"down": 0, "up": 1, "press": 2}[phase]
        packet = grpc_frame(field(1, 1) + field(2, phase_id) + field(3, KEYS[key]))
        with self.controller.request("sendKey") as command:
            controller_run(*command, input_bytes=packet)
        self.action(transport="EmulatorController.sendKey", evdev=KEYS[key], key=key, phase=phase)

    def focus(self, control, trial):
        for step in range(len(CONTROLS) + 3):
            _, nodes = self.snapshot(f"{trial}-focus-{step}")
            if nodes[control].get("focused") is True:
                return True
            self.key("Tab", "press")
            # The emulator RPC acknowledges before Android commits the view focus change.
            time.sleep(0.5)
        return False

    def test_key(self, control, key="Space", hold=0.17):
        name = f"{control}-{key.lower()}" + ("-held" if hold > 0.4 else "")
        if not self.focus(control, name):
            assert control == "disabled", f"Physical Tab did not reach {control}"
            self.results[name] = {"target": control, "focusReached": False}
            return
        before = len(self.events())
        self.key(key, "down")
        try:
            time.sleep(hold)
            if hold > 0.4:
                dispatch = self.shell("dumpsys", "input")
                (self.evidence / f"{name}-before-up.input.txt").write_text(dispatch)
            down = self.events()[before:]
        finally:
            self.key(key, "up")
        self.snapshot(f"{name}-after-up")
        end = self.events()[before:]
        dispatch = self.shell("dumpsys", "input")
        (self.evidence / f"{name}-after-up.input.txt").write_text(dispatch)
        self.results[name] = {"target": control, "focusReached": True,
                              "beforeRelease": down, "afterRelease": end[len(down):]}
        print(name, [row["kind"] for row in down], [row["kind"] for row in end[len(down):]], flush=True)

    def test_touch(self, control):
        name = f"{control}-touch"
        data, nodes = self.snapshot(f"{name}-before")
        node = nodes[control]
        before = len(self.events())
        if node["enabled"]:
            self.agent("press", f'@{node["ref"]}~s{data["refsGeneration"]}', "--settle")
        else:
            rect = node["rect"]
            self.agent("press", rect["x"] + rect["width"] // 2, rect["y"] + rect["height"] // 2, "--settle")
        self.snapshot(f"{name}-after")
        self.results[name] = {"target": control, "touch": self.events()[before:]}
        print(name, [row["kind"] for row in self.results[name]["touch"]], flush=True)

    def run(self):
        claims = self.claim()
        assert not claims, claims
        original = self.state()
        write(self.evidence / "original-device.json", original)
        assert original["apkSha256"] == APK and not original["pid"], original
        assert self.endpoint not in original["reverse"], original["reverse"]
        self.adb("reverse", "--no-rebind", self.endpoint, self.endpoint)
        try:
            self.agent("open", APP, "--activity", ".MainActivity", "--foreground", "--no-test-ime",
                       "--metro-host", "127.0.0.1", "--metro-port", self.port, "--timeout", 75000)
            live_claim = self.claim()
            write(self.evidence / "live-claim.json", live_claim)
            assert len(live_claim) == 1 and live_claim[0]["owner"]["session"] == SESSION, live_claim
            self.agent("wait", "text", "Toolbar Form Space")
            self.pid = self.process()
            assert self.pid.isdigit(), self.pid
            self.snapshot("launch")
            self.agent("screenshot", self.evidence / "launch.png")
            ready, = [event for event in self.events() if event["kind"] == "ready"]
            assert ready["fabric"], ready
            (self.evidence / "input-devices.txt").write_text(self.shell("getevent", "-pl") + "\n")
            keyboard = re.search(r'(/dev/input/event\d+)\n\s*name:\s*"qwerty2"',
                                 (self.evidence / "input-devices.txt").read_text())[1]
            with (self.evidence / "kernel-key-events.txt").open("w") as log:
                trace = subprocess.Popen((*self.android, "shell", "getevent", "-lt", keyboard), stdout=log)
                try:
                    for control in CONTROLS:
                        self.test_key(control)
                        self.test_key(control, "Enter")
                        if control == "submit":
                            self.test_key(control, hold=0.75)
                    for control in CONTROLS:
                        self.test_touch(control)
                finally:
                    trace.terminate()
                    trace.wait(timeout=5)
            write(self.evidence / "events.json", self.events())
            write(self.evidence / "trials.json", self.results)
            write(self.evidence / "identity.json", {**packages(self.app, self.port), "apkSha256": APK})
        finally:
            try:
                self.close()
            finally:
                self.restore(original)

    def close(self):
        claims = self.claim()
        if not claims:
            return
        claim, = claims
        assert claim["owner"]["session"] == SESSION, claim
        assert claim["owner"]["stateDir"] == self.env["AGENT_DEVICE_STATE_DIR"], claim
        try:
            self.agent("close")
        except AssertionError as failure:
            details = failure.args[0]["error"].get("details", {})
            if details.get("reason") != "android-app-close-timeout":
                raise
            self.shell("am", "force-stop", APP)
            self.agent("close")

    def restore(self, original):
        if not self.claim():
            self.shell("am", "force-stop", APP)
            if self.endpoint in self.adb("reverse", "--list"):
                self.adb("reverse", "--remove", self.endpoint)
            for name, original_xml in original["preferences"].items():
                self.adb("shell", f"run-as {APP} sh -c 'cat > shared_prefs/{name}'", input=original_xml)
            restored = self.state()
            write(self.evidence / "restoration.json", {
                "sameFields": {key: value == restored[key] for key, value in original.items()},
                "claims": self.claim(), "apkSha256": restored["apkSha256"],
            })
            assert restored == original, restored


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    args = parser.parse_args()
    if not re.fullmatch(r"emulator-\d+", args.serial):
        parser.error("Use an exclusive retained Android emulator")
    Replay(args).run()


if __name__ == "__main__":
    main()
