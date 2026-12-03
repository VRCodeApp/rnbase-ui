import * as React from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Tabs } from "@rnbase-ui/react/tabs";

function rect(x: number, y: number, width: number, height: number) {
  return { x, y, width, height };
}

const callback = () => jest.fn((_state: Tabs.Indicator.State) => ({}));

function Fixture({
  value = 2,
  size = 100,
  siblingWidth = size,
  insertedWidth,
  replace = false,
  count = 3,
  indicators = [],
  transform,
}: {
  value?: number;
  size?: number;
  siblingWidth?: number;
  insertedWidth?: number;
  replace?: boolean;
  count?: number;
  indicators: ReturnType<typeof callback>[];
  transform?: ViewStyle["transform"];
}) {
  return (
    <Tabs.Root value={value}>
      <Tabs.List testID="list" style={{ flexDirection: "row" }}>
        {insertedWidth !== undefined && (
          <Tabs.Tab key={0} value={0} testID="tab-0" style={{ width: insertedWidth }}>
            Inserted
          </Tabs.Tab>
        )}
        {Array.from({ length: count }, (_, index) => (
          <Tabs.Tab
            key={index + 1}
            value={index + 1}
            testID={`tab-${index + 1}`}
            nativeButton={!(replace && index === 0)}
            render={replace && index === 0 ? <View /> : undefined}
            style={{
              flexShrink: 0,
              width: index === 0 ? siblingWidth : size,
              height: 32,
              transform: index === 1 ? transform : undefined,
            }}
          >
            {index + 1}
          </Tabs.Tab>
        ))}
        {indicators.map((style, index) => (
          <Tabs.Indicator key={index} style={style} testID={`bubble-${index}`} />
        ))}
      </Tabs.List>
    </Tabs.Root>
  );
}

async function layout(id: string, value: ReturnType<typeof rect>) {
  await fireEvent.layout(screen.getByTestId(id), value);
}

async function begin(active = 2, width = 300, x = 100, activeWidth = 100) {
  await layout("list", rect(0, 0, width, 64));
  await layout(`tab-${active}`, rect(x, 8, activeWidth, 32));
}

function expectPosition(
  indicators: ReturnType<typeof callback>[],
  left: number,
  width: number,
  listWidth: number,
  top = 8,
) {
  indicators.forEach((callback, index) => {
    expect(callback.mock.lastCall?.[0]).toMatchObject({
      activeTabPosition: { left, right: listWidth - left - width, top, bottom: 64 - top - 32 },
      activeTabSize: { width, height: 32 },
    });
    expect(
      StyleSheet.flatten(
        screen.getByTestId(`bubble-${index}`, { includeHiddenElements: true }).props.style,
      ),
    ).toMatchObject({ left, top, width, height: 32 });
  });
}

type LayoutRef = React.ComponentRef<typeof View>;
type LayoutPart = "outer" | "list" | "scroller" | "tab" | "indicator";

async function renderMeasuredTabs({
  transform,
  nestedScroll = false,
  borderedScrollList = false,
  outerOffsetParent = false,
  scaleZero = false,
  initialTranslation,
}: {
  transform: ViewStyle["transform"];
  nestedScroll?: boolean;
  borderedScrollList?: boolean;
  outerOffsetParent?: boolean;
  scaleZero?: boolean;
  initialTranslation?: ViewStyle["transform"];
}) {
  const parts = new Map<LayoutPart, LayoutRef>();
  const frames = new Map<LayoutPart, ReturnType<typeof rect>>([
    ["outer", rect(0, 0, 430, 120)],
    ["list", rect(40, 12, 300, 64)],
    ["scroller", rect(40, 12, 200, 64)],
    ["tab", rect(200, 20, 80, 32)],
  ]);
  const scroll = { list: 0, scroller: 0 };
  const extent = {
    current: borderedScrollList ? 504 : 300,
    previous: undefined as number | undefined,
  };
  let setTranslation: React.Dispatch<React.SetStateAction<ViewStyle["transform"]>>;
  const layoutState = callback();

  // Jest has no Fabric layout. Supply untransformed measurements and separate
  // viewport rectangles so the indicator drives its real relative layout path.
  function attach(part: LayoutPart, parent?: LayoutPart) {
    return (node: LayoutRef | null) => {
      if (!node) return;
      parts.set(part, node);
      const isList = part === "list";
      const isScroller = part === "scroller";
      Object.defineProperties(node, {
        parentElement: { configurable: true, get: () => parent && parts.get(parent) },
        offsetParent: {
          configurable: true,
          get: () => part === "indicator" && parts.get(outerOffsetParent ? "outer" : "list"),
        },
        isConnected: { configurable: true, value: true },
        tagName: {
          configurable: true,
          value: isScroller || (isList && borderedScrollList) ? "RCTScrollView" : "RCTView",
        },
        scrollLeft: {
          configurable: true,
          get: () => (isList ? scroll.list : isScroller ? scroll.scroller : 0),
        },
        clientLeft: { configurable: true, value: isList && borderedScrollList ? 6 : 0 },
        clientTop: { configurable: true, value: isList && borderedScrollList ? 4 : 0 },
        scrollWidth: {
          configurable: true,
          get: () => {
            const width = extent.previous ?? extent.current;
            extent.previous = undefined;
            return width;
          },
        },
        scrollHeight: { configurable: true, value: 64 },
        getBoundingClientRect: {
          configurable: true,
          value: () => (scaleZero ? rect(0, 0, 0, 0) : rect(400, 300, 180, 110)),
        },
        measureLayout: {
          configurable: true,
          value(
            relative: LayoutRef,
            success: (x: number, y: number, width: number, height: number) => void,
            failure: () => void,
          ) {
            const originPart = [...parts.entries()].find(([, node]) => relative === node)?.[0];
            const origin = originPart && frames.get(originPart);
            const measured = frames.get(part);
            if (origin && measured) {
              success(
                measured.x - origin.x,
                measured.y - origin.y,
                measured.width,
                measured.height,
              );
            } else {
              failure();
            }
          },
        },
      });
    };
  }

  const attachTab = attach("tab", nestedScroll ? "scroller" : "list");
  function ActiveTab() {
    const [translation, set] = React.useState<ViewStyle["transform"]>(initialTranslation ?? []);
    React.useLayoutEffect(() => {
      setTranslation = set;
    }, [set]);
    return (
      <Tabs.Tab value={3} ref={attachTab} style={{ transform: translation }}>
        Three
      </Tabs.Tab>
    );
  }

  const tabs = (
    <>
      <Tabs.Tab value={1}>One</Tabs.Tab>
      <Tabs.Tab value={2}>Two</Tabs.Tab>
      <ActiveTab />
    </>
  );
  await render(
    <View ref={attach("outer")} style={{ transform }}>
      <Tabs.Root value={3}>
        <Tabs.List ref={attach("list", "outer")} testID="list">
          {nestedScroll ? <View ref={attach("scroller", "list")}>{tabs}</View> : tabs}
          <Tabs.Indicator
            ref={attach("indicator", "list")}
            style={layoutState}
            testID="indicator"
          />
        </Tabs.List>
      </Tabs.Root>
    </View>,
  );

  async function expectLayout(left: number, top: number, x = left, y = top) {
    await waitFor(() => {
      expect(layoutState.mock.lastCall?.[0]).toMatchObject({
        activeTabPosition: { left, top },
        activeTabSize: { width: 80, height: 32 },
      });
      const indicator = screen.getByTestId("indicator", { includeHiddenElements: true });
      const style = StyleSheet.flatten(indicator.props.style);
      expect(style?.display).not.toBe("none");
      expect(style).toMatchObject({
        position: "absolute",
        left: x,
        top: y,
        width: 80,
        height: 32,
      });
    });
  }
  return { scroll, extent, setTranslation: setTranslation!, expectLayout, layoutState };
}

describe("<Tabs.Indicator />", () => {
  describe("rendering", () => {
    it("should account for scroll and border when the tab list is transformed", async () => {
      const { scroll, expectLayout, layoutState } = await renderMeasuredTabs({
        transform: [{ scale: 1.5 }],
        borderedScrollList: true,
      });
      await expectLayout(154, 4);
      scroll.list = 80;
      await layout("list", rect(40, 12, 300, 64));
      await expectLayout(154, 4);
      expect(layoutState.mock.lastCall?.[0].activeTabPosition?.right).toBe(270);
    });

    it("accounts for a scrolled container between the tab list and the active tab", async () => {
      const { scroll, expectLayout } = await renderMeasuredTabs({
        transform: [],
        nestedScroll: true,
      });
      await expectLayout(160, 8);
      scroll.scroller = 40;
      await expectLayout(120, 8);
    });

    it("overlays the active tab when an ancestor has a 2D rotation", async () => {
      const { expectLayout } = await renderMeasuredTabs({ transform: [{ rotate: "40deg" }] });
      await expectLayout(160, 8);
    });

    it("overlays the active tab when an ancestor has a size-preserving flip", async () => {
      const { expectLayout } = await renderMeasuredTabs({ transform: [{ scaleX: -1 }] });
      await expectLayout(160, 8);
    });

    it("sets transformed offsets relative to the tab list when the list is not the offset parent", async () => {
      const { expectLayout } = await renderMeasuredTabs({
        transform: [{ rotate: "40deg" }],
        outerOffsetParent: true,
      });
      await expectLayout(160, 8, 200, 20);
    });

    it("overlays the active tab when an ancestor uses the rotate longhand", async () => {
      const { expectLayout } = await renderMeasuredTabs({ transform: [{ rotate: "40deg" }] });
      await expectLayout(160, 8);
    });

    it("overlays the active tab when an ancestor uses a flipping scale longhand", async () => {
      const { expectLayout } = await renderMeasuredTabs({
        transform: [{ scaleX: -1 }, { scaleY: 1 }],
      });
      await expectLayout(160, 8);
    });

    it("overlays the active tab when an ancestor has a 3D rotation (#4837)", async () => {
      const { expectLayout } = await renderMeasuredTabs({
        transform: [{ perspective: 600 }, { rotateY: "35deg" }],
      });
      await expectLayout(160, 8);
    });

    it("falls back to offset positions when the tab list is scaled to zero", async () => {
      const { expectLayout } = await renderMeasuredTabs({
        transform: [{ scale: 0 }],
        scaleZero: true,
      });
      await expectLayout(160, 8);
    });

    it("should set CSS variables corresponding to the active tab", async () => {
      const indicators = [callback()];
      await render(<Fixture indicators={indicators} />);
      await begin();
      expectPosition(indicators, 100, 100, 300);
    });

    it("should update the position and movement variables when the active tab changes", async () => {
      const indicators = [callback()];
      const { rerender } = await render(<Fixture value={2} indicators={indicators} />);
      await begin();
      await layout("tab-3", rect(200, 8, 100, 32));
      await layout("tab-1", rect(0, 8, 100, 32));
      await rerender(<Fixture value={3} indicators={indicators} />);
      expectPosition(indicators, 200, 100, 300);
      expect(indicators[0].mock.lastCall?.[0].tabActivationDirection).toBe("right");
      await rerender(<Fixture value={1} indicators={indicators} />);
      expectPosition(indicators, 0, 100, 300);
      expect(indicators[0].mock.lastCall?.[0].tabActivationDirection).toBe("left");
    });

    it("should update the position variables when the tab list is resized", async () => {
      const indicators = [callback()];
      const { rerender } = await render(<Fixture value={1} size={200} indicators={indicators} />);
      await begin(1, 400, 0, 200);
      expectPosition(indicators, 0, 200, 400);
      await rerender(<Fixture value={1} size={300} indicators={indicators} />);
      await begin(1, 600, 0, 300);
      expectPosition(indicators, 0, 300, 600);
    });

    it("follows the active tab when it has its own transform translation", async () => {
      const indicators = [callback()];
      const { rerender } = await render(<Fixture indicators={indicators} />);
      await begin();
      expectPosition(indicators, 100, 100, 300);
      await rerender(
        <Fixture indicators={indicators} transform={[{ translateX: 12 }, { translateY: 7 }]} />,
      );
      expectPosition(indicators, 112, 100, 300, 15);
    });

    it("follows the active tab when it uses the translate longhand", async () => {
      const { expectLayout } = await renderMeasuredTabs({
        transform: [],
        initialTranslation: [{ translateX: 12 }, { translateY: 4 }],
      });
      await expectLayout(172, 12);
    });

    it("follows the active tab when the translate longhand uses percentages", async () => {
      const indicators = [callback()];
      await render(
        <Fixture
          indicators={indicators}
          transform={[{ translateX: "20%" }, { translateY: "25%" }]}
        />,
      );
      await begin();
      expectPosition(indicators, 120, 100, 300, 16);
    });

    it("refreshes the opposite edge when clearing a translation shrinks the native overflow", async () => {
      const { extent, setTranslation, expectLayout, layoutState } = await renderMeasuredTabs({
        transform: [],
      });
      await expectLayout(160, 8);
      await act(() => {
        extent.current = 340;
        setTranslation([{ translateX: "50%" }]);
      });
      await expectLayout(200, 8);

      await act(() => {
        // Fabric can still expose the old extent on the first read after a style commit.
        extent.previous = 340;
        extent.current = 300;
        setTranslation([]);
      });
      await expectLayout(160, 8);
      await waitFor(() => expect(layoutState.mock.lastCall?.[0].activeTabPosition?.right).toBe(60));
    });

    it("updates position when a different tab resizes", async () => {
      const indicators = [callback()];
      const { rerender } = await render(<Fixture indicators={indicators} />);
      await begin();
      expectPosition(indicators, 100, 100, 300);
      await rerender(<Fixture indicators={indicators} siblingWidth={140} />);
      await layout("tab-1", rect(0, 8, 140, 32));
      await layout("tab-2", rect(140, 8, 100, 32));
      expectPosition(indicators, 140, 100, 300);
    });

    it("keeps observing a tab whose rendered element type changes", async () => {
      const indicators = [callback()];
      const { rerender } = await render(<Fixture indicators={indicators} />);
      await begin();
      const original = screen.getByTestId("tab-1");
      await rerender(<Fixture indicators={indicators} replace />);
      expect(screen.getByTestId("tab-1")).not.toBe(original);
      await rerender(<Fixture indicators={indicators} replace siblingWidth={160} />);
      await layout("tab-1", rect(0, 8, 160, 32));
      await layout("tab-2", rect(160, 8, 100, 32));
      expectPosition(indicators, 160, 100, 300);
    });

    it("updates position when a new tab is inserted and then resized", async () => {
      const indicators = [callback()];
      const { rerender } = await render(<Fixture indicators={indicators} />);
      await begin(2, 320);
      expectPosition(indicators, 100, 100, 320);
      await rerender(<Fixture indicators={indicators} insertedWidth={60} />);
      await layout("tab-2", rect(160, 8, 100, 32));
      expectPosition(indicators, 160, 100, 320);
      await rerender(<Fixture indicators={indicators} insertedWidth={120} />);
      await layout("tab-0", rect(0, 8, 120, 32));
      await layout("tab-2", rect(220, 8, 100, 32));
      expectPosition(indicators, 220, 100, 320);
    });

    it("updates all indicators when a different tab resizes", async () => {
      const indicators = [callback(), callback()];
      const { rerender } = await render(<Fixture indicators={indicators} />);
      await begin();
      expectPosition(indicators, 100, 100, 300);
      await rerender(<Fixture indicators={indicators} siblingWidth={140} />);
      await layout("tab-1", rect(0, 8, 140, 32));
      await layout("tab-2", rect(140, 8, 100, 32));
      expectPosition(indicators, 140, 100, 300);
    });

    it("perf: single tab resize does not fan out excessive indicator rerenders", async () => {
      const indicators = [callback()];
      const { rerender } = await render(
        <Fixture indicators={indicators} count={100} value={50} size={120} />,
      );
      await begin(50, 1200, 5880, 120);
      expectPosition(indicators, 5880, 120, 1200);
      const before = indicators[0].mock.calls.length;
      await rerender(
        <Fixture indicators={indicators} count={100} value={50} size={120} siblingWidth={180} />,
      );
      await act(async () => {
        await layout("tab-1", rect(0, 8, 180, 32));
        await layout("tab-50", rect(5940, 8, 120, 32));
      });
      expectPosition(indicators, 5940, 120, 1200);
      expect(indicators[0].mock.calls.length - before).toBeLessThan(5);
    });
  });
});
