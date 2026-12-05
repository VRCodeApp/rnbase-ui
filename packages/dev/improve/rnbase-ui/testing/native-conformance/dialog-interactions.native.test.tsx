import * as React from "react";
import { AlertDialog } from "@rnbase-ui/react/alert-dialog";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Pressable, Text, View } from "react-native";
import {
  flushOverlayCloseFocus,
  nativeEscape,
  nativeOutsidePress,
  nativePointer,
  nativePublicHost,
  placeNestedFixturePopover,
  renderUnderPortalHost,
} from "#overlay-fixture";

const { queryNativeRole } = require("#fixture");

afterAll(flushOverlayCloseFocus);

function button(label: string, includeHiddenElements = false) {
  return screen.getByRole("button", { name: label, includeHiddenElements });
}

async function press(label: string, includeHiddenElements = false) {
  await fireEvent.press(button(label, includeHiddenElements));
}

function CountedPopup({ testID, children }: { testID: string; children?: React.ReactNode }) {
  return (
    <Dialog.Popup
      testID={testID}
      render={(props, state) => (
        <View {...props}>
          <Text testID={`${testID}-count`}>{state.nestedOpenDialogCount}</Text>
          {props.children}
        </View>
      )}
    >
      {children}
    </Dialog.Popup>
  );
}

function assertCount(testID: string, count: number) {
  expect(screen.getByTestId(`${testID}-count`, { includeHiddenElements: true })).toHaveTextContent(
    new RegExp(`^${count}$`),
  );
}

describe("<Dialog.Popup /> › nested dialog count", () => {
  it("provides the number of open nested dialogs as a CSS variable", async () => {
    await renderUnderPortalHost(
      <Dialog.Root>
        <Dialog.Trigger>Trigger 0</Dialog.Trigger>
        <Dialog.Portal>
          <CountedPopup testID="popup0">
            <Dialog.Root>
              <Dialog.Trigger>Trigger 1</Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Popup testID="popup1">
                  <Dialog.Root>
                    <Dialog.Trigger>Trigger 2</Dialog.Trigger>
                    <Dialog.Portal>
                      <Dialog.Popup testID="popup2">
                        <Dialog.Close>Close 2</Dialog.Close>
                      </Dialog.Popup>
                    </Dialog.Portal>
                  </Dialog.Root>
                  <Dialog.Close>Close 1</Dialog.Close>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </CountedPopup>
        </Dialog.Portal>
      </Dialog.Root>,
    );
    await press("Trigger 0");
    expect(screen.getByTestId("popup0")).toBeVisible();
    assertCount("popup0", 0);
    await press("Trigger 1");
    expect(screen.getByTestId("popup1")).toBeVisible();
    assertCount("popup0", 1);
    await press("Trigger 2");
    expect(screen.getByTestId("popup2")).toBeVisible();
    assertCount("popup0", 2);
    await press("Close 2");
    assertCount("popup0", 1);
    await press("Close 1");
    assertCount("popup0", 0);
  });

  function ConditionalDialog({ inside }: { inside: boolean }) {
    const [showNested, setShowNested] = React.useState(true);
    const toggle = (
      <Pressable accessibilityRole="button" onPress={() => setShowNested(false)}>
        <Text>toggle</Text>
      </Pressable>
    );
    return (
      <>
        {!inside && toggle}
        <Dialog.Root>
          <Dialog.Trigger>Trigger 0</Dialog.Trigger>
          <Dialog.Portal>
            <CountedPopup testID="popup0">
              {showNested && (
                <Dialog.Root>
                  <Dialog.Trigger>Trigger 1</Dialog.Trigger>
                  <Dialog.Portal>
                    <Dialog.Popup testID="popup1">
                      <Dialog.Close>Close 1</Dialog.Close>
                    </Dialog.Popup>
                  </Dialog.Portal>
                </Dialog.Root>
              )}
              {inside && toggle}
              <Dialog.Close>Close 0</Dialog.Close>
            </CountedPopup>
          </Dialog.Portal>
        </Dialog.Root>
      </>
    );
  }

  it("decrements the count when an open nested dialog is unmounted", async () => {
    await renderUnderPortalHost(<ConditionalDialog inside={false} />);
    await press("Trigger 0");
    expect(screen.getByTestId("popup0")).toBeVisible();
    assertCount("popup0", 0);
    await press("Trigger 1");
    expect(screen.getByTestId("popup1")).toBeVisible();
    assertCount("popup0", 1);
    await press("toggle", true);
    expect(screen.queryByTestId("popup1")).toBeNull();
    assertCount("popup0", 0);
  });

  it("does not change the count when a closed nested dialog is unmounted", async () => {
    await renderUnderPortalHost(<ConditionalDialog inside />);
    await press("Trigger 0");
    expect(screen.getByTestId("popup0")).toBeVisible();
    assertCount("popup0", 0);
    await press("toggle");
    expect(screen.queryByRole("button", { name: "Trigger 1" })).toBeNull();
    assertCount("popup0", 0);
  });

  it("increments for nested alert dialog and decrements on close (cross-type)", async () => {
    await renderUnderPortalHost(
      <Dialog.Root>
        <Dialog.Trigger>Open Dialog</Dialog.Trigger>
        <Dialog.Portal>
          <CountedPopup testID="parent-dialog">
            <AlertDialog.Root>
              <AlertDialog.Trigger>Open Alert</AlertDialog.Trigger>
              <AlertDialog.Portal>
                <AlertDialog.Popup testID="nested-alert">
                  <AlertDialog.Close>Close Alert</AlertDialog.Close>
                </AlertDialog.Popup>
              </AlertDialog.Portal>
            </AlertDialog.Root>
            <Dialog.Close>Close Dialog</Dialog.Close>
          </CountedPopup>
        </Dialog.Portal>
      </Dialog.Root>,
    );
    await press("Open Dialog");
    expect(screen.getByTestId("parent-dialog")).toBeVisible();
    assertCount("parent-dialog", 0);
    await press("Open Alert");
    expect(screen.getByTestId("nested-alert")).toBeVisible();
    assertCount("parent-dialog", 1);
    await press("Close Alert");
    assertCount("parent-dialog", 0);
  });
});

describe("<Dialog.Root />", () => {
  describe.each([
    { name: "contained triggers" },
    { name: "detached triggers" },
    { name: "multiple detached triggers" },
  ])("when using $name", ({ name }) => {
    describe("nested popups", () => {
      it("should not close the parent menu when Escape is pressed in a nested dialog", async () => {
        const handle = Dialog.createHandle();
        const detached = name !== "contained triggers";
        const trigger = (
          <Menu.Item
            closeOnClick={false}
            nativeButton
            render={<Dialog.Trigger handle={detached ? handle : undefined} />}
          >
            Open dialog
          </Menu.Item>
        );
        await renderUnderPortalHost(
          <Menu.Root>
            <Menu.Trigger>Open menu</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner testID="menu-popup-positioner">
                <Menu.Popup testID="menu-popup">
                  {detached && trigger}
                  {name === "multiple detached triggers" && (
                    <Dialog.Trigger handle={handle}>Open another</Dialog.Trigger>
                  )}
                  <Dialog.Root handle={detached ? handle : undefined}>
                    {!detached && trigger}
                    <Dialog.Portal>
                      <Dialog.Popup testID="nested-dialog">
                        Dialog content
                        <Dialog.Close>Close</Dialog.Close>
                      </Dialog.Popup>
                    </Dialog.Portal>
                  </Dialog.Root>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>,
        );
        await press("Open menu");
        await placeNestedFixturePopover("Open menu", "menu-popup");
        expect(queryNativeRole("getByRole", "menu")).toBeVisible();
        await fireEvent.press(await screen.findByRole("menuitem", { name: "Open dialog" }));
        const dialog = await screen.findByTestId("nested-dialog");
        expect(dialog).toBeVisible();
        await nativeEscape(dialog);
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(queryNativeRole("getByRole", "menu")).toBeVisible();
      });
    });
  });

  it("does not close on a right-button outside press", async () => {
    const onOpenChange = jest.fn();
    await renderUnderPortalHost(
      <>
        <Pressable testID="outside">
          <Text>Outside</Text>
        </Pressable>
        <Dialog.Root defaultOpen modal="trap-focus" onOpenChange={onOpenChange}>
          <Dialog.Portal>
            <Dialog.Popup testID="dialog">Dialog</Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </>,
    );
    const outside = screen.getByTestId("outside", { includeHiddenElements: true });
    await nativePointer(outside, "pointerDown", { button: 2, pointerType: "mouse" });
    await nativePointer(outside, "pointerUp", { button: 2, pointerType: "mouse" });
    expect(screen.getByTestId("dialog")).toBeVisible();
    expect(onOpenChange).not.toHaveBeenCalled();
    await nativeOutsidePress(outside);
    await waitFor(() => expect(screen.queryByTestId("dialog")).toBeNull());
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "outside-press" }),
    );
  });

  it("opens a handle-backed dialog as topmost over a dialog that opened while it was closed", async () => {
    const help = Dialog.createHandle();
    await renderUnderPortalHost(
      <Dialog.Root handle={help}>
        <Dialog.Portal>
          <Dialog.Backdrop testID="help-backdrop" />
          <CountedPopup testID="help">Help</CountedPopup>
        </Dialog.Portal>
        <Dialog.Root>
          <Dialog.Trigger>Open section</Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Popup testID="section">
              <Dialog.Trigger handle={help}>Open help</Dialog.Trigger>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </Dialog.Root>,
    );
    async function openHelp() {
      await press("Open help");
      const popup = await screen.findByTestId("help");
      expect(popup).not.toHaveProp("data-nested-dialog-open");
      assertCount("help", 0);
      return popup;
    }
    await press("Open section");
    expect(screen.getByTestId("section")).toBeVisible();
    await nativeEscape(await openHelp());
    await waitFor(() => expect(screen.queryByTestId("help")).toBeNull());
    expect(screen.getByTestId("section")).toBeVisible();

    await openHelp();
    await fireEvent.press(screen.getByTestId("help-backdrop", { includeHiddenElements: true }));
    await waitFor(() => expect(screen.queryByTestId("help")).toBeNull());
    expect(screen.getByTestId("section")).toBeVisible();
  });

  it("closes a nonmodal dialog on Escape from an inactive trigger inside a popover on every open", async () => {
    const dialog = Dialog.createHandle();
    await renderUnderPortalHost(
      <Popover.Root defaultOpen>
        <Popover.Trigger>Popover trigger</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner testID="popover-positioner">
            <Popover.Popup testID="popover">
              <Dialog.Root handle={dialog} modal={false}>
                <Dialog.Trigger handle={dialog}>Dialog trigger 1</Dialog.Trigger>
                <Dialog.Trigger handle={dialog}>Dialog trigger 2</Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Popup testID="dialog">Dialog</Dialog.Popup>
                </Dialog.Portal>
              </Dialog.Root>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>,
    );
    await placeNestedFixturePopover("Popover trigger", "popover");
    for (let count = 0; count < 3; count += 1) {
      await press("Dialog trigger 1");
      expect(await screen.findByTestId("dialog")).toBeVisible();
      const inactive = button("Dialog trigger 2");
      await act(() => nativePublicHost(inactive).focus());
      await nativeEscape(inactive);
      await waitFor(() => expect(screen.queryByTestId("dialog")).toBeNull());
      expect(screen.getByTestId("popover")).toBeVisible();
    }
  });

  describe("multiple detached triggers", () => {
    it("closes a non-modal dialog with Escape from an inactive detached trigger", async () => {
      const handle = Dialog.createHandle();
      await renderUnderPortalHost(
        <>
          <Dialog.Trigger handle={handle}>Trigger 1</Dialog.Trigger>
          <Dialog.Trigger handle={handle}>Trigger 2</Dialog.Trigger>
          <Dialog.Root handle={handle} modal={false}>
            <Dialog.Portal>
              <Dialog.Popup>Dialog Content</Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </>,
      );
      await press("Trigger 1");
      expect(await screen.findByText("Dialog Content")).toBeVisible();
      const inactive = button("Trigger 2");
      await act(() => nativePublicHost(inactive).focus());
      await nativeEscape(inactive);
      await waitFor(() => expect(screen.queryByText("Dialog Content")).toBeNull());
    });
  });
});

describe("<Dialog.Trigger /> › prop: disabled", () => {
  async function assertDisabled(custom = false) {
    const onOpenChange = jest.fn();
    await render(
      <Dialog.Root modal={false} onOpenChange={onOpenChange}>
        <Dialog.Trigger disabled {...(custom ? { render: <View />, nativeButton: false } : {})} />
        <Dialog.Portal>
          <Dialog.Backdrop />
          <Dialog.Popup>
            <Dialog.Title>title text</Dialog.Title>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>,
    );
    const trigger = screen.getByRole("button", { disabled: true });
    expect(trigger).toHaveProp("data-disabled", "");
    expect(trigger).toHaveProp("focusable", false);
    if (custom) expect(trigger).not.toHaveProp("disabled");
    await fireEvent.press(trigger);
    expect(screen.queryByText("title text")).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
  }

  it("disables the dialog", () => assertDisabled());
  it("custom element", () => assertDisabled(true));
});
