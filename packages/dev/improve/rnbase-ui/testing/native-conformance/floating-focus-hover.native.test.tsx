import * as React from "react";
import { Popover } from "@rnbase-ui/react/popover";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Pressable, Text, View, type ViewProps } from "react-native";
import type { FocusOption, Host, OnChange } from "#popup-focus-dismiss-fixture";
import {
  deliverAcceptedNativeFocus,
  flushOverlayCloseFocus,
  measureNestedFixtureAnchor,
  nativeBubble,
  nativePublicHost,
  renderUnderPortalHost,
} from "#overlay-fixture";
import {
  FloatingFocusManager,
  deliverFocus,
  expectRequests,
  observeFocusRequests,
  privateNative,
  useDismiss,
  useFloatingRootStore,
  useNativeOverlayFocusOwner,
  type FocusStore,
  type MountedNode,
} from "#floating-focus-replay-fixture";

type HoverProps = Pick<ViewProps, "onPointerEnter" | "onPointerLeave">;
const { useHoverTriggerInteraction } = privateNative<{
  useHoverTriggerInteraction: (
    store: FocusStore,
    props: { triggerElementRef: React.RefObject<Host | null> },
  ) => HoverProps;
}>("utils/popups/interactions/useHoverTriggerInteraction.native.js");
const { useHoverPopupInteraction } = privateNative<{
  useHoverPopupInteraction: (store: FocusStore) => HoverProps;
}>("utils/popups/interactions/useHoverPopupInteraction.native.js");
const { useFocus } = privateNative<{
  useFocus: (store: FocusStore) => { reference: Pick<ViewProps, "onFocus" | "onBlur"> };
}>("utils/popups/interactions/useFocus.native.js");

function Navigation({
  onOpenChange,
  returnFocus,
}: {
  onOpenChange?: OnChange;
  returnFocus?: FocusOption;
}) {
  const [open, setOpen] = React.useState(false);
  const trigger = React.useRef<Host>(null);
  const store = useFloatingRootStore({
    open,
    onOpenChange(next, details) {
      onOpenChange?.(next, details);
      setOpen(next);
    },
  });
  const hover = useHoverTriggerInteraction(store, { triggerElementRef: trigger });
  const popupHover = useHoverPopupInteraction(store);
  const focus = useFocus(store);
  const dismiss = useDismiss(store);
  const anchor = React.useCallback(
    (host: Host | null) => {
      trigger.current = host;
      store.update({ anchorElement: host });
    },
    [store],
  );
  const popup = React.useCallback(
    (host: Host | null) => store.update({ positionerElement: host }),
    [store],
  );

  return (
    <>
      <Pressable
        testID="product"
        ref={anchor}
        accessibilityRole="link"
        {...hover}
        {...focus.reference}
      >
        <Text>Product</Text>
      </Pressable>
      <FloatingFocusManager
        store={store}
        modal={false}
        initialFocus={false}
        returnFocus={returnFocus}
      >
        {open && (
          <View testID="subnavigation" ref={popup} {...popupHover} {...dismiss.floating}>
            <Pressable testID="close" onPress={() => setOpen(false)}>
              <Text>Close</Text>
            </Pressable>
            <Pressable testID="link" accessibilityRole="link">
              <Text>Link 1</Text>
            </Pressable>
          </View>
        )}
      </FloatingFocusManager>
    </>
  );
}

function HoverSurface({
  onFocus,
  onOpenChange,
  returnFocus,
}: {
  onFocus: NonNullable<ViewProps["onFocus"]>;
  onOpenChange: OnChange;
  returnFocus?: true;
}) {
  const [open, setOpen] = React.useState(false);
  const reference = React.useRef<Host>(null);
  const store = useFloatingRootStore({
    open,
    onOpenChange(next, details) {
      onOpenChange(next, details);
      setOpen(next);
    },
  });
  useNativeOverlayFocusOwner(store, open);
  const trigger = useHoverTriggerInteraction(store, { triggerElementRef: reference });
  const popup = useHoverPopupInteraction(store);
  const anchor = React.useCallback(
    (host: Host | null) => {
      reference.current = host;
      store.update({ anchorElement: host });
    },
    [store],
  );
  const floating = React.useCallback(
    (host: Host | null) => store.update({ positionerElement: host }),
    [store],
  );
  return (
    <>
      <Pressable testID="reference" ref={anchor} {...trigger} onFocus={onFocus}>
        <Text>Reference</Text>
      </Pressable>
      {open && (
        <FloatingFocusManager store={store} returnFocus={returnFocus}>
          <View testID="floating" ref={floating} {...popup} onFocus={onFocus} />
        </FloatingFocusManager>
      )}
    </>
  );
}

const node = (id: string) => screen.getByTestId(id);

async function hover(target: MountedNode, entering: boolean, includeType = true) {
  const nativeEvent = {
    ...(includeType && { type: entering ? "pointerenter" : "pointerleave" }),
    pointerType: "mouse",
    pageX: 20,
    pageY: 20,
  };
  await nativeBubble(target, entering ? "onPointerEnter" : "onPointerLeave", { nativeEvent });
  return nativeEvent;
}

async function escape() {
  const nativeEvent = { type: "keydown", key: "Escape" };
  await nativeBubble(node("subnavigation"), "onKeyDown", { key: "Escape", nativeEvent });
  return nativeEvent;
}

async function moveFocusOnHover(returnFocus?: true) {
  const changes = jest.fn();
  const focused = jest.fn();
  const requests = observeFocusRequests();
  await renderUnderPortalHost(
    <HoverSurface onFocus={focused} onOpenChange={changes} returnFocus={returnFocus} />,
  );
  const reference = node("reference");
  await act(() => nativePublicHost(reference).focus());
  await deliverAcceptedNativeFocus(reference);
  const enter = await hover(reference, true);
  const floating = node("floating");
  const floatingHost = nativePublicHost(floating);
  await waitFor(() => expectRequests(requests, "floating"));
  await deliverAcceptedNativeFocus(floating);
  const leave = await hover(floating, false);
  await waitFor(() => expect(screen.queryByTestId("floating")).toBeNull());
  await flushOverlayCloseFocus();
  expect(changes).toHaveBeenCalledTimes(2);
  expect(changes.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
    [true, "trigger-hover"],
    [false, "trigger-hover"],
  ]);
  expect(changes.mock.calls[0]?.[1].event).toBe(enter);
  expect(changes.mock.calls[1]?.[1].event).toBe(leave);
  expect(node("reference")).toBe(reference);
  expect(focused).toHaveBeenCalledTimes(2);
  expect(focused.mock.calls[0]?.[0].target === nativePublicHost(reference)).toBe(true);
  expect(focused.mock.calls[1]?.[0].target === floatingHost).toBe(true);
  expect(requests).toHaveBeenCalledTimes(returnFocus ? 2 : 1);
  expect(requests.mock.calls[0]?.[0] === floatingHost).toBe(true);
  if (returnFocus) expect(requests.mock.calls[1]?.[0] === nativePublicHost(reference)).toBe(true);
}

describe("FloatingFocusManager", () => {
  describe("JSDOM-only coverage: combobox, focus return, hover and tabIndex scenarios", () => {
    it("focus does not return to reference when floating element is triggered by hover", () =>
      moveFocusOnHover());
  });
  describe("JSDOM-only coverage", () => {
    describe("Navigation", () => {
      it("does not focus reference when hovering it", async () => {
        const requests = observeFocusRequests();
        await render(<Navigation />);
        await hover(node("product"), true);
        expect(node("subnavigation")).toBeVisible();
        expectRequests(requests);
        await hover(node("product"), false);
        await waitFor(() => expect(screen.queryByTestId("subnavigation")).toBeNull());
        expect(
          requests.mock.calls.some(([host]) => host === nativePublicHost(node("product"))),
        ).toBe(false);
      });

      it("returns focus to reference when floating element was opened by hover but is closed by esc key", async () => {
        const changed = jest.fn();
        const requests = observeFocusRequests();
        await render(<Navigation onOpenChange={changed} />);
        const opening = await hover(node("product"), true);
        expect(changed.mock.lastCall?.[1].event).toBe(opening);
        expectRequests(requests);
        const closing = await escape();
        expect(changed.mock.lastCall?.[1].event).toBe(closing);
        expect(changed.mock.lastCall?.[1].reason).toBe("escape-key");
        await waitFor(() => expectRequests(requests, "product"));
      });

      it("returns focus to reference when floating element was opened by hover but is closed by an explicit close button", async () => {
        const requests = observeFocusRequests();
        await render(<Navigation />);
        await hover(node("product"), true);
        await nativeBubble(node("subnavigation"), "onKeyDown", {
          key: "Tab",
          nativeEvent: { key: "Tab" },
        });
        await deliverFocus(node("close"));
        expectRequests(requests);
        await fireEvent.press(node("close"), { nativeEvent: { type: "press", detail: 0 } });
        await waitFor(() => expectRequests(requests, "product"));
      });

      it("does not re-open after closing via escape key", async () => {
        await render(<Navigation />);
        await hover(node("product"), true);
        expect(node("link")).toBeVisible();
        await escape();
        expect(screen.queryByTestId("link")).toBeNull();
        await act(async () => await new Promise((resolve) => requestAnimationFrame(resolve)));
        expect(screen.queryByTestId("link")).toBeNull();
      });

      it("closes when unhovering floating element even when focus is inside it", async () => {
        const changed = jest.fn();
        await render(<Navigation onOpenChange={changed} />);
        await hover(node("product"), true);
        await hover(node("subnavigation"), true);
        await deliverFocus(node("link"));
        const leave = await hover(node("subnavigation"), false);
        await waitFor(() => expect(screen.queryByTestId("subnavigation")).toBeNull());
        expect(changed.mock.lastCall?.[1].event).toBe(leave);
        await hover(node("product"), true);
        await hover(node("product"), false);
        await waitFor(() => expect(screen.queryByTestId("subnavigation")).toBeNull());
      });
    });
  });
});

describe("native mouse hover focus return", () => {
  it("restores the initially focused reference after hover with an explicit return option", () =>
    moveFocusOnHover(true));

  it("keeps pointer hover from stealing focus in a public Popover", async () => {
    const changes = jest.fn();
    const focused = jest.fn();
    const requests = observeFocusRequests();
    await renderUnderPortalHost(
      <Popover.Root modal onOpenChange={changes}>
        <Popover.Trigger
          testID="hover-trigger"
          openOnHover
          delay={0}
          closeDelay={0}
          onFocus={focused}
        >
          Hover
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner testID="hover-positioner">
            <Popover.Popup testID="hover-popup" />
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>,
    );
    const trigger = node("hover-trigger");
    measureNestedFixtureAnchor(trigger);
    await deliverAcceptedNativeFocus(trigger);
    const enter = await hover(trigger, true);
    await fireEvent.layout(await screen.findByTestId("hover-positioner"), {
      x: 0,
      y: 0,
      width: 120,
      height: 64,
    });
    const popup = await screen.findByTestId("hover-popup");
    await flushOverlayCloseFocus();
    expectRequests(requests);
    const leave = await hover(popup, false);
    await waitFor(() => expect(screen.queryByTestId("hover-popup")).toBeNull());
    await flushOverlayCloseFocus();
    expect(changes.mock.calls.map(([open, details]) => [open, details.event])).toEqual([
      [true, enter],
      [false, leave],
    ]);
    expect(focused).toHaveBeenCalledTimes(1);
    expect(focused.mock.lastCall?.[0].target === nativePublicHost(trigger)).toBe(true);
    expectRequests(requests);
  });
  it("uses the mouse pointer payload when native omits the event type", async () => {
    const requests = observeFocusRequests();
    const changed = jest.fn();
    await render(<Navigation onOpenChange={changed} />);
    await hover(node("product"), true, false);
    const leave = await hover(node("product"), false, false);
    await waitFor(() => expect(screen.queryByTestId("subnavigation")).toBeNull());
    expect(changed.mock.lastCall?.[1].event).toBe(leave);
    expectRequests(requests);
  });

  it("honors an explicit focus resolver after a mouse leave", async () => {
    const requests = observeFocusRequests();
    const finalFocus = jest.fn(() => true);
    await render(<Navigation returnFocus={finalFocus} />);
    await hover(node("product"), true);
    await hover(node("product"), false);
    await waitFor(() => expectRequests(requests, "product"));
    expect(finalFocus).toHaveBeenCalledTimes(1);
  });
});
