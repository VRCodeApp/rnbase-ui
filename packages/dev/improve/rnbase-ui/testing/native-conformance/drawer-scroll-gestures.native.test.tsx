import { Drawer } from "@rnbase-ui/react/drawer";
import { PortalHost } from "@rnbase-ui/react/host";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Platform, ScrollView, StyleSheet, View } from "react-native";
import {
  flushOverlayCloseFocus,
  layoutDrawer,
  nativeBubble,
  nativeDrawerPointer,
  nativePublicHost,
} from "#overlay-fixture";

type Direction = Drawer.Root.Props["swipeDirection"];

async function drawer(
  direction: Direction,
  horizontal: boolean,
  initialOffset = 0,
  snapPoints?: Drawer.Root.Props["snapPoints"],
  { descendant = false, offsetFromProp = false, viewportSize = 40, contentSize = 120 } = {},
) {
  const initialOffsetProp = offsetFromProp
    ? { x: horizontal ? initialOffset : 0, y: horizontal ? 0 : initialOffset }
    : undefined;
  const contentWidth = horizontal ? contentSize : viewportSize;
  const contentHeight = horizontal ? viewportSize : contentSize;
  const onOpenChange = jest.fn();
  const onSnapPointChange = jest.fn();
  const onTouchMove = jest.fn();
  await render(
    <Drawer.Root
      open
      swipeDirection={direction}
      onOpenChange={onOpenChange}
      snapPoints={snapPoints}
      onSnapPointChange={onSnapPointChange}
    >
      <Drawer.Portal>
        <Drawer.Backdrop testID="backdrop" />
        <Drawer.Viewport testID="viewport">
          <Drawer.Popup testID="popup">
            <Drawer.Content
              render={
                <ScrollView
                  testID="scroll"
                  horizontal={horizontal}
                  contentOffset={initialOffsetProp}
                  onTouchMove={onTouchMove}
                  style={{ width: viewportSize, height: viewportSize }}
                />
              }
            >
              <View style={{ width: contentWidth, height: contentHeight }}>
                <View testID="artwork" collapsable={false} style={{ width: 20, height: 20 }} />
              </View>
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>,
  );
  const viewport = screen.getByTestId("viewport");
  const popup = screen.getByTestId("popup");
  const scroll = screen.getByTestId("scroll");
  const backdrop = screen.getByTestId("backdrop", { includeHiddenElements: true });
  await layoutDrawer(descendant ? screen.getByTestId("artwork") : scroll, viewport);
  await fireEvent.layout(popup, { x: 0, y: 0, width: 200, height: 200 });

  async function offset(value: number) {
    await fireEvent.scroll(scroll, {
      nativeEvent: {
        contentOffset: { x: horizontal ? value : 0, y: horizontal ? 0 : value },
        contentSize: { width: contentWidth, height: contentHeight },
        layoutMeasurement: { width: viewportSize, height: viewportSize },
      },
    });
  }
  if (initialOffsetProp) {
    await fireEvent.layout(scroll, { x: 0, y: 0, width: viewportSize, height: viewportSize });
    await fireEvent(scroll, "contentSizeChange", contentWidth, contentHeight);
  } else {
    await offset(initialOffset);
  }

  function start(x: number, y: number) {
    return nativeDrawerPointer(viewport, "down", { clientX: x, clientY: y });
  }
  async function move(x: number, y: number) {
    await nativeDrawerPointer(viewport, "move", { clientX: x, clientY: y });
    const point = { pageX: x, pageY: y };
    return nativeBubble(descendant ? screen.getByTestId("artwork") : scroll, "onTouchMove", {
      nativeEvent: { ...point, touches: [point] },
    });
  }
  async function release(x: number, y: number) {
    await nativeDrawerPointer(viewport, "up", { clientX: x, clientY: y, bubbleTouches: true });
    await flushOverlayCloseFocus();
  }
  function releaseWithoutMove(x: number, y: number) {
    return fireEvent(viewport, "responderRelease", {
      nativeEvent: { pageX: x, pageY: y, timestamp: Date.now() + 300 },
    });
  }
  function expectSwiping(swiping: boolean) {
    if (swiping) {
      expect(backdrop).toHaveProp("data-swiping", "");
      expect(popup).toHaveProp("data-swiping", "");
    } else {
      expect(backdrop).not.toHaveProp("data-swiping");
      expect(popup).not.toHaveProp("data-swiping");
    }
  }
  function expectHorizontalPosition(value: number) {
    expect(StyleSheet.flatten(popup.props.style)?.transform).toEqual([{ translateX: value }]);
  }
  return {
    offset,
    start,
    move,
    release,
    releaseWithoutMove,
    scroll,
    viewport,
    onOpenChange,
    onSnapPointChange,
    onTouchMove,
    popup,
    expectSwiping,
    expectHorizontalPosition,
  };
}

it("keeps an unattributed snap gesture with a cross-axis native ScrollView", async () => {
  const { start, move, release, expectSwiping, onSnapPointChange, onOpenChange } = await drawer(
    "down",
    true,
    30,
    ["200px", "100px"],
  );
  await start(100, 10);
  await move(120, 12);
  await move(200, 20);
  await move(240, 55);
  expectSwiping(false);
  await release(240, 55);
  expect(onSnapPointChange).not.toHaveBeenCalled();
  expect(onOpenChange).not.toHaveBeenCalled();
});

it.each([
  { name: "cross-axis", horizontal: true, offset: 30, x: 180, dismiss: false },
  { name: "away from the dismiss edge", horizontal: false, offset: 30, x: 0, dismiss: false },
  { name: "at the dismiss edge", horizontal: false, offset: 0, x: 0, dismiss: true },
])(
  "honors ScrollView ownership on a release without an earlier move ($name)",
  async ({ horizontal, offset, x, dismiss }) => {
    const { start, releaseWithoutMove, onOpenChange, onSnapPointChange } = await drawer(
      "down",
      horizontal,
      offset,
      ["100px", "200px"],
    );
    await start(0, 0);
    await releaseWithoutMove(x, 145);
    if (dismiss) {
      expect(onSnapPointChange).toHaveBeenCalledWith(
        null,
        expect.objectContaining({ reason: "swipe" }),
      );
      expect(onOpenChange).toHaveBeenCalledWith(
        false,
        expect.objectContaining({ reason: "swipe" }),
      );
    } else {
      expect(onSnapPointChange).not.toHaveBeenCalled();
      expect(onOpenChange).not.toHaveBeenCalled();
    }
  },
);

it("does not let a decisive drawer release overtake a committed cross-axis scroll", async () => {
  const { start, move, scroll, releaseWithoutMove, onOpenChange, expectSwiping } = await drawer(
    "right",
    false,
  );
  await start(100, 100);
  await move(100, 97);
  await fireEvent(scroll, "scrollBeginDrag", {
    nativeEvent: { contentOffset: { x: 0, y: 4 } },
  });
  await nativeBubble(scroll, "onTouchEnd", { nativeEvent: { touches: [] } });
  await releaseWithoutMove(245, 96);
  expectSwiping(false);
  expect(onOpenChange).not.toHaveBeenCalled();
});

describe("<Drawer.Viewport />", () => {
  it("starts a swipe away from the page scroll edge when the body is a scroll container", async () => {
    const onBackgroundScroll = jest.fn();
    await render(
      <PortalHost>
        <ScrollView testID="page" style={{ height: 400 }} onScroll={onBackgroundScroll}>
          <View style={{ height: 800 }} />
        </ScrollView>
        <Drawer.Root open modal={false} snapPoints={["300px", "100px"]}>
          <Drawer.Portal>
            <Drawer.Backdrop testID="backdrop" />
            <Drawer.Viewport testID="viewport">
              <Drawer.Popup testID="popup">
                <View testID="handle" style={{ height: 100 }} />
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      </PortalHost>,
    );
    const viewport = screen.getByTestId("viewport");
    const popup = screen.getByTestId("popup");
    const backdrop = screen.getByTestId("backdrop", { includeHiddenElements: true });
    const backgroundGeometry = {
      contentOffset: { x: 0, y: 0 },
      contentSize: { width: 320, height: 800 },
      layoutMeasurement: { width: 320, height: 400 },
    };
    await fireEvent.scroll(screen.getByTestId("page"), { nativeEvent: backgroundGeometry });
    expect(onBackgroundScroll).toHaveBeenCalledWith(
      expect.objectContaining({ nativeEvent: expect.objectContaining(backgroundGeometry) }),
    );
    onBackgroundScroll.mockClear();
    await layoutDrawer(screen.getByTestId("handle"), viewport);
    await fireEvent.layout(popup, { x: 0, y: 100, width: 320, height: 300 });
    expect(popup).toHaveStyle({ transform: [{ translateY: 0 }] });

    await nativeDrawerPointer(viewport, "down", { clientX: 20, clientY: 180 });
    await nativeDrawerPointer(viewport, "move", { clientX: 20, clientY: 150 });
    expect(backdrop).toHaveProp("data-swiping", "");
    expect(popup).toHaveStyle({ transform: [{ translateY: -Math.sqrt(30) }] });
    await nativeDrawerPointer(viewport, "up", { clientX: 20, clientY: 150 });
    await flushOverlayCloseFocus();
    expect(backdrop).not.toHaveProp("data-swiping");
    expect(onBackgroundScroll).not.toHaveBeenCalled();
  });

  it("prevents page scrolling for a non-overflowing touch scroll container", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    const { start, move, scroll, expectSwiping, viewport, onOpenChange } = await drawer(
      "down",
      false,
    );
    await start(0, 100);
    expect(scroll).toHaveProp("scrollEnabled", false);

    await fireEvent(scroll, "contentSizeChange", 40, 40);
    await move(0, 80);
    await move(0, 60);
    expect(scroll).toHaveProp("scrollEnabled", false);
    expectSwiping(false);
    expect(onOpenChange).not.toHaveBeenCalled();
    await nativeBubble(scroll, "onTouchEnd", { nativeEvent: { touches: [] } });
    expect(scroll.props.scrollEnabled).not.toBe(false);
    await nativeDrawerPointer(viewport, "up", { clientX: 0, clientY: 60 });
  });

  it("keeps a claimed scroll-edge swipe moving through non-cancelable events", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    const { start, move, popup, scroll, viewport, expectSwiping, onOpenChange } = await drawer(
      "down",
      false,
    );
    await start(0, 100);
    await move(0, 120);
    expectSwiping(true);
    expect(popup).toHaveStyle({ transform: [{ translateY: 20 }] });
    expect(scroll).toHaveProp("scrollEnabled", false);

    await fireEvent(scroll, "scrollBeginDrag", {
      nativeEvent: { contentOffset: { x: 0, y: 0 } },
    });
    await move(0, 130);
    expect(popup).toHaveStyle({ transform: [{ translateY: 30 }] });
    expect(scroll).toHaveProp("scrollEnabled", false);
    await move(0, 140);
    expect(popup).toHaveStyle({ transform: [{ translateY: 40 }] });
    expect(scroll).toHaveProp("scrollEnabled", false);

    await nativeDrawerPointer(viewport, "cancel", { clientX: 0, clientY: 140 });
    expectSwiping(false);
    expect(scroll.props.scrollEnabled).not.toBe(false);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("yields the gesture when the browser commits to a native cross-axis scroll", async () => {
    const { start, move, release, scroll, expectSwiping, onOpenChange } = await drawer(
      "right",
      false,
    );
    await start(100, 100);
    await move(100, 97);
    expectSwiping(false);
    await fireEvent(scroll, "scrollBeginDrag", {
      nativeEvent: { contentOffset: { x: 0, y: 4 } },
    });
    await move(140, 96);
    expectSwiping(false);
    await release(140, 96);
    expect(onOpenChange).not.toHaveBeenCalled();

    await fireEvent(scroll, "scrollEndDrag", {
      nativeEvent: { contentOffset: { x: 0, y: 4 } },
    });
    await start(100, 100);
    await move(140, 100);
    expectSwiping(true);
    await release(140, 100);
  });

  it("keeps driving a claimed drag through a non-cancelable touchmove", async () => {
    const { start, move, release, scroll, expectHorizontalPosition, expectSwiping } = await drawer(
      "right",
      false,
    );
    await start(100, 100);
    await move(150, 100);
    expectSwiping(true);
    expectHorizontalPosition(50);
    await move(200, 100);
    expectHorizontalPosition(100);

    // A native ScrollView can deliver its begin-drag event after responder grant.
    await fireEvent(scroll, "scrollBeginDrag", {
      nativeEvent: { contentOffset: { x: 0, y: 1 } },
    });
    await move(250, 100);
    expectHorizontalPosition(150);
    await move(300, 100);
    expectHorizontalPosition(200);
    await release(300, 100);
    expectSwiping(false);
  });

  it("prevents touchmove when a scrollable ancestor wraps the popup at the top", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    await render(
      <Drawer.Root open modal={false} swipeDirection="down">
        <Drawer.Portal>
          <Drawer.Backdrop testID="backdrop" />
          <Drawer.Viewport testID="viewport">
            <Drawer.Content render={<ScrollView testID="ancestor" style={{ height: 40 }} />}>
              <Drawer.Popup testID="popup">
                <Drawer.Content>
                  <View testID="item" style={{ height: 120 }} />
                </Drawer.Content>
              </Drawer.Popup>
            </Drawer.Content>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );
    const viewport = screen.getByTestId("viewport");
    const item = screen.getByTestId("item");
    const scroll = screen.getByTestId("ancestor");
    const backdrop = screen.getByTestId("backdrop", { includeHiddenElements: true });
    await layoutDrawer(item, viewport);
    async function offset(y: number) {
      await fireEvent.scroll(scroll, {
        nativeEvent: {
          contentOffset: { x: 0, y },
          contentSize: { width: 200, height: 120 },
          layoutMeasurement: { width: 200, height: 40 },
        },
      });
    }
    await offset(40);
    await nativeDrawerPointer(viewport, "down", { clientX: 0, clientY: 0 });
    await nativeDrawerPointer(viewport, "move", { clientX: 0, clientY: 10 });
    expect(scroll.props.scrollEnabled).not.toBe(false);
    expect(backdrop).not.toHaveProp("data-swiping");
    await nativeDrawerPointer(viewport, "up", { clientX: 0, clientY: 10 });

    await offset(0);
    await nativeDrawerPointer(viewport, "down", { clientX: 0, clientY: 0 });
    await nativeDrawerPointer(viewport, "move", { clientX: 0, clientY: 10 });
    expect(scroll).toHaveProp("scrollEnabled", false);
    expect(backdrop).toHaveProp("data-swiping", "");
    await nativeDrawerPointer(viewport, "cancel", { clientX: 0, clientY: 10 });
    expect(scroll.props.scrollEnabled).not.toBe(false);
  });

  async function plainViewport(onOpenChange?: Drawer.Root.Props["onOpenChange"]) {
    await render(
      <Drawer.Root open modal={false} swipeDirection="down" onOpenChange={onOpenChange}>
        <Drawer.Portal>
          <Drawer.Backdrop testID="backdrop" />
          <Drawer.Viewport testID="viewport">
            <Drawer.Popup testID="popup">
              <Drawer.Content>Drawer</Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );
    const popup = screen.getByTestId("popup");
    const viewport = screen.getByTestId("viewport");
    const backdrop = screen.getByTestId("backdrop", { includeHiddenElements: true });
    await layoutDrawer(popup, viewport);
    return { popup, viewport, backdrop };
  }

  it("prevents touchmove when there is no scroll container", async () => {
    const { popup, viewport, backdrop } = await plainViewport();
    await nativeDrawerPointer(viewport, "down", { clientX: 0, clientY: 0 });
    expect(backdrop).not.toHaveProp("data-swiping");
    await nativeDrawerPointer(viewport, "move", { clientX: 0, clientY: 10 });
    expect(backdrop).toHaveProp("data-swiping", "");
    expect(popup).toHaveStyle({ transform: [{ translateY: 10 }] });
    await nativeDrawerPointer(viewport, "cancel", { clientX: 0, clientY: 10 });
    expect(backdrop).not.toHaveProp("data-swiping");
  });

  it("falls back to the viewport when a touch event has no element target", async () => {
    const { popup, viewport, backdrop } = await plainViewport();
    const start = { pageX: 0, pageY: 100, identifier: 1, timestamp: 1 };
    const point = { ...start, pageY: 140, timestamp: 17 };
    await fireEvent(viewport, "touchStart", {
      target: null,
      nativeEvent: { ...start, touches: [start] },
    });
    const move = { nativeEvent: { ...point, touches: [point] } };
    expect(await fireEvent(viewport, "moveShouldSetResponder", move)).toBe(true);
    await fireEvent(viewport, "responderGrant", move);
    expect(backdrop).toHaveProp("data-swiping", "");
    expect(popup).toHaveStyle({ transform: [{ translateY: 40 }] });
    await fireEvent(viewport, "responderTerminate", move);
  });

  it("does not hijack cross-axis gestures from mixed-axis scroll containers", async () => {
    const onSnapPointChange = jest.fn();
    const crossMove = jest.fn();
    await render(
      <Drawer.Root
        open
        modal={false}
        snapPoints={["100px", "200px"]}
        onSnapPointChange={onSnapPointChange}
      >
        <Drawer.Portal>
          <Drawer.Backdrop testID="backdrop" />
          <Drawer.Viewport testID="viewport">
            <Drawer.Popup testID="popup">
              <Drawer.Content render={<ScrollView testID="vertical" style={{ height: 40 }} />}>
                <ScrollView
                  horizontal
                  testID="horizontal"
                  onTouchMove={crossMove}
                  style={{ width: 40, height: 40 }}
                >
                  <View testID="leaf" style={{ width: 120, height: 40 }} />
                </ScrollView>
                <View style={{ height: 80 }} />
              </Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );
    const leaf = screen.getByTestId("leaf");
    const horizontal = screen.getByTestId("horizontal");
    const viewport = screen.getByTestId("viewport");
    const backdrop = screen.getByTestId("backdrop", { includeHiddenElements: true });
    await layoutDrawer(leaf, viewport);
    await fireEvent.layout(screen.getByTestId("popup"), { x: 0, y: 0, width: 320, height: 200 });
    await fireEvent.scroll(screen.getByTestId("vertical"), {
      nativeEvent: {
        contentOffset: { x: 0, y: 0 },
        contentSize: { width: 40, height: 120 },
        layoutMeasurement: { width: 40, height: 40 },
      },
    });
    await fireEvent.scroll(horizontal, {
      nativeEvent: {
        contentOffset: { x: 40, y: 0 },
        contentSize: { width: 120, height: 40 },
        layoutMeasurement: { width: 40, height: 40 },
      },
    });
    await nativeDrawerPointer(viewport, "down", { clientX: 40, clientY: 0 });
    await nativeDrawerPointer(viewport, "move", { clientX: 10, clientY: 20 });
    const point = { pageX: 10, pageY: 20 };
    const moved = await nativeBubble(leaf, "onTouchMove", {
      nativeEvent: { ...point, touches: [point] },
    });
    expect(moved.defaultPrevented).toBe(false);
    expect(crossMove).toHaveBeenCalledTimes(1);
    expect(backdrop).not.toHaveProp("data-swiping");

    await fireEvent(horizontal, "scrollBeginDrag", {
      nativeEvent: { contentOffset: { x: 70, y: 0 } },
    });
    await nativeDrawerPointer(viewport, "move", { clientX: 10, clientY: 145 });
    expect(backdrop).not.toHaveProp("data-swiping");
    await nativeDrawerPointer(viewport, "up", { clientX: 10, clientY: 145 });
    expect(onSnapPointChange).not.toHaveBeenCalled();
  });

  it("leaves pinch-zoom touchmove to the browser", async () => {
    const handle = jest.fn();
    const { popup, viewport, backdrop } = await plainViewport(handle);
    await nativeDrawerPointer(viewport, "down", { clientX: 0, clientY: 100 });
    const target = nativePublicHost(popup)._nativeTag;
    for (const y of [80, 142]) {
      const first = { pageX: 0, pageY: y, identifier: 1, target };
      const second = { pageX: 20, pageY: y, identifier: 2, target };
      const nativeEvent = { ...first, touches: [first, second] };
      const move = await nativeBubble(popup, "onTouchMove", { nativeEvent });
      expect(move.defaultPrevented).toBe(false);
      expect(await fireEvent(viewport, "moveShouldSetResponder", { nativeEvent })).toBe(false);
      expect(backdrop).not.toHaveProp("data-swiping");
    }
    expect(handle).not.toHaveBeenCalled();
    await nativeDrawerPointer(viewport, "down", { clientX: 0, clientY: 100 });
    await nativeDrawerPointer(viewport, "move", { clientX: 0, clientY: 142 });
    expect(backdrop).toHaveProp("data-swiping", "");
    await nativeDrawerPointer(viewport, "cancel", { clientX: 0, clientY: 142 });
  });

  it("scrolls instead of swiping when a touch drag starts on an SVG inside scrolled content", async () => {
    const { start, move, expectSwiping, onTouchMove } = await drawer("down", false, 40, undefined, {
      descendant: true,
    });
    await start(0, 0);
    const event = await move(0, 40);
    expect(event.defaultPrevented).toBe(false);
    expect(onTouchMove).toHaveBeenCalledTimes(1);
    expectSwiping(false);
  });

  it("dismisses with a touch swipe down that starts on an SVG inside a top-edge scroll container", async () => {
    const { start, move, release, expectSwiping, onOpenChange } = await drawer(
      "down",
      false,
      0,
      undefined,
      { descendant: true },
    );
    await start(0, 0);
    await move(0, 140);
    expectSwiping(true);
    await release(0, 140);
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "swipe" }));
  });

  it("prevents touchmove at scroll top when swiping down on scrollable content", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    const { start, move, release, scroll, expectSwiping } = await drawer("down", false, 0);
    expect(scroll.props.scrollEnabled).not.toBe(false);
    await start(0, 0);
    await move(0, 10);
    expect(scroll).toHaveProp("scrollEnabled", false);
    expectSwiping(true);
    await release(0, 10);
    expect(scroll.props.scrollEnabled).not.toBe(false);
  });

  it("prevents touchmove at scroll bottom when swiping up on scrollable content", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    const { start, move, release, scroll, expectSwiping } = await drawer("up", false, 80);
    await start(0, 20);
    await move(0, 10);
    expect(scroll).toHaveProp("scrollEnabled", false);
    expectSwiping(true);
    await release(0, 10);
    expect(scroll.props.scrollEnabled).not.toBe(false);
  });

  it("allows touchmove when scrolling down from scroll top", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    const { start, move, onTouchMove, scroll, expectSwiping } = await drawer("down", false, 0);
    await start(0, 0);
    const event = await move(0, -10);
    expect(event.defaultPrevented).toBe(false);
    expect(onTouchMove).toHaveBeenCalledTimes(1);
    expect(scroll.props.scrollEnabled).not.toBe(false);
    expectSwiping(false);
  });

  it("does not start an opposite-direction swipe from scroll bottom for down drawers with snap points", async () => {
    const { start, move, release, expectSwiping, onSnapPointChange } = await drawer(
      "down",
      false,
      80,
      ["100px", 1],
    );
    await start(0, 40);
    const event = await move(0, 20);
    expect(event.defaultPrevented).toBe(false);
    expectSwiping(false);
    await release(0, 20);
    expect(onSnapPointChange).not.toHaveBeenCalled();
  });

  it("does not start an opposite-direction swipe from scroll right edge for right drawers", async () => {
    const { start, move, release, expectSwiping, onOpenChange } = await drawer("right", true, 80);
    await start(40, 0);
    const event = await move(20, 0);
    expect(event.defaultPrevented).toBe(false);
    expectSwiping(false);
    await release(20, 0);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("starts swipe-to-dismiss after a scrollable container reaches the dismiss edge", async () => {
    const { offset, start, move, release, expectSwiping } = await drawer("down", false, 30);
    await start(0, 30);
    await move(0, 40);
    expectSwiping(false);
    await offset(0);
    await move(0, 50);
    expectSwiping(true);
    await release(0, 50);
    expectSwiping(false);
  });

  async function assertEdgeDismissal(
    direction: Direction,
    horizontal: boolean,
    offset: number,
    startPoint: [number, number],
    endPoint: [number, number],
  ) {
    const { start, move, release, expectSwiping, onOpenChange } = await drawer(
      direction,
      horizontal,
      offset,
      undefined,
      { offsetFromProp: true },
    );
    await start(...startPoint);
    await move(...endPoint);
    expectSwiping(true);
    await release(...endPoint);
    expectSwiping(false);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "swipe" }));
  }

  it("dismisses from a top-edge scroll container with a touch swipe down", async () => {
    await assertEdgeDismissal("down", false, 0, [0, 0], [0, 140]);
  });

  it("dismisses from a bottom-edge scroll container with a touch swipe up", async () => {
    await assertEdgeDismissal("up", false, 80, [0, 140], [0, 0]);
  });

  it("dismisses from a left-edge horizontal scroll container with a touch swipe right", async () => {
    await assertEdgeDismissal("right", true, 0, [0, 0], [140, 0]);
  });

  it("dismisses from a right-edge horizontal scroll container with a touch swipe left", async () => {
    await assertEdgeDismissal("left", true, 80, [140, 0], [0, 0]);
  });

  it("preserves the first scroll at an initial non-edge content offset", async () => {
    const { start, move, release, expectSwiping, onOpenChange } = await drawer(
      "down",
      false,
      30,
      undefined,
      { offsetFromProp: true },
    );
    await start(0, 30);
    await move(0, 50);
    expectSwiping(false);
    await release(0, 50);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("allows horizontal swipe dismiss from a vertical scroll container", async () => {
    const { start, move, expectSwiping } = await drawer("right", false, 20);
    await start(0, 20);
    await move(20, 20);
    expectSwiping(true);
  });

  it("does not prevent a sub-slop first touchmove over cross-axis scrollable content", async () => {
    const { start, move, release, expectSwiping, onOpenChange, onTouchMove } = await drawer(
      "right",
      false,
    );
    await start(100, 100);
    expect((await move(100, 97)).defaultPrevented).toBe(false);
    expectSwiping(false);
    expect((await move(100, 60)).defaultPrevented).toBe(false);
    expect(onTouchMove).toHaveBeenCalledTimes(2);
    expectSwiping(false);
    await release(100, 60);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("claims the gesture once the drawer axis passes the slop over cross-axis scrollable content", async () => {
    const { start, move, release, expectSwiping, expectHorizontalPosition } = await drawer(
      "right",
      false,
    );
    await start(100, 100);
    expect((await move(103, 101)).defaultPrevented).toBe(false);
    expectSwiping(false);
    expectHorizontalPosition(0);
    await move(112, 101);
    expectSwiping(true);
    expectHorizontalPosition(12);
    await release(112, 101);
    expectSwiping(false);
  });

  it("keeps tracking the finger when a claimed drag returns inside the slop", async () => {
    const { start, move, release, expectSwiping, expectHorizontalPosition } = await drawer(
      "right",
      false,
    );
    await start(100, 100);
    await move(120, 100);
    await move(150, 100);
    expectHorizontalPosition(50);
    await move(103, 100);
    expectSwiping(true);
    expectHorizontalPosition(3);
    await release(103, 100);
    expectSwiping(false);
  });

  it("does not lock vertical swipe after minor cross-axis jitter in down drawers", async () => {
    const { start, move, expectSwiping } = await drawer("down", true);
    await start(0, 0);
    await move(4, 3);
    expectSwiping(false);
    await move(4, 28);
    expectSwiping(true);
  });

  async function assertCrossAxisRetained(direction: Direction, horizontal: boolean) {
    const { start, move, release, expectSwiping, onOpenChange, onTouchMove } = await drawer(
      direction,
      horizontal,
    );
    await start(horizontal ? 20 : 0, horizontal ? 0 : 20);
    expect((await move(0, 0)).defaultPrevented).toBe(false);
    expect(onTouchMove).toHaveBeenCalledTimes(1);
    expectSwiping(false);
    await release(0, 0);
    expect(onOpenChange).not.toHaveBeenCalled();
  }

  it("does not block vertical scrolling in right drawers when only vertical overflow exists", async () => {
    await assertCrossAxisRetained("right", false);
  });

  it("does not block vertical scrolling in left drawers when only vertical overflow exists", async () => {
    await assertCrossAxisRetained("left", false);
  });

  it("does not block horizontal scrolling in down drawers when only horizontal overflow exists", async () => {
    await assertCrossAxisRetained("down", true);
  });

  it("does not block horizontal scrolling in up drawers when only horizontal overflow exists", async () => {
    await assertCrossAxisRetained("up", true);
  });

  it("does not claim a stationary touch in overflowing content", async () => {
    const { start, move, release, expectSwiping, onOpenChange, onTouchMove } = await drawer(
      "down",
      false,
      0,
      undefined,
      { viewportSize: 100, contentSize: 300 },
    );
    await start(0, 100);
    expect((await move(0, 100)).defaultPrevented).toBe(false);
    expect(onTouchMove).toHaveBeenCalledTimes(1);
    expectSwiping(false);
    await release(0, 100);
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
