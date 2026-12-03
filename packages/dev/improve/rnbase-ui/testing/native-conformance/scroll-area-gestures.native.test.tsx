import * as React from "react";
import { Platform, ScrollView, View } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import { ScrollArea } from "@rnbase-ui/react/scroll-area";

const hidden = { includeHiddenElements: true };
const viewportSize = 200;
const overflowingSize = 1000;

function touch(position: number, identifier = 1, contacts = 1) {
  const coordinates = {
    locationX: position,
    locationY: position,
    pageX: position,
    pageY: position,
    identifier,
    target: 1,
    timestamp: 1,
  };
  const touches = Array.from({ length: contacts }, (_, index) => ({
    ...coordinates,
    identifier: identifier + index,
    touches: [],
    changedTouches: [],
  }));
  const event = {
    nativeEvent: { ...coordinates, touches, changedTouches: [touches[0]] },
    defaultPrevented: false,
    isDefaultPrevented() {
      return this.defaultPrevented;
    },
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
  return event;
}

function layout(width: number, height: number) {
  return { nativeEvent: { layout: { x: 0, y: 0, width, height } } };
}

function scroll(
  offset: number,
  horizontal: boolean,
  content: number,
  viewportWidth = viewportSize,
) {
  return {
    nativeEvent: {
      contentOffset: horizontal ? { x: offset, y: 0 } : { x: 0, y: offset },
      contentSize: horizontal
        ? { width: content, height: viewportSize }
        : { width: viewportSize, height: content },
      layoutMeasurement: { width: viewportWidth, height: viewportSize },
    },
  };
}

type ExampleProps = {
  thumb?: boolean;
  viewport?: boolean;
  track?: boolean;
  horizontal?: boolean;
  direction?: "ltr" | "rtl";
  content?: number;
  viewportWidth?: number;
  trackLength?: number;
  thumbLength?: number;
  trackStyle?: ScrollArea.Scrollbar.Props["style"];
  thumbStyle?: ScrollArea.Thumb.Props["style"];
  offset?: number;
  snapToInterval?: number;
  snapToOffsets?: number[];
  pagingEnabled?: boolean;
  snapToEnd?: boolean;
  viewportRender?: ScrollArea.Viewport.Props["render"];
  onPointerMove?: ScrollArea.Thumb.Props["onPointerMove"];
  onPointerUp?: ScrollArea.Thumb.Props["onPointerUp"];
};

async function renderAxis(initial: ExampleProps = {}) {
  type ScrollInstance = React.ComponentRef<typeof ScrollView>;
  const scrollTo = jest.fn<
    ReturnType<ScrollInstance["scrollTo"]>,
    Parameters<ScrollInstance["scrollTo"]>
  >();
  const onMomentumScrollEnd = jest.fn();
  const observeViewport = (node: ScrollInstance | null) => {
    if (!node) return undefined;
    const ownMethod = Object.getOwnPropertyDescriptor(node, "scrollTo");
    Object.defineProperty(node, "scrollTo", { configurable: true, value: scrollTo });
    return () => {
      if (ownMethod) Object.defineProperty(node, "scrollTo", ownMethod);
      else Reflect.deleteProperty(node, "scrollTo");
    };
  };
  function Example({
    thumb = true,
    viewport = true,
    track = true,
    horizontal = false,
    direction = "ltr",
    content = overflowingSize,
    thumbLength,
    trackStyle,
    thumbStyle,
    snapToInterval,
    snapToOffsets,
    pagingEnabled,
    snapToEnd,
    viewportRender,
    onPointerMove,
    onPointerUp,
  }: ExampleProps) {
    return (
      <DirectionProvider direction={direction}>
        <ScrollArea.Root testID="root">
          {viewport && (
            <ScrollArea.Viewport
              testID="viewport"
              ref={observeViewport}
              horizontal={horizontal}
              snapToInterval={snapToInterval}
              snapToOffsets={snapToOffsets}
              pagingEnabled={pagingEnabled}
              snapToEnd={snapToEnd}
              render={viewportRender}
              onMomentumScrollEnd={onMomentumScrollEnd}
            >
              <ScrollArea.Content>
                <View
                  style={{
                    height: horizontal ? viewportSize : content,
                    width: horizontal ? content : viewportSize,
                  }}
                />
              </ScrollArea.Content>
            </ScrollArea.Viewport>
          )}
          {track && (
            <ScrollArea.Scrollbar
              orientation={horizontal ? "horizontal" : "vertical"}
              keepMounted
              testID="track"
              style={trackStyle}
            >
              {thumb && (
                <ScrollArea.Thumb
                  testID="thumb"
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  style={
                    thumbLength == null
                      ? thumbStyle
                      : horizontal
                        ? { width: thumbLength }
                        : { height: thumbLength }
                  }
                />
              )}
            </ScrollArea.Scrollbar>
          )}
        </ScrollArea.Root>
      </DirectionProvider>
    );
  }

  const result = await render(<Example {...initial} />);
  const track = () => screen.getByTestId("track", hidden);
  const thumb = () => screen.getByTestId("thumb", hidden);
  const viewport = () => screen.getByTestId("viewport");
  const root = () => screen.getByTestId("root");
  const setOffset = (offset: number) =>
    fireEvent.scroll(
      viewport(),
      scroll(
        offset,
        initial.horizontal ?? false,
        initial.content ?? overflowingSize,
        initial.viewportWidth,
      ),
    );
  if (initial.viewport !== false) {
    await fireEvent(
      viewport(),
      "layout",
      layout(initial.viewportWidth ?? viewportSize, viewportSize),
    );
    await setOffset(initial.offset ?? 0);
  }
  if (initial.track !== false) {
    const length = initial.trackLength ?? viewportSize;
    await fireEvent(track(), "layout", initial.horizontal ? layout(length, 8) : layout(8, length));
  }
  return {
    scrollTo,
    onMomentumScrollEnd,
    track,
    thumb,
    viewport,
    root,
    setOffset,
    momentumEnd(offset: number, responderIgnoreScroll: boolean) {
      const event = scroll(offset, initial.horizontal ?? false, initial.content ?? overflowingSize);
      return fireEvent(viewport(), "momentumScrollEnd", {
        nativeEvent: { ...event.nativeEvent, responderIgnoreScroll },
      });
    },
    rerender: (next: ExampleProps) => result.rerender(<Example {...initial} {...next} />),
    canStart: (position: number, count = 1) =>
      track().props.onStartShouldSetResponder(touch(position, 1, count)),
    grant: (position: number, identifier?: number, count?: number) =>
      fireEvent(track(), "responderGrant", touch(position, identifier, count)),
    move: (position: number, identifier?: number, count?: number) =>
      fireEvent(track(), "responderMove", touch(position, identifier, count)),
    release: (position: number, identifier?: number) =>
      fireEvent(track(), "responderRelease", touch(position, identifier)),
    terminate: () => fireEvent(track(), "responderTerminate", touch(0, 1, 0)),
  };
}

describe("<ScrollArea.Scrollbar />", () => {
  it("uses the inset-adjusted interval for thumb hit testing and drag distance", async () => {
    const area = await renderAxis({
      trackStyle: [{ paddingBlock: 8 }, { paddingBottom: 12 }],
      thumbStyle: () => ({ marginBlockStart: 4, marginBlockEnd: 6 }),
    });
    // The 34-point thumb occupies [12, 46]. The remaining travel is 136 points.
    await area.grant(44);
    expect(area.scrollTo).not.toHaveBeenCalled();
    await area.move(78);
    expect(area.scrollTo).toHaveBeenLastCalledWith({ y: 200, animated: false });
    await area.release(78);

    await area.rerender({ trackStyle: { paddingBlock: 70 }, thumbStyle: { marginBlock: 30 } });
    expect(area.canStart(100)).toBe(false);
  });

  describe("track pointer down", () => {
    it("handles a track press when no viewport is mounted", async () => {
      const area = await renderAxis({ viewport: false });
      expect(area.canStart(100)).toBe(false);
      await area.grant(100);
      expect(area.scrollTo).not.toHaveBeenCalled();
      expect(area.track()).not.toHaveProp("data-scrolling");
    });

    it("does not start a track gesture without a thumb", async () => {
      const area = await renderAxis({ thumb: false, content: 0, snapToInterval: 100 });

      expect(area.canStart(100)).toBe(false);
      await area.grant(100);
      expect(area.scrollTo).not.toHaveBeenCalled();
      expect(area.track()).not.toHaveProp("data-scrolling");
      expect(area.viewport()).toHaveProp("snapToInterval", 100);
    });

    it("keeps the measured overflowing viewport stationary without a mounted thumb", async () => {
      const area = await renderAxis({ thumb: false });

      expect(area.root()).toHaveProp("data-has-overflow-y", "");
      await area.grant(100);
      await area.move(160);
      expect(area.scrollTo).not.toHaveBeenCalled();
      expect(area.canStart(100)).toBe(false);
      expect(area.track()).not.toHaveProp("data-scrolling");

      await fireEvent(area.viewport(), "scrollBeginDrag", scroll(0, false, overflowingSize));
      await area.setOffset(100);
      expect(area.root()).toHaveProp("data-scrolling", "");
      await area.momentumEnd(100, false);
      expect(area.root()).not.toHaveProp("data-scrolling");
      expect(area.scrollTo).not.toHaveBeenCalled();
    });

    it("finishes an active gesture when the thumb detaches from its mounted track", async () => {
      const area = await renderAxis();
      await area.grant(160);
      expect(area.scrollTo).toHaveBeenCalledWith({ y: 700, animated: false });
      expect(area.track()).toHaveProp("data-scrolling", "");

      await area.rerender({ thumb: false });
      expect(area.track()).not.toHaveProp("data-scrolling");
      area.scrollTo.mockClear();
      await area.move(180);
      expect(area.scrollTo).not.toHaveBeenCalled();
      expect(area.canStart(160)).toBe(false);

      await area.rerender({ thumb: true });
      await area.grant(10);
      expect(area.scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
    });

    it("finishes an active track gesture when its viewport detaches", async () => {
      const area = await renderAxis();
      await area.grant(160);
      expect(area.track()).toHaveProp("data-scrolling", "");
      await area.rerender({ viewport: false });
      expect(area.track()).not.toHaveProp("data-scrolling");
      expect(area.canStart(10)).toBe(false);
      expect(area.root()).not.toHaveProp("data-has-overflow-y");
      await area.rerender({ viewport: true });
      await area.setOffset(0);
      area.scrollTo.mockClear();
      await area.grant(160);
      expect(area.scrollTo).toHaveBeenCalledWith({ y: 700, animated: false });
    });

    it("marks the scroll area as scrolling when pressing the track", async () => {
      const area = await renderAxis();
      await area.grant(160);
      expect(area.scrollTo).toHaveBeenCalledTimes(1);
      expect(area.scrollTo).toHaveBeenCalledWith({ y: 700, animated: false });
      await area.momentumEnd(700, true);
      expect(area.track()).toHaveProp("data-scrolling", "");
      expect(area.root()).toHaveProp("data-scrolling", "");
    });

    it("clears track drag state on pointer cancel", async () => {
      const area = await renderAxis({ snapToInterval: 100 });
      await area.grant(160);
      expect(area.track()).toHaveProp("data-scrolling", "");
      await area.terminate();
      expect(area.track()).not.toHaveProp("data-scrolling");
      expect(area.viewport()).toHaveProp("snapToInterval", 100);
      await area.move(180);
      expect(area.scrollTo).toHaveBeenCalledTimes(1);
    });
  });

  describe("track click by axis", () => {
    it("scrolls down when clicking below the thumb on a vertical track", async () => {
      const area = await renderAxis();
      await area.grant(195);
      expect(area.scrollTo).toHaveBeenCalledWith({ y: 800, animated: false });
    });

    it("scrolls right when clicking the end of a horizontal LTR track", async () => {
      const area = await renderAxis({ horizontal: true });
      await area.grant(195);
      expect(area.scrollTo).toHaveBeenCalledWith({ x: 800, animated: false });
    });

    it("scrolls into the negative RTL range when clicking a horizontal RTL track", async () => {
      const area = await renderAxis({ horizontal: true, direction: "rtl" });
      await area.grant(5);
      expect(area.scrollTo).toHaveBeenCalledWith({ x: 800, animated: false });
    });

    it("maps Android RTL track and thumb gestures to physical ScrollView offsets", async () => {
      const platform = jest.replaceProperty(Platform, "OS", "android");
      try {
        const area = await renderAxis({ horizontal: true, direction: "rtl", offset: 800 });
        expect(area.root()).not.toHaveProp("data-overflow-x-start");
        expect(area.root()).toHaveProp("data-overflow-x-end", "");
        expect(area.thumb()).toHaveStyle({ start: 0 });

        await area.grant(180);
        await area.move(160);
        expect(area.scrollTo).toHaveBeenLastCalledWith({ x: 700, animated: false });
        await area.release(160);
        await area.setOffset(700);
        expect(area.thumb()).toHaveStyle({ start: 20 });
        expect(area.root()).toHaveProp("data-overflow-x-start", "");
        expect(area.root()).toHaveProp("data-overflow-x-end", "");

        await area.grant(5);
        expect(area.scrollTo).toHaveBeenLastCalledWith({ x: 0, animated: false });
        await area.setOffset(0);
        expect(area.root()).not.toHaveProp("data-overflow-x-end");
      } finally {
        platform.restore();
      }
    });
  });

  describe("scroll snap on track press", () => {
    it("does not snap the initial jump-to-click position", async () => {
      const stops = [0, 200, 400, 600, 800, 1000, 1200, 1400, 1600];
      const area = await renderAxis({
        horizontal: true,
        viewportWidth: 400,
        trackLength: 400,
        content: 2000,
        snapToOffsets: stops,
      });
      await area.grant(220);
      expect(area.viewport().props.snapToOffsets).toBeUndefined();
      expect(area.scrollTo.mock.calls).toEqual([[{ x: 900, animated: false }]]);
      await area.release(220);
      expect(area.viewport()).toHaveProp("snapToOffsets", stops);
      expect(area.scrollTo.mock.calls).toEqual([
        [{ x: 900, animated: false }],
        [{ x: 1000, animated: false }],
      ]);
    });

    it("settles Android RTL at the corresponding physical offset", async () => {
      const platform = jest.replaceProperty(Platform, "OS", "android");
      try {
        const area = await renderAxis({
          horizontal: true,
          direction: "rtl",
          offset: 1600,
          viewportWidth: 400,
          trackLength: 400,
          content: 2000,
          snapToOffsets: [0, 800, 1000, 1600],
        });
        await area.grant(180);
        expect(area.scrollTo.mock.calls).toEqual([[{ x: 700, animated: false }]]);
        await area.release(180);
        expect(area.scrollTo.mock.calls).toEqual([
          [{ x: 700, animated: false }],
          [{ x: 600, animated: false }],
        ]);
      } finally {
        platform.restore();
      }
    });
  });

  describe("non-positive thumb offset", () => {
    async function expectNoJump(trackLength: number, drag: boolean) {
      const area = await renderAxis({ trackLength, thumbLength: 16, offset: 400 });
      expect(area.thumb()).toHaveStyle({ height: 16 });
      expect(area.canStart(drag ? 0 : 5)).toBe(false);
      await area.grant(drag ? 0 : 5);
      if (drag) await area.move(5);
      expect(area.scrollTo).not.toHaveBeenCalled();
      expect(area.track()).not.toHaveProp("data-scrolling");
    }

    it("does not jump the scroll when dragging a thumb that fills the track", async () => {
      await expectNoJump(16, true);
    });

    it("does not jump the scroll when dragging a thumb taller than the track", async () => {
      await expectNoJump(10, true);
    });

    it("does not jump the scroll when clicking a track whose thumb fills the track", async () => {
      await expectNoJump(16, false);
    });

    it("does not jump the scroll when clicking a track whose thumb is taller than the track", async () => {
      await expectNoJump(10, false);
    });
  });
});

describe("<ScrollArea.Thumb />", () => {
  it("handles a thumb gesture when no viewport is mounted", async () => {
    const area = await renderAxis({ viewport: false });
    await area.grant(0);
    await area.move(20);
    expect(area.thumb()).toHaveStyle({ top: 0 });
    expect(area.thumb()).not.toHaveProp("data-scrolling");
    expect(area.scrollTo).not.toHaveBeenCalled();
    await area.release(20);
    expect(area.thumb()).not.toHaveProp("data-scrolling");
  });

  it("handles the scrollbar unmounting from a user pointer-move callback", async () => {
    const area = await renderAxis({ content: 0 });
    await area.rerender({ onPointerMove: () => void area.rerender({ track: false }) });
    await area.grant(0);
    await fireEvent(area.thumb(), "pointerMove", touch(20));
    expect(screen.queryByTestId("track", hidden)).toBeNull();
    expect(area.scrollTo).not.toHaveBeenCalled();
  });

  it("handles the viewport unmounting from a user pointer-up callback", async () => {
    const area = await renderAxis({ content: 0, snapToInterval: 100 });
    await area.rerender({ onPointerUp: () => void area.rerender({ viewport: false }) });
    await area.grant(0);
    await fireEvent(area.thumb(), "pointerUp", touch(0));
    expect(screen.queryByTestId("viewport")).toBeNull();
    expect(area.thumb()).not.toHaveProp("data-scrolling");
    expect(area.scrollTo).not.toHaveBeenCalled();
  });

  describe("horizontal dragging", () => {
    it("updates LTR scroll position and pointer capture state", async () => {
      const area = await renderAxis({ horizontal: true });
      await area.grant(20);
      expect(area.scrollTo).not.toHaveBeenCalled();
      await area.move(40);
      expect(area.scrollTo).toHaveBeenCalledWith({ x: 100, animated: false });
      // iOS Fabric emits onMomentumScrollEnd for a non-animated ScrollView command.
      await area.momentumEnd(100, true);
      expect(area.onMomentumScrollEnd).toHaveBeenCalledWith(
        expect.objectContaining({
          nativeEvent: expect.objectContaining({ responderIgnoreScroll: true }),
        }),
      );
      expect(area.track()).toHaveProp("data-scrolling", "");
      await area.release(40);
      expect(area.track()).not.toHaveProp("data-scrolling");
      await area.move(80);
      expect(area.scrollTo).toHaveBeenCalledTimes(1);
    });

    it("uses the negative RTL range and clears scrolling on pointer cancel", async () => {
      const area = await renderAxis({ horizontal: true, direction: "rtl" });
      await area.grant(180);
      await area.move(160);
      expect(area.scrollTo).toHaveBeenCalledWith({ x: 100, animated: false });
      await area.momentumEnd(100, true);
      expect(area.track()).toHaveProp("data-scrolling", "");
      await area.terminate();
      expect(area.track()).not.toHaveProp("data-scrolling");
    });
  });

  it("clears horizontal scrolling state on pointer cancel", async () => {
    const area = await renderAxis({ horizontal: true });
    await area.grant(0);
    await area.move(20);
    expect(area.scrollTo).toHaveBeenCalledWith({ x: 100, animated: false });
    expect(area.thumb()).toHaveProp("data-scrolling", "");
    await area.terminate();
    expect(area.track()).not.toHaveProp("data-scrolling");
    expect(area.thumb()).not.toHaveProp("data-scrolling");
  });

  it("ends a drag whose release was missed instead of scrolling on hover", async () => {
    const area = await renderAxis({ snapToInterval: 100 });
    await area.grant(0);
    await area.move(20);
    expect(area.scrollTo).toHaveBeenNthCalledWith(1, { y: 100, animated: false });
    await fireEvent(area.thumb(), "pointerMove", {
      nativeEvent: { pointerType: "mouse", pointerId: 2, buttons: 0, pageY: 60 },
    });
    expect(area.scrollTo).toHaveBeenCalledTimes(1);
    await area.move(60);
    expect(area.scrollTo).toHaveBeenNthCalledWith(2, { y: 300, animated: false });
    expect(area.thumb()).toHaveProp("data-scrolling", "");

    // RN terminates the responder when it loses the contact. Hover cannot continue it.
    await area.terminate();
    expect(area.thumb()).not.toHaveProp("data-scrolling");
    await fireEvent(area.thumb(), "pointerMove", {
      nativeEvent: { pointerType: "mouse", pointerId: 1, buttons: 0, pageY: 100 },
    });
    expect(area.scrollTo).toHaveBeenCalledTimes(2);
  });

  describe("scroll snap", () => {
    it("settles a moved interval thumb on release and only restores policy when canceled", async () => {
      const area = await renderAxis({ snapToInterval: 100 });
      await area.grant(20);
      await area.move(53);
      await area.terminate();
      expect(area.viewport()).toHaveProp("snapToInterval", 100);
      expect(area.scrollTo.mock.calls).toEqual([[{ y: 165, animated: false }]]);
      await area.grant(53);
      await area.move(67);
      await area.release(67);
      expect(area.scrollTo.mock.calls).toEqual([
        [{ y: 165, animated: false }],
        [{ y: 235, animated: false }],
        [{ y: 200, animated: false }],
      ]);
    });

    it("leaves an unsnapped track and ordinary viewport drags at the native offset", async () => {
      const area = await renderAxis();
      await area.grant(90);
      await area.release(90);
      expect(area.scrollTo.mock.calls).toEqual([[{ y: 350, animated: false }]]);
      await area.rerender({ snapToInterval: 100 });
      const viewport = area.viewport();
      await fireEvent(viewport, "scrollBeginDrag", scroll(350, false, overflowingSize));
      await area.setOffset(375);
      await fireEvent(viewport, "scrollEndDrag", scroll(375, false, overflowingSize));
      expect(area.viewport()).toHaveProp("snapToInterval", 100);
      expect(area.scrollTo).toHaveBeenCalledTimes(1);
    });

    it("preserves free scrolling outside the consumer's last offset", async () => {
      const area = await renderAxis({ snapToOffsets: [100, 200], snapToEnd: false });
      await area.grant(150);
      await area.release(150);
      expect(area.scrollTo.mock.calls).toEqual([[{ y: 650, animated: false }]]);
    });

    it("honors an intentional replacement viewport snap policy", async () => {
      const viewportRender = <ScrollView snapToInterval={75} />;
      const area = await renderAxis({ snapToInterval: 100, viewportRender });
      await area.grant(90);
      expect(area.viewport()).toHaveProp("snapToInterval", 75);
      await area.release(90);
      expect(area.viewport()).toHaveProp("snapToInterval", 75);
      expect(area.scrollTo.mock.calls).toEqual([[{ y: 350, animated: false }]]);
    });

    it("disables viewport scroll snap while dragging and restores it on release", async () => {
      const area = await renderAxis({ snapToInterval: 100 });
      expect(area.viewport()).toHaveProp("snapToInterval", 100);
      await area.grant(0);
      expect(area.viewport().props.snapToInterval).toBeUndefined();
      await area.release(0);
      expect(area.viewport()).toHaveProp("snapToInterval", 100);
    });

    it("restores viewport scroll snap on pointer cancel", async () => {
      const area = await renderAxis({ snapToInterval: 100 });
      await area.grant(0);
      expect(area.viewport().props.snapToInterval).toBeUndefined();
      await area.terminate();
      expect(area.viewport()).toHaveProp("snapToInterval", 100);
    });

    it("restores the latest snap offsets and paging policy when the thumb detaches", async () => {
      const area = await renderAxis({
        horizontal: true,
        snapToOffsets: [0, 160],
        pagingEnabled: true,
      });
      await area.grant(0);
      expect(area.viewport().props.snapToOffsets).toBeUndefined();
      await area.rerender({ snapToOffsets: undefined });
      expect(area.viewport().props.pagingEnabled).toBe(false);
      await area.rerender({ snapToOffsets: [0, 80] });
      expect(area.viewport().props.snapToOffsets).toBeUndefined();
      expect(area.viewport().props.pagingEnabled).toBe(false);
      await area.rerender({ snapToOffsets: [0, 80], thumb: false });
      expect(area.viewport()).toHaveProp("snapToOffsets", [0, 80]);
      await area.rerender({ snapToOffsets: undefined, thumb: false });
      expect(area.viewport()).toHaveProp("pagingEnabled", true);
    });

    it("ignores a second pointer while a drag is active", async () => {
      const area = await renderAxis({ snapToInterval: 100 });
      await area.grant(0);
      expect(area.viewport().props.snapToInterval).toBeUndefined();
      await area.move(20);
      expect(area.thumb()).toHaveProp("data-scrolling", "");
      await area.grant(0, 2);
      await area.release(0, 2);
      expect(area.viewport().props.snapToInterval).toBeUndefined();
      expect(area.thumb()).toHaveProp("data-scrolling", "");
      await area.move(40);
      expect(area.scrollTo).toHaveBeenLastCalledWith({ y: 200, animated: false });
      await area.release(40);
      expect(area.thumb()).not.toHaveProp("data-scrolling");
      expect(area.viewport()).toHaveProp("snapToInterval", 100);
    });
  });
});
