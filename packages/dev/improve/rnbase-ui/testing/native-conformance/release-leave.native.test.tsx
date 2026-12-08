import * as React from "react";
import { Popover } from "@rnbase-ui/react/popover";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import {
  flushOverlayCloseFocus,
  nativeClock,
  measureNestedFixtureAnchor,
  nativeLayout,
  nativePointer,
  renderUnderPortalHost,
} from "#overlay-fixture";

// React Native on Android ends the press of a mouse that has not moved since its last release like a
// finger's contact: pointerup, then pointerleave from the same sample with the mouse still there.
const release = {
  pointerType: "mouse",
  pointerId: 0,
  button: 0,
  buttons: 0,
  clientX: 40,
  clientY: 60,
  timeStamp: 1000,
};

afterAll(flushOverlayCloseFocus);

describe.each([
  ["popover", Popover],
  ["preview card", PreviewCard],
])("native release leave on a hover-opened %s", (_, Family) => {
  nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });

  const Part = Family as typeof Popover;
  const hoverProps =
    Family === Popover
      ? { openOnHover: true, delay: 0, closeDelay: 0 }
      : { delay: 0, closeDelay: 0 };

  async function setup() {
    const changes = jest.fn<void, [boolean, { reason: string }]>();
    await renderUnderPortalHost(
      <Part.Root onOpenChange={changes}>
        <Part.Trigger testID="trigger" {...hoverProps}>
          <Text>Toggle</Text>
        </Part.Trigger>
        <Part.Portal>
          <Part.Positioner testID="popup-positioner">
            <Part.Popup testID="popup">
              <Text testID="content">Content</Text>
            </Part.Popup>
          </Part.Positioner>
        </Part.Portal>
      </Part.Root>,
    );
    const trigger = screen.getByTestId("trigger");
    await nativePointer(trigger, "pointerEnter");
    await nativePointer(trigger, "pointerMove");
    await act(() => nativeClock.tickAsync(1));
    measureNestedFixtureAnchor(trigger);
    await nativeLayout(screen.getByTestId("popup-positioner"), 160, 64);
    const fire = (testID: string, type: string, sample: object) =>
      act(async () => {
        await fireEvent(screen.getByTestId(testID, { includeHiddenElements: true }), type, {
          nativeEvent: sample,
          persist() {},
        });
        await nativeClock.tickAsync(100);
      });
    return {
      fire,
      changes: () => changes.mock.calls.map(([open, details]) => [open, details.reason]),
    };
  }

  async function onPopup() {
    const fixture = await setup();
    const popup = screen.getByTestId("popup");
    await nativePointer(screen.getByTestId("trigger"), "pointerLeave", { relatedTarget: popup });
    await nativePointer(popup, "pointerEnter");
    await act(() => nativeClock.tickAsync(100));
    await fixture.fire("content", "pointerUpCapture", release);
    return fixture;
  }

  it("stays open for the leave that React Native sends from a release", async () => {
    const popup = await onPopup();
    await popup.fire("popup", "pointerLeave", release);
    expect(popup.changes()).toEqual([[true, "trigger-hover"]]);
  });

  it("closes when the pointer leaves after a release", async () => {
    const popup = await onPopup();
    await popup.fire("popup", "pointerLeave", { ...release, clientX: 400, timeStamp: 1010 });
    expect(popup.changes()).toEqual([
      [true, "trigger-hover"],
      [false, "trigger-hover"],
    ]);
  });

  it("closes for the leave of a pen that cannot hover", async () => {
    const popup = await onPopup();
    await popup.fire("popup", "pointerLeave", { ...release, pointerType: "pen" });
    expect(popup.changes()).toEqual([
      [true, "trigger-hover"],
      [false, "trigger-hover"],
    ]);
  });

  it("stays open for a trigger's release leave", async () => {
    const fixture = await setup();
    await fixture.fire("trigger", "pointerUpCapture", release);
    await fixture.fire("trigger", "pointerLeave", release);
    expect(fixture.changes()).toEqual([[true, "trigger-hover"]]);
  });
});
