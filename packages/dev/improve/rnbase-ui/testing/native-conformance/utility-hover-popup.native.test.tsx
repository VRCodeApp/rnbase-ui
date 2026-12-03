import * as React from "react";
import { act, screen } from "@testing-library/react-native";
import { Popover } from "@rnbase-ui/react/popover";
import {
  flushOverlayCloseFocus,
  nativePointer,
  placeNestedFixturePopover,
  renderUnderPortalHost,
} from "#overlay-fixture";

const popupId = "hover-popup";

async function hoverTrigger(closeDelay: number) {
  const changes = jest.fn();
  await renderUnderPortalHost(
    <Popover.Root onOpenChange={changes}>
      <Popover.Trigger openOnHover delay={0} closeDelay={closeDelay}>
        Trigger
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner testID={`${popupId}-positioner`}>
          <Popover.Popup testID={popupId}>Popover content</Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>,
  );
  const trigger = screen.getByRole("button", { name: "Trigger" });
  await nativePointer(trigger, "pointerEnter");
  await placeNestedFixturePopover("Trigger", popupId);
  const popup = screen.getByTestId(popupId);
  await nativePointer(trigger, "pointerLeave", { relatedTarget: popup });
  expect(changes).toHaveBeenCalledTimes(1);
  expect(changes).toHaveBeenLastCalledWith(
    true,
    expect.objectContaining({ reason: "trigger-hover" }),
  );
  return { popup, changes };
}

async function tick(ms: number) {
  await act(() => {
    jest.advanceTimersByTime(ms);
  });
}

describe("useHoverPopupInteraction", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  afterAll(flushOverlayCloseFocus);

  it("closes after the close delay when the pointer leaves the floating element", async () => {
    const { popup, changes } = await hoverTrigger(100);
    await nativePointer(popup, "pointerEnter");
    await nativePointer(popup, "pointerLeave");

    await tick(99);
    expect(screen.getByTestId(popupId)).toBeVisible();
    expect(changes).toHaveBeenCalledTimes(1);

    await tick(1);
    expect(screen.queryByTestId(popupId)).toBeNull();
    expect(changes).toHaveBeenCalledTimes(2);
    expect(changes).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({
        reason: "trigger-hover",
        event: expect.objectContaining({ type: "pointerleave" }),
      }),
    );
  });

  it("keeps the popup open when the floating element is entered before closeDelay elapses", async () => {
    const { popup, changes } = await hoverTrigger(500);
    await tick(499);
    await nativePointer(popup, "pointerEnter");
    await tick(500);
    expect(screen.getByTestId(popupId)).toBeVisible();
    expect(changes).toHaveBeenCalledTimes(1);

    await nativePointer(popup, "pointerLeave");
    await tick(499);
    expect(screen.getByTestId(popupId)).toBeVisible();
    expect(changes).toHaveBeenCalledTimes(1);

    await tick(1);
    expect(screen.queryByTestId(popupId)).toBeNull();
    expect(changes).toHaveBeenCalledTimes(2);
  });
});
