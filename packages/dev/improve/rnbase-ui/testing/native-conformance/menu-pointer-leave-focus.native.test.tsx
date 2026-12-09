import {
  expectMenuFocus,
  hoverMenuPointer,
  observeMenuHost,
  pressMenuPointer,
  renderMenuKeyboard,
  requestMenuHostFocus,
  sendMenuPointer,
  waitMenuFrame,
} from "#menu-keyboard-fixture";
import * as React from "react";
import { Menu } from "@rnbase-ui/react/menu";
import { render, screen, waitFor } from "@testing-library/react-native";
import { View } from "react-native";

async function hoverItem(inList = false) {
  const Items = inList ? Menu.List : React.Fragment;
  const listProps = inList
    ? { testID: "list", "data-test-menu-host": "list", ref: observeMenuHost("list") }
    : {};
  await renderMenuKeyboard(
    render,
    <View>
      <Menu.Root>
        <Menu.Trigger data-test-menu-host="trigger" ref={observeMenuHost("trigger")}>
          Open
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner data-test-collection-positioner="">
            <Menu.Popup testID="popup" data-test-menu-host="popup" ref={observeMenuHost("popup")}>
              <Items {...listProps}>
                <Menu.Item testID="item" data-test-menu-host="item" ref={observeMenuHost("item")}>
                  Item
                </Menu.Item>
              </Items>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <View
        testID="elsewhere"
        focusable
        data-test-menu-host="elsewhere"
        ref={observeMenuHost("elsewhere")}
      />
    </View>,
    { deliverFocusTransitions: true },
  );
  await pressMenuPointer(screen.getByRole("button", { name: "Open" }));
  const item = await screen.findByTestId("item");
  await hoverMenuPointer(item);
  await waitFor(() => expectMenuFocus(item, false));
  return item;
}

describe.each([
  ["popup", false],
  ["Menu.List", true],
])("native Menu item pointerLeave focus in a %s", (_, inList) => {
  it("keeps focus that moved on before the item heard its blur", async () => {
    const item = await hoverItem(inList);
    const elsewhere = screen.getByTestId("elsewhere", { includeHiddenElements: true });

    // Android focuses a nested Dialog before JavaScript receives the item's blur.
    requestMenuHostFocus(elsewhere);
    await sendMenuPointer(item, "pointerLeave");
    await waitMenuFrame();

    expectMenuFocus(elsewhere, false);
  });

  it("returns the focus the leaving item still holds to its container", async () => {
    const item = await hoverItem(inList);

    await sendMenuPointer(item, "pointerLeave");
    await waitMenuFrame();

    await waitFor(() => expectMenuFocus(screen.getByTestId(inList ? "list" : "popup"), false));
  });
});
