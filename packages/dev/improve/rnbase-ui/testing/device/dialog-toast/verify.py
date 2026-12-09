#!/usr/bin/env python3
"""Check every recorded Dialog and Toast case against its upstream assertions."""

import argparse
import json
import pathlib
import sys


def mark(record, name):
    return next(m for m in record["marks"] if m["name"] == name)


def changes(record, owner=None):
    return [
        (e["open"], e["reason"])
        for e in record["events"]
        if e["type"] == "openChange" and (owner is None or e.get("owner") == owner)
    ]


def check(key, record):
    if "error" in record:
        raise AssertionError(record["error"])

    if key == "modal-tab-plain":
        assert mark(record, "opened")["focused"] == ["first"], mark(record, "opened")
        assert mark(record, "after-tab-1")["focused"] == ["second"], mark(record, "after-tab-1")
        assert mark(record, "after-tab-2")["focused"] == ["first"], mark(record, "after-tab-2")
        assert mark(record, "after-shift-tab-1")["focused"] == ["second"], mark(record, "after-shift-tab-1")
        assert mark(record, "after-shift-tab-2")["focused"] == ["first"], mark(record, "after-shift-tab-2")
        after = mark(record, "after-backdrop-click")
        assert "popup" not in after["present"], after
        assert changes(record, "dialog") == [(True, "trigger-press"), (False, "outside-press")], changes(record)
        return

    if key == "modal-tab-single":
        for name in ("opened", "after-tab-1", "after-tab-2", "after-shift-tab-1", "after-shift-tab-2"):
            m = mark(record, name)
            assert m["focused"] == ["close"], (name, m)
        return

    if key == "modal-tab-from-menu":
        for name in ("opened", "after-shift-tab-1", "after-shift-tab-2", "after-tab-1", "after-tab-2"):
            m = mark(record, name)
            assert m["focused"] == ["dialog-button"], (name, m)
            assert "dialog-popup" in m["present"], (name, m)
            assert "menu-popup" in m["present"], (name, m)
        assert changes(record, "menu") == [(True, "trigger-press")], changes(record, "menu")
        assert changes(record, "dialog") == [(True, "trigger-press")], changes(record, "dialog")
        return

    if key == "dialog-contents-initial":
        assert mark(record, "opened")["focused"] == ["dialog-input"], mark(record, "opened")
        return

    if key == "dialog-contents-trap":
        assert mark(record, "initial")["focused"] == ["first-input"], mark(record, "initial")
        assert mark(record, "after-tab-1")["focused"] == ["second-button"], mark(record, "after-tab-1")
        assert mark(record, "after-tab-2")["focused"] == ["first-input"], mark(record, "after-tab-2")
        assert mark(record, "after-shift-tab")["focused"] == ["second-button"], mark(record, "after-shift-tab")
        return

    if key.startswith("dialog-return-"):
        # Pressing a trigger does not focus it on Android, which is the premise of the unfocused variant.
        pressed = mark(record, "source-open")
        assert "source-trigger" not in pressed["focused"], pressed
        assert not [
            e for e in record["events"]
            if e["type"] == "focus" and e["name"] == "source-trigger" and e["n"] <= pressed["after"]
        ], record["events"]
        assert mark(record, "opened")["focused"] == ["close"], mark(record, "opened")
        closed = mark(record, "closed")
        assert "popup" not in closed["present"], closed
        assert closed["focused"] == ["source-trigger"], closed
        return

    if key == "dialog-no-default-popover-return":
        assert mark(record, "opened")["focused"] == ["close"], mark(record, "opened")
        closed = mark(record, "closed")
        assert "popup" not in closed["present"], closed
        assert "tip" not in closed["focused"], closed
        return

    if key.startswith("dialog-drag-outside-"):
        after_drag = mark(record, "after-drag")
        assert "popup" in after_drag["present"], after_drag
        drag_events = [
            e for e in record["events"] if e["type"] == "openChange" and e["n"] <= after_drag["after"]
        ]
        assert drag_events == [], drag_events
        after_click = mark(record, "after-click")
        assert "popup" not in after_click["present"], after_click
        assert changes(record, "dialog") == [(False, "outside-press")], changes(record)
        return

    if key.startswith("dialog-remove-"):
        assert mark(record, "initial")["focused"] == ["remove"], mark(record, "initial")
        after_remove = mark(record, "after-remove")
        assert "remove" not in after_remove["present"], after_remove
        assert after_remove["focused"] == ["popup"], after_remove
        after_outside = mark(record, "after-outside")
        assert "popup" not in after_outside["present"], after_outside
        assert changes(record, "dialog") == [(False, "outside-press")], changes(record)
        return

    if key == "dialog-scroll-trap":
        for name in ("initial", "after-tab-1", "after-tab-2", "after-shift-tab"):
            m = mark(record, name)
            assert m["focusedInPopup"], (name, m)
        return

    if key == "dialog-confirm-return":
        assert mark(record, "typed")["focused"] == ["textarea"], mark(record, "typed")
        assert mark(record, "confirm-open")["focused"] == ["go-back"], mark(record, "confirm-open")
        closed = mark(record, "confirm-closed")
        assert "go-back" not in closed["present"], closed
        assert closed["focused"] == ["textarea"], closed
        return

    if key == "dialog-no-nonmodal-leak":
        assert mark(record, "field-focused")["focused"] == ["nonmodal-field"], mark(record, "field-focused")
        assert mark(record, "confirm-open")["focused"] == ["go-back"], mark(record, "confirm-open")
        closed = mark(record, "confirm-closed")
        assert "go-back" not in closed["present"], closed
        assert "nonmodal-field" not in closed["focused"], closed
        return

    if key == "toast-index-key-focus":
        assert mark(record, "on-root-0")["focused"] == ["root-0"], mark(record, "on-root-0")
        assert mark(record, "after-escape")["focused"] == ["root-1"], mark(record, "after-escape")
        return

    if key == "toast-portal-escape":
        assert mark(record, "on-portaled")["focused"] == ["portaled"], mark(record, "on-portaled")
        after = mark(record, "after-escape")
        assert "root" in after["present"], after
        assert after["focused"] == ["portaled"], after
        return

    if key == "toast-blur-focus-timer":
        window = [e for e in record["events"] if e["type"] == "toastWindow"]
        assert [e["event"] for e in window[-2:]] == ["blur", "focus"], window
        assert window[-1]["sawBlur"], window
        closed_events = [e for e in record["events"] if e["type"] == "toastClosed"]
        assert [e["id"] for e in closed_events] == ["focus-added"], closed_events
        assert closed_events[0]["n"] > window[-1]["n"], (closed_events, window)
        assert "root" in mark(record, "after-focus")["present"], mark(record, "after-focus")
        assert "root" not in mark(record, "after-timeout")["present"], mark(record, "after-timeout")
        return

    if key in ("toast-hover-blur-leave", "toast-viewport-blur-window"):
        events = record["events"]
        blur = [e for e in events if e["type"] == "window" and e["state"] == "blur"][-1]
        focus = [e for e in events if e["type"] == "window" and e["state"] == "focus"][-1]
        # Upstream advances 10 s; the 5 s toast must outlive that while the window is blurred.
        assert focus["t"] - blur["t"] >= 10000, (blur, focus)
        closed = [e for e in events if e["type"] == "toastClosed"]
        assert [e["n"] > focus["n"] for e in closed] == [True], (closed, focus)
        if key == "toast-hover-blur-leave":
            assert any(e["type"] == "pointerEnter" and e["n"] < blur["n"] for e in events), events
            assert any(e["type"] == "pointerLeave" and e["n"] > blur["n"] for e in events), events
        else:
            assert mark(record, "viewport-focused")["focused"] == ["viewport"], mark(record, "viewport-focused")
            # The viewport loses focus while the window is still blurred.
            assert any(
                e["type"] == "blur" and e["name"] == "viewport" and blur["n"] < e["n"] < focus["n"]
                for e in events
            ), events
        return

    if key == "toast-skip-exiting":
        after = mark(record, "after-tab")
        assert after["focused"] == ["toast-1"], after
        return

    if key == "toast-limit-zero-return":
        assert mark(record, "on-viewport")["focused"] == ["viewport"], mark(record, "on-viewport")
        assert mark(record, "returned")["focused"] == ["add"], mark(record, "returned")
        return

    if key == "toast-close-all-return":
        assert mark(record, "on-root")["focused"] == ["root"], mark(record, "on-root")
        assert mark(record, "returned")["focused"] == ["add"], mark(record, "returned")
        return

    if key == "toast-onclose-replacement":
        assert mark(record, "on-first")["focused"] == ["first"], mark(record, "on-first")
        after = mark(record, "after-escape")
        assert "replacement" in after["present"], after
        assert "first" not in after["present"], after
        assert after["focused"] == ["origin"], after
        return

    if key.startswith("dialog-final-false-"):
        assert mark(record, "opened")["focused"] == ["close"], mark(record, "opened")
        closed = mark(record, "closed")
        assert "popup" not in closed["present"], closed
        # Nothing takes focus, the native form of focus falling back to the body.
        assert closed["focused"] == [], closed
        assert changes(record, "dialog") == [(True, "trigger-press"), (False, "close-press")], changes(record)
        return

    if key == "dialog-sibling-remount":
        before = mark(record, "remounted")
        assert before["focused"] == [], before
        mounted = [e["name"] for e in record["events"] if e["type"] == "mounted"]
        assert "a-1" in mounted and mounted.count("b") == 1, mounted
        after = mark(record, "after-escape")
        assert "b" not in after["present"] and "a" in after["present"], after
        assert changes(record) == [(False, "escape-key")], changes(record)
        assert changes(record, "b") == [(False, "escape-key")], changes(record, "b")
        return

    if key == "dialog-popover-after-nested":
        before = mark(record, "nested-closed")
        assert before["focused"] == [], before
        assert "nested" not in before["present"], before
        assert "popover" in before["present"] and "parent" in before["present"], before
        assert changes(record, "popover") == [(False, "escape-key")], changes(record)
        assert changes(record, "parent") == [], changes(record, "parent")
        assert "parent" in mark(record, "after-escape")["present"], mark(record, "after-escape")
        return

    if key == "toast-f6-nowhere":
        assert mark(record, "initial")["focused"] == [], mark(record, "initial")
        assert mark(record, "entered")["focused"] == ["viewport"], mark(record, "entered")
        assert mark(record, "on-root")["focused"] == ["root"], mark(record, "on-root")
        assert mark(record, "left")["focused"] == [], mark(record, "left")
        return

    if key == "toast-window-resume":
        events = record["events"]
        added = [e for e in events if e["type"] == "toastAdded"]
        blur = [e for e in events if e["type"] == "window" and e["state"] == "blur"][-1]
        focus = [e for e in events if e["type"] == "window" and e["state"] == "focus"][-1]
        closed = [e for e in events if e["type"] == "toastClosed"]
        assert len(added) == 1 and len(closed) == 1, (added, closed)
        elapsed = blur["t"] - added[0]["t"]
        # Enough ran before the blur that a restarted 5 s timer would be told apart.
        assert 1500 <= elapsed <= 4000, elapsed
        assert focus["t"] - blur["t"] >= 5000, (blur, focus)
        assert closed[0]["n"] > focus["n"], (closed, focus)
        remaining = 5000 - elapsed
        waited = closed[0]["t"] - focus["t"]
        assert remaining - 600 <= waited <= remaining + 600, (elapsed, waited)
        return

    if key == "toast-swipe-ignore":
        after_ignore = mark(record, "after-ignore-drag")
        assert "root" in after_ignore["present"], after_ignore
        ignore_swipes = [
            e["swiping"] for e in record["events"] if e["type"] == "toastSwipe" and e["n"] <= after_ignore["after"]
        ]
        assert True not in ignore_swipes, ignore_swipes
        after_plain = mark(record, "after-plain-drag")
        assert "root" not in after_plain["present"], after_plain
        plain_swipes = [
            e["swiping"] for e in record["events"] if e["type"] == "toastSwipe" and e["n"] > after_ignore["after"]
        ]
        assert True in plain_swipes, plain_swipes
        return

    if key == "floating-hover-no-focus":
        hovered = mark(record, "hovered")
        unhovered = mark(record, "unhovered")
        assert "popup" in hovered["present"], hovered
        assert "popup" not in unhovered["present"], unhovered
        assert not [e for e in record["events"] if e["type"] == "focus" and e.get("name") == "product"], record["events"]
        return

    if key == "floating-hover-esc-return":
        hovered = mark(record, "hovered")
        after = mark(record, "after-escape")
        assert "popup" in hovered["present"], hovered
        assert "popup" not in after["present"], after
        assert "product" in after["focused"], after
        return

    if key == "floating-hover-close-return":
        hovered = mark(record, "hovered")
        close_focused = mark(record, "close-focused")
        after = mark(record, "after-close")
        assert "popup" in hovered["present"], hovered
        assert "close" in close_focused["focused"], close_focused
        assert "popup" not in after["present"], after
        assert "product" in after["focused"], after
        return

    if key == "floating-hover-no-reopen":
        hovered = mark(record, "hovered")
        settled = mark(record, "settled")
        assert "popup" in hovered["present"], hovered
        assert "popup" not in settled["present"], settled
        return

    if key == "floating-restore-removed":
        two = mark(record, "two-focused")
        after = mark(record, "after-remove")
        assert "two" in two["focused"], two
        assert "two" not in after["present"], after
        assert "three" in after["focused"], after
        return

    if key == "floating-last-connected":
        pop = mark(record, "popover-open")
        drw = mark(record, "drawer-open")
        after = mark(record, "after-escape")
        assert "parent-floating-reference" in pop["focused"], pop
        assert "parent-floating" not in drw["present"], drw
        assert "child-reference" in drw["focused"], drw
        assert "child-popup" not in after["present"], after
        assert "parent-reference" in after["focused"], after
        return

    if key == "floating-use-focus-17":
        after_restore = mark(record, "after-restore")
        after_refocus = mark(record, "after-refocus")
        assert "preview" not in after_restore["present"], after_restore
        assert "preview" in after_refocus["present"], after_refocus
        return

    if key == "floating-use-hover-374":
        opened = mark(record, "open")
        after = mark(record, "after-move-to-popup")
        assert "tip-popup" in opened["present"], opened
        assert "tip-popup" not in after["present"], after
        return

    if key == "floating-use-hover-512":
        after = mark(record, "after-rest")
        assert "popup" in after["present"], after
        return

    if key == "floating-use-dismiss-279":
        old = mark(record, "after-old-touch")
        fresh = mark(record, "after-fresh-touch")
        assert "popup" in old["present"], old
        assert "popup" not in fresh["present"], fresh
        return

    def expanded_at(after):
        states = [e["expanded"] for e in record["events"] if e["type"] == "viewportExpanded" and e["n"] <= after]
        assert states, record["events"]
        return states[-1]

    if key == "toast-secondary-swipe":
        after_sec = mark(record, "after-secondary-drag")
        assert "root" in after_sec["present"], after_sec
        sec_swipes = [
            e["swiping"] for e in record["events"] if e["type"] == "toastSwipe" and e["n"] <= after_sec["after"]
        ]
        assert True not in sec_swipes, sec_swipes
        after_pri = mark(record, "after-primary-drag")
        assert "root" not in after_pri["present"], after_pri
        pri_swipes = [
            e["swiping"] for e in record["events"] if e["type"] == "toastSwipe" and e["n"] > after_sec["after"]
        ]
        assert True in pri_swipes, pri_swipes
        return

    if key == "toast-hover-leave-focused":
        after_hover = mark(record, "after-hover")
        after_leave = mark(record, "after-leave")
        after_blur = mark(record, "after-blur")
        assert expanded_at(after_hover["after"]) is True and "root" in after_hover["focused"], after_hover
        assert expanded_at(after_leave["after"]) is True and "root" in after_leave["focused"], after_leave
        assert expanded_at(after_blur["after"]) is False, after_blur
        return

    if key == "toast-onfocus-redirect":
        after_f6 = mark(record, "after-f6")
        after_timeout = mark(record, "after-timeout")
        assert any(e["type"] == "viewportOnFocus" for e in record["events"]), record["events"]
        assert "origin" in after_f6["focused"], after_f6
        assert expanded_at(after_f6["after"]) is False, after_f6
        assert "root" in after_f6["present"], after_f6
        assert "root" not in after_timeout["present"], after_timeout
        return

    if key == "toast-onfocus-closes-last":
        after_f6 = mark(record, "after-f6")
        second_added = mark(record, "second-added")
        hovered_wait = mark(record, "after-hovered-wait")
        unhover_wait = mark(record, "after-unhover-wait")
        assert "root" not in after_f6["present"] and "origin" in after_f6["focused"], after_f6
        assert "root" in second_added["present"] and expanded_at(second_added["after"]) is False, second_added
        assert "root" in hovered_wait["present"] and expanded_at(hovered_wait["after"]) is True, hovered_wait
        assert "root" not in unhover_wait["present"], unhover_wait
        return

    if key == "toast-tab-disabled-origin":
        in_toast = mark(record, "in-toast")
        tab_out = mark(record, "after-tab-out")
        after_timeout = mark(record, "after-timeout")
        assert "close" in in_toast["focused"] and expanded_at(in_toast["after"]) is True, in_toast
        assert "other" in tab_out["focused"] and expanded_at(tab_out["after"]) is False, tab_out
        assert "root" not in after_timeout["present"], after_timeout
        return

    if key == "toast-hover-window-regain":
        hovered = mark(record, "hovered")
        regain = mark(record, "after-regain-wait")
        unhover = mark(record, "after-unhover")
        assert "root" in hovered["present"] and expanded_at(hovered["after"]) is True, hovered
        win = [
            e["state"] for e in record["events"]
            if e["type"] == "window" and hovered["after"] < e["n"] <= regain["after"]
        ]
        assert "blur" in win and "focus" in win, win
        assert "root" in regain["present"] and expanded_at(regain["after"]) is True, regain
        assert "root" not in unhover["present"], unhover
        return

    if key == "toast-escape-limited-next":
        on_middle = mark(record, "on-middle")
        after = mark(record, "after-escape")
        assert "middle" in on_middle["focused"], on_middle
        assert "middle" not in after["present"] and "newest" in after["focused"], after
        return

    if key == "toast-escape-onclose-closes":
        on_middle = mark(record, "on-middle")
        after = mark(record, "after-escape")
        assert "middle" in on_middle["focused"], on_middle
        assert "middle" not in after["present"] and "oldest" not in after["present"], after
        assert "newest" in after["focused"], after
        return

    if key == "toast-escape-onclose-adds":
        on_middle = mark(record, "on-middle")
        after = mark(record, "after-escape")
        assert "middle" in on_middle["focused"], on_middle
        assert "middle" not in after["present"] and "added" in after["present"], after
        assert "oldest" in after["focused"], after
        return

    raise AssertionError(f"Unknown case {key}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--report", required=True)
    args = parser.parse_args()
    records = json.loads(pathlib.Path(args.report).read_text())
    failed = 0
    for key, record in records.items():
        try:
            check(key, record)
            print("pass", key)
        except AssertionError as err:
            failed += 1
            print("FAIL", key, repr(err))
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
