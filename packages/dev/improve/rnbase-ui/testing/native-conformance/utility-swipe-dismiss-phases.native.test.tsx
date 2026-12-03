import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ScrollView, StyleSheet, View, type ViewStyle } from "react-native";
import { Drawer } from "@rnbase-ui/react/drawer";
import { Toast } from "@rnbase-ui/react/toast";
import {
  layoutDrawer,
  nativeBubble,
  nativeDrawerPointer,
  nativePublicHost,
  toastPointer,
} from "#overlay-fixture";

type Direction = "up" | "down" | "left" | "right";

const { applyDirectionalDamping, getDismissDirection } = jest.requireActual<{
  applyDirectionalDamping: (
    x: number,
    y: number,
    directions: Direction[],
  ) => { x: number; y: number };
  getDismissDirection: (
    directions: Direction[],
    x: number,
    y: number,
    threshold: number,
  ) => Direction | undefined;
}>("../../../../../../npm/@rnbase-ui/react/dist/native/utils/useSwipeDismiss.js");

async function drawer({
  direction = "down",
  width = 200,
  height = 200,
  horizontalScroll,
  offset = 0,
  strict = false,
  preventStart = false,
  cancelDismiss = false,
  popupStyle,
}: {
  direction?: Direction;
  width?: number;
  height?: number;
  horizontalScroll?: boolean;
  offset?: number;
  strict?: boolean;
  preventStart?: boolean;
  cancelDismiss?: boolean;
  popupStyle?: ViewStyle;
} = {}) {
  const onChange = jest.fn<void, [boolean, Drawer.Root.ChangeEventDetails]>();
  const onTouchMove = jest.fn();
  let swiping = false;
  let progress = 0;
  const changes: boolean[] = [];
  let cancelTouchStart = preventStart;
  const content =
    horizontalScroll === undefined ? null : (
      <Drawer.Content render={<ScrollView testID="scroll" horizontal={horizontalScroll} />}>
        <View testID="scroll-child" collapsable={false} style={{ width: 200, height: 200 }} />
      </Drawer.Content>
    );

  const tree = (
    <Drawer.Root
      open
      modal={false}
      swipeDirection={direction}
      onOpenChange={(open, details) => {
        onChange(open, details);
        if (cancelDismiss) details.cancel();
      }}
    >
      <Drawer.Portal>
        <Drawer.Backdrop
          testID="backdrop"
          style={(state) => {
            progress = state.swipeProgress;
            return {};
          }}
        />
        <Drawer.Viewport testID="viewport">
          <Drawer.Popup
            testID="popup"
            onTouchMove={onTouchMove}
            style={(state) => {
              if (swiping !== state.swiping) changes.push(state.swiping);
              swiping = state.swiping;
              return popupStyle ?? {};
            }}
          >
            {horizontalScroll ? (
              <ScrollView testID="outer-scroll" style={{ height: 100 }}>
                {content}
              </ScrollView>
            ) : (
              content
            )}
            {preventStart && (
              <View
                testID="guard"
                collapsable={false}
                onTouchStart={(event) => {
                  if (cancelTouchStart) event.preventDefault();
                }}
              />
            )}
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
  await render(strict ? <React.StrictMode>{tree}</React.StrictMode> : tree);
  const popup = screen.getByTestId("popup");
  const viewport = screen.getByTestId("viewport");
  const origin =
    horizontalScroll === undefined
      ? preventStart
        ? screen.getByTestId("guard")
        : popup
      : screen.getByTestId("scroll-child");
  const resize = (nextWidth: number, nextHeight: number) =>
    fireEvent.layout(popup, { x: 0, y: 0, width: nextWidth, height: nextHeight });

  await layoutDrawer(origin, viewport);
  await resize(width, height);
  function scrollOffset(value: number) {
    return fireEvent.scroll(screen.getByTestId("scroll"), {
      nativeEvent: {
        contentOffset: { x: horizontalScroll ? value : 0, y: horizontalScroll ? 0 : value },
        contentSize: { width: 200, height: 200 },
        layoutMeasurement: { width: 100, height: 100 },
      },
    });
  }
  if (horizontalScroll !== undefined) await scrollOffset(offset);

  function dispatch(type: "down" | "move" | "up" | "cancel", x: number, y: number, time: number) {
    return nativeDrawerPointer(viewport, type, { clientX: x, clientY: y, timeStamp: time });
  }

  return {
    popup,
    viewport,
    origin,
    onChange,
    onTouchMove,
    allowTouchStart() {
      cancelTouchStart = false;
    },
    changes,
    resize,
    scrollOffset,
    dispatch,
    progress: () => progress,
    swiping: () => swiping,
    transform: () => StyleSheet.flatten(popup.props.style)?.transform,
  };
}

async function toast() {
  const manager = Toast.createToastManager();
  const onClose = jest.fn();
  function List() {
    return Toast.useToastManager().toasts.map((item) => (
      <Toast.Root key={item.id} toast={item} testID="toast" swipeDirection="down">
        <Toast.Title />
      </Toast.Root>
    ));
  }
  await render(
    <Toast.Provider toastManager={manager} timeout={0}>
      <Toast.Viewport>
        <List />
      </Toast.Viewport>
    </Toast.Provider>,
  );
  await act(() => {
    manager.add({ title: "Swipe target", onClose });
  });
  return { host: screen.getByTestId("toast"), onClose };
}

describe("useSwipeDismiss", () => {
  it("does not start swiping within a scrollable element when ignoreScrollableAncestors is true", async () => {
    const native = await drawer({ horizontalScroll: false, offset: 20 });
    await native.dispatch("down", 0, 100, 1000);
    await native.dispatch("move", 0, 150, 1120);
    expect(native.swiping()).toBe(false);
    expect(native.transform()).toEqual([{ translateY: 0 }]);
    expect(native.onChange).not.toHaveBeenCalled();
  });

  it("keeps gating on a scrollable descendant of the other axis when `body` scrolls the page", async () => {
    const native = await drawer({ direction: "right", horizontalScroll: true, offset: 20 });
    await native.dispatch("down", 50, 300, 1000);
    await native.dispatch("move", 90, 300, 1120);
    expect(native.swiping()).toBe(false);
    expect(native.transform()).toEqual([{ translateX: 0 }]);
    expect(native.onChange).not.toHaveBeenCalled();

    await native.scrollOffset(0);
    await native.dispatch("down", 50, 300, 2000);
    await native.dispatch("move", 90, 300, 2120);
    expect(native.swiping()).toBe(true);
    expect(native.transform()).toEqual([{ translateX: 40 }]);
    await native.dispatch("cancel", 90, 300, 2200);
    expect(native.swiping()).toBe(false);
  });

  it("does not prevent touch scrolling during swipe interactions", async () => {
    const native = await drawer();
    await native.dispatch("down", 0, 100, 1000);
    for (const [time, y, swiping] of [
      [1100, 50, false],
      [1200, 150, true],
    ] as const) {
      await native.dispatch("move", 0, y, time);
      const point = { pageX: 0, pageY: y, timestamp: time };
      const move = await nativeBubble(native.origin, "onTouchMove", {
        nativeEvent: { ...point, touches: [point] },
      });
      expect(move.defaultPrevented).toBe(false);
      expect(native.swiping()).toBe(swiping);
    }
    expect(native.onTouchMove).toHaveBeenCalledTimes(2);
  });

  it("fires onProgress relative to the element size", async () => {
    const native = await drawer({ direction: "right", width: 200 });
    await native.dispatch("down", 0, 0, 1000);
    await native.dispatch("move", 0, 0, 1100);
    await native.dispatch("move", 50, 0, 1200);
    expect(native.progress()).toBeCloseTo(0.25, 2);
    expect(native.transform()).toEqual([{ translateX: 50 }]);
  });

  it("continues firing onProgress when swipe progress is clamped", async () => {
    const native = await drawer({ direction: "right", width: 200 });
    await native.dispatch("down", 0, 0, 1000);
    await native.dispatch("move", 50, 0, 1100);
    expect(native.progress()).toBeCloseTo(0.25, 2);
    for (const [time, x] of [
      [1200, -10],
      [1300, -20],
    ] as const) {
      await native.dispatch("move", x, 0, time);
      expect(native.swiping()).toBe(true);
      expect(native.progress()).toBe(0);
      expect(native.transform()).toEqual([{ translateX: 0 }]);
    }
  });

  it("applies exponential damping for opposite-direction movement", async () => {
    expect(applyDirectionalDamping(0, -50, ["down"])).toEqual({ x: 0, y: -Math.sqrt(50) });
    expect(applyDirectionalDamping(0, 50, ["down"])).toEqual({ x: 0, y: 50 });

    const { host, onClose } = await toast();
    await toastPointer(host, "start", { clientX: 0, clientY: 100 });
    await toastPointer(host, "move", { clientX: 0, clientY: 50 });
    expect(StyleSheet.flatten(host.props.style)?.transform).toEqual([
      { translateX: 0 },
      { translateY: -Math.sqrt(50) },
    ]);
    await toastPointer(host, "cancel", { clientX: 0, clientY: 50 });
    expect(StyleSheet.flatten(host.props.style)?.transform).toBeUndefined();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("preserves inline transform and transition when resetting drag styles", async () => {
    const native = await drawer({ popupStyle: { transform: [{ scale: 0.9 }] } });
    const before = native.transform();
    expect(before).toEqual([{ scale: 0.9 }]);
    await native.dispatch("down", 0, 0, 1000);
    await native.dispatch("move", 0, 0, 1050);
    await native.dispatch("move", 0, 12, 1100);
    await native.dispatch("move", 0, 16, 1150);
    expect(native.swiping()).toBe(true);
    await native.dispatch("up", 0, 16, 1200);
    expect(native.transform()).toEqual(before);
    expect(native.swiping()).toBe(false);
    expect(native.onChange).not.toHaveBeenCalled();
  });

  it("applies the drag transform imperatively while swiping", async () => {
    const native = await drawer();
    await native.dispatch("down", 0, 0, 1000);
    await native.dispatch("move", 0, 40, 1100);
    expect(native.swiping()).toBe(true);
    expect(native.transform()).toEqual([{ translateY: 40 }]);
  });

  it("respects custom swipeThreshold", () => {
    expect(getDismissDirection(["down"], 0, 20, 10)).toBe("down");
    expect(getDismissDirection(["down"], 0, 20, 40)).toBeUndefined();
    expect(getDismissDirection(["down"], 0, 10, 10)).toBeUndefined();
  });

  it.each([false, true])(
    "snapshots swipeThreshold for the active gesture (strict: %s)",
    async (strict) => {
      const native = await drawer({ height: 100, strict, cancelDismiss: true });
      await native.dispatch("down", 0, 0, 1000);
      await native.dispatch("move", 0, 0, 1100);
      await native.resize(200, 20);
      await native.dispatch("move", 0, 20, 1200);
      await native.dispatch("up", 0, 20, 1300);
      // Drawer evaluates the current layout at release, including changes after contact start.
      expect(native.onChange).toHaveBeenCalledTimes(1);
      expect(native.onChange).toHaveBeenCalledWith(
        false,
        expect.objectContaining({ reason: "swipe" }),
      );
      expect(native.swiping()).toBe(false);
      expect(native.transform()).toEqual([{ translateY: 0 }]);

      await native.dispatch("down", 0, 0, 2000);
      await native.dispatch("move", 0, 0, 2100);
      await native.dispatch("move", 0, 20, 2200);
      await native.dispatch("up", 0, 20, 2300);
      expect(native.onChange).toHaveBeenCalledTimes(2);
      expect(native.swiping()).toBe(false);
    },
  );

  it("fires onSwipingChange on start and end", async () => {
    const native = await drawer();
    await native.dispatch("down", 0, 0, 1000);
    await native.dispatch("up", 0, 0, 1100);
    expect(native.changes).toEqual([]);
    await native.dispatch("down", 0, 0, 2000);
    await native.dispatch("move", 0, 12, 2100);
    expect(native.changes).toEqual([true]);
    await native.dispatch("up", 0, 12, 2200);
    expect(native.changes).toEqual([true, false]);
  });

  it("cancels pointer swipe when the primary mouse button is released without pointerup", async () => {
    const native = await drawer();
    await native.dispatch("down", 0, 0, 1000);
    await native.dispatch("move", 0, 12, 1100);
    expect(native.swiping()).toBe(true);
    expect(native.transform()).toEqual([{ translateY: 12 }]);
    await native.dispatch("cancel", 0, 16, 1200);
    await native.dispatch("move", 0, 40, 1300);
    expect(native.swiping()).toBe(false);
    expect(native.transform()).toEqual([{ translateY: 0 }]);
    expect(native.onChange).not.toHaveBeenCalled();
  });

  it("commits the swipe when the primary button is released past the threshold without pointerup", async () => {
    const native = await drawer({ height: 80, cancelDismiss: true });
    await native.dispatch("down", 0, 0, 1000);
    await native.dispatch("move", 0, 100, 1300);
    await native.dispatch("up", 0, 100, 1600);
    expect(native.changes).toEqual([true, false]);
    expect(native.onChange).toHaveBeenCalledTimes(1);
    expect(native.onChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "swipe" }),
    );
  });

  it("uses the final buttons:0 release move to decide dismissal when it crosses the threshold", async () => {
    const native = await drawer({ height: 80, cancelDismiss: true });
    await native.dispatch("down", 0, 0, 1000);
    await native.dispatch("move", 0, 35, 1300);
    expect(native.transform()).toEqual([{ translateY: 35 }]);
    expect(native.onChange).not.toHaveBeenCalled();
    await native.dispatch("up", 0, 100, 1600);
    expect(native.onChange).toHaveBeenCalledTimes(1);
    expect(native.onChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({
        reason: "swipe",
        event: expect.objectContaining({ pageY: 100, timestamp: 1600 }),
      }),
    );
    expect(native.swiping()).toBe(false);
  });

  it("resets swiping when touch ends over a scrollable descendant", async () => {
    const native = await drawer({ horizontalScroll: false });
    await native.dispatch("down", 0, 0, 1000);
    await native.dispatch("move", 0, 20, 1100);
    expect(native.swiping()).toBe(true);
    const scrollChild = nativePublicHost(native.origin);
    await fireEvent(native.viewport, "responderRelease", {
      target: scrollChild,
      nativeEvent: {
        target: scrollChild._nativeTag,
        pageX: 0,
        pageY: 20,
        timestamp: 1200,
        touches: [],
      },
    });
    expect(native.changes).toEqual([true, false]);
    expect(native.transform()).toEqual([{ translateY: 0 }]);
    expect(native.onChange).not.toHaveBeenCalled();
  });

  it("allows onRelease to override dismissal", async () => {
    const native = await drawer({ height: 20, cancelDismiss: true });
    await native.dispatch("down", 0, 0, 1000);
    await native.dispatch("move", 0, 20, 1100);
    await native.dispatch("up", 0, 20, 1200);
    expect(native.onChange).toHaveBeenCalledTimes(1);
    expect(native.onChange.mock.lastCall?.[1].isCanceled).toBe(true);
    expect(native.popup).toHaveProp("data-open", "");
    expect(native.transform()).toEqual([{ translateY: 0 }]);
    expect(native.swiping()).toBe(false);
  });

  it("ignores pointer interactions that were default prevented", async () => {
    const native = await drawer({ preventStart: true });
    await native.dispatch("down", 0, 100, 1000);
    await native.dispatch("move", 0, 150, 1100);
    expect(native.swiping()).toBe(false);
    expect(native.transform()).toEqual([{ translateY: 0 }]);
    expect(native.onChange).not.toHaveBeenCalled();

    native.allowTouchStart();
    await native.dispatch("down", 0, 100, 2000);
    await native.dispatch("move", 0, 150, 2100);
    expect(native.swiping()).toBe(true);
    expect(native.transform()).toEqual([{ translateY: 50 }]);
    await native.dispatch("cancel", 0, 150, 2200);
    expect(native.swiping()).toBe(false);
  });
});
