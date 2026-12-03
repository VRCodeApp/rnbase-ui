import * as React from "react";
import { PortalHost } from "@rnbase-ui/react/host";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Platform, TextInput } from "react-native";
import {
  flushOverlayCloseFocus,
  focusFixtureInput,
  nativeBubble,
  nativeFocusObserved,
  nativePointer,
  nativePublicHost,
  placeNestedFixturePopover,
  renderUnderPortalHost,
} from "#overlay-fixture";

const arrangements = [
  { name: "contained triggers", detached: false, multiple: false },
  { name: "detached triggers", detached: true, multiple: false },
  { name: "multiple detached triggers", detached: true, multiple: true },
] as const;

afterAll(flushOverlayCloseFocus);

describe("<Popover.Root />", () => {
  describe.each(arrangements)("when using $name", ({ detached, multiple }) => {
    describe("nested menu interactions", () => {
      it.each([
        { name: "Escape", closeKey: "Escape" },
        { name: "choosing an item", closeKey: "Enter" },
      ])(
        "keeps the popover content tabbable after closing a nested menu with $name using a shared container",
        async ({ closeKey }) => {
          jest.replaceProperty(Platform, "OS", "ios");
          const container = React.createRef<React.ComponentRef<typeof PortalHost>>();
          const handle = detached ? Popover.createHandle() : undefined;
          const anchor = <Popover.Trigger handle={handle}>Toggle</Popover.Trigger>;
          const onChoose = jest.fn();
          await render(
            <PortalHost ref={container}>
              <TextInput accessibilityLabel="Before" />
              {detached && anchor}
              {detached && <TextInput accessibilityLabel="Save" />}
              {multiple && <Popover.Trigger handle={handle}>Another trigger</Popover.Trigger>}
              <Popover.Root handle={handle}>
                {!detached && anchor}
                {!detached && <TextInput accessibilityLabel="Save" />}
                <Popover.Portal container={container}>
                  <Popover.Positioner testID="popup-positioner">
                    <Popover.Popup testID="popup">
                      <Menu.Root>
                        <Menu.Trigger>Open nested</Menu.Trigger>
                        <Menu.Portal container={container}>
                          <Menu.Positioner testID="menu-popup-positioner">
                            <Menu.Popup testID="menu-popup">
                              <Menu.Item onClick={onChoose}>Item</Menu.Item>
                            </Menu.Popup>
                          </Menu.Positioner>
                        </Menu.Portal>
                      </Menu.Root>
                    </Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>
              <TextInput accessibilityLabel="After" />
            </PortalHost>,
          );
          async function focusAndEnter(name: string) {
            const target = screen.getByRole("button", { name });
            await act(() => nativePublicHost(target).focus());
            await nativeBubble(target, "onKeyDown", {
              key: "Enter",
              nativeEvent: { key: "Enter" },
            });
            return target;
          }

          await focusAndEnter("Toggle");
          await placeNestedFixturePopover("Toggle", "popup");
          const nested = await focusAndEnter("Open nested");
          await placeNestedFixturePopover("Open nested", "menu-popup");
          const item = screen.getByRole("menuitem", { name: "Item" });
          await act(() => nativePublicHost(item).focus());
          await nativeBubble(item, "onFocusCapture", { nativeEvent: {} });
          await nativeBubble(item, "onKeyDown", {
            key: closeKey,
            nativeEvent: { key: closeKey },
          });
          await waitFor(() => expect(screen.queryByTestId("menu-popup")).toBeNull());
          expect(onChoose).toHaveBeenCalledTimes(closeKey === "Enter" ? 1 : 0);
          await waitFor(() => expect(nativeFocusObserved(nested)).toBe(true));
          expect(nested).not.toHaveProp("focusable", false);
          expect(screen.getByTestId("popup")).toBeVisible();
          expect(screen.getByLabelText("Save")).toBeVisible();
        },
      );
    });

    describe("non-modal focus transitions", () => {
      it("closes as soon as focus leaves the popup on pointer down outside", async () => {
        jest.replaceProperty(Platform, "OS", "android");
        const handle = detached ? Popover.createHandle() : undefined;
        const anchor = <Popover.Trigger handle={handle}>Toggle</Popover.Trigger>;
        const change = jest.fn();
        await renderUnderPortalHost(
          <>
            {detached && anchor}
            {multiple && <Popover.Trigger handle={handle}>Another trigger</Popover.Trigger>}
            <Popover.Root handle={handle} defaultOpen onOpenChange={change}>
              {!detached && anchor}
              <Popover.Portal>
                <Popover.Positioner testID="popup-positioner">
                  <Popover.Popup testID="popup" initialFocus={false}>
                    <TextInput testID="inside" />
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
            <TextInput testID="outside" />
          </>,
        );
        await placeNestedFixturePopover("Toggle", "popup");
        const inside = screen.getByTestId("inside");
        const outside = screen.getByTestId("outside");
        const blurInside = await focusFixtureInput(inside);
        await nativeBubble(inside, "onFocusCapture", { nativeEvent: {} });
        await nativeBubble(inside, "onFocus", { nativeEvent: {} });
        await nativePointer(outside, "pointerDown");
        expect(screen.getByTestId("popup")).toBeVisible();
        expect(change).not.toHaveBeenCalled();
        await blurInside();

        const blurOutside = await focusFixtureInput(outside);
        try {
          const focus = { type: "focus" };
          await nativeBubble(outside, "onFocusCapture", { nativeEvent: focus });
          await waitFor(() => expect(screen.queryByTestId("popup")).toBeNull());
          expect(change).toHaveBeenCalledTimes(1);
          expect(change).toHaveBeenCalledWith(
            false,
            expect.objectContaining({ reason: "focus-out", event: focus }),
          );
          expect(TextInput.State.currentlyFocusedInput()).toBe(nativePublicHost(outside));
        } finally {
          await blurOutside();
        }
      });
    });
  });

  describe("multiple detached triggers", () => {
    it("renders focus guards around the active detached trigger and reports it on close", async () => {
      const handle = Popover.createHandle();
      const change = jest.fn();
      await renderUnderPortalHost(
        <>
          <Popover.Trigger handle={handle} id="trigger-1">
            Trigger 1
          </Popover.Trigger>
          <Popover.Trigger handle={handle} id="trigger-2">
            Trigger 2
          </Popover.Trigger>
          <TextInput accessibilityLabel="After" />
          <Popover.Root handle={handle} onOpenChange={change}>
            <Popover.Portal>
              <Popover.Positioner testID="popup-positioner">
                <Popover.Popup testID="popup">
                  Content
                  <Popover.Close>Close</Popover.Close>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </>,
      );
      const trigger = screen.getByRole("button", { name: "Trigger 2" });
      await fireEvent.press(trigger);
      await placeNestedFixturePopover("Trigger 2", "popup");
      expect(screen.getByTestId("popup")).toBeVisible();
      expect(trigger).toHaveProp("accessibilityState", expect.objectContaining({ expanded: true }));
      await fireEvent.press(screen.getByRole("button", { name: "Close" }));
      await waitFor(() => expect(screen.queryByTestId("popup")).toBeNull());
      expect(trigger).toHaveProp(
        "accessibilityState",
        expect.objectContaining({ expanded: false }),
      );
      expect(change).toHaveBeenCalledTimes(2);
      expect(change).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({
          reason: "close-press",
          trigger: nativePublicHost(trigger),
        }),
      );
    });
  });
});
