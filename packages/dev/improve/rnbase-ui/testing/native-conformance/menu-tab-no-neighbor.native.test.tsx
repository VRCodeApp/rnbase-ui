import {
  bindPopupTab,
  expectMenuFocus,
  focusMenuHost,
  observeMenuHost,
  pressBoundMenuTab,
  pressMenuPointer,
  renderMenuKeyboard,
  waitMenuFrame,
} from "#menu-keyboard-fixture";
import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { render, screen, waitFor } from "@testing-library/react-native";

const routes = [
  { family: "Menu", direction: "backward" },
  { family: "Popover", direction: "forward" },
  { family: "Popover", direction: "backward" },
] as const;

const hidden = { includeHiddenElements: true };
const options = { observeContainment: true, deliverFocusTransitions: true };

describe.each(routes)(
  "useTriggerFocusGuards › $family › tabbing $direction",
  ({ family, direction }) => {
    const Family = family === "Menu" ? Menu : Popover;
    const Inside = family === "Menu" ? Menu.Item : Button;
    const backward = direction === "backward";

    async function setup(tabIndex: 0 | -1, veto = false) {
      const onClose = jest.fn<
        void,
        [Menu.Root.ChangeEventDetails | Popover.Root.ChangeEventDetails]
      >((details) => {
        if (veto) details.cancel();
      });
      await renderMenuKeyboard(
        render,
        <Family.Root
          modal={false}
          onOpenChange={(open, details) => {
            if (!open) onClose(details);
          }}
        >
          <Family.Trigger
            tabIndex={tabIndex}
            ref={observeMenuHost("trigger")}
            data-test-menu-host="trigger"
            testID="trigger"
          >
            Toggle
          </Family.Trigger>
          <Family.Portal>
            <Family.Positioner data-test-collection-positioner="">
              <Family.Popup
                ref={observeMenuHost("popup")}
                data-test-menu-host="popup"
                testID="popup"
              >
                <Inside
                  ref={observeMenuHost("inside")}
                  data-test-menu-host="inside"
                  testID="inside"
                >
                  Inside
                </Inside>
              </Family.Popup>
            </Family.Positioner>
          </Family.Portal>
        </Family.Root>,
        options,
      );
      const trigger = screen.getByTestId("trigger");
      await pressMenuPointer(trigger, true);
      const inside = await screen.findByTestId("inside");
      await focusMenuHost(inside);
      if (backward) await focusMenuHost(trigger);
      const popup = screen.getByTestId("popup");
      return {
        trigger,
        popup,
        source: backward ? trigger : inside,
        onClose,
        tab: bindPopupTab(popup, trigger, family === "Menu"),
      };
    }

    it.each([0, -1] as const)(
      "returns focus to the trigger when no outside element is tabbable and trigger tabIndex=%s",
      async (tabIndex) => {
        const { trigger, source, onClose, tab } = await setup(tabIndex);
        const event = await tab(source, backward);
        expect(onClose.mock.calls).toEqual([
          [expect.objectContaining({ reason: "focus-out", event })],
        ]);
        expectMenuFocus(trigger);
        await waitFor(() => expect(screen.queryByTestId("popup", hidden)).toBeNull());
        await waitMenuFrame();
        expectMenuFocus(trigger);
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(trigger).toHaveProp("focusable", tabIndex === 0);
      },
    );

    it("leaves focus and the boundary in place when the consumer vetoes Tab", async () => {
      const { source, popup, onClose, tab } = await setup(-1, true);
      await tab(source, backward);
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onClose.mock.calls[0]?.[0].isCanceled).toBe(true);
      expect(screen.getByTestId("popup")).toBe(popup);
      expectMenuFocus(source);
    });
  },
);

it("only the active nested popup accepts a boundary Tab", async () => {
  const closeParent = jest.fn();
  const closeChild = jest.fn();
  await renderMenuKeyboard(
    render,
    <Popover.Root modal={false} onOpenChange={(open) => !open && closeParent()}>
      <Popover.Trigger
        ref={observeMenuHost("trigger")}
        data-test-menu-host="trigger"
        testID="trigger"
      >
        Toggle
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner data-test-collection-positioner="">
          <Popover.Popup ref={observeMenuHost("popup")} data-test-menu-host="popup" testID="popup">
            <Menu.Root modal={false} onOpenChange={(open) => !open && closeChild()}>
              <Menu.Trigger
                ref={observeMenuHost("child-trigger")}
                data-test-menu-host="child-trigger"
                testID="child-trigger"
              >
                Child
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner data-test-collection-positioner="">
                  <Menu.Popup
                    ref={observeMenuHost("child-popup")}
                    data-test-menu-host="child-popup"
                    testID="child-popup"
                  >
                    <Menu.Item>Child item</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>,
    options,
  );
  const trigger = screen.getByTestId("trigger");
  await pressMenuPointer(trigger, true);
  const parentTab = bindPopupTab(await screen.findByTestId("popup"), trigger, false);
  const childTrigger = screen.getByTestId("child-trigger");
  await pressMenuPointer(childTrigger, true);
  const childTab = bindPopupTab(await screen.findByTestId("child-popup"), childTrigger, true);

  await focusMenuHost(childTrigger);
  await parentTab(childTrigger, false);
  expect(closeParent).not.toHaveBeenCalled();
  expect(closeChild).not.toHaveBeenCalled();

  await childTab(childTrigger, true);
  expect(closeChild).toHaveBeenCalledTimes(1);
  expect(closeParent).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.queryByTestId("child-popup", hidden)).toBeNull());
  expect(screen.getByTestId("popup")).toBeOnTheScreen();
  expectMenuFocus(childTrigger);
});

describe("useTriggerFocusGuards › Menu › tabbing forward", () => {
  it.each([0, -1] as const)(
    "returns focus to the trigger when no outside element is tabbable and trigger tabIndex=%s",
    async (tabIndex) => {
      const closed = jest.fn();
      await renderMenuKeyboard(
        render,
        <Menu.Root
          modal={false}
          onOpenChange={(open, details) => {
            if (!open) closed(details.reason);
          }}
        >
          <Menu.Trigger
            tabIndex={tabIndex}
            data-test-menu-host="trigger"
            ref={observeMenuHost("trigger")}
            testID="trigger"
          >
            Toggle
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner data-test-collection-positioner="">
              <Menu.Popup data-test-menu-host="popup" ref={observeMenuHost("popup")} testID="popup">
                <Menu.Item
                  data-test-menu-host="inside"
                  ref={observeMenuHost("inside")}
                  testID="inside"
                >
                  Inside
                </Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
        { observeContainment: true, deliverFocusTransitions: true },
      );
      const trigger = screen.getByTestId("trigger");
      await pressMenuPointer(trigger, true);
      const inside = await screen.findByTestId("inside");
      await focusMenuHost(inside);
      expectMenuFocus(inside);
      await pressBoundMenuTab(inside, null, trigger);
      expectMenuFocus(trigger);
      await waitFor(() =>
        expect(screen.queryByTestId("popup", { includeHiddenElements: true })).toBeNull(),
      );
      await waitMenuFrame();
      expectMenuFocus(trigger);
      expect(trigger).toHaveProp("focusable", tabIndex === 0);
      expect(closed.mock.calls).toEqual([["focus-out"]]);
    },
  );
});
