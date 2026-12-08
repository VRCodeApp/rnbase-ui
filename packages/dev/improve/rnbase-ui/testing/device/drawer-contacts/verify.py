#!/usr/bin/env python3
"""Judge recorded replays against each pinned declaration's assertions.

verify.py records.json            fails unless every record passes
verify.py --report records.json   prints each record's result without failing
"""

import json
import sys


class View:
    def __init__(self, record):
        self.record = record
        self.events = record["events"]
        self.marks = {mark["name"]: mark for mark in record["marks"]}

    def of(self, kind, after=0, until=float("inf")):
        return [e for e in self.events if e["type"] == kind and after < e["n"] <= until]

    @property
    def opens(self):
        return [(e["open"], e["reason"]) for e in self.of("openChange")]

    @property
    def snaps(self):
        return [e["point"] for e in self.of("snapChange")]

    def swiped(self, **window):
        return any(e["swiping"] for e in self.of("backdrop", **window))

    @property
    def ended(self):
        return any(e["ending"] or e["dismiss"] for e in self.of("popup"))

    def area(self, until=float("inf")):
        return self.of("area", until=until)[-1]

    def shows(self, text, mark=None):
        visible = self.marks[mark]["visible"] if mark else self.record["visible"]
        return text in visible


OPENED = (True, "swipe")
OUTSIDE = (False, "outside-press")


def outside_dismissal(v):
    after = v.marks["opened"]["after"]
    return {
        "opens by swipe, then one outside press closes": v.opens == [OPENED, OUTSIDE],
        "area is open and idle after the swipe": v.area(after)["open"] and not v.area(after)["swiping"],
        "popup is visible after the swipe": v.shows("Drawer popup", "opened"),
        "popup is gone after the outside press": not v.shows("Drawer popup"),
        "area reports closed": v.area()["closed"],
    }


def stays_open(v):
    return {
        "one swipe open request and no other": v.opens == [OPENED],
        "area is open and idle": v.area()["open"] and not v.area()["swiping"],
        "popup stays visible": v.shows("Drawer popup"),
    }


def in_place(v):
    return {
        "no open request": v.opens == [],
        "area never opens": not any(e["open"] for e in v.of("area")),
        "area reports closed": v.area()["closed"],
    }


def size_threshold(v):
    short = v.marks["short"]["after"]
    return {
        "short swipe leaves the area closed": v.area(short)["closed"],
        "short swipe leaves no popup": not v.shows("Drawer popup", "short"),
        "long swipe opens": v.area()["open"] and v.shows("Drawer popup"),
        "one swipe open request and no other": v.opens == [OPENED],
    }


def settles(point):
    def check(v):
        return {
            "no open request": v.opens == [],
            "no close snap point": None not in v.snaps,
            f"requests {point}": point in v.snaps,
            "popup never marks ending or dismissed": not v.ended,
        }

    return check


def swipes(v):
    return {"backdrop reports swiping": v.swiped()}


def idle(v):
    return {"backdrop never reports swiping": not v.swiped(), "no open request": v.opens == []}


def closes(v):
    return {"requests a close": any(not open for open, _ in v.opens)}


CHECKS = {
    "reenables-outside-press": outside_dismissal,
    "release-click-finger": stays_open,
    "release-click-mouse": stays_open,
    "release-click-stylus": stays_open,
    "released-flick-mouse": outside_dismissal,
    "released-flick-finger": outside_dismissal,
    "released-flick-once": stays_open,
    "in-place-release": in_place,
    "size-threshold": size_threshold,
    "tap-content": lambda v: {"one click": len(v.of("click")) == 1, **idle(v)},
    "ignore-bare": idle,
    "ignore-layout-only": idle,
    "ignore-drawer-axis": idle,
    "ignore-cross-axis": swipes,
    "ignore-nested": idle,
    "legacy-marker": lambda v: {**swipes(v), "no open request": v.opens == []},
    "event-target": swipes,
    "cross-axis-jitter": swipes,
    "mixed-axis": lambda v: {"backdrop never reports swiping": not v.swiped()},
    "page-scroll": swipes,
    "portaled-combobox": lambda v: {
        **idle(v),
        "list scrolled": any(e["y"] > 0 for e in v.of("scroll") if e["name"] == "combo-list"),
        "list stays visible": any(item in v.record["visible"] for item in ("Fig", "Grape", "Lime")),
    },
    "horizontal-snaps": closes,
    "diagonal-flick": settles("100px"),
    "diagonal-drag": settles("200px"),
    "diagonal-flick-sequential": settles("100px"),
    "canceled-snap": lambda v: {
        "requests the close snap point": None in v.snaps,
        "no open request": v.opens == [],
        "popup never marks ending or dismissed": not v.ended,
    },
    "past-last": settles("100px"),
    "past-last-sequential": settles("100px"),
    "zero-height": lambda v: {"no open request": v.opens == []},
    "invalid-snaps": closes,
    "content-stylus": idle,
    "content-mouse": lambda v: {
        "mouse drag stays idle": not v.swiped(until=v.marks["mouse"]["after"]),
        "finger drag on the same content swipes": v.swiped(after=v.marks["mouse"]["after"]),
        "no open request": v.opens == [],
    },
}


def opened_by_trigger(v):
    return {
        "one trigger open": v.opens == [(True, "trigger-press")],
        "popup is visible": v.shows("Drawer popup", "opened"),
    }


def default_focus(v):
    return {
        **opened_by_trigger(v),
        "popup holds input focus": v.marks["opened"]["focused"] == ["popup"],
        "popup editor never takes focus": not [e for e in v.of("focus") if e["name"] == "popup-input"],
    }


CHECKS["focus-default"] = default_focus
CHECKS["focus-activate"] = default_focus
# No declaration: the record is compared between packages.
for neighbor in ("focus-popover", "focus-menu"):
    CHECKS[neighbor] = lambda v: {"popup opens": v.shows("Neighbor popup", "opened")}
CHECKS["focus-disabled"] = lambda v: {
    **opened_by_trigger(v),
    "trigger holds input focus": v.marks["opened"]["focused"] == ["trigger"],
    "nothing in the popup takes focus": not [
        e for e in v.of("focus") if e["name"] in ("popup", "popup-input")
    ],
}


def keys(v, kind, after, until):
    return [e["name"] for e in v.of(kind, after=after, until=until)]


def key_propagation(v):
    focused, arrow, letter = (v.marks[name] for name in ("focused", "arrow", "letter"))
    return {
        "popup editor holds input focus": focused["focused"] == ["popup-input"],
        "editor receives ArrowDown": keys(v, "fieldKey", focused["after"], arrow["after"])
        == ["ArrowDown"],
        "ArrowDown stays inside the popup": "ArrowDown" not in keys(v, "outerKey", 0, float("inf")),
        "editor receives a": keys(v, "fieldKey", arrow["after"], letter["after"]) == ["a"],
        "a reaches the outer View": keys(v, "outerKey", arrow["after"], letter["after"]) == ["a"],
    }


CHECKS["focus-keys"] = key_propagation
CHECKS["focus-keys-hosted"] = key_propagation
CHECKS["swipe-virtual-click"] = lambda v: {
    **outside_dismissal(v),
    "outside button activated once": len(v.of("outsidePress")) == 1,
}
def nested_height_stretch(v):
    initial = v.marks["initial"]["after"]
    initial_layouts = [e["height"] for e in v.of("popup-layout", until=initial) if e["height"] > 0]
    stretched_layouts = [e["height"] for e in v.of("popup-layout", after=initial)]
    initial_snaps = v.of("parent-snap", until=initial)
    final_snaps = v.of("parent-snap")
    return {
        "initial popup height is ~100 and snap translateY matches ~50": bool(initial_layouts)
        and abs(initial_layouts[-1] - 100) < 2
        and bool(initial_snaps)
        and abs(initial_snaps[-1]["translateY"] - (initial_layouts[-1] - 50)) < 2,
        "popup layout stretches to ~150 while snap translateY stays ~50": bool(stretched_layouts)
        and abs(stretched_layouts[-1] - 150) < 2
        and bool(final_snaps)
        and abs(final_snaps[-1]["translateY"] - (initial_layouts[-1] - 50)) < 2,
    }


CHECKS["nested-height-stretch"] = nested_height_stretch


def nested_threshold(v):
    moves = [e for e in v.of("touch") if e["phase"] == "move"]
    first_move, end = moves[0]["n"], [e for e in v.of("touch") if e["phase"] == "end"][-1]["n"]

    def marked(part, key, **window):
        return any(e[key] for e in v.of(part, **window))

    return {
        "no viewport is marked as holding a nested dialog": not marked("parent-viewport", "nestedDialogOpen")
        and not marked("child-viewport", "nestedDialogOpen"),
        "parent is unmarked before movement": not marked("parent-popup", "nestedSwiping", until=first_move),
        "parent is marked while the contact moves": marked(
            "parent-popup", "nestedSwiping", after=first_move, until=end
        ),
    }


CHECKS["nested-swipe"] = nested_threshold


def focus_events(v, name, kind="focus"):
    return [e for e in v.of(kind) if e["name"] == name]


CHECKS["keyboard-transfer"] = lambda v: {
    "second field takes focus once": len(focus_events(v, "second")) == 1,
    "second field never blurs": focus_events(v, "second", "blur") == [],
    "second field holds focus": v.marks["moved"]["focused"] == ["second"],
}
CHECKS["keyboard-closed"] = lambda v: {
    "drawer closed and stayed mounted": v.opens == [(False, "close-press")]
    and any(not e["open"] for e in v.of("popup")),
    "retained field takes no focus after closing": [
        e for e in focus_events(v, "inside") if e["n"] > v.marks["closed"]["after"]
    ]
    == []
    and v.marks["touched"]["focused"] != ["inside"],
}
def no_focus_after_touch(v, name):
    down = v.of("touch")[0]["n"]
    return not [e for e in focus_events(v, name) if e["n"] > down]


# Android can give the first field focus at launch, before any contact.
CHECKS["keyboard-outside"] = lambda v: {
    "inside field takes no focus": focus_events(v, "inside") == []
    and "inside" not in v.marks["lifted"]["focused"],
    "outside field takes no focus from the contact": no_focus_after_touch(v, "outside"),
}


def judge(record):
    view = View(record)
    ready = view.of("ready")
    checks = {"ran on Fabric": bool(ready) and ready[0]["fabric"]}
    checks.update(CHECKS[record["key"]](view))
    return checks


def main():
    report = "--report" in sys.argv
    failed = []
    for path in (a for a in sys.argv[1:] if a != "--report"):
        with open(path) as handle:
            records = json.load(handle)
        for key, record in records.items():
            misses = [name for name, passed in judge(record).items() if not passed]
            print(("FAIL" if misses else "pass"), key, "; ".join(misses))
            if misses:
                failed.append(key)
    if failed and not report:
        sys.exit(1)


if __name__ == "__main__":
    main()
