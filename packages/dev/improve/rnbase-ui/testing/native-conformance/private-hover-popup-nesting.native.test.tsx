import * as React from "react";
import { act, render, screen } from "@testing-library/react-native";
import { nativePointer } from "#overlay-fixture";
import { HoverPopupTreeFixture } from "#private-pointer-popup-fixture";

async function hoverPopup(props: React.ComponentProps<typeof HoverPopupTreeFixture>) {
  await render(<HoverPopupTreeFixture {...props} />);
  const reference = screen.getByTestId("reference");
  await nativePointer(reference, "pointerEnter");
  const popup = screen.getByTestId("floating");
  await nativePointer(reference, "pointerLeave", { relatedTarget: popup });
  await nativePointer(popup, "pointerEnter");
  return popup;
}

describe("useHoverPopupInteraction", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it.each([
    { childState: "open", childOpen: true },
    { childState: "closed", childOpen: false },
  ])(
    "keeps the popup open when the pointer leaves it for the floating element of a $childState descendant",
    async ({ childOpen }) => {
      const onOpenChange = jest.fn();
      const popup = await hoverPopup({ childOpen, onOpenChange });
      await nativePointer(popup, "pointerLeave", {
        relatedTarget: screen.getByTestId("child-floating"),
      });
      await act(() => jest.advanceTimersByTimeAsync(200));
      expect(screen.getByTestId("floating")).toBeOnTheScreen();
      expect(onOpenChange).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    { name: "stays open", childOpen: true },
    { name: "closes", childOpen: false },
  ])(
    "uses the node it renders in for a popup without its own node, and $name on leave",
    async ({ childOpen }) => {
      const onOpenChange = jest.fn();
      const popup = await hoverPopup({ childOpen, contextless: true, onOpenChange });
      await nativePointer(popup, "pointerLeave", { relatedTarget: screen.getByTestId("outside") });
      await act(() => jest.advanceTimersByTimeAsync(200));
      expect(screen.queryByTestId("floating") != null).toBe(childOpen);
      expect(onOpenChange).toHaveBeenCalledTimes(childOpen ? 1 : 2);
    },
  );
});
