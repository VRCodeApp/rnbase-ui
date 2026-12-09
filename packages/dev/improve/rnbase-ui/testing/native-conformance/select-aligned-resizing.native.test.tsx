import * as React from "react";
import { Select } from "@rnbase-ui/react/select";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { DeviceEventEmitter, Dimensions, StyleSheet, View } from "react-native";

jest.unmock("react-native/Libraries/Components/ScrollView/ScrollView");
jest.mock("react-native/Libraries/ReactNative/RendererProxy", () => ({
  ...jest.requireActual("react-native/Libraries/ReactNative/RendererProxy"),
  dispatchCommand: jest.fn(),
}));

const { dispatchCommand } = require("react-native/Libraries/ReactNative/RendererProxy") as {
  dispatchCommand: (target: object, command: string, args: unknown[]) => void;
};

type Rect = readonly [number, number, number, number];

function measured(rect: Rect, parent?: () => object | null) {
  return (host: object | null) => {
    if (!host) return;
    Object.defineProperty(host, "measureInWindow", {
      configurable: true,
      value: (receive: (...values: Rect) => void) => receive(...rect),
    });
    if (parent) Object.defineProperty(host, "parentElement", { configurable: true, get: parent });
  };
}

const initialWindow = Dimensions.get("window");
const initialScreen = Dimensions.get("screen");
const setWindow = (width: number, height: number) =>
  DeviceEventEmitter.emit("didUpdateDimensions", {
    window: { ...initialWindow, width, height },
    screen: initialScreen,
  });

afterEach(async () => {
  await act(() => setWindow(initialWindow.width, initialWindow.height));
  jest.mocked(dispatchCommand).mockReset();
});

const node = (name: string) => screen.getByTestId(name, { includeHiddenElements: true });

async function geometry({
  axis = "bottom",
  windowHeight = 720,
  windowWidth = 400,
  triggerTop = axis === "top" ? 200 : 520,
  triggerWidth = 80,
  measuredHeight = 200,
  measuredTop = 0,
  viewportHeight = 200,
  contentHeight = 400,
  textTop = axis === "top" ? 300 : 0,
  withList = true,
  maxHeight = windowHeight,
  minHeight,
  fixedHeight,
  popupOrigin,
}: {
  axis?: "top" | "bottom";
  windowHeight?: number;
  windowWidth?: number;
  triggerTop?: number;
  triggerWidth?: number;
  measuredHeight?: number;
  measuredTop?: number;
  viewportHeight?: number;
  contentHeight?: number;
  textTop?: number;
  withList?: boolean;
  maxHeight?: number;
  minHeight?: number;
  fixedHeight?: number;
  popupOrigin?: string;
} = {}) {
  await act(() => setWindow(windowWidth, windowHeight));
  const parentRef = React.createRef<React.ComponentRef<typeof View>>();
  const reportScroll = jest.fn();
  const rendered = await render(
    <View
      ref={(host) => {
        parentRef.current = host;
        measured([0, 0, windowWidth, windowHeight])(host);
      }}
    >
      <Select.Root open defaultValue="selected">
        <Select.Trigger ref={measured([10, triggerTop, triggerWidth, 30])}>
          <Select.Value ref={measured([10, triggerTop, 60, 30])} />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner
            testID="positioner"
            style={fixedHeight === undefined ? undefined : { height: fixedHeight }}
            ref={measured([10, measuredTop, 108, measuredHeight], () => parentRef.current)}
          >
            <Select.Popup
              testID="popup"
              style={{ maxHeight, minHeight, ...(popupOrigin && { transformOrigin: popupOrigin }) }}
              onScroll={withList ? undefined : reportScroll}
            >
              <Options withList={withList} textTop={textTop} onScroll={reportScroll} />
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </View>,
  );
  await waitFor(() => expect(node("positioner")).toHaveProp("data-side", "none"));
  const viewport = withList ? "list" : "popup";
  const layout = (height: number) =>
    fireEvent.layout(node(viewport), { x: 0, y: 0, width: 108, height });
  await layout(viewportHeight);
  jest.mocked(dispatchCommand).mockClear();
  const event = (offset: number, height = viewportHeight, target = viewport) =>
    act(() =>
      node(target).props.onScroll({
        nativeEvent: {
          contentOffset: { x: 0, y: offset },
          contentSize: { width: 108, height: contentHeight },
          layoutMeasurement: { width: 108, height },
        },
      }),
    );
  const drag = () => act(() => node(viewport).props.onScrollBeginDrag({ nativeEvent: {} }));
  const style = () => StyleSheet.flatten(node("positioner").props.style);
  const commands = () =>
    jest
      .mocked(dispatchCommand)
      .mock.calls.filter(([, command]) => command === "scrollTo")
      .map(([, , args]) => args);
  const lastOffset = () => reportScroll.mock.lastCall?.[0].nativeEvent.contentOffset.y;
  return { commands, drag, event, lastOffset, layout, style, unmount: rendered.unmount };
}

function Options({
  withList,
  textTop,
  onScroll,
}: {
  withList: boolean;
  textTop: number;
  onScroll: React.ComponentProps<typeof Select.List>["onScroll"];
}) {
  const parts = (
    <>
      <Select.Item value="selected">
        <Select.ItemText ref={measured([10, textTop, 80, 30])}>Selected</Select.ItemText>
      </Select.Item>
      <Select.Item value="other">
        <Select.ItemText>Other</Select.ItemText>
      </Select.Item>
    </>
  );
  return withList ? (
    <Select.List testID="list" onScroll={onScroll}>
      {parts}
    </Select.List>
  ) : (
    parts
  );
}

describe("<Select.Popup />", () => {
  it("keeps scrolling the aligned list at browser zoom after the popup fills the available height", async () => {
    const popup = await geometry({
      triggerTop: 100,
      triggerWidth: 108,
      measuredHeight: 202.984375,
      viewportHeight: 226,
      contentHeight: 598,
      maxHeight: 225.538,
      fixedHeight: 225.538,
    });
    await popup.drag();
    await popup.event(14);
    expect(popup.style().height).toBe(225.538);
    expect(popup.lastOffset()).toBe(14);
    expect(popup.commands()).toEqual([]);
    await popup.unmount();

    // RN measures the capped height directly without the CSS zoom scale.
    const pinned = await geometry({
      triggerTop: 720 - 225.538,
      triggerWidth: 108,
      measuredHeight: 225.538,
      viewportHeight: 226,
      contentHeight: 598,
      maxHeight: 225.538,
      fixedHeight: 225.538,
    });
    expect(pinned.style().top + pinned.style().height).toBe(710);
    await pinned.drag();
    await pinned.event(14);
    expect(pinned.style().height).toBe(225.538);
    expect(pinned.lastOffset()).toBe(14);
    expect(pinned.commands()).toEqual([]);
  });

  it("treats short popups as top-positioned when maxScrollTop is off by 1px", async () => {
    const popup = await geometry({
      windowHeight: 646,
      windowWidth: 300,
      triggerTop: 170.3793487548828,
      measuredHeight: 63.96739196777344,
      viewportHeight: 63,
      contentHeight: 64,
      withList: false,
    });
    await popup.event(1);
    expect(popup.style().top).toBe(170.3793487548828);
    expect(popup.style().bottom).toBeUndefined();
  });

  it("keeps alignItemWithTrigger active when the aligned height is fractionally below minHeight", async () => {
    const popup = await geometry({
      windowHeight: 646,
      windowWidth: 300,
      triggerTop: 170.3793487548828,
      measuredHeight: 63.96739196777344,
      viewportHeight: 63,
      contentHeight: 64,
      minHeight: 65,
      withList: false,
    });
    await popup.event(0);
    expect(StyleSheet.flatten(node("popup").props.style).minHeight).toBe(65);
    expect(popup.style().top).toBe(170.3793487548828);
  });

  describe("aligned popup scroll resizing", () => {
    it("leaves a non-edge aligned native viewport at its measured size", async () => {
      const popup = await geometry({ triggerTop: 300 });
      const before = popup.style();
      expect(before.top + 200).toBe(500);
      await popup.drag();
      await popup.event(100);
      expect(popup.style()).toEqual(before);
      expect(popup.commands()).toEqual([]);
    });

    it("anchors the popup to the viewport bottom when the selection sits near the list top", async () => {
      const popup = await geometry();
      expect(popup.style().top + 200).toBe(710);
    });

    it("grows a bottom-anchored popup as the list is scrolled and re-pins it to the top", async () => {
      const popup = await geometry();
      await popup.drag();
      await popup.event(100);
      await waitFor(() => expect(popup.style()).toMatchObject({ top: 410, height: 300 }));
      expect(popup.commands()).toEqual([]);
      await popup.layout(300);
      expect(popup.commands()).toEqual([[0, 0, false]]);
    });

    it("consumes a sub-pixel overscroll into the popup height", async () => {
      const popup = await geometry();
      await popup.drag();
      await popup.event(0.5);
      await waitFor(() => expect(popup.style()).toMatchObject({ height: 200.5, top: 509.5 }));
      await popup.layout(200.5);
      expect(popup.commands()).toEqual([[0, 0, false]]);
    });

    it("leaves the popup height alone when the list is already at the anchored edge", async () => {
      const popup = await geometry();
      const before = popup.style();
      await popup.drag();
      await popup.event(0);
      expect(popup.style()).toEqual(before);
      expect(popup.commands()).toEqual([]);
    });

    it("grows a top-anchored popup upward and keeps the list pinned to the bottom", async () => {
      // 100 points of the 200-point popup fit: any fewer would drop out of alignment.
      const popup = await geometry({
        axis: "top",
        windowHeight: 400,
        viewportHeight: 300,
        textTop: 290,
      });
      expect(popup.style().top).toBe(10);
      await popup.event(100);
      expect(popup.lastOffset()).toBe(100);
      await popup.drag();
      await popup.event(0);
      await waitFor(() => expect(popup.style()).toMatchObject({ top: 10, height: 300 }));
      // The original viewport stays 300 points after its 200-point positioner grows.
      expect(popup.commands()).toEqual([[0, 100, false]]);
    });

    it("stops growing a top-anchored popup once it fills the available height", async () => {
      const popup = await geometry({
        axis: "top",
        windowHeight: 400,
        measuredHeight: 300,
        viewportHeight: 300,
      });
      await popup.event(100);
      await popup.drag();
      await popup.event(0);
      await waitFor(() => expect(popup.style()).toMatchObject({ top: 10, height: 380 }));
      await popup.event(50);
      expect(popup.style().height).toBe(380);
      expect(popup.lastOffset()).toBe(50);
      expect(popup.commands()).toEqual([]);
    });

    it("pins a top-anchored popup that already fills the viewport to the end of the list", async () => {
      const popup = await geometry({
        axis: "top",
        windowHeight: 400,
        measuredHeight: 380,
        viewportHeight: 300,
      });
      expect(popup.style().top).toBe(10);
      const before = popup.style();
      await popup.drag();
      await popup.event(100);
      expect(popup.lastOffset()).toBe(100);
      await popup.event(99.5);
      expect(popup.lastOffset()).toBe(99.5);
      expect(popup.style()).toEqual(before);
      expect(popup.commands()).toEqual([]);
    });

    it("stops resizing once a max-height constrained popup is fully grown", async () => {
      const popup = await geometry({ maxHeight: 100 });
      const before = popup.style();
      expect(StyleSheet.flatten(node("popup").props.style).maxHeight).toBe(100);
      await popup.drag();
      await popup.event(100);
      expect(popup.style()).toEqual(before);
      expect(popup.commands()).toEqual([]);
    });

    it("treats a zero max-height as unconstrained rather than collapsing the popup", async () => {
      const popup = await geometry({ maxHeight: 0 });
      expect(StyleSheet.flatten(node("popup").props.style).maxHeight).toBeUndefined();
      await popup.drag();
      await popup.event(100);
      await waitFor(() => expect(popup.style().height).toBe(300));
    });

    it("centers the transform origin when the positioner has no measurable height", async () => {
      const popup = await geometry({ triggerTop: 300, measuredHeight: 0, textTop: 100 });
      expect(popup.style().top).toBe(200);
      const origin = StyleSheet.flatten(node("popup").props.style).transformOrigin;
      // A native View with no authored transform origin pivots about its center.
      const processOrigin =
        require("react-native/Libraries/StyleSheet/processTransformOrigin").default;
      expect(processOrigin(origin ?? "50% 50%")).toEqual(["50%", "50%", 0]);
    });

    it("uses the selected text center within the measured popup for the animation origin", async () => {
      await geometry({ triggerTop: 300, measuredTop: 40, textTop: 75, measuredHeight: 200 });
      expect(node("popup")).toHaveStyle({ transformOrigin: "50% 25%" });
    });

    it.each([
      { textTop: 0, expected: 0 },
      { textTop: 300, expected: 100 },
    ])(
      "clamps the native popup animation origin at $expected percent",
      async ({ textTop, expected }) => {
        await geometry({ measuredTop: 40, textTop, measuredHeight: 200 });
        expect(node("popup")).toHaveStyle({ transformOrigin: `50% ${expected}%` });
      },
    );

    it("preserves an authored popup animation origin", async () => {
      await geometry({ measuredTop: 40, textTop: 75, popupOrigin: "10% 90%" });
      expect(node("popup")).toHaveStyle({ transformOrigin: "10% 90%" });
    });

    it("never applies a non-positive height when the viewport collapses below the margins", async () => {
      const popup = await geometry({ fixedHeight: 200 });
      expect(popup.style().height).toBe(200);
      await popup.drag();
      const scroll = node("list").props.onScroll;
      await act(() => {
        setWindow(400, 20);
        scroll({
          nativeEvent: {
            contentOffset: { x: 0, y: 100 },
            contentSize: { width: 108, height: 400 },
            layoutMeasurement: { width: 108, height: 200 },
          },
        });
      });
      expect(popup.style().height).toBe(200);
      expect(popup.commands()).toEqual([]);
    });

    it("grows only after the owning Select.List reports the drag offset", async () => {
      const popup = await geometry();
      const before = popup.style();
      await popup.drag();
      await popup.event(50, 200, "popup");
      expect(popup.style()).toEqual(before);
      await popup.event(100);
      await waitFor(() => expect(popup.style().height).toBe(300));
    });

    it("grows the popup when it is itself the scroll container", async () => {
      const popup = await geometry({ withList: false });
      await popup.drag();
      await popup.event(100);
      await waitFor(() => expect(popup.style()).toMatchObject({ height: 300, top: 410 }));
      await popup.layout(300);
      expect(popup.commands()).toEqual([[0, 0, false]]);
    });
  });
});
