import * as React from "react";
import { Drawer } from "@rnbase-ui/react/drawer";
import { Slider } from "@rnbase-ui/react/slider";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import {
  flushOverlayCloseFocus,
  layoutDrawer,
  nativeBubble,
  nativeDrawerPointer,
  nativeDrawerSteps,
  nativePublicHost,
  withNativeHostAncestors,
} from "#overlay-fixture";

type Direction = "down" | "right";
type Axis = "x" | "y";

afterEach(() => jest.restoreAllMocks());
afterAll(flushOverlayCloseFocus);

async function openDrawer(
  direction: Direction,
  target: React.ReactNode,
  snapPoints?: Drawer.Root.Props["snapPoints"],
  height = snapPoints ? 360 : 100,
  onPopupTouchMove?: Drawer.Popup.Props["onTouchMove"],
) {
  const onOpenChange = jest.fn();
  const onSnapPointChange = jest.fn();
  await render(
    <Drawer.Root
      open
      swipeDirection={direction}
      snapPoints={snapPoints}
      onOpenChange={onOpenChange}
      onSnapPointChange={onSnapPointChange}
    >
      <Drawer.Portal>
        <Drawer.Backdrop testID="backdrop" />
        <Drawer.Viewport testID="viewport">
          <Drawer.Popup
            testID="popup"
            style={{ width: 100, height }}
            onTouchMove={onPopupTouchMove}
          >
            {target}
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>,
  );
  const viewport = screen.getByTestId("viewport");
  const popup = screen.getByTestId("popup");
  const backdrop = screen.getByTestId("backdrop", { includeHiddenElements: true });
  const origin = screen.getByTestId("target");
  await layoutDrawer(origin, viewport);
  await fireEvent.layout(popup, {
    x: 0,
    y: 0,
    width: 100,
    height,
  });
  const axis = direction === "down" ? "translateY" : "translateX";
  const activeOffset = snapPoints ? 160 : 0;

  async function swipe(
    points: [number, number][],
    onMove?: (index: number) => void,
    release?: { point: [number, number]; time: number },
    touchTarget = origin,
  ) {
    await nativeDrawerPointer(viewport, "down", { clientX: 100, clientY: 100, timeStamp: 100 });
    for (const [index, [x, y]] of points.entries()) {
      await nativeBubble(touchTarget, "onTouchMove", {
        nativeEvent: { pageX: x, pageY: y, touches: [{ pageX: x, pageY: y }] },
      });
      await nativeDrawerPointer(viewport, "move", {
        clientX: x,
        clientY: y,
        timeStamp: 120 + index * 20,
      });
      onMove?.(index);
    }
    const [x, y] = release?.point ?? points[points.length - 1]!;
    await nativeDrawerPointer(viewport, "up", {
      clientX: x,
      clientY: y,
      timeStamp: release?.time ?? 140 + points.length * 20,
    });
    await flushOverlayCloseFocus();
  }

  function expectResting() {
    expect(backdrop).not.toHaveProp("data-swiping");
    expect(popup).not.toHaveProp("data-swiping");
    expect(popup).toHaveStyle({ transform: [{ [axis]: activeOffset }] });
  }

  return {
    viewport,
    popup,
    backdrop,
    origin,
    swipe,
    expectResting,
    onOpenChange,
    onSnapPointChange,
  };
}

describe("<Drawer.Viewport />", () => {
  it.each([
    { marker: true, rests: true },
    { marker: "y", rests: true },
    { marker: "x", rests: false },
    { marker: undefined, rests: false },
  ] as const)(
    "honors a swipe ignore marker of $marker on a plain ancestor View",
    async ({ marker, rests }) => {
      const drawer = await openDrawer(
        "down",
        <View data-base-ui-swipe-ignore={marker}>
          <View testID="target" />
        </View>,
      );
      // The test renderer exposes neither Fabric's host ancestry nor a public host's props.
      const hosts: object[] = [];
      for (let node = drawer.origin; node?.unstable_fiber?.return?.stateNode; node = node.parent!) {
        const host = nativePublicHost(node);
        Object.defineProperty(host, "__internalInstanceHandle", {
          configurable: true,
          value: { stateNode: { canonical: { currentProps: node.props } } },
        });
        hosts.push(host);
      }
      // A 40-point release settles back, so read the drawer while the contact is still down.
      await withNativeHostAncestors(drawer.origin, async () => {
        await drawer.swipe([[100, 140]], () => {
          if (rests) drawer.expectResting();
          else expect(drawer.popup).not.toHaveStyle({ transform: [{ translateY: 0 }] });
        });
      });
      for (const host of hosts) Reflect.deleteProperty(host, "__internalInstanceHandle");
      expect(drawer.onOpenChange).toHaveBeenCalledTimes(rests ? 0 : 1);
    },
  );

  async function checkNativeInputSelection(multiline: boolean) {
    const onSelectionChange = jest.fn();
    const onTouchMove = jest.fn();
    const { origin, swipe, expectResting, backdrop, popup, onOpenChange } = await openDrawer(
      "down",
      <TextInput
        testID="target"
        defaultValue="alpha bravo charlie"
        multiline={multiline}
        onSelectionChange={onSelectionChange}
      />,
      undefined,
      375,
      onTouchMove,
    );
    await fireEvent(origin, "focus", { nativeEvent: { target: 1 } });
    await fireEvent(origin, "selectionChange", {
      nativeEvent: { selection: { start: 6, end: 11 } },
    });
    // UIKit can deliver a handle drag to the popup rather than the input.
    const viewport = screen.getByTestId("viewport");
    await layoutDrawer(popup, viewport);
    await swipe([[114, 149]], expectResting, { point: [114, 149], time: 1090 }, popup);
    await fireEvent(origin, "selectionChange", {
      nativeEvent: { selection: { start: 6, end: 13 } },
    });
    expect(onSelectionChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        nativeEvent: expect.objectContaining({ selection: { start: 6, end: 13 } }),
      }),
    );
    expect(onTouchMove).toHaveBeenCalledTimes(1);
    expectResting();
    expect(onOpenChange).not.toHaveBeenCalled();

    await fireEvent(origin, "selectionChange", {
      nativeEvent: { selection: { start: 13, end: 13 } },
    });
    await swipe(
      [[114, 149]],
      () => {
        expect(backdrop).toHaveProp("data-swiping", "");
        expect(popup).toHaveStyle({ transform: [{ translateY: 49 }] });
      },
      { point: [114, 149], time: 1090 },
      popup,
    );
    expectResting();
    expect(onOpenChange).not.toHaveBeenCalled();
  }

  it("does not start swiping when adjusting input selection handles", async () => {
    await checkNativeInputSelection(false);
  });

  it("does not start swiping when adjusting textarea selection handles", async () => {
    await checkNativeInputSelection(true);
  });

  it("allows clicks on non-interactive elements without data-base-ui-swipe-ignore", async () => {
    const onActivate = jest.fn();
    const { origin, swipe, expectResting, onOpenChange } = await openDrawer(
      "down",
      <Pressable testID="target" onPress={onActivate} />,
    );
    expect(origin.props.accessibilityRole).toBeUndefined();
    await swipe([[100, 100]]);
    await fireEvent.press(origin);
    expect(onActivate).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();
    expectResting();
  });

  it("does not start touch swipes from elements with data-base-ui-swipe-ignore", async () => {
    const { swipe, expectResting, onOpenChange } = await openDrawer(
      "down",
      <Drawer.Content testID="target" data-base-ui-swipe-ignore />,
    );
    await swipe([[100, 140]], expectResting);
    expectResting();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  describe("data-base-ui-swipe-ignore axis values", () => {
    it.each([
      ["down", "y", [100, 140]],
      ["right", "x", [140, 100]],
    ] as [Direction, Axis, [number, number]][])(
      'ignores %s touch swipes from elements with the drawer axis value "%s"',
      async (direction, axis, end) => {
        const onTouchMove = jest.fn();
        const { swipe, expectResting, onOpenChange } = await openDrawer(
          direction,
          <Drawer.Content
            testID="target"
            data-base-ui-swipe-ignore={axis}
            onTouchMove={onTouchMove}
          />,
        );
        await swipe([end], expectResting);
        expect(onTouchMove).toHaveBeenCalledTimes(1);
        expect(onOpenChange).not.toHaveBeenCalled();
      },
    );

    it.each([
      ["down", "x", [103, 101], [140, 104]],
      ["right", "y", [101, 103], [104, 140]],
    ] as [Direction, Axis, [number, number], [number, number]][])(
      'hands cross-axis drags in %s drawers to elements with the value "%s"',
      async (direction, axis, ambiguous, crossAxis) => {
        const onTouchMove = jest.fn();
        const { swipe, expectResting, onOpenChange } = await openDrawer(
          direction,
          <Drawer.Content
            testID="target"
            data-base-ui-swipe-ignore={axis}
            onTouchMove={onTouchMove}
          />,
        );
        await swipe([ambiguous, crossAxis], expectResting);
        expect(onTouchMove).toHaveBeenCalledTimes(2);
        expect(onOpenChange).not.toHaveBeenCalled();
      },
    );

    it.each(["marked", "scrollable"] as const)(
      "does not swipe or settle snap points while a %s cross-axis target handles the drag",
      async (kind) => {
        const onTouchMove = jest.fn();
        const target =
          kind === "marked" ? (
            <Drawer.Content
              testID="target"
              data-base-ui-swipe-ignore="x"
              onTouchMove={onTouchMove}
            />
          ) : (
            <Drawer.Content>
              <ScrollView
                testID="target"
                horizontal
                style={{ width: 100 }}
                onTouchMove={onTouchMove}
              >
                <View style={{ width: 400 }} />
              </ScrollView>
            </Drawer.Content>
          );
        const { swipe, origin, expectResting, onSnapPointChange, onOpenChange } = await openDrawer(
          "down",
          target,
          [200, 360],
        );
        if (kind === "scrollable") {
          await fireEvent.scroll(origin, {
            nativeEvent: {
              contentOffset: { x: 0, y: 0 },
              contentSize: { width: 400, height: 100 },
              layoutMeasurement: { width: 100, height: 100 },
            },
          });
        }
        await swipe(
          [
            [103, 101],
            [140, 104],
          ],
          expectResting,
        );
        expect(onTouchMove).toHaveBeenCalledTimes(2);
        expectResting();
        expect(onSnapPointChange).not.toHaveBeenCalled();
        expect(onOpenChange).not.toHaveBeenCalled();
      },
    );

    it.each([
      [
        "down",
        "x",
        [
          [101, 103],
          [102, 140],
          [102, 200],
        ],
      ],
      [
        "right",
        "y",
        [
          [103, 101],
          [140, 102],
          [200, 102],
        ],
      ],
    ] as [Direction, Axis, [number, number][]][])(
      'still swipes %s drawers from elements with the cross-axis value "%s"',
      async (direction, axis, points) => {
        const { swipe, expectResting, popup, backdrop, onOpenChange } = await openDrawer(
          direction,
          <Drawer.Content testID="target" data-base-ui-swipe-ignore={axis} />,
        );
        await swipe(points, (index) => {
          if (index === 0) {
            expectResting();
            return;
          }
          const property = direction === "down" ? "translateY" : "translateX";
          expect(backdrop).toHaveProp("data-swiping", "");
          expect(popup).toHaveStyle({ transform: [{ [property]: index === 1 ? 40 : 100 }] });
        });
        expect(onOpenChange).toHaveBeenCalledTimes(1);
        expect(onOpenChange).toHaveBeenCalledWith(
          false,
          expect.objectContaining({ reason: "swipe" }),
        );
      },
    );

    it("keeps an ancestor that ignores all directions in effect over a nested axis value", async () => {
      const { swipe, expectResting, onOpenChange } = await openDrawer(
        "down",
        <Drawer.Content data-base-ui-swipe-ignore>
          <Drawer.Content testID="target" data-base-ui-swipe-ignore="x" />
        </Drawer.Content>,
      );
      await swipe([[100, 140]], expectResting);
      expect(onOpenChange).not.toHaveBeenCalled();
    });
  });

  it("still allows touch swipes from elements with legacy data-swipe-ignore", async () => {
    const { swipe, backdrop, onOpenChange } = await openDrawer(
      "down",
      <Drawer.Content testID="target" data-swipe-ignore="" />,
      undefined,
      200,
    );
    await swipe([[100, 140]], () => expect(backdrop).toHaveProp("data-swiping", ""), {
      point: [100, 180],
      time: 700,
    });
    expect(backdrop).not.toHaveProp("data-swiping");
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("does not start non-touch swipes from Drawer.Content", async () => {
    const onPointerDown = jest.fn();
    const { origin, expectResting, onOpenChange } = await openDrawer(
      "down",
      <Drawer.Content testID="target" onPointerDown={onPointerDown} />,
    );
    await nativeBubble(origin, "onPointerDown", {
      nativeEvent: {
        pointerType: "mouse",
        pointerId: 1,
        button: 0,
        buttons: 1,
        clientX: 0,
        clientY: 0,
      },
    });
    expect(onPointerDown).toHaveBeenCalledTimes(1);
    expectResting();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("treats pen interactions on Drawer.Content as non-touch swipes", async () => {
    const onTouchMove = jest.fn();
    const { origin, viewport, backdrop, expectResting, onOpenChange } = await openDrawer(
      "down",
      <Drawer.Content>
        <Pressable testID="target" accessibilityRole="button" onTouchMove={onTouchMove} />
      </Drawer.Content>,
    );
    const pointer = { pointerType: "pen", pointerId: 1, button: 0, clientX: 0, clientY: 0 };
    const start = { clientX: 0, clientY: 0, timeStamp: 100 };
    const move = { clientX: 0, clientY: 10, timeStamp: 150, bubbleTouches: true };
    await nativeBubble(origin, "onPointerDown", { nativeEvent: { ...pointer, buttons: 1 } });
    await nativeDrawerPointer(viewport, "down", start);
    expectResting();
    await nativeDrawerPointer(viewport, "move", move);
    expect(onTouchMove).toHaveBeenCalledTimes(1);
    expect(onTouchMove.mock.calls[0]![0].defaultPrevented).toBe(false);
    expectResting();
    await nativeDrawerPointer(viewport, "up", { ...move, timeStamp: 180 });
    await nativeBubble(origin, "onPointerUp", { nativeEvent: { ...pointer, buttons: 0 } });
    expect(onOpenChange).not.toHaveBeenCalled();

    // An interrupted pen press must also leave the same button available to a finger.
    await nativeBubble(origin, "onPointerDown", { nativeEvent: { ...pointer, buttons: 1 } });
    await nativeBubble(origin, "onPointerCancel", { nativeEvent: { ...pointer, buttons: 0 } });
    await nativeDrawerPointer(viewport, "down", { ...start, timeStamp: 200 });
    await nativeDrawerPointer(viewport, "move", { ...move, timeStamp: 250 });
    expect(backdrop).toHaveProp("data-swiping", "");
    await nativeDrawerPointer(viewport, "cancel", { ...move, timeStamp: 280 });
    expectResting();
  });

  it("withdraws a mouse or pen contact whose touch start preceded the pointer down", async () => {
    // Android dispatches the responder touch start before the Fabric pointer down.
    const { origin, viewport, backdrop, expectResting, onOpenChange } = await openDrawer(
      "down",
      <Drawer.Content testID="target" />,
    );
    for (const [index, pointerType] of ["mouse", "pen"].entries()) {
      const time = 100 + index * 200;
      const pointer = { pointerType, pointerId: index + 1, button: 0, clientX: 0, clientY: 0 };
      await nativeDrawerPointer(viewport, "down", { clientX: 0, clientY: 0, timeStamp: time });
      await nativeBubble(origin, "onPointerDown", { nativeEvent: { ...pointer, buttons: 1 } });
      await nativeDrawerPointer(viewport, "move", {
        clientX: 0,
        clientY: 40,
        timeStamp: time + 50,
      });
      expectResting();
      await nativeDrawerPointer(viewport, "up", { clientX: 0, clientY: 40, timeStamp: time + 80 });
      await nativeBubble(origin, "onPointerUp", { nativeEvent: { ...pointer, buttons: 0 } });
    }
    expect(onOpenChange).not.toHaveBeenCalled();

    await nativeDrawerPointer(viewport, "down", { clientX: 0, clientY: 0, timeStamp: 600 });
    await nativeBubble(origin, "onPointerDown", {
      nativeEvent: { pointerType: "touch", pointerId: 3, button: 0, clientX: 0, clientY: 0 },
    });
    await nativeDrawerPointer(viewport, "move", { clientX: 0, clientY: 40, timeStamp: 650 });
    expect(backdrop).toHaveProp("data-swiping", "");
    await nativeDrawerPointer(viewport, "cancel", { clientX: 0, clientY: 40, timeStamp: 680 });
    expectResting();
  });

  it("does not start a mouse drag swipe from an SVG inside scrollable content", async () => {
    const onPointerDown = jest.fn();
    const onPointerMove = jest.fn();
    const { origin, expectResting, onOpenChange } = await openDrawer(
      "down",
      <Drawer.Content>
        <ScrollView style={{ height: 40 }}>
          <View
            testID="target"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            style={{ height: 20 }}
          />
          <View style={{ height: 120 }} />
        </ScrollView>
      </Drawer.Content>,
    );
    const pointer = { pointerType: "mouse", pointerId: 1, button: 0, buttons: 1, clientX: 0 };
    await nativeBubble(origin, "onPointerDown", { nativeEvent: { ...pointer, clientY: 0 } });
    await nativeBubble(origin, "onPointerMove", { nativeEvent: { ...pointer, clientY: 40 } });
    expect(onPointerDown).toHaveBeenCalledTimes(1);
    expect(onPointerMove).toHaveBeenCalledTimes(1);
    expectResting();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("does not capture an outside contact without measured popup bounds", async () => {
    const { viewport, expectResting, onOpenChange, swipe, popup } = await openDrawer(
      "down",
      <Drawer.Content testID="target" />,
      undefined,
      200,
    );
    await layoutDrawer(viewport, viewport);
    await nativeDrawerSteps(viewport, [
      { type: "down", x: 0, y: 0, time: 100 },
      { type: "move", x: 0, y: 120, time: 120 },
      { type: "move", x: 0, y: 170, time: 140 },
      { type: "up", x: 0, y: 170, time: 160 },
    ]);
    expectResting();
    expect(onOpenChange).not.toHaveBeenCalled();

    await layoutDrawer(screen.getByTestId("target"), viewport);
    await swipe([[100, 140]], () => expect(popup).toHaveStyle({ transform: [{ translateY: 40 }] }));
  });

  it("ignores compatibility touch pointer gestures with real displacement", async () => {
    const pointerLog = jest.fn();
    const { origin, expectResting, onOpenChange } = await openDrawer(
      "down",
      <View
        testID="target"
        onPointerDown={pointerLog}
        onPointerMove={pointerLog}
        onPointerUp={pointerLog}
        onPointerCancel={pointerLog}
      />,
    );
    const pointer = { pointerType: "touch", pointerId: 1, button: 0, clientX: 0 };
    const steps = [
      ["onPointerDown", 0, 1],
      ["onPointerMove", 1, 1],
      ["onPointerMove", 100, 1],
      ["onPointerUp", 100, 0],
      ["onPointerCancel", 100, 0],
    ] as const;
    for (const [handler, clientY, buttons] of steps) {
      await nativeBubble(origin, handler, { nativeEvent: { ...pointer, clientY, buttons } });
      expectResting();
    }
    expect(pointerLog).toHaveBeenCalledTimes(5);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("does not block touchmove on slider thumb range inputs", async () => {
    const onValueCommitted = jest.fn();
    const onThumbMove = jest.fn();
    const { origin, swipe, expectResting, onOpenChange } = await openDrawer(
      "down",
      <Slider.Root defaultValue={50} onValueCommitted={onValueCommitted}>
        <Slider.Control testID="slider-control">
          <Slider.Track>
            <Slider.Indicator />
            <Slider.Thumb testID="target" onTouchMove={onThumbMove} />
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>,
    );
    const control = screen.getByTestId("slider-control");
    await fireEvent.layout(control, { x: 50, y: 90, width: 100, height: 20 });
    await fireEvent.layout(origin, { x: 45, y: 5, width: 10, height: 10 });
    expect(origin).toHaveAccessibilityValue({ now: 50 });

    const touch = (x: number) => ({
      nativeEvent: { pageX: 50 + x, pageY: 100, locationX: x, locationY: 10, identifier: 1 },
    });
    await fireEvent(control, "responderGrant", touch(50));
    await swipe([[120, 100]], expectResting);
    await fireEvent(control, "responderMove", touch(70));
    await fireEvent(control, "responderRelease", touch(70));
    expect(onThumbMove).toHaveBeenCalledTimes(1);
    expect(origin).toHaveAccessibilityValue({ now: 70 });
    expect(onValueCommitted).toHaveBeenCalledTimes(1);
    expect(onValueCommitted).toHaveBeenCalledWith(70, expect.objectContaining({ reason: "drag" }));
    expectResting();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("leaves an Android ScrollView available when its wrapping Content ignores drawer swipes", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    const { swipe, origin, expectResting, onOpenChange } = await openDrawer(
      "down",
      <Drawer.Content data-base-ui-swipe-ignore="y">
        <ScrollView testID="target" style={{ height: 100 }}>
          <View style={{ height: 400 }} />
        </ScrollView>
      </Drawer.Content>,
    );
    await fireEvent.scroll(origin, {
      nativeEvent: {
        contentOffset: { x: 0, y: 0 },
        contentSize: { width: 100, height: 400 },
        layoutMeasurement: { width: 100, height: 100 },
      },
    });
    await swipe([[100, 140]], () => {
      expect(origin).not.toHaveProp("scrollEnabled", false);
      expectResting();
    });
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("does not reclaim a cross-axis marker after a decisive competing move", async () => {
    const { swipe, expectResting, onOpenChange } = await openDrawer(
      "down",
      <Drawer.Content testID="target" data-base-ui-swipe-ignore="x" />,
    );
    await swipe(
      [
        [125, 103],
        [125, 240],
      ],
      expectResting,
    );
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
