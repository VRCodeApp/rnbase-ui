// Install the Android native boundary before loading the public components.
import {
  activateMenuAccessibility,
  dispatchMenuHostKey,
  expectMenuFocus,
  focusMenuHost,
  observeMenuHost,
  renderMenuKeyboard,
  requestMenuHostFocus,
  waitMenuFrame,
} from "#menu-keyboard-fixture";
import { Menu } from "@rnbase-ui/react/menu";
import { render, screen, waitFor } from "@testing-library/react-native";
import { TextInput } from "react-native";

const { queryNativeRole } = require("#fixture");

async function renderTabMenu({
  cancel,
  defaultOpen = true,
  onClose,
  withOutsideInput = false,
}: {
  cancel: boolean;
  defaultOpen?: boolean;
  onClose?: () => void;
  withOutsideInput?: boolean;
}) {
  const changes = jest.fn();
  await renderMenuKeyboard(
    render,
    <>
      <Menu.Root
        defaultOpen={defaultOpen}
        onOpenChange={(open, details) => {
          changes(open, details.reason);
          if (!open) {
            if (cancel) details.cancel();
            onClose?.();
          }
        }}
      >
        <Menu.Trigger ref={observeMenuHost("tab-trigger")} data-test-menu-host="tab-trigger">
          Toggle
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner data-test-collection-positioner="">
            <Menu.Popup ref={observeMenuHost("tab-menu")} data-test-menu-host="tab-menu">
              <Menu.Item ref={observeMenuHost("tab-item")} data-test-menu-host="tab-item">
                Item
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      {withOutsideInput && (
        <TextInput
          testID="after-menu"
          ref={observeMenuHost("after-menu", true)}
          data-test-menu-host="after-menu"
        />
      )}
    </>,
    { deliverFocusTransitions: true, observeContainment: true },
  );
  await waitMenuFrame();
  return changes;
}

describe("<Menu.Root />", () => {
  it("keeps focus in the menu when a Shift+Tab close is canceled", async () => {
    const changes = await renderTabMenu({ cancel: true });
    const menu = queryNativeRole("getByRole", "menu");
    // Establish the popup focus the pinned test starts from. The renderer supplies no Tab traversal.
    await focusMenuHost(menu);
    expectMenuFocus(menu);
    expect(await dispatchMenuHostKey(menu, { key: "Tab", shiftKey: true }, "keyDown")).toBe(false);
    expectMenuFocus(menu);
    expect(screen.getByRole("button", { name: "Toggle" })).toHaveProp(
      "accessibilityState",
      expect.objectContaining({ expanded: true }),
    );
    expect(changes.mock.calls).toEqual([[false, "focus-out"]]);
  });
});

async function openTabMenu() {
  const trigger = screen.getByRole("button", { name: "Toggle" });
  await focusMenuHost(trigger);
  await activateMenuAccessibility(trigger);
  const menu = await queryNativeRole("findByRole", "menu");
  await focusMenuHost(menu);
  return { trigger, menu };
}

it("returns focus to the trigger when an explicitly delivered Shift+Tab closes the Menu", async () => {
  const changes = await renderTabMenu({ cancel: false, defaultOpen: false });
  const { trigger, menu } = await openTabMenu();
  changes.mockClear();

  expect(await dispatchMenuHostKey(menu, { key: "Tab", shiftKey: true }, "keyDown")).toBe(false);
  await waitFor(() => expect(queryNativeRole("queryByRole", "menu")).toBeNull());
  await waitMenuFrame();
  expect(changes.mock.calls).toEqual([[false, "focus-out"]]);
  expectMenuFocus(trigger);
});

it("preserves explicit editor focus requested during a delivered Shift+Tab close", async () => {
  const changes = await renderTabMenu({
    cancel: false,
    defaultOpen: false,
    withOutsideInput: true,
    onClose: () => requestMenuHostFocus(screen.getByTestId("after-menu")),
  });
  const { menu } = await openTabMenu();
  const editor = screen.getByTestId("after-menu");
  changes.mockClear();

  expect(await dispatchMenuHostKey(menu, { key: "Tab", shiftKey: true }, "keyDown")).toBe(false);
  await waitFor(() => expect(queryNativeRole("queryByRole", "menu")).toBeNull());
  await waitMenuFrame();
  expect(changes.mock.calls).toEqual([[false, "focus-out"]]);
  expectMenuFocus(editor);
});

it("keeps the menu open when its item hands focus to its own popup after reverse traversal", async () => {
  const changes = await renderTabMenu({ cancel: true });
  const item = screen.getByRole("menuitem", { name: "Item" });
  await focusMenuHost(item);
  expectMenuFocus(item);

  // Replay the focus destination observed on Android independently of JS key delivery.
  const menu = queryNativeRole("getByRole", "menu");
  await focusMenuHost(menu);
  expectMenuFocus(menu);
  expect(changes).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Toggle" })).toHaveProp(
    "accessibilityState",
    expect.objectContaining({ expanded: true }),
  );
});

it.each([
  { name: "accepted", cancel: false },
  { name: "vetoed", cancel: true },
])("keeps the explicit outside editor focused when the Menu close is $name", async ({ cancel }) => {
  const changes = await renderTabMenu({ cancel, withOutsideInput: true });
  const item = screen.getByRole("menuitem", { name: "Item" });
  await focusMenuHost(item);
  expectMenuFocus(item);
  const editor = screen.getByTestId("after-menu");

  await focusMenuHost(editor);
  await waitMenuFrame();

  expect(changes.mock.calls).toEqual([[false, "focus-out"]]);
  expect(screen.getByRole("button", { name: "Toggle" })).toHaveProp(
    "accessibilityState",
    expect.objectContaining({ expanded: cancel }),
  );
  expect(queryNativeRole("queryAllByRole", "menu")).toHaveLength(cancel ? 1 : 0);
  expectMenuFocus(editor);
});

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
  await waitFor(() => expect(queryNativeRole("queryAllByRole", "menu")).toHaveLength(0));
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
