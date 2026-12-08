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


CHECKS = {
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
}


def check(key, record):
    assert "error" not in record, record["error"]
    ready = record["events"][0]
    assert ready["type"] == "ready" and ready["fabric"], ready
    CHECKS[key.split(".")[0]](record)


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
