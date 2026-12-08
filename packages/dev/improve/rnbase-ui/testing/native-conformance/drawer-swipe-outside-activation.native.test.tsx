import * as React from "react";
import { Drawer } from "@rnbase-ui/react/drawer";
import { PortalHost } from "@rnbase-ui/react/host";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet, View } from "react-native";
import {
  flushOverlayCloseFocus,
  focusFixtureInput,
  nativeBubble,
  nativeFocusObserved,
  nativePublicHost,
} from "#overlay-fixture";

type Host = ReturnType<typeof screen.getByTestId>;
const retained = { includeHiddenElements: true };

afterEach(flushOverlayCloseFocus);

async function click(target: Host, nativeEvent: object) {
  await nativeBubble(target, "onClickCapture", { nativeEvent });
  await nativeBubble(target, "onClick", { nativeEvent });
}

async function setup(popupFocus?: () => void) {
  const request = jest.fn<void, [boolean, Drawer.Root.ChangeEventDetails]>();
  const outsideClick = jest.fn();
  const hostClick = jest.fn();
  const hostKey = jest.fn();
  const pointerDown = jest.fn();
  const touchStart = jest.fn();
  const touchEnd = jest.fn();
  const touchCancel = jest.fn();
  await render(
    <PortalHost
      onClick={hostClick}
      onKeyDownCapture={hostKey}
      onPointerDownCapture={pointerDown}
      onTouchStart={touchStart}
      onTouchEnd={touchEnd}
      onTouchCancel={touchCancel}
    >
      <View
        testID="outside"
        accessible
        accessibilityRole="button"
        accessibilityLabel="Outside"
        focusable
        onClick={outsideClick}
      />
      <Drawer.Root modal={false} onOpenChange={request}>
        <Drawer.SwipeArea testID="area" />
        <Drawer.Portal>
          <Drawer.Viewport>
            <Drawer.Popup
              initialFocus={false}
              testID="popup"
              ref={(node) => {
                if (node && popupFocus) {
                  Object.defineProperty(node, "focus", { configurable: true, value: popupFocus });
                }
              }}
            >
              Drawer
              <Drawer.Close>Close</Drawer.Close>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>
    </PortalHost>,
  );

  const outside = screen.getByRole("button", { name: "Outside" });
  function area() {
    return screen.getByTestId("area", retained);
  }
  function expectOpen() {
    expect(screen.getByTestId("popup")).toHaveProp("data-open", "");
    expect(area()).toHaveProp("data-open", "");
  }
  async function expectClosed() {
    await waitFor(() => expect(screen.queryByTestId("popup", retained)).toBeNull());
    expect(area()).toHaveProp("data-closed", "");
  }
  function point(target: Host, identifier: number, y: number, timestamp: number) {
    return {
      identifier,
      target: nativePublicHost(target)._nativeTag,
      pageX: 10,
      pageY: y,
      timestamp,
    };
  }
  function contact(
    target: Host,
    identifier: number,
    y: number,
    timestamp: number,
    active: boolean,
  ) {
    const sample = point(target, identifier, y, timestamp);
    return { ...sample, touches: active ? [sample] : [], changedTouches: [sample] };
  }
  async function beginSwipe(identifier = 1, time = 1000) {
    const origin = area();
    const start = contact(origin, identifier, 120, time, true);
    await nativeBubble(origin, "onTouchStart", { nativeEvent: start });
    expect(touchStart.mock.lastCall?.[0].nativeEvent).toBe(start);

    const move = contact(origin, identifier, 40, time + 200, true);
    await nativeBubble(origin, "onTouchMove", { nativeEvent: move });
    await act(() => {
      expect(origin.props.onMoveShouldSetResponder({ nativeEvent: move })).toBe(true);
    });
    await nativeBubble(origin, "onResponderGrant", { nativeEvent: move });
    expect(origin).toHaveProp("data-swiping", "");
    // The popup mounts under the drag to be measured, closed, invisible and out of hit testing.
    const preview = screen.getByTestId("popup", retained);
    expect(preview).toHaveProp("data-closed", "");
    expect(preview).toHaveProp("pointerEvents", "none");
    expect(preview).toHaveStyle({ opacity: 0 });
    return {
      async finish(cancel = false) {
        const release = contact(origin, identifier, 40, time + 300, false);
        await nativeBubble(origin, cancel ? "onResponderTerminate" : "onResponderRelease", {
          nativeEvent: release,
        });
        await nativeBubble(origin, cancel ? "onTouchCancel" : "onTouchEnd", {
          nativeEvent: release,
        });
        expect((cancel ? touchCancel : touchEnd).mock.lastCall?.[0].nativeEvent).toBe(release);
        await flushOverlayCloseFocus();
        return release;
      },
    };
  }
  async function openBySwipe(identifier = 1, time = 1000) {
    const priorRequests = request.mock.calls.length;
    const swipe = await beginSwipe(identifier, time);
    const release = await swipe.finish();
    expectOpen();
    expect(hostClick).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledTimes(priorRequests + 1);
    expect(request.mock.lastCall?.[0]).toBe(true);
    expect(request.mock.lastCall?.[1].reason).toBe("swipe");
    expect(request.mock.lastCall?.[1].event).toBe(release);
    expect(request.mock.lastCall?.[1].trigger).toBe(nativePublicHost(area()));
  }
  async function dismissByActivation() {
    const priorRequests = request.mock.calls.length;
    const priorPointerDowns = pointerDown.mock.calls.length;
    const priorOutsideClicks = outsideClick.mock.calls.length;
    const activation = {};
    await click(outside, activation);
    expect(outsideClick).toHaveBeenCalledTimes(priorOutsideClicks + 1);
    expect(outsideClick.mock.lastCall?.[0].nativeEvent).toBe(activation);
    expect(hostClick.mock.lastCall?.[0].nativeEvent).toBe(activation);
    expect(pointerDown).toHaveBeenCalledTimes(priorPointerDowns);
    expect(request).toHaveBeenCalledTimes(priorRequests + 1);
    expect(request.mock.lastCall?.[0]).toBe(false);
    expect(request.mock.lastCall?.[1].reason).toBe("outside-press");
    expect(request.mock.lastCall?.[1].event).toBe(activation);
    await expectClosed();
  }
  return {
    outside,
    request,
    hostClick,
    hostKey,
    pointerDown,
    touchEnd,
    contact,
    area,
    beginSwipe,
    openBySwipe,
    expectOpen,
    expectClosed,
    dismissByActivation,
  };
}

describe("<Drawer.SwipeArea />", () => {
  it("allows a later click-only activation to dismiss after a swipe", async () => {
    const popupFocus = jest.fn();
    const sendFocus = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    const { outside, hostKey, hostClick, request, openBySwipe, expectOpen, dismissByActivation } =
      await setup(popupFocus);
    // Record delivered native focus in the renderer's host focus registry and PortalHost.
    const releaseFocus = await focusFixtureInput(outside);
    try {
      await nativeBubble(outside, "onFocusCapture", { nativeEvent: {} });
      await nativeBubble(outside, "onFocus", { nativeEvent: {} });
      expect(nativeFocusObserved(outside)).toBe(true);
      const priorAccessibilityEvents = sendFocus.mock.calls.length;

      await openBySwipe();
      expect(nativeFocusObserved(outside)).toBe(true);
      expect(popupFocus).not.toHaveBeenCalled();
      expect(
        sendFocus.mock.calls.slice(priorAccessibilityEvents).some(([, type]) => type === "focus"),
      ).toBe(false);

      const enter = { key: "Enter" };
      await nativeBubble(outside, "onKeyDownCapture", { key: enter.key, nativeEvent: enter });
      await nativeBubble(outside, "onKeyDown", { key: enter.key, nativeEvent: enter });
      expect(hostKey.mock.lastCall?.[0].nativeEvent).toBe(enter);
      expect(hostClick).not.toHaveBeenCalled();
      expect(request).toHaveBeenCalledTimes(1);
      expectOpen();
      // Deliver the separate native activation a focused button would receive after Enter.
      await dismissByActivation();
    } finally {
      await releaseFocus();
      sendFocus.mockRestore();
    }
  });

  it("allows a later pointerless virtual click to dismiss when the release has no click", async () => {
    const { hostKey, pointerDown, openBySwipe, dismissByActivation } = await setup();
    await openBySwipe();
    expect(pointerDown).not.toHaveBeenCalled();
    expect(hostKey).not.toHaveBeenCalled();
    await dismissByActivation();
  });

  it("ignores a canceled swipe release and an outside release from a previous open cycle", async () => {
    const {
      area,
      outside,
      request,
      touchEnd,
      hostClick,
      contact,
      beginSwipe,
      openBySwipe,
      expectOpen,
      expectClosed,
      dismissByActivation,
    } = await setup();
    const canceled = await beginSwipe(1);
    await canceled.finish(true);
    const staleSwipeEnd = contact(area(), 1, 40, 1350, false);
    await nativeBubble(area(), "onResponderRelease", { nativeEvent: staleSwipeEnd });
    await nativeBubble(area(), "onTouchEnd", { nativeEvent: staleSwipeEnd });
    expect(request).not.toHaveBeenCalled();
    await expectClosed();

    await openBySwipe(2, 2000);
    const staleOutsideStart = contact(outside, 3, 20, 2320, true);
    await nativeBubble(outside, "onTouchStart", { nativeEvent: staleOutsideStart });
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    await expectClosed();
    expect(request.mock.lastCall?.[1].reason).toBe("close-press");

    await openBySwipe(4, 2400);
    const staleOutsideEnd = contact(outside, 3, 20, 2720, false);
    await nativeBubble(outside, "onTouchEnd", { nativeEvent: staleOutsideEnd });
    expect(touchEnd.mock.lastCall?.[0].nativeEvent).toBe(staleOutsideEnd);
    expect(hostClick).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledTimes(3);
    expectOpen();
    await dismissByActivation();
  });

  it("ignores the trailing events of a canceled outside contact before a new activation", async () => {
    const { outside, request, contact, openBySwipe, expectOpen, dismissByActivation } =
      await setup();
    await openBySwipe();
    const start = contact(outside, 2, 20, 2000, true);
    await nativeBubble(outside, "onTouchStart", { nativeEvent: start });
    const release = contact(outside, 2, 20, 2050, false);
    await nativeBubble(outside, "onTouchCancel", { nativeEvent: release });
    await nativeBubble(outside, "onTouchEnd", { nativeEvent: release });
    await click(outside, { pointerType: "touch", pointerId: 2, detail: 0 });
    expect(request).toHaveBeenCalledTimes(1);
    expectOpen();
    await dismissByActivation();
  });

  it("retains outside mouse dismissal on pointer down after opening by swipe", async () => {
    const { outside, request, openBySwipe, expectClosed } = await setup();
    await openBySwipe();
    const press = { pointerType: "mouse", pointerId: 2, button: 0, pageX: 10, pageY: 20 };
    await nativeBubble(outside, "onPointerDownCapture", { nativeEvent: press });
    await nativeBubble(outside, "onPointerDown", { nativeEvent: press });
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.lastCall?.[0]).toBe(false);
    expect(request.mock.lastCall?.[1].reason).toBe("outside-press");
    expect(request.mock.lastCall?.[1].event).toBe(press);
    await expectClosed();
    const release = { ...press };
    await nativeBubble(outside, "onPointerUpCapture", { nativeEvent: release });
    await nativeBubble(outside, "onPointerUp", { nativeEvent: release });
    await click(outside, release);
    expect(request).toHaveBeenCalledTimes(2);
  });
});

test("an open modal Drawer viewport lets outside touches reach the backdrop", async () => {
  await render(
    <PortalHost>
      <Drawer.Root defaultOpen>
        <Drawer.Portal>
          <Drawer.Viewport testID="viewport">
            <Drawer.Popup>Drawer</Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>
    </PortalHost>,
  );

  const viewport = screen.getByTestId("viewport", retained);
  expect(viewport).toHaveProp("pointerEvents", "box-none");
  // Fabric flattens style over props, so even an undefined style key replaces box-none.
  expect(StyleSheet.flatten(viewport.props.style)).not.toHaveProperty("pointerEvents");
});
