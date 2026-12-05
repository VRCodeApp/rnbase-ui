// Install the Android view-manager boundary before loading the public components.
import {
  blurMenuHost,
  expectMenuFocus,
  expectNoMenuFocus,
  focusMenuHost,
  observeMenuHost,
  pressMenuKeys,
  pressMenuPointer,
  renderMenuKeyboard,
  waitMenuFrame,
} from "#menu-keyboard-fixture";
import * as React from "react";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Menu } from "@rnbase-ui/react/menu";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import { Pressable, Text } from "react-native";

const { queryNativeRole } = require("#fixture");

const deliveredFocus = { observeContainment: true, deliverFocusTransitions: true };

function PlainMenu({
  children,
  triggerLabel = "Toggle",
  itemLabel = "Item",
  ...props
}: React.PropsWithChildren<Omit<Menu.Root.Props, "children">> & {
  triggerLabel?: string;
  itemLabel?: string;
}) {
  return (
    <Menu.Root {...props}>
      <Menu.Trigger
        testID="menu-trigger"
        data-test-menu-host="trigger"
        ref={observeMenuHost("trigger")}
      >
        {triggerLabel}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner data-test-collection-positioner="">
          <Menu.Popup
            testID="menu-popup"
            data-test-menu-host="menu-popup"
            ref={observeMenuHost("menu-popup")}
          >
            <Menu.Item data-test-menu-host="item" ref={observeMenuHost("item")}>
              {itemLabel}
            </Menu.Item>
            {children}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function StockButton({ id, label }: { id: string; label: string }) {
  return (
    <Pressable
      testID={id}
      accessibilityRole="button"
      data-test-menu-host={id}
      ref={observeMenuHost(id)}
      onPress={() => {}}
    >
      <Text>{label}</Text>
    </Pressable>
  );
}

function trigger() {
  return screen.getByRole("button", { name: "Toggle" });
}

function expectExpanded(expanded: boolean) {
  expect(trigger()).toHaveProp("accessibilityState", expect.objectContaining({ expanded }));
}

async function openWithFocusedTrigger(modal: boolean, followingButton = false) {
  const change = jest.fn();
  await renderMenuKeyboard(
    render,
    <>
      <StockButton id="before" label="Before" />
      <PlainMenu modal={modal} onOpenChange={change} />
      {followingButton && <StockButton id="after" label="After" />}
    </>,
    deliveredFocus,
  );
  await pressMenuPointer(trigger());
  expect(await screen.findByTestId("menu-popup")).toBeVisible();
  expect(change).toHaveBeenCalledWith(true, expect.objectContaining({ reason: "trigger-press" }));
  change.mockClear();

  await focusMenuHost(trigger());
  expectMenuFocus(trigger());
  expectExpanded(true);
  expect(change).not.toHaveBeenCalled();
  return change;
}

describe("<Menu.Trigger />", () => {
  describe("tabbing backward from the open trigger", () => {
    it.each([true, false])("focuses the preceding element when modal=%s", async (modal) => {
      const change = await openWithFocusedTrigger(modal);
      const before = screen.getByTestId("before", { includeHiddenElements: true });

      // The stock Shift+Tab produced this destination. Replay its accepted native focus event.
      await focusMenuHost(before);

      await waitFor(() =>
        expect(screen.queryByTestId("menu-popup", { includeHiddenElements: true })).toBeNull(),
      );
      await waitMenuFrame();
      expectMenuFocus(before);
      expectExpanded(false);
      expect(change.mock.calls).toEqual([
        [false, expect.objectContaining({ reason: "focus-out" })],
      ]);
    });
  });
});

async function openNestedDialog() {
  const menuChange = jest.fn();
  const dialogChange = jest.fn();
  const dialogActions = React.createRef<Dialog.Root.Actions>();
  await renderMenuKeyboard(
    render,
    <PlainMenu triggerLabel="Open Menu" itemLabel="Item 1" onOpenChange={menuChange}>
      <Dialog.Root onOpenChange={dialogChange} actionsRef={dialogActions}>
        <Menu.Item
          testID="dialog-trigger"
          data-test-menu-host="dialog-trigger"
          ref={observeMenuHost("dialog-trigger")}
          render={<Dialog.Trigger />}
          nativeButton
          closeOnClick={false}
        >
          Open Dialog
        </Menu.Item>
        <Dialog.Portal>
          <Dialog.Popup testID="dialog-popup">
            <StockButton id="dialog-button" label="Dialog Button" />
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
      <Menu.Item>Item 2</Menu.Item>
    </PlainMenu>,
    deliveredFocus,
  );

  await pressMenuPointer(screen.getByTestId("menu-trigger"));
  expect(await screen.findByTestId("menu-popup")).toBeVisible();
  await pressMenuPointer(screen.getByTestId("dialog-trigger"));
  const dialog = await screen.findByTestId("dialog-popup");
  const button = screen.getByTestId("dialog-button");
  expect(dialog).toContainElement(button);
  expect(menuChange.mock.calls.map(([open]) => open)).toEqual([true]);
  expect(dialogChange.mock.calls.map(([open]) => open)).toEqual([true]);
  menuChange.mockClear();
  dialogChange.mockClear();

  await focusMenuHost(button);
  expectMenuFocus(button);
  return { button, dialogActions, dialogChange, menuChange };
}

function expectNestedDialogOpen() {
  // The modal Dialog hides the Menu from accessibility while its mounted surface stays open.
  expect(screen.getByTestId("menu-popup", { includeHiddenElements: true })).toHaveProp(
    "data-open",
    "",
  );
  expect(screen.getByTestId("dialog-popup")).toBeVisible();
  expect(screen.getByTestId("dialog-popup")).toHaveProp("data-open", "");
}

function IgnoreFocusOutMenu({ onOpenChange }: Pick<Menu.Root.Props, "onOpenChange">) {
  const [open, setOpen] = React.useState(false);
  return (
    <PlainMenu
      modal={false}
      open={open}
      onOpenChange={(next, details) => {
        onOpenChange?.(next, details);
        if (details.reason !== "focus-out") setOpen(next);
      }}
    />
  );
}

describe("<Menu.Root />", () => {
  it("returns focus on Escape after a controlled root ignores a Shift+Tab close", async () => {
    const change = jest.fn();
    await renderMenuKeyboard(render, <IgnoreFocusOutMenu onOpenChange={change} />, deliveredFocus);
    await pressMenuPointer(trigger());
    const menu = await queryNativeRole("findByRole", "menu");
    change.mockClear();

    // Android accepted focus on the popup and emitted no close; ArrowDown and Escape were delivered.
    await focusMenuHost(menu);
    expectMenuFocus(menu);
    expectExpanded(true);
    expect(change).not.toHaveBeenCalled();

    await pressMenuKeys("[ArrowDown]");
    const item = screen.getByRole("menuitem", { name: "Item" });
    await waitFor(() => expectMenuFocus(item));
    expect(change).not.toHaveBeenCalled();

    await pressMenuKeys("[Escape]");
    await waitFor(() => expect(queryNativeRole("queryByRole", "menu")).toBeNull());
    await waitFor(() => expectMenuFocus(trigger()));
    expect(change.mock.calls).toEqual([[false, expect.objectContaining({ reason: "escape-key" })]]);
  });

  it("keeps the trigger expanded when stock traversal focuses the popup without requesting a close", async () => {
    const change = jest.fn();
    await renderMenuKeyboard(
      render,
      <PlainMenu
        defaultOpen
        onOpenChange={(next, details) => {
          if (!next) details.cancel();
          change(next, details);
        }}
      />,
      deliveredFocus,
    );
    const menu = await queryNativeRole("findByRole", "menu");

    // This physical key moved within the open Menu, so no cancellation was exercised on Android.
    await focusMenuHost(menu);
    await waitMenuFrame();
    expectMenuFocus(menu);
    expectExpanded(true);
    expect(change).not.toHaveBeenCalled();
  });

  // The pinned test creates the same inline contained Menu for both table rows.
  describe.each([{ name: "contained triggers" }, { name: "detached triggers" }])(
    "when using $name",
    () => {
      describe("nested popups", () => {
        it("keeps the menu and dialog open when pressing Shift+Tab inside a nested dialog", async () => {
          const { button, dialogChange, menuChange } = await openNestedDialog();

          // On stock Android this key blurred the verified button with no accepted next host.
          await blurMenuHost(button);
          await waitMenuFrame();
          await waitMenuFrame();

          expectNestedDialogOpen();
          expectNoMenuFocus();
          expect(dialogChange).not.toHaveBeenCalled();
          expect(menuChange).not.toHaveBeenCalled();
        });
      });
    },
  );
});

it("uses the accepted host rather than always sending focus to the preceding button", async () => {
  const change = await openWithFocusedTrigger(false, true);
  const after = screen.getByTestId("after");
  await focusMenuHost(after);

  await waitFor(() =>
    expect(screen.queryByTestId("menu-popup", { includeHiddenElements: true })).toBeNull(),
  );
  await waitMenuFrame();
  expectMenuFocus(after);
  expectMenuFocus(screen.getByTestId("before"), true);
  expect(change.mock.calls).toEqual([[false, expect.objectContaining({ reason: "focus-out" })]]);
});

it("observes a committed nested Dialog close after otherwise identical focus setup", async () => {
  const { button, dialogActions, dialogChange, menuChange } = await openNestedDialog();
  await blurMenuHost(button);
  expectNestedDialogOpen();

  await act(() => dialogActions.current!.close());

  await waitFor(() =>
    expect(screen.queryByTestId("dialog-popup", { includeHiddenElements: true })).toBeNull(),
  );
  expect(screen.getByTestId("menu-popup")).toBeVisible();
  expect(dialogChange.mock.calls.map(([open]) => open)).toEqual([false]);
  expect(menuChange).not.toHaveBeenCalled();
});
