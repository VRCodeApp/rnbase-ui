"""OTPFieldInput 309 on an installed iPhone simulator app: a vetoed press must not focus the slot.

Uses this directory's App.jsx.template installed as the app's App.jsx.
"""

import argparse
import importlib.util
import sys
import time
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("keys", HERE.parent / "combobox-keys" / "run.py")
keys = importlib.util.module_from_spec(spec)
spec.loader.exec_module(keys)
keys.MODULES = ["otp-field/input/OTPFieldInput.native.js"]
require = keys.require
SCENES = ["otp-309", "otp-309-accept", "otp-309-later"]


class Replay(keys.KeysReplay):
    def slot_focuses(self):
        return [r["name"] for r in self.records("state") if r["name"].endswith("Focused") and r["value"]]

    def press(self, step, identifier, expected, hold_ms=None):
        if hold_ms is None:
            self.tap(identifier)
        else:
            self.device("longpress", f"id={identifier}", str(hold_ms))
        time.sleep(2)
        require(self.slot_focuses() == expected, f"{step}: slot focus {self.slot_focuses()}, wanted {expected}")

    def otp_309(self):
        self.press("tap", "slot0", [])
        self.press("long press", "slot0", [], 900)
        self.check_calls("both presses were vetoed", "press-in", [{"prevented": True}] * 2)
        self.check_calls("no value change", "value", [])
        # A veto stops the press, not a focus request.
        self.tap("focus-slot")
        time.sleep(2)
        require(self.slot_focuses() == ["slot0Focused"], f"The public ref did not focus: {self.slot_focuses()}")

    def otp_309_accept(self):
        self.press("tap", "slot0", ["slot0Focused"])
        self.check_calls("the press was not vetoed", "press-in", [{"prevented": False}])

    def otp_309_later(self):
        self.tap("focus-slot")
        time.sleep(2)
        self.press("tap", "slot2", ["slot0Focused"])
        self.press("long press", "slot2", ["slot0Focused"], 900)
        self.check_calls("both presses were vetoed", "press-in", [{"prevented": True}] * 2)
        require(self.state().get("slot0Focused") is True, f"Focus left the first slot: {self.state()}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--udid", required=True)
    parser.add_argument("--hid-socket", required=True)
    parser.add_argument("--idb-python", required=True)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--bundle-id", default="org.reactjs.native.example.HelloWorld")
    parser.add_argument("--session", default="otp-vetoed-press-ios")
    parser.add_argument("scenes", nargs="*")
    args = parser.parse_args()
    args.platform, args.serial = "ios", None
    replay = Replay(args)
    failed = [scene for scene in args.scenes or SCENES if not replay.scene(scene)]
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
