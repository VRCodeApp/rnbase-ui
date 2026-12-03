import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Popover } from "@rnbase-ui/react/popover";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Animated, StyleSheet, View, type ViewProps } from "react-native";
import {
  flushOverlayCloseFocus,
  internalBackdropPressTarget,
  measureNestedFixtureAnchor,
  nativeBubble,
  nativeClock,
  renderUnderPortalHost,
} from "#overlay-fixture";

type Enter = (complete: () => void) => () => void;
const arrangements = [
  { name: "contained triggers" },
  { name: "detached triggers" },
  { name: "multiple detached triggers" },
] as const;
const hidden = { includeHiddenElements: true };
const popupStyle = StyleSheet.create({
  surface: { left: 40, top: 60, width: 180, height: 80 },
});

function animate(
  opacity: Animated.Value,
  toValue: number,
  duration: number,
  onEnd: (finished: boolean) => void,
) {
  const animation = Animated.timing(opacity, { toValue, duration, useNativeDriver: false });
  animation.start(({ finished }) => onEnd(finished));
  return () => animation.stop();
}

function DialogArrangement({
  name,
  root,
  enter,
  opacity,
  children,
}: {
  name: (typeof arrangements)[number]["name"];
  root: Dialog.Root.Props;
  enter: Enter;
  opacity: Animated.Value | ReturnType<typeof Animated.multiply>;
  children?: React.ReactNode;
}) {
  const [handle] = React.useState(() => Dialog.createHandle());
  const detached = name !== "contained triggers";
  return (
    <>
      {detached && <Dialog.Trigger handle={handle}>Trigger</Dialog.Trigger>}
      {name === "multiple detached triggers" && (
        <Dialog.Trigger handle={handle}>Another trigger</Dialog.Trigger>
      )}
      <Dialog.Root {...root} handle={detached ? handle : undefined}>
        {!detached && <Dialog.Trigger>Trigger</Dialog.Trigger>}
        <Dialog.Portal>
          <Dialog.Popup
            onEnter={enter}
            testID="dialog"
            style={popupStyle.surface}
            render={({ style, ...props }) => (
              <Animated.View {...props} style={[style, { opacity }]} />
            )}
          >
            {children}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

afterAll(flushOverlayCloseFocus);

describe("<Dialog.Root />", () => {
  describe.each(arrangements)("when using $name", ({ name }) => {
    describe("prop: onOpenChangeComplete", () => {
      nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });

      it("waits for a restarted enter animation to finish", async () => {
        const onOpenChangeComplete = jest.fn();
        const started = jest.fn();
        const ended = jest.fn();
        function App() {
          const [open, setOpen] = React.useState(false);
          const [variant, setVariant] = React.useState<"a" | "b">("a");
          const [opacity] = React.useState(() => new Animated.Value(0));
          const enter = React.useCallback<Enter>(
            (complete) => {
              started(variant);
              opacity.setValue(0);
              return animate(opacity, 1, 50, (finished) => {
                ended(variant, finished);
                if (finished) complete();
              });
            },
            [opacity, variant],
          );
          return (
            <>
              <Button onPress={() => setOpen(true)}>Open externally</Button>
              <DialogArrangement
                name={name}
                root={{ open, onOpenChange: setOpen, onOpenChangeComplete }}
                enter={enter}
                opacity={opacity}
              >
                <Button onPress={() => setVariant((current) => (current === "a" ? "b" : "a"))}>
                  Swap animation
                </Button>
              </DialogArrangement>
            </>
          );
        }

        await renderUnderPortalHost(<App />);
        await fireEvent.press(screen.getByRole("button", { name: "Open externally" }));
        expect(screen.getByTestId("dialog")).toBeOnTheScreen();
        expect(onOpenChangeComplete).not.toHaveBeenCalled();
        expect(started.mock.calls).toEqual([["a"]]);
        await nativeClock.tickAsync(20);
        expect(ended).not.toHaveBeenCalled();

        await fireEvent.press(screen.getByRole("button", { name: "Swap animation" }));
        expect(started.mock.calls).toEqual([["a"], ["b"]]);
        expect(ended.mock.calls).toEqual([["a", false]]);
        expect(onOpenChangeComplete).not.toHaveBeenCalled();
        await nativeClock.tickAsync(40);
        expect(onOpenChangeComplete).not.toHaveBeenCalled();
        await nativeClock.tickAsync(30);
        expect(ended.mock.calls).toEqual([
          ["a", false],
          ["b", true],
        ]);
        expect(onOpenChangeComplete.mock.calls).toEqual([[true]]);
      });

      it("does not get called on open when dismissed during the enter animation", async () => {
        const actionsRef = React.createRef<Dialog.Root.Actions>();
        const onOpenChangeComplete = jest.fn();
        const entered = jest.fn();
        const exited = jest.fn();
        function App() {
          const [open, setOpen] = React.useState(false);
          const [entryOpacity] = React.useState(() => new Animated.Value(0));
          const [exitOpacity] = React.useState(() => new Animated.Value(1));
          const opacity = React.useMemo(
            () => Animated.multiply(entryOpacity, exitOpacity),
            [entryOpacity, exitOpacity],
          );
          const haveOpened = React.useRef(false);
          const enter = React.useCallback<Enter>(
            (complete) =>
              animate(entryOpacity, 1, 200, (finished) => {
                entered(finished);
                if (finished) complete();
              }),
            [entryOpacity],
          );
          React.useEffect(() => {
            if (open) {
              haveOpened.current = true;
            } else if (haveOpened.current) {
              return animate(exitOpacity, 0, 200, (finished) => {
                exited(finished);
                if (finished) actionsRef.current?.unmount();
              });
            }
            return undefined;
          }, [exitOpacity, open]);
          return (
            <>
              <Button onPress={() => setOpen(true)}>Open externally</Button>
              <DialogArrangement
                name={name}
                root={{
                  open,
                  actionsRef,
                  onOpenChangeComplete,
                  onOpenChange(nextOpen, details) {
                    if (!nextOpen) details.preventUnmountOnClose();
                    setOpen(nextOpen);
                  },
                }}
                enter={enter}
                opacity={opacity}
              />
            </>
          );
        }

        await renderUnderPortalHost(<App />);
        await fireEvent.press(screen.getByRole("button", { name: "Open externally" }));
        const popup = screen.getByTestId("dialog");
        await nativeClock.tickAsync(48);
        expect(onOpenChangeComplete).not.toHaveBeenCalled();
        expect(entered).not.toHaveBeenCalled();
        await fireEvent.press(internalBackdropPressTarget(popup), {
          nativeEvent: { type: "click", pointerType: "mouse", button: 0 },
        });
        expect(entered.mock.calls).toEqual([[false]]);
        expect(popup).toHaveProp("data-ending-style", "");
        await nativeClock.tickAsync(160);
        expect(screen.getByTestId("dialog", hidden)).toBe(popup);
        expect(onOpenChangeComplete).not.toHaveBeenCalled();

        await nativeClock.tickAsync(70);
        expect(exited.mock.calls).toEqual([[true]]);
        expect(screen.queryByTestId("dialog", hidden)).toBeNull();
        expect(onOpenChangeComplete.mock.calls).toEqual([[false]]);
      });
    });
  });
});

type PopupState = Pick<Popover.Popup.State, "open" | "transitionStatus">;

function TrackedPopup({
  state,
  record,
  opacity,
  style,
  ...props
}: ViewProps & {
  state: PopupState;
  record: (state: PopupState) => void;
  opacity: Animated.Value;
}) {
  const { open, transitionStatus } = state;
  React.useLayoutEffect(() => record({ open, transitionStatus }), [open, record, transitionStatus]);
  return <Animated.View {...props} style={[style, { opacity }]} />;
}

describe("Popover popup transition state", () => {
  nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });

  it("starts each opening once when the popup is kept mounted", async () => {
    const states: PopupState[] = [];
    const completed = jest.fn();
    const started = jest.fn();
    const finished = jest.fn();
    const actionsRef = React.createRef<Popover.Root.Actions>();
    const opacity = new Animated.Value(0);
    const enter: Enter = (complete) => {
      started();
      opacity.setValue(0);
      return animate(opacity, 1, 10_000, (didFinish) => {
        finished(didFinish);
        if (didFinish) complete();
      });
    };
    function record(state: PopupState) {
      const previous = states.at(-1);
      if (previous?.open !== state.open || previous.transitionStatus !== state.transitionStatus) {
        states.push(state);
      }
    }
    await renderUnderPortalHost(
      <Popover.Root
        actionsRef={actionsRef}
        onOpenChangeComplete={completed}
        onOpenChange={(open, details) => {
          if (!open) {
            details.preventUnmountOnClose();
            animate(opacity, 0, 10_000, (didFinish) => {
              if (didFinish) actionsRef.current?.unmount();
            });
          }
        }}
      >
        <Popover.Trigger>Toggle</Popover.Trigger>
        <Popover.Portal keepMounted>
          <Popover.Positioner testID="positioner">
            <Popover.Popup
              onEnter={enter}
              testID="popup"
              render={(props, state) => (
                <TrackedPopup {...props} state={state} record={record} opacity={opacity} />
              )}
            >
              <View />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>,
    );
    const trigger = screen.getByRole("button", { name: "Toggle" });
    measureNestedFixtureAnchor(trigger);

    async function openPopover(opening: number) {
      states.length = 0;
      completed.mockClear();
      await fireEvent.press(trigger);
      await fireEvent.layout(screen.getByTestId("positioner"), {
        x: 0,
        y: 0,
        width: 160,
        height: 64,
      });
      const popup = screen.getByTestId("popup");
      expect(completed).not.toHaveBeenCalled();
      expect(started).toHaveBeenCalledTimes(opening);
      await nativeClock.tickAsync(10_032);
      expect(finished).toHaveBeenCalledTimes(opening);
      expect(finished).toHaveBeenLastCalledWith(true);
      expect(completed.mock.calls).toEqual([[true]]);
      expect(states.filter((state) => state.open)).toEqual([
        { open: true, transitionStatus: "starting" },
        { open: true, transitionStatus: undefined },
      ]);
      return popup;
    }

    const popup = await openPopover(1);
    completed.mockClear();
    await nativeBubble(popup, "onKeyDown", { key: "Escape", nativeEvent: { key: "Escape" } });
    expect(popup).toHaveProp("data-ending-style", "");
    expect(completed).not.toHaveBeenCalled();
    await nativeClock.tickAsync(10_032);
    expect(completed.mock.calls).toEqual([[false]]);
    await waitFor(() => expect(screen.getByTestId("popup", hidden)).toBe(popup));
    expect(await openPopover(2)).toBe(popup);
  });
});
