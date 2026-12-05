import * as React from "react";
import { StyleSheet, View } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import { ScrollArea } from "@rnbase-ui/react/scroll-area";

const viewportSize = 200;
const contentSize = 1000;
const extent = contentSize - viewportSize;
const includeHidden = { includeHiddenElements: true };
const insetStyles = StyleSheet.create({
  paddingY: { paddingBlock: 8 },
  paddingX: { paddingInline: 8 },
  barMarginY: { marginBlock: 11 },
  barMarginX: { marginInline: 11 },
  thumbMarginY: { marginBlock: 8 },
  thumbMarginX: { marginInline: 8 },
});

function scrollEvent(offset: number, content = contentSize, responderIgnoreScroll?: boolean) {
  return {
    nativeEvent: {
      contentOffset: { x: offset, y: offset },
      contentSize: { width: content, height: content },
      layoutMeasurement: { width: viewportSize, height: viewportSize },
      responderIgnoreScroll,
    },
  };
}

function layoutEvent(width: number, height: number) {
  return { nativeEvent: { layout: { x: 0, y: 0, width, height } } };
}

function Example({
  horizontal,
  direction = "ltr",
  content = contentSize,
  overflowEdgeThreshold,
  keepMounted = true,
  showContent = true,
  cornerRender,
}: {
  horizontal?: boolean;
  direction?: "ltr" | "rtl";
  content?: number;
  overflowEdgeThreshold?: ScrollArea.Root.Props["overflowEdgeThreshold"];
  keepMounted?: boolean;
  showContent?: boolean;
  cornerRender?: ScrollArea.Corner.Props["render"];
}) {
  return (
    <DirectionProvider direction={direction}>
      <ScrollArea.Root testID="root" overflowEdgeThreshold={overflowEdgeThreshold}>
        <ScrollArea.Viewport testID="viewport" horizontal={horizontal}>
          <ScrollArea.Content testID="content">
            {showContent && <View style={{ width: content, height: content }} />}
          </ScrollArea.Content>
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar orientation="vertical" testID="vertical" keepMounted={keepMounted}>
          <ScrollArea.Thumb testID="vertical-thumb" />
        </ScrollArea.Scrollbar>
        <ScrollArea.Scrollbar
          orientation="horizontal"
          testID="horizontal"
          keepMounted={keepMounted}
        >
          <ScrollArea.Thumb testID="horizontal-thumb" />
        </ScrollArea.Scrollbar>
        <ScrollArea.Corner testID="corner" render={cornerRender} />
      </ScrollArea.Root>
    </DirectionProvider>
  );
}

function verticalViewport() {
  return screen.getByTestId("viewport");
}

function innerHorizontalViewport() {
  const [horizontal] = verticalViewport().queryAll(
    (node) => node.props.horizontal === true && typeof node.props.onScroll === "function",
  );
  expect(horizontal).toBeDefined();
  return horizontal!;
}

async function scrollBoth(offset: number, content?: number) {
  await fireEvent.scroll(verticalViewport(), scrollEvent(offset, content));
  await fireEvent.scroll(innerHorizontalViewport(), scrollEvent(offset, content));
}

async function measureBoth(content: number) {
  for (const node of [verticalViewport(), innerHorizontalViewport()]) {
    await fireEvent(node, "layout", layoutEvent(viewportSize, viewportSize));
  }
  await resizeContent(content);
}

async function resizeContent(content: number) {
  for (const node of [verticalViewport(), innerHorizontalViewport()]) {
    await fireEvent(node, "contentSizeChange", content, content);
  }
}

async function layoutScrollbars(width = 10, height = 10) {
  await fireEvent(
    screen.getByTestId("vertical", includeHidden),
    "layout",
    layoutEvent(width, viewportSize - height),
  );
  await fireEvent(
    screen.getByTestId("horizontal", includeHidden),
    "layout",
    layoutEvent(viewportSize - width, height),
  );
}

async function renderInsets(kind: "overlay" | "padding" | "barMargin" | "thumbMargin") {
  const overlay = kind === "overlay";
  const size = kind === "barMargin" ? 390 : viewportSize;
  const trackWidth = overlay ? 10 : 8;
  await render(
    <ScrollArea.Root testID="root" style={{ width: size, height: size }}>
      <ScrollArea.Viewport testID="viewport" style={{ width: "100%", height: "100%" }}>
        <View testID="content" style={{ width: contentSize, height: contentSize }} />
      </ScrollArea.Viewport>
      <ScrollArea.Scrollbar
        testID="vertical"
        style={
          overlay
            ? { width: 10, height: "100%" }
            : kind === "thumbMargin"
              ? undefined
              : insetStyles[`${kind}Y`]
        }
      >
        {!overlay && (
          <ScrollArea.Thumb
            testID="vertical-thumb"
            style={kind === "thumbMargin" ? insetStyles.thumbMarginY : undefined}
          />
        )}
      </ScrollArea.Scrollbar>
      <ScrollArea.Scrollbar
        testID="horizontal"
        orientation="horizontal"
        style={
          overlay
            ? { width: "100%", height: 10 }
            : kind === "thumbMargin"
              ? undefined
              : insetStyles[`${kind}X`]
        }
      >
        {!overlay && (
          <ScrollArea.Thumb
            testID="horizontal-thumb"
            style={kind === "thumbMargin" ? insetStyles.thumbMarginX : undefined}
          />
        )}
      </ScrollArea.Scrollbar>
    </ScrollArea.Root>,
  );
  await fireEvent(screen.getByTestId("root"), "layout", layoutEvent(size, size));
  for (const host of [verticalViewport(), innerHorizontalViewport()]) {
    await fireEvent(host, "layout", layoutEvent(size, size));
    await fireEvent(host, "contentSizeChange", contentSize, contentSize);
  }
  // These bounds match the stock host layout on iPhone, including its reserved corner.
  const track = overlay ? size : size - trackWidth - (kind === "barMargin" ? 22 : 0);
  await fireEvent(
    screen.getByTestId("vertical", includeHidden),
    "layout",
    layoutEvent(trackWidth, track),
  );
  await fireEvent(
    screen.getByTestId("horizontal", includeHidden),
    "layout",
    layoutEvent(track, trackWidth),
  );
  return { size, track };
}

function expectEdges(
  node: ReturnType<typeof screen.getByTestId>,
  axis: "x" | "y",
  start: boolean,
  end: boolean,
) {
  expect(node.props[`data-overflow-${axis}-start`]).toBe(start ? "" : undefined);
  expect(node.props[`data-overflow-${axis}-end`]).toBe(end ? "" : undefined);
}

async function advanceScrollClock(ms = 500) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

async function withScrollClock(run: () => Promise<void>) {
  jest.useFakeTimers();
  try {
    await run();
  } finally {
    jest.useRealTimers();
  }
}

async function dragAxis(axis: "x" | "y", offset = 1) {
  const node = axis === "x" ? innerHorizontalViewport() : verticalViewport();
  await fireEvent(node, "scrollBeginDrag", scrollEvent(0));
  await fireEvent.scroll(node, scrollEvent(offset));
}

async function expectAxisScrolling(verticalId: string, horizontalId: string) {
  await withScrollClock(async () => {
    await render(<Example />);
    await measureBoth(contentSize);
    const parts = {
      x: screen.getByTestId(horizontalId, includeHidden),
      y: screen.getByTestId(verticalId, includeHidden),
    };
    for (const [axis, inactive] of [
      ["y", "x"],
      ["x", "y"],
    ] as const) {
      expect(parts[axis]).not.toHaveProp("data-scrolling");
      await dragAxis(axis);
      expect(parts[axis]).toHaveProp("data-scrolling", "");
      expect(parts[inactive]).not.toHaveProp("data-scrolling");
      await advanceScrollClock(499);
      expect(parts[axis]).toHaveProp("data-scrolling", "");
      await advanceScrollClock(1);
      expect(parts[axis]).not.toHaveProp("data-scrolling");
    }
  });
}

describe("<ScrollArea.Root />", () => {
  describe("data-scrolling attribute", () => {
    it("adds [data-scrolling] attribute when viewport is scrolled", async () => {
      await withScrollClock(async () => {
        await render(<Example />);
        const root = screen.getByTestId("root");
        for (const axis of ["y", "x"] as const) {
          expect(root).not.toHaveProp("data-scrolling");
          await dragAxis(axis);
          expect(root).toHaveProp("data-scrolling", "");
          await advanceScrollClock();
          expect(root).not.toHaveProp("data-scrolling");
        }
      });
    });
  });

  describe("sizing", () => {
    it("should not add padding for overlay scrollbars", async () => {
      await renderInsets("overlay");
      const viewport = verticalViewport();
      expect(viewport).toHaveStyle({ width: "100%", height: "100%" });
      for (const host of [viewport, innerHorizontalViewport()]) {
        expect(host.props.contentInset).toBeUndefined();
        const container = StyleSheet.flatten(host.props.contentContainerStyle) ?? {};
        expect(Object.keys(container).filter((key) => key.startsWith("padding"))).toEqual([]);
      }
      expect(screen.getByTestId("content")).toHaveStyle({ width: 1000, height: 1000 });
    });

    it("accounts for scrollbar padding", async () => {
      const { size, track } = await renderInsets("padding");
      const length = ((track - 16) * size) / contentSize;
      expect(screen.getByTestId("vertical-thumb", includeHidden)).toHaveStyle({
        top: 8,
        height: length,
      });
      expect(screen.getByTestId("horizontal-thumb", includeHidden)).toHaveStyle({
        start: 8,
        width: length,
      });
    });

    it("accounts for scrollbar margin", async () => {
      const { size, track } = await renderInsets("barMargin");
      const length = (track * size) / contentSize;
      expect(screen.getByTestId("vertical-thumb", includeHidden)).toHaveStyle({
        top: 0,
        height: length,
      });
      expect(screen.getByTestId("horizontal-thumb", includeHidden)).toHaveStyle({
        start: 0,
        width: length,
      });
    });

    it("accounts for thumb margin", async () => {
      const { size, track } = await renderInsets("thumbMargin");
      const length = ((track - 16) * size) / contentSize;
      expect(screen.getByTestId("vertical-thumb", includeHidden)).toHaveStyle({
        top: 0,
        marginBlock: 8,
        height: length,
      });
      expect(screen.getByTestId("horizontal-thumb", includeHidden)).toHaveStyle({
        start: 0,
        marginInline: 8,
        width: length,
      });
    });

    it("should correctly set thumb height and width based on scrollable content", async () => {
      await render(<Example />);
      await scrollBoth(0);
      const size = (viewportSize / contentSize) * viewportSize;
      expect(screen.getByTestId("vertical-thumb", includeHidden)).toHaveStyle({ height: size });
      expect(screen.getByTestId("horizontal-thumb", includeHidden)).toHaveStyle({ width: size });
    });

    it("recomputes thumb size when becoming visible without requiring scroll", async () => {
      function App({ visible }: { visible: boolean }) {
        return (
          <View style={{ display: visible ? "flex" : "none" }}>
            <Example />
          </View>
        );
      }
      const { rerender } = await render(<App visible={false} />);
      expect(screen.getByTestId("vertical-thumb", includeHidden)).toHaveStyle({ height: 0 });
      await rerender(<App visible />);
      await measureBoth(contentSize);
      expect(screen.getByTestId("vertical-thumb", includeHidden)).toHaveStyle({ height: 40 });
    });

    it("shows scrollbars after mount compute before the first ResizeObserver measurement", async () => {
      await render(<Example keepMounted={false} />);
      expect(screen.queryByTestId("vertical", includeHidden)).toBeNull();
      await measureBoth(contentSize);
      expect(screen.getByTestId("vertical", includeHidden)).toBeOnTheScreen();
      await layoutScrollbars();
      expect(screen.getByTestId("vertical", includeHidden)).toBeOnTheScreen();
    });

    it("shows keepMounted scrollbar track and thumb after mount compute", async () => {
      await render(<Example />);
      await measureBoth(contentSize);
      expect(screen.getByTestId("vertical", includeHidden)).toBeOnTheScreen();
      expect(screen.getByTestId("vertical-thumb", includeHidden)).toHaveStyle({ height: 40 });
      await layoutScrollbars();
      expect(screen.getByTestId("vertical", includeHidden)).toBeOnTheScreen();
    });

    it("recomputes corner size when content starts overflowing", async () => {
      const { rerender } = await render(<Example content={100} keepMounted={false} />);
      await measureBoth(100);
      expect(screen.queryByTestId("corner", includeHidden)).toBeNull();
      await rerender(<Example content={contentSize} keepMounted={false} />);
      await measureBoth(contentSize);
      await layoutScrollbars(11, 13);
      expect(screen.getByTestId("corner", includeHidden)).toHaveStyle({ width: 11, height: 13 });
    });

    it("clears corner, overflow attributes, and metrics when content stops overflowing", async () => {
      const { rerender } = await render(<Example />);
      await measureBoth(contentSize);
      await layoutScrollbars();
      const root = screen.getByTestId("root");
      for (const axis of ["x", "y"] as const) {
        expect(root).toHaveProp(`data-has-overflow-${axis}`, "");
        expectEdges(root, axis, false, true);
      }
      expect(screen.getByTestId("corner", includeHidden)).toBeOnTheScreen();
      await rerender(<Example content={100} />);
      await resizeContent(100);
      expect(screen.queryByTestId("corner", includeHidden)).toBeNull();
      for (const axis of ["x", "y"] as const) {
        expect(root).not.toHaveProp(`data-has-overflow-${axis}`);
        expectEdges(root, axis, false, false);
        expectEdges(verticalViewport(), axis, false, false);
      }
    });
  });

  describe("overflow data attributes", () => {
    it("treats near-edge scroll offsets as fully scrolled", async () => {
      await render(<Example />);
      await scrollBoth(extent - 0.5);
      const root = screen.getByTestId("root");
      for (const axis of ["x", "y"]) {
        expect(root).toHaveProp(`data-overflow-${axis}-start`, "");
        expect(root).not.toHaveProp(`data-overflow-${axis}-end`);
      }
    });

    it("applies numeric overflowEdgeThreshold to every edge", async () => {
      await render(<Example overflowEdgeThreshold={20} />);
      await scrollBoth(0);
      const viewport = verticalViewport();
      expect(viewport).toHaveProp("data-has-overflow-x", "");
      await scrollBoth(15);
      for (const axis of ["x", "y"]) {
        expect(viewport).not.toHaveProp(`data-overflow-${axis}-start`);
        expect(viewport).toHaveProp(`data-overflow-${axis}-end`, "");
      }
      await scrollBoth(extent - 15);
      for (const axis of ["x", "y"]) {
        expect(viewport).toHaveProp(`data-overflow-${axis}-start`, "");
        expect(viewport).not.toHaveProp(`data-overflow-${axis}-end`);
      }
    });

    it("does not add state attributes when content does not overflow", async () => {
      await render(<Example content={viewportSize / 2} />);
      await scrollBoth(0, viewportSize / 2);
      const root = screen.getByTestId("root");
      const viewport = verticalViewport();
      const content = screen.getByTestId("content");
      const bars = {
        x: screen.getByTestId("horizontal", includeHidden),
        y: screen.getByTestId("vertical", includeHidden),
      };
      for (const axis of ["x", "y"] as const) {
        expect(root).not.toHaveProp(`data-has-overflow-${axis}`);
        for (const host of [root, viewport, content, bars[axis]]) {
          expect(host).not.toHaveProp(`data-overflow-${axis}-start`);
          expect(host).not.toHaveProp(`data-overflow-${axis}-end`);
        }
      }
    });

    it("recomputes horizontal overflow edges when direction changes", async () => {
      const { rerender } = await render(<Example />);
      const root = screen.getByTestId("root");
      await scrollBoth(extent / 2);
      expectEdges(root, "x", true, true);
      await rerender(<Example direction="rtl" />);
      expect(innerHorizontalViewport()).toHaveStyle({ direction: "rtl" });
      await fireEvent.scroll(innerHorizontalViewport(), scrollEvent(extent));
      expectEdges(root, "x", true, false);
    });

    it("measures content mounted after the viewport initial measurement", async () => {
      const { rerender } = await render(<Example showContent={false} />);
      await measureBoth(0);
      const root = screen.getByTestId("root");
      expect(root).not.toHaveProp("data-has-overflow-y");
      expect(root).not.toHaveProp("data-has-overflow-x");
      await rerender(<Example />);
      await resizeContent(contentSize);
      expect(root).toHaveProp("data-has-overflow-y", "");
      expect(root).toHaveProp("data-has-overflow-x", "");
    });

    it("applies data attributes on root, viewport and scrollbars based on overflow and edges", async () => {
      await render(<Example />);
      for (const [offset, start, end] of [
        [0, false, true],
        [extent / 2, true, true],
        [extent, true, false],
      ] as const) {
        await scrollBoth(offset);
        for (const axis of ["x", "y"] as const) {
          const scrollbar = screen.getByTestId(
            axis === "x" ? "horizontal" : "vertical",
            includeHidden,
          );
          for (const host of [
            screen.getByTestId("root"),
            verticalViewport(),
            screen.getByTestId("content"),
            scrollbar,
          ]) {
            expect(host).toHaveProp(`data-has-overflow-${axis}`, "");
            expectEdges(host, axis, start, end);
          }
        }
      }
    });

    it("respects overflowEdgeThreshold and exposes scroll metrics", async () => {
      await render(<Example overflowEdgeThreshold={{ xStart: 20, yStart: 5 }} />);
      await measureBoth(contentSize);
      await fireEvent.scroll(innerHorizontalViewport(), scrollEvent(15));
      await fireEvent.scroll(verticalViewport(), scrollEvent(7));
      const viewport = verticalViewport();
      expectEdges(viewport, "x", false, true);
      expectEdges(viewport, "y", true, true);
      await fireEvent.scroll(innerHorizontalViewport(), scrollEvent(35));
      expectEdges(viewport, "x", true, true);
      expect(screen.getByTestId("horizontal-thumb", includeHidden)).toHaveStyle({ start: 7 });
    });

    it("recomputes overflow edges when overflowEdgeThreshold changes", async () => {
      const { rerender } = await render(<Example overflowEdgeThreshold={{ yStart: 5 }} />);
      const viewport = verticalViewport();
      await fireEvent.scroll(viewport, scrollEvent(10));
      expectEdges(viewport, "y", true, true);
      await rerender(<Example overflowEdgeThreshold={{ yStart: 20 }} />);
      expectEdges(viewport, "y", false, true);
    });

    it("correctly handles RTL", async () => {
      await render(<Example direction="rtl" />);
      const root = screen.getByTestId("root");
      const viewport = innerHorizontalViewport();
      for (const [offset, start, end] of [
        [0, false, true],
        [extent / 2, true, true],
        [extent, true, false],
      ] as const) {
        await fireEvent.scroll(viewport, scrollEvent(offset));
        expect(root).toHaveProp("data-has-overflow-x", "");
        expectEdges(root, "x", start, end);
      }
      expect(viewport).toHaveStyle({ direction: "rtl" });
    });
  });

  describe("context stability", () => {
    it("does not re-render parts on scroll when the corner size is unchanged", async () => {
      let commits = 0;
      function Counter() {
        React.useEffect(() => {
          commits += 1;
        });
        return null;
      }
      await render(
        <Example
          cornerRender={(props) => (
            <>
              <View testID={props.testID} />
              <Counter />
            </>
          )}
        />,
      );
      await measureBoth(contentSize);
      await layoutScrollbars();
      const before = commits;
      expect(before).toBeGreaterThan(0);
      for (let i = 0; i < 3; i += 1) await scrollBoth(0);
      expect(commits).toBe(before);
    });
  });
});

describe("<ScrollArea.Corner />", () => {
  describe("interactions", () => {
    it("should apply correct corner size when both scrollbars are present", async () => {
      await render(<Example />);
      await scrollBoth(0);
      await fireEvent(
        screen.getByTestId("vertical", includeHidden),
        "layout",
        layoutEvent(10, 190),
      );
      await fireEvent(
        screen.getByTestId("horizontal", includeHidden),
        "layout",
        layoutEvent(190, 10),
      );
      expect(screen.getByTestId("corner", includeHidden)).toHaveStyle({ width: 10, height: 10 });
    });
  });
});

describe("<ScrollArea.Content />", () => {
  it("recomputes overflow when observed content resizes", async () => {
    const example = (height: number) => (
      <ScrollArea.Root testID="root" style={{ width: 100, height: 100 }}>
        <ScrollArea.Viewport testID="viewport" horizontal={false}>
          <ScrollArea.Content style={{ height }} />
        </ScrollArea.Viewport>
      </ScrollArea.Root>
    );
    const { rerender } = await render(example(50));
    const viewport = verticalViewport();
    const root = screen.getByTestId("root");
    await fireEvent(viewport, "layout", layoutEvent(100, 100));
    await fireEvent(viewport, "contentSizeChange", 100, 50);
    expect(root).not.toHaveProp("data-has-overflow-y");

    await rerender(example(1000));
    await fireEvent(viewport, "contentSizeChange", 100, 1000);
    expect(root).toHaveProp("data-has-overflow-y", "");
  });

  it("supports a custom content renderer that does not forward its ref", async () => {
    const ContentWithoutRef = React.forwardRef<View, React.ComponentPropsWithoutRef<typeof View>>(
      function ContentWithoutRef(props, _ref) {
        return <View {...props} />;
      },
    );
    await render(
      <ScrollArea.Root>
        <ScrollArea.Viewport>
          <ScrollArea.Content testID="content" render={<ContentWithoutRef />} />
        </ScrollArea.Viewport>
      </ScrollArea.Root>,
    );
    expect(screen.getByTestId("content")).toBeOnTheScreen();
  });
});

describe("<ScrollArea.Scrollbar />", () => {
  describe("data-scrolling attribute", () => {
    it("adds [data-scrolling] attribute when viewport is scrolled in the correct direction", async () => {
      await expectAxisScrolling("vertical", "horizontal");
    });
  });

  describe("data-hovering attribute", () => {
    it("detects a viewport that is already hovered on mount", async () => {
      await render(<Example keepMounted={false} />);
      const root = screen.getByTestId("root");
      expect(screen.queryByTestId("vertical", includeHidden)).toBeNull();
      await fireEvent(root, "pointerEnter", { nativeEvent: { pointerType: "mouse" } });
      await measureBoth(contentSize);
      expect(screen.getByTestId("vertical", includeHidden)).toHaveProp("data-hovering", "");
      await fireEvent(root, "pointerLeave", { nativeEvent: { pointerType: "mouse" } });
      expect(screen.getByTestId("vertical", includeHidden)).not.toHaveProp("data-hovering");
    });

    it("does not enter hover state for touch pointers", async () => {
      await render(<Example />);
      await measureBoth(contentSize);
      await fireEvent(screen.getByTestId("root"), "pointerEnter", {
        nativeEvent: { pointerType: "touch" },
      });
      expect(screen.getByTestId("vertical", includeHidden)).not.toHaveProp("data-hovering");
      expect(screen.getByTestId("horizontal", includeHidden)).not.toHaveProp("data-hovering");
    });
  });

  describe("data overflow attributes (scrollbars)", () => {
    it("applies data attributes on vertical and horizontal scrollbars", async () => {
      await render(<Example keepMounted={false} />);
      await measureBoth(contentSize);
      const x = screen.getByTestId("horizontal", includeHidden);
      const y = screen.getByTestId("vertical", includeHidden);
      expect(x).toHaveProp("data-has-overflow-x", "");
      expect(y).toHaveProp("data-has-overflow-y", "");
      expectEdges(x, "x", false, true);
      expectEdges(y, "y", false, true);
      await scrollBoth(extent / 2);
      expectEdges(x, "x", true, true);
      expectEdges(y, "y", true, true);
    });
  });
});

describe("<ScrollArea.Thumb />", () => {
  describe("data-scrolling attribute", () => {
    it("adds [data-scrolling] attribute when viewport is scrolled in the correct direction", async () => {
      await expectAxisScrolling("vertical-thumb", "horizontal-thumb");
    });
  });
});

describe("<ScrollArea.Viewport />", () => {
  it("does not use a presentational role on the focusable viewport", async () => {
    await render(
      <ScrollArea.Root>
        <ScrollArea.Viewport testID="viewport" horizontal={false} tabIndex={0} />
      </ScrollArea.Root>,
    );
    const viewport = verticalViewport();
    expect(viewport).not.toHaveProp("role", "presentation");
    expect(viewport).toHaveProp("focusable", true);
  });

  it("handles a user scroll callback unmounting the viewport", async () => {
    function ExampleWithScrollCallback() {
      const [mounted, setMounted] = React.useState(true);
      return (
        <ScrollArea.Root>
          {mounted && (
            <ScrollArea.Viewport
              testID="viewport"
              horizontal={false}
              onScroll={() => setMounted(false)}
            />
          )}
        </ScrollArea.Root>
      );
    }
    await render(<ExampleWithScrollCallback />);
    await fireEvent.scroll(verticalViewport(), scrollEvent(1));
    expect(screen.queryByTestId("viewport")).toBeNull();
  });

  describe("data-scrolling attribute", () => {
    it("adds [data-scrolling] attribute when viewport is scrolled", async () => {
      await withScrollClock(async () => {
        await render(<Example />);
        const viewport = verticalViewport();
        for (const axis of ["y", "x"] as const) {
          await dragAxis(axis);
          expect(viewport).toHaveProp("data-scrolling", "");
          await advanceScrollClock();
          expect(viewport).not.toHaveProp("data-scrolling");
        }
      });
    });

    it("ignores data-scrolling during programmatic scroll", async () => {
      await render(<Example horizontal={false} />);
      const viewport = verticalViewport();
      await fireEvent.scroll(viewport, scrollEvent(1, contentSize, true));
      expectEdges(viewport, "y", false, true);
      expect(viewport).not.toHaveProp("data-scrolling");
    });

    it("adds [data-scrolling] in touch modality even when the gesture delivers no events", async () => {
      await withScrollClock(async () => {
        await render(<Example horizontal={false} />);
        const viewport = verticalViewport();
        await fireEvent(viewport, "pointerDown", { nativeEvent: { pointerType: "touch" } });
        await advanceScrollClock(200);
        await fireEvent.scroll(viewport, scrollEvent(1, contentSize, false));
        expect(viewport).toHaveProp("data-scrolling", "");
        await advanceScrollClock();
        expect(viewport).not.toHaveProp("data-scrolling");
      });
    });

    it("keeps ignoring programmatic scrolls in mouse modality", async () => {
      await withScrollClock(async () => {
        await render(<Example horizontal={false} />);
        const viewport = verticalViewport();
        await fireEvent(viewport, "pointerDown", { nativeEvent: { pointerType: "mouse" } });
        await advanceScrollClock(200);
        await fireEvent.scroll(viewport, scrollEvent(1, contentSize, true));
        expect(viewport).not.toHaveProp("data-scrolling");
        await advanceScrollClock();
        expect(viewport).not.toHaveProp("data-scrolling");
      });
    });

    it("restores programmatic scroll suppression after modality flips back to mouse", async () => {
      await withScrollClock(async () => {
        await render(<Example horizontal={false} />);
        const viewport = verticalViewport();
        await fireEvent(viewport, "pointerDown", { nativeEvent: { pointerType: "touch" } });
        await fireEvent.scroll(viewport, scrollEvent(1, contentSize, false));
        expect(viewport).toHaveProp("data-scrolling", "");
        await advanceScrollClock();
        expect(viewport).not.toHaveProp("data-scrolling");

        await fireEvent(screen.getByTestId("root"), "pointerMove", {
          nativeEvent: { pointerType: "mouse" },
        });
        await fireEvent.scroll(viewport, scrollEvent(2, contentSize, true));
        expect(viewport).not.toHaveProp("data-scrolling");
        expectEdges(viewport, "y", true, true);
      });
    });

    it("removes [data-scrolling] after timeout", async () => {
      jest.useFakeTimers();
      try {
        await render(<Example horizontal={false} />);
        const viewport = verticalViewport();
        await fireEvent(viewport, "scrollBeginDrag", scrollEvent(0));
        await fireEvent.scroll(viewport, scrollEvent(1));
        expect(viewport).toHaveProp("data-scrolling", "");
        await act(async () => {
          jest.advanceTimersByTime(499);
        });
        expect(viewport).toHaveProp("data-scrolling", "");
        await act(async () => {
          jest.advanceTimersByTime(1);
        });
        expect(viewport).not.toHaveProp("data-scrolling");
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe("overflow data attributes (viewport)", () => {
    it("applies data attributes on viewport", async () => {
      await render(<Example />);
      await measureBoth(contentSize);
      const viewport = verticalViewport();
      expect(viewport).toHaveProp("data-has-overflow-x", "");
      expect(viewport).toHaveProp("data-has-overflow-y", "");
      expectEdges(viewport, "x", false, true);
      expectEdges(viewport, "y", false, true);
    });
  });

  describe("overscroll feedback", () => {
    // ScrollView reports offsets from logical start in both layout directions.
    async function expectOverscroll(horizontal: boolean, direction: "ltr" | "rtl", end: boolean) {
      await render(<Example horizontal={horizontal} direction={direction} />);
      const viewport = screen.getByTestId("viewport");
      await fireEvent.scroll(viewport, scrollEvent(0));
      const thumb = screen.getByTestId(
        horizontal ? "horizontal-thumb" : "vertical-thumb",
        includeHidden,
      );
      const length = horizontal ? "width" : "height";
      const position = horizontal ? "start" : "top";
      const resting = StyleSheet.flatten(thumb.props.style)[length];
      await fireEvent.scroll(viewport, scrollEvent(end ? extent + 50 : -50));
      const style = StyleSheet.flatten(thumb.props.style);
      expect(style[length]).toBeLessThan(resting);
      expect(style[length]).toBeGreaterThan(resting * 0.9);
      expect(style[position] + (end ? style[length] : 0)).toBeCloseTo(end ? viewportSize : 0, 0);
      expect(viewport).toHaveStyle({ direction });
    }

    it("shrinks and pins the thumb to the start edge while overscrolling past the top", async () => {
      await expectOverscroll(false, "ltr", false);
    });

    it("shrinks and pins the thumb to the end edge while overscrolling past the bottom", async () => {
      await expectOverscroll(false, "ltr", true);
    });

    it("shrinks and pins the horizontal thumb to the inline start while overscrolling (LTR)", async () => {
      await expectOverscroll(true, "ltr", false);
    });

    it("shrinks and pins the horizontal thumb to the inline end while overscrolling (LTR)", async () => {
      await expectOverscroll(true, "ltr", true);
    });

    it("shrinks and pins the horizontal thumb to the inline start while overscrolling (RTL)", async () => {
      await expectOverscroll(true, "rtl", false);
    });

    it("shrinks and pins the horizontal thumb to the inline end while overscrolling (RTL)", async () => {
      await expectOverscroll(true, "rtl", true);
    });

    it("restores the resting thumb size once the viewport settles back into range", async () => {
      await render(<Example horizontal={false} />);
      const viewport = verticalViewport();
      await fireEvent.scroll(viewport, scrollEvent(0));
      const thumb = screen.getByTestId("vertical-thumb", includeHidden);
      const resting = StyleSheet.flatten(thumb.props.style).height;
      await fireEvent.scroll(viewport, scrollEvent(-50));
      expect(StyleSheet.flatten(thumb.props.style).height).toBeLessThan(resting);
      await fireEvent.scroll(viewport, scrollEvent(100));
      expect(StyleSheet.flatten(thumb.props.style).height).toBeCloseTo(resting, 0);
    });
  });
});
