// Install the Android native boundary before loading the public components.
import {
  activateMenuAccessibility,
  expectMenuFocus,
  focusMenuHost,
  observeMenuHost,
  renderMenuKeyboard,
  waitMenuFrame,
} from "#menu-keyboard-fixture";
import { Menu } from "@rnbase-ui/react/menu";
import { render, screen, waitFor } from "@testing-library/react-native";
import { TextInput } from "react-native";

it("keeps a standalone Menu open across a portaled submenu handoff and closes both on outside focus", async () => {
  const parentChange = jest.fn();
  const submenuChange = jest.fn();
  await renderMenuKeyboard(
    render,
    <>
      <Menu.Root defaultOpen onOpenChange={parentChange}>
        <Menu.Trigger>Actions</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner data-test-collection-positioner="">
            <Menu.Popup ref={observeMenuHost("parent-popup")} data-test-menu-host="parent-popup">
              <Menu.Item ref={observeMenuHost("parent-item")} data-test-menu-host="parent-item">
                Parent item
              </Menu.Item>
              <Menu.SubmenuRoot onOpenChange={submenuChange}>
                <Menu.SubmenuTrigger
                  ref={observeMenuHost("submenu-trigger")}
                  data-test-menu-host="submenu-trigger"
                >
                  More
                </Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner data-test-collection-positioner="">
                    <Menu.Popup>
                      <Menu.Item
                        ref={observeMenuHost("child-item")}
                        data-test-menu-host="child-item"
                      >
                        Submenu item
                      </Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <TextInput
        testID="outside"
        ref={observeMenuHost("outside", true)}
        data-test-menu-host="outside"
      />
    </>,
    { deliverFocusTransitions: true, observeContainment: true },
  );

  await waitMenuFrame();
  const submenuTrigger = screen.getByRole("menuitem", { name: "More" });
  await focusMenuHost(submenuTrigger);
  await activateMenuAccessibility(submenuTrigger);
  expect(submenuChange.mock.calls.map(([open]) => open)).toEqual([true]);
  submenuChange.mockClear();
  const submenuItem = await screen.findByRole("menuitem", { name: "Submenu item" });
  await focusMenuHost(submenuItem);
  expect(parentChange.mock.calls.map(([, details]) => details.reason)).toEqual([]);
  expect(submenuChange).not.toHaveBeenCalled();
  expectMenuFocus(submenuItem);

  const outside = screen.getByTestId("outside");
  await focusMenuHost(outside);
  await waitFor(() => expect(screen.queryAllByRole("menu")).toHaveLength(0));
  for (const change of [parentChange, submenuChange]) {
    expect(change).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "focus-out" }));
  }
  expectMenuFocus(outside);
});

it("requests a filtered Menu close once when outside focus is accepted and the close is vetoed", async () => {
  const close = jest.fn();
  await renderMenuKeyboard(
    render,
    <>
      <Menu.FilterProvider>
        <Menu.Root
          defaultOpen
          modal={false}
          onOpenChange={(open, details) => {
            if (!open) {
              close(details.reason);
              details.cancel();
            }
          }}
        >
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner data-test-collection-positioner="">
              <Menu.Popup ref={observeMenuHost("filter-popup")} data-test-menu-host="filter-popup">
                <Menu.Input
                  aria-label="Filter actions"
                  ref={observeMenuHost("filter-input", true)}
                  data-test-menu-host="filter-input"
                />
                <Menu.List>
                  <Menu.Item>Rename</Menu.Item>
                </Menu.List>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </Menu.FilterProvider>
      <TextInput
        testID="outside"
        ref={observeMenuHost("outside", true)}
        data-test-menu-host="outside"
      />
    </>,
    { deliverFocusTransitions: true, observeContainment: true },
  );

  const input = screen.getByRole("searchbox", { name: "Filter actions" });
  await focusMenuHost(input);
  const outside = screen.getByTestId("outside");
  await focusMenuHost(outside);

  expect(close.mock.calls).toEqual([["focus-out"]]);
  expect(screen.getByRole("button", { name: "Actions" })).toHaveProp(
    "accessibilityState",
    expect.objectContaining({ expanded: true }),
  );
  expectMenuFocus(outside);
});
