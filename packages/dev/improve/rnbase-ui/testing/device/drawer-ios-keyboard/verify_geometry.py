"""Verify packed iOS Drawer geometry and opposing controls offline."""

import argparse
from copy import deepcopy
from hashlib import sha256
import json
import math
from pathlib import Path
import re


HERE = Path(__file__).resolve().parent
FIXTURE = HERE.parents[1] / "native-conformance/drawer-ios-keyboard-geometry-fixture.jsx"


def read(path):
    return json.loads(path.read_text())


def bottom(rect):
    return rect["y"] + rect["height"]


def trailing_content(host):
    end_in_content = bottom(host["end"]) - host["rect"]["y"] + host["offset"]
    return host["contentHeight"] - end_in_content


def verify(steps):
    rows = {row["step"]: row for row in steps}
    assert len(rows) == len(steps) == 17

    def sample(name):
        return rows[name]["sample"]

    def editing_events(name):
        return [(event["kind"], event["field"]) for event in rows[name]["events"]
                if event["kind"] in {"touch", "focus", "blur"}]

    def commands(name):
        return [(event["host"], event["args"][0]) for event in rows[name]["events"]
                if event["kind"] == "command"]

    def real_keyboard(name, editor):
        data = sample(name)
        keyboard = data["keyboard"]
        return (data["focus"] == editor and keyboard is not None and keyboard["height"] > 0
                and keyboard["screenY"] + keyboard["height"] == bottom(data["viewport"])
                and {"a", "space"}.issubset(rows[name]["keyboardKeys"]))

    def physical_tap(name, rect):
        row = rows[name]
        action, x, y, *_ = row["action"]
        return (row["target"] == rect and action == "press"
                and rect["x"] < x < rect["x"] + rect["width"] and rect["y"] < y < bottom(rect)
                and editing_events(name) == [("touch", "left"), ("focus", "left")])

    def revealed(before_name, after_name, host_name, padding):
        before, after = sample(before_name), sample(after_name)
        past_host, host = (data["hosts"][host_name] for data in (before, after))
        past_field, field = (data["fields"][host_name]["rect"] for data in (before, after))
        keyboard_top = after["keyboard"]["screenY"]
        overlap = bottom(host["rect"]) - keyboard_top
        slack = math.ceil(overlap) + max(0, 8 - padding)
        distance = bottom(past_field) - keyboard_top + 8
        return (overlap > 0 and past_host["rect"] == host["rect"] and past_host["offset"] == 0
                and past_field["height"] == field["height"] == 64
                and host["contentHeight"] - past_host["contentHeight"] == slack
                and trailing_content(past_host) == padding and trailing_content(host) == padding + slack
                and host["offset"] == distance and past_field["y"] - field["y"] == distance
                and bottom(field) == keyboard_top - 8 and field["y"] >= host["rect"]["y"]
                and commands(after_name) == [(host_name, {"y": distance, "animated": False})])

    checks = {"window": all(row["sample"]["viewport"] == {"x": 0, "y": 0, "width": 390, "height": 844}
                            for row in steps)}
    for mode in ("stock", "short", "unpadded", "overflowing"):
        before_name, after_name = f"{mode}-before", f"{mode}-focus"
        before, after = sample(before_name), sample(after_name)
        checks[f"{mode}_touch_and_keyboard"] = (before["keyboard"] is None and before["focus"] is None
                                                and real_keyboard(after_name, "left")
                                                and physical_tap(after_name, before["fields"]["left"]["rect"]))
        checks[f"{mode}_unrelated_hosts_stay_put"] = all(
            before["hosts"][host] == after["hosts"][host] for host in ("outer", "right")
        )
    stock = sample("stock-focus")
    short = sample("short-focus")
    checks["provider_disabled_leaves_same_editor_covered"] = (
        rows["stock-focus"]["action"] == rows["short-focus"]["action"]
        and sample("stock-before")["hosts"] == sample("short-before")["hosts"]
        and all(sample("stock-before")["fields"][name]["rect"] == sample("short-before")["fields"][name]["rect"]
                for name in ("left", "right"))
        and stock["keyboard"] == short["keyboard"] and stock["hosts"] == sample("stock-before")["hosts"]
        and bottom(stock["fields"]["left"]["rect"]) > stock["keyboard"]["screenY"]
        and not commands("stock-focus")
    )
    fitting = sample("short-before")["hosts"]["left"]
    checks["fitting_multiline_and_caller_padding"] = (
        fitting["contentHeight"] == fitting["rect"]["height"]
        and revealed("short-before", "short-focus", "left", 20)
    )
    checks["zero_padding_receives_margin_top_up"] = (
        revealed("unpadded-before", "unpadded-focus", "left", 0)
        and sample("unpadded-focus")["fields"]["left"]["rect"] == short["fields"]["left"]["rect"]
        and sample("unpadded-blur")["keyboard"] is None
        and sample("unpadded-blur")["hosts"] == sample("unpadded-before")["hosts"]
        and not commands("unpadded-blur")
    )
    transfer = sample("short-transfer")
    checks["same_frame_transfer_chooses_new_ancestor"] = (
        real_keyboard("short-transfer", "right") and transfer["keyboard"] == short["keyboard"]
        and editing_events("short-transfer") == [("blur", "left"), ("focus", "right")]
        and transfer["hosts"]["left"] == fitting
        and transfer["hosts"]["outer"] == short["hosts"]["outer"]
        and revealed("short-focus", "short-transfer", "right", 20)
    )
    fit = sample("short-fit")
    checks["layout_clears_slack_without_another_scroll"] = (
        fit["keyboard"] == transfer["keyboard"] and fit["focus"] == "right"
        and bottom(fit["hosts"]["right"]["rect"]) == fit["keyboard"]["screenY"]
        and trailing_content(fit["hosts"]["right"]) == 20
        and fit["hosts"]["right"]["contentHeight"] == sample("short-before")["hosts"]["right"]["contentHeight"]
        and fit["hosts"]["right"]["offset"] == transfer["hosts"]["right"]["offset"]
        and fit["fields"] == transfer["fields"] and not commands("short-fit")
    )
    removal = sample("unpadded-remove")
    original = sample("unpadded-before")
    checks["unmount_clears_focus_and_preserves_other_scroll_offsets"] = (
        real_keyboard("unpadded-refocus", "left")
        and removal["focus"] is None and removal["keyboard"] is None
        and removal["hosts"]["left"] is None and removal["fields"]["left"] is None
        and removal["hosts"]["outer"] == original["hosts"]["outer"]
        and all(removal["hosts"]["right"][key] == original["hosts"]["right"][key]
                for key in ("contentHeight", "offset")) and not commands("unpadded-remove")
    )
    overflow = sample("overflowing-focus")
    editor = overflow["fields"]["left"]
    scrolled = sample("overflowing-editor-scroll")
    previous = sample("overflowing-before")
    checks["overflowing_multiline_scrolls_inside_revealed_box"] = (
        previous["hosts"]["left"]["contentHeight"] > previous["hosts"]["left"]["rect"]["height"]
        and revealed("overflowing-before", "overflowing-focus", "left", 20)
        and editor["contentHeight"] > 10 * editor["rect"]["height"]
        and scrolled["fields"]["left"]["contentHeight"] == editor["contentHeight"] == previous["fields"]["left"]["contentHeight"]
        and real_keyboard("overflowing-editor-scroll", "left") and scrolled["keyboard"] == overflow["keyboard"]
        and scrolled["fields"]["left"]["offset"] > editor["offset"] + 15
        and scrolled["fields"]["left"]["rect"] == editor["rect"] and scrolled["hosts"] == overflow["hosts"]
        and editing_events("overflowing-editor-scroll") == [("touch", "left")]
        and not commands("overflowing-editor-scroll")
    )
    blurred = sample("overflowing-blur")
    checks["blur_restores_original_overflow_and_padding"] = (
        blurred["focus"] is None and blurred["keyboard"] is None and not commands("overflowing-blur")
        and blurred["hosts"]["left"]["contentHeight"] == previous["hosts"]["left"]["contentHeight"]
        and trailing_content(blurred["hosts"]["left"]) == 20
        and blurred["hosts"]["left"]["offset"] == previous["hosts"]["left"]["contentHeight"] - 420
    )
    return checks


def verify_identity(root):
    identity = read(root / "geometry-identity.json")
    retained = read(HERE / "identity.json")["repaired"]
    restoration = read(root / "geometry-restoration.json")
    assert identity["upstream"] == retained["upstream"] and identity["fabric"]
    assert identity["reactNative"] == retained["reactNative"] == "0.88.1"
    assert re.fullmatch(r"[0-9a-f]{40}", identity["source"])
    assert identity["fixtureSha256"] == sha256(FIXTURE.read_bytes()).hexdigest()
    assert identity["moduleSha256"].keys() == retained["moduleSha256"].keys()
    assert all(re.fullmatch(r"[0-9a-f]{64}", value) for value in (
        *identity["archiveSha256"].values(), *identity["moduleSha256"].values(),
        identity["bundleSha256"], identity["sourceMapSha256"],
    ))
    assert all(count > 0 for count in identity["matchedModules"].values())
    device = restoration["device"]
    assert device["bootStateBefore"] == device["bootStateAfter"] == "Shutdown"
    assert device["claimDuring"] == "drawer-ios-keyboard-geometry" and device["claimsAfter"] == []
    app = restoration["app"]
    old_app = read(HERE / "restoration.json")["app"]
    assert app["bundleIdentifier"] == old_app["bundleIdentifier"]
    assert app["matchingBinarySha256"] == old_app["matchingBinarySha256"]
    assert app["matchingPreferenceSha256"].keys() == old_app["matchingPreferenceSha256"].keys()
    assert all(re.fullmatch(r"[0-9a-f]{64}", digest) for digest in app["matchingPreferenceSha256"].values())
    assert restoration["keyboard"]["perDeviceHardwareConnectionRestored"]
    assert restoration["metro"]["supervisor"] == "stopped" and not restoration["metro"]["listener"]


def negative_controls(steps):
    controls = [
        ("short-focus", "fitting_multiline_and_caller_padding", "hosts", "left", "contentHeight"),
        ("unpadded-focus", "zero_padding_receives_margin_top_up", "hosts", "left", "contentHeight"),
        ("short-transfer", "same_frame_transfer_chooses_new_ancestor", "hosts", "left", "contentHeight"),
        ("stock-focus", "provider_disabled_leaves_same_editor_covered", "hosts", "left", "offset"),
        ("overflowing-editor-scroll", "overflowing_multiline_scrolls_inside_revealed_box", "hosts", "outer", "offset"),
    ]
    for step, check, kind, host, key in controls:
        altered = deepcopy(steps)
        row = next(row for row in altered if row["step"] == step)
        row["sample"][kind][host][key] += 8
        assert not verify(altered)[check], check


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=HERE)
    args = parser.parse_args()
    verify_identity(args.root)
    steps = read(args.root / "geometry-steps.json")
    checks = verify(steps)
    assert all(checks.values()), checks
    negative_controls(steps)
    print(json.dumps(checks, indent=2))
