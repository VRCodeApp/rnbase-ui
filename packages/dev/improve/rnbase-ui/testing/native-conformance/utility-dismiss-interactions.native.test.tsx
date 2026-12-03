import * as React from "react";
import { Dialog } from "@rnbase-ui/react/dialog";
import { PortalHost } from "@rnbase-ui/react/host";
import { Popover } from "@rnbase-ui/react/popover";
import { Tooltip } from "@rnbase-ui/react/tooltip";
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { Pressable, Text, View, type GestureResponderEvent } from "react-native";
import {
  flushOverlayCloseFocus,
  measureNestedFixtureAnchor,
  nativeBubble,
  nativeOutsidePress,
  nativePointer,
  nativePublicHost,
} from "#overlay-fixture";
import { FloatingPortal, type HostHandle } from "#private-floating-portal";
import {
  FloatingFocusManager,
  NativeOverlayContext,
  useDismiss,
  useFloatingRootStore,
  type DismissOptions,
  type OnChange,
} from "#popup-focus-dismiss-fixture";

type Node = ReturnType<typeof screen.getByTestId>;
type FloatingStore = ReturnType<typeof useFloatingRootStore>;

const OwnedPortal = FloatingPortal as React.ComponentType<
  React.ComponentProps<typeof FloatingPortal> & { store: FloatingStore }
>;

afterEach(flushOverlayCloseFocus);

function contact(origin: Node, x = 0, tag = nativePublicHost(origin)._nativeTag) {
  const first = {
    identifier: 1,
    target: tag,
    pageX: x,
    pageY: 20,
    timestamp: 1,
  };
  return {
    start: () =>
      nativeBubble(origin, "onTouchStart", {
        nativeEvent: { ...first, touches: [first], changedTouches: [first] },
      }),
    async send(
      target: Node,
      phase: "move" | "end" | "cancel",
      distance = 0,
      endTag = nativePublicHost(target)._nativeTag,
    ) {
      const current = {
        ...first,
        target: endTag,
        pageX: x + distance,
        timestamp: 65,
      };
      const handler =
        phase === "move" ? "onTouchMove" : phase === "end" ? "onTouchEnd" : "onTouchCancel";
      return nativeBubble(target, handler, {
        nativeEvent: {
          ...current,
          touches: phase === "move" ? [current] : [],
          changedTouches: [current],
        },
      });
    },
  };
}

function Owner({ store, options }: { store: FloatingStore; options?: DismissOptions }) {
  const dismiss = useDismiss(store, options);
  return <View testID="interaction-owner" {...dismiss.floating} />;
}

function PrivatePopup({
  id = "popup",
  options,
  onOpenChange,
  attached = true,
  focusModal = null,
  children,
}: {
  id?: string;
  options?: DismissOptions;
  onOpenChange?: OnChange;
  attached?: boolean;
  focusModal?: boolean | null;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(true);
  const store = useFloatingRootStore({
    open,
    onOpenChange(next, details) {
      onOpenChange?.(next, details);
      if (!details.isCanceled) setOpen(next);
    },
  });
  const content = (
    <View testID={id}>
      <NativeOverlayContext.Provider value={{ store, insideModal: false }}>
        {children}
      </NativeOverlayContext.Provider>
    </View>
  );
  return (
    open && (
      <>
        {attached && <Owner store={store} options={options} />}
        <OwnedPortal store={store}>
          {focusModal === null ? (
            content
          ) : (
            <FloatingFocusManager store={store} modal={focusModal} initialFocus={false}>
              {content}
            </FloatingFocusManager>
          )}
        </OwnedPortal>
      </>
    )
  );
}

async function outsideTapCloses(onChange: jest.Mock, id = "outside") {
  await nativeOutsidePress(screen.getByTestId(id));
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenCalledWith(
    false,
    expect.objectContaining({ reason: "outside-press" }),
  );
  expect(screen.queryByTestId("popup")).toBeNull();
}

function ControlledFirstContact({
  openOnStart = false,
  onOpenChange,
  defaultOpen = false,
}: {
  openOnStart?: boolean;
  onOpenChange: NonNullable<Dialog.Root.Props["onOpenChange"]>;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = React.useState(defaultOpen);
  return (
    <PortalHost>
      <View testID="opener" onTouchStart={openOnStart ? () => setOpen(true) : undefined} />
      <Pressable testID="open" onPress={() => setOpen(true)}>
        <Text>Open</Text>
      </Pressable>
      <View testID="outside" />
      <Dialog.Root
        open={open}
        modal={false}
        onOpenChange={(next, details) => {
          onOpenChange(next, details);
          setOpen(next);
        }}
      >
        <Dialog.Portal>
          <Dialog.Popup testID="popup">Dialog</Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </PortalHost>
  );
}

function ScrubberPopup({ onOpenChange }: { onOpenChange: Popover.Root.Props["onOpenChange"] }) {
  return (
    <PortalHost>
      <View testID="outside" />
      <Popover.Root defaultOpen modal={false} onOpenChange={onOpenChange}>
        <Popover.Trigger testID="anchor">Trigger</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner testID="positioner">
            <Popover.Popup testID="popup">
              <View testID="scrubber" onTouchStart={(event) => event.preventDefault()} />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </PortalHost>
  );
}

async function renderScrubber(onChange: jest.Mock) {
  await render(<ScrubberPopup onOpenChange={onChange} />);
  measureNestedFixtureAnchor(screen.getByTestId("anchor"));
  await fireEvent.layout(screen.getByTestId("positioner"), { x: 0, y: 0, width: 160, height: 64 });
  expect(screen.getByTestId("popup")).toBeVisible();
  return contact(screen.getByTestId("scrubber"));
}

describe("useDismiss", () => {
  describe("default options", () => {
    it.each([false, true])(
      "clears the inside marker when the interaction owner unmounts (strict: %s)",
      async (strict) => {
        const onChange = jest.fn();
        function App({ attached, outsidePress }: { attached: boolean; outsidePress: boolean }) {
          const element = (
            <PortalHost>
              <View testID="outside" />
              <PrivatePopup
                attached={attached}
                options={{ outsidePress }}
                onOpenChange={onChange}
              />
            </PortalHost>
          );
          return strict ? <React.StrictMode>{element}</React.StrictMode> : element;
        }
        const { rerender } = await render(<App attached outsidePress={false} />);
        await nativeOutsidePress(screen.getByTestId("popup"));
        expect(screen.getByTestId("popup")).toBeVisible();
        await rerender(<App attached={false} outsidePress />);
        expect(screen.queryByTestId("interaction-owner")).toBeNull();
        await nativeOutsidePress(screen.getByTestId("outside"));
        expect(onChange).not.toHaveBeenCalled();
        await rerender(<App attached outsidePress />);
        await outsideTapCloses(onChange);
      },
    );

    it("outsidePress not ignored for nested floating elements", async () => {
      for (const [outer, inner] of [
        [true, true],
        [true, false],
        [false, true],
        [true, null],
      ] as const) {
        const onParentChange = jest.fn();
        const onChildChange = jest.fn();
        const result = await render(
          <PortalHost>
            <PrivatePopup id="parent" onOpenChange={onParentChange} focusModal={outer}>
              <View testID="parent-inside" />
              <PrivatePopup id="child" onOpenChange={onChildChange} focusModal={inner} />
            </PrivatePopup>
          </PortalHost>,
        );
        await nativeOutsidePress(screen.getByTestId("child"));
        expect(screen.getByTestId("parent")).toBeVisible();
        expect(screen.getByTestId("child")).toBeVisible();
        expect(onParentChange).not.toHaveBeenCalled();
        expect(onChildChange).not.toHaveBeenCalled();
        await nativeOutsidePress(screen.getByTestId("parent-inside"));
        expect(screen.queryByTestId("child")).toBeNull();
        expect(screen.getByTestId("parent")).toBeVisible();
        expect(onParentChange).not.toHaveBeenCalled();
        expect(onChildChange).toHaveBeenCalledTimes(1);
        expect(onChildChange).toHaveBeenCalledWith(
          false,
          expect.objectContaining({ reason: "outside-press" }),
        );
        await result.unmount();
      }
    });
  });

  describe("outsidePressEvent: intentional", () => {
    it("an outside click stopped before its target does not close on a later click inside", async () => {
      const onChange = jest.fn();
      const stop = jest.fn((event: GestureResponderEvent) => event.stopPropagation());
      await render(
        <PortalHost>
          <View testID="stops-release" onTouchEnd={stop} />
          <View testID="outside" />
          <PrivatePopup onOpenChange={onChange} />
        </PortalHost>,
      );
      const outside = screen.getByTestId("stops-release");
      const stopped = contact(outside);
      await stopped.start();
      await stopped.send(outside, "end", 6);
      expect(stop).toHaveBeenCalledTimes(1);
      expect(onChange).not.toHaveBeenCalled();
      await nativeOutsidePress(screen.getByTestId("popup"));
      expect(onChange).not.toHaveBeenCalled();
      expect(screen.getByTestId("popup")).toBeVisible();
      await outsideTapCloses(onChange);
    });

    it("inside click after drag does not cause immediate close on first outside click", async () => {
      const onChange = jest.fn();
      await render(
        <PortalHost>
          <View testID="outside" />
          <PrivatePopup onOpenChange={onChange} />
        </PortalHost>,
      );
      const outside = screen.getByTestId("outside");
      const popup = screen.getByTestId("popup");
      const drag = contact(popup);
      await drag.start();
      await drag.send(outside, "move", 24);
      await drag.send(outside, "end", 6);
      await nativeOutsidePress(popup);
      await drag.send(outside, "end", 6);
      expect(onChange).not.toHaveBeenCalled();
      expect(screen.getByTestId("popup")).toBeVisible();
      await outsideTapCloses(onChange);
    });

    it("mouse click whose press started before open does not close", async () => {
      const onChange = jest.fn();
      await render(<ControlledFirstContact onOpenChange={onChange} />);
      const outside = screen.getByTestId("outside");
      const beforeOpen = contact(outside);
      await beforeOpen.start();
      await fireEvent.press(screen.getByTestId("open"));
      expect(screen.getByTestId("popup")).toBeVisible();
      await beforeOpen.send(outside, "end", 6);
      expect(onChange).not.toHaveBeenCalled();
      expect(screen.getByTestId("popup")).toBeVisible();
      await outsideTapCloses(onChange);
    });

    it("compatibility events whose pointerdown opened the floating element do not count as a new press", async () => {
      const onChange = jest.fn();
      await render(<ControlledFirstContact openOnStart onOpenChange={onChange} />);
      const opening = contact(screen.getByTestId("opener"));
      await opening.start();
      expect(screen.getByTestId("popup")).toBeVisible();
      await opening.send(screen.getByTestId("outside"), "end", 6);
      expect(onChange).not.toHaveBeenCalled();
      expect(screen.getByTestId("popup")).toBeVisible();
      await outsideTapCloses(onChange);
    });

    it("press seen in a previous open session does not leak into a reopen", async () => {
      const onChange = jest.fn();
      await render(<ControlledFirstContact defaultOpen onOpenChange={onChange} />);
      const outside = screen.getByTestId("outside");
      const old = contact(outside);
      await old.start();
      await old.send(outside, "end", 6);
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: "outside-press" }),
      );
      expect(screen.queryByTestId("popup")).toBeNull();
      await fireEvent.press(screen.getByTestId("open"));
      expect(screen.getByTestId("popup")).toBeVisible();
      onChange.mockClear();
      await old.send(outside, "end", 6);
      expect(onChange).not.toHaveBeenCalled();
      expect(screen.getByTestId("popup")).toBeVisible();
      await outsideTapCloses(onChange);
    });

    it("press survives listener re-attachment while open", async () => {
      const onChange = jest.fn();
      function App({ escapeKey }: { escapeKey: boolean }) {
        return (
          <PortalHost>
            <View testID="outside" />
            <PrivatePopup options={{ escapeKey }} onOpenChange={onChange} />
          </PortalHost>
        );
      }
      const { rerender } = await render(<App escapeKey />);
      const outside = screen.getByTestId("outside");
      const pending = contact(outside);
      await pending.start();
      await rerender(<App escapeKey={false} />);
      const escape = await nativeBubble(screen.getByTestId("interaction-owner"), "onKeyDown", {
        nativeEvent: { key: "Escape" },
      });
      expect(escape.defaultPrevented).toBe(false);
      expect(onChange).not.toHaveBeenCalled();
      await pending.send(outside, "end", 6);
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith(
        false,
        expect.objectContaining({ reason: "outside-press" }),
      );
      expect(screen.queryByTestId("popup")).toBeNull();
    });

    it("drag ending on outsidePress-ignored target does not consume next outside click", async () => {
      const onChange = jest.fn();
      const ignoredTag = 42;
      const guard = jest.fn((event: Event) => Number(event.target) !== ignoredTag);
      await render(
        <PortalHost>
          <View testID="outside" />
          <View testID="ignored" />
          <PrivatePopup options={{ outsidePress: guard }} onOpenChange={onChange} />
        </PortalHost>,
      );
      const ignored = screen.getByTestId("ignored");
      const drag = contact(screen.getByTestId("popup"));
      await drag.start();
      await drag.send(ignored, "move", 24);
      await drag.send(ignored, "end", 6, ignoredTag);
      expect(onChange).not.toHaveBeenCalled();
      expect(screen.getByTestId("popup")).toBeVisible();
      const ignoredPress = contact(ignored, 0, ignoredTag);
      await ignoredPress.start();
      await ignoredPress.send(ignored, "end", 6, ignoredTag);
      expect(guard).toHaveBeenCalledWith(expect.objectContaining({ target: ignoredTag }));
      expect(guard).toHaveReturnedWith(false);
      expect(onChange).not.toHaveBeenCalled();
      await outsideTapCloses(onChange);
      expect(guard).toHaveLastReturnedWith(true);
    });

    it("press start prevented inside does not require double outside click", async () => {
      const onChange = jest.fn();
      const prevented = await renderScrubber(onChange);
      const outside = screen.getByTestId("outside");
      expect((await prevented.start()).defaultPrevented).toBe(true);
      await prevented.send(outside, "end", 6);
      expect(onChange).not.toHaveBeenCalled();
      expect(screen.getByTestId("popup")).toBeVisible();
      await outsideTapCloses(onChange);
    });

    it("pointercancel after prevented press start suppresses immediate outside click", async () => {
      const onChange = jest.fn();
      const prevented = await renderScrubber(onChange);
      const outside = screen.getByTestId("outside");
      expect((await prevented.start()).defaultPrevented).toBe(true);
      await prevented.send(outside, "cancel");
      await prevented.send(outside, "end");
      expect(onChange).not.toHaveBeenCalled();
      expect(screen.getByTestId("popup")).toBeVisible();
      await outsideTapCloses(onChange);
    });
  });

  it("nested floating elements with different portal containers", async () => {
    const host = React.createRef<HostHandle>();
    await render(
      <PortalHost testID="outer-host">
        <PortalHost ref={host} testID="inner-host">
          <View testID="inner-outside" />
        </PortalHost>
        <Dialog.Root modal={false}>
          <Dialog.Trigger testID="open-outer">Open 1</Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Popup testID="outer-popup">
              <Dialog.Root modal={false}>
                <Dialog.Trigger testID="open-inner">Open 2</Dialog.Trigger>
                <Dialog.Portal container={host}>
                  <Dialog.Popup testID="inner-popup">Nested</Dialog.Popup>
                </Dialog.Portal>
              </Dialog.Root>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </PortalHost>,
    );
    await fireEvent.press(screen.getByTestId("open-outer"));
    expect(screen.getByTestId("open-inner")).toBeVisible();
    await nativeOutsidePress(screen.getByTestId("open-inner"));
    expect(screen.getByTestId("open-outer")).toBeVisible();
    expect(screen.getByTestId("open-inner")).toBeVisible();
    expect(within(screen.getByTestId("inner-host")).getByText("Nested")).toBeVisible();
    expect(within(screen.getByTestId("outer-popup")).queryByText("Nested")).toBeNull();
    await nativeOutsidePress(screen.getByTestId("inner-outside"));
    expect(screen.queryByTestId("inner-popup")).toBeNull();
    expect(screen.getByTestId("outer-popup")).toBeVisible();
  });
});

describe("press ownership across independent non-modal layers", () => {
  describe.each([
    { name: "later-opened", targetIsLater: true, expectedCloses: 0 },
    { name: "earlier-opened", targetIsLater: false, expectedCloses: 1 },
  ])("$name layer", ({ targetIsLater, expectedCloses }) => {
    it.each([
      { name: "sloppy touchend", distance: 6, via: "end" },
      { name: "sloppy touchmove", distance: 12, via: "move" },
    ])("$name respects opening order", async ({ distance, via }) => {
      const onOlderOpenChange = jest.fn();
      const onTargetOpenChange = jest.fn();
      function App({ bothOpen }: { bothOpen: boolean }) {
        return (
          <PortalHost>
            <Dialog.Root
              open={bothOpen || targetIsLater}
              modal={false}
              onOpenChange={onOlderOpenChange}
            >
              <Dialog.Portal>
                <Dialog.Popup testID="older">Older</Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
            <Dialog.Root
              open={bothOpen || !targetIsLater}
              modal={false}
              onOpenChange={onTargetOpenChange}
            >
              <Dialog.Portal>
                <Dialog.Popup testID="target">Press target</Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </PortalHost>
        );
      }
      const { rerender } = await render(<App bothOpen={false} />);
      await rerender(<App bothOpen />);
      expect(screen.getByTestId("older")).toBeVisible();
      const target = screen.getByTestId("target");
      expect(target).toBeVisible();
      expect(onOlderOpenChange).not.toHaveBeenCalled();
      expect(onTargetOpenChange).not.toHaveBeenCalled();

      const press = contact(target);
      await press.start();
      await press.send(target, "move", distance);
      expect(onOlderOpenChange).toHaveBeenCalledTimes(via === "move" ? expectedCloses : 0);
      if (via === "end") {
        await press.send(target, "end", distance);
      }
      expect(onOlderOpenChange).toHaveBeenCalledTimes(expectedCloses);
      expect(
        onOlderOpenChange.mock.calls.map(([open, details]) => ({ open, reason: details.reason })),
      ).toEqual(expectedCloses ? [{ open: false, reason: "outside-press" }] : []);
      expect(onTargetOpenChange).not.toHaveBeenCalled();
    });
  });
});

describe("native Tooltip reference dismissal", () => {
  it("honors the trigger pointer-down veto before accepting a primary mouse press", async () => {
    let veto = true;
    const change = jest.fn();
    await render(
      <PortalHost>
        <Tooltip.Root onOpenChange={change}>
          <Tooltip.Trigger
            closeOnClick
            delay={0}
            testID="trigger"
            onPointerDown={(event) => {
              if (veto) event.preventDefault();
            }}
          >
            Reference
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Positioner testID="positioner">
              <Tooltip.Popup testID="popup">Tooltip</Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        </Tooltip.Root>
      </PortalHost>,
    );
    const trigger = screen.getByTestId("trigger");
    measureNestedFixtureAnchor(trigger);
    await nativePointer(trigger, "pointerEnter", { pointerType: "mouse" });
    await fireEvent.layout(screen.getByTestId("positioner"), {
      x: 0,
      y: 0,
      width: 120,
      height: 48,
    });
    expect(screen.getByTestId("popup")).toBeVisible();
    change.mockClear();

    const pointer = { pointerType: "mouse", button: 0 };
    const denied = await nativeBubble(trigger, "onPointerDown", { nativeEvent: pointer });
    expect(denied.defaultPrevented).toBe(true);
    expect(change).not.toHaveBeenCalled();
    expect(screen.getByTestId("popup")).toBeVisible();
    veto = false;
    await nativeBubble(trigger, "onPointerDown", { nativeEvent: pointer });
    expect(change).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "trigger-press" }),
    );
    expect(screen.queryByTestId("popup")).toBeNull();
  });
});

describe("native touch start cancellation", () => {
  it("does not dismiss when an outside start is prevented and still accepts a fresh contact", async () => {
    const onChange = jest.fn();
    const prevent = jest.fn((event: GestureResponderEvent) => event.preventDefault());
    await render(
      <PortalHost>
        <View testID="prevented" onTouchStart={prevent} />
        <View testID="outside" />
        <Dialog.Root defaultOpen modal={false} onOpenChange={onChange}>
          <Dialog.Portal>
            <Dialog.Popup testID="popup">Popup</Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </PortalHost>,
    );
    const prevented = screen.getByTestId("prevented");
    const rejected = contact(prevented);
    expect((await rejected.start()).defaultPrevented).toBe(true);
    expect(prevent).toHaveBeenCalledTimes(1);
    await rejected.send(prevented, "end", 6);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId("popup")).toBeVisible();
    await outsideTapCloses(onChange);
  });
});
