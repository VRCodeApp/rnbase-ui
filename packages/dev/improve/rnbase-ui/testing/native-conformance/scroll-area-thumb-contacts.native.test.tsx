import * as React from "react";
import { ScrollView, View, type GestureResponderEvent, type PointerEvent } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ScrollArea } from "@rnbase-ui/react/scroll-area";
import type { TestInstance } from "test-renderer";

const includeHidden = { includeHiddenElements: true };
const snapOffsets = [0, 100, 200, 400, 800];

type TouchPhase = "topTouchStart" | "topTouchMove" | "topTouchEnd" | "topTouchCancel";
type PointerPhase = "topPointerDown" | "topPointerMove" | "topPointerUp" | "topPointerCancel";
type NativePhase = TouchPhase | PointerPhase;
type NativeTarget = {
  [key: symbol]: () => NativeTarget | null;
  contains(node: NativeTarget): boolean;
};

function createDispatch() {
  let dispatch!: (node: TestInstance, type: NativePhase, payload: object) => ReturnType<typeof act>;
  // Keep each replay's responder lock and history independent. RN provides event
  // capture, bubbling and responder negotiation; the renderer supplies the host tree.
  jest.isolateModules(() => {
    const { createPublicInstance, dispatchNativeEvent } = jest.requireActual<{
      createPublicInstance(
        this: void,
        tag: number,
        config: object,
        handle: object,
        document: null,
      ): NativeTarget;
      dispatchNativeEvent(
        this: void,
        target: NativeTarget,
        type: NativePhase,
        payload: object,
      ): void;
    }>("react-native/react-private-interface");
    const resolve = (require as typeof require & { resolve(name: string): string }).resolve;
    const { EVENT_TARGET_GET_THE_PARENT_KEY: parentKey } = jest.requireActual<{
      EVENT_TARGET_GET_THE_PARENT_KEY: symbol;
    }>(
      resolve("react-native/package.json").replace(
        /package\.json$/,
        "src/private/webapis/dom/events/internals/EventTargetInternals.js",
      ),
    );
    const { customBubblingEventTypes } = jest.requireActual<{
      customBubblingEventTypes: Partial<Record<NativePhase, object>>;
    }>("react-native/Libraries/Renderer/shims/ReactNativeViewConfigRegistry");
    const { default: config } = jest.requireActual<{
      default: { bubblingEventTypes: Record<NativePhase, object> };
    }>("react-native/Libraries/NativeComponent/BaseViewConfig.ios");
    const phases: NativePhase[] = [
      "topTouchStart",
      "topTouchMove",
      "topTouchEnd",
      "topTouchCancel",
      "topPointerDown",
      "topPointerMove",
      "topPointerUp",
      "topPointerCancel",
    ];
    for (const phase of phases) {
      customBubblingEventTypes[phase] ??= config.bubblingEventTypes[phase];
    }

    const hosts = new WeakMap<TestInstance, NativeTarget>();
    let tag = 1;
    function publicTarget(node: TestInstance): NativeTarget {
      const existing = hosts.get(node);
      if (existing) return existing;
      const parent = node.parent ? publicTarget(node.parent) : null;
      const canonical = {
        get currentProps() {
          return node.props;
        },
      };
      const target = createPublicInstance(
        tag++,
        config,
        { stateNode: { node: null, canonical } },
        null,
      );
      target[parentKey] = () => parent;
      target.contains = (other) => {
        for (
          let ancestor: NativeTarget | null = other;
          ancestor;
          ancestor = ancestor[parentKey]()
        ) {
          if (ancestor === target) return true;
        }
        return false;
      };
      hosts.set(node, target);
      return target;
    }

    dispatch = (node, type, payload) =>
      act(() => dispatchNativeEvent(publicTarget(node), type, payload));
  });
  return dispatch;
}

async function renderThumb(initialOffset = 0) {
  const scrollTo = jest.fn();
  const onScroll = jest.fn();
  const onGrant = jest.fn();
  const onStart = jest.fn();
  const onMove = jest.fn();
  const onEnd = jest.fn();
  const onRelease = jest.fn();
  const onTerminate = jest.fn<void, [GestureResponderEvent]>();
  const onPointerDown = jest.fn<void, [PointerEvent]>();
  const onPointerDownCapture = jest.fn<void, [PointerEvent]>();
  const onPointerMove = jest.fn<void, [PointerEvent]>();
  const onPointerUp = jest.fn<void, [PointerEvent]>();
  const onPointerCancel = jest.fn<void, [PointerEvent]>();
  const onAncestorPointerDown = jest.fn<void, [PointerEvent]>();
  const dispatch = createDispatch();

  await render(
    <View onPointerDown={onAncestorPointerDown}>
      <View testID="outside" />
      <ScrollArea.Root testID="root">
        <ScrollArea.Viewport
          testID="viewport"
          horizontal={false}
          snapToInterval={100}
          snapToOffsets={snapOffsets}
          pagingEnabled
          onScroll={onScroll}
          ref={(node: React.ComponentRef<typeof ScrollView> | null) => {
            if (node)
              Object.defineProperty(node, "scrollTo", { configurable: true, value: scrollTo });
          }}
        >
          <ScrollArea.Content>
            <View style={{ width: 200, height: 1000 }} />
          </ScrollArea.Content>
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar
          keepMounted
          testID="track"
          onResponderGrant={onGrant}
          onResponderStart={onStart}
          onResponderMove={onMove}
          onResponderEnd={onEnd}
          onResponderRelease={onRelease}
          onResponderTerminate={onTerminate}
          ref={(node) => {
            if (node) {
              Object.defineProperty(node, "getBoundingClientRect", {
                configurable: true,
                value: () => ({ x: 192, y: 100, width: 8, height: 200 }),
              });
            }
          }}
        >
          <ScrollArea.Thumb
            testID="thumb"
            onPointerDownCapture={onPointerDownCapture}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
          >
            <View testID="thumb-child" />
          </ScrollArea.Thumb>
        </ScrollArea.Scrollbar>
      </ScrollArea.Root>
    </View>,
  );

  const track = () => screen.getByTestId("track", includeHidden);
  const thumb = () => screen.getByTestId("thumb", includeHidden);
  const child = () => screen.getByTestId("thumb-child", includeHidden);
  const viewport = () => screen.getByTestId("viewport");
  const root = () => screen.getByTestId("root");
  const setOffset = (y: number) =>
    fireEvent.scroll(viewport(), {
      nativeEvent: {
        contentOffset: { x: 0, y },
        contentSize: { width: 200, height: 1000 },
        layoutMeasurement: { width: 200, height: 200 },
      },
    });

  await fireEvent.layout(viewport(), { x: 0, y: 100, width: 200, height: 200 });
  await fireEvent.layout(track(), { x: 192, y: 100, width: 8, height: 200 });
  await setOffset(initialOffset);

  function contact(identifier: number, y: number, timestamp: number) {
    return { identifier, timestamp, target: 1, pageX: 196, pageY: y, locationX: 4, locationY: 10 };
  }
  type Contact = ReturnType<typeof contact>;

  function sendTouch(
    type: TouchPhase,
    changed: Contact,
    touches: Contact[] = [changed],
    node = child(),
  ) {
    return dispatch(node, type, { ...changed, changedTouches: [changed], touches });
  }

  function sendPointer(
    type: PointerPhase,
    { identifier, pageX, pageY, timestamp }: Contact,
    button: number,
    buttons: number,
    clock: "timestamp" | "timeStamp" = "timestamp",
    pointerId = identifier,
  ) {
    const pointer = {
      pointerId,
      pointerType: "mouse",
      button,
      buttons,
      pageX,
      pageY,
      clientX: pageX,
      clientY: pageY,
      [clock]: timestamp,
    };
    return dispatch(child(), type, pointer);
  }

  return {
    contact,
    sendTouch,
    sendPointer,
    setOffset,
    root,
    track,
    thumb,
    viewport,
    scrollTo,
    onScroll,
    onGrant,
    onStart,
    onMove,
    onEnd,
    onRelease,
    onTerminate,
    onPointerDown,
    onPointerDownCapture,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onAncestorPointerDown,
  };
}

type Area = Awaited<ReturnType<typeof renderThumb>>;

function expectSnap(area: Area, enabled: boolean) {
  expect(area.viewport().props.snapToInterval).toBe(enabled ? 100 : undefined);
  expect(area.viewport().props.snapToOffsets).toEqual(enabled ? snapOffsets : undefined);
  expect(area.viewport()).toHaveProp("pagingEnabled", enabled);
}

function expectScrolling(area: Area, visible: boolean) {
  for (const node of [area.root(), area.track(), area.thumb()]) {
    expect(node.props["data-scrolling"]).toBe(visible ? "" : undefined);
  }
}

describe("<ScrollArea.Thumb />", () => {
  it("clears scrolling state on pointer cancel without releasing stale capture", async () => {
    const area = await renderThumb();
    const start = area.contact(1, 100, 10);
    const moved = area.contact(1, 120, 20);
    await area.sendTouch("topTouchStart", start);
    expectSnap(area, false);
    expect(area.scrollTo).not.toHaveBeenCalled();
    await area.sendTouch("topTouchMove", moved);
    expect(area.scrollTo).toHaveBeenLastCalledWith({ y: 100, animated: false });
    await area.setOffset(100);
    expect(area.thumb()).toHaveStyle({ height: 40, top: 20 });
    expectScrolling(area, true);

    await area.sendTouch("topTouchCancel", moved, []);
    expectScrolling(area, false);
    expectSnap(area, true);
    expect(area.scrollTo).toHaveBeenCalledTimes(1);
    expect(area.onEnd).toHaveBeenCalledTimes(1);
    expect(area.onTerminate).toHaveBeenCalledTimes(1);
    expect(area.onRelease).not.toHaveBeenCalled();
    expect(area.onTerminate.mock.lastCall?.[0].nativeEvent.identifier).toBe(1);

    const next = area.contact(2, 130, 30);
    await area.sendPointer("topPointerDown", next, 0, 1, "timeStamp", 17);
    await area.sendTouch("topTouchStart", next);
    const nextMove = area.contact(2, 155, 40);
    await area.sendTouch("topTouchMove", nextMove);
    expect(area.scrollTo).toHaveBeenLastCalledWith({ y: 225, animated: false });
    await area.setOffset(225);
    expectScrolling(area, true);

    await area.sendPointer("topPointerCancel", nextMove, -1, 0, "timeStamp", 18);
    expectScrolling(area, true);
    expectSnap(area, false);
    await area.sendPointer("topPointerCancel", nextMove, -1, 0, "timeStamp", 17);
    expectScrolling(area, false);
    expectSnap(area, true);
    expect(area.onPointerCancel).toHaveBeenCalledTimes(2);
    expect(area.onTerminate).toHaveBeenCalledTimes(1);

    await area.sendTouch("topTouchMove", area.contact(2, 190, 45));
    await area.sendTouch("topTouchCancel", nextMove, []);
    expect(area.scrollTo).toHaveBeenCalledTimes(2);
    expect(area.onMove).toHaveBeenCalledTimes(3);
    expect(area.onTerminate).toHaveBeenCalledTimes(2);
    expect(area.onRelease).not.toHaveBeenCalled();
  });

  describe("scroll snap", () => {
    it("lets a new pointer take over when capture was silently dropped", async () => {
      const area = await renderThumb(100);
      const start = area.contact(1, 130, 10);
      const moved = area.contact(1, 150, 20);
      await area.sendTouch("topTouchStart", start);
      expectSnap(area, false);
      await area.sendTouch("topTouchMove", moved);
      expect(area.scrollTo).toHaveBeenLastCalledWith({ y: 200, animated: false });
      await area.setOffset(200);
      expect(area.thumb()).toHaveStyle({ top: 40 });

      // An additional contact with the owner still in the snapshot cannot take over.
      const other = area.contact(9, 150, 30);
      await area.sendTouch("topTouchStart", other, [moved, other]);
      await area.sendTouch("topTouchEnd", other, [moved]);
      expectSnap(area, false);
      expect(area.scrollTo).toHaveBeenCalledTimes(1);

      // The bridge reports only the new contact, with no end for the old owner.
      const replacement = area.contact(2, 150, 40);
      await area.sendTouch("topTouchStart", replacement, [replacement], area.thumb());
      expect(area.onGrant).toHaveBeenCalledTimes(1);
      expect(area.onStart).toHaveBeenCalledTimes(3);
      expect(area.onTerminate).not.toHaveBeenCalled();
      expectSnap(area, false);
      expect(area.scrollTo).toHaveBeenCalledTimes(1);

      await area.sendTouch("topTouchEnd", moved, [replacement]);
      expectSnap(area, false);
      const nextMove = area.contact(2, 170, 50);
      await area.sendTouch("topTouchMove", nextMove, [nextMove], area.thumb());
      expect(area.scrollTo).toHaveBeenLastCalledWith({ y: 300, animated: false });
      await area.setOffset(300);
      expect(area.thumb()).toHaveStyle({ top: 60 });
      expectScrolling(area, true);

      await area.sendTouch("topTouchEnd", nextMove, [], area.thumb());
      expect(area.scrollTo).toHaveBeenLastCalledWith({ y: 400, animated: false });
      expect(area.onRelease).toHaveBeenCalledTimes(1);
      expectSnap(area, true);
      expectScrolling(area, false);
    });

    it("ignores non-primary pointer presses", async () => {
      const area = await renderThumb(100);
      // Android dispatches compatibility touch first. Both events name the same native instant.
      const secondary = area.contact(1, 130, 10);
      await area.sendTouch("topTouchStart", secondary);
      await area.sendPointer("topPointerDown", secondary, 2, 2);
      expectSnap(area, true);
      const moved = area.contact(1, 150, 20);
      await area.sendPointer("topPointerMove", moved, -1, 2);
      await area.sendTouch("topTouchMove", moved);
      await area.sendTouch("topTouchEnd", moved, []);
      await area.sendPointer("topPointerUp", moved, 2, 0);
      expect(area.scrollTo).not.toHaveBeenCalled();
      expect(area.thumb()).toHaveStyle({ top: 20 });
      expectScrolling(area, false);

      // A pointer-first dispatch can decline the matching touch before granting it.
      const pointerFirst = area.contact(2, 130, 30);
      await area.sendPointer("topPointerDown", pointerFirst, 2, 2, "timeStamp", 101);
      await area.sendTouch("topTouchStart", pointerFirst);
      expectSnap(area, true);
      expect(area.onGrant).toHaveBeenCalledTimes(1);
      await area.sendTouch("topTouchEnd", pointerFirst, []);
      await area.sendPointer("topPointerUp", pointerFirst, 2, 0, "timeStamp", 101);

      const primary = area.contact(3, 130, 40);
      await area.sendTouch("topTouchStart", primary);
      await area.sendPointer("topPointerDown", primary, 0, 1);
      expectSnap(area, false);
      const primaryMove = area.contact(3, 150, 50);
      await area.sendPointer("topPointerMove", primaryMove, -1, 1);
      await area.sendTouch("topTouchMove", primaryMove);
      expect(area.scrollTo).toHaveBeenCalledTimes(1);
      expect(area.scrollTo).toHaveBeenLastCalledWith({ y: 200, animated: false });
      await area.setOffset(200);
      expect(area.thumb()).toHaveStyle({ top: 40 });
      expectScrolling(area, true);
      await area.sendTouch("topTouchEnd", primaryMove, []);
      await area.sendPointer("topPointerUp", primaryMove, 0, 0);
      expectSnap(area, true);
      expectScrolling(area, false);

      for (const onDown of [
        area.onPointerDownCapture,
        area.onPointerDown,
        area.onAncestorPointerDown,
      ]) {
        expect(onDown.mock.calls.map(([event]) => event.nativeEvent.button)).toEqual([2, 2, 0]);
      }
      expect(area.onPointerMove.mock.calls.map(([event]) => event.nativeEvent.buttons)).toEqual([
        2, 1,
      ]);
      expect(area.onPointerUp.mock.calls.map(([event]) => event.nativeEvent.button)).toEqual([
        2, 2, 0,
      ]);
      expect(area.onScroll).toHaveBeenLastCalledWith(
        expect.objectContaining({
          nativeEvent: expect.objectContaining({ contentOffset: { x: 0, y: 200 } }),
        }),
      );
    });
  });
});

describe("ScrollArea native thumb ownership", () => {
  it("ends the owning contact while another touch holds the native responder", async () => {
    const area = await renderThumb();
    const start = area.contact(1, 110, 10);
    const moved = area.contact(1, 135, 20);
    const other = area.contact(2, 160, 30);
    await area.sendTouch("topTouchStart", start);
    await area.sendTouch("topTouchMove", moved);
    await area.setOffset(125);
    expectScrolling(area, true);
    await area.sendTouch("topTouchStart", other, [moved, other]);
    await area.sendTouch("topTouchEnd", moved, [other]);
    expect(area.onRelease).not.toHaveBeenCalled();
    expect(area.onEnd).toHaveBeenCalledTimes(1);
    expectSnap(area, true);
    expectScrolling(area, false);

    await area.sendTouch("topTouchMove", area.contact(2, 170, 40));
    await area.sendTouch("topTouchEnd", other, []);
    expect(area.onRelease).toHaveBeenCalledTimes(1);
    expect(area.scrollTo.mock.calls).toEqual([[{ y: 125, animated: false }]]);
  });

  it("does not take over from a delivered start outside the scrollbar", async () => {
    const area = await renderThumb();
    const initial = area.contact(1, 110, 10);
    await area.sendTouch("topTouchStart", initial);
    expectSnap(area, false);
    const outside = screen.getByTestId("outside");
    const replacement = area.contact(2, 130, 20);
    await area.sendTouch("topTouchStart", replacement, [replacement], outside);
    expectSnap(area, true);
    await area.sendTouch("topTouchMove", area.contact(2, 160, 30), [replacement], outside);
    await area.sendTouch("topTouchEnd", replacement, [], outside);
    expect(area.scrollTo).not.toHaveBeenCalled();
    expectScrolling(area, false);
  });
});
