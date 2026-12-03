"""Show that independent changes to the evidence trigger the intended failures."""

import json
from pathlib import Path
import shutil
import tempfile
import unittest

from PIL import Image

from replay import dispatch_excerpt
from verify import CROP, HERE, TRACE, verify


class SelectionReceipts(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name) / "receipts"
        shutil.copytree(HERE / "retained", self.root)

    def failures(self):
        return {name for name, passed in verify(self.root)["checks"].items() if not passed}

    def image_change(self, filename, change):
        path = self.root / filename
        with Image.open(path) as raw:
            image = raw.copy()
        change(image)
        image.save(path)

    def trace_change(self, action, change):
        timing = json.loads((self.root / "actions.json").read_text())[action]
        begin = timing.get("pressuredAtMs", timing.get("beginMs"))
        end = timing.get("releasedAtMs", timing.get("endMs"))
        path = self.root / "trace.ndjson"
        events = []
        for line in path.read_text().splitlines():
            record = json.loads(line)
            if begin <= record["ts"] <= end + 250:
                changed = change(json.loads(record["msg"][len(TRACE):]))
                if changed is None:
                    continue
                record["msg"] = TRACE + json.dumps(changed)
                line = json.dumps(record)
            events.append(line)
        path.write_text("\n".join(events) + "\n")

    def test_retained_receipts(self):
        self.assertEqual(self.failures(), set())

    def test_current_replay_receipts(self):
        report = verify(HERE / "cec2d652")
        self.assertEqual({name for name, passed in report["checks"].items() if not passed}, set())

    def test_dispatch_excerpt_finds_window_after_touch_state(self):
        expected = (self.root / "drawer-handle-input-dispatch.txt").read_text()
        window, state = expected.split("\n", 1)
        dump = f"{state}  CursorStatesByDisplay: <no displays touched by cursor>\n    Windows:\n{window}\n"
        self.assertEqual(dispatch_excerpt(dump), expected)

    def test_highlight_cleared_while_contact_is_held(self):
        self.image_change("drawer-hold-during.png",
                          lambda image: image.paste("white", (47, 257, 1033, 349)))
        self.assertEqual(self.failures(), {"drawer-hold.range-retained"})

    def test_surface_did_not_receive_touch_start(self):
        self.trace_change("drawer-hold", lambda event: None if (
            event.get("scope") == "plain-surface" and event.get("phase") == "start") else event)
        self.assertEqual(self.failures(), {"drawer-hold.surface-contact"})

    def test_moved_panel_during_handle_drag(self):
        def move_top(image):
            y = 1319 - CROP[1]
            image.paste(image.getpixel((1050, y - 1)), (1050, y, 1051, y + 10))

        self.image_change("drawer-handle-during.png", move_top)
        self.assertEqual(self.failures(), {"drawer-handle.panel-stationary"})

    def test_handle_pointer_not_owned_by_popup_window(self):
        path = self.root / "drawer-handle-input-dispatch.txt"
        path.write_text(path.read_text().replace("targetFlags=FOREGROUND", "targetFlags=SPLIT"))
        self.assertEqual(self.failures(), {"drawer-handle.handle-owner"})

    def test_handle_motion_did_not_extend_visible_range(self):
        shutil.copyfile(self.root / "drawer-handle-before.png", self.root / "drawer-handle-during.png")
        self.assertEqual(self.failures(), {"drawer-handle.range-expanded"})

    def test_handle_drag_delivers_touch_to_fabric(self):
        timing = json.loads((self.root / "actions.json").read_text())["drawer-handle"]
        event = {"kind": "touch", "mode": "drawer", "scope": "content", "phase": "move"}
        self.append_trace(timing["pressuredAtMs"] + 300, event)
        self.assertEqual(self.failures(), {"drawer-handle.no-fabric-touch"})

    def test_handle_drag_arms_drawer(self):
        timing = json.loads((self.root / "actions.json").read_text())["drawer-handle"]
        self.append_trace(timing["pressuredAtMs"] + 300,
                          {"kind": "backdrop", "swiping": True, "progress": 0.1})
        self.assertEqual(self.failures(), {"drawer-handle.no-drawer-swipe"})

    def append_trace(self, timestamp, event):
        with (self.root / "trace.ndjson").open("a") as data:
            print(json.dumps({"ts": timestamp, "src": "client", "msg": TRACE + json.dumps(event)}),
                  file=data)

    def test_native_copy_only_returns_the_original_word(self):
        shutil.copyfile(self.root / "drawer-hold.clipdata", self.root / "drawer-handle.clipdata")
        self.assertEqual(self.failures(), {"drawer-handle.native-copy",
                                          "controls.matched-hold-and-handle-ranges"})

    def test_reported_copy_press_misses_toolbar(self):
        path = self.root / "copy-actions.json"
        receipts = json.loads(path.read_text())
        receipts["drawer-hold"]["response"]["data"]["y"] = 1900
        path.write_text(json.dumps(receipts))
        self.assertEqual(self.failures(), {"drawer-hold.copy-toolbar-hit"})

    def test_plain_control_changes_range(self):
        self.image_change("plain-hold-after.png",
                          lambda image: image.paste("white", (260, 300, 270, 310)))
        self.assertEqual(self.failures(), {"plain-hold.range-retained",
                                          "controls.matched-hold-and-handle-ranges"})

    def test_plain_control_different_geometry(self):
        path = self.root / "plain-snapshot.json"
        tree = json.loads(path.read_text())
        panel = next(node for node in tree["data"]["nodes"] if node.get("identifier") == "ordinary-panel")
        panel["rect"]["y"] += 10
        path.write_text(json.dumps(tree))
        self.assertEqual(self.failures(), {"controls.matched-native-hosts"})

    def test_surface_pan_never_moves_popup(self):
        def zero_popup(event):
            if event["kind"] == "popup":
                event["y"] = 0
            return event

        self.trace_change("positive-drag", zero_popup)
        self.assertEqual(self.failures(), {"controls.positive-drawer-motion"})

    def test_surface_pan_no_backdrop_progress(self):
        self.trace_change("positive-drag", lambda event: None if event["kind"] == "backdrop" else event)
        self.assertEqual(self.failures(), {"controls.positive-backdrop-swiping"})

    def test_apk_identity_drift(self):
        path = self.root / "identity.json"
        identity = json.loads(path.read_text())
        identity["apkAfter"] = "0" * 64
        path.write_text(json.dumps(identity))
        self.assertEqual(self.failures(), {"identity.fixture-apk-platform"})


if __name__ == "__main__":
    unittest.main()
