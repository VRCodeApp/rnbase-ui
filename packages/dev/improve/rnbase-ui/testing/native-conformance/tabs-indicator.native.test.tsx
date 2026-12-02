import * as React from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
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

describe("<Tabs.Indicator />", () => {
  describe("rendering", () => {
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
