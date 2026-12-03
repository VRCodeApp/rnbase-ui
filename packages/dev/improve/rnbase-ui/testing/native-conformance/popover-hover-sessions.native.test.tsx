import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Popover } from "@rnbase-ui/react/popover";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { TextInput } from "react-native";
import {
  flushOverlayCloseFocus,
  focusFixtureInput,
  measureNestedFixtureAnchor,
  nativeBubble,
  nativeClock,
  nativeFocusObserved,
  nativePointer,
  nativePublicHost,
  placeNestedFixturePopover,
  renderUnderPortalHost,
  withNativeHostAncestors,
} from "#overlay-fixture";

const arrangements = [
  { name: "contained triggers", detached: false, multiple: false },
  { name: "detached triggers", detached: true, multiple: false },
  { name: "multiple detached triggers", detached: true, multiple: true },
] as const;

afterAll(flushOverlayCloseFocus);

describe("<Popover.Root />", () => {
  describe.each(arrangements)("when using $name", ({ detached, multiple }) => {
    describe("controlled open", () => {
      nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });

      async function setup(cancel: boolean) {
        const change = jest.fn<void, [boolean, Popover.Root.ChangeEventDetails]>();
        const handle = detached ? Popover.createHandle() : undefined;
        const trigger = (
          <Popover.Trigger handle={handle} openOnHover delay={0} closeDelay={0}>
            Toggle
          </Popover.Trigger>
        );
        await renderUnderPortalHost(
          <>
            {detached && trigger}
            {multiple && <Popover.Trigger handle={handle}>Another trigger</Popover.Trigger>}
            <Popover.Root
              handle={handle}
              modal={false}
              onOpenChange={(open, details) => {
                if (cancel && details.reason === "trigger-press") details.cancel();
                change(open, details);
              }}
            >
              {!detached && trigger}
              <Popover.Portal>
                <Popover.Positioner testID="popup-positioner">
                  <Popover.Popup testID="popup">Popover content</Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
          </>,
        );
        const anchor = screen.getByRole("button", { name: "Toggle" });
        await nativePointer(anchor, "pointerEnter");
        await nativePointer(anchor, "pointerMove");
        await placeNestedFixturePopover("Toggle", "popup");
        const popup = screen.getByTestId("popup");
        await nativePointer(anchor, "pointerLeave", { relatedTarget: popup });
        await nativePointer(popup, "pointerEnter");
        expect(change.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
          [true, "trigger-hover"],
        ]);

        await fireEvent.press(anchor, { nativeEvent: { type: "click", pointerType: "mouse" } });
        expect(change.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
          [true, "trigger-hover"],
          [true, "trigger-press"],
        ]);
        expect(change.mock.calls[1][1].isCanceled).toBe(cancel);
        await nativePointer(popup, "pointerLeave");
        await nativeClock.tickAsync(100);
        return { popup, change };
      }

      it("cleans up the safe polygon handler after a hover-opened popup becomes click-sticky", async () => {
        const { popup, change } = await setup(false);
        expect(screen.getByTestId("popup")).toBe(popup);
        expect(popup).toHaveProp("data-open", "");
        expect(change).toHaveBeenCalledTimes(2);
      });

      it("keeps hover dismissal after the sticky press is canceled", async () => {
        const { change } = await setup(true);
        expect(screen.queryByTestId("popup")).toBeNull();
        expect(change.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
          [true, "trigger-hover"],
          [true, "trigger-press"],
          [false, "trigger-hover"],
        ]);
      });
    });
  });

  describe("hover intent across opens", () => {
    nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });

    it("closes a later hover open on leave after a press inside an earlier one", async () => {
      const change = jest.fn();
      await renderUnderPortalHost(
        <Popover.Root modal={false} onOpenChange={change}>
          <Popover.Trigger openOnHover delay={0} closeDelay={0}>
            Toggle
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner testID="popup-positioner">
              <Popover.Popup testID="popup">
                <Button aria-haspopup="menu">More</Button>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );
      const trigger = screen.getByRole("button", { name: "Toggle" });
      async function hoverOpen() {
        await nativePointer(trigger, "pointerEnter");
        await nativePointer(trigger, "pointerMove");
        await placeNestedFixturePopover("Toggle", "popup");
        expect(screen.getByTestId("popup")).toBeVisible();
      }

      await hoverOpen();
      const more = screen.getByRole("button", { name: "More" });
      await withNativeHostAncestors(more, () =>
        nativeBubble(more, "onPointerDownCapture", { nativeEvent: { pointerType: "mouse" } }),
      );
      await nativePointer(trigger, "pointerLeave");
      await nativeClock.tickAsync(100);
      expect(screen.getByTestId("popup")).toBeVisible();

      await nativeBubble(more, "onKeyDown", { key: "Escape", nativeEvent: { key: "Escape" } });
      await nativeClock.tickAsync(100);
      expect(screen.queryByTestId("popup")).toBeNull();

      await hoverOpen();
      await nativePointer(trigger, "pointerLeave");
      await nativeClock.tickAsync(100);
      expect(screen.queryByTestId("popup")).toBeNull();
      expect(change.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
        [true, "trigger-hover"],
        [false, "escape-key"],
        [true, "trigger-hover"],
        [false, "trigger-hover"],
      ]);
    });
  });

  describe("nested popups from other families", () => {
    it("currently closes the popover along with a hover-opened preview card inside it on Escape from the popover", async () => {
      const change = jest.fn();
      await renderUnderPortalHost(
        <Popover.Root onOpenChange={change}>
          <Popover.Trigger>Popover</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner testID="popover-popup-positioner">
              <Popover.Popup testID="popover-popup">
                <TextInput testID="inside" accessibilityLabel="Inside" />
                <PreviewCard.Root>
                  <PreviewCard.Trigger href="#" delay={0}>
                    Card
                  </PreviewCard.Trigger>
                  <PreviewCard.Portal>
                    <PreviewCard.Positioner testID="card-popup-positioner">
                      <PreviewCard.Popup testID="card-popup">Card content</PreviewCard.Popup>
                    </PreviewCard.Positioner>
                  </PreviewCard.Portal>
                </PreviewCard.Root>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );
      await fireEvent.press(screen.getByRole("button", { name: "Popover" }));
      await placeNestedFixturePopover("Popover", "popover-popup");
      const inside = screen.getByTestId("inside");
      const blur = await focusFixtureInput(inside);
      const card = screen.getByRole("link", { name: "Card" });
      const popup = screen.getByTestId("popover-popup");
      const popupHost = nativePublicHost(popup);
      Object.defineProperty(popupHost, "contains", {
        value: (target: { parentElement?: object } | undefined) => {
          for (let node = target; node; node = node.parentElement) {
            if (node === popupHost) return true;
          }
          return false;
        },
      });
      try {
        measureNestedFixtureAnchor(card);
        await nativePointer(card, "pointerEnter");
        await nativePointer(card, "pointerMove");
        await fireEvent.layout(screen.getByTestId("card-popup-positioner"), {
          x: 0,
          y: 0,
          width: 160,
          height: 64,
        });
        await waitFor(() => expect(screen.getByTestId("card-popup")).toBeVisible());
        expect(screen.getByTestId("card-popup")).toBeVisible();
        expect(nativeFocusObserved(inside)).toBe(true);

        await withNativeHostAncestors(card, () =>
          withNativeHostAncestors(inside, () =>
            nativeBubble(inside, "onKeyDown", { key: "Escape", nativeEvent: { key: "Escape" } }),
          ),
        );
        await waitFor(() => expect(screen.queryByTestId("card-popup")).toBeNull());
        await waitFor(() => expect(screen.queryByTestId("popover-popup")).toBeNull());
        expect(change).toHaveBeenLastCalledWith(
          false,
          expect.objectContaining({ reason: "escape-key" }),
        );
      } finally {
        await blur();
      }
    });
  });
});
