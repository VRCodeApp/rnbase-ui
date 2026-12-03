"""Capture the original Select partials on a reserved iOS Fabric host."""

import argparse
import json
from pathlib import Path
from shutil import copyfile
import subprocess
import time

from replay import PREFIX as REGISTRATION_PREFIX
from replay import Replay, nodes, require


PARTIAL_PREFIX = "[select-ios-partials] "
DOWN_ARROW = 81  # USB HID keyboard Down Arrow usage (0x51).
HID_SOCKET_CLIENT = """
import asyncio
import logging
import sys
from idb.common.types import DomainSocketAddress
from idb.grpc.client import Client

async def send():
    async with Client.build(DomainSocketAddress(sys.argv[1]), logging.getLogger('select-hid')) as client:
        target = await client.describe()
        if target.udid.lower() != sys.argv[2].lower():
            raise RuntimeError('The HID companion does not own the selected simulator')
        await client.key(int(sys.argv[3]))

asyncio.run(send())
"""


class Partials(Replay):
    def open(self):
        self.device(
            "open", self.args.bundle_id, "--metro-host", "127.0.0.1", "--metro-port", self.port,
            "--foreground", "--relaunch", "--timeout", 170000,
        )
        self.capture("initial", present=("mode-partials",))

    def mode(self, name):
        self.press("mode-partials")
        self.press(name)

    def inline_alignment(self):
        for direction in ("rtl", "ltr"):
            self.mode(direction)
            self.capture(f"{direction}-before-measure", present=("sample-inline",))
            self.press("sample-inline")
            self.device("screenshot", str(self.evidence / f"{direction}.png"))

    def unmount(self, scenarios=((True, False), (False, False), (False, True))):
        for modal, prime in scenarios:
            for strict in (False, True):
                mode = f"manual-{str(strict).lower()}-{str(modal).lower()}"
                sample = mode + ("-primed" if prime else "-touch")
                self.mode(mode)
                initial = self.capture(f"{sample}-closed", present=("manual-trigger",))
                trigger = initial["manual-trigger"]["rect"]
                self.press("prime-arrows" if prime else "manual-trigger")
                self.capture(f"{sample}-open", present=("manual-list",))
                # Use the saved center even if the open popup changes AX hit testing.
                self.device("press", round(trigger["x"] + trigger["width"] / 2),
                            round(trigger["y"] + trigger["height"] / 2), "--settle")
                snapshot = self.device("snapshot", "-i")
                (self.evidence / f"{sample}-after-second-press.json").write_text(
                    json.dumps(snapshot, indent=2) + "\n",
                )
                if not nodes(snapshot).get("mode-partials", {}).get("hittable"):
                    self.open()

    def modal_primed(self):
        self.unmount(((True, True),))

    def hardware_key(self, label):
        started = time.time_ns() // 1_000_000
        command = ["idb", "ui", "key", "--udid", self.args.udid, str(DOWN_ARROW)]
        if self.args.hid_socket:
            command = [self.args.idb_python, "-c", HID_SOCKET_CLIENT,
                       str(self.args.hid_socket), self.args.udid, str(DOWN_ARROW)]
        try:
            invocation = subprocess.run(
                command, capture_output=True, text=True, timeout=25,
            )
            result = {"status": invocation.returncode, "stderr": invocation.stderr}
        except (OSError, subprocess.TimeoutExpired) as error:
            result = {"status": None, "error": str(error)}
        result.update(started=started, finished=time.time_ns() // 1_000_000)
        (self.evidence / f"hid-{label}.json").write_text(json.dumps(result, indent=2) + "\n")
        return result["status"] == 0

    def keyboard(self):
        self.mode("hardware")
        if self.args.hid or self.args.hid_socket:
            editor = self.capture("editor-control", present=("key-control",))["key-control"]["rect"]
            self.device("press", editor["x"] + 10, editor["y"] + 12, "--settle")
            self.hardware_key("editor")
            self.device("snapshot", "-i")
            self.press("focus-trigger")
            if self.hardware_key("trigger"):
                result = self.device("snapshot", "-i")
                (self.evidence / "hardware-after-down.json").write_text(json.dumps(result, indent=2) + "\n")
                if "select-popup" in nodes(result):
                    for count, label in ((8, "nine"), (16, "twenty-five")):
                        for index in range(count):
                            require(self.hardware_key(f"{label}-{index}"), f"HID stopped at {label} {index}")
                        self.press("measure-keyboard")
                        self.capture(f"hardware-{label}", stage="manual", present=("select-popup",))
            self.open()
            self.mode("hardware")
        # JS relays establish that the same packed hosts handle the pinned keys once delivered.
        for action, stage in (("relay-open", "open"), ("relay-nine", "nine"), ("relay-25", "twenty-five")):
            self.press(action)
            self.capture(f"relay-{stage}", stage=stage, present=("select-popup",))

    def collect(self, started):
        result = subprocess.run(
            ["stim", "logs", "--source", "client", "--grep", r"\[select-(ios-partials|registration)\]", "--json"],
            cwd=self.args.app, capture_output=True, text=True, check=True, timeout=35,
        )
        trace = self.evidence / "device-client.ndjson"
        trace.write_text("".join(line + "\n" for line in result.stdout.splitlines()
                                 if json.loads(line)["ts"] >= started))
        resolutions = self.args.app / "resolution.ndjson"
        if resolutions.is_file():
            copyfile(resolutions, self.evidence / "resolution.ndjson")

    def run(self):
        started = time.time_ns() // 1_000_000
        try:
            if not self.args.attach:
                self.open()
            for scenario in self.args.scenario:
                getattr(self, scenario)()
        finally:
            try:
                self.collect(started)
            finally:
                if not self.args.keep_session:
                    self.device("close", *(["--shutdown"] if self.args.shutdown else []))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--udid", required=True)
    parser.add_argument("--bundle-id", required=True)
    parser.add_argument("--session", required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--scenario", nargs="+", choices=("inline_alignment", "unmount", "modal_primed", "keyboard"),
                        default=("inline_alignment", "unmount", "modal_primed", "keyboard"))
    parser.add_argument("--hid", action="store_true", help="Send actual simulator HID keys with idb")
    parser.add_argument("--hid-socket", type=Path, help="Use an isolated idb companion for this simulator")
    parser.add_argument("--idb-python", default="python3", help="Python interpreter with the idb client installed")
    parser.add_argument("--attach", action="store_true", help="Reuse this replay's existing session")
    parser.add_argument("--shutdown", action="store_true")
    parser.add_argument("--keep-session", action="store_true")
    Partials(parser.parse_args()).run()
