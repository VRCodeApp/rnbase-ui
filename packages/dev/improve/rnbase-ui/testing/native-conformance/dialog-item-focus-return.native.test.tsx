import * as React from "react";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Menu } from "@rnbase-ui/react/menu";
import { Select } from "@rnbase-ui/react/select";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import {
  flushOverlayCloseFocus,
  measureNestedFixtureAnchor,
  nativeBubble,
  nativeEscape,
  nativeFocusObserved,
  nativePublicHost,
  placeNestedFixturePopover,
  renderUnderPortalHost,
} from "#overlay-fixture";

type Target = ReturnType<typeof screen.getByTestId>;
const hidden = { includeHiddenElements: true };

afterAll(flushOverlayCloseFocus);

async function recordFocus(target: Target) {
  await nativeBubble(target, "onFocusCapture", { nativeEvent: {} });
  await nativeBubble(target, "onFocus", { nativeEvent: {} });
}

describe("<Dialog.Popup />", () => {
  describe("return focus when opened from a popup item", () => {
    it.each([
      { name: "select", source: "select" },
      { name: "keepMounted menu", source: "keepMounted menu" },
      { name: "select (keepMounted dialog)", source: "select", keepMountedDialog: true },
      {
        name: "keepMounted menu that pressing did not focus",
        source: "keepMounted menu",
        preventTriggerFocus: true,
      },
    ])(
      "returns focus to the $name trigger",
      async ({ source, keepMountedDialog, preventTriggerFocus }) => {
        function App() {
          const [open, setOpen] = React.useState(false);
          const close = React.useRef<React.ComponentRef<typeof Dialog.Close>>(null);
          return (
            <>
              {source === "select" ? (
                <Select.Root>
                  <Select.Trigger testID="source-trigger">Select</Select.Trigger>
                  <Select.Portal>
                    <Select.Positioner testID="source-positioner">
                      <Select.Popup testID="source-popup">
                        <Select.Item value="custom" testID="custom" onPress={() => setOpen(true)}>
                          Custom
                        </Select.Item>
                      </Select.Popup>
                    </Select.Positioner>
                  </Select.Portal>
                </Select.Root>
              ) : (
                <Menu.Root>
                  <Menu.Trigger testID="source-trigger">Menu</Menu.Trigger>
                  <Menu.Portal keepMounted>
                    <Menu.Positioner testID="source-positioner">
                      <Menu.Popup testID="source-popup">
                        <Menu.Item testID="custom" onPress={() => setOpen(true)}>
                          Custom
                        </Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.Root>
              )}
              <Dialog.Root open={open} onOpenChange={setOpen}>
                <Dialog.Portal keepMounted={keepMountedDialog}>
                  <Dialog.Popup testID="result-dialog" initialFocus={close}>
                    <Dialog.Close testID="close" ref={close}>
                      Close
                    </Dialog.Close>
                  </Dialog.Popup>
                </Dialog.Portal>
              </Dialog.Root>
            </>
          );
        }
        await renderUnderPortalHost(<App />);
        const trigger = screen.getByTestId("source-trigger");
        measureNestedFixtureAnchor(trigger);
        const down = await nativeBubble(trigger, "onPointerDown", {
          nativeEvent: { pointerType: "mouse", button: 0 },
        });
        expect(down.defaultPrevented).toBe(false);
        // The original cancels mouse-down's default focus, then clicks normally.
        // Deliver the same native activation without delivering a trigger focus event.
        if (preventTriggerFocus) {
          expect(nativeFocusObserved(trigger)).toBe(false);
        } else {
          await recordFocus(trigger);
        }
        await fireEvent.press(trigger, {
          nativeEvent: { type: "click", pointerType: "mouse", detail: 1 },
        });
        expect(trigger.props.accessibilityState?.expanded).toBe(true);
        if (preventTriggerFocus) expect(nativeFocusObserved(trigger)).toBe(false);
        await fireEvent.layout(screen.getByTestId("source-positioner", hidden), {
          x: 0,
          y: 0,
          width: 160,
          height: 64,
        });
        const popup = screen.getByTestId("source-popup");
        await waitFor(() => expect(popup).toBeVisible());
        await recordFocus(popup);
        const option = screen.getByRole(source === "select" ? "option" : "menuitem", {
          name: "Custom",
        });
        await fireEvent.press(option);
        expect(trigger.props.accessibilityState?.expanded).toBe(false);
        if (source === "keepMounted menu") {
          expect(screen.getByTestId("source-popup", hidden)).toBeOnTheScreen();
        }

        const control = screen.getByTestId("close");
        await waitFor(() => expect(nativeFocusObserved(control)).toBe(true));
        await nativeBubble(control, "onKeyDown", { key: "Escape", nativeEvent: { key: "Escape" } });
        await waitFor(() => expect(screen.queryByTestId("result-dialog")).toBeNull());
        await waitFor(() => expect(nativeFocusObserved(trigger)).toBe(true));
      },
    );

    it.each(["menu", "select"] as const)(
      "preserves %s trigger cancellation independently of focus",
      async (source) => {
        let vetoPointer = source === "menu";
        let vetoOpen = true;
        const onRequest = jest.fn();
        function handleOpen(
          next: boolean,
          details: { cancel(): void; isCanceled: boolean; reason: string },
        ) {
          if (vetoOpen) details.cancel();
          onRequest(next, details.reason, details.isCanceled);
        }
        await renderUnderPortalHost(
          source === "menu" ? (
            <Menu.Root onOpenChange={handleOpen}>
              <Menu.Trigger
                testID="veto-trigger"
                onPointerDown={(event) => {
                  if (vetoPointer) event.preventDefault();
                }}
              >
                Menu
              </Menu.Trigger>
            </Menu.Root>
          ) : (
            <Select.Root onOpenChange={handleOpen}>
              <Select.Trigger testID="veto-trigger">Select</Select.Trigger>
            </Select.Root>
          ),
        );
        const trigger = screen.getByTestId("veto-trigger");
        async function press() {
          const down = await nativeBubble(trigger, "onPointerDown", {
            nativeEvent: { pointerType: "mouse", button: 0 },
          });
          expect(down.defaultPrevented).toBe(vetoPointer);
          await fireEvent.press(trigger, {
            nativeEvent: { type: "click", pointerType: "mouse", detail: 1 },
          });
        }
        if (vetoPointer) {
          await press();
          expect(onRequest).not.toHaveBeenCalled();
          expect(trigger.props.accessibilityState?.expanded).toBe(false);
          vetoPointer = false;
        }
        await press();
        expect(onRequest.mock.calls).toEqual([[true, "trigger-press", true]]);
        expect(trigger.props.accessibilityState?.expanded).toBe(false);

        vetoOpen = false;
        await press();
        expect(onRequest.mock.calls).toEqual([
          [true, "trigger-press", true],
          [true, "trigger-press", false],
        ]);
        expect(trigger.props.accessibilityState?.expanded).toBe(true);
      },
    );
  });
});

describe("<Dialog.Root />", () => {
  it("returns focus to the menu trigger when a detached dialog trigger unmounts", async () => {
    const handle = Dialog.createHandle();
    await renderUnderPortalHost(
      <>
        <Menu.Root>
          <Menu.Trigger>Open menu</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner testID="menu-popup-positioner">
              <Menu.Popup testID="menu-popup">
                <Menu.List testID="menu">
                  <Menu.Item render={<Dialog.Trigger handle={handle} />} nativeButton>
                    Open dialog
                  </Menu.Item>
                </Menu.List>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
        <Dialog.Root handle={handle}>
          <Dialog.Portal>
            <Dialog.Popup testID="detached-dialog">Dialog content</Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </>,
    );
    const menuTrigger = screen.getByRole("button", { name: "Open menu" });
    await fireEvent.press(menuTrigger);
    await placeNestedFixturePopover("Open menu", "menu-popup");
    const menu = screen.getByTestId("menu");
    await waitFor(() => expect(nativeFocusObserved(menu)).toBe(true));
    await recordFocus(menu);
    const item = screen.getByRole("menuitem", { name: "Open dialog" });
    const triggerHost = nativePublicHost(item);
    Object.defineProperty(triggerHost, "isConnected", {
      configurable: true,
      get: () => screen.queryByTestId("menu", hidden) !== null,
    });
    await fireEvent.press(item);
    const dialog = await screen.findByTestId("detached-dialog");
    await waitFor(() => expect(screen.queryByTestId("menu", hidden)).toBeNull());
    await nativeEscape(dialog);
    await waitFor(() => expect(screen.queryByTestId("detached-dialog", hidden)).toBeNull());
    await waitFor(() => expect(nativeFocusObserved(menuTrigger)).toBe(true));
  });
});
