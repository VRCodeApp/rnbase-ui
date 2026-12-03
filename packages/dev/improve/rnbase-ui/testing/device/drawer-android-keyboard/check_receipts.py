"""Check the native keyboard receipts and their negative controls offline."""

import argparse
from copy import deepcopy
import json
import math
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
GBOARD = "com.google.android.inputmethod.latin"


def load(path):
    return {key: json.loads((path / f"{key}.json").read_text())
            for key in ("identity", "restoration", "steps")}


def near(left, right, tolerance=1):
    return abs(left - right) <= tolerance


def bottom(frame):
    return frame["y"] + frame["height"]


def active_bottom(sample):
    return bottom(sample["fields"][sample["focus"]])


def commands(steps, names):
    return [event for name in names for event in steps[name]["events"] if event["kind"] == "command"]


def focus_actions(steps, names):
    return [(event["kind"], event["field"]) for name in names for event in steps[name]["events"]
            if event["kind"] in ("touch", "focus", "blur", "submit")]


def physical_frame(step):
    return (step["ime"]["visible"] and
            near(step["ime"]["framePx"][1] / 2.625, step["sample"]["keyboard"]["screenY"]))


def key(step, expected):
    action = step["action"]
    rect = action["rectPx"]
    x, y = action["pointPx"]
    return (action["key"] == expected and action["owner"] == GBOARD and
            rect["x"] <= x <= rect["x"] + rect["width"] and
            rect["y"] <= y <= rect["y"] + rect["height"])


def covers_host(sample, base):
    overlap = bottom(sample["scroll"]) - sample["keyboard"]["screenY"]
    return overlap > 0 and near(sample["contentHeight"] - base, math.ceil(overlap))


def verify(red, green, docked):
    observations = [result["identity"] for result in (red, green, docked)]
    before, after, deployed = observations
    base_core, fixed_core = [{entry["name"]: entry["sha256"] for entry in record["core"]}
                             for record in (before, after)]
    fixed_name = "./useNativeDrawerKeyboardScroll.native"
    checks = {
        "independent_public_packages": (
            before["sourceCommit"] != after["sourceCommit"]
            and before["packages"]["react"]["archive_sha256"] != after["packages"]["react"]["archive_sha256"]
            and before["bundleSha256"] != after["bundleSha256"]
            and all(after[key] == deployed[key] for key in ("sourceCommit", "bundleSha256", "packages", "core"))
            and len({record["fixtureSha256"] for record in observations}) == 1
            and base_core.keys() == fixed_core.keys()
            and {name for name in base_core if base_core[name] != fixed_core[name]} == {fixed_name}
            and all(record["resolvedModules"] >= len(record["core"]) and '"fabric":true' in record["fabric"]
                    and re.fullmatch(r"[0-9a-f]{64}", record["resolutionSha256"]) for record in observations)
        ),
        "restored_emulator": all(
            run["restoration"] == {"errors": [], "apkUnchanged": True, "appStopped": True}
            and run["identity"]["apkBefore"] == run["identity"]["apkAfter"] == before["apkBefore"]
            for run in (red, green, docked)
        ),
    }
    for name, result, slack in (("baseline", red, 13), ("candidate", green, 0)):
        step = result["steps"]["undocked"]
        sample = step["sample"]
        base = result["steps"]["scroll-start"]["sample"]["contentHeight"]
        ime = step["ime"]
        checks[f"{name}_undocked_ime"] = (
            sample["focus"] == "first" and sample["keyboard"]["height"] < 0
            and ime["visible"] and ime["framePx"] == [0, 2400, 1080, 2400]
            and near(sample["contentHeight"] - base, slack)
            and near(sample["offset"], 0) and not commands(result["steps"], ("undocked",))
        )

    steps = docked["steps"]
    direct = ("direct-first", "direct-number", "direct-last")
    scroll = ("scroll-first", "scroll-number", "scroll-last")
    stock = ("stock-first", "stock-number", "stock-last")
    expected_focus = [
        ("touch", "first"), ("focus", "first"), ("submit", "first"), ("blur", "first"),
        ("focus", "number"), ("submit", "number"), ("blur", "number"), ("focus", "last"),
    ]
    checks["direct_focus_and_blur"] = (
        focus_actions(steps, (*direct, "direct-blur")) == expected_focus + [("submit", "last"), ("blur", "last")]
        and all(steps[name]["sample"]["scroll"] is None and steps[name]["sample"]["contentHeight"] == 0
                and steps[name]["sample"]["offset"] == 0 and physical_frame(steps[name]) for name in direct)
        and not commands(steps, (*direct, "direct-blur"))
        and steps["direct-blur"]["sample"]["focus"] is None and not steps["direct-blur"]["ime"]["visible"]
    )
    for modes in (direct, scroll, stock):
        first, number, last = [steps[name]["sample"] for name in modes]
        checks[f"{first['mode']}_real_next_keys_and_ime_heights"] = (
            all(key(steps[name], "Next") for name in modes[1:])
            and all(physical_frame(steps[name]) for name in modes)
            and focus_actions(steps, modes) == expected_focus
            and [sample["focus"] for sample in (first, number, last)] == ["first", "number", "last"]
            and near(first["keyboard"]["height"], last["keyboard"]["height"])
            and first["keyboard"]["height"] - number["keyboard"]["height"] > 40
            and all(sample["window"] == first["window"] for sample in (number, last))
        )
    checks["real_done_key"] = key(steps["direct-blur"], "Done")

    base = steps["scroll-start"]["sample"]["contentHeight"]
    first, number, last = [steps[name]["sample"] for name in scroll]
    fit = steps["scroll-fit"]["sample"]
    checks["measured_scroll_reveal_and_slack"] = (
        all(covers_host(sample, base) for sample in (first, number, last))
        and not commands(steps, ("scroll-first",)) and near(first["offset"], 0)
        and number["offset"] > first["offset"] + 10 and last["offset"] > number["offset"] + 10
        and all(commands(steps, (name,)) for name in scroll[1:])
        and all(active_bottom(sample) <= sample["keyboard"]["screenY"] - 7 for sample in (first, number, last))
    )
    checks["host_layout_catches_up_with_same_ime_and_focus"] = (
        last["focus"] == fit["focus"] == "last" and last["keyboard"] == fit["keyboard"]
        and last["window"] == fit["window"] and near(fit["contentHeight"], base)
        and near(bottom(fit["viewport"]), fit["keyboard"]["screenY"])
        and active_bottom(fit) <= bottom(fit["scroll"]) <= fit["keyboard"]["screenY"] + 1
        and not commands(steps, ("scroll-fit",)) and physical_frame(steps["scroll-fit"])
        and any(row["reason"] == "viewport-layout" and row["focus"] == "last"
                and near(row["viewportHeight"], fit["keyboard"]["screenY"])
                for row in steps["scroll-fit"]["transitions"])
    )

    plain = ("scroll-back", "small-resize", "large-resize", "restored-size")
    samples = [steps[name]["sample"] for name in plain]
    checks["window_resizes_without_ime_or_drawer_scroll"] = (
        not commands(steps, plain) and not focus_actions(steps, plain)
        and all(sample["focus"] == "last" and sample["keyboard"] is None and near(sample["contentHeight"], base)
                and not steps[name]["ime"]["visible"] for name, sample in zip(plain, samples, strict=True))
        and all(any(row["reason"] == "dimensions" and row["focus"] == "last" and row["keyboard"] is None
                    for row in steps[name]["transitions"]) for name in plain[1:])
        and all(near(sample["window"]["height"] * 2.625, pixels) and near(bottom(sample["viewport"]), pixels / 2.625)
                for sample, pixels in zip(samples, (2400, 2269, 1612, 2400), strict=True))
    )

    checks["stock_control_stays_covered_without_provider"] = (
        not commands(steps, stock) and all(near(steps[name]["sample"]["contentHeight"], base) for name in stock)
        and all(active_bottom(steps[name]["sample"]) > steps[name]["sample"]["keyboard"]["screenY"] + 20
                for name in stock[1:])
    )
    return checks


def negative_controls(red, green, docked):
    changed = deepcopy(green)
    changed["steps"]["undocked"]["sample"]["contentHeight"] += 13
    assert not verify(red, changed, docked)["candidate_undocked_ime"]
    changed = deepcopy(docked)
    changed["steps"]["direct-number"]["action"]["owner"] = "com.helloworld"
    assert not verify(red, green, changed)["direct_real_next_keys_and_ime_heights"]
    changed = deepcopy(docked)
    changed["steps"]["scroll-fit"]["sample"]["contentHeight"] += 20
    assert not verify(red, green, changed)["host_layout_catches_up_with_same_ime_and_focus"]
    changed = deepcopy(docked)
    changed["steps"]["small-resize"]["ime"]["visible"] = True
    assert not verify(red, green, changed)["window_resizes_without_ime_or_drawer_scroll"]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=HERE / "retained")
    args = parser.parse_args()
    results = [load(args.root / name) for name in ("baseline-undocked", "candidate-undocked", "candidate-docked")]
    checks = verify(*results)
    negative_controls(*results)
    print(json.dumps({"checks": checks, "negativeControls": 4}, indent=2))
    raise SystemExit(not all(checks.values()))
