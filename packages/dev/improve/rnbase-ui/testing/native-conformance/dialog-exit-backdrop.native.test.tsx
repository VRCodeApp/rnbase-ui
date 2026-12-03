import * as React from "react";
import { Dialog } from "@rnbase-ui/react/dialog";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Animated, Text, View } from "react-native";
import {
  flushOverlayCloseFocus,
  internalBackdropPressTarget,
  nativeBubble,
  nativeClock,
  nativePointer,
  renderUnderPortalHost,
} from "#overlay-fixture";

const configurations = [
  { name: "contained triggers" },
  { name: "detached triggers" },
  { name: "multiple detached triggers" },
] as const;

function DialogArrangement({
  name,
  rootProps,
  children,
  keepMounted = false,
  includeBackdrop = false,
}: {
  name: (typeof configurations)[number]["name"];
  rootProps: Dialog.Root.Props;
  children?: React.ReactNode;
  keepMounted?: boolean;
  includeBackdrop?: boolean;
}) {
  const [handle] = React.useState(() => Dialog.createHandle());
  const detached = name !== "contained triggers";
  return (
    <>
      {detached && <Dialog.Trigger handle={handle}>Open</Dialog.Trigger>}
      {name === "multiple detached triggers" && (
        <Dialog.Trigger handle={handle}>Open another</Dialog.Trigger>
      )}
      <Dialog.Root {...rootProps} handle={detached ? handle : undefined}>
        {!detached && <Dialog.Trigger>Open</Dialog.Trigger>}
        <Dialog.Portal keepMounted={keepMounted}>
          {includeBackdrop && <Dialog.Backdrop testID="backdrop" />}
          <Dialog.Popup testID="popup">{children}</Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

afterAll(flushOverlayCloseFocus);

describe("<Dialog.Root />", () => {
  it("ignores a native click whose pointerdown opened the dialog", async () => {
    const onOpenChange = jest.fn();
    function Example() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <View testID="pointer-opener" onPointerDown={() => setOpen(true)}>
            <Text>Open on contact</Text>
          </View>
          <Dialog.Root
            open={open}
            onOpenChange={(next, details) => {
              onOpenChange(next, details.reason);
              setOpen(next);
            }}
          >
            <Dialog.Portal>
              <Dialog.Backdrop testID="user-backdrop" />
              <Dialog.Popup testID="popup">Dialog</Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </>
      );
    }
    await renderUnderPortalHost(<Example />);
    const opener = screen.getByTestId("pointer-opener");
    const down = { identifier: 1, pageX: 50, pageY: 50, timestamp: 1 };
    await nativeBubble(opener, "onTouchStart", { nativeEvent: { ...down, touches: [down] } });
    await nativePointer(opener, "pointerDown", { pointerType: "touch" });
    const popup = await screen.findByTestId("popup");
    const backdrop = screen.getByTestId("user-backdrop", { includeHiddenElements: true });
    const release = { ...down, timestamp: 130 };
    await nativeBubble(backdrop, "onTouchEnd", {
      nativeEvent: { ...release, touches: [], changedTouches: [release] },
    });
    expect(popup).toBeVisible();
    expect(onOpenChange).not.toHaveBeenCalled();

    const fresh = { ...down, identifier: 2, timestamp: 200 };
    await nativeBubble(backdrop, "onTouchStart", { nativeEvent: { ...fresh, touches: [fresh] } });
    await fireEvent.press(backdrop, {
      nativeEvent: { ...fresh, timestamp: 250, pointerType: "touch" },
    });
    await waitFor(() => expect(screen.queryByTestId("popup")).toBeNull());
    expect(onOpenChange.mock.calls).toEqual([[false, "outside-press"]]);
  });

  describe.each(configurations)("when using $name", ({ name }) => {
    nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });
    describe("prop: onOpenChange › clicks on user backdrop", () => {
      it("does not change open state on non-main button clicks", async () => {
        const onOpenChange = jest.fn();
        await renderUnderPortalHost(
          <DialogArrangement
            name={name}
            rootProps={{ defaultOpen: true, onOpenChange }}
            includeBackdrop
          />,
        );
        const target = screen.getByTestId("backdrop", { includeHiddenElements: true });
        await nativePointer(target, "pointerDown", { pointerType: "mouse", button: 2 });
        await nativePointer(target, "pointerUp", { pointerType: "mouse", button: 2 });
        await fireEvent.press(target, {
          nativeEvent: { type: "click", pointerType: "mouse", button: 2 },
        });
        expect(onOpenChange).not.toHaveBeenCalled();
        expect(screen.getByTestId("popup")).toBeVisible();

        await nativePointer(target, "pointerDown", { pointerType: "mouse", button: 0 });
        await nativePointer(target, "pointerUp", { pointerType: "mouse", button: 0 });
        await fireEvent.press(target, {
          nativeEvent: { type: "click", pointerType: "mouse", button: 0 },
        });
        await waitFor(() => expect(screen.queryByTestId("popup")).toBeNull());
        expect(onOpenChange).toHaveBeenCalledTimes(1);
        expect(onOpenChange).toHaveBeenCalledWith(
          false,
          expect.objectContaining({ reason: "outside-press" }),
        );
      });
    });

    describe("outside press event with backdrops", () => {
      it("closes when the outside press targets the document", async () => {
        const onOpenChange = jest.fn<void, [boolean, Dialog.Root.ChangeEventDetails]>();
        await renderUnderPortalHost(
          <DialogArrangement
            name={name}
            rootProps={{ defaultOpen: true, modal: true, onOpenChange }}
          />,
        );
        const popup = screen.getByTestId("popup");
        const backdrop = internalBackdropPressTarget(popup);
        const click = { type: "click", button: 0 };
        // The backdrop is the native outside target for a pressless activation.
        await nativeBubble(backdrop, "onClick", { nativeEvent: click });
        await waitFor(() => expect(screen.queryByTestId("popup")).toBeNull());
        expect(onOpenChange).toHaveBeenCalledTimes(1);
        const [open, details] = onOpenChange.mock.calls[0]!;
        expect(open).toBe(false);
        expect(details.reason).toBe("outside-press");
        expect(details.event === click).toBe(true);
      });

      it("suppresses only the click of a press that starts inside and ends on the document", async () => {
        const onOpenChange = jest.fn();
        await renderUnderPortalHost(
          <DialogArrangement
            name={name}
            rootProps={{ defaultOpen: true, modal: true, onOpenChange }}
          />,
        );
        const popup = screen.getByTestId("popup");
        const backdrop = internalBackdropPressTarget(popup);
        const start = { identifier: 1, pageX: 50, pageY: 50, timestamp: 1 };
        const release = { ...start, pageY: 56, timestamp: 130 };

        await nativeBubble(popup, "onTouchStart", { nativeEvent: { ...start, touches: [start] } });
        await nativeBubble(backdrop, "onTouchEnd", {
          nativeEvent: { ...release, touches: [], changedTouches: [release] },
        });
        expect(popup).toBeVisible();
        expect(onOpenChange).not.toHaveBeenCalled();

        await nativeBubble(backdrop, "onTouchStart", {
          nativeEvent: { ...start, timestamp: 200, touches: [start] },
        });
        await fireEvent.press(backdrop, {
          nativeEvent: { ...release, timestamp: 250, pointerType: "touch" },
        });
        await waitFor(() => expect(screen.queryByTestId("popup")).toBeNull());
        expect(onOpenChange).toHaveBeenCalledTimes(1);
        expect(onOpenChange).toHaveBeenCalledWith(
          false,
          expect.objectContaining({ reason: "outside-press" }),
        );
      });
    });

    it("waits for the exit transition to finish before unmounting", async () => {
      const actionsRef = React.createRef<Dialog.Root.Actions>();
      const notifyTransitionEnd = jest.fn();
      const onOpenChangeComplete = jest.fn();
      function Test() {
        const [open, setOpen] = React.useState(true);
        const [opacity] = React.useState(() => new Animated.Value(1));
        return (
          <DialogArrangement
            name={name}
            keepMounted
            rootProps={{
              open,
              modal: false,
              actionsRef,
              onOpenChangeComplete,
              onOpenChange(next, details) {
                details.preventUnmountOnClose();
                setOpen(next);
                Animated.timing(opacity, {
                  toValue: 0,
                  duration: 200,
                  useNativeDriver: false,
                }).start(({ finished }) => {
                  if (finished) {
                    notifyTransitionEnd();
                    actionsRef.current?.unmount();
                  }
                });
              },
            }}
          >
            <Animated.View style={{ opacity }} />
          </DialogArrangement>
        );
      }
      await renderUnderPortalHost(<Test />);
      const popup = screen.getByTestId("popup");
      expect(popup).toBeVisible();
      onOpenChangeComplete.mockClear();
      await act(() => actionsRef.current!.close());
      expect(popup).toHaveProp("data-ending-style", "");
      expect(notifyTransitionEnd).not.toHaveBeenCalled();
      expect(onOpenChangeComplete).not.toHaveBeenCalled();
      await nativeClock.tickAsync(199);
      expect(popup).toBeVisible();
      expect(notifyTransitionEnd).not.toHaveBeenCalled();
      await nativeClock.tickAsync(35);
      expect(popup).not.toBeVisible();
      expect(popup).not.toHaveProp("data-ending-style");
      expect(notifyTransitionEnd).toHaveBeenCalledTimes(1);
      expect(onOpenChangeComplete).toHaveBeenCalledTimes(1);
      expect(onOpenChangeComplete).toHaveBeenCalledWith(false);
    });
  });
});
