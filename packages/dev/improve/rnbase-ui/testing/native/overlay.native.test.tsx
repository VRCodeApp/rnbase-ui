import * as React from "react";
import {
  BackHandler,
  findNodeHandle,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
  within,
} from "@testing-library/react-native";
import { AlertDialog } from "@rnbase-ui/react/alert-dialog";
import { Dialog } from "@rnbase-ui/react/dialog";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import { Drawer } from "@rnbase-ui/react/drawer";
import { PortalHost, portalContextBridge, type PortalHostHandle } from "@rnbase-ui/react/host";
import { Popover } from "@rnbase-ui/react/popover";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { Tooltip } from "@rnbase-ui/react/tooltip";
import { cancellablePressEvent, nativeKeyEvent } from "#events";

afterEach(() => jest.restoreAllMocks());

function nativeModals() {
  return screen.container.queryAll((node) => node.type === "Modal");
}

function mockNativeMeasurement(
  node: React.ComponentRef<typeof View>,
  measure: React.ComponentRef<typeof View>["measureInWindow"],
) {
  // The RN Jest preset shares its default measurement mock across every host instance.
  const receive = jest.fn(measure);
  Object.defineProperty(node, "measureInWindow", { configurable: true, value: receive });
  return receive;
}

// DialogRoot, DialogPopup, DialogPortal, AlertDialogRoot: controlled changes, close reasons,
// nested dismissal, disabled outside presses, keep-mounted content and focus callbacks.
describe("native dialog layers", () => {
  it("opens from a native press and routes the platform modal close request through cancellation", async () => {
    const trigger = React.createRef<React.ComponentRef<typeof View>>();
    const portal = React.createRef<React.ComponentRef<typeof View>>();
    const popup = React.createRef<React.ComponentRef<typeof View>>();
    const field = React.createRef<React.ComponentRef<typeof TextInput>>();
    let cancel = true;
    const onOpenChange = jest.fn((open, details: Dialog.Root.ChangeEventDetails) => {
      if (!open && cancel) {
        details.cancel();
      }
    });
    const onComplete = jest.fn();
    await render(
      <View style={{ flex: 1 }}>
        <Dialog.Root onOpenChange={onOpenChange} onOpenChangeComplete={onComplete}>
          <Dialog.Trigger ref={trigger}>Open details</Dialog.Trigger>
          <Dialog.Portal ref={portal} testID="portal" style={{ opacity: 0.9 }}>
            <Dialog.Popup ref={popup} testID="popup" initialFocus={() => field.current}>
              Details
              <TextInput ref={field} accessibilityLabel="Name" />
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </View>,
    );
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Open details" }));
    expect(onOpenChange).toHaveBeenLastCalledWith(
      true,
      expect.objectContaining({
        reason: "trigger-press",
        trigger: trigger.current,
      }),
    );
    expect(screen.getByTestId("portal")).toHaveProp("accessibilityViewIsModal", true);
    expect(onComplete).toHaveBeenCalledWith(true);
    expect(StyleSheet.flatten(screen.getByTestId("portal").props.style).opacity).toBe(0.9);
    expect(typeof popup.current?.measureInWindow).toBe("function");
    expect(typeof portal.current?.measureInWindow).toBe("function");

    expect(nativeModals()).toHaveLength(1);
    const [modal] = nativeModals();
    await act(() => modal.props.onRequestClose({ nativeEvent: {} }));
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({
        reason: "escape-key",
        isCanceled: true,
        trigger: trigger.current,
      }),
    );
    expect(screen.getByText("Details")).toBeVisible();

    cancel = false;
    await act(() => modal.props.onRequestClose({ nativeEvent: {} }));
    expect(screen.queryByTestId("popup")).toBeNull();
    expect(onComplete).toHaveBeenLastCalledWith(false);
  }, 12_000);

  it("restores the native focus target once after closing and unmounting the popup", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    try {
      const target = React.createRef<React.ComponentRef<typeof TextInput>>();
      const focus = jest.fn();
      const finalFocus = jest.fn(() => target.current);
      await render(
        <>
          <TextInput ref={target} />
          <Dialog.Root defaultOpen modal={false}>
            <Dialog.Portal>
              <Dialog.Popup finalFocus={finalFocus} testID="closing-popup">
                <Dialog.Close>Close dialog</Dialog.Close>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </>,
      );
      Object.defineProperty(target.current!, "focus", { configurable: true, value: focus });

      await fireEvent.press(screen.getByRole("button", { name: "Close dialog" }));

      expect(screen.queryByTestId("closing-popup")).toBeNull();
      expect(finalFocus).toHaveBeenCalledTimes(1);
      expect(focus).toHaveBeenCalledTimes(1);
      await act(() => jest.runOnlyPendingTimers());
      expect(focus).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("does not return focus after a batched reopen or unmount of the still-open dialog", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    try {
      const finalFocus = jest.fn(() => false as const);
      function ReopeningDialog() {
        const [open, setOpen] = React.useState(true);
        return (
          <Dialog.Root
            open={open}
            modal={false}
            onOpenChange={(next) => {
              setOpen(next);
              setOpen(true);
            }}
          >
            <Dialog.Portal>
              <Dialog.Popup finalFocus={finalFocus} testID="reopened-popup">
                <Dialog.Close>Reopen dialog</Dialog.Close>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      const { unmount } = await render(<ReopeningDialog />);
      await fireEvent.press(screen.getByRole("button", { name: "Reopen dialog" }));
      expect(screen.getByTestId("reopened-popup")).toBeVisible();
      expect(finalFocus).not.toHaveBeenCalled();

      await unmount();
      await act(() => jest.runOnlyPendingTimers());
      expect(finalFocus).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it.each([false, true])(
    "waits for modal dismissal before focusing its return field (host=%s)",
    async (hosted) => {
      jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
      try {
        const input = React.createRef<React.ComponentRef<typeof TextInput>>();
        const focus = jest.fn();
        const contents = (
          <>
            <TextInput ref={input} />
            <Dialog.Root defaultOpen>
              <Dialog.Portal>
                <Dialog.Popup finalFocus={input} testID="modal-to-dismiss">
                  <Dialog.Close>Close modal</Dialog.Close>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </>
        );
        await render(hosted ? <PortalHost>{contents}</PortalHost> : contents);
        Object.defineProperty(input.current!, "focus", { configurable: true, value: focus });
        await act(() => jest.runOnlyPendingTimers());

        await fireEvent.press(screen.getByRole("button", { name: "Close modal" }));
        expect(screen.queryByTestId("modal-to-dismiss")).toBeNull();
        expect(focus).not.toHaveBeenCalled();
        await act(() => jest.runOnlyPendingTimers());
        expect(focus).not.toHaveBeenCalled();
        await act(() => jest.runOnlyPendingTimers());
        expect(focus).toHaveBeenCalledTimes(1);
      } finally {
        jest.useRealTimers();
      }
    },
  );

  it("cancels a pending modal focus return when the root unmounts", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    try {
      const target = React.createRef<React.ComponentRef<typeof TextInput>>();
      const focus = jest.fn();
      const cancelFrame = jest.spyOn(globalThis, "cancelAnimationFrame");
      function Tree({ show }: { show: boolean }) {
        return (
          <>
            <TextInput ref={target} />
            {show && (
              <Dialog.Root defaultOpen>
                <Dialog.Portal>
                  <Dialog.Popup finalFocus={target}>
                    <Dialog.Close>Close modal</Dialog.Close>
                  </Dialog.Popup>
                </Dialog.Portal>
              </Dialog.Root>
            )}
          </>
        );
      }
      const { rerender } = await render(<Tree show />);
      Object.defineProperty(target.current!, "focus", { configurable: true, value: focus });
      await act(() => jest.runOnlyPendingTimers());

      await fireEvent.press(screen.getByRole("button", { name: "Close modal" }));
      expect(focus).not.toHaveBeenCalled();
      cancelFrame.mockClear();
      await rerender(<Tree show={false} />);
      expect(cancelFrame).toHaveBeenCalledTimes(1);
      await act(() => jest.runAllTimers());
      expect(target.current).not.toBeNull();
      expect(focus).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it("restores focus when a controlled close removes the modal popup in the same commit", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    try {
      const target = React.createRef<React.ComponentRef<typeof TextInput>>();
      const focus = jest.fn();
      function Controlled() {
        const [open, setOpen] = React.useState(true);
        return (
          <>
            <TextInput ref={target} />
            <Dialog.Root open={open} onOpenChange={setOpen}>
              {open && (
                <Dialog.Portal>
                  <Dialog.Popup finalFocus={target}>
                    <Dialog.Close>Dismiss and unmount</Dialog.Close>
                  </Dialog.Popup>
                </Dialog.Portal>
              )}
            </Dialog.Root>
          </>
        );
      }
      await render(<Controlled />);
      Object.defineProperty(target.current!, "focus", { configurable: true, value: focus });
      await act(() => jest.runOnlyPendingTimers());
      await fireEvent.press(screen.getByRole("button", { name: "Dismiss and unmount" }));
      expect(focus).not.toHaveBeenCalled();
      await act(() => jest.runAllTimers());
      expect(focus).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  }, 15_000);

  it("dismisses the innermost nested layer first and protects alert dialogs from backdrop presses", async () => {
    const outer = jest.fn();
    const inner = jest.fn();
    await render(
      <Dialog.Root defaultOpen onOpenChange={outer}>
        <Dialog.Portal>
          <Dialog.Backdrop testID="outer-backdrop" />
          <Dialog.Popup testID="outer">
            <AlertDialog.Root defaultOpen onOpenChange={inner}>
              <AlertDialog.Portal>
                <AlertDialog.Backdrop forceRender testID="alert-backdrop" />
                <AlertDialog.Popup testID="alert">Confirm deletion</AlertDialog.Popup>
              </AlertDialog.Portal>
            </AlertDialog.Root>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>,
    );

    expect(screen.getByTestId("alert").props.role).toBe("alertdialog");
    await fireEvent.press(
      screen.getByTestId("alert-backdrop", { includeHiddenElements: true }),
      cancellablePressEvent(),
    );
    expect(inner).not.toHaveBeenCalled();
    expect(outer).not.toHaveBeenCalled();
    expect(nativeModals()).toHaveLength(1);
    const [modal] = nativeModals();
    await act(() => modal.props.onRequestClose({ nativeEvent: {} }));
    expect(inner).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: "escape-key" }),
    );
    expect(screen.queryByTestId("alert")).toBeNull();
    expect(screen.getByTestId("outer")).toBeVisible();
    await fireEvent.press(
      screen.getByTestId("outer-backdrop", { includeHiddenElements: true }),
      cancellablePressEvent(),
    );
    expect(outer).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: "outside-press" }),
    );
  });

  it("uses native BackHandler for nonmodal overlays while keeping sibling controls available", async () => {
    const back = jest.spyOn(BackHandler, "addEventListener");
    const outside = jest.fn();
    const outsideInput = React.createRef<React.ComponentRef<typeof TextInput>>();
    const focus = jest.fn(() => false as const);
    const restoreFocus = jest.fn(() => undefined);
    const change = jest.fn();
    await render(
      <View>
        <Pressable onPress={outside} testID="underlay" />
        <TextInput ref={outsideInput} accessibilityLabel="Outside field" />
        <Dialog.Root defaultOpen modal={false} onOpenChange={change}>
          <Dialog.Portal keepMounted>
            <Dialog.Popup initialFocus={focus} finalFocus={restoreFocus} testID="nonmodal">
              <TextInput accessibilityLabel="Name" />
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </View>,
    );
    expect(nativeModals()).toHaveLength(0);
    await userEvent.setup().press(screen.getByTestId("underlay"));
    expect(outside).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(focus).toHaveBeenCalled());
    const outsideBlur = jest.fn();
    Object.defineProperty(outsideInput.current!, "blur", { value: outsideBlur });
    jest.spyOn(TextInput.State, "currentlyFocusedInput").mockReturnValue(outsideInput.current);
    const listener = back.mock.calls.find(([name]) => name === "hardwareBackPress")?.[1];
    expect(listener).toBeDefined();
    await act(() => {
      expect(listener?.({} as Parameters<NonNullable<typeof listener>>[0])).toBe(true);
    });
    expect(change).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: "escape-key" }),
    );
    expect(screen.getByTestId("nonmodal", { includeHiddenElements: true })).not.toBeVisible();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    expect(restoreFocus).toHaveBeenCalledWith("keyboard");
    expect(outsideBlur).not.toHaveBeenCalled();
  });

  it("hands a controlled dialog to the latest detached native trigger and keeps its payload", async () => {
    const handle = Dialog.createHandle<string>();
    const change = jest.fn();
    function Example() {
      const [open, setOpen] = React.useState(false);
      return (
        <View>
          <Dialog.Trigger id="first" handle={handle} payload="One">
            First
          </Dialog.Trigger>
          <Dialog.Trigger id="second" handle={handle} payload="Two">
            Second
          </Dialog.Trigger>
          <Dialog.Root
            handle={handle}
            modal={false}
            open={open}
            onOpenChange={(nextOpen, details) => {
              change(nextOpen, details);
              setOpen(nextOpen);
            }}
          >
            {({ payload }) => (
              <Dialog.Portal>
                <Dialog.Popup>
                  {payload}
                  <Dialog.Close>Dismiss</Dialog.Close>
                </Dialog.Popup>
              </Dialog.Portal>
            )}
          </Dialog.Root>
        </View>
      );
    }
    await render(<Example />);
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "First" }));
    expect(screen.getByText("One")).toBeVisible();
    await user.press(screen.getByRole("button", { name: "Second" }));
    expect(screen.getByText("Two")).toBeVisible();
    expect(screen.getByRole("button", { name: "Second" })).toBeExpanded();
    await user.press(screen.getByRole("button", { name: "Dismiss" }));
    expect(change).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: "close-press" }),
    );
    expect(screen.queryByText("Two")).toBeNull();
  });

  it.each(["controlled", "uncontrolled"] as const)(
    "keeps the requested trigger through attachment and cancellation with a %s root",
    async (mode) => {
      const handle = Dialog.createHandle<number>();
      const triggerRef = jest.fn();
      const change = jest.fn();
      let cancel = false;

      function OpenOnMount() {
        React.useLayoutEffect(() => handle.open("requested"), []);
        return null;
      }

      function Example({ showRequested }: { showRequested: boolean }) {
        const [open, setOpen] = React.useState(false);
        return (
          <View>
            <Dialog.Trigger handle={handle} id="other" payload={9}>
              Other
            </Dialog.Trigger>
            {showRequested && (
              <Dialog.Trigger handle={handle} id="requested" payload={5} ref={triggerRef}>
                Requested
              </Dialog.Trigger>
            )}
            <Dialog.Root
              handle={handle}
              modal={false}
              open={mode === "controlled" ? open : undefined}
              onOpenChange={(nextOpen, details) => {
                change(nextOpen, details);
                if (cancel) {
                  details.cancel();
                } else if (mode === "controlled") {
                  setOpen(nextOpen);
                }
              }}
            >
              {({ payload }) => (
                <Dialog.Portal>
                  <Dialog.Popup testID="popup">{`Payload ${payload}`}</Dialog.Popup>
                </Dialog.Portal>
              )}
            </Dialog.Root>
            <OpenOnMount />
          </View>
        );
      }

      const result = await render(<Example showRequested />);
      const node = triggerRef.mock.calls[0][0];
      expect(node).not.toBeNull();
      expect(change).toHaveBeenLastCalledWith(
        true,
        expect.objectContaining({ reason: "imperative-action", trigger: node }),
      );
      expect(screen.getByRole("button", { name: "Requested" })).toBeExpanded();
      expect(screen.getByRole("button", { name: "Other" })).not.toBeExpanded();
      expect(screen.getByText("Payload 5")).toBeVisible();

      cancel = true;
      await act(() => handle.open("other"));
      expect(screen.getByRole("button", { name: "Requested" })).toBeExpanded();
      expect(screen.getByRole("button", { name: "Other" })).not.toBeExpanded();
      expect(screen.getByText("Payload 5")).toBeVisible();
      expect(triggerRef.mock.calls).toEqual([[node]]);

      cancel = false;
      await result.rerender(<Example showRequested={false} />);
      expect(triggerRef.mock.calls).toEqual([[node], [null]]);
      await fireEvent(screen.getByTestId("popup"), "keyDown", nativeKeyEvent("Escape"));
      expect(change).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: "escape-key", trigger: undefined }),
      );
      expect(screen.queryByTestId("popup")).toBeNull();
    },
  );

  it("updates the iOS popup label and hint without grouping its controls", async () => {
    const triggerRender = jest.fn();

    function DialogContents() {
      const [updated, setUpdated] = React.useState(false);
      return (
        <>
          <Dialog.Title>
            {updated ? (
              <>
                Updated <Text>name</Text>
              </>
            ) : (
              "Confirm export"
            )}
          </Dialog.Title>
          {!updated && <Dialog.Description>Exports include private notes</Dialog.Description>}
          <TextInput accessibilityLabel="Confirmation name" />
          <Pressable onPress={() => setUpdated(true)}>
            <Text>Update title</Text>
          </Pressable>
          <Dialog.Close>Dismiss confirmation</Dialog.Close>
        </>
      );
    }

    await render(
      <Dialog.Root defaultOpen modal={false}>
        <Dialog.Trigger
          render={(props) => {
            triggerRender();
            return (
              <Pressable {...props}>
                <Text>Open confirmation</Text>
              </Pressable>
            );
          }}
        />
        <Dialog.Portal>
          <Dialog.Popup testID="labelled-popup">
            <DialogContents />
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>,
    );

    const popup = screen.getByTestId("labelled-popup");
    expect(popup.props.accessibilityLabel).toBe("Confirm export");
    expect(popup.props.accessibilityHint).toBe("Exports include private notes");
    expect(popup.props.accessible).not.toBe(true);
    expect(screen.getByLabelText("Confirmation name")).toBeVisible();
    expect(screen.getByRole("button", { name: "Dismiss confirmation" })).toBeVisible();

    const renderCount = triggerRender.mock.calls.length;
    await userEvent.setup().press(screen.getByText("Update title"));
    expect(popup.props.accessibilityLabel).toBe("Updated name");
    expect(popup.props.accessibilityHint).toBeUndefined();
    expect(triggerRender).toHaveBeenCalledTimes(renderCount);
  });
});

it("uses the host focused at the latest programmatic anchor change as the return target", async () => {
  const first = React.createRef<React.ComponentRef<typeof Pressable>>();
  const second = React.createRef<React.ComponentRef<typeof Pressable>>();
  const focusFirst = jest.fn();
  const focusSecond = jest.fn();
  const capture = jest.fn();

  function ControlledPopover() {
    const [open, setOpen] = React.useState(false);
    const [triggerId, setTriggerId] = React.useState<string | null>(null);
    return (
      <PortalHost onFocusCapture={capture}>
        <Popover.Root open={open} triggerId={triggerId} onOpenChange={setOpen}>
          <Popover.Trigger id="anchor-1">Anchor 1</Popover.Trigger>
          <Popover.Trigger id="anchor-2">Anchor 2</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup>
                <Popover.Close>Dismiss popover</Popover.Close>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
        <Pressable
          ref={first}
          testID="external-1"
          onPress={() => {
            setOpen(true);
            setTriggerId("anchor-1");
          }}
        />
        <Pressable
          ref={second}
          testID="external-2"
          onPress={() => {
            setOpen(true);
            setTriggerId("anchor-2");
          }}
        />
      </PortalHost>
    );
  }

  await render(<ControlledPopover />);
  Object.defineProperty(first.current!, "focus", { configurable: true, value: focusFirst });
  Object.defineProperty(second.current!, "focus", { configurable: true, value: focusSecond });
  const openerOne = screen.getByTestId("external-1");
  const openerTwo = screen.getByTestId("external-2");
  async function dispatchCapture(
    opener: typeof openerOne,
    handler: "onFocusCapture" | "onBlurCapture",
    target: React.ComponentRef<typeof Pressable>,
  ) {
    // fireEvent calls only the nearest handler. Fabric delivers capture from
    // the outer PortalHost through the underlay to the focused host.
    const ancestors: (typeof openerOne)[] = [];
    for (let node: typeof openerOne | null = opener; node; node = node.parent) {
      ancestors.push(node);
    }
    const event = { target, nativeEvent: { target: findNodeHandle(target) } };
    await act(() => {
      for (const ancestor of ancestors.reverse()) {
        ancestor.props[handler]?.(event);
      }
    });
  }

  await dispatchCapture(openerOne, "onFocusCapture", first.current!);
  await fireEvent.press(openerOne);
  await dispatchCapture(openerOne, "onBlurCapture", first.current!);
  await dispatchCapture(openerTwo, "onFocusCapture", second.current!);
  await fireEvent.press(openerTwo);
  await dispatchCapture(openerTwo, "onBlurCapture", second.current!);
  await fireEvent.press(screen.getByRole("button", { name: "Dismiss popover" }));

  // Compare host identity without formatting a Fabric host or its Fiber tree.
  expect(capture.mock.calls.length).toBe(2);
  expect(capture.mock.calls[0][0].target === first.current).toBe(true);
  expect(capture.mock.calls[1][0].target === second.current).toBe(true);
  expect(focusFirst).not.toHaveBeenCalled();
  expect(focusSecond).toHaveBeenCalledTimes(1);
});

it("keeps a hosted popover open when a touch changes its controlled anchor", async () => {
  const changes = jest.fn();
  function Controlled() {
    const [triggerId, setTriggerId] = React.useState<string | null>(null);
    return (
      <PortalHost testID="touch-host">
        <Popover.Root open={triggerId !== null} triggerId={triggerId} onOpenChange={changes}>
          {({ payload }) => (
            <>
              <Popover.Trigger id="first" payload={1}>
                First anchor
              </Popover.Trigger>
              <Popover.Trigger id="second" payload={2}>
                Second anchor
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner>
                  <Popover.Popup>
                    <Text>{`Payload ${payload}`}</Text>
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </>
          )}
        </Popover.Root>
        <Pressable testID="open-first" onPress={() => setTriggerId("first")} />
        <Pressable testID="open-second" onPress={() => setTriggerId("second")} />
      </PortalHost>
    );
  }

  await render(<Controlled />);
  await fireEvent.press(screen.getByTestId("open-first"));
  expect(screen.getByText("Payload 1")).toBeOnTheScreen();
  const host = screen.getByTestId("touch-host");
  const touch = { pageX: 200, pageY: 250, timestamp: 0 };
  await fireEvent(host, "touchStart", { nativeEvent: touch });
  await fireEvent.press(screen.getByTestId("open-second"));
  await fireEvent(host, "touchEnd", { nativeEvent: { ...touch, timestamp: 100 } });
  expect(screen.getByText("Payload 2")).toBeOnTheScreen();
  expect(changes).not.toHaveBeenCalled();
});

// PopoverRoot and PopoverPositioner: active trigger, real layout/measure, offset callbacks,
// Back, and custom host refs. The RN Jest preset supplies the native measurement method.
it("uses the native Popover positioner and measures an explicit native target", async () => {
  const anchor = React.createRef<React.ComponentRef<typeof View>>();
  const positioner = React.createRef<React.ComponentRef<typeof View>>();
  const onLayout = jest.fn();
  const sideOffset = jest.fn(() => 7);
  const change = jest.fn();
  const keyboard = jest.spyOn(Keyboard, "addListener");
  await render(
    <View style={{ flex: 1 }}>
      <View ref={anchor} collapsable={false} />
      <Popover.Root onOpenChange={change}>
        <Popover.Trigger>Open popover</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner
            ref={positioner}
            testID="positioner"
            render={<View />}
            anchor={anchor}
            side="bottom"
            align="start"
            sideOffset={sideOffset}
            onLayout={onLayout}
          >
            <Popover.Popup>
              <Popover.Close>Close popover</Popover.Close>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </View>,
  );
  expect(anchor.current).not.toBeNull();
  const measure = mockNativeMeasurement(anchor.current!, (receive) => {
    receive(40, 50, 60, 20);
  });
  const user = userEvent.setup();
  await user.press(screen.getByRole("button", { name: "Open popover" }));
  expect(change).toHaveBeenLastCalledWith(
    true,
    expect.objectContaining({ reason: "trigger-press" }),
  );
  const node = screen.getByTestId("positioner");
  await fireEvent(node, "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 70, height: 32 } },
  });
  expect(measure).toHaveBeenCalled();
  expect(typeof positioner.current?.measureInWindow).toBe("function");
  expect(onLayout).toHaveBeenCalledTimes(1);
  expect(sideOffset).toHaveBeenLastCalledWith(
    expect.objectContaining({
      side: "bottom",
      align: "start",
      anchor: expect.objectContaining({ width: 60, height: 20 }),
      positioner: expect.objectContaining({ width: 70, height: 32 }),
    }),
  );
  await waitFor(() =>
    expect(StyleSheet.flatten(node.props.style)).toMatchObject({ left: 40, top: 77 }),
  );
  const showKeyboard = keyboard.mock.calls.find(([name]) => name === "keyboardDidShow")?.[1];
  expect(showKeyboard).toBeDefined();
  await act(() => {
    showKeyboard?.({
      duration: 0,
      easing: "keyboard",
      endCoordinates: { screenX: 0, screenY: 90, width: 400, height: 300 },
    });
  });
  await waitFor(() =>
    expect(StyleSheet.flatten(node.props.style)).toMatchObject({ left: 40, top: 11 }),
  );
  await user.press(screen.getByRole("button", { name: "Close popover" }));
  expect(change).toHaveBeenLastCalledWith(
    false,
    expect.objectContaining({ reason: "close-press" }),
  );
});

it("flips inside a measured boundary and follows resized RTL anchors within a nested portal", async () => {
  const anchor = React.createRef<React.ComponentRef<typeof View>>();
  const boundary = React.createRef<React.ComponentRef<typeof View>>();
  const portal = React.createRef<React.ComponentRef<typeof View>>();
  const positioner = React.createRef<React.ComponentRef<typeof View>>();
  const side = jest.fn();
  let anchorX = 145;
  let anchorWidth = 20;
  await render(
    <DirectionProvider direction="rtl">
      <Dialog.Root defaultOpen>
        <Dialog.Portal>
          <Dialog.Popup>
            <View ref={boundary} collapsable={false}>
              <View ref={anchor} collapsable={false} />
              <Popover.Root>
                <Popover.Trigger>Show nested</Popover.Trigger>
                <Popover.Portal ref={portal}>
                  <Popover.Positioner
                    anchor={anchor}
                    collisionBoundary={boundary}
                    ref={positioner}
                    testID="nested-positioner"
                    align="start"
                    style={(state) => {
                      side(state.side);
                      return {};
                    }}
                  >
                    <Popover.Popup>Nested popover</Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>
            </View>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </DirectionProvider>,
  );
  mockNativeMeasurement(anchor.current!, (receive) => receive(anchorX, 150, anchorWidth, 20));
  const measureBoundary = mockNativeMeasurement(boundary.current!, (receive) =>
    receive(10, 10, 180, 170),
  );
  // Expose the Fabric parent and measurement at the RN renderer boundary.
  await userEvent.setup().press(screen.getByRole("button", { name: "Show nested" }));
  expect(portal.current).not.toBeNull();
  expect(positioner.current).not.toBeNull();
  Object.defineProperty(positioner.current!, "parentElement", { value: portal.current });
  mockNativeMeasurement(portal.current!, (receive) => receive(30, 20, 300, 200));
  const node = screen.getByTestId("nested-positioner");
  await fireEvent(node, "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 60, height: 40 } },
  });
  await waitFor(() =>
    expect(StyleSheet.flatten(node.props.style)).toMatchObject({ left: 75, top: 90 }),
  );
  expect(side).toHaveBeenLastCalledWith("top");
  expect(measureBoundary).toHaveBeenCalled();

  anchorX = 130;
  anchorWidth = 12;
  await waitFor(() =>
    expect(StyleSheet.flatten(node.props.style)).toMatchObject({ left: 52, top: 90 }),
  );
});

// TooltipRoot/PreviewCardRoot hover and focus opening use touch long press and native focus.
it("opens Tooltip on a touch long press and PreviewCard on focus, with trigger reasons", async () => {
  const tooltipChange = jest.fn();
  const previewChange = jest.fn();
  await render(
    <View>
      <Tooltip.Root onOpenChange={tooltipChange}>
        <Tooltip.Trigger delay={0} testID="tooltip-trigger">
          Help
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Positioner>
            <Tooltip.Popup testID="hint">Hint</Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>
      <PreviewCard.Root onOpenChange={previewChange}>
        <PreviewCard.Trigger delay={0} testID="preview-trigger">
          Preview
        </PreviewCard.Trigger>
        <PreviewCard.Portal>
          <PreviewCard.Positioner>
            <PreviewCard.Popup testID="preview">Preview details</PreviewCard.Popup>
          </PreviewCard.Positioner>
        </PreviewCard.Portal>
      </PreviewCard.Root>
    </View>,
  );
  await userEvent.setup().longPress(screen.getByTestId("tooltip-trigger"), { duration: 500 });
  expect(tooltipChange).toHaveBeenLastCalledWith(
    true,
    expect.objectContaining({ reason: "trigger-hover" }),
  );
  expect(screen.getByTestId("hint")).toBeOnTheScreen();
  const tooltipTrigger = screen.getByTestId("tooltip-trigger");
  await fireEvent(tooltipTrigger, "blur", { nativeEvent: { target: 42 } });
  await fireEvent(tooltipTrigger, "focus", { nativeEvent: { target: 42 } });
  expect(tooltipChange).toHaveBeenLastCalledWith(
    true,
    expect.objectContaining({ reason: "trigger-focus" }),
  );
  const trigger = screen.getByTestId("preview-trigger");
  await fireEvent(trigger, "focus", { nativeEvent: {} });
  expect(previewChange).toHaveBeenLastCalledWith(
    true,
    expect.objectContaining({ reason: "trigger-focus" }),
  );
  expect(screen.getByTestId("preview")).toBeOnTheScreen();
  await fireEvent(trigger, "blur", { nativeEvent: {} });
  expect(previewChange).toHaveBeenLastCalledWith(
    false,
    expect.objectContaining({ reason: "trigger-focus" }),
  );
});

function touch(pageY: number, timestamp: number) {
  return { nativeEvent: { pageX: 20, pageY, timestamp } };
}

it("moves a clipped popup to an external native destination and lets its underlay handle the dismissing tap", async () => {
  const destination = React.createRef<PortalHostHandle>();
  const ScreenContext = React.createContext("root");
  const underlay = jest.fn();
  const change = jest.fn();

  function ClippedPopup() {
    const value = React.useContext(ScreenContext);
    return (
      <View testID="clipping-view" style={{ overflow: "hidden", height: 30 }}>
        <Popover.Root onOpenChange={change}>
          <Popover.Trigger>Open external</Popover.Trigger>
          <Popover.Portal
            container={destination}
            {...portalContextBridge((children) => (
              <ScreenContext.Provider value={value}>{children}</ScreenContext.Provider>
            ))}
          >
            <Popover.Positioner
              anchor={{ getBoundingClientRect: () => ({ x: 40, y: 30, width: 30, height: 20 }) }}
            >
              <Popover.Popup testID="reparented">
                <ScreenContext.Consumer>
                  {(context) => <Text>{context}</Text>}
                </ScreenContext.Consumer>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </View>
    );
  }

  await render(
    <View style={{ flex: 1 }}>
      <PortalHost ref={destination} testID="external">
        <Pressable onPress={underlay} testID="external-underlay">
          <Text>Background</Text>
        </Pressable>
      </PortalHost>
      <ScreenContext.Provider value="source context">
        <ClippedPopup />
      </ScreenContext.Provider>
    </View>,
  );
  const user = userEvent.setup();
  await user.press(screen.getByRole("button", { name: "Open external" }));
  await waitFor(() =>
    expect(within(screen.getByTestId("external")).getByText("source context")).toBeVisible(),
  );
  expect(within(screen.getByTestId("clipping-view")).queryByTestId("reparented")).toBeNull();

  const button = screen.getByTestId("external-underlay");
  await fireEvent(button, "touchStart", touch(200, 0));
  await user.press(button);
  await fireEvent(button, "touchEnd", touch(200, 130));
  expect(underlay).toHaveBeenCalledTimes(1);
  expect(change).toHaveBeenLastCalledWith(
    false,
    expect.objectContaining({ reason: "outside-press" }),
  );
  expect(screen.queryByTestId("reparented")).toBeNull();
});

it("keeps stateful modal children alive at the nearest host while restoring the underlay on close", async () => {
  const mounted = jest.fn();
  const cleaned = jest.fn();
  const underlay = jest.fn();

  function StatefulContent() {
    const [count, setCount] = React.useState(0);
    React.useEffect(() => {
      mounted();
      return () => {
        cleaned();
      };
    }, []);
    return (
      <Pressable testID="counter" onPress={() => setCount(count + 1)}>
        <Text>Count {count}</Text>
      </Pressable>
    );
  }

  const result = await render(
    <PortalHost>
      <Pressable onPress={underlay} testID="modal-underlay">
        <Text>Underlay</Text>
      </Pressable>
      <Dialog.Root>
        <Dialog.Trigger>Keep mounted</Dialog.Trigger>
        <Dialog.Portal keepMounted>
          <Dialog.Popup>
            <StatefulContent />
            <Dialog.Close>Close retained</Dialog.Close>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </PortalHost>,
  );
  const user = userEvent.setup();
  expect(mounted).toHaveBeenCalledTimes(1);
  await user.press(screen.getByRole("button", { name: "Keep mounted" }));
  expect(screen.queryByTestId("modal-underlay")).toBeNull();
  await user.press(screen.getByTestId("counter"));
  expect(screen.getByText("Count 1")).toBeVisible();
  await user.press(screen.getByRole("button", { name: "Close retained" }));
  expect(screen.queryByText("Count 1")).toBeNull();
  expect(cleaned).not.toHaveBeenCalled();
  await user.press(screen.getByTestId("modal-underlay"));
  expect(underlay).toHaveBeenCalledTimes(1);
  await user.press(screen.getByRole("button", { name: "Keep mounted" }));
  expect(screen.getByText("Count 1")).toBeVisible();
  expect(mounted).toHaveBeenCalledTimes(1);
  expect(nativeModals()).toHaveLength(0);
  await result.unmount();
  expect(cleaned).toHaveBeenCalledTimes(1);
});

it("tracks the rendered Drawer popup ID through changes and unmount", async () => {
  function drawer(id?: string, showPopup = true, renderPopup?: React.ReactElement) {
    return (
      <Drawer.Root open modal={false}>
        <Drawer.Trigger testID="drawer-trigger">Open drawer</Drawer.Trigger>
        <Drawer.Portal>
          <Drawer.Viewport>
            {showPopup && <Drawer.Popup id={id} render={renderPopup} testID="drawer-popup" />}
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>
    );
  }

  const { rerender } = await render(drawer());
  const trigger = () => screen.getByTestId("drawer-trigger");
  const popup = () => screen.getByTestId("drawer-popup");
  const defaultId = popup().props.nativeID;
  expect(defaultId).toEqual(expect.any(String));
  expect(trigger()).toHaveProp("aria-controls", defaultId);

  await rerender(drawer("custom-popup"));
  expect(popup()).toHaveProp("nativeID", "custom-popup");
  expect(trigger()).toHaveProp("aria-controls", "custom-popup");

  await rerender(drawer("custom-popup", true, <View id="rendered-popup" />));
  expect(popup()).toHaveProp("nativeID", "rendered-popup");
  expect(trigger()).toHaveProp("aria-controls", "rendered-popup");

  await rerender(drawer(""));
  expect(trigger()).not.toHaveProp("aria-controls");

  await rerender(drawer("replacement-popup"));
  expect(trigger()).toHaveProp("aria-controls", "replacement-popup");

  await rerender(drawer("replacement-popup", false));
  expect(screen.queryByTestId("drawer-popup")).toBeNull();
  expect(trigger()).toHaveProp("aria-controls", defaultId);

  await rerender(drawer());
  expect(popup()).toHaveProp("nativeID", defaultId);
  expect(trigger()).toHaveProp("aria-controls", defaultId);
});

// DrawerRoot, DrawerSnapPoints and DrawerSwipeArea: viewport and popup measurement, sequential
// snap gestures, canceled dismiss requests, and swiping in from the opposite direction.
it("lays out a Drawer and requests the next snap point through native responder gestures", async () => {
  const snap = jest.fn();
  const change = jest.fn((open, details: Drawer.Root.ChangeEventDetails) => {
    if (!open) {
      details.cancel();
    }
  });
  await render(
    <Drawer.Root
      defaultOpen
      snapPoints={[0.25, 0.5, 1]}
      defaultSnapPoint={0.5}
      snapToSequentialPoints
      onSnapPointChange={snap}
      onOpenChange={change}
    >
      <Drawer.Portal>
        <Drawer.Viewport testID="drawer-viewport">
          <Drawer.Popup testID="drawer">Drawer content</Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>,
  );
  const viewport = screen.getByTestId("drawer-viewport");
  const drawer = screen.getByTestId("drawer");
  await fireEvent(viewport, "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 400 } },
  });
  await fireEvent(drawer, "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 400 } },
  });
  expect(StyleSheet.flatten(drawer.props.style).transform).toEqual([{ translateY: 200 }]);
  await fireEvent(viewport, "touchStart", touch(100, 0));
  await fireEvent(viewport, "responderMove", touch(180, 200));
  expect(StyleSheet.flatten(drawer.props.style).transform).toEqual([{ translateY: 280 }]);
  await fireEvent(viewport, "responderRelease", touch(205, 300));
  expect(snap).toHaveBeenLastCalledWith(0.25, expect.objectContaining({ reason: "swipe" }));
  expect(StyleSheet.flatten(drawer.props.style).transform).toEqual([{ translateY: 300 }]);
  await fireEvent(viewport, "touchStart", touch(100, 0));
  await fireEvent(viewport, "responderRelease", touch(245, 300));
  expect(change).toHaveBeenLastCalledWith(
    false,
    expect.objectContaining({ reason: "swipe", isCanceled: true }),
  );
  expect(screen.getByTestId("drawer")).toBeVisible();
  expect(StyleSheet.flatten(drawer.props.style).transform).toEqual([{ translateY: 300 }]);
});

it("opens a closed Drawer from its native swipe area", async () => {
  const change = jest.fn();
  await render(
    <Drawer.Root onOpenChange={change}>
      <Drawer.SwipeArea testID="swipe-area" />
      <Drawer.Portal>
        <Drawer.Viewport>
          <Drawer.Popup>Swipe drawer</Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>,
  );
  const area = screen.getByTestId("swipe-area", { includeHiddenElements: true });
  expect(area).toHaveProp("data-closed", "");
  expect(area).toHaveProp("data-swipe-direction", "up");
  await fireEvent(area, "touchStart", touch(200, 0));
  await fireEvent(area, "responderMove", touch(145, 125));
  expect(area).toHaveProp("data-swiping", "");
  await fireEvent(area, "responderRelease", touch(70, 250));
  expect(change).toHaveBeenLastCalledWith(true, expect.objectContaining({ reason: "swipe" }));
  expect(area).toHaveProp("data-open", "");
  expect(area).not.toHaveProp("data-closed");
  expect(area).not.toHaveProp("data-swiping");
  expect(screen.getByText("Swipe drawer")).toBeVisible();
});

it("lets native scroll content consume drawer gestures until it reaches its edge", async () => {
  const onScroll = jest.fn();
  await render(
    <Drawer.Root defaultOpen>
      <Drawer.Portal>
        <Drawer.VirtualKeyboardProvider>
          <Drawer.Viewport testID="scroll-viewport">
            <Drawer.Popup>
              <Drawer.Content render={<ScrollView onScroll={onScroll} />} testID="scroll-content">
                <TextInput accessibilityLabel="Note" />
              </Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.VirtualKeyboardProvider>
      </Drawer.Portal>
    </Drawer.Root>,
  );
  const viewport = screen.getByTestId("scroll-viewport");
  const scroll = screen.getByTestId("scroll-content");
  expect(scroll.props.keyboardShouldPersistTaps).toBe("handled");

  function offset(y: number) {
    return {
      nativeEvent: {
        contentOffset: { x: 0, y },
        contentSize: { width: 200, height: 600 },
        layoutMeasurement: { width: 200, height: 300 },
      },
    };
  }
  await fireEvent.scroll(scroll, offset(100));
  const start = touch(50, 0);
  await fireEvent(scroll, "touchStart", start);
  await fireEvent(viewport, "touchStart", start);
  expect(viewport.props.onMoveShouldSetResponder(touch(90, 100))).toBe(false);
  await fireEvent.scroll(scroll, offset(0));
  expect(viewport.props.onMoveShouldSetResponder(touch(90, 100))).toBe(true);
  expect(onScroll).toHaveBeenCalledTimes(2);
});
