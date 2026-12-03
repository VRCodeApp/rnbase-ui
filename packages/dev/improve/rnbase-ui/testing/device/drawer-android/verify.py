"""Verify the measured native behavior and keep unmet physical criteria identifiable."""

import argparse
import json
from pathlib import Path


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("evidence", type=Path)
    parser.add_argument("--before-resize-fix", action="store_true")
    args = parser.parse_args()
    rows = json.loads((args.evidence / "checkpoints.json").read_text())
    checks = {}

    def verify(name, value):
        checks[name] = bool(value)

    def visible_bottom(sample):
        return sample["activeField"][1] + sample["activeField"][3]

    if "resize-keyboard-open" in rows:
        initial = rows["resize-initial"]
        pan = rows["resize-after-pan"]
        upper = rows["resize-keyboard-open"]
        retap = rows["resize-retap"]
        lower = rows["resize-lower"]
        hidden = rows["resize-hidden"]
        verify("real IME frame while upper field owns focus", upper["keyboard"] and upper["focused"] == "upper")
        verify("edges remain full-screen while the IME covers the Drawer",
               upper["viewport"]["height"] == initial["viewport"]["height"]
               and upper["keyboard"]["screenY"] < upper["viewport"]["height"])
        verify("unfocused drag moves the native scroller without focus",
               not pan["keyboard"] and pan["focused"] == "none" and pan["offset"] > initial["offset"])
        verify("retap preserves focus and keyboard", retap["keyboard"] and retap["focused"] == "upper")
        verify("retap produces no duplicate focus transition", retap["focusEvents"] == upper["focusEvents"])
        verify("lower field is visible", lower["keyboard"] and lower["focused"] == "lower"
               and lower["activeField"] and visible_bottom(lower) <= lower["keyboard"]["screenY"] + 1)
        verify("IME hide delivered", hidden["keyboard"] is None and hidden["focused"] == "none")

    if "overlap-lower" in rows:
        disabled = rows["control-lower"]
        enabled = rows["overlap-lower"]
        verify("overlap control stays obscured with real IME and no provider commands",
               disabled["keyboard"] and disabled["focused"] == "lower" and not disabled["commands"]
               and disabled["activeField"] and visible_bottom(disabled) > disabled["keyboard"]["screenY"])
        verify("provider moves the native scroller and reveals the lower field",
               enabled["keyboard"] and enabled["focused"] == "lower" and enabled["activeField"]
               and enabled["commands"] and enabled["offset"] > disabled["offset"]
               and visible_bottom(enabled) <= enabled["keyboard"]["screenY"] + 1)

    if "inset-lower" in rows:
        initial = rows["inset-initial"]
        upper = rows["inset-keyboard-open"]
        lower = rows["inset-lower"]
        hidden = rows["inset-hidden"]
        verify("delivered IME frame shrinks the inset-aware Drawer viewport",
               upper["keyboard"] and upper["viewport"]["height"] < initial["viewport"]["height"]
               and abs(upper["viewport"]["height"] - upper["keyboard"]["screenY"]) <= 1)
        verify("inset-aware Drawer reveals lower field",
               lower["keyboard"] and lower["focused"] == "lower" and lower["activeField"]
               and visible_bottom(lower) <= lower["keyboard"]["screenY"] + 1)
        verify("IME hide restores the viewport height",
               not hidden["keyboard"] and hidden["viewport"]["height"] == initial["viewport"]["height"])

    if "retap-ime-shown-again" in rows:
        before = rows["retap-before-focus"]
        opened = rows["retap-ime-shown"]
        hidden = rows["retap-ime-closed"]
        reopened = rows["retap-ime-shown-again"]
        initial_touches = opened["touches"][len(before["touches"]):]
        retap_touches = reopened["touches"][len(hidden["touches"]):]
        verify("both taps have real upper field start and release receipts",
               [sample["phase"] for sample in initial_touches] == ["upper-start", "upper-end"]
               and [sample["phase"] for sample in retap_touches] == ["upper-start", "upper-end"]
               and retap_touches[0]["t"] > initial_touches[-1]["t"]
               and retap_touches[-1]["t"] >= retap_touches[0]["t"])
        verify("back hides Gboard without blurring the focused field",
               opened["keyboard"] and opened["focused"] == "upper"
               and not hidden["keyboard"] and hidden["focused"] == "upper"
               and hidden["focusEvents"] == opened["focusEvents"])
        verify("same-field retap reopens Gboard and preserves focus",
               reopened["keyboard"] and reopened["focused"] == "upper"
               and reopened["focusEvents"] == opened["focusEvents"])
        verify("real keyboard frames restore and resize the inset-aware viewport",
               before["viewport"]["height"] == hidden["viewport"]["height"]
               and reopened["keyboard"]
               and abs(reopened["viewport"]["height"] - reopened["keyboard"]["screenY"]) <= 1)
        verify("focused native field is visible after retap",
               reopened["keyboard"] and reopened["activeField"]
               and visible_bottom(reopened) <= reopened["keyboard"]["screenY"] + 1)

    if "nested-release" in rows:
        start = rows["nested-initial"]
        horizontal = rows["nested-horizontal"]
        away = rows["nested-away-from-edge"]
        top = rows["nested-top"]
        release = rows["nested-release"]
        verify("cross-axis ScrollView moves while both sheets keep ownership",
               horizontal["horizontal"] > start["horizontal"] and horizontal["child"]
               and horizontal["parent"] and not horizontal["requests"])
        verify("vertical content scrolls away from the edge with no drawer close",
               away["vertical"] > 0 and not away["requests"])
        verify("vertical scroller returned to its dismiss edge", abs(top["vertical"]) <= 1)
        verify("edge dismissal requests only child close",
               not release["child"] and release["parent"]
               and release["requests"] == [{"owner": "child", "open": False, "reason": "swipe"}])

    if "edge-release" in rows:
        initial = rows["edge-initial"]
        release = rows["edge-release"]
        verify("fresh edge drag started in the native scroller",
               initial["vertical"] == 0 and len(release["starts"]) > len(initial["starts"]))
        verify("fresh edge dismissal requests only child close",
               not release["child"] and release["parent"]
               and release["requests"] == [{"owner": "child", "open": False, "reason": "swipe"}])

    if "exit-accepted" in rows:
        canceled = rows["exit-canceled"]
        accepted = rows["exit-accepted"]
        verify("controlled cancellation leaves popup open at zero",
               canceled["open"] and canceled["translation"] == 0
               and len(canceled["requests"]) == 1 and canceled["requests"][0]["canceled"])
        expected = 100 if args.before_resize_fix else 160
        verify("retained dismissal measured width before and after resize",
               not accepted["open"] and accepted["width"] == 160
               and [entry["width"] for entry in accepted["layouts"]][-2:] == [100, 160])
        verify(f"retained dismissal translates {expected} points", accepted["translation"] == expected)

    if not checks:
        raise ValueError("No completed Drawer replay phase")
    print(json.dumps(checks, indent=2))
    if not all(checks.values()):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
