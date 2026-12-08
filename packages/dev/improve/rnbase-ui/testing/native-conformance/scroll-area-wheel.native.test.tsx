import * as React from "react";
import { ScrollView, View } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import { ScrollArea } from "@rnbase-ui/react/scroll-area";
import wheelEvents from "#scroll-area-wheel-events";

jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const react = jest.requireActual<typeof React>("react");
  const manager = "RnbaseScrollAreaWheel";
  const tags = new WeakMap<object, number>();
  let nextTag = 20;
  const scrollHost = react.forwardRef((props: React.ComponentProps<typeof ScrollView>, ref) => {
    const nativeRef = react.useRef({});
    react.useImperativeHandle(ref, () => ({ getNativeScrollRef: () => nativeRef.current }), []);
    return react.createElement(native.ScrollView, props);
  });
  return new Proxy(native, {
    get(target, property, receiver) {
      if (property === "Platform") return { ...native.Platform, OS: "android", Version: 36 };
      if (property === "ScrollView") return scrollHost;
      if (property === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (name: string) =>
            name === manager || native.UIManager.hasViewManagerConfig(name),
        };
      }
      if (property === "requireNativeComponent") {
        const wheelHost = react.forwardRef((props: React.ComponentProps<typeof View>, ref) =>
          react.createElement(native.View, { ...props, ref } as React.ComponentProps<typeof View>),
        );
        return (name: string) =>
          name === manager ? wheelHost : native.requireNativeComponent(name);
      }
      if (property === "findNodeHandle") {
        return (host: object | null) => {
          if (!host) return null;
          const tag = tags.get(host) ?? ++nextTag;
          tags.set(host, tag);
          return tag;
        };
      }
      return Reflect.get(target, property, receiver);
    },
  });
});

const size = 200;
const extent = 800;
const content = 1000;
const hidden = { includeHiddenElements: true };

type Row = keyof typeof wheelEvents;

function renderExample(
  horizontal: boolean,
  rtl: boolean,
  onScroll?: React.ComponentProps<typeof ScrollView>["onScroll"],
  rootRender?: ScrollArea.Root.Props["render"],
) {
  return render(
    <DirectionProvider direction={rtl ? "rtl" : "ltr"}>
      <ScrollArea.Root testID="root" render={rootRender}>
        <ScrollArea.Viewport horizontal={horizontal} testID="viewport" onScroll={onScroll}>
          <ScrollArea.Content>
            <View />
          </ScrollArea.Content>
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar orientation={horizontal ? "horizontal" : "vertical"} testID="track">
          <ScrollArea.Thumb />
        </ScrollArea.Scrollbar>
      </ScrollArea.Root>
    </DirectionProvider>,
  );
}

function root() {
  return screen.getByTestId("root");
}

async function measure(horizontal: boolean, contentLength: number) {
  const viewport = screen.getByTestId("viewport");
  await fireEvent(viewport, "layout", {
    nativeEvent: { layout: { width: size, height: size, x: 0, y: 0 } },
  });
  await fireEvent(
    viewport,
    "contentSizeChange",
    horizontal ? contentLength : size,
    horizontal ? size : contentLength,
  );
}

function scrollEvent(horizontal: boolean, rtl: boolean, logicalOffset: number) {
  return {
    nativeEvent: {
      contentOffset: {
        x: horizontal ? (rtl ? extent - logicalOffset : logicalOffset) : 0,
        y: horizontal ? 0 : logicalOffset,
      },
      contentSize: { width: horizontal ? content : size, height: horizontal ? size : content },
      layoutMeasurement: { width: size, height: size },
    },
  };
}

async function replay(line: Row) {
  const samples = wheelEvents[line];
  const horizontal = samples[0]!.axis === "x";
  const rtl = samples[0]!.rtl;
  const viewportProp = horizontal ? "wheelViewportX" : "wheelViewportY";
  const trackProp = horizontal ? "wheelTrackX" : "wheelTrackY";
  const onScroll = jest.fn();
  jest.useFakeTimers();
  try {
    await renderExample(horizontal, rtl, onScroll);
    if (line === "905") {
      await measure(horizontal, size);
      expect(screen.queryByTestId("track", hidden)).toBeNull();
      expect(root().props[trackProp]).toBeUndefined();
      expect(root().props[viewportProp]).toEqual(expect.any(Number));
    }
    const viewportTag = root().props[viewportProp];
    expect(viewportTag).toEqual(expect.any(Number));
    await measure(horizontal, content);
    expect(root().props[viewportProp]).toBe(viewportTag);
    expect(root().props[trackProp]).toEqual(expect.any(Number));
    expect(root().props.onScrollAreaWheel).toEqual(expect.any(Function));
    const viewport = screen.getByTestId("viewport");

    for (const sample of samples) {
      await fireEvent.scroll(viewport, scrollEvent(horizontal, rtl, sample.before));
      const event = "event" in sample ? sample.event : undefined;
      if (event) {
        const motion = scrollEvent(horizontal, rtl, sample.after);
        await fireEvent.scroll(viewport, motion);
        expect(onScroll).toHaveBeenLastCalledWith(
          expect.objectContaining({ nativeEvent: expect.objectContaining(motion.nativeEvent) }),
        );
        await fireEvent(root(), "scrollAreaWheel", {
          nativeEvent: {
            ...event,
            trackTag: root().props[trackProp],
            viewportTag: root().props[viewportProp],
          },
        });
      } else {
        expect(sample.ancestorCallsX).toBe(1);
        expect(sample.after).toBe(sample.before);
      }
      expect(root().props["data-scrolling"]).toBe(event ? "" : undefined);
      expect(screen.getByTestId("track", hidden).props["data-scrolling"]).toBe(
        event ? "" : undefined,
      );
      await act(async () => jest.advanceTimersByTime(500));
      expect(root().props["data-scrolling"]).toBeUndefined();
    }
  } finally {
    jest.useRealTimers();
  }
}

describe("<ScrollArea.Scrollbar />", () => {
  describe("wheel", () => {
    it("allows horizontal scrolling away from the RTL start edge", () => replay("781"));
    it("clamps horizontal LTR wheel scrolling at both edges", () => replay("789"));
    it("clamps horizontal RTL wheel scrolling at both edges", () => replay("803"));
    it("clamps vertical wheel scrolling at both edges", () => replay("825"));
    it("preventDefaults only when it consumes the scroll, allowing chaining at edges", () =>
      replay("839"));
    it("ignores zero-delta wheel events", () => replay("856"));
    it("does not intercept browser zoom gestures", () => replay("867"));
    it("marks the scroll area as scrolling when wheeling over the scrollbar", () => replay("878"));
    it("marks the scroll area as scrolling when wheeling over the horizontal scrollbar", () =>
      replay("886"));
    it("does not mark the scroll area as scrolling when chaining at an edge", () => replay("894"));
    it("registers after the horizontal scrollbar becomes visible", () => replay("905"));

    it("preserves the custom root renderer and ignores stale native event tags", async () => {
      const instance = await renderExample(false, false);
      await measure(false, content);
      await fireEvent(root(), "scrollAreaWheel", {
        nativeEvent: { horizontal: false, trackTag: -1, viewportTag: root().props.wheelViewportY },
      });
      expect(root().props["data-scrolling"]).toBeUndefined();
      await instance.unmount();
      await renderExample(false, false, undefined, (props) => <View {...props} />);
      await measure(false, content);
      expect(root().props.wheelViewportY).toBeUndefined();
      expect(root().props.onScrollAreaWheel).toBeUndefined();
      expect(screen.getByTestId("track", hidden)).toBeOnTheScreen();
    });

    it("registers the nested horizontal viewport separately from the vertical viewport", async () => {
      await render(
        <ScrollArea.Root testID="root">
          <ScrollArea.Viewport testID="viewport">
            <ScrollArea.Content />
          </ScrollArea.Viewport>
          <ScrollArea.Scrollbar orientation="horizontal" testID="horizontal" keepMounted />
          <ScrollArea.Scrollbar orientation="vertical" testID="vertical" keepMounted />
        </ScrollArea.Root>,
      );
      const { wheelViewportX, wheelViewportY, wheelTrackX } = root().props;
      expect(wheelViewportX).toEqual(expect.any(Number));
      expect(wheelViewportY).toEqual(expect.any(Number));
      expect(wheelViewportX).not.toBe(wheelViewportY);
      const { event } = wheelEvents["886"][0]!;
      await fireEvent(root(), "scrollAreaWheel", {
        nativeEvent: { ...event, viewportTag: wheelViewportX, trackTag: wheelTrackX },
      });
      expect(screen.getByTestId("horizontal", hidden).props["data-scrolling"]).toBe("");
      expect(screen.getByTestId("vertical", hidden).props["data-scrolling"]).toBeUndefined();
    });
  });
});

describe("<ScrollArea.Viewport /> tab order on Android", () => {
  it("keeps a viewport with nothing to scroll out of the tab order until it overflows", async () => {
    await renderExample(false, false);
    const tag = root().props.wheelViewportY;
    expect(tag).toEqual(expect.any(Number));
    expect(root().props.untabbableViewportY).toBe(tag);
    await measure(false, content);
    expect(root().props.untabbableViewportY || 0).toBe(0);
    await measure(false, size);
    expect(root().props.untabbableViewportY).toBe(tag);
    expect(root().props.untabbableViewportX).toBeUndefined();
  });

  it.each([
    ["tabIndex 0", { tabIndex: 0 }, size, false],
    ["focusable", { focusable: true }, size, false],
    ["tabIndex -1", { tabIndex: -1 }, content, true],
    ["focusable false", { focusable: false }, content, true],
    ["disabled scrolling", { scrollEnabled: false }, content, true],
  ] as const)("lets %s decide the tab order", async (_, props, contentLength, excluded) => {
    await render(
      <ScrollArea.Root testID="root">
        <ScrollArea.Viewport horizontal={false} testID="viewport" {...props} />
      </ScrollArea.Root>,
    );
    await measure(false, contentLength);
    expect(Boolean(root().props.untabbableViewportY)).toBe(excluded);
  });

  it("removes each axis that has nothing to scroll from a two-axis viewport", async () => {
    await render(
      <ScrollArea.Root testID="root">
        <ScrollArea.Viewport testID="viewport" />
      </ScrollArea.Root>,
    );
    const { wheelViewportX, wheelViewportY } = root().props;
    expect(root().props.untabbableViewportX).toBe(wheelViewportX);
    expect(root().props.untabbableViewportY).toBe(wheelViewportY);
    await measure(false, content);
    expect(root().props.untabbableViewportY || 0).toBe(0);
    expect(root().props.untabbableViewportX).toBe(wheelViewportX);
  });
});
