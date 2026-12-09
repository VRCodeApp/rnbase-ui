#!/usr/bin/env python3
"""Check a recording from run.py against the pinned Popover assertions.

verify.py --report OUT.json
"""

import json
import sys


def focused(mark, test_id, popup=None):
    assert mark["focused"] == [test_id], (mark["name"], mark["focused"])
    if popup is not None:
        assert ("popup" in mark["present"]) is popup, (mark["name"], mark["present"])


def marks(record):
    return {mark["name"]: mark for mark in record["marks"]}


def after(record, mark, kind):
    return [e for e in record["events"] if e["type"] == kind and e["n"] > mark["after"]]


def leaves_forward(record):
    """1162, 1351, 1458: Tab from the editor inside reaches the editor after the trigger."""
    seen = marks(record)
    focused(seen["inside"], "input-inside", popup=True)
    focused(seen["end"], "focus-target", popup=False)


def round_trip(record):
    """1287, 1378, 1484: Shift+Tab reaches the trigger, Tab returns into the open popup."""
    seen = marks(record)
    focused(seen["inside"], "input-inside", popup=True)
    focused(seen["trigger"], "trigger", popup=True)
    focused(seen["end"], "input-inside", popup=True)


def back_from_trigger(record):
    """1325: Shift+Tab from the focused trigger reaches the editor before it and closes."""
    seen = marks(record)
    focused(seen["trigger"], "trigger", popup=True)
    focused(seen["end"], "focus-target", popup=False)


def back_twice(record):
    """1416: from the default focus inside, two Shift+Tabs pass the trigger and close."""
    seen = marks(record)
    focused(seen["inside"], "input-inside", popup=True)
    focused(seen["trigger"], "trigger", popup=True)
    focused(seen["end"], "focus-target", popup=False)


def tab_out_of_popup(record):
    """1800: the mouse-opened popup holds focus, and Tab closes it onto the trigger."""
    seen = marks(record)
    focused(seen["opened"], "popup", popup=True)
    focused(seen["end"], "trigger", popup=False)
    assert closes(record) == [(False, "focus-out")], closes(record)


def tab_back_from_trigger(record):
    """1823: Shift+Tab from the focused trigger closes and keeps it focused."""
    seen = marks(record)
    focused(seen["opened"], "popup", popup=True)
    focused(seen["trigger"], "trigger", popup=True)
    focused(seen["end"], "trigger", popup=False)
    assert closes(record) == [(False, "focus-out")], closes(record)


def closes(record):
    return [(e["open"], e["reason"]) for e in record["events"] if e["type"] == "openChange" and not e["open"]]


def hidden_button(record):
    seen = marks(record)
    focused(seen["opened"], "hide-button", popup=True)
    focused(seen["end"], "popup", popup=True)
    assert "hide-button" not in seen["end"]["present"]


def pointer_removal(record):
    seen = marks(record)
    focused(seen["opened"], "remove", popup=True)
    focused(seen["removed"], "popup", popup=True)
    assert "remove" not in seen["removed"]["present"]
    assert "popup" not in seen["end"]["present"], seen["end"]
    changes = [(e["open"], e["reason"]) for e in record["events"] if e["type"] == "openChange"]
    assert changes == [(False, "outside-press")], changes


def toolbar_button(record):
    seen = marks(record)
    focused(seen["first"], "First")
    focused(seen["open"], "Open")
    focused(seen["inside"], "Inside")
    focused(seen["end"], "Inside")
    assert not after(record, seen["inside"], "blur")


def toolbar_input(record):
    seen = marks(record)
    focused(seen["focused"], "caret-input")
    focused(seen["end"], "caret-input")
    carets = [(e["start"], e["end"]) for e in record["events"] if e["type"] == "selection"]
    before = [(e["start"], e["end"]) for e in record["events"]
              if e["type"] == "selection" and e["n"] <= seen["focused"]["after"]]
    assert before[-1] == (0, 0), carets
    assert carets[-1] == (1, 1), carets
    assert not any(e.get("name") == "Last" for e in record["events"])


def nested_menu_keys(record):
    """606: the popover stays open when its nested menu opens from Enter."""
    seen = marks(record)
    focused(seen["opened"], "nested-trigger", popup=True)
    assert "menu-popup" in seen["end"]["present"] and "popup" in seen["end"]["present"], seen["end"]
    assert [(e["open"]) for e in record["events"] if e["type"] == "openChange"] == [True]


def outside_focus(record):
    """1647: focus leaving for the page behind closes the popup."""
    seen = marks(record)
    focused(seen["inside"], "inside", popup=True)
    focused(seen["end"], "outside", popup=False)
    assert closes(record) == [(False, "focus-out")], closes(record)


def menu_tab_out(record):
    """1680: Tab from a nested menu reaches the next element and keeps the popover."""
    seen = marks(record)
    focused(seen["menu"], "menu-popup", popup=True)
    focused(seen["end"], "after", popup=True)
    assert "menu-popup" not in seen["end"]["present"], seen["end"]


def portal_gone(record):
    """3781: Escape closes the parent after a nested popover lost its portal and then closed."""
    seen = marks(record)
    focused(seen["inside"], "inside-parent", popup=True)
    assert "popup" not in seen["end"]["present"], seen["end"]
    assert closes(record) == [(False, "escape-key")], closes(record)


def two_triggers(record):
    """271: Escape closes the card, and focusing the other trigger opens it again."""
    seen = marks(record)
    focused(seen["first"], "trigger", popup=True)
    focused(seen["closed"], "trigger", popup=False)
    focused(seen["end"], "trigger-2", popup=True)
    changes = [(e["open"], e["reason"]) for e in record["events"] if e["type"] == "openChange"]
    assert changes == [(True, "trigger-focus"), (False, "escape-key"), (True, "trigger-focus")], changes


def changes(record, kind="openChange"):
    return [(e["open"], e["reason"]) for e in record["events"] if e["type"] == kind]


def present(mark, *ids, absent=()):
    for test_id in ids:
        assert test_id in mark["present"], (mark["name"], test_id, mark["present"])
    for test_id in absent:
        assert test_id not in mark["present"], (mark["name"], test_id, mark["present"])


def release_leave(record):
    """A hover-opened card survives two presses of a still mouse, and closes when the mouse leaves."""
    seen = marks(record)
    present(seen["first"], "popup")
    present(seen["second"], "popup")
    present(seen["end"], absent=("popup",))
    assert changes(record) == [(True, "trigger-hover"), (False, "trigger-hover")], changes(record)


def line_geometry(record):
    """The window rects the app logged: the positioner's, and each wrapped line of the trigger."""
    event = [e for e in record["events"] if e["type"] == "geometry"][-1]
    trigger = event["trigger"]
    lines = [{"left": trigger["x"] + line["x"], "top": trigger["y"] + line["y"],
              "right": trigger["x"] + line["x"] + line["width"],
              "bottom": trigger["y"] + line["y"] + line["height"]} for line in event["lines"]]
    return event["positioner"], lines


def against_line(positioner, line, y):
    # expectWithin's one pixel, and the pinned 10 either side of the line.
    assert abs(positioner["y"] - y) <= 1, (positioner["y"], y, line)
    assert line["left"] - 10 <= positioner["x"] <= line["right"] + 10, (positioner["x"], line)


def card_lines_scroll(record):
    """237: after a scroll, a hover on the second line puts the card 5 under that line."""
    assert [e["y"] for e in record["events"] if e["type"] == "scroll"][-1] == 1000
    assert changes(record) == [(True, "trigger-hover")], changes(record)
    positioner, lines = line_geometry(record)
    assert len(lines) > 1
    against_line(positioner, lines[1], lines[1]["bottom"] + 5)


def card_lines_focus(record):
    """721: a focus open puts a top card 5 above the first line."""
    assert changes(record) == [(True, "trigger-focus")], changes(record)
    positioner, lines = line_geometry(record)
    assert len(lines) > 1
    against_line(positioner, lines[0], lines[0]["top"] - positioner["height"] - 5)
    assert positioner["height"] == 40


def card_lines_hover_focus(record):
    """771: a hover on the second line that the owner ignores leaves a later focus open on the first."""
    requests = [(e["open"], e["reason"]) for e in record["events"] if e["type"] == "request"]
    assert requests[0] == (True, "trigger-hover"), requests
    assert changes(record) == [(True, "trigger-focus")], changes(record)
    positioner, lines = line_geometry(record)
    assert len(lines) > 2
    against_line(positioner, lines[0], lines[0]["top"] - positioner["height"] - 5)
    assert positioner["height"] == 40


def hint_escape(record):
    """1688, 885: one Escape close, reporting the trigger of a popup that was open by default."""
    seen = marks(record)
    present(seen["opened"], "popup")
    assert seen["opened"]["focused"] == [], seen["opened"]["focused"]
    present(seen["end"], absent=("popup",))
    reported = [(e["open"], e["reason"], e["firstTrigger"]) for e in record["events"] if e["type"] == "openChange"]
    assert reported == [(False, "escape-key", True)], reported


def hover_click(record):
    """152: a click before the hover delay opens, and Close returns focus to the trigger."""
    seen = marks(record)
    present(seen["opened"], "popup", "close")
    focused(seen["end"], "trigger", popup=False)
    assert changes(record) == [(True, "trigger-press"), (False, "close-press")], changes(record)


def hover_press_inside(record):
    """192: a press inside keeps this open after a leave, but not the next hover open."""
    seen = marks(record)
    for name in ("first", "pressed", "held", "again"):
        present(seen[name], "popup")
    present(seen["escaped"], absent=("popup",))
    present(seen["end"], absent=("popup",))
    assert changes(record) == [(True, "trigger-hover"), (False, "escape-key"),
                               (True, "trigger-hover"), (False, "trigger-hover")], changes(record)


def hover_no_focus(record):
    """1093: a hover open leaves focus where it was."""
    seen = marks(record)
    focused(seen["focused"], "trigger", popup=False)
    focused(seen["end"], "trigger", popup=True)
    present(seen["end"], "close")
    assert changes(record) == [(True, "trigger-hover")], changes(record)


def hover_keeps_focus(record):
    """1114: a hover open and close leave the other editor focused."""
    seen = marks(record)
    focused(seen["focused"], "last-input", popup=False)
    focused(seen["opened"], "last-input", popup=True)
    focused(seen["end"], "last-input", popup=False)
    assert changes(record) == [(True, "trigger-hover"), (False, "trigger-hover")], changes(record)


def hover_reopen(record):
    """2507: after an early click and Close, hovering opens it again."""
    seen = marks(record)
    present(seen["opened"], "popup", "close")
    present(seen["closed"], absent=("popup",))
    present(seen["end"], "popup")
    # The early click is accepted as a press and does not close the hover-opened popup.
    assert changes(record) == [(True, "trigger-hover"), (True, "trigger-press"), (False, "close-press"),
                               (True, "trigger-hover")], changes(record)


def popover_card(record):
    """3478: Escape from the popover closes it and the hover-opened card inside it."""
    seen = marks(record)
    focused(seen["inside"], "inside", popup=True)
    focused(seen["opened"], "inside", popup=True)
    present(seen["opened"], "card")
    present(seen["end"], absent=("popup", "card"))
    assert closes(record) == [(False, "escape-key")], closes(record)


def popover_tooltip(record):
    """3527: moving to a tooltip popup closes the hover-opened popover around its trigger."""
    seen = marks(record)
    present(seen["opened"], "popup", "tooltip")
    present(seen["end"], absent=("popup",))
    assert changes(record) == [(True, "trigger-hover"), (False, "trigger-hover")], changes(record)


def card_reopen(record):
    """492: hovering opens the card again after Escape."""
    seen = marks(record)
    present(seen["opened"], "popup")
    present(seen["closed"], absent=("popup",))
    present(seen["end"], "popup")
    assert changes(record) == [(True, "trigger-hover"), (False, "escape-key"),
                               (True, "trigger-hover")], changes(record)


def card_nested_press(record):
    """637: a press from the child popup to outside closes neither card."""
    seen = marks(record)
    present(seen["opened"], "parent", "child", "outside")
    present(seen["end"], "parent", "child")
    assert changes(record) == [] and changes(record, "childChange") == [], record["events"]


def nested_tooltip(record):
    """3037: the outer tooltip does not open while the pointer rests on the nested trigger."""
    seen = marks(record)
    present(seen["end"], "inner", absent=("outer-popup",))
    assert changes(record) == [], changes(record)


def trigger_unmount(record):
    """580: Close returns focus to the element focused before the trigger left."""
    seen = marks(record)
    focused(seen["focused"], "fallback", popup=False)
    present(seen["opened"], "popup", "close", absent=("trigger",))
    focused(seen["end"], "fallback", popup=False)


def virtual_click(record):
    """468: an accessibility click outside closes a keyboard reopen that followed a touch."""
    seen = marks(record)
    present(seen["opened"], "popup")
    present(seen["closed"], absent=("popup",))
    present(seen["reopened"], "popup")
    present(seen["end"], absent=("popup",))
    assert changes(record) == [(True, "trigger-press"), (False, "escape-key"), (True, "trigger-press"),
                               (False, "outside-press")], changes(record)


def dialog_after(record, submits):
    seen = marks(record)
    focused(seen["opened"], "dialog-input")
    present(seen["opened"], "popup", "dialog")
    present(seen["end"], "popup", "dialog")
    assert len([e for e in record["events"] if e["type"] == "submit"]) == submits, record["events"]
    assert changes(record) == [], changes(record)


def dialog_button(record):
    """2915: pressing a button in a dialog opened after the popover keeps both."""
    dialog_after(record, 0)
    assert [e["name"] for e in record["events"] if e["type"] == "click"] == ["inside-dialog"], record["events"]


def dialog_enter(record):
    """2915: Enter in the dialog's form input submits once and keeps both."""
    dialog_after(record, 1)


def focus_parent(record):
    """3910: Escape from the parent closes the kept-mounted child first, then the parent."""
    seen = marks(record)
    present(seen["parent"], "popup", absent=("child",))
    focused(seen["inside"], "inside-parent", popup=True)
    present(seen["inside"], "child")
    present(seen["first"], "popup", absent=("child",))
    present(seen["end"], absent=("popup", "child"))
    assert changes(record, "childChange") == [(True, "trigger-press"), (False, "escape-key")], record["events"]
    assert closes(record) == [(False, "escape-key")], closes(record)


def card_lines_reopen_during_close(record):
    """357: re-anchors to a newly entered line while reopening during close transition."""
    assert changes(record) == [(True, "trigger-hover"), (False, "trigger-hover"), (True, "trigger-hover")], changes(record)
    geometries = [e for e in record["events"] if e["type"] == "geometry"]
    assert len(geometries) >= 2, geometries
    first_pos = geometries[0]["positioner"]
    first_lines = [{
        "left": geometries[0]["trigger"]["x"] + l["x"],
        "top": geometries[0]["trigger"]["y"] + l["y"],
        "right": geometries[0]["trigger"]["x"] + l["x"] + l["width"],
        "bottom": geometries[0]["trigger"]["y"] + l["y"] + l["height"],
    } for l in geometries[0]["lines"]]
    last_pos, last_lines = line_geometry(record)
    assert len(last_lines) > 2, last_lines
    against_line(first_pos, first_lines[0], first_lines[0]["bottom"] + 5)
    against_line(last_pos, last_lines[1], last_lines[1]["bottom"] + 5)


def card_state_at(record, mark):
    states = [e for e in record["events"] if e["type"] == "cardState" and e["n"] <= mark["after"]]
    assert states, record["events"]
    return states[-1]


def card_detached_handoff_during_close(record):
    """588: opens immediately when entering trigger B during trigger A close transition."""
    seen = marks(record)
    s_open = card_state_at(record, seen["opened-a"])
    s_end = card_state_at(record, seen["ending-a"])
    s_b = card_state_at(record, seen["after-b"])
    assert s_open["open"] is True and s_open["payload"] == 1, s_open
    assert s_end["open"] is False and s_end["ending"] is True, s_end
    assert s_b["open"] is True and s_b["payload"] == 2, s_b


def card_detached_delay_after_close(record):
    """649: still respects trigger B open delay after trigger A close transition finishes."""
    seen = marks(record)
    s_open = card_state_at(record, seen["opened-a"])
    s_end = card_state_at(record, seen["ending-a"])
    s_unmount = card_state_at(record, seen["unmounted"])
    s_early = card_state_at(record, seen["early-b"])
    s_delay = card_state_at(record, seen["after-delay-b"])
    assert s_open["open"] is True and s_open["payload"] == 1, s_open
    assert s_end["open"] is False and s_end["ending"] is True, s_end
    assert s_unmount["open"] is False and s_unmount["ending"] is False, s_unmount
    assert s_early["open"] is False, s_early
    assert s_delay["open"] is True and s_delay["payload"] == 2, s_delay


def card_detached_reenter_during_close(record):
    """726: reopens immediately when re-hovering trigger A during its close transition."""
    seen = marks(record)
    s_open = card_state_at(record, seen["opened-a"])
    s_end = card_state_at(record, seen["ending-a"])
    s_reopen = card_state_at(record, seen["reopened-a"])
    assert s_open["open"] is True and s_open["payload"] == 1, s_open
    assert s_end["open"] is False and s_end["ending"] is True, s_end
    assert s_reopen["open"] is True and s_reopen["payload"] == 1, s_reopen


def card_detached_delay_after_lifecycle(record):
    """786: respects open delay on later same-trigger hovers after close lifecycle finishes."""
    seen = marks(record)
    s_open = card_state_at(record, seen["opened-a"])
    s_reopen = card_state_at(record, seen["reopened-a"])
    s_unmount = card_state_at(record, seen["unmounted"])
    s_early = card_state_at(record, seen["early-a"])
    s_delay = card_state_at(record, seen["after-delay-a"])
    assert s_open["open"] is True and s_open["payload"] == 1, s_open
    assert s_reopen["open"] is True and s_reopen["payload"] == 1, s_reopen
    assert s_unmount["open"] is False and s_unmount["ending"] is False, s_unmount
    assert s_early["open"] is False, s_early
    assert s_delay["open"] is True and s_delay["payload"] == 1, s_delay


CHECKS = {
    "trigger-unmount": trigger_unmount,
    "virtual-click": virtual_click,
    "release-leave": release_leave,
    "card-lines-scroll": card_lines_scroll,
    "card-lines-focus": card_lines_focus,
    "card-lines-hover-focus": card_lines_hover_focus,
    "dialog-after.button": dialog_button,
    "dialog-after.enter": dialog_enter,
    "focus-parent": focus_parent,
    "tooltip-escape": hint_escape,
    "card-escape": hint_escape,
    "hover-click": hover_click,
    "hover-press-inside": hover_press_inside,
    "hover-no-focus": hover_no_focus,
    "hover-keeps-focus": hover_keeps_focus,
    "hover-reopen": hover_reopen,
    "popover-card": popover_card,
    "popover-tooltip": popover_tooltip,
    "card-reopen": card_reopen,
    "card-nested-press": card_nested_press,
    "nested-tooltip": nested_tooltip,
    "nested-menu-keys": nested_menu_keys,
    "outside-focus": outside_focus,
    "menu-tab-out": menu_tab_out,
    "portal-gone": portal_gone,
    "card-two-triggers": two_triggers,
    "forward": leaves_forward,
    "forward-past-editor": leaves_forward,
    "preceding-forward": leaves_forward,
    "backward-then-forward": round_trip,
    "between-backward-then-forward": round_trip,
    "preceding-backward-then-forward": round_trip,
    "backward-from-trigger": back_from_trigger,
    "between-backward-twice": back_twice,
    "popup-tab-out": tab_out_of_popup,
    "trigger-tab-back": tab_back_from_trigger,
    "hidden-button": hidden_button,
    "pointer-removal": pointer_removal,
    "toolbar-button": toolbar_button,
    "toolbar-input": toolbar_input,
    "card-lines-reopen-during-close": card_lines_reopen_during_close,
    "card-detached-handoff-during-close": card_detached_handoff_during_close,
    "card-detached-delay-after-close": card_detached_delay_after_close,
    "card-detached-reenter-during-close": card_detached_reenter_during_close,
    "card-detached-delay-after-lifecycle": card_detached_delay_after_lifecycle,
}


def check(key, record):
    assert "error" not in record, record["error"]
    ready = record["events"][0]
    assert ready["type"] == "ready" and ready["fabric"], ready
    CHECKS.get(key, CHECKS.get(key.split(".")[0]))(record)


def report(records):
    failed = []
    for key, record in records.items():
        try:
            check(key, record)
            print("pass", key)
        except (AssertionError, KeyError, IndexError) as error:
            failed.append(key)
            print("FAIL", key, repr(error)[:200])
    return failed


if __name__ == "__main__":
    assert sys.argv[1] == "--report"
    with open(sys.argv[2]) as handle:
        sys.exit(1 if report(json.load(handle)) else 0)
