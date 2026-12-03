import {
  dispatchMenuHostKey,
  expectMenuFocus,
  focusMenuHost,
  menuCallbackHost,
  observeMenuHost,
  pressBoundMenuTab,
  pressMenuPointer,
  renderMenuKeyboard,
  waitMenuFrame,
} from "#menu-keyboard-fixture";
import * as React from "react";
import { findNodeHandle, View } from "react-native";
import { Button } from "@rnbase-ui/react/button";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { render, screen, waitFor } from "@testing-library/react-native";

const hidden = { includeHiddenElements: true };
type Host = ReturnType<typeof screen.getByTestId>;

function isWithin(host: Host, ancestor: Host) {
  for (let parent = host.parent; parent; parent = parent.parent) {
    if (parent === ancestor) return true;
  }
  return false;
}

describe("useTriggerFocusGuards", () => {
  describe.each([
    { name: "Menu", Family: Menu, Inside: Menu.Item },
    { name: "Popover", Family: Popover, Inside: Button },
  ])("$name", ({ name, Family, Inside }) => {
    describe.each(["forward", "backward"])("tabbing %s", (direction) => {
      it("preserves the surrounding modal dialog focus trap", async () => {
        const backward = direction === "backward";
        const onChildOpenChange = jest.fn();
        const destination = (
          <Button
            testID="dialog-inside"
            ref={observeMenuHost("dialog-inside")}
            data-test-menu-host="dialog-inside"
          >
            Inside dialog
          </Button>
        );
        await renderMenuKeyboard(
          render,
          <View>
            <Button testID="outside" ref={observeMenuHost("outside")} data-test-menu-host="outside">
              Outside dialog
            </Button>
            <Dialog.Root defaultOpen>
              <Dialog.Portal>
                <Dialog.Popup
                  testID="dialog"
                  ref={observeMenuHost("dialog")}
                  data-test-menu-host="dialog"
                  style={{ position: "relative" }}
                >
                  {!backward && destination}
                  <Family.Root modal={false} onOpenChange={onChildOpenChange}>
                    <Family.Trigger
                      tabIndex={-1}
                      testID="trigger"
                      ref={observeMenuHost("trigger")}
                      data-test-menu-host="trigger"
                    >
                      Toggle
                    </Family.Trigger>
                    <Family.Portal>
                      <Family.Positioner
                        data-test-collection-positioner=""
                        ref={observeMenuHost("child-positioner")}
                        data-test-menu-host="child-positioner"
                      >
                        <Family.Popup
                          testID="child-popup"
                          ref={observeMenuHost("child-popup")}
                          data-test-menu-host="child-popup"
                        >
                          <Inside
                            testID="child-inside"
                            ref={observeMenuHost("child-inside")}
                            data-test-menu-host="child-inside"
                          >
                            Inside
                          </Inside>
                        </Family.Popup>
                      </Family.Positioner>
                    </Family.Portal>
                  </Family.Root>
                  {backward && destination}
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </View>,
          { observeContainment: true, deliverFocusTransitions: true, wrapPortalHost: false },
        );

        const outside = screen.getByTestId("outside", hidden);
        const dialog = screen.getByTestId("dialog");
        const inside = screen.getByTestId("dialog-inside");
        const trigger = screen.getByTestId("trigger");
        const windows = screen.container.queryAll(
          (node) => node.props.transparent && node.props.visible,
        );
        expect(windows).toHaveLength(1);
        const [window] = windows;
        const [parentScope] = window.queryAll((node) => node.props.dialogKeyboardMode === "modal");
        expect(isWithin(outside, window)).toBe(false);
        expect(isWithin(inside, parentScope)).toBe(true);
        expect(isWithin(trigger, parentScope)).toBe(true);
        await focusMenuHost(inside);
        expectMenuFocus(inside);
        await pressMenuPointer(trigger, true);
        await waitMenuFrame();
        const childPopup = screen.getByTestId("child-popup");
        const childInside = screen.getByTestId("child-inside");
        expect(isWithin(childPopup, window)).toBe(true);
        expect(isWithin(childPopup, parentScope)).toBe(false);
        const triggerTag = findNodeHandle(menuCallbackHost(trigger));
        if (name === "Menu") {
          expect(
            window.queryAll((node) => node.props.menuTabAnchor?.tag === triggerTag),
          ).toHaveLength(1);
        } else {
          const popupTag = findNodeHandle(menuCallbackHost(childPopup));
          expect(
            window.queryAll((node) =>
              node.props.popoverTabBindings?.some(
                (binding: { popupTag: number; triggerTag: number }) =>
                  binding.popupTag === popupTag && binding.triggerTag === triggerTag,
              ),
            ),
          ).toHaveLength(1);
        }
        // The browser opens onto the Menu popup or Popover's first button before setting the origin.
        // Replay their focus events here. The Android fixture measures the ensuing Tab destination.
        await focusMenuHost(name === "Menu" ? childPopup : childInside);
        const origin = backward ? trigger : childInside;
        await focusMenuHost(origin);
        expect(trigger.props.accessibilityState.expanded).toBe(true);
        expect(trigger).toHaveProp("focusable", false);
        expectMenuFocus(origin);

        if (name === "Menu" && !backward) {
          await pressBoundMenuTab(origin, inside, trigger);
        } else {
          if (name === "Popover") {
            await dispatchMenuHostKey(origin, { key: "Tab", shiftKey: backward }, "keyDown");
          }
          expect(screen.getByTestId("child-popup")).toBe(childPopup);
          await focusMenuHost(inside);
        }

        await waitFor(() => expect(screen.queryByTestId("child-popup", hidden)).toBeNull());
        expect(screen.getByTestId("dialog")).toBe(dialog);
        expect(
          onChildOpenChange.mock.calls.map(([open, details]) => [open, details.reason]),
        ).toEqual([
          [true, "trigger-press"],
          [false, "focus-out"],
        ]);
        expectMenuFocus(inside);
        expectMenuFocus(outside, true);
      });
    });
  });
});
