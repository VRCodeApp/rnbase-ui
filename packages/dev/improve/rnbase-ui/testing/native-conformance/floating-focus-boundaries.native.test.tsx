import * as React from "react";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Popover } from "@rnbase-ui/react/popover";
import { PortalHost } from "@rnbase-ui/react/host";
import {
  fireEvent,
  isHiddenFromAccessibility,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { Platform, Pressable, Text, TextInput, View } from "react-native";
import {
  FloatingFocusManager,
  deliverFocus,
  getPreviousNativeOverlayFocus,
  observeFocusRequests,
  useFloatingRootStore,
} from "#floating-focus-replay-fixture";
import {
  flushOverlayCloseFocus,
  focusFixtureInput,
  measureNestedFixtureAnchor,
  nativeBubble,
  nativeOutsidePress,
  nativePublicHost,
  placeNestedFixturePopover,
} from "#overlay-fixture";
import { PrivatePortalPopup } from "#private-portal-tab-fixture";
import { PopoverButtonTabFixture } from "#popover-button-tab-fixture";

const hidden = { includeHiddenElements: true };
const node = (id: string) => screen.getByTestId(id);

async function moveTab(from: string, to: string, shiftKey = false) {
  const tab = { key: "Tab", shiftKey, nativeEvent: { key: "Tab", shiftKey } };
  const event = await nativeBubble(node(from), "onKeyDown", tab);
  expect(event.defaultPrevented).toBe(false);
  // Deliver the focus destination separately, as the renderer has no OS Tab traversal.
  return deliverFocus(node(to));
}

function NonModal({
  onOpenChange,
}: {
  onOpenChange: NonNullable<Popover.Root.Props["onOpenChange"]>;
}) {
  const [open, setOpen] = React.useState(false);
  const first = React.useRef<React.ComponentRef<typeof View>>(null);
  return (
    <PortalHost>
      <Pressable testID="first" />
      <Popover.Root
        modal={false}
        open={open}
        onOpenChange={(next, details) => {
          onOpenChange(next, details);
          setOpen(next);
        }}
      >
        <Popover.Trigger testID="reference">Reference</Popover.Trigger>
        <Popover.Portal keepMounted>
          <Popover.Positioner testID="floating-positioner">
            <Popover.Popup testID="floating" initialFocus={first}>
              <Pressable testID="one" ref={first} />
              <Popover.Root>
                <Popover.Trigger testID="nested-trigger">Nested</Popover.Trigger>
                <Popover.Portal>
                  <Popover.Positioner testID="nested-positioner">
                    <Popover.Popup testID="nested" initialFocus={false}>
                      <Text>Nested</Text>
                    </Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>
              <Pressable testID="three" />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      <Pressable testID="last" />
      <Text testID="open-state">{String(open)}</Text>
    </PortalHost>
  );
}

async function openNonModal() {
  jest.replaceProperty(Platform, "OS", "android");
  const requests = observeFocusRequests();
  const changed = jest.fn();
  await render(<NonModal onOpenChange={changed} />);
  measureNestedFixtureAnchor(node("reference"));
  await fireEvent.press(node("reference"));
  await placeNestedFixturePopover("Reference", "floating");
  await waitFor(() =>
    expect(
      requests.mock.calls.some(
        ([host, event]) => host === nativePublicHost(node("one")) && event === "focus",
      ),
    ).toBe(true),
  );
  await deliverFocus(node("one"));
  changed.mockClear();
  requests.mockClear();
  return { changed, requests };
}

function DialogBoundary() {
  return (
    <PortalHost>
      <Pressable testID="first" />
      <Dialog.Root>
        <Dialog.Trigger testID="reference">Reference</Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Popup testID="floating" initialFocus={false}>
            <Dialog.Close testID="one">Close</Dialog.Close>
            <Dialog.Close testID="two">Confirm</Dialog.Close>
            <Dialog.Close testID="three">Cancel</Dialog.Close>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
      <Pressable testID="last" />
    </PortalHost>
  );
}

describe("FloatingFocusManager", () => {
  describe("JSDOM-only coverage: combobox, focus return, hover and tabIndex scenarios", () => {
    it("floating element with managed tabIndex is downgraded once content becomes tabbable", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      const changes = jest.fn();
      const requests = observeFocusRequests();
      const { rerender } = await render(
        <PopoverButtonTabFixture content="empty" onOpenChange={changes} />,
      );
      await placeNestedFixturePopover("Toggle", "popup");
      const popup = nativePublicHost(node("popup"));
      const trigger = nativePublicHost(node("trigger"));
      await deliverFocus(node("trigger"));

      for (const content of ["empty", "enabled", "disabled", "empty"] as const) {
        await rerender(<PopoverButtonTabFixture content={content} onOpenChange={changes} />);
        const target = content === "enabled" ? "inner" : "popup";
        const inner = screen.queryByTestId("inner");
        expect(Boolean(inner)).toBe(content !== "empty");
        if (inner)
          expect(inner.props.accessibilityState?.disabled === true).toBe(content === "disabled");
        const forward = await moveTab("trigger", target);
        expect(getPreviousNativeOverlayFocus({ nativeEvent: forward }) === trigger).toBe(true);
        const reverse = await moveTab(target, "trigger", true);
        expect(
          getPreviousNativeOverlayFocus({ nativeEvent: reverse }) ===
            nativePublicHost(node(target)),
        ).toBe(true);
        expect(nativePublicHost(node("popup")) === popup).toBe(true);
      }
      expect(changes.mock.calls.length).toBe(0);
      expect(requests.mock.calls.length).toBe(0);
    });

    it("standard tabbing back and forth of a non-modal floating element", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      const changes = jest.fn();
      const requests = observeFocusRequests();
      await render(<PopoverButtonTabFixture onOpenChange={changes} />);
      measureNestedFixtureAnchor(node("trigger"));
      await fireEvent.press(node("trigger"), {
        nativeEvent: { type: "click", pointerType: "mouse", detail: 1, button: 0 },
        currentTarget: nativePublicHost(node("trigger")),
      });
      await placeNestedFixturePopover("Toggle", "popup");
      const popup = nativePublicHost(node("popup"));
      const inner = nativePublicHost(node("inner"));
      await waitFor(() =>
        expect(
          requests.mock.calls.some(([host, event]) => host === inner && event === "focus"),
        ).toBe(true),
      );
      await deliverFocus(node("inner"));
      requests.mockClear();

      const reverse = await moveTab("inner", "trigger", true);
      expect(getPreviousNativeOverlayFocus({ nativeEvent: reverse }) === inner).toBe(true);
      const forward = await moveTab("trigger", "inner");
      expect(
        getPreviousNativeOverlayFocus({ nativeEvent: forward }) ===
          nativePublicHost(node("trigger")),
      ).toBe(true);
      expect(nativePublicHost(node("popup")) === popup).toBe(true);
      expect(node("popup")).toBeVisible();
      expect(changes.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
        [true, "trigger-press"],
      ]);
      expect(requests.mock.calls.length).toBe(0);
    });
  });

  describe("JSDOM-only coverage", () => {
    describe("prop: modal", () => {
      it("when true", async () => {
        await render(<DialogBoundary />);
        expect(isHiddenFromAccessibility(node("last"))).toBe(false);
        await fireEvent.press(node("reference"));
        await waitFor(() => expect(node("floating")).toBeVisible());
        expect(isHiddenFromAccessibility(screen.getByTestId("reference", hidden))).toBe(true);
        expect(isHiddenFromAccessibility(screen.getByTestId("first", hidden))).toBe(true);
        expect(isHiddenFromAccessibility(screen.getByTestId("last", hidden))).toBe(true);
        for (const id of ["one", "two", "three"]) {
          expect(isHiddenFromAccessibility(node(id))).toBe(false);
        }
      });

      it("when false", async () => {
        const { changed, requests } = await openNonModal();
        await moveTab("one", "nested-trigger");
        await moveTab("nested-trigger", "three");
        const prior = nativePublicHost(node("three"));
        const event = await moveTab("three", "last");
        expect(getPreviousNativeOverlayFocus({ nativeEvent: event })).toBe(prior);
        expect(changed.mock.calls).toHaveLength(1);
        expect(changed.mock.lastCall?.[0]).toBe(false);
        expect(changed.mock.lastCall?.[1].reason).toBe("focus-out");
        expect(changed.mock.lastCall?.[1].event).toBe(event);
        expect(node("open-state")).toHaveTextContent("false");
        await flushOverlayCloseFocus();
        expect(requests).not.toHaveBeenCalled();
      });

      it("clicking a nested click trigger does not suppress the next focus-out close", async () => {
        const { changed } = await openNonModal();
        await deliverFocus(node("nested-trigger"));
        measureNestedFixtureAnchor(node("nested-trigger"));
        await fireEvent.press(node("nested-trigger"));
        await placeNestedFixturePopover("Nested", "nested");
        expect(node("floating")).toBeVisible();
        expect(changed).not.toHaveBeenCalled();

        const outside = await moveTab("nested-trigger", "last");
        expect(changed.mock.calls).toHaveLength(1);
        expect(changed.mock.lastCall?.[1].reason).toBe("focus-out");
        expect(changed.mock.lastCall?.[1].event).toBe(outside);
        expect(node("open-state")).toHaveTextContent("false");
      });

      it("false - comboboxes do not hide all other nodes", async () => {
        function App() {
          const [open, setOpen] = React.useState(false);
          const store = useFloatingRootStore({ open });
          return (
            <>
              <TextInput testID="reference" role="combobox" onFocus={() => setOpen(true)} />
              <Pressable testID="btn-1" />
              <Pressable testID="btn-2" />
              {open && (
                <FloatingFocusManager store={store} modal={false} initialFocus={false}>
                  <View
                    testID="floating"
                    ref={(host) => store.update({ positionerElement: host })}
                  />
                </FloatingFocusManager>
              )}
            </>
          );
        }
        const requests = observeFocusRequests();
        await render(
          <PortalHost>
            <App />
          </PortalHost>,
        );
        const blur = await focusFixtureInput(node("reference"));
        await deliverFocus(node("reference"));
        for (const id of ["reference", "floating", "btn-1", "btn-2"]) {
          expect(isHiddenFromAccessibility(node(id))).toBe(false);
        }
        expect(TextInput.State.currentlyFocusedInput()).toBe(nativePublicHost(node("reference")));
        await flushOverlayCloseFocus();
        expect(requests).not.toHaveBeenCalled();
        await blur();
      });

      it("mixed modality and nesting", async () => {
        function App() {
          const [sideOpen, setSideOpen] = React.useState(false);
          return (
            <PortalHost>
              <Dialog.Root modal={false}>
                <Dialog.Trigger testID="open-dialog">Open dialog</Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Popup initialFocus={false}>
                    <Dialog.Close testID="close-dialog">Close dialog</Dialog.Close>
                    <Pressable testID="open-nested-dialog" onPress={() => setSideOpen(true)} />
                  </Dialog.Popup>
                </Dialog.Portal>
                <Dialog.Root modal open={sideOpen} onOpenChange={setSideOpen}>
                  <Dialog.Portal>
                    <Dialog.Popup initialFocus={false}>
                      <Dialog.Close testID="close-nested-dialog">Close nested dialog</Dialog.Close>
                    </Dialog.Popup>
                  </Dialog.Portal>
                </Dialog.Root>
              </Dialog.Root>
            </PortalHost>
          );
        }
        await render(<App />);
        await fireEvent.press(node("open-dialog"));
        await fireEvent.press(node("open-nested-dialog"));
        expect(screen.getByTestId("close-dialog", hidden)).toBeOnTheScreen();
        expect(node("close-nested-dialog")).toBeOnTheScreen();
        expect(isHiddenFromAccessibility(screen.getByTestId("close-dialog", hidden))).toBe(true);
        expect(isHiddenFromAccessibility(node("close-nested-dialog"))).toBe(false);
      });
    });

    describe("prop: disabled", () => {
      it("clears outside pointer state between keep-mounted open sessions", async () => {
        const { changed } = await openNonModal();
        const popup = nativePublicHost(node("floating"));
        await nativeOutsidePress(node("last"));
        expect(node("open-state")).toHaveTextContent("false");
        expect(changed.mock.lastCall?.[1].reason).toBe("outside-press");

        await fireEvent.press(node("reference"));
        await placeNestedFixturePopover("Reference", "floating");
        expect(nativePublicHost(node("floating"))).toBe(popup);
        await deliverFocus(node("one"));
        const event = await moveTab("one", "last");
        expect(node("open-state")).toHaveTextContent("false");
        expect(changed.mock.lastCall?.[1].reason).toBe("focus-out");
        expect(changed.mock.lastCall?.[1].event).toBe(event);
      });
    });

    describe("non-modal + FloatingPortal", () => {
      it("focuses inside element, tabbing out focuses last document element", async () => {
        const { changed, requests } = await openNonModal();
        const event = await moveTab("one", "last");
        expect(changed.mock.lastCall?.[1].event).toBe(event);
        expect(node("open-state")).toHaveTextContent("false");
        await flushOverlayCloseFocus();
        expect(requests).not.toHaveBeenCalled();
      });

      it.each([
        { name: "nextFocusableElement", shift: false, expected: "last" },
        { name: "previousFocusableElement", shift: true, expected: "reference" },
      ] as const)(
        "falls back to the outside focus guard when $name is an empty ref",
        async ({ name, shift, expected }) => {
          jest.replaceProperty(Platform, "OS", "android");
          const changed = jest.fn();
          await render(
            <PortalHost>
              <PrivatePortalPopup emptyRef={name} change={changed} />
            </PortalHost>,
          );
          await fireEvent.press(node("reference"), {
            nativeEvent: { type: "click", pointerType: "mouse", detail: 1, button: 0 },
            currentTarget: nativePublicHost(node("reference")),
          });
          const inside = nativePublicHost(node("inside"));
          await deliverFocus(node("inside"));
          const event = await moveTab("inside", expected, shift);
          expect(getPreviousNativeOverlayFocus({ nativeEvent: event }) === inside).toBe(true);
          const outside = nativePublicHost(node(expected));
          const following = await deliverFocus(node("first"));
          expect(getPreviousNativeOverlayFocus({ nativeEvent: following }) === outside).toBe(true);
        },
      );

      it("shift+tab", async () => {
        const { changed } = await openNonModal();
        await moveTab("one", "reference", true);
        expect(node("open-state")).toHaveTextContent("true");
        expect(changed).not.toHaveBeenCalled();
        const event = await moveTab("reference", "first", true);
        expect(node("open-state")).toHaveTextContent("false");
        expect(changed.mock.lastCall?.[1].event).toBe(event);
      });
    });
  });

  describe("prop: closeOnFocusOut", () => {
    it.each([
      {
        name: "closes the floating element while it is open",
        closeFirst: false,
        expectedCalls: [[false, "focus-out"]],
      },
      {
        name: "does not close again a floating element that already closed",
        closeFirst: true,
        expectedCalls: [],
      },
    ])("focus leaving the reference $name", async ({ closeFirst, expectedCalls }) => {
      const { changed } = await openNonModal();
      const popup = nativePublicHost(node("floating"));
      if (closeFirst) {
        await fireEvent.press(node("reference"));
        expect(node("open-state")).toHaveTextContent("false");
        changed.mockClear();
      }
      await deliverFocus(node("reference"));
      const event = await moveTab("reference", "last");
      expect(node("open-state")).toHaveTextContent("false");
      expect(nativePublicHost(screen.getByTestId("floating", hidden))).toBe(popup);
      expect(changed.mock.calls.map(([open, details]) => [open, details.reason])).toEqual(
        expectedCalls,
      );
      if (!closeFirst) expect(changed.mock.lastCall?.[1].event).toBe(event);
    });
  });
});
