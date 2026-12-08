"""Replay the NumberField paste and OTP composition and paste cases on an autolinked iPhone app."""
import argparse
import json
import os
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "upstream-e2e"))
from replay import Replay, require  # noqa: E402

BACKSPACE, KEY_V = 42, 25
MODULES = ["number-field/input/useNativeNumberFieldInput.native.js",
           "otp-field/input/OTPFieldInput.native.js", "otp-field/root/nativeOTPFocus.native.js"]
NUMERALS = {"Persian": "۱۲۳", "Arabic-Indic": "١٢٣", "fullwidth": "１２３", "Han": "一二三"}


class Collector:
    """Receives the app's ordered records."""

    def __init__(self, port):
        self.events = []
        events = self.events

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                events.append(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
                self.send_response(204)
                self.end_headers()

            def log_message(self, *args):
                pass

        class Server(ThreadingHTTPServer):
            request_queue_size = 256

        server = Server(("127.0.0.1", port), Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()


class TextReplay(Replay):
    def __init__(self, args):
        super().__init__(args)
        self.collector = Collector(8896)
        self.command = 0
        self.report["platform"] = "ios"

    # Input

    def tap(self, identifier):
        self.device("press", f"id={identifier}")
        self.steps.append({"action": "tap " + identifier})
        time.sleep(1)

    def hid(self, usage, *flags):
        subprocess.run([self.args.idb_python, str(HERE.parent / "dialog-ios-trap-tab" / "hid.py"),
                        self.args.hid_socket, self.args.udid, str(usage), *flags], check=True, timeout=60)
        self.steps.append({"action": f"HID {usage} {' '.join(flags)}".strip()})
        time.sleep(1)

    def probe(self, action, **fields):
        self.command += 1
        command, ack = self.dir / "command.json", self.dir / "ack.json"
        staged = self.dir / "command.tmp"
        staged.write_text(json.dumps({"id": self.command, "action": action, **fields}))
        staged.replace(command)
        deadline = time.monotonic() + 30
        while True:
            if ack.exists() and (reply := json.loads(ack.read_text()))["id"] == self.command:
                require(reply["ok"], f"{action} was refused: {reply}")
                return reply
            require(time.monotonic() < deadline, f"The probe did not answer {action}")
            time.sleep(.05)

    def act(self, action, **fields):
        self.probe(action, **fields)
        self.steps.append({"action": action, **fields})
        time.sleep(1.2)

    # Observation

    def calls(self, name):
        unique = {e["seq"]: e for e in self.collector.events[self.start:] if e["runtime"] == self.runtime}
        return [{k: v for k, v in unique[seq].items() if k in ("value", "reason")}
                for seq in sorted(unique) if unique[seq]["event"] == name]

    def state(self):
        reply = self.probe("observe")
        editors = reply["editors"]
        slots = [editors[name]["text"] for name in sorted(editors) if name.startswith("slot-")]
        return {"focus": reply["focus"], "slots": slots,
                "number": editors.get("number", {}).get("text"),
                "marked": sorted(n for n, e in editors.items() if e["marked"]),
                "pasteDelegates": sorted({e["pasteDelegate"] for e in editors.values() if e["pasteDelegate"]}),
                "presenterAttached": sorted({e["presenterAttached"] for e in editors.values()
                                             if e["presenterAttached"] is not None})}

    def expect(self, step, calls=None, **wanted):
        calls = calls or {}
        deadline = time.monotonic() + 20
        while True:
            state = self.state()
            actual = {key: state[key] for key in wanted}
            observed = {name: self.calls(name) for name in calls}
            if actual == wanted and observed == calls:
                self.steps.append({"step": step, **state, "calls": observed})
                return
            require(time.monotonic() < deadline,
                    f"{step}: expected {wanted} {calls}, observed {actual} {observed}")
            time.sleep(.3)

    # Cases

    def number(self):
        for label, text in NUMERALS.items():
            self.tap("reset")
            self.start_trial = len(self.calls("change"))
            self.tap("number")
            self.expect(label + " focused", focus="number", number="0")
            self.act("select-all")
            self.act("copy", text=text)
            before = self.calls("change")
            self.hid(KEY_V, "--meta")
            self.expect(label + " pasted", number=text,
                        calls={"change": [*before, {"value": 123, "reason": "input-paste"}]})

    def compose(self, *marks):
        for mark in marks:
            self.act("mark", text=mark)

    blank = ["", "", "", "", "", ""]

    def otp_174(self):
        self.tap("slot-0")
        self.compose("d", "dd", "ddd")
        self.expect("composing", calls={"change": []}, slots=["ddd", "", "", "", "", ""], marked=["slot-0"])
        self.act("unmark", editor="slot-0")
        self.expect("finished", calls={"change": [{"value": "ddd", "reason": "input-change"}]},
                    slots=["d", "d", "d", "", "", ""], focus="slot-3")

    def otp_206(self):
        self.tap("slot-0")
        self.compose("1a")
        self.expect("composing", calls={"change": [], "invalid": []}, slots=["1a", "", "", "", "", ""])
        self.act("unmark", editor="slot-0")
        self.expect("finished", calls={"invalid": [{"value": "1a", "reason": "input-change"}],
                                       "change": [{"value": "1", "reason": "input-change"}]},
                    slots=["1", "", "", "", "", ""], focus="slot-1")

    def otp_235(self):
        self.tap("slot-2")
        self.compose("a")
        self.expect("composing", calls={"change": []}, slots=["1", "2", "a", "", "", ""], focus="slot-2")
        self.hid(BACKSPACE)
        time.sleep(1)
        self.expect("Backspace", calls={"change": []}, slots=["1", "2", "", "", "", ""], focus="slot-2")

    def otp_270(self):
        self.tap("slot-0")
        self.compose("abc")
        self.expect("composing", calls={"change": []}, slots=["abc", "", "", "", "", ""])
        self.tap("lock")
        self.act("unmark", editor="slot-0")
        time.sleep(1)
        self.expect("finished", calls={"change": []}, slots=self.blank)

    otp_270_disabled = otp_270_readonly = otp_270

    def paste_code(self):
        self.act("copy", text="123456")
        self.hid(KEY_V, "--meta")
        done = [{"value": "123456", "reason": "input-paste"}]
        self.expect("pasted", calls={"change": done, "complete": done},
                    slots=["1", "2", "3", "4", "5", "6"])

    def otp_paste(self):
        self.tap("slot-0")
        self.expect("focused", focus="slot-0", pasteDelegates=["RnbaseOtpPaste"])
        self.paste_code()

    def otp_paste_autofocus(self):
        self.expect("autofocused", focus="slot-0", pasteDelegates=["RnbaseOtpPaste"])
        self.paste_code()

    # Lifecycle

    def launch(self, scene):
        subprocess.run(["xcrun", "simctl", "terminate", self.args.udid, self.args.bundle_id], capture_output=True)
        environment = {**os.environ, "SIMCTL_CHILD_DYLD_INSERT_LIBRARIES": str(self.args.probe.resolve()),
                       "SIMCTL_CHILD_RNBASE_TEXT_PROBE": str(self.dir)}
        subprocess.run(["xcrun", "simctl", "launch", self.args.udid, self.args.bundle_id,
                        "-RCT_jsLocation", f"localhost:{self.port}"], check=True, env=environment,
                       capture_output=True, timeout=90)
        self.device("open", self.args.bundle_id)
        self.device("wait", "id=scene-" + scene, "120000")
        self.device("press", "id=scene-" + scene)
        deadline = time.monotonic() + 30
        while not (ready := [e for e in self.collector.events[self.start:]
                             if e["event"] == "ready" and e["scene"] == scene]):
            require(time.monotonic() < deadline, "The scene did not report")
            time.sleep(.25)
        self.runtime = ready[-1]["runtime"]
        self.ready_record = ready[-1]
        time.sleep(1.5)

    def scene(self, name):
        self.steps, self.start, self.runtime = [], len(self.collector.events), None
        entry = self.report["cases"][name] = {"steps": self.steps}
        try:
            self.launch(name)
            getattr(self, name.replace("-", "_"))()
            entry["status"] = "passed"
        except AssertionError as error:
            entry["status"], entry["failure"] = "failed", str(error)[:900]
        entry["callbacks"] = [{k: v for k, v in e.items() if k not in ("seq", "scene", "runtime")}
                              for e in self.collector.events[self.start:]
                              if e["runtime"] == self.runtime and e["event"] in ("change", "invalid", "complete")]
        self.save()
        print(name, entry["status"], entry.get("failure", "")[:500], flush=True)
        if "metro" not in self.report and self.runtime:
            self.verify_bundle(self.ready_record, MODULES, platform="ios", metro_host=None)
            self.save()
        return entry["status"] == "passed"

    def save(self):
        (self.dir / "report.json").write_text(json.dumps(self.report, indent=2, ensure_ascii=False) + "\n")


SCENES = ["number", "otp-174", "otp-206", "otp-235", "otp-270-disabled", "otp-270-readonly",
          "otp-paste", "otp-paste-autofocus"]

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("app", "metro", "evidence", "probe"):
        parser.add_argument("--" + flag, type=Path, required=True)
    for flag in ("udid", "hid-socket", "idb-python"):
        parser.add_argument("--" + flag, required=True)
    parser.add_argument("--bundle-id", default="org.reactjs.native.example.HelloWorld")
    parser.add_argument("--session", default="rn-sonnet-combobox-text")
    parser.add_argument("scenes", nargs="*")
    args = parser.parse_args()
    runner = TextReplay(args)
    results = [runner.scene(scene) for scene in args.scenes or SCENES]
    sys.exit(0 if all(results) else 1)
