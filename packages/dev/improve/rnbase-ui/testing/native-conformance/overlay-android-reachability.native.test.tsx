import * as React from "react";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Popover } from "@rnbase-ui/react/popover";
import { ScrollArea } from "@rnbase-ui/react/scroll-area";
import {
  fireEvent,
  isHiddenFromAccessibility,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { AccessibilityInfo, Platform, Pressable, Text, TextInput, View } from "react-native";
import {
  focusFixtureInput,
  measureNestedFixtureAnchor,
  nativeBubble,
  nativeEscape,
  nativePublicHost,
  placeNestedFixturePopover,
  renderUnderPortalHost,
} from "#overlay-fixture";

const hidden = { includeHiddenElements: true };

describe("Android overlay focus replay setup", () => {
  it.each([false, true])(
    "preserves outside focus when a hosted Popover's focus-out cancellation is %s",
    async (cancel) => {
      jest.replaceProperty(Platform, "OS", "android");
      const changes = jest.fn();
      const requests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
      await renderUnderPortalHost(
        <Popover.Root
          onOpenChange={(next, details) => {
            changes(next, details.reason, details.event);
            if (!next && cancel) details.cancel();
          }}
        >
          <Popover.Trigger>Toggle focus owner</Popover.Trigger>
          <Popover.Portal keepMounted>
            <Popover.Positioner testID="focus-owner-positioner">
              <Popover.Popup testID="focus-owner" initialFocus={false}>
                <TextInput testID="owner-input" />
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
          <TextInput testID="outside-input" />
        </Popover.Root>,
      );
      const trigger = screen.getByRole("button", { name: "Toggle focus owner" });
      const outside = screen.getByTestId("outside-input");
      const source = { type: "focus" };
      async function focusInput(input: typeof outside, nativeEvent = {}) {
        const blur = await focusFixtureInput(input);
        await nativeBubble(input, "onFocusCapture", { nativeEvent });
        return blur;
      }

      const blurClosed = await focusInput(outside, source);
      expect(changes).not.toHaveBeenCalled();
      await blurClosed();
      await fireEvent.press(trigger);
      await placeNestedFixturePopover("Toggle focus owner", "focus-owner");
      const popup = screen.getByTestId("focus-owner");
      const inside = screen.getByTestId("owner-input");
      const blurInside = await focusInput(inside);
      await nativeBubble(inside, "onFocus", { nativeEvent: {} });
      await blurInside();
      await nativeBubble(trigger, "onFocusCapture", { nativeEvent: {} });
      expect(popup).toBeVisible();
      expect(changes).toHaveBeenCalledTimes(1);
      const blurOutside = await focusInput(outside, source);
      try {
        expect(changes).toHaveBeenLastCalledWith(false, "focus-out", source);
        expect(changes).toHaveBeenCalledTimes(2);
        if (cancel) expect(popup).toBeVisible();
        else await waitFor(() => expect(popup).not.toBeVisible());
        expect(TextInput.State.currentlyFocusedInput()).toBe(nativePublicHost(outside));
        expect(requests).not.toHaveBeenCalledWith(nativePublicHost(trigger), "focus");
      } finally {
        await blurOutside();
      }
      if (!cancel) {
        await fireEvent.press(trigger);
        await placeNestedFixturePopover("Toggle focus owner", "focus-owner");
      }
      const blurWithoutOwner = await focusInput(outside, source);
      try {
        expect(changes).toHaveBeenCalledTimes(cancel ? 2 : 3);
        expect(screen.getByTestId("focus-owner")).toBeVisible();
      } finally {
        await blurWithoutOwner();
      }
    },
  );

  it("exposes the short Dialog viewport and restores the underlay on close", async () => {
    const focusRequests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    function Example() {
      const [open, setOpen] = React.useState(true);
      return (
        <>
          <Pressable testID="dialog-before">
            <Text>Before</Text>
          </Pressable>
          <Dialog.Root open={open} modal="trap-focus">
            <Dialog.Portal>
              <Dialog.Popup testID="dialog-popup">
                <ScrollArea.Root style={{ width: 200, height: 200 }}>
                  <ScrollArea.Viewport testID="dialog-viewport">
                    <View testID="short-content" style={{ width: 100, height: 100 }} />
                  </ScrollArea.Viewport>
                </ScrollArea.Root>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
          <Pressable testID="dialog-after">
            <Text>After</Text>
          </Pressable>
          <Pressable testID="change-dialog" focusable={false} onPress={() => setOpen(!open)}>
            <Text>Change Dialog</Text>
          </Pressable>
        </>
      );
    }
    await renderUnderPortalHost(<Example />);
    const before = screen.getByTestId("dialog-before", hidden);
    const after = screen.getByTestId("dialog-after", hidden);
    const change = screen.getByTestId("change-dialog", hidden);
    for (const [index, opening] of [true, false, true].entries()) {
      if (opening) {
        const popup = await screen.findByTestId("dialog-popup");
        expect(screen.getByTestId("dialog-viewport")).toBeVisible();
        expect(screen.getByTestId("short-content")).toHaveStyle({ width: 100, height: 100 });
        await waitFor(() =>
          expect(focusRequests).toHaveBeenCalledWith(nativePublicHost(popup), "focus"),
        );
      } else {
        await waitFor(() => expect(screen.queryByTestId("dialog-popup")).toBeNull());
      }
      expect(isHiddenFromAccessibility(before)).toBe(opening);
      expect(isHiddenFromAccessibility(after)).toBe(opening);
      // Clear the request so the second opening must produce its own request.
      focusRequests.mockClear();
      if (index < 2) await fireEvent.press(change);
    }
  });

  it("keeps the same Popover host while removing and restoring accessible content", async () => {
    await renderUnderPortalHost(
      <Popover.Root>
        <Popover.Trigger>Toggle kept Popover</Popover.Trigger>
        <Popover.Portal keepMounted>
          <Popover.Positioner testID="kept-popup-positioner">
            <Popover.Popup testID="kept-popup">
              <Pressable testID="kept-inside" onPress={() => {}} accessibilityRole="button">
                <Text>Inside</Text>
              </Pressable>
              <Popover.Close>Close kept Popover</Popover.Close>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
        <TextInput testID="after" />
      </Popover.Root>,
    );
    const host = nativePublicHost(screen.getByTestId("kept-popup", hidden));
    expect(screen.getByTestId("kept-inside", hidden)).not.toBeVisible();
    const trigger = screen.getByRole("button", { name: "Toggle kept Popover" });
    await fireEvent.press(trigger);
    await placeNestedFixturePopover("Toggle kept Popover", "kept-popup");
    expect(screen.getByTestId("kept-inside")).toBeVisible();
    expect(nativePublicHost(screen.getByTestId("kept-popup"))).toBe(host);
    await fireEvent.press(screen.getByRole("button", { name: "Close kept Popover" }));
    await waitFor(() => expect(screen.getByTestId("kept-inside", hidden)).not.toBeVisible());
    expect(screen.getByTestId("after")).toBeVisible();
    expect(nativePublicHost(screen.getByTestId("kept-popup", hidden))).toBe(host);
    await fireEvent.press(trigger);
    await placeNestedFixturePopover("Toggle kept Popover", "kept-popup");
    expect(screen.getByTestId("kept-inside")).toBeVisible();
    expect(nativePublicHost(screen.getByTestId("kept-popup"))).toBe(host);
  });

  it("reopens the nested Combobox with the two original options", async () => {
    await renderUnderPortalHost(
      <Popover.Root>
        <Popover.Trigger>Toggle parent</Popover.Trigger>
        <Popover.Portal keepMounted>
          <Popover.Positioner testID="parent-popup-positioner">
            <Popover.Popup testID="parent-popup">
              <Combobox.Root items={["a", "b"]}>
                <Combobox.Input testID="combo-input" />
                <Combobox.Portal>
                  <Combobox.Positioner testID="combo-positioner">
                    <Combobox.Popup testID="combo-popup">
                      <Combobox.List testID="combo-list">
                        <Combobox.Item value="a">a</Combobox.Item>
                        <Combobox.Item value="b">b</Combobox.Item>
                      </Combobox.List>
                    </Combobox.Popup>
                  </Combobox.Positioner>
                </Combobox.Portal>
              </Combobox.Root>
              <Popover.Close>Close parent</Popover.Close>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
        <TextInput testID="after" />
      </Popover.Root>,
    );
    const trigger = screen.getByRole("button", { name: "Toggle parent" });
    for (let index = 0; index < 2; index++) {
      await fireEvent.press(trigger);
      await placeNestedFixturePopover("Toggle parent", "parent-popup");
      const input = screen.getByTestId("combo-input");
      measureNestedFixtureAnchor(input);
      await fireEvent(input, "pressIn", { nativeEvent: {} });
      const positioner = await screen.findByTestId("combo-positioner");
      await fireEvent.layout(positioner, { x: 0, y: 0, width: 160, height: 64 });
      await waitFor(() => expect(screen.getByTestId("combo-list")).toBeVisible());
      expect(screen.getAllByRole("option")).toHaveLength(2);
      await nativeEscape(screen.getByTestId("combo-popup"));
      await waitFor(() => expect(screen.queryByTestId("combo-list")).toBeNull());
      expect(screen.getByTestId("parent-popup")).toBeVisible();
      await fireEvent.press(screen.getByRole("button", { name: "Close parent" }));
      await waitFor(() => expect(screen.getByTestId("parent-popup", hidden)).not.toBeVisible());
      expect(screen.getByTestId("after")).toBeVisible();
    }
  });
});
