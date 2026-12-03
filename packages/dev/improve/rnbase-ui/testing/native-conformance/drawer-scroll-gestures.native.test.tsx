import { Drawer } from "@rnbase-ui/react/drawer";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import { flushOverlayCloseFocus, layoutDrawer, nativeDrawerPointer } from "#overlay-fixture";

type Direction = Drawer.Root.Props["swipeDirection"];

async function drawer(
  direction: Direction,
  horizontal: boolean,
  initialOffset = 0,
  snapPoints?: Drawer.Root.Props["snapPoints"],
) {
  const onOpenChange = jest.fn();
  const onSnapPointChange = jest.fn();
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
                  style={{ width: 40, height: 40 }}
                />
              }
            >
              <View style={horizontal ? { width: 120, height: 40 } : { width: 40, height: 120 }} />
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
  await layoutDrawer(scroll, viewport);
  await fireEvent.layout(popup, { x: 0, y: 0, width: 200, height: 200 });

  async function offset(value: number) {
    await fireEvent.scroll(scroll, {
      nativeEvent: {
        contentOffset: { x: horizontal ? value : 0, y: horizontal ? 0 : value },
        contentSize: { width: horizontal ? 120 : 40, height: horizontal ? 40 : 120 },
        layoutMeasurement: { width: 40, height: 40 },
      },
    });
  }
  await offset(initialOffset);

  function start(x: number, y: number) {
    return nativeDrawerPointer(viewport, "down", { clientX: x, clientY: y });
  }
  function move(x: number, y: number) {
    return nativeDrawerPointer(viewport, "move", { clientX: x, clientY: y });
  }
  async function release(x: number, y: number) {
    await nativeDrawerPointer(viewport, "up", { clientX: x, clientY: y });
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
    onOpenChange,
    onSnapPointChange,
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

describe("<Drawer.Viewport />", () => {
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

  it("allows horizontal swipe dismiss from a vertical scroll container", async () => {
    const { start, move, expectSwiping } = await drawer("right", false, 20);
    await start(0, 20);
    await move(20, 20);
    expectSwiping(true);
  });

  it("does not prevent a sub-slop first touchmove over cross-axis scrollable content", async () => {
    const { start, move, release, expectSwiping, onOpenChange } = await drawer("right", false);
    await start(100, 100);
    await move(100, 97);
    expectSwiping(false);
    await move(100, 60);
    expectSwiping(false);
    await release(100, 60);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("claims the gesture once the drawer axis passes the slop over cross-axis scrollable content", async () => {
    const { start, move, release, expectSwiping } = await drawer("right", false);
    await start(100, 100);
    await move(103, 101);
    expectSwiping(false);
    await move(112, 101);
    expectSwiping(true);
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
    const { start, move, release, expectSwiping, onOpenChange } = await drawer(
      direction,
      horizontal,
    );
    await start(horizontal ? 20 : 0, horizontal ? 0 : 20);
    await move(0, 0);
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
    const { start, move, release, expectSwiping, onOpenChange } = await drawer("down", false, 40);
    await start(10, 100);
    await move(10, 100);
    expectSwiping(false);
    await release(10, 100);
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
