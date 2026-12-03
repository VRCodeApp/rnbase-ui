import * as React from "react";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Drawer } from "@rnbase-ui/react/drawer";
import { Popover } from "@rnbase-ui/react/popover";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, Pressable, Text, View } from "react-native";
import {
  flushOverlayCloseFocus,
  nativeBubble,
  nativeOutsidePress,
  nativePublicHost,
  placeNestedFixturePopover,
  renderUnderPortalHost,
} from "#overlay-fixture";
import {
  FloatingFocusManager,
  useDismiss,
  useFloatingRootStore,
  type FocusOption,
  type Interaction,
} from "#popup-focus-dismiss-fixture";

afterEach(flushOverlayCloseFocus);

function observeFocusRequests() {
  return jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockClear();
}

interface FocusAppProps {
  disabled?: boolean;
  secondAnchor?: boolean;
  initialFocus?: "first" | "second" | FocusOption;
  returnFocus?: "other" | FocusOption;
  openType?: Interaction | null;
}

function FocusApp({
  disabled,
  secondAnchor = false,
  initialFocus,
  returnFocus,
  openType = "touch",
}: FocusAppProps) {
  const [open, setOpen] = React.useState(false);
  const store = useFloatingRootStore({ open, onOpenChange: setOpen });
  const dismiss = useDismiss(store);
  const first = React.useRef<React.ComponentRef<typeof View>>(null);
  const second = React.useRef<React.ComponentRef<typeof View>>(null);
  const other = React.useRef<React.ComponentRef<typeof View>>(null);
  const anchor = React.useCallback(
    (node: React.ComponentRef<typeof View> | null) => store.update({ anchorElement: node }),
    [store],
  );
  const popup = React.useCallback(
    (node: React.ComponentRef<typeof View> | null) => store.update({ positionerElement: node }),
    [store],
  );
  return (
    <>
      <Pressable
        testID="reference"
        ref={secondAnchor ? undefined : anchor}
        onPress={() => setOpen(true)}
      >
        <Text>Open</Text>
      </Pressable>
      <Pressable
        testID="second-anchor"
        ref={secondAnchor ? anchor : undefined}
        onPress={() => setOpen(true)}
      >
        <Text>Open second</Text>
      </Pressable>
      <Pressable testID="other" ref={other} onPress={() => setOpen(false)}>
        <Text>Close</Text>
      </Pressable>
      <FloatingFocusManager
        store={store}
        modal={false}
        disabled={disabled}
        openInteractionType={openType}
        initialFocus={
          initialFocus === "first" ? first : initialFocus === "second" ? second : initialFocus
        }
        returnFocus={returnFocus === "other" ? other : returnFocus}
      >
        <View
          ref={popup}
          testID="floating"
          {...dismiss.floating}
          accessibilityElementsHidden={!open}
        >
          <View ref={first} testID="one" focusable />
          <View ref={second} testID="two" focusable />
          <Pressable testID="close" onPress={() => setOpen(false)}>
            <Text>Close inside</Text>
          </Pressable>
        </View>
      </FloatingFocusManager>
    </>
  );
}

function expectFocusRequest(
  spy: jest.SpiedFunction<typeof AccessibilityInfo.sendAccessibilityEvent>,
  id: string,
) {
  const [target, event] = spy.mock.calls.at(-1) ?? [];
  expect(event === "focus" && target === nativePublicHost(screen.getByTestId(id))).toBe(true);
}

async function press(id: string) {
  await fireEvent.press(screen.getByTestId(id));
}

async function escape() {
  await nativeBubble(screen.getByTestId("floating"), "onKeyDown", {
    key: "Escape",
    nativeEvent: { key: "Escape" },
  });
}

describe("FloatingFocusManager", () => {
  describe("JSDOM-only coverage", () => {
    describe("prop: initialFocus", () => {
      it("ref", async () => {
        const requests = observeFocusRequests();
        await render(<FocusApp initialFocus="second" />);
        expect(requests).not.toHaveBeenCalled();
        await press("reference");
        await waitFor(() => expectFocusRequest(requests, "two"));
        expect(requests).toHaveBeenCalledTimes(1);
      });
    });

    describe("prop: returnFocus", () => {
      it("when true", async () => {
        const requests = observeFocusRequests();
        const { rerender } = await render(<FocusApp initialFocus="first" />);
        await press("reference");
        await waitFor(() => expectFocusRequest(requests, "one"));
        const retained = nativePublicHost(screen.getByTestId("two"));
        await act(() => retained.focus());
        requests.mockClear();
        await rerender(<FocusApp initialFocus="first" returnFocus={false} />);
        expect(requests).not.toHaveBeenCalled();
        await press("close");
        expect(requests).not.toHaveBeenCalled();
        await rerender(<FocusApp initialFocus="first" returnFocus />);
        await press("reference");
        await waitFor(() => expectFocusRequest(requests, "one"));
        await press("close");
        await waitFor(() => expectFocusRequest(requests, "reference"));
      });

      it("when false", async () => {
        const requests = observeFocusRequests();
        await render(<FocusApp initialFocus="first" returnFocus={false} />);
        await press("reference");
        await waitFor(() => expectFocusRequest(requests, "one"));
        requests.mockClear();
        await press("close");
        expect(screen.queryByTestId("floating")).toBeNull();
        expect(requests).not.toHaveBeenCalled();
      });

      it("ref", async () => {
        const requests = observeFocusRequests();
        await render(<FocusApp initialFocus="first" returnFocus="other" />);
        await press("reference");
        await waitFor(() => expectFocusRequest(requests, "one"));
        requests.mockClear();
        await press("close");
        await waitFor(() => expectFocusRequest(requests, "other"));
        expect(requests).toHaveBeenCalledTimes(1);
      });

      it("always returns to the reference for nested elements", async () => {
        const requests = observeFocusRequests();
        await renderUnderPortalHost(
          <>
            <View testID="outside" />
            <Dialog.Root modal={false}>
              <Dialog.Trigger testID="open-dialog">Open outer</Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Popup testID="outer" initialFocus finalFocus>
                  <Dialog.Root modal={false}>
                    <Dialog.Trigger testID="open-nested-dialog">Open inner</Dialog.Trigger>
                    <Dialog.Portal>
                      <Dialog.Popup testID="inner" initialFocus finalFocus>
                        Inner
                      </Dialog.Popup>
                    </Dialog.Portal>
                  </Dialog.Root>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </>,
        );
        await press("open-dialog");
        await waitFor(() => expectFocusRequest(requests, "outer"));
        await press("open-nested-dialog");
        await waitFor(() => expectFocusRequest(requests, "inner"));
        const outside = screen.getByTestId("outside");
        await nativeOutsidePress(outside);
        expect(screen.queryByTestId("inner")).toBeNull();
        expect(screen.getByTestId("outer")).toBeVisible();
        await waitFor(() => expectFocusRequest(requests, "open-nested-dialog"));
        await nativeOutsidePress(outside);
        expect(screen.queryByTestId("outer")).toBeNull();
        await waitFor(() => expectFocusRequest(requests, "open-dialog"));
      });

      it("does not return focus while open when the reference changes", async () => {
        const requests = observeFocusRequests();
        const { rerender } = await render(<FocusApp initialFocus="first" />);
        await press("reference");
        await waitFor(() => expectFocusRequest(requests, "one"));
        requests.mockClear();
        await rerender(<FocusApp secondAnchor initialFocus="first" />);
        expect(screen.getByTestId("one")).toBeVisible();
        expect(requests).not.toHaveBeenCalled();
        await press("close");
        await waitFor(() => expectFocusRequest(requests, "second-anchor"));
        expect(requests).toHaveBeenCalledTimes(1);
      });
    });

    describe("prop: disabled", () => {
      it("true -> false", async () => {
        const requests = observeFocusRequests();
        const { rerender } = await render(<FocusApp disabled />);
        await press("reference");
        await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));
        expect(screen.getByTestId("floating")).toBeVisible();
        expect(requests).not.toHaveBeenCalled();
        await rerender(<FocusApp disabled={false} />);
        await waitFor(() => expectFocusRequest(requests, "floating"));
      });

      it("when false", async () => {
        const requests = observeFocusRequests();
        await render(<FocusApp disabled={false} />);
        await press("reference");
        await waitFor(() => expectFocusRequest(requests, "floating"));
      });

      it("supports keepMounted behavior", async () => {
        const requests = observeFocusRequests();
        await render(<FocusApp initialFocus="first" />);
        const floating = nativePublicHost(
          screen.getByTestId("floating", { includeHiddenElements: true }),
        );
        await press("reference");
        await waitFor(() => expectFocusRequest(requests, "one"));
        await escape();
        await waitFor(() => expectFocusRequest(requests, "reference"));
        expect(
          nativePublicHost(screen.getByTestId("floating", { includeHiddenElements: true })),
        ).toBe(floating);
        expect(screen.queryByTestId("floating")).toBeNull();
        await press("reference");
        await waitFor(() => expectFocusRequest(requests, "one"));
        expect(nativePublicHost(screen.getByTestId("floating"))).toBe(floating);
      });

      it("treats a returnFocus resolver returning true as explicit", async () => {
        const requests = observeFocusRequests();
        const choose = jest.fn(() => true);
        await render(<FocusApp initialFocus="first" returnFocus={choose} />);
        await press("reference");
        await waitFor(() => expectFocusRequest(requests, "one"));
        expect(choose).not.toHaveBeenCalled();
        await press("other");
        await waitFor(() => expectFocusRequest(requests, "reference"));
        expect(choose).toHaveBeenCalledTimes(1);
      });

      it("resets close modality between keep-mounted open sessions", async () => {
        const requests = observeFocusRequests();
        const choose = jest.fn(() => true);
        await render(<FocusApp initialFocus="first" returnFocus={choose} />);
        await press("reference");
        await waitFor(() => expectFocusRequest(requests, "one"));
        await escape();
        await waitFor(() => expectFocusRequest(requests, "reference"));
        await press("reference");
        await waitFor(() => expectFocusRequest(requests, "one"));
        await press("other");
        await waitFor(() => expectFocusRequest(requests, "reference"));
        await press("reference");
        await waitFor(() => expectFocusRequest(requests, "one"));
        await escape();
        await waitFor(() => expectFocusRequest(requests, "reference"));
        expect(choose.mock.calls).toEqual([["keyboard"], ["touch"], ["keyboard"]]);
      });
    });
  });

  describe("JSDOM-only coverage: combobox, focus return, hover and tabIndex scenarios", () => {
    it("returns focus to last connected element", async () => {
      const requests = observeFocusRequests();
      function App() {
        const [drawerOpen, setDrawerOpen] = React.useState(false);
        const action = React.useRef<React.ComponentRef<typeof Drawer.Close>>(null);
        const sourceAction = React.useRef<React.ComponentRef<typeof Popover.Close>>(null);
        return (
          <>
            <Popover.Root>
              <Popover.Trigger testID="parent-reference">Open parent</Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner testID="parent-floating-positioner">
                  <Popover.Popup testID="parent-floating" initialFocus={sourceAction}>
                    <Popover.Close
                      testID="parent-floating-reference"
                      ref={sourceAction}
                      onPress={() => setDrawerOpen(true)}
                    >
                      Open Drawer
                    </Popover.Close>
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
            <Drawer.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup testID="child-popup" initialFocus={action}>
                    <Drawer.Close ref={action} testID="child-reference">
                      Close Drawer
                    </Drawer.Close>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.Root>
          </>
        );
      }
      await renderUnderPortalHost(<App />);
      await press("parent-reference");
      await placeNestedFixturePopover("Open parent", "parent-floating");
      await waitFor(() => expectFocusRequest(requests, "parent-floating-reference"));
      const opener = screen.getByTestId("parent-floating-reference");
      const trigger = nativePublicHost(screen.getByTestId("parent-reference"));
      const source = nativePublicHost(opener);
      await nativeBubble(opener, "onFocusCapture", { nativeEvent: {} });
      await nativeBubble(opener, "onFocus", { nativeEvent: {} });
      await press("parent-floating-reference");
      expect(screen.queryByTestId("parent-floating")).toBeNull();
      await waitFor(() => expectFocusRequest(requests, "child-reference"));
      await flushOverlayCloseFocus();
      expectFocusRequest(requests, "child-reference");

      requests.mockClear();
      const escape = await nativeBubble(screen.getByTestId("child-reference"), "onKeyDown", {
        key: "Escape",
        nativeEvent: { key: "Escape" },
      });
      expect(escape.defaultPrevented).toBe(true);
      await waitFor(() => expect(screen.queryByTestId("child-popup")).toBeNull());
      await waitFor(() => expectFocusRequest(requests, "parent-reference"));
      expect(requests.mock.calls.some(([target]) => target === source)).toBe(false);
      expect(requests.mock.calls.filter(([target]) => target === trigger)).toHaveLength(1);
    });
  });
});

describe("native floating focus routes", () => {
  it("resolves initial focus with the current open interaction", async () => {
    const requests = observeFocusRequests();
    const choose = jest.fn((type: Interaction) => type === "keyboard");
    const { rerender } = await render(<FocusApp initialFocus={choose} openType="touch" />);
    await press("reference");
    await waitFor(() => expect(choose).toHaveBeenCalledWith("touch"));
    expect(requests).not.toHaveBeenCalled();
    await press("close");
    requests.mockClear();
    await rerender(<FocusApp initialFocus={choose} openType="keyboard" />);
    await press("reference");
    await waitFor(() => expectFocusRequest(requests, "floating"));
    expect(choose.mock.calls).toEqual([["touch"], ["keyboard"]]);
  });
});
