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
    case("tooltip-return", TOOLTIP_TRIGGER, 148, "tooltip-return",
         (TAB, ("wait", 1.5), mark("opened"), ESCAPE, mark("closed"), LEAVE, mark("end"))),
    case("card-return", CARD_TRIGGER, 28, "card-return",
         (TAB, ("wait", 1.5), mark("opened"), ESCAPE, mark("closed"), LEAVE, mark("end"))),
    case("card-two-triggers", CARD_DETACHED, 271, "card-two-triggers",
         (("tab-to", "trigger"), ("wait", 1), mark("first"), ESCAPE, mark("closed"), ("tab-to", "trigger-2"),
          ("wait", 1), mark("end"))),
]


def keyboard(name):
    return ("keyboard-key", name)


def hover(*targets):
    """Move the mouse onto each target in turn, 40 ms apart."""
    return ("hover", tuple((index * 40, target) for index, target in enumerate(targets)))


def click_after(delay, target):
    """Arrive on the target and click it `delay` ms later, in one injection.

    A second move comes just before the press, as a moving mouse sends one. A single sample arrives as
    a hover enter, which React Native does not count as hovering (see the README).
    """
    return ("hover", ((0, target), (delay - 20, target), (delay, target, "d"), (delay + 60, target, "u")))


# A point with nothing under it.
EMPTY = (380, 820)
PAUSE = ("wait", 1.5)

# Hover popups. Each needs ReactFeatureFlags.dispatchPointerEvents, which the host app sets.
CASES += [
    case("tooltip-escape", TOOLTIP, 1688, "tooltip-escape", (mark("opened"), keyboard("ESCAPE"), mark("end"))),
    case("card-escape", CARD, 885, "card-escape", (mark("opened"), keyboard("ESCAPE"), mark("end"))),
    case("hover-click", POPUP, 152, "hover-click",
         (click_after(100, "trigger"), PAUSE, mark("opened"), ("press", "mouse", "close"), mark("end"))),
    case("hover-press-inside", ROOT, 192, "hover-press-inside",
         (hover("trigger"), mark("first"), click_after(80, "more"), mark("pressed"), hover(EMPTY), mark("held"),
          keyboard("ESCAPE"), mark("escaped"), hover("trigger"), mark("again"), hover(EMPTY), mark("end"))),
    *[
        case(f"{part}.{arrangement}", ROOT, line, f"{part}.{arrangement}", steps)
        for line, part, steps in (
            (1093, "hover-no-focus", (("tab-to", "trigger"), mark("focused"), hover("trigger"), PAUSE, mark("end"))),
            (1114, "hover-keeps-focus",
             (("without-ime",), ("press", "mouse", "last-input"), mark("focused"), hover("trigger"), PAUSE,
              mark("opened"), hover("first-input"), PAUSE, mark("end"))),
            (2507, "hover-reopen",
             (click_after(400, "trigger"), mark("opened"), ("press", "mouse", "close"), mark("closed"),
              hover(EMPTY), hover("trigger"), PAUSE, mark("end"))),
        )
        for arrangement in ARRANGEMENTS
    ],
    case("popover-card", ROOT, 3478, "popover-card",
         (("press", "mouse", "trigger"), PAUSE, mark("inside"), hover("card-trigger"), PAUSE, mark("opened"),
          keyboard("ESCAPE"), PAUSE, mark("end"))),
    case("popover-tooltip", ROOT, 3527, "popover-tooltip",
         (hover("trigger"), PAUSE, hover("tooltip-trigger"), PAUSE, mark("opened"), hover("tooltip"), PAUSE,
          mark("end"))),
    *[
        case(f"card-reopen.{arrangement}", CARD, 492, f"card-reopen.{arrangement}",
             (hover("trigger"), PAUSE, mark("opened"), keyboard("ESCAPE"), PAUSE, mark("closed"),
              hover(EMPTY), hover("trigger"), PAUSE, mark("end")))
        for arrangement in ARRANGEMENTS
    ],
    case("card-nested-press", CARD, 637, "card-nested-press",
         (mark("opened"), ("drag", "child", "outside"), PAUSE, mark("end"))),
    case("nested-tooltip", TOOLTIP, 3037, "nested-tooltip",
         (("hover", ((0, "outer-area"), (150, "inner"), (190, "inner"))), ("wait", 2), mark("end"))),
]

DETACHED = "src/popover/root/PopoverRoot.detached-triggers.test.tsx"

# Focus and dismissal rows that need no hover.
CASES += [
    case("trigger-unmount", DETACHED, 580, "trigger-unmount",
         (("tab-to", "fallback"), mark("focused"), ("press", "mouse", "trigger"), PAUSE, mark("opened"),
          ("press", "mouse", "close"), PAUSE, mark("end"))),
    case("virtual-click", DETACHED, 468, "virtual-click",
         (("press", "mouse", "trigger"), PAUSE, mark("opened"), ("press", "finger", "popup"), keyboard("ESCAPE"), PAUSE,
          mark("closed"), ("tab-to", "trigger"), ENTER, PAUSE, mark("reopened"), ("a11y-click", "Outside"), PAUSE, mark("end"))),
    case("dialog-after.button", ROOT, 2915, "dialog-after",
         (("without-ime",), ("press", "mouse", "open-dialog"), PAUSE, mark("opened"),
          ("press", "mouse", "inside-dialog"), PAUSE, mark("end"))),
    case("dialog-after.enter", ROOT, 2915, "dialog-after",
         (("without-ime",), ("press", "mouse", "open-dialog"), PAUSE, mark("opened"), keyboard("ENTER"), PAUSE,
          mark("end"))),
    case("focus-parent", ROOT, 3910, "focus-parent",
         (("press", "mouse", "trigger"), PAUSE, mark("parent"), ("press", "mouse", "child-trigger"), ("wait", 3),
          mark("inside"), keyboard("ESCAPE"), PAUSE, mark("first"), keyboard("ESCAPE"), PAUSE, mark("end"))),
]

# No upstream row. React Native sends a leave from the release of a mouse that has not moved since
# its last one. The second press here is such a press, and the card must stay open under it.
CASES += [
    case("release-leave", "native-conformance/release-leave.native.test.tsx", 0, "card-reopen.contained",
         (hover("trigger"), PAUSE, ("hover", ((0, "popup"), (40, "popup"), (200, "popup", "d"), (260, "popup", "u"))),
          PAUSE, mark("first"), ("hover", ((0, "popup", "d"), (60, "popup", "u"))), PAUSE, mark("second"),
          hover(EMPTY), PAUSE, mark("end"))),
]

CARD_POSITIONER = "src/preview-card/positioner/PreviewCardPositioner.test.tsx"
# A point on the second line of the wrapped trigger, which starts at (100, 300) in both layouts.
SECOND_LINE = (150, 328)

CASES += [
    case("card-lines-scroll", CARD_POSITIONER, 237, "card-lines-scroll",
         (PAUSE, hover((130, 328), SECOND_LINE), ("wait", 3), mark("end"))),
    case("card-lines-focus", CARD_POSITIONER, 721, "card-lines-focus", (("tab-to", "trigger"), ("wait", 3), mark("end"))),
    case("card-lines-hover-focus", CARD_POSITIONER, 771, "card-lines-hover-focus",
         (hover((130, 328), SECOND_LINE), PAUSE, mark("hovered"), ("tab-to", "trigger"), ("wait", 3), mark("end"))),
    case("card-lines-reopen-during-close", CARD_POSITIONER, 357, "card-lines-reopen-during-close",
         (hover((130, 308), (150, 308)), ("wait", 1.2), hover(EMPTY, EMPTY), mark("closing"),
          hover((130, 328), SECOND_LINE), ("wait", 1.2), mark("end"))),
    case("card-detached-handoff-during-close", CARD_DETACHED, 588, "card-detached-handoff",
         (hover("trigger-a"), mark("opened-a"), hover(EMPTY, EMPTY), mark("ending-a"),
          hover("trigger-b"), mark("after-b"))),
    case("card-detached-delay-after-close", CARD_DETACHED, 649, "card-detached-handoff",
         (hover("trigger-a"), mark("opened-a"), hover(EMPTY, EMPTY), mark("ending-a"),
          ("press", "mouse", "unmount"), mark("unmounted"),
          hover("trigger-b"), mark("early-b"), ("wait", 3.5), mark("after-delay-b"))),
    case("card-detached-reenter-during-close", CARD_DETACHED, 726, "card-detached-reenter",
         (hover("trigger-a"), ("wait", 3.5), mark("opened-a"), hover(EMPTY, EMPTY), mark("ending-a"),
          hover("trigger-a"), mark("reopened-a"))),
    case("card-detached-delay-after-lifecycle", CARD_DETACHED, 786, "card-detached-reenter",
         (hover("trigger-a"), ("wait", 3.5), mark("opened-a"), hover(EMPTY, EMPTY), mark("ending-a"),
          hover("trigger-a"), mark("reopened-a"), hover(EMPTY, EMPTY), mark("ending-again"),
          ("press", "mouse", "unmount"), mark("unmounted"),
          hover("trigger-a"), mark("early-a"), ("wait", 3.5), mark("after-delay-a"))),
]
