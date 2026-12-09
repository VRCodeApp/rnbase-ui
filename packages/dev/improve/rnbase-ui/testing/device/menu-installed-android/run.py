"""Replay pinned Menu and ContextMenu sequences on an installed Android Fabric app."""

import argparse
import hashlib
import json
import os
import sys
import tarfile
import time
from pathlib import Path
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit, urlunsplit
from urllib.request import urlopen

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from device import APP, LEFT, RIGHT, Device  # noqa: E402
from replay import mapped_sources, require  # noqa: E402

UPSTREAM = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
SERVED = ("/menu/", "/menubar/", "/context-menu/", "/popover/", "/floating-ui-react/")


def opens(events, target=None):
    return [(e["target"], e["open"], e["reason"]) for e in events
            if e["event"] == "open" and (target is None or e["target"] == target)]


def last_state(events, name):
    return next((e for e in reversed(events) if e["event"] == "state" and e["id"] == name), {})


def until(check, message, timeout=15):
    deadline = time.monotonic() + timeout
    while True:
        result = check()
        if result:
            return result
        require(time.monotonic() < deadline, message)
        time.sleep(0.2)


class Menus:
    def __init__(self, device):
        self.d = device

    def shown(self, *names):
        nodes = self.d.nodes()
        return {name: name in nodes for name in names}

    def expect(self, **names):
        wanted = {name.replace("__", "-"): value for name, value in names.items()}
        until(lambda: self.shown(*wanted) == wanted, f"Expected {wanted}, saw {self.shown(*wanted)}")
        return wanted

    def highlighted(self, name, value=True):
        until(lambda: last_state(self.d.events(), name).get("highlighted") is value,
              f"{name} highlighted should be {value}")

    def tab_to(self, name):
        self.d.key("TAB")
        return self.d.wait_focus(name)

    # Keyboard rows.

    def filter_submenu(self, parent_filterable):
        d = self.d
        self.tab_to("trigger")
        d.key("ENTER")
        self.expect(menu=True)
        initial = d.wait_focus("parent-input" if parent_filterable else "First")
        d.key("DPAD_RIGHT")
        self.highlighted("more")
        d.key("DPAD_DOWN")
        self.expect(submenu=True)
        d.key("DPAD_LEFT")
        self.expect(submenu=False)
        self.highlighted("First")
        self.highlighted("more", False)
        return {"initialFocus": initial, "highlighted": ["First"], "notHighlighted": ["more"],
                "submenuShown": False}

    def popovers(self):
        d = self.d
        until(lambda: any(e["event"] == "handle" and e["id"] == "menu-trigger-2" for e in d.events()),
              "The handle did not move to the second popover trigger")
        self.expect(menu=True)
        until(lambda: last_state(d.events(), "menu-trigger-2").get("open") is True
              and last_state(d.events(), "menu-trigger-1").get("open") is False,
              "Only the second trigger should be expanded")
        for _ in range(3):
            if last_state(d.events(), "submenu-trigger").get("highlighted"):
                break
            d.key("DPAD_DOWN")
        d.wait_focus("submenu-trigger")
        d.key("DPAD_RIGHT")
        nested = d.wait_focus("nested")
        d.key("ENTER")
        self.expect(menu=False, submenu=False)
        return {"nestedFocus": nested, "menuShown": False}

    # Mouse and keyboard rows.

    def submenu_key(self, key):
        d = self.d
        d.click("trigger")
        self.expect(parent__menu=True)
        d.move("submenu-trigger")
        self.expect(submenu=True)
        focus = d.wait_focus("submenu-trigger")
        d.key(key)
        time.sleep(0.5)
        require(self.shown("submenu", "parent-menu") == {"submenu": True, "parent-menu": True},
                f"{key} closed a menu")
        return {"focusBeforeKey": focus, "key": key, "submenuShown": True, "parentShown": True}

    def hover_escape(self):
        d = self.d
        d.click("trigger")
        self.expect(menu=True)
        d.move("submenu-trigger")
        self.expect(submenu=True)
        focus = d.wait_focus("submenu-trigger")
        d.key("ESCAPE")
        self.expect(submenu=False, menu=True)
        return {"focusBeforeEscape": focus, "submenuShown": False, "menuShown": True}

    def shift_tab(self):
        d = self.d
        d.click("trigger")
        self.expect(menu=True)
        d.move("submenu-trigger")
        self.expect(submenu=True)
        d.move("item-4_1")
        inside = d.wait_focus("item-4_1")
        d.key("SHIFT_LEFT", "TAB")
        self.expect(submenu=False, menu=True)
        after = d.wait_focus("submenu-trigger")
        return {"focusBefore": inside, "focusAfter": after, "submenuShown": False, "menuShown": True}

    def hover_submenu(self):
        d = self.d
        d.move("trigger")
        self.expect(menu=True)
        d.move("submenu-trigger")
        self.expect(menu=True, submenu=True)
        d.move("item-4_1")
        time.sleep(1)
        return self.expect(menu=True, submenu=True)

    def third_level(self):
        d = self.d
        d.move("trigger")
        self.expect(menu=True)
        d.move("submenu-trigger")
        self.expect(submenu=True)
        d.move("nested-submenu-trigger")
        self.expect(nested__submenu=True)
        d.move("item-4_2")
        self.expect(nested__submenu=False)
        left, top, right, bottom = d.nodes()["submenu"]["bounds"]
        outside = ((left + right) // 2, bottom + 80)
        d.move(outside)
        time.sleep(1)
        return {**self.expect(submenu=True, nested__submenu=False), "leftSubmenuTo": outside}

    def pending_open(self):
        d = self.d
        self.expect(menu=True)
        d.move((900, 2000))
        left, top, right, bottom = d.nodes()["submenu-trigger"]["bounds"]
        label = d.nodes()["submenu-label"]["bounds"]
        row = (label[1] + label[3]) // 2
        # Rest just inside the trigger, then cross onto its own child before the 100 ms delay.
        d.move((right + 40, row))
        enter = d.fling((right - 20, row))
        inner = d.fling(((label[0] + label[2]) // 2, row))
        enter()
        # Closer samples are accelerated past the child; 60 ms stays inside the 100 ms delay.
        time.sleep(0.06)
        inner()
        self.expect(submenu=True)
        events = d.events()
        opened = next(e for e in events if e["event"] == "open" and e["target"] == "submenu")
        crossing = [e for e in events if e["event"] == "pointer-over" and e["id"] == "submenu-label"]
        require(crossing and crossing[0]["at"] < opened["at"],
                f"The child crossing must precede the delayed open: {crossing} {opened}")
        return {"childEnteredBeforeOpenMs": opened["at"] - crossing[0]["at"], "submenuShown": True,
                "openReason": opened["reason"]}

    def filter_hover(self, variant):
        d = self.d
        d.click("trigger")
        self.expect(parent__input=True)
        d.move("Share")
        self.expect(share__input=True)
        d.move("share-input")
        if variant == "sweep":
            d.move("Rename")
        elif variant == "leave":
            d.move("Email")
            d.move("Duplicate")
        else:
            d.wait_focus("share-input")
            d.adb("shell", "input", "text", "em")
            until(lambda: d.nodes()["share-input"]["text"] == "em", "Query did not reach the editor")
            d.move("Rename")
        self.expect(share__input=False)
        result = {"submenuInputShown": False}
        if variant == "reset":
            d.move("Share")
            self.expect(share__input=True)
            text = d.nodes()["share-input"]["text"]
            require(text in ("", "Filter sharing options"), f"Reopened query is {text!r}")
            queries = [e["value"] for e in d.events() if e["event"] == "query"]
            require(queries[-1] == "" or queries[-1] == "em", str(queries))
            result.update({"reopenedText": text, "queries": queries})
        return result

    def hover_into(self):
        d = self.d
        d.move("trigger")
        self.expect(menu=True)
        d.move("Item")
        d.move("submenu-trigger")
        self.expect(submenu=True)
        d.move("Deep")
        time.sleep(0.5)
        return self.expect(menu=True, submenu=True)

    # ContextMenu rows.

    def context_tab(self, shift):
        d = self.d
        surface = self.tab_to("surface")
        d.click("surface", RIGHT)
        self.expect(popup=True)
        popup = d.wait_focus("popup")
        d.key(*(["SHIFT_LEFT", "TAB"] if shift else ["TAB"]))
        self.expect(popup=False)
        after = d.wait_focus("surface")
        return {"focusBefore": surface, "focusInMenu": popup, "focusAfter": after, "menuShown": False}

    # MenuPositioner and Menubar rows.

    def pos_in_popover(self):
        d = self.d
        d.click("popover-trigger")
        self.expect(popover__popup=True)
        d.click("menu-trigger")
        self.expect(menu__positioner=True, Item=True)
        focus_before = until(lambda: [f for f in d.focused() if f in ("menu-popup", "Item")],
                             "Menu did not focus before Escape")
        d.key("ESCAPE")
        self.expect(menu__positioner=False, popover__popup=True)
        events = d.events()
        popover_id = next((e["id"] for e in reversed(events) if e["event"] == "popover-node-id"), None)
        require(isinstance(popover_id, str) and popover_id, f"Missing popover node id: {popover_id}")
        node_changes = [(e["open"], e["parent"], e["positioner"])
                        for e in events if e["event"] == "node-open-change"]
        expected = [(True, popover_id, True), (False, popover_id, True)]
        require(node_changes == expected, f"Expected {expected}, got {node_changes}")
        return {"focusBeforeEscape": focus_before, "popoverNodeId": popover_id, "nodeChanges": node_changes}

    def pos_with_popover(self):
        d = self.d
        d.click("menu-trigger")
        self.expect(menu__positioner=True)
        d.click("popover-trigger")
        self.expect(popover__popup=True, menu__positioner=True)
        inside = until(lambda: [f for f in d.focused() if f in ("popover-popup", "Inside")],
                       "Popover did not take focus before Escape")
        d.key("ESCAPE")
        self.expect(popover__popup=False, menu__positioner=True)
        returned = d.wait_focus("popover-trigger")
        changes = lambda: [(e["open"], e["parent"], e["positioner"])
                           for e in d.events() if e["event"] == "node-open-change"]
        after_popover = changes()
        require(after_popover == [(True, None, True)], f"Escape on the popover emitted {after_popover}")
        d.key("ESCAPE")
        self.expect(menu__positioner=False)
        after_menu = changes()
        require(after_menu == [(True, None, True), (False, None, True)], f"Unexpected changes {after_menu}")
        return {"focusInPopover": inside, "focusAfterFirstEscape": returned, "nodeChanges": after_menu}

    def popover_modal(self, how, close):
        """A modal Popover takes focus from a keyboard or mouse open, hides the page, and Escape returns to the trigger."""
        d = self.d
        rounds = []
        for _ in range(3 if how == "mouse" else 1):
            if how == "mouse":
                d.click("popover-trigger")
            else:
                for _ in range(4):
                    if d.focused() == ["popover-trigger"]:
                        break
                    d.key("TAB")
                require(d.focused() == ["popover-trigger"], f"Tab did not reach the trigger: {d.focused()}")
                d.key("ENTER")
            self.expect(popover__popup=True)
            inside = "popover-close" if close else "popover-popup"
            focused = d.wait_focus(inside)
            exposed = d.nodes(exposed_only=True)
            # The page counts as inert when assistive technology can no longer reach it.
            require(("outside" not in exposed) == close,
                    f"Expected outside {'hidden' if close else 'exposed'} with Close {'' if close else 'not '}rendered: {sorted(exposed)}")
            d.key("ESCAPE")
            self.expect(popover__popup=False)
            returned = d.wait_focus("popover-trigger")
            rounds.append({"focusInPopup": focused, "outsideExposed": "outside" in exposed, "focusAfterEscape": returned})
        return {"rounds": rounds, "popoverOpenChanges": opens(d.events(), "popover")}

    def filter_list_focus(self, kind):
        """list.focus() on a filterable Menu.List: a press returns focus to the editor, a script request does not."""
        d = self.d
        def focus_events():
            return [(e["event"], e["id"]) for e in d.events() if e["event"] in ("focus", "blur") and e["id"] in ("list", "parent-input")]
        if kind in ("down", "touch"):
            d.click("trigger")
            self.expect(menu=True)
            d.wait_focus("parent-input")
            mark = len(focus_events())
            if kind == "down":
                self.press_label()
            else:
                d.tap("label")
            until(lambda: any(e["event"] == "script" and e["how"] in ("down", "after-touch") for e in d.events()),
                  "The scene never asked the list to take focus")
            if kind == "down":
                d.release()
            # The list must have taken focus before the component returned it, or nothing was measured.
            until(lambda: ("focus", "list") in focus_events()[mark:], "The list never took focus")
            returned = d.wait_focus("parent-input")
            time.sleep(1)
            require("parent-input" in d.focused() and "list" not in d.focused(),
                    f"Focus did not stay on the editor: {d.focused()}")
            return {"focusEvents": focus_events()[mark:], "focusAfter": returned}
        if kind == "script":
            d.click("trigger")
            self.expect(menu=True)
            d.wait_focus("parent-input")
            d.tap("focus-list")
            held = d.wait_focus("list")
            time.sleep(1)
            require(d.focused() == ["list"], f"The list lost focus: {d.focused()}")
            return {"focusAfter": held}
        # An open by touch leaves the editor unfocused.
        d.tap("trigger")
        self.expect(menu=True)
        time.sleep(1)
        require("parent-input" not in d.focused(), f"A touch open focused the editor: {d.focused()}")
        d.tap("focus-list")
        held = d.wait_focus("list")
        time.sleep(1)
        require(d.focused() == ["list"], f"The list lost focus: {d.focused()}")
        return {"focusAfter": held}

    def press_label(self):
        self.d.move("label")
        self.d.press()

    def toolbar_part(self, kind):
        """Toolbar.Button rendering a Menu, Select, Dialog or Popover trigger opens from Enter and returns focus on close."""
        d = self.d
        for _ in range(4):
            if d.focused() == ["button"]:
                break
            d.key("TAB")
        require(d.focused() == ["button"], f"Tab did not reach the Toolbar button: {d.focused()}")
        calls = lambda name: [e for e in d.events() if e["event"] == name]
        popup = {"menu": "menu-popup", "select": "select-popup", "dialog": "dialog-popup", "popover": "popover-popup"}[kind]
        require(popup not in d.nodes(), f"{popup} was mounted before the press")
        require(not calls("open"), "An open request ran before the press")
        focus_steps = []
        if kind == "select":
            d.key("DPAD_DOWN")
        else:
            d.key("ENTER")
        self.expect(**{popup: True})
        require([(e["target"], e["open"]) for e in calls("open")] == [(kind, True)], f"Unexpected open calls {calls('open')}")
        if kind == "menu":
            require(len(calls("click")) == 1, f"Expected one click, saw {calls('click')}")
            focus_steps.append(d.wait_focus("item-1"))
            for key, item in (("DPAD_DOWN", "item-2"), ("DPAD_DOWN", "item-3"), ("DPAD_UP", "item-2")):
                d.key(key)
                focus_steps.append(d.wait_focus(item))
            d.key("ESCAPE")
        elif kind == "select":
            focus_steps.append(d.wait_focus("item-a"))
            d.key("DPAD_DOWN")
            focus_steps.append(d.wait_focus("item-b"))
            d.key("ENTER")
        else:
            d.key("ESCAPE")
        self.expect(**{popup: False})
        returned = d.wait_focus("button")
        shown = [(e["target"], e["open"]) for e in calls("open")]
        require(shown == [(kind, True), (kind, False)], f"Expected one open and one close request, saw {shown}")
        observed = {"focusSteps": focus_steps, "focusAfterClose": returned, "openRequests": shown}
        if kind == "select":
            observed["values"] = [e["value"] for e in calls("value")]
            require(observed["values"] == ["b"], f"Expected one value change to b, saw {observed['values']}")
        return observed

    def popover_state(self, name="popover-popup"):
        return last_state(self.d.events(), name)

    def popover_keepmounted(self):
        """A kept-mounted Popover restores focus into itself after Tab closed it."""
        d = self.d
        d.click("trigger")
        first = d.wait_focus("inside")
        require(self.popover_state().get("open") is True, "The popup did not report open")
        d.key("TAB")
        moved = d.wait_focus("after")
        until(lambda: self.popover_state().get("open") is False, "The kept-mounted popup never reported closed")
        d.click("trigger")
        again = d.wait_focus("inside")
        require(self.popover_state().get("open") is True, "The reopened popup did not report open")
        return {"firstFocus": first, "afterTab": moved, "afterReopen": again}

    def popover_combobox(self, back):
        """Tab or Shift+Tab out of a Combobox inside a kept-mounted Popover closes the option list."""
        d = self.d
        d.wait_focus("combobox-input")
        d.click("combobox-input")
        self.expect(listbox=True)
        if back:
            require("trigger" in d.nodes(exposed_only=True), "The trigger is hidden from assistive technology")
            d.key("SHIFT_LEFT", "TAB")
            moved = d.wait_focus("trigger")
        else:
            d.key("TAB")
            moved = d.wait_focus("focus-target")
            until(lambda: self.popover_state().get("open") is False, "The kept-mounted popup never reported closed")
        self.expect(listbox=False)
        return {"focusAfter": moved, "popupState": self.popover_state()}

    def hover_gap(self):
        d = self.d
        d.move("trigger")
        self.expect(popup=True)
        time.sleep(0.5)
        bounds = d.nodes()
        trigger, item = bounds["trigger"]["bounds"], bounds["item-1"]["bounds"]
        require(item[1] - trigger[3] >= 20, f"Gap is only {item[1] - trigger[3]} pixels")
        x = min(trigger[2], item[2]) - 15
        d.move((x, trigger[3] - 8), pause=0.3)
        # Rest in the empty space between the two on the way, far longer than 40 ms.
        for y in range(trigger[3] + 6, item[1], 14):
            d.send_to((x, y))
            time.sleep(0.02)
        d.send_to((x, item[1] + 20))
        time.sleep(0.8)
        events = d.events()
        left = [e for e in events if e["event"] == "pointer-out" and e["id"] == "trigger"][-1]["at"]
        entered = next((e["at"] for e in events
                        if e["event"] == "pointer-over" and e["id"] == "item-1" and e["at"] >= left), None)
        require(entered is not None, f"The pointer never reached the item: {opens(events)}")
        require(40 < entered - left < 240, f"The crossing took {entered - left} ms")
        require([c[1] for c in opens(events)] == [True], f"The menu changed {opens(events)}")
        self.expect(popup=True)
        return {"gapPx": item[1] - trigger[3], "crossingMs": entered - left, "stillOpen": True}

    # Filterable popup conformance rows.

    def nothing_highlighted(self):
        events = self.d.events()
        states = {name: last_state(events, name).get("highlighted") for name in ("Alpha", "Beta")}
        require(not any(states.values()), f"No item should be highlighted: {states}")
        return states

    def input_focus_events(self):
        return [e for e in self.d.events() if e["event"] == "focus" and e["id"] == "parent-input"]

    def filter_open(self, pointer):
        d = self.d
        trigger = self.tab_to("trigger")
        if pointer == "mouse":
            d.click("trigger")
        else:
            x, y = d.center("trigger")
            source = "touchscreen" if pointer == "touch" else "stylus"
            d.inputs.append({"tap": "trigger", "source": source})
            d.adb("shell", "input", source, "tap", str(x), str(y))
        self.expect(menu=True, parent__input=True)
        time.sleep(1.5)
        focused = "parent-input" in d.focused()
        calls = len(self.input_focus_events())
        wanted = pointer == "mouse"
        require(focused is wanted and (calls > 0) is wanted,
                f"{pointer}: input focused {focused}, {calls} focus calls, focus {d.focused()}")
        return {"triggerFocus": trigger, "inputFocused": focused, "focusCalls": calls,
                "highlighted": self.nothing_highlighted()}

    def wait_script(self, name):
        until(lambda: any(e["event"] == "script" and e["id"] == name for e in self.d.events()),
              f"The fixture never ran {name}")
        time.sleep(1)

    def filter_ignored_open(self):
        d = self.d
        self.tab_to("trigger")
        d.key("DPAD_DOWN")
        self.wait_script("open-prop")
        self.expect(menu=True, parent__input=True)
        calls = opens(d.events())
        require([c[1] for c in calls] == [True], f"Expected one ignored request: {calls}")
        return {"requests": calls, "highlighted": self.nothing_highlighted()}

    def filter_reopen(self):
        d = self.d
        self.tab_to("trigger")
        d.key("DPAD_DOWN")
        focus = d.wait_focus("parent-input")
        self.highlighted("Alpha")
        self.wait_script("close-prop")
        closed = "parent-input" not in d.nodes()
        self.wait_script("open-prop")
        self.expect(menu=True, parent__input=True)
        require(closed, "The input should leave with the prop close")
        return {"focusAfterKey": focus, "firstOpenHighlighted": "Alpha", "inputGone": closed,
                "highlighted": self.nothing_highlighted()}

    def filter_tab_out(self):
        d = self.d
        d.click("trigger")
        self.expect(menu=True)
        d.click("more")
        self.expect(submenu=True)
        child = d.wait_focus("child-input")
        d.key("TAB")
        after = d.wait_focus("after")
        self.expect(menu=False, submenu=False, parent__input=False)
        return {"focusBefore": child, "focusAfter": after, "calls": opens(d.events())}

    def menubar_focus(self):
        d = self.d
        d.key("TAB")
        focused = d.wait_focus("file-trigger")
        time.sleep(0.1)
        require("file-menu" not in d.nodes() and not opens(d.events()),
                f"Tab should not open file menu: {opens(d.events())}")
        d.key("ENTER")
        self.expect(file__menu=True)
        item_focus = d.wait_focus("file-item-1")
        return {"triggerFocus": focused, "menuShownAfterTab": False, "itemFocusAfterEnter": item_focus}

    # Pointer, drag and exposure rows.

    def reopen_after_item(self):
        d = self.d
        trigger = d.center("trigger")
        d.move((trigger[0], trigger[1] + 600), pause=0)
        send = d.fling(trigger)
        d.position()
        send()
        time.sleep(0.2)
        d.press(LEFT, pause=0.05)
        d.release()
        events = d.events()
        opened = next(e["at"] for e in events if e["event"] == "open" and e["open"])
        # The first down is the tap that mounted the scene.
        pressed = [e["at"] for e in events if e["event"] == "down"][-1]
        require(0 <= pressed - opened < 500, f"The press came {pressed - opened} ms after the hover open")
        self.expect(menu=True)
        d.click("item-1")
        self.expect(menu=False)
        count = len(opens(d.events()))
        d.move("trigger")
        self.expect(menu=True)
        calls = opens(d.events())
        require(calls[count:] == [("root", True, "trigger-hover")], str(calls))
        return {"pressAfterOpenMs": pressed - opened, "calls": calls}

    def patient_rehover(self):
        d = self.d
        trigger = d.center("trigger")
        d.move("trigger")
        self.expect(menu=True)
        # Past the patient threshold of the first opening, the pointer leaves and returns.
        time.sleep(0.8)
        d.move((trigger[0], trigger[1] + 600))
        self.expect(menu=False)
        send = d.fling(trigger)
        d.position()
        send()
        time.sleep(0.2)
        d.press(LEFT, pause=0.05)
        d.release()
        time.sleep(0.7)
        events = d.events()
        calls = opens(events)
        require(calls[:3] == [("root", True, "trigger-hover"), ("root", False, "trigger-hover"),
                              ("root", True, "trigger-hover")], str(calls))
        # The press may repeat the open request. It must not ask to close.
        require(all(call[1] for call in calls[3:]), str(calls))
        reopened = [e["at"] for e in events if e["event"] == "open" and e["reason"] == "trigger-hover"][-1]
        pressed = [e["at"] for e in events if e["event"] == "down"][-1]
        require(0 <= pressed - reopened < 500, f"The press came {pressed - reopened} ms after the reopening")
        self.expect(menu=True)
        return {"pressAfterReopenMs": pressed - reopened, "calls": calls, "menuShown": True}

    def press_trigger_held(self, trigger="trigger"):
        d = self.d
        d.move(trigger)
        d.press(LEFT)
        self.expect(menu=True)

    def drag_checkbox(self):
        d = self.d
        self.press_trigger_held()
        d.move("One")
        first = d.wait_focus("One")
        time.sleep(0.3)
        d.move("Two")
        d.release()
        until(lambda: [e["checked"] for e in d.events() if e["event"] == "checked"] == [True], "Not checked once")
        focus = d.wait_focus("Two")
        self.expect(menu=True)
        until(lambda: d.nodes()["Two"]["checked"], "The checkbox item is not exposed as checked")
        d.key("DPAD_DOWN")
        after = d.wait_focus("Three")
        require(opens(d.events()) == [("root", True, "trigger-press")], str(opens(d.events())))
        return {"firstFocus": first, "releaseFocus": focus, "checked": True, "exposedChecked": True,
                "arrowFocus": after}

    def drag_disabled(self):
        d = self.d
        self.press_trigger_held()
        time.sleep(0.3)
        before = d.focused()
        d.move("Two")
        d.release()
        focus = d.wait_focus("Two")
        time.sleep(0.5)
        self.expect(menu=True)
        events = d.events()
        require(not [e for e in events if e["event"] == "item-click"], "The disabled item activated")
        require(opens(events) == [("root", True, "trigger-press")], str(opens(events)))
        return {"focusBeforeRelease": before, "releaseFocus": focus, "clicks": 0}

    def drag_outside(self):
        d = self.d
        self.press_trigger_held()
        d.move((900, 2000))
        d.release()
        self.expect(menu=False)
        calls = opens(d.events())
        require(calls == [("root", True, "trigger-press"), ("root", False, "cancel-open")], str(calls))
        return {"calls": calls, "menuShown": False}

    def nested_drag_release(self):
        d = self.d
        self.press_trigger_held("trigger-1")
        d.move("submenu-trigger")
        self.expect(submenu=True)
        time.sleep(0.4)
        d.move("submenu-item")
        d.release()
        self.expect(menu=False, submenu=False)
        time.sleep(0.4)
        clicks = [e for e in d.events() if e["event"] == "item-click"]
        require(len(clicks) == 1, f"Expected one click: {clicks}")
        count = len(opens(d.events()))
        d.click("trigger-2")
        self.expect(menu=True)
        return {"clicks": len(clicks), "reopened": opens(d.events())[count:]}

    def input_after_tap(self):
        d = self.d
        self.expect(menu=True, parent__input=True)
        d.move("more")
        self.expect(submenu=True, child__input=True)
        time.sleep(0.5)
        d.tap("child-input")
        child = d.wait_focus("child-input")
        # The mouse leaves the trigger and enters it again inside the 1000 ms close delay.
        more = d.nodes()["more"]["bounds"]
        center = ((more[0] + more[2]) // 2, (more[1] + more[3]) // 2)
        d.position()
        d.send_to((more[0] - 30, center[1]))
        time.sleep(0.15)
        d.send_to(center)
        parent = d.wait_focus("parent-input")
        return {"focusAfterTap": child, "focusAfterEnter": parent, "calls": opens(d.events())}

    def input_plain_return(self):
        d = self.d
        self.expect(menu=True, parent__input=True)
        d.move("more")
        self.expect(submenu=True, Child=True)
        d.move("Child")
        item = d.wait_focus("Child")
        self.highlighted("parent-input", False)
        d.move("more")
        back = d.wait_focus("parent-input")
        self.highlighted("parent-input")
        return {"focusOnItem": item, "focusBack": back, "inputHighlighted": True}

    def filter_veto(self):
        d = self.d
        d.click("trigger")
        time.sleep(1.5)
        calls = opens(d.events())
        require(calls == [("root", True, "trigger-press")], str(calls))
        require("menu" not in d.nodes() and not [e for e in d.events() if e["event"] == "mounted"],
                "The vetoed menu appeared")
        return {"calls": calls, "menuShown": False}

    def not_trapped(self, method):
        d = self.d
        if method == "hover":
            d.move("trigger")
            reason = "trigger-hover"
        else:
            d.tap("trigger")
            reason = "trigger-press"
        self.expect(menu=True)
        time.sleep(0.7)
        require("menu" in d.nodes(), "The menu is not shown")
        exposed = d.nodes(exposed_only=True)
        require("after" in exposed, f"The outside field is not exposed: {sorted(exposed)}")
        require(opens(d.events()) == [("root", True, reason)], str(opens(d.events())))
        return {"afterExposed": True, "reason": reason}

    def keepmounted_submenu(self):
        d = self.d
        self.expect(menu=True)
        d.tap("more")
        self.expect(submenu=True)
        time.sleep(0.5)
        d.tap("more")
        self.expect(submenu=False)
        d.tap("outside")
        before = d.wait_focus("outside")
        count = len(opens(d.events()))
        d.move("more")
        self.expect(submenu=True)
        time.sleep(0.7)
        after = d.focused()
        require(after == ["outside"], f"Focus should stay outside the menu: {after}")
        return {"focusBefore": before, "focusAfter": after, "calls": opens(d.events())[count:]}

    # Nested dialog rows.

    def open_nested_dialog(self):
        d = self.d
        d.click("trigger")
        self.expect(menu=True)
        d.click("dialog-trigger")

    def popups_mounted(self):
        events = self.d.events()
        require(not [e for e in events if e["event"] == "open" and not e["open"]], "A popup requested closing")
        return {name: [e["event"] for e in events if e["event"] in ("mounted", "unmounted") and e["id"] == name]
                == ["mounted"] for name in ("menu", "dialog")}

    def nested_shift_tab(self):
        d = self.d
        self.open_nested_dialog()
        before = d.wait_focus("dialog-button")
        d.key("SHIFT_LEFT", "TAB")
        time.sleep(1.5)
        mounted = self.popups_mounted()
        require(mounted == {"menu": True, "dialog": True}, f"Both popups should stay open: {mounted}")
        # Upstream asserts that both popups survive one press. Where focus lands is only recorded.
        return {"focusBefore": before, "focusAfter": d.focused(), "menuMounted": True, "dialogMounted": True}

    def nested_leave(self):
        d = self.d
        self.open_nested_dialog()
        before = d.wait_focus("dialog-close")
        count = len(d.events())
        d.move((900, 2000))
        time.sleep(1)
        left = [e for e in d.events()[count:] if e["event"] == "pointer-out"]
        require(left, "The pointer never left the triggering item")
        after = d.focused()
        require(after == ["dialog-close"], f"Focus should stay in the dialog: {after}")
        require(self.popups_mounted() == {"menu": True, "dialog": True}, "Both popups should stay open")
        return {"focusBefore": before, "focusAfter": after, "pointerOut": True}

    def nested_pending_leave(self):
        d = self.d
        d.click("trigger")
        self.expect(menu=True)
        d.move("dialog-trigger")
        leave = d.fling((900, 2000))
        d.press(LEFT, pause=0.08)
        d.release(pause=0)
        leave()
        focus = d.wait_focus("dialog-close")
        events = d.events()
        order = [(e["event"], e.get("id")) for e in events
                 if (e["event"], e.get("id")) in (("pointer-out", "dialog-trigger"), ("focus", "dialog-close"))]
        require(order[:2] == [("pointer-out", "dialog-trigger"), ("focus", "dialog-close")],
                f"The leave should precede the Dialog's focus: {order}")
        time.sleep(1)
        after = d.focused()
        require(after == ["dialog-close"], f"Focus should stay in the dialog: {after}")
        return {"order": order, "focus": focus, "focusAfter": after}

    def context_sub_trigger(self):
        d = self.d
        d.move("surface")
        d.press(RIGHT)
        self.expect(popup=True)
        d.move("more")
        d.release()
        time.sleep(0.5)
        events = d.events()
        require(any(e["event"] == "item-up" and e["id"] == "more" for e in events),
                "The submenu trigger did not receive the release")
        require("submenu" not in d.nodes() and opens(events, "submenu") == [], str(opens(events)))
        return {"releaseReachedSubmenuTrigger": True, "submenuShown": False, "submenuCalls": []}

    def context_stationary(self):
        d = self.d
        point = d.move("surface")
        # Layout snaps the popup edge to a whole pixel. A cursor just right of a pixel
        # boundary stays on the item; one just left of the next boundary misses it by under 1 px.
        for _ in range(20):
            if 0.05 < d.position()[0] % 1 < 0.4:
                break
            d.mouse.send(1, 0, 0)
            time.sleep(0.15)
        point = d.cursor = d.position()
        d.press(RIGHT)
        self.expect(popup=True)
        left, top, right, bottom = d.nodes()["action"]["bounds"]
        under = left <= point[0] + 0.5 and point[0] <= right and top <= point[1] <= bottom
        require(under, f"The item {left, top, right, bottom} is not under the cursor {point}")
        d.release()
        time.sleep(0.7)
        events = d.events()
        require(any(e["event"] == "item-up" for e in events), "The item did not receive the release")
        self.expect(popup=True)
        require(len(opens(events)) == 1, str(opens(events)))
        return {"cursorPx": point, "itemBoundsPx": [left, top, right, bottom], "menuShown": True,
                "calls": opens(events)}

    def context_release(self, hold, unmount=False):
        d = self.d
        d.move((540, 1900))
        outside = d.center("outside")
        d.move("surface")
        send_outside = d.fling(outside)
        d.press(RIGHT, pause=0)
        if hold:
            time.sleep(hold)
        send_outside()
        d.release(pause=0)
        time.sleep(1)
        events = d.events()
        opened = next(e for e in events if e["event"] == "open" and e["open"])
        ups = [e for e in events if e["event"] == "release" and e["at"] >= opened["at"]]
        require(ups, f"The app received no release: {[e['event'] for e in events]}")
        elapsed = ups[0]["at"] - opened["at"]
        calls = opens(events)
        popup = d.nodes().get("popup")
        result = {"releaseAfterOpenMs": elapsed, "releaseDp": [ups[0]["x"], ups[0]["y"]], "calls": calls,
                  "releaseTargetPx": list(outside)}
        if popup:
            left, top, right, bottom = popup["bounds"]
            require(not (left <= outside[0] <= right and top <= outside[1] <= bottom), "Release was inside the popup")
        if unmount:
            require(any(e["event"] == "trigger-unmounted" for e in events) and elapsed > 500, str(events))
        if unmount or elapsed < 500:
            require(len(calls) == 1 and calls[0][1] is True, str(calls))
            result.update(self.expect(popup=True))
        else:
            require(len(calls) == 2 and calls[1][1] is False, str(calls))
            result.update(self.expect(popup=False))
        require((elapsed < 500) == (hold is None), f"Release after {elapsed} ms")
        if unmount:
            result["surfaceShown"] = "surface" in d.nodes()
            require(not result["surfaceShown"], "The trigger is still mounted")
        return result

    # Remaining mouse rows.

    def drag_release(self):
        d = self.d
        d.move("trigger")
        d.press(LEFT)
        self.expect(menu=True)
        d.move("Close")
        d.release()
        self.expect(menu=False)
        calls = until(lambda: [e["type"] for e in d.events() if e["event"] == "final-focus"],
                      "finalFocus was not called")
        require(calls[-1] == "mouse", str(calls))
        return {"menuShown": False, "finalFocus": calls, "calls": opens(d.events())}

    def item_press(self):
        d = self.d
        d.click("start")
        d.wait_focus("start")
        d.move("item")
        hover = d.focused()
        require(hover == ["start"], f"Hover moved focus: {hover}")
        d.press(LEFT)
        held = d.wait_focus("item")
        require(not any(e["event"] in ("item-up", "item-click") for e in d.events()), "Released early")
        d.release()
        events = until(lambda: [e for e in d.events() if e["event"] in ("focus", "blur", "item-up", "item-click")
                                and (e.get("id") == "item")]
                       if any(e["event"] == "item-click" for e in d.events()) else None, "No item click")
        order = [e["event"] for e in events]
        # Upstream reads focus at mouseup and at click; their relative order is not asserted.
        require(order[0] == "focus" and {"item-up", "item-click"} <= set(order) and "blur" not in order, str(order))
        return {"focusAfterHover": hover, "focusWhileHeld": held, "itemEventOrder": order,
                "focusAfterClick": d.wait_focus("item")}


# scene id: (app scene, method, arguments, upstream declarations)
M = "menu/root/MenuRoot.test.tsx:"
F = "menu/filter-root/MenuFilterRoot.test.tsx:"
C = "context-menu/root/ContextMenuRoot.test.tsx:"
T = "context-menu/trigger/ContextMenuTrigger.test.tsx:"
S = "menu/filter-submenu-root/MenuFilterSubmenuRoot.test.tsx:695"
CASES = {
    "reopen-after-item": ("hover-trigger", "reopen_after_item", [], ["menu/root/MenuRoot.test.tsx:2781"]),
    "patient-rehover": ("hover-trigger", "patient_rehover", [], ["menu/trigger/MenuTrigger.test.tsx:406"]),
    "drag-checkbox": ("drag-checkbox", "drag_checkbox", [], ["menu/root/MenuRoot.test.tsx:3105"]),
    "drag-disabled": ("drag-disabled", "drag_disabled", [], ["menu/root/MenuRoot.test.tsx:3148"]),
    "drag-outside": ("drag-outside", "drag_outside", [], ["menu/root/MenuRoot.test.tsx:3184"]),
    "two-contained": ("two-contained", "nested_drag_release", [], ["menu/root/MenuRoot.detached-triggers.test.tsx:551"]),
    "two-detached": ("two-detached", "nested_drag_release", [], ["menu/root/MenuRoot.detached-triggers.test.tsx:551"]),
    "input-after-tap": ("input-after-tap", "input_after_tap", [], ["menu/filter-root/MenuFilterRoot.test.tsx:5459"]),
    "input-plain-return": ("input-plain-return", "input_plain_return", [], ["menu/filter-root/MenuFilterRoot.test.tsx:5520"]),
    "filter-veto": ("filter-veto", "filter_veto", [], ["menu/filter-root/MenuFilterRoot.test.tsx:4779"]),
    "open-hover": ("open-hover", "not_trapped", ["hover"], ["menu/filter-root/MenuFilterRoot.scoping.test.tsx:1063"]),
    "open-touch": ("open-touch", "not_trapped", ["touch"], ["menu/filter-root/MenuFilterRoot.scoping.test.tsx:1173"]),
    "keepmounted-submenu": ("keepmounted-submenu", "keepmounted_submenu", [], ["menu/root/MenuRoot.test.tsx:4898"]),
    "pos-in-popover": ("pos-in-popover", "pos_in_popover", [], ["menu/positioner/MenuPositioner.test.tsx:768"]),
    "pos-with-popover": ("pos-with-popover", "pos_with_popover", [], ["menu/positioner/MenuPositioner.test.tsx:821"]),
    "hover-gap": ("hover-gap", "hover_gap", [], ["menu/root/MenuRoot.test.tsx:214"]),
    "fc-open-mouse": ("fc-open", "filter_open", ["mouse"], ["menu/filter-root/MenuFilterRoot.test.tsx:90"]),
    "fc-open-touch": ("fc-open", "filter_open", ["touch"], ["menu/filter-root/MenuFilterRoot.test.tsx:90"]),
    "fc-open-pen": ("fc-open", "filter_open", ["stylus"], ["menu/filter-root/MenuFilterRoot.test.tsx:90"]),
    "fc-ignored": ("fc-ignored", "filter_ignored_open", [], ["menu/filter-root/MenuFilterRoot.test.tsx:90"]),
    "fc-reopen": ("fc-reopen", "filter_reopen", [], ["menu/filter-root/MenuFilterRoot.test.tsx:90"]),
    "fc-tab": ("fc-tab", "filter_tab_out", [], ["menu/filter-root/MenuFilterRoot.test.tsx:1347"]),
    "menubar-contained": ("menubar-contained", "menubar_focus", [], ["menubar/Menubar.test.tsx:398"]),
    "menubar-detached": ("menubar-detached", "menubar_focus", [], ["menubar/Menubar.test.tsx:398"]),
    "menubar-multiple": ("menubar-multiple", "menubar_focus", [], ["menubar/Menubar.test.tsx:398"]),
    "nested-tab": ("nested-tab", "nested_shift_tab", [], ["menu/root/MenuRoot.test.tsx:1506"]),
    "nested-alert": ("nested-alert", "nested_leave", [], ["menu/root/MenuRoot.test.tsx:1575"]),
    "nested-pending": ("nested-pending", "nested_pending_leave", [], ["menu/root/MenuRoot.test.tsx:1638"]),
    "fsub-plain-filter": ("fsub-plain-filter", "filter_submenu", [False], [S]),
    "fsub-filter-plain": ("fsub-filter-plain", "filter_submenu", [True], [S]),
    "fsub-filter-filter": ("fsub-filter-filter", "filter_submenu", [True], [S]),
    "popovers": ("popovers", "popovers", [], ["menu/root/MenuRoot.detached-triggers.test.tsx:834"]),
    "submenu-enter": ("submenu-key", "submenu_key", ["ENTER"], ["menu/submenu-trigger/MenuSubmenuTrigger.test.tsx:31"]),
    "submenu-space": ("submenu-key", "submenu_key", ["SPACE"], ["menu/submenu-trigger/MenuSubmenuTrigger.test.tsx:31"]),
    **{f"{kind}-{mode}": (f"tm-{mode}-{scene}", method, [], [M + str(line)])
       for mode in ("contained", "detached")
       for kind, scene, method, line in (
           ("hover-escape", "esc", "hover_escape", 1166), ("shift-tab", "esc", "shift_tab", 1307),
           ("hover-submenu", "hover", "hover_submenu", 2671), ("third-level", "hover", "third_level", 2721),
           ("pending-open", "pending", "pending_open", 3019))},
    **{f"pm-{kind}-{how}": (f"pm-{kind}", "popover_modal", [how, kind != "empty"],
                            ["popover/close/PopoverClose.test.tsx:" + ("205" if kind == "empty" else "180")])
       for kind in ("empty", "close", "trap") for how in ("mouse", "keyboard")},
    "fl-down": ("fl-down", "filter_list_focus", ["down"], [F + "90"]),
    "fl-touch": ("fl-touch", "filter_list_focus", ["touch"], [F + "90"]),
    "fl-script": ("fl-script", "filter_list_focus", ["script"], [F + "90"]),
    "fl-blurred": ("fl-script", "filter_list_focus", ["blurred"], [F + "90"]),
    **{f"tb-{kind}": (f"tb-{kind}", "toolbar_part", [kind], ["toolbar/button/ToolbarButton.test.tsx:" + str(line)])
       for kind, line in (("menu", 336), ("select", 472), ("dialog", 597), ("popover", 794))},
    **{f"pkm-{a}": (f"pkm-{a}", "popover_keepmounted", [], ["popover/root/PopoverRoot.test.tsx:1058"]) for a in "cdm"},
    **{f"pnc-{a}": (f"pnc-{a}", "popover_combobox", [False], ["popover/root/PopoverRoot.test.tsx:1187"]) for a in "cdm"},
    **{f"pncb-{a}": (f"pncb-{a}", "popover_combobox", [True], ["popover/root/PopoverRoot.test.tsx:1238"]) for a in "cdm"},
    "filter-sweep": ("filter-hover", "filter_hover", ["sweep"], [F + "4384"]),
    "filter-leave": ("filter-hover", "filter_hover", ["leave"], [F + "4395"]),
    "filter-reset": ("filter-hover", "filter_hover", ["reset"], [F + "4407"]),
    "hover-into": ("hover-into", "hover_into", [], [M + "2491"]),
    "context-shift-tab": ("ctx-tab", "context_tab", [True], [C + "286"]),
    "context-tab": ("ctx-tab", "context_tab", [False], [C + "315"]),
    "context-sub-trigger": ("ctx-sub-trigger", "context_sub_trigger", [], [C + "101"]),
    "context-under": ("ctx-under", "context_stationary", [], [C + "151"]),
    "context-negative": ("ctx-negative", "context_stationary", [], [C + "187"]),
    "context-early": ("ctx-release", "context_release", [None], [T + "98"]),
    "context-late": ("ctx-release", "context_release", [0.7], [T + "128"]),
    "context-unmount": ("ctx-unmount", "context_release", [0.7, True], [T + "207"]),
    "drag-release": ("drag-release", "drag_release", [], ["menu/popup/MenuPopup.test.tsx:367"]),
    "item-default": ("item-default", "item_press", [], ["menu/item/MenuItem.test.tsx:58"]),
    "item-native": ("item-native", "item_press", [], ["menu/item/MenuItem.test.tsx:58"]),
}


def served_modules(app, port, ready):
    """Compare the sources Metro served with the staged fixture and the packed archive."""
    bundle = urlsplit(ready["bundle"])
    params = dict(parse_qsl(bundle.query))
    require(ready["renderer"] == "Fabric" and params.get("platform") == "android",
            f"Expected the Android Fabric bundle: {ready}")
    map_url = urlunsplit(bundle._replace(netloc=f"127.0.0.1:{port}",
                                         path=bundle.path.removesuffix(".bundle") + ".map",
                                         query=urlencode({**params, "excludeSource": "false"})))
    with urlopen(map_url, timeout=90) as response:
        sources = {unquote(name): body for name, body in mapped_sources(json.load(response))}
    fixture = [body for name, body in sources.items() if name.endswith("/App.jsx")]
    require(len(fixture) == 1 and fixture[0].encode() == (app / "App.jsx").read_bytes(),
            "Metro and staged fixture bytes differ")
    modules = {}
    with tarfile.open(app / "rnbase-ui-react-0.1.0.tgz") as archive:
        for name, body in sources.items():
            suffix = name.partition("node_modules/@rnbase-ui/react/")[2]
            if suffix.startswith("dist/native/") and any(part in suffix for part in SERVED):
                packed = archive.extractfile("package/" + suffix).read()
                require(packed == body.encode(), f"Metro and archive bytes differ for {suffix}")
                modules[suffix] = hashlib.sha256(packed).hexdigest()
    require(modules, "No packed modules were served")
    return hashlib.sha256(fixture[0].encode()).hexdigest(), modules


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path, required=True, help="Staged app directory")
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--discovery", type=Path, required=True, help="Emulator pid_*.ini discovery file")
    parser.add_argument("--serial", required=True)
    parser.add_argument("--metro-port", type=int, required=True)
    parser.add_argument("cases", nargs="*")
    args = parser.parse_args()
    device = Device(args.serial, args.discovery)
    args.evidence.mkdir(parents=True)
    report = {
        "upstreamCommit": UPSTREAM,
        "packageSource": (args.app / "source-commit.txt").read_text().strip(),
        "packages": {pkg: hashlib.sha256((args.app / f"rnbase-ui-{pkg}-0.1.0.tgz").read_bytes()).hexdigest()
                     for pkg in ("react", "utils")},
        "host": {
            "buildFingerprint": device.adb("shell", "getprop", "ro.build.fingerprint").strip(),
            "reactNative": "0.88.1 Fabric, ReactFeatureFlags.dispatchPointerEvents",
            "appSha256": device.adb("shell", "sha256sum", device.adb("shell", "pm", "path", APP).split(":", 1)[1].strip()).split()[0],
        },
        "cases": {},
    }
    failed = []
    for name in args.cases or CASES:
        scene, method, arguments, upstream = CASES[name]
        entry = {"upstream": upstream, "loadAverage": [round(load, 1) for load in os.getloadavg()]}
        try:
            device.launch(scene)
            entry["observed"] = getattr(Menus(device), method)(*arguments)
            entry["result"] = "passed"
        except Exception as error:  # Keep the other cases running and report each failure.
            entry["result"] = "failed"
            entry["error"] = str(error)[:600]
            failed.append(name)
        if device.buttons:
            device.release()
        events = device.events()
        entry["inputs"] = device.inputs
        entry["callbacks"] = [{k: v for k, v in e.items() if k not in ("order", "bundle")}
                              for e in events if e["event"] in ("open", "final-focus", "query", "mounted", "unmounted", "handle", "item-up",
                                                               "item-click", "down", "cancel", "release", "trigger-unmounted", "checked", "node-open-change", "popover-node-id")]
        if "servedModules" not in report and events:
            ready = next(e for e in events if e["event"] == "ready")
            report["servedFixtureSha256"], report["servedModules"] = served_modules(args.app, args.metro_port, ready)
        report["cases"][name] = entry
        (args.evidence / "report.json").write_text(json.dumps(report, indent=2) + "\n")
        print(name, entry["result"], entry.get("error", ""), flush=True)
    print("failed:", failed)
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
