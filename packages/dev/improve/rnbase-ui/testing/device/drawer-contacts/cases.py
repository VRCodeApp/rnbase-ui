"""Contact paths and expected observations for each pinned declaration.

Coordinates are React Native points on the page. A sample is (milliseconds, x, y).
The file path and line name the pinned Base UI declaration at ecd391a1.
"""

AREA = "src/drawer/swipe-area/DrawerSwipeArea.test.tsx"
VIEWPORT = "src/drawer/viewport/DrawerViewport.test.tsx"
POPUP = "src/drawer/popup/DrawerPopup.test.tsx"
KEYBOARD = "src/drawer/virtual-keyboard-provider/DrawerVirtualKeyboardProvider.test.tsx"


def line(start, end, duration=160, steps=8, hold=20):
    """Evenly spaced samples from start to end followed by a lift in place."""
    samples = [
        (
            round(duration * i / steps),
            start[0] + (end[0] - start[0]) * i / steps,
            start[1] + (end[1] - start[1]) * i / steps,
        )
        for i in range(steps + 1)
    ]
    return samples + [(duration + hold, end[0], end[1])]


def tap(x, y):
    return [(0, x, y), (60, x, y)]


def path(origin, points):
    """Upstream samples translated so the down sample lands on origin."""
    first = points[0]
    return [(t - first[0], origin[0] + x - first[1], origin[1] + y - first[2]) for t, x, y in points]


# Upstream swipeUp(area, 120, 40) travels 80 points.
OPEN = line((200, 680), (200, 600))
# The release lands on the backdrop, above the 200-point popup.
PAST_POPUP = line((200, 680), (200, 300), duration=240, steps=12)
# One displaced move followed at once by the lift, with no later move.
RELEASED_FLICK = [(0, 200, 680), (16, 200, 600), (17, 200, 600)]
IN_PLACE = [(0, 200, 680), (16, 200, 680), (32, 200, 680)]
OUTSIDE = tap(200, 200)

# The upstream release repeats the last move's position. The extra (1124) move at that position keeps
# Android's input resampler from extrapolating past it; the port skips one such stationary sample.
FLICK = [
    (1000, 100, 10),
    (1050, 120, 12),
    (1100, 200, 20),
    (1120, 240, 55),
    (1124, 240, 55),
    (1130, 240, 55),
]
PAST_LAST = [
    (1000, 100, 100),
    (1100, 200, 120),
    (1400, 300, 170),
    (1900, 400, 190),
    (1950, 400, 190),
]
UP_LEFT = [(0, 300, 300), (50, 280, 290), (100, 200, 220), (150, 140, 150), (170, 140, 150)]
CANCELED = [(1000, 100, 10), (1050, 100, 30), (1100, 100, 80), (1120, 100, 100)]


def case(key, file, number, scene, steps, platforms=("android",)):
    return {
        "key": key,
        "file": file,
        "line": number,
        "scene": scene,
        "steps": steps,
        "platforms": platforms,
    }


# Upstream steps swipeUp(area, 200, 130) and (200, 80) so slowly that distance alone decides. At
# 14 ms per point the release stays under 0.1 points per millisecond, also for the iOS pan driver,
# which cannot pause before it lifts.
def slow(distance):
    return line((200, 680), (200, 680 - distance), duration=distance * 14, steps=20)


# Each step is ("contact", tool, samples), ("key", name), ("wait", seconds) or ("mark", name).
# Observations between marks are judged separately by verify.py.
CASES = [
    case(
        "reenables-outside-press",
        AREA,
        946,
        "swipe-open-content",
        [("contact", "finger", OPEN), ("mark", "opened"), ("contact", "finger", OUTSIDE)],
        ("android", "ios"),
    ),
    *[
        case(
            f"release-click-{tool}",
            AREA,
            1010,
            "swipe-open",
            [("contact", tool, PAST_POPUP), ("wait", 1.5), ("mark", "opened")],
            ("android", "ios") if tool == "finger" else ("android",),
        )
        for tool in ("finger", "mouse", "stylus")
    ],
    *[
        case(
            f"released-flick-{tool}",
            AREA,
            1466,
            "swipe-open",
            [("contact", tool, RELEASED_FLICK), ("mark", "opened"), ("contact", tool, OUTSIDE)],
        )
        for tool in ("mouse", "finger")
    ],
    case(
        "released-flick-once",
        AREA,
        1515,
        "swipe-open",
        [("contact", "mouse", RELEASED_FLICK), ("wait", 1.0), ("mark", "opened")],
    ),
    case(
        "in-place-release",
        AREA,
        1608,
        "swipe-area-only",
        [("contact", "mouse", IN_PLACE), ("wait", 1.0), ("mark", "released")],
    ),
    case(
        "size-threshold",
        AREA,
        1336,
        "swipe-open",
        [
            ("contact", "finger", slow(70)),
            ("wait", 1.0),
            ("mark", "short"),
            ("contact", "finger", slow(120)),
            ("wait", 1.0),
        ],
        ("android", "ios"),
    ),
    case(
        "tap-content",
        VIEWPORT,
        689,
        "tap-content",
        [("contact", "finger", tap(200, 750)), ("wait", 0.8)],
        ("android", "ios"),
    ),
    *[
        case(
            f"ignore-{name}",
            VIEWPORT,
            number,
            f"ignore-{name}",
            [("contact", "finger", line((200, 730), (200, 770), duration=300, steps=10, hold=100))],
            ("android", "ios"),
        )
        for name, number in (
            ("bare", 745),
            ("layout-only", 745),
            ("drawer-axis", 841),
            ("cross-axis", 939),
            ("nested", 982),
        )
    ],
    case(
        "legacy-marker",
        VIEWPORT,
        1154,
        "legacy",
        [("contact", "finger", line((200, 730), (200, 810), duration=600, steps=20, hold=100))],
        ("android", "ios"),
    ),
    case(
        "event-target",
        VIEWPORT,
        458,
        "event-target",
        [("contact", "finger", line((60, 726), (60, 766), duration=300, steps=10, hold=100))],
        ("android", "ios"),
    ),
    case(
        "cross-axis-jitter",
        VIEWPORT,
        3231,
        "jitter",
        [("contact", "finger", [(0, 60, 730), (50, 64, 733), (150, 64, 758), (250, 64, 758)])],
        ("android", "ios"),
    ),
    case(
        "mixed-axis",
        VIEWPORT,
        3292,
        "mixed-axis",
        [("contact", "finger", line((140, 730), (110, 750), duration=200, steps=8))],
        ("android", "ios"),
    ),
    case(
        "page-scroll",
        VIEWPORT,
        1760,
        "page-scroll",
        [("contact", "finger", line((20, 694), (20, 664), duration=300, steps=10, hold=100))],
        ("android", "ios"),
    ),
    case(
        "portaled-combobox",
        VIEWPORT,
        1056,
        "portaled-combobox",
        [("scroll-list",), ("wait", 1.0)],
        ("android", "ios"),
    ),
    case(
        "horizontal-snaps",
        VIEWPORT,
        3660,
        "horizontal-snaps",
        [("contact", "mouse", [(0, 180, 330), (30, 179, 330), (80, 40, 330), (100, 40, 330)])],
    ),
    case(
        "diagonal-flick",
        VIEWPORT,
        3731,
        "diagonal-flick",
        [("contact", "mouse", path((100, 430), FLICK))],
    ),
    case(
        "diagonal-drag",
        VIEWPORT,
        3822,
        "diagonal-drag",
        [("contact", "mouse", path((300, 530), UP_LEFT))],
    ),
    case(
        "diagonal-flick-sequential",
        VIEWPORT,
        4073,
        "diagonal-flick-sequential",
        [("contact", "mouse", path((100, 530), FLICK))],
    ),
    case(
        "canceled-snap",
        VIEWPORT,
        4162,
        "canceled-snap",
        [("contact", "mouse", path((100, 520), CANCELED))],
    ),
    case(
        "past-last",
        VIEWPORT,
        4264,
        "past-last",
        [("contact", "mouse", path((60, 520), PAST_LAST))],
    ),
    case(
        "past-last-sequential",
        VIEWPORT,
        4351,
        "past-last-sequential",
        [("contact", "mouse", path((60, 520), PAST_LAST))],
    ),
    case(
        "zero-height",
        VIEWPORT,
        4485,
        "zero-height",
        [("contact", "mouse", [(0, 200, 520), (16, 200, 521), (60, 200, 560), (76, 200, 560)])],
    ),
    case(
        "invalid-snaps",
        VIEWPORT,
        4556,
        "invalid-snaps",
        [("contact", "mouse", [(0, 200, 430), (16, 200, 431), (80, 200, 570), (96, 200, 570)])],
    ),
    case(
        "content-stylus",
        VIEWPORT,
        1377,
        "content-target",
        [("contact", "stylus", line((200, 730), (200, 770), duration=300, steps=10, hold=100))],
    ),
    case(
        "content-mouse",
        VIEWPORT,
        1216,
        "content-target",
        [
            ("contact", "mouse", line((200, 730), (200, 770), duration=300, steps=10, hold=100)),
            ("mark", "mouse"),
            ("contact", "finger", line((200, 730), (200, 770), duration=300, steps=10, hold=100)),
        ],
    ),
    # Upstream's trigger.click() has no pointer. A mouse press and an accessibility activation are
    # the two installed ways to open from a trigger.
    case(
        "focus-default",
        POPUP,
        97,
        "focus-default",
        [("press-node", "mouse", "trigger"), ("mark", "opened")],
    ),
    case(
        "focus-activate",
        POPUP,
        97,
        "focus-default",
        [("click", "Open drawer"), ("mark", "opened")],
    ),
    case(
        "focus-popover",
        POPUP,
        97,
        "focus-popover",
        [("press-node", "mouse", "trigger"), ("mark", "opened")],
    ),
    case(
        "focus-menu",
        POPUP,
        97,
        "focus-menu",
        [("press-node", "mouse", "trigger"), ("mark", "opened")],
    ),
    # Upstream's user.click() is a mouse press, which gives the trigger focus before the drawer opens.
    case(
        "focus-disabled",
        POPUP,
        124,
        "focus-disabled",
        [("press-node", "mouse", "trigger"), ("mark", "opened")],
    ),
    case(
        "focus-keys",
        POPUP,
        145,
        "focus-keys",
        [
            # A soft keyboard turns a hardware letter into committed text before the app sees a key.
            ("without-ime",),
            ("press-node", "finger", "popup-input"),
            ("mark", "focused"),
            ("key", "DPAD_DOWN"),
            ("mark", "arrow"),
            ("key", "A"),
            ("mark", "letter"),
        ],
    ),
    case(
        "focus-keys-hosted",
        POPUP,
        145,
        "focus-keys-hosted",
        [
            ("without-ime",),
            ("press-node", "finger", "popup-input"),
            ("mark", "focused"),
            ("key", "DPAD_DOWN"),
            ("mark", "arrow"),
            ("key", "A"),
            ("mark", "letter"),
        ],
    ),
    # Upstream moves the child's button 5 and then 20 points down.
    case(
        "nested-swipe",
        VIEWPORT,
        1446,
        "nested-swipe",
        [("contact", "finger", [(0, 200, 730), (100, 200, 735), (200, 200, 750), (500, 200, 750), (520, 200, 750)])],
        platforms=("android", "ios"),
    ),
    # Upstream moves focus with the keyboard closed, so no input method is enabled here.
    case(
        "keyboard-transfer",
        KEYBOARD,
        2988,
        "keyboard-transfer",
        [("without-ime",), ("wait", 11), ("mark", "moved")],
    ),
    # The field's position is read before the drawer closes, then touched after it.
    case(
        "keyboard-closed",
        KEYBOARD,
        3932,
        "keyboard-closed",
        [
            ("locate", "inside"),
            ("press-node", "finger", "close"),
            ("mark", "closed"),
            ("press-located", "finger"),
            ("mark", "touched"),
        ],
    ),
    # Upstream lifts over the outside field after starting on the inside one.
    case(
        "keyboard-outside",
        KEYBOARD,
        3984,
        "keyboard-outside",
        [("drag-nodes", "finger", "inside", "outside"), ("mark", "lifted")],
    ),
    case(
        "swipe-virtual-click",
        AREA,
        1157,
        "swipe-virtual-click",
        [
            ("contact", "finger", OPEN),
            ("mark", "opened"),
            ("talkback-activate", "outside"),
            ("mark", "activated"),
        ],
    ),
    case(
        "nested-height-stretch",
        POPUP,
        238,
        "nested-height-stretch",
        [
            ("mark", "initial"),
            ("press-node", "mouse", "stretch"),
            ("wait", 0.6),
            ("mark", "stretched"),
        ],
    ),
]
