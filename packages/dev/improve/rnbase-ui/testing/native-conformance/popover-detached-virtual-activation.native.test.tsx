import * as React from "react";
import { PortalHost } from "@rnbase-ui/react/host";
import { Popover } from "@rnbase-ui/react/popover";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { View } from "react-native";
import {
  flushOverlayCloseFocus,
  nativeBubble,
  nativePublicHost,
  placeNestedFixturePopover,
} from "#overlay-fixture";

type Host = ReturnType<typeof screen.getByTestId>;

afterAll(flushOverlayCloseFocus);

async function click(target: Host, nativeEvent: object) {
  // The mounted PortalHost captures ownership and handles the same native payload in bubble.
  await nativeBubble(target, "onClickCapture", { nativeEvent });
  await nativeBubble(target, "onClick", { nativeEvent });
}

describe("<Popover.Root />", () => {
  it("dismisses a keyboard-reopened popup on a virtual outside click after a touch session", async () => {
    const handle = Popover.createHandle();
    const triggerRef = React.createRef<React.ComponentRef<typeof Popover.Trigger>>();
    const change = jest.fn<void, [boolean, Popover.Root.ChangeEventDetails]>();
    const touchStart = jest.fn();
    const touchEnd = jest.fn();
    const pointerDown = jest.fn();
    const outsideClick = jest.fn();
    await render(
      <PortalHost
        onTouchStart={touchStart}
        onTouchEnd={touchEnd}
        onPointerDownCapture={pointerDown}
      >
        <View
          testID="outside"
          accessible
          accessibilityRole="button"
          accessibilityLabel="Outside"
          focusable
          onClick={outsideClick}
        />
        <Popover.Trigger handle={handle} id="trigger" ref={triggerRef}>
          Trigger
        </Popover.Trigger>
        <Popover.Root handle={handle} onOpenChange={change}>
          <Popover.Portal>
            <Popover.Positioner testID="popup-positioner">
              <Popover.Popup testID="popup">Content</Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </PortalHost>,
    );

    const trigger = screen.getByRole("button", { name: "Trigger" });
    const triggerHost = triggerRef.current;
    expect(triggerHost).toBe(nativePublicHost(trigger));
    await fireEvent.press(trigger);
    await placeNestedFixturePopover("Trigger", "popup");
    const popup = screen.getByTestId("popup");
    expect(popup).toHaveProp("data-open", "");

    const insidePoint = {
      identifier: 1,
      target: nativePublicHost(popup)._nativeTag,
      pageX: 60,
      pageY: 128,
      timestamp: 10,
    };
    const insideStart = { ...insidePoint, touches: [insidePoint], changedTouches: [insidePoint] };
    const insideRelease = { ...insidePoint, timestamp: 20 };
    const insideEnd = { ...insideRelease, touches: [], changedTouches: [insideRelease] };
    const pointer = { pointerId: 1, pointerType: "touch", button: 0, detail: 0 };
    await nativeBubble(popup, "onTouchStart", { nativeEvent: insideStart });
    await nativeBubble(popup, "onPointerDownCapture", { nativeEvent: pointer });
    await nativeBubble(popup, "onPointerDown", { nativeEvent: pointer });
    await nativeBubble(popup, "onTouchEnd", { nativeEvent: insideEnd });
    await nativeBubble(popup, "onPointerUpCapture", { nativeEvent: pointer });
    await nativeBubble(popup, "onPointerUp", { nativeEvent: pointer });
    await click(popup, { ...pointer });
    expect(touchStart.mock.lastCall?.[0].nativeEvent).toBe(insideStart);
    expect(touchEnd.mock.lastCall?.[0].nativeEvent).toBe(insideEnd);
    expect(pointerDown).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledTimes(1);
    expect(popup).toBeVisible();

    const outside = screen.getByTestId("outside");
    // Hold an eligible outside contact across the close and keyboard reopen.
    const oldPoint = {
      identifier: 2,
      target: nativePublicHost(outside)._nativeTag,
      pageX: 5,
      pageY: 5,
      timestamp: 30,
    };
    const oldStart = { ...oldPoint, touches: [oldPoint], changedTouches: [oldPoint] };
    await nativeBubble(outside, "onTouchStart", { nativeEvent: oldStart });
    expect(touchStart.mock.lastCall?.[0].nativeEvent).toBe(oldStart);

    const escape = { key: "Escape" };
    await nativeBubble(popup, "onKeyDown", { key: escape.key, nativeEvent: escape });
    await waitFor(() =>
      expect(screen.queryByTestId("popup", { includeHiddenElements: true })).toBeNull(),
    );
    expect(change).toHaveBeenCalledTimes(2);
    expect(change.mock.lastCall?.[0]).toBe(false);
    expect(change.mock.lastCall?.[1].reason).toBe("escape-key");
    expect(change.mock.lastCall?.[1].event).toBe(escape);

    await act(() => triggerHost?.focus());
    await fireEvent(trigger, "focus", { nativeEvent: {} });
    const enter = { key: "Enter" };
    await nativeBubble(trigger, "onKeyDown", { key: enter.key, nativeEvent: enter });
    await placeNestedFixturePopover("Trigger", "popup");
    expect(triggerRef.current).toBe(triggerHost);
    expect(change).toHaveBeenCalledTimes(3);
    expect(change.mock.lastCall?.[0]).toBe(true);
    expect(change.mock.lastCall?.[1].reason).toBe("trigger-press");
    expect(change.mock.lastCall?.[1].trigger).toBe(triggerHost);

    const latePoint = { ...oldPoint, timestamp: 40 };
    const lateEnd = { ...latePoint, touches: [], changedTouches: [latePoint] };
    await nativeBubble(outside, "onTouchEnd", { nativeEvent: lateEnd });
    expect(touchEnd.mock.lastCall?.[0].nativeEvent).toBe(lateEnd);
    expect(change).toHaveBeenCalledTimes(3);
    expect(screen.getByTestId("popup")).toBeVisible();

    // Android ViewGroup activation supplies an empty native click payload.
    const activation = {};
    await click(outside, activation);
    expect(outsideClick).toHaveBeenCalledTimes(1);
    expect(outsideClick.mock.lastCall?.[0].nativeEvent).toBe(activation);
    expect(pointerDown).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledTimes(4);
    expect(change.mock.lastCall?.[0]).toBe(false);
    expect(change.mock.lastCall?.[1].reason).toBe("outside-press");
    expect(change.mock.lastCall?.[1].event).toBe(activation);
    await waitFor(() =>
      expect(screen.queryByTestId("popup", { includeHiddenElements: true })).toBeNull(),
    );
  });
});
