import {
  expectMenuFocus,
  focusMenuHost,
  observeMenuHost,
  pressBoundMenuTab,
  pressMenuPointer,
  renderMenuKeyboard,
  waitMenuFrame,
} from "#menu-keyboard-fixture";
import * as React from "react";
import { Menu } from "@rnbase-ui/react/menu";
import { render, screen, waitFor } from "@testing-library/react-native";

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
