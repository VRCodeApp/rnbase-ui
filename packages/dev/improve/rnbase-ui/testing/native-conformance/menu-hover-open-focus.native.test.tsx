import {
  expectMenuFocus,
  hoverMenuPointer,
  isMenuHostHighlighted,
  observeMenuHost,
  renderMenuKeyboard,
  waitMenuFrame,
} from "#menu-keyboard-fixture";
import * as React from "react";
import { Menu } from "@rnbase-ui/react/menu";
import { render, screen, waitFor } from "@testing-library/react-native";

describe("native Menu hover-open focus", () => {
  it("focuses the popup without highlighting an item", async () => {
    const highlighted = jest.fn();
    await renderMenuKeyboard(
      render,
      <Menu.Root onItemHighlighted={highlighted}>
        <Menu.Trigger
          openOnHover
          delay={0}
          testID="trigger"
          data-test-menu-host="trigger"
          ref={observeMenuHost("trigger")}
        >
          Open
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner data-test-collection-positioner="">
            <Menu.Popup testID="popup" data-test-menu-host="popup" ref={observeMenuHost("popup")}>
              <Menu.Item testID="item" data-test-menu-host="item" ref={observeMenuHost("item")}>
                Item
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
      { deliverFocusTransitions: true },
    );

    await hoverMenuPointer(screen.getByTestId("trigger"));
    const item = await screen.findByTestId("item");
    await waitMenuFrame();
    await waitMenuFrame();

    await waitFor(() => expectMenuFocus(screen.getByTestId("popup"), false));
    expect(isMenuHostHighlighted(item)).toBe(false);
    expect(highlighted.mock.calls.filter(([target]) => target != null)).toEqual([]);
  });
});
