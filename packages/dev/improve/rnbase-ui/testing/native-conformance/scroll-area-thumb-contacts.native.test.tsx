import * as React from "react";
import {
  ScrollView,
  TextInput,
  View,
  type GestureResponderEvent,
  type PointerEvent,
} from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ScrollArea } from "@rnbase-ui/react/scroll-area";
import type { TestInstance } from "test-renderer";

const includeHidden = { includeHiddenElements: true };
const snapOffsets = [0, 100, 200, 400, 800];

type TouchPhase = "topTouchStart" | "topTouchMove" | "topTouchEnd" | "topTouchCancel";
type PointerPhase =
  | "topPointerDown"
  | "topPointerMove"
  | "topPointerUp"
  | "topPointerCancel"
  | "topPointerOver"
  | "topPointerLeave";
type NativePhase = TouchPhase | PointerPhase;
type NativeTarget = {
  [key: symbol]: () => NativeTarget | null;
  contains(node: NativeTarget): boolean;
};

function createDispatch() {
  let bridge!: {
    emit(node: TestInstance, type: NativePhase, payload: object): void;
    target(node: TestInstance): NativeTarget;
    tag(node: TestInstance): number;
  };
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
      "topPointerOver",
      "topPointerLeave",
    ];
    for (const phase of phases) {
      customBubblingEventTypes[phase] ??= config.bubblingEventTypes[phase];
    }

    const hosts = new WeakMap<TestInstance, NativeTarget>();
    const tags = new WeakMap<NativeTarget, number>();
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
      const nativeTag = tag++;
      const target = createPublicInstance(
        nativeTag,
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
      tags.set(target, nativeTag);
      return target;
    }

    bridge = {
      emit(node, type, payload) {
        const target = publicTarget(node);
        dispatchNativeEvent(target, type, { ...payload, target: tags.get(target)! });
      },
      target: publicTarget,
      tag: (node) => tags.get(publicTarget(node))!,
    };
  });
  return bridge;
}

async function renderThumb(initialOffset = 0, stockTargets = false) {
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
  const editor = React.createRef<React.ComponentRef<typeof TextInput>>();
  const otherEditor = React.createRef<React.ComponentRef<typeof TextInput>>();
  const thumbHost = React.createRef<React.ComponentRef<typeof ScrollArea.Thumb>>();
  const rootOver = jest.fn();
  const trackDown = jest.fn();
  const down = (event: PointerEvent) => ({
    source: event.target,
    receiver: event.currentTarget,
    tag: (event.nativeEvent as PointerEvent["nativeEvent"] & { target: number }).target,
    pointerType: event.nativeEvent.pointerType,
    button: event.nativeEvent.button,
    buttons: event.nativeEvent.buttons,
  });
  const bridge = createDispatch();

  await render(
    <View onPointerDown={onAncestorPointerDown}>
      <View testID="outside" />
      {stockTargets && (
        <>
          <TextInput testID="editor" ref={editor} />
          <TextInput testID="other-editor" ref={otherEditor} />
        </>
      )}
      <ScrollArea.Root testID="root" onPointerOver={(event) => rootOver(down(event))}>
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
            <View testID="content" style={{ width: 200, height: 1000 }} />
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
          onPointerDown={(event) => trackDown(down(event))}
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
            ref={thumbHost}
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
  if (stockTargets) {
    // The renderer has no UIManager shadow tree. Supply the same mounted
    // ancestry to the Thumb ref that RN uses for pointer and responder dispatch.
    Object.defineProperty(thumbHost.current!, "contains", {
      configurable: true,
      value: (node: NativeTarget) => bridge.target(thumb()).contains(node),
    });
  }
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
    return { identifier, timestamp, pageX: 196, pageY: y, locationX: 4, locationY: y - 100 };
  }
  type Contact = ReturnType<typeof contact>;

  function emitTouch(
    type: TouchPhase,
    changed: Contact,
    touches: Contact[] = [changed],
    node = child(),
  ) {
    const tagged = { ...changed, target: bridge.tag(node) };
    bridge.emit(node, type, {
      ...tagged,
      changedTouches: [tagged],
      touches: touches.map((item) => ({ ...item, target: bridge.tag(node) })),
    });
  }

  function emitPointer(
    type: PointerPhase,
    { identifier, pageX, pageY, timestamp }: Contact,
    button: number,
    buttons: number,
    clock: "timestamp" | "timeStamp" = "timestamp",
    pointerId = identifier,
    node = child(),
    pointerType = "mouse",
  ) {
    const pointer = {
      pointerId,
      pointerType,
      button,
      buttons,
      pageX,
      pageY,
      clientX: pageX,
      clientY: pageY,
      [clock]: timestamp,
    };
    bridge.emit(node, type, pointer);
  }
  const sendTouch = (...args: Parameters<typeof emitTouch>) => act(() => emitTouch(...args));
  const sendPointer = (...args: Parameters<typeof emitPointer>) => act(() => emitPointer(...args));

  return {
    bridge,
    contact,
    emitTouch,
    emitPointer,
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
    trackDown,
    rootOver,
    editor,
    otherEditor,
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

describe("<ScrollArea.Scrollbar />", () => {
  describe("track pointer down", () => {
    it("ignores non-primary pointer presses", async () => {
      const area = await renderThumb(0, true);
      const track = area.track();
      const secondary = area.contact(1, 260, 10);
      await area.sendPointer("topPointerDown", secondary, 2, 2, "timeStamp", 17, track);
      await area.sendTouch("topTouchStart", secondary, [secondary], track);
      expect(area.onGrant).not.toHaveBeenCalled();
      await area.sendTouch("topTouchEnd", secondary, [], track);
      await area.sendPointer("topPointerUp", secondary, 2, 0, "timeStamp", 17, track);

      const next = area.contact(2, 260, 20);
      await act(() => {
        area.emitTouch("topTouchStart", next, [next], track);
        area.emitPointer("topPointerDown", next, 2, 2, "timestamp", 31, track);
      });
      expect(area.onGrant).toHaveBeenCalledTimes(1);
      expectSnap(area, true);
      expectScrolling(area, false);
      await area.sendTouch("topTouchMove", next, [next], track);
      await area.sendTouch("topTouchEnd", next, [], track);
      expect(area.scrollTo).not.toHaveBeenCalled();
      expect(area.trackDown).toHaveBeenLastCalledWith({
        source: area.bridge.target(track),
        receiver: area.bridge.target(track),
        tag: area.bridge.tag(track),
        pointerType: "mouse",
        button: 2,
        buttons: 2,
      });
    });

    it("ignores thumb clicks when the native path differs from the synthetic target", async () => {
      const area = await renderThumb(0, true);
      const thumbPress = area.contact(1, 260, 10);
      const child = screen.getByTestId("thumb-child", includeHidden);
      await area.sendPointer("topPointerDown", thumbPress, 0, 1);
      await area.sendTouch("topTouchStart", thumbPress);
      expect(area.trackDown).toHaveBeenLastCalledWith({
        source: area.bridge.target(child),
        receiver: area.bridge.target(area.track()),
        tag: area.bridge.tag(child),
        pointerType: "mouse",
        button: 0,
        buttons: 1,
      });
      expectSnap(area, false);
      expect(area.scrollTo).not.toHaveBeenCalled();

      const moved = area.contact(1, 280, 20);
      await area.sendTouch("topTouchMove", moved);
      expect(area.scrollTo).toHaveBeenLastCalledWith({ y: 100, animated: false });
      await area.sendTouch("topTouchCancel", moved, []);
      expectSnap(area, true);

      // The same page coordinate actually hitting the track must jump.
      const track = area.track();
      const trackPress = area.contact(2, 260, 30);
      await area.sendPointer("topPointerDown", trackPress, 0, 1, "timestamp", 17, track);
      await area.sendTouch("topTouchStart", trackPress, [trackPress], track);
      expect(area.scrollTo).toHaveBeenLastCalledWith({ y: 700, animated: false });
      await area.sendTouch("topTouchEnd", trackPress, [], track);
    });
  });

  describe("track mouse down", () => {
    const focusState: {
      focusInput(host: React.ComponentRef<typeof TextInput>): void;
      blurInput(host: React.ComponentRef<typeof TextInput>): void;
    } = require("react-native/Libraries/Components/TextInput/TextInputState").default;

    async function keepEditorFocus(button: number, buttons: number, part: "track" | "thumb") {
      const area = await renderThumb(0, true);
      const editor = area.editor.current!;
      const next = area.otherEditor.current!;
      const track = area.track();
      const source = part === "track" ? track : area.thumb();
      const point = area.contact(1, part === "track" ? 260 : 120, 10);
      await act(() => focusState.focusInput(editor));
      expect(TextInput.State.currentlyFocusedInput() === editor).toBe(true);
      try {
        await area.sendPointer("topPointerDown", point, button, buttons, "timestamp", 17, source);
        await area.sendTouch("topTouchStart", point, [point], source);
        expect(TextInput.State.currentlyFocusedInput() === editor).toBe(true);
        expectSnap(area, button !== 0);
        expect(area.scrollTo).toHaveBeenCalledTimes(button === 0 && part === "track" ? 1 : 0);
        expect(area.trackDown).toHaveBeenLastCalledWith({
          source: area.bridge.target(source),
          receiver: area.bridge.target(track),
          tag: area.bridge.tag(source),
          pointerType: "mouse",
          button,
          buttons,
        });
        await area.sendTouch("topTouchEnd", point, [], source);
        await area.sendPointer("topPointerUp", point, button, 0, "timestamp", 17, source);
        expect(TextInput.State.currentlyFocusedInput() === editor).toBe(true);

        await act(() => focusState.focusInput(next));
        expect(TextInput.State.currentlyFocusedInput() === next).toBe(true);
      } finally {
        await act(() => {
          focusState.blurInput(editor);
          focusState.blurInput(next);
        });
      }
    }

    it.each([
      { name: "primary", button: 0, buttons: 1 },
      { name: "middle", button: 1, buttons: 4 },
      { name: "secondary", button: 2, buttons: 2 },
    ])(
      "cancels a $name press on the track so focus stays on the active element",
      async ({ button, buttons }) => keepEditorFocus(button, buttons, "track"),
    );

    it("cancels the press on the thumb so focus stays on the active element", async () => {
      await keepEditorFocus(0, 1, "thumb");
    });
  });

  describe("data-hovering attribute", () => {
    it("adds [data-hovering] when the synthetic pointer target differs from the native path", async () => {
      const area = await renderThumb(0, true);
      const content = screen.getByTestId("content");
      const point = area.contact(1, 110, 10);
      await area.sendPointer("topPointerOver", point, -1, 0, "timeStamp", 17, content, "touch");
      expect(area.track()).not.toHaveProp("data-hovering");
      await area.sendPointer(
        "topPointerOver",
        point,
        -1,
        0,
        "timeStamp",
        17,
        screen.getByTestId("outside"),
      );
      expect(area.track()).not.toHaveProp("data-hovering");

      await area.sendPointer("topPointerOver", point, -1, 0, "timeStamp", 17, content);
      expect(area.rootOver).toHaveBeenLastCalledWith({
        source: area.bridge.target(content),
        receiver: area.bridge.target(area.root()),
        tag: area.bridge.tag(content),
        pointerType: "mouse",
        button: -1,
        buttons: 0,
      });
      expect(area.track()).toHaveProp("data-hovering", "");
      await area.sendPointer("topPointerLeave", point, -1, 0, "timeStamp", 17, area.root());
      expect(area.track()).not.toHaveProp("data-hovering");
    });
  });
});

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

describe("ScrollArea native track ownership", () => {
  it("matches cancellation by pointer source and ID after the track jumps", async () => {
    const area = await renderThumb(0, true);
    const track = area.track();
    const press = area.contact(1, 260, 10);
    await act(() => {
      area.emitTouch("topTouchStart", press, [press], track);
      area.emitPointer("topPointerDown", press, 0, 1, "timeStamp", 17, track);
    });
    expect(area.scrollTo.mock.calls).toEqual([[{ y: 700, animated: false }]]);
    await area.setOffset(700);
    expectSnap(area, false);
    expectScrolling(area, true);

    await area.sendPointer("topPointerCancel", press, -1, 0, "timeStamp", 18, track);
    await area.sendPointer("topPointerCancel", press, -1, 0, "timeStamp", 17, track, "touch");
    expectScrolling(area, true);
    await area.sendPointer("topPointerCancel", press, -1, 0, "timeStamp", 17, track);
    expectSnap(area, true);
    expectScrolling(area, false);
    const move = area.contact(1, 280, 20);
    await area.sendTouch("topTouchMove", move, [move], track);
    await area.sendTouch("topTouchEnd", move, [], track);
    expect(area.scrollTo).toHaveBeenCalledTimes(1);
  });

  it("keeps touch-only track taps working when the whole contact arrives in one batch", async () => {
    const area = await renderThumb(0, true);
    const track = area.track();
    const point = area.contact(1, 210, 10);
    await act(() => {
      area.emitTouch("topTouchStart", point, [point], track);
      area.emitTouch("topTouchEnd", point, [], track);
    });
    expect(area.onGrant).toHaveBeenCalledTimes(1);
    expect(area.onRelease).toHaveBeenCalledTimes(1);
    expect(area.scrollTo.mock.calls).toEqual([
      [{ y: 450, animated: false }],
      [{ y: 400, animated: false }],
    ]);
    expectSnap(area, true);
  });
});
