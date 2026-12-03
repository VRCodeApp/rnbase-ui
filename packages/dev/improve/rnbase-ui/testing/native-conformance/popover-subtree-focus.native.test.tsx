import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { act, fireEvent, screen, userEvent, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, Platform, TextInput } from "react-native";
import {
  flushOverlayCloseFocus,
  focusFixtureInput,
  holdNativeHostAnimation,
  measureNestedFixtureAnchor,
  nativeBubble,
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

type Arrangement = (typeof arrangements)[number];
type Target = ReturnType<typeof screen.getByTestId>;
type FocusHost = ReturnType<typeof nativePublicHost>;
const hidden = { includeHiddenElements: true };

afterAll(flushOverlayCloseFocus);

async function deliverFocus(node: Target) {
  const target = nativePublicHost(node);
  const path: Target[] = [];
  for (let ancestor: Target | null = node; ancestor; ancestor = ancestor.parent) {
    path.unshift(ancestor);
  }
  const nativeEvent = { type: "focus", target: target._nativeTag };
  await withNativeHostAncestors(node, async () => {
    await act(() => {
      for (const ancestor of path) {
        if (typeof ancestor.props.onFocusCapture === "function") {
          ancestor.props.onFocusCapture({
            target,
            currentTarget: nativePublicHost(ancestor),
            nativeEvent,
          });
        }
      }
    });
    await nativeBubble(node, "onFocus", { nativeEvent });
  });
  return nativeEvent;
}

function tab(node: Target, shiftKey = false) {
  return nativeBubble(node, "onKeyDown", {
    key: "Tab",
    nativeEvent: { key: "Tab", shiftKey },
  });
}

function PopupFixture({
  arrangement,
  children,
  onOpenChange,
  onTriggerFocus,
  afterTrigger,
  modal = false,
  defaultOpen = true,
  keepMounted = true,
}: {
  arrangement: Arrangement;
  children: React.ReactNode;
  onOpenChange: Popover.Root.Props["onOpenChange"];
  onTriggerFocus: (target: FocusHost) => void;
  afterTrigger?: React.ReactNode;
  modal?: boolean;
  defaultOpen?: boolean;
  keepMounted?: boolean;
}) {
  const [handle] = React.useState(() => Popover.createHandle());
  const anchor = (
    <Popover.Trigger
      handle={arrangement.detached ? handle : undefined}
      onFocus={(event) => onTriggerFocus(event.currentTarget as unknown as FocusHost)}
      testID="popover-trigger"
    >
      Toggle
    </Popover.Trigger>
  );
  return (
    <>
      {arrangement.detached && anchor}
      {arrangement.detached && afterTrigger}
      {arrangement.multiple && <Popover.Trigger handle={handle}>Another trigger</Popover.Trigger>}
      <Popover.Root
        handle={arrangement.detached ? handle : undefined}
        defaultOpen={defaultOpen}
        modal={modal}
        onOpenChange={onOpenChange}
      >
        {!arrangement.detached && anchor}
        {!arrangement.detached && afterTrigger}
        <Popover.Portal keepMounted={keepMounted}>
          <Popover.Positioner testID="popover-popup-positioner">
            <Popover.Popup testID="popover-popup">{children}</Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </>
  );
}

type ComboGuard = "combo" | "popover" | undefined;

async function openNestedCombo(arrangement: Arrangement, cancel?: ComboGuard, forward = true) {
  jest.replaceProperty(Platform, "OS", "android");
  const popoverChanges = jest.fn();
  const comboChanges = jest.fn();
  const triggerFocus = jest.fn();
  await renderUnderPortalHost(
    <PopupFixture
      arrangement={arrangement}
      onTriggerFocus={triggerFocus}
      onOpenChange={(next, details) => {
        if (!next && cancel === "popover") details.cancel();
        popoverChanges(next, details.reason, details.event);
      }}
      afterTrigger={forward ? <TextInput testID="focus-target" /> : undefined}
    >
      <Combobox.Root
        items={["a", "b"]}
        onOpenChange={(next, details) => {
          if (!next && cancel === "combo") details.cancel();
          comboChanges(next, details.reason, details.event);
        }}
      >
        <Combobox.Input testID="combobox-input" />
        <Combobox.Portal>
          <Combobox.Positioner testID="combobox-positioner">
            <Combobox.Popup testID="combobox-popup">
              <Combobox.List testID="combobox-list">
                <Combobox.Item value="a">a</Combobox.Item>
                <Combobox.Item value="b">b</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    </PopupFixture>,
  );
  await placeNestedFixturePopover("Toggle", "popover-popup");
  const input = screen.getByTestId("combobox-input");
  const trigger = screen.getByTestId("popover-trigger");
  const popup = screen.getByTestId("popover-popup");
  measureNestedFixtureAnchor(input);
  const blurInput = await focusFixtureInput(input);
  await deliverFocus(input);
  expect(TextInput.State.currentlyFocusedInput() === nativePublicHost(input)).toBe(true);
  await userEvent.setup().press(input);
  await fireEvent.layout(await screen.findByTestId("combobox-positioner", hidden), {
    x: 0,
    y: 0,
    width: 128,
    height: 72,
  });
  await waitFor(() => expect(screen.getByTestId("combobox-list")).toBeVisible());
  const options = screen.getAllByRole("option");
  expect(options).toHaveLength(2);
  expect(options[0]).toHaveTextContent(/^a$/);
  expect(options[1]).toHaveTextContent(/^b$/);
  comboChanges.mockClear();

  return {
    async moveFocus() {
      expect((await tab(input, !forward)).defaultPrevented).toBe(false);
      expect(screen.getByTestId("combobox-list")).toBeVisible();
      await blurInput();
      // Fabric may omit relatedTarget. A blur alone has not accepted a destination.
      await nativeBubble(input, "onBlur", { nativeEvent: { type: "blur" } });
      expect(screen.getByTestId("combobox-list")).toBeVisible();
      await withNativeHostAncestors(input, async () => {
        if (forward) {
          const next = screen.getByTestId("focus-target");
          const blurNext = await focusFixtureInput(next);
          try {
            const focus = await deliverFocus(next);
            expect(TextInput.State.currentlyFocusedInput() === nativePublicHost(next)).toBe(true);
            expect(comboChanges).toHaveBeenCalledWith(false, "focus-out", focus);
            expect(popoverChanges).toHaveBeenCalledWith(false, "focus-out", focus);
          } finally {
            await blurNext();
          }
        } else {
          expect(trigger).toBeVisible();
          const focus = await deliverFocus(trigger);
          expect(triggerFocus.mock.calls[0]?.[0] === nativePublicHost(trigger)).toBe(true);
          expect(comboChanges).toHaveBeenCalledWith(false, "focus-out", focus);
          expect(popoverChanges).not.toHaveBeenCalled();
        }
      });
      return { comboChanges, popoverChanges, popup };
    },
  };
}

async function moveFromNestedMenu(
  arrangement: Arrangement,
  veto?: "menu" | "popover",
  leavePopover = false,
) {
  jest.replaceProperty(Platform, "OS", "android");
  const popoverChanges = jest.fn();
  const menuChanges = jest.fn();
  const afterFocus = jest.fn();
  const focusRequests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
  await renderUnderPortalHost(
    <PopupFixture
      arrangement={arrangement}
      onTriggerFocus={() => {}}
      onOpenChange={(next, details) => {
        if (!next && veto === "popover") details.cancel();
        popoverChanges(next, details);
      }}
      afterTrigger={leavePopover ? <TextInput onFocus={afterFocus} testID="outside" /> : undefined}
    >
      <Button>Before</Button>
      <Menu.Root
        onOpenChange={(next, details) => {
          if (!next && veto === "menu") details.cancel();
          menuChanges(next, details.reason, details.event);
        }}
      >
        <Menu.Trigger>Menu</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner testID="nested-menu-positioner">
            <Menu.Popup testID="nested-menu">
              <Menu.Item>Item</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <Button onFocus={afterFocus} testID="after">
        After
      </Button>
    </PopupFixture>,
  );
  await placeNestedFixturePopover("Toggle", "popover-popup");
  const trigger = screen.getByRole("button", { name: "Menu" });
  await fireEvent.press(trigger);
  await placeNestedFixturePopover("Menu", "nested-menu");
  const menu = screen.getByTestId("nested-menu");
  const after = screen.getByTestId(leavePopover ? "outside" : "after");
  const parent = screen.getByTestId("popover-popup");
  expect(after).toBeVisible();
  await act(() => nativePublicHost(menu).focus());
  await deliverFocus(menu);
  menuChanges.mockClear();
  focusRequests.mockClear();
  expect((await tab(menu)).defaultPrevented).toBe(false);
  expect(menu).toBeVisible();
  await nativeBubble(menu, "onBlur", { nativeEvent: { type: "blur" } });
  expect(menuChanges).not.toHaveBeenCalled();

  const blurAfter = leavePopover ? await focusFixtureInput(after) : undefined;
  try {
    await withNativeHostAncestors(menu, async () => {
      const focus = await deliverFocus(after);
      expect(menuChanges).toHaveBeenCalledWith(false, "focus-out", focus);
      expect(menuChanges).toHaveBeenCalledTimes(1);
      if (leavePopover) {
        expect(popoverChanges).toHaveBeenCalledTimes(1);
        const [open, details] = popoverChanges.mock.calls[0];
        expect(open).toBe(false);
        expect(details.reason).toBe("focus-out");
        expect(details.event).toBe(focus);
      }
    });
    expect(afterFocus).toHaveBeenCalledTimes(1);
    expect(afterFocus.mock.calls[0][0].target === nativePublicHost(after)).toBe(true);
    await flushOverlayCloseFocus();
    expect(focusRequests.mock.calls.some(([target]) => target === nativePublicHost(trigger))).toBe(
      false,
    );
    if (leavePopover) {
      expect(TextInput.State.currentlyFocusedInput() === nativePublicHost(after)).toBe(true);
      if (veto === "popover") expect(parent).toBeVisible();
      else expect(parent).toHaveProp("data-closed", "");
    } else {
      expect(popoverChanges).not.toHaveBeenCalled();
      expect(parent).toBeVisible();
    }
  } finally {
    await blurAfter?.();
  }
}

describe("<Popover.Root />", () => {
  describe.each(arrangements)("when using $name", (arrangement) => {
    describe("focus management", () => {
      describe("with the popup following immediately the only trigger", () => {
        it("closes a nested combobox popup when tabbing out of the popover", async () => {
          const fixture = await openNestedCombo(arrangement);
          const { comboChanges, popoverChanges, popup } = await fixture.moveFocus();
          await waitFor(() => expect(screen.queryByTestId("combobox-list", hidden)).toBeNull());
          expect(screen.getByTestId("popover-popup", hidden)).toBe(popup);
          expect(popup).toHaveProp("data-closed", "");
          expect(comboChanges).toHaveBeenCalledTimes(1);
          expect(popoverChanges).toHaveBeenCalledTimes(1);
        });

        it("closes a nested combobox popup when tabbing backward to the trigger", async () => {
          const fixture = await openNestedCombo(arrangement, undefined, false);
          const { comboChanges, popup } = await fixture.moveFocus();
          await waitFor(() => expect(screen.queryByTestId("combobox-list", hidden)).toBeNull());
          expect(popup).toBeVisible();
          expect(comboChanges).toHaveBeenCalledTimes(1);
        });
      });
    });

    describe("nested focus vetoes", () => {
      it("keeps the popover open when it vetoes an accepted transition out of both popups", async () => {
        const fixture = await openNestedCombo(arrangement, "popover");
        const { popup, comboChanges, popoverChanges } = await fixture.moveFocus();
        await waitFor(() => expect(screen.queryByTestId("combobox-list", hidden)).toBeNull());
        expect(popup).toBeVisible();
        expect(comboChanges).toHaveBeenCalledTimes(1);
        expect(popoverChanges).toHaveBeenCalledTimes(1);
      });

      it("keeps the nested list open when it vetoes accepting focus on the popover trigger", async () => {
        const fixture = await openNestedCombo(arrangement, "combo", false);
        const { popup, comboChanges } = await fixture.moveFocus();
        expect(screen.getByTestId("combobox-list")).toBeVisible();
        expect(popup).toBeVisible();
        expect(comboChanges).toHaveBeenCalledTimes(1);
      });

      it("keeps the nested menu open when it vetoes an accepted focus transition inside the popover", async () => {
        await moveFromNestedMenu(arrangement, "menu");
        expect(screen.getByTestId("nested-menu")).toBeVisible();
      });

      it("keeps the popover open when it vetoes leaving a portaled menu for the underlay", async () => {
        await moveFromNestedMenu(arrangement, "popover", true);
        await waitFor(() => expect(screen.queryByTestId("nested-menu", hidden)).toBeNull());
      });
    });

    describe("non-modal focus transitions", () => {
      it("moves focus to the next element when tabbing out of a nested menu inside the popover", async () => {
        await moveFromNestedMenu(arrangement);
        await waitFor(() => expect(screen.queryByTestId("nested-menu", hidden)).toBeNull());
      });

      describe("during the exit animation", () => {
        it("moves focus to the element following the trigger when tabbing forward from the trigger", async () => {
          jest.replaceProperty(Platform, "OS", "android");
          const exit = holdNativeHostAnimation();
          const triggerFocus = jest.fn();
          const change = jest.fn();
          await renderUnderPortalHost(
            <PopupFixture
              arrangement={arrangement}
              defaultOpen={false}
              keepMounted={false}
              onTriggerFocus={triggerFocus}
              onOpenChange={change}
              afterTrigger={<TextInput testID="after-trigger" />}
            >
              <TextInput testID="inside-popup" />
            </PopupFixture>,
          );
          const trigger = screen.getByTestId("popover-trigger");
          measureNestedFixtureAnchor(trigger);
          await fireEvent.press(trigger);
          await placeNestedFixturePopover("Toggle", "popover-popup");
          const popup = screen.getByTestId("popover-popup");
          await waitFor(() => expect(popup).not.toHaveProp("data-starting-style"));
          exit.attach(nativePublicHost(popup));
          await deliverFocus(trigger);
          await fireEvent.press(trigger);
          expect(triggerFocus).toHaveBeenLastCalledWith(nativePublicHost(trigger));
          expect(popup).toHaveProp("data-ending-style", "");
          await waitFor(() => expect(exit.read).toHaveBeenCalled());

          const target = screen.getByTestId("after-trigger");
          expect((await tab(trigger)).defaultPrevented).toBe(false);
          const blurTarget = await focusFixtureInput(target);
          try {
            await deliverFocus(target);
            expect(TextInput.State.currentlyFocusedInput()).toBe(nativePublicHost(target));
            expect(screen.getByTestId("popover-popup", hidden)).toBe(popup);
            await exit.finish();
            await waitFor(() => expect(screen.queryByTestId("popover-popup", hidden)).toBeNull());
            expect(TextInput.State.currentlyFocusedInput()).toBe(nativePublicHost(target));
            expect(change).toHaveBeenCalledTimes(2);
          } finally {
            await blurTarget();
          }
        });
      });
    });

    it("closes both popups when focus leaves a portaled menu for the underlay", async () => {
      await moveFromNestedMenu(arrangement, undefined, true);
      await waitFor(() => expect(screen.queryByTestId("nested-menu", hidden)).toBeNull());
    });

    describe("prop: modal", () => {
      it("should only render focus guards inside the popup when `true`", async () => {
        jest.replaceProperty(Platform, "OS", "android");
        await renderUnderPortalHost(
          <PopupFixture
            arrangement={arrangement}
            modal
            defaultOpen={false}
            onOpenChange={() => {}}
            onTriggerFocus={() => {}}
            afterTrigger={<TextInput testID="modal-underlay" />}
          >
            <Popover.Close>Close</Popover.Close>
          </PopupFixture>,
        );
        const underlay = screen.getByTestId("modal-underlay");
        const trigger = screen.getByRole("button", { name: "Toggle" });
        measureNestedFixtureAnchor(trigger);
        await fireEvent.press(trigger);
        await fireEvent.layout(screen.getByTestId("popover-popup-positioner"), {
          x: 0,
          y: 0,
          width: 160,
          height: 64,
        });
        await waitFor(() =>
          expect(screen.getByTestId("popover-popup")).toHaveProp("accessibilityViewIsModal", true),
        );
        expect(screen.queryByTestId("modal-underlay")).toBeNull();
        expect(screen.getByTestId("modal-underlay", hidden)).toBe(underlay);
        expect(screen.queryByRole("button", { name: "Toggle" })).toBeNull();
        await fireEvent.press(screen.getByRole("button", { name: "Close" }));
        expect(screen.getByTestId("modal-underlay")).toBe(underlay);
        expect(screen.getByRole("button", { name: "Toggle" })).toBe(trigger);
      });

      it("should keep trigger focus guards when `true` without a close part", async () => {
        jest.replaceProperty(Platform, "OS", "android");
        const change = jest.fn();
        await renderUnderPortalHost(
          <PopupFixture
            arrangement={arrangement}
            modal
            onOpenChange={(open, details) => change(open, details.reason, details.event)}
            onTriggerFocus={() => {}}
            afterTrigger={<TextInput testID="modal-underlay" />}
          >
            <TextInput testID="modal-inside" />
          </PopupFixture>,
        );
        await placeNestedFixturePopover("Toggle", "popover-popup");
        const popup = screen.getByTestId("popover-popup");
        expect(popup).toHaveProp("accessibilityViewIsModal", false);
        expect(screen.getByRole("button", { name: "Toggle" })).toBeVisible();
        const target = screen.getByTestId("modal-underlay");
        const inside = screen.getByTestId("modal-inside");
        const blurInside = await focusFixtureInput(inside);
        await deliverFocus(inside);
        expect((await tab(inside)).defaultPrevented).toBe(false);
        expect(change).not.toHaveBeenCalled();
        await blurInside();
        const blurTarget = await focusFixtureInput(target);
        try {
          const focus = await deliverFocus(target);
          expect(change).toHaveBeenCalledTimes(1);
          expect(change).toHaveBeenCalledWith(false, "focus-out", focus);
          await waitFor(() => expect(popup).toHaveProp("data-closed", ""));
          expect(TextInput.State.currentlyFocusedInput() === nativePublicHost(target)).toBe(true);
        } finally {
          await blurTarget();
        }
      });
    });
  });
});
