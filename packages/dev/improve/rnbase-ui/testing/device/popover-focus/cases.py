"""Key and contact steps for each pinned Popover declaration.

The file path and line name the pinned Base UI declaration at ecd391a1.
"""

ROOT = "src/popover/root/PopoverRoot.test.tsx"
POPUP = "src/popover/popup/PopoverPopup.test.tsx"
CLOSE = "src/popover/close/PopoverClose.test.tsx"
TOOLTIP = "src/tooltip/root/TooltipRoot.test.tsx"
TOOLTIP_TRIGGER = "src/tooltip/trigger/TooltipTrigger.test.tsx"
CARD = "src/preview-card/root/PreviewCardRoot.test.tsx"
CARD_DETACHED = "src/preview-card/root/PreviewCardRoot.detached-triggers.test.tsx"
CARD_TRIGGER = "src/preview-card/trigger/PreviewCardTrigger.test.tsx"
ARRANGEMENTS = ("contained", "detached", "multi")

TAB = ("key", "TAB")
SHIFT_TAB = ("shift-tab",)


def mark(name):
    return ("mark", name)


# line, part, scene, steps
TABBING = (
    (1162, "forward", "after-target", (("press", "finger", "input-inside"), mark("inside"), TAB, mark("end"))),
    (1287, "backward-then-forward", "after-plain",
     (("press", "finger", "input-inside"), mark("inside"), SHIFT_TAB, mark("trigger"), TAB, mark("end"))),
    (1325, "backward-from-trigger", "before-trigger",
     (SHIFT_TAB, mark("trigger"), SHIFT_TAB, mark("end"))),
    (1351, "forward-past-editor", "after-target",
     (("press", "finger", "input-inside"), mark("inside"), TAB, mark("end"))),
    (1378, "between-backward-then-forward", "after-between",
     (mark("inside"), SHIFT_TAB, mark("trigger"), TAB, mark("end"))),
    (1416, "between-backward-twice", "before-between",
     (mark("inside"), SHIFT_TAB, mark("trigger"), SHIFT_TAB, mark("end"))),
    (1458, "preceding-forward", "preceding-target",
     (("press", "finger", "input-inside"), mark("inside"), TAB, mark("end"))),
    (1484, "preceding-backward-then-forward", "preceding-plain",
     (("press", "finger", "input-inside"), mark("inside"), SHIFT_TAB, mark("trigger"), TAB, mark("end"))),
)


def case(key, file, line, scene, steps):
    return {"key": key, "file": file, "line": line, "scene": scene, "steps": steps}


CASES = [
    case(f"{part}.{arrangement}", ROOT, line, f"{scene}.{arrangement}", (("without-ime",),) + steps)
    for line, part, scene, steps in TABBING
    for arrangement in ARRANGEMENTS
]
CASES += [
    case("hidden-button", POPUP, 111, "hidden-button",
         (mark("opened"), ("press", "mouse", "hide-button"), mark("end"))),
    *[
        case(f"pointer-removal.{arrangement}", ROOT, 1853, f"pointer-removal.{arrangement}",
             (mark("opened"), ("press", "mouse", "remove"), mark("removed"),
              ("contact", "mouse", 360, 760), mark("end")))
        for arrangement in ARRANGEMENTS
    ],
    # Upstream skips the multiple-trigger arrangement here, which has a second tabbable trigger.
    *[
        case(f"popup-tab-out.{arrangement}", ROOT, 1800, f"only-trigger.{arrangement}",
             (("press", "mouse", "trigger"), mark("opened"), TAB, mark("end")))
        for arrangement in ARRANGEMENTS[:2]
    ],
    *[
        case(f"trigger-tab-back.{arrangement}", ROOT, 1823, f"only-trigger.{arrangement}",
             (("press", "mouse", "trigger"), mark("opened"), SHIFT_TAB, mark("trigger"), SHIFT_TAB, mark("end")))
        for arrangement in ARRANGEMENTS[:2]
    ],
    case("toolbar-button", POPUP, 210, "toolbar-button",
         (TAB, mark("first"), ("key", "DPAD_RIGHT"), mark("open"), ("key", "ENTER"), mark("inside"),
          ("key", "DPAD_RIGHT"), mark("end"))),
    case("toolbar-input", POPUP, 242, "toolbar-input",
         (("without-ime",), ("press", "mouse", "Open"), mark("focused"), ("key", "DPAD_RIGHT"), mark("end"))),
]

ESCAPE = ("key", "ESCAPE")
ENTER = ("key", "ENTER")
LEAVE = ("leave-window",)

CASES += [
    case(f"{part}.{arrangement}", ROOT, line, f"{scene}.{arrangement}", steps)
    for line, part, scene, steps in (
        (606, "nested-menu-keys", "nested-menu-keys",
         (TAB, mark("trigger"), ENTER, mark("opened"), ENTER, mark("end"))),
        (1647, "outside-focus", "outside-focus",
         (("without-ime",), ("press", "finger", "inside"), mark("inside"), ("hold", "finger", "outside"),
          mark("end"))),
        (1680, "menu-tab-out", "menu-tab-out",
         (("press", "mouse", "nested-trigger"), mark("menu"), TAB, mark("end"))),
    )
    for arrangement in ARRANGEMENTS
]
CASES += [
    case("portal-gone", ROOT, 3781, "portal-gone",
         (("wait", 3), ("tab-to", "inside-parent"), mark("inside"), ESCAPE, mark("end"))),
    case("kept-child", ROOT, 3910, "kept-child",
         (("press", "mouse", "trigger"), mark("parent"), ("press", "mouse", "child-trigger"), mark("child"),
          ("tab-to", "inside-parent"), mark("inside"), ESCAPE, mark("first"), ESCAPE, mark("end"))),
    case("close-modal.true", CLOSE, 180, "close-modal", (mark("opened"),)),
    case("close-modal.trap-focus", CLOSE, 180, "close-trap", (mark("opened"),)),
    case("close-none", CLOSE, 205, "close-none", (mark("opened"),)),
    case("tooltip-escape", TOOLTIP, 1688, "tooltip-escape", (mark("opened"), ESCAPE, mark("end"))),
    case("card-escape", CARD, 885, "card-escape", (mark("opened"), ESCAPE, mark("end"))),
    case("tooltip-return", TOOLTIP_TRIGGER, 148, "tooltip-return",
         (TAB, ("wait", 1.5), mark("opened"), ESCAPE, mark("closed"), LEAVE, mark("end"))),
    case("card-return", CARD_TRIGGER, 28, "card-return",
         (TAB, ("wait", 1.5), mark("opened"), ESCAPE, mark("closed"), LEAVE, mark("end"))),
    case("card-two-triggers", CARD_DETACHED, 271, "card-two-triggers",
         (("tab-to", "trigger"), ("wait", 1), mark("first"), ESCAPE, mark("closed"), ("tab-to", "trigger-2"),
          ("wait", 1), mark("end"))),
]
