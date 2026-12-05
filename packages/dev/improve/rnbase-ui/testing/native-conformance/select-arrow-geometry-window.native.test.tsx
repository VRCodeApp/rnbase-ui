import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ViewProps } from "react-native";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  type PopupWindowNode,
} from "#popup-window-fabric";

jest.setTimeout(360_000);

type Rect = [x: number, y: number, width: number, height: number];
type TraceEvent = { tag: number; type: string; payload: Record<string, unknown> };
type Receipt = {
  origin: "setup" | "arrow";
  tag: number;
  args: [x: number, y: number, animated: boolean];
  beforePx: number;
  afterPx: number;
};
type Frame = {
  density: number;
  viewportPx: number;
  contentPx: number;
  offsetPx: number;
  kind: string;
  scrollers: number[];
  offsets: Record<number, number>;
  bounds: Record<number, Rect>;
  visible: Record<number, Rect>;
  events: TraceEvent[];
  receipts: Receipt[];
};

const ordinaryRows = Array.from({ length: 10 }, (_, index) => [40 * index, 40]);
const downRows = [32, 64, 96, 128, 160, 192, 224, 256, 336, 368, 400, 432, 448, 480, 512, 544].map(
  (top) => [top, 32],
);
const upRows = [32, 71.5, 110, 142].map((top) => [top, 32]);
const capRows = [0, 40, 80].map((top) => [top, 20]);

type Scenario = {
  id: string;
  line?: number;
  dpi: number;
  direction: "up" | "down";
  offset: number;
  height: number;
  content: number;
  rows: number[][];
  expected: number;
  noList?: boolean;
  topControl?: "hit" | "hidden";
  edge?: number;
  alreadyAtEdge?: boolean;
  unregistered?: boolean;
  stockArrows?: boolean;
};
const ordinary = {
  dpi: 160,
  direction: "down",
  offset: 0,
  height: 200,
  content: 400,
  rows: ordinaryRows,
  expected: 40,
} as const;
const cap = {
  dpi: 320,
  direction: "down",
  offset: 19.5,
  height: 60,
  content: 100.5,
  rows: capRows,
  expected: 40.5,
} as const;
const down = {
  dpi: 480,
  direction: "down",
  offset: 71.81818389892578,
  height: 440,
  content: 598,
  rows: downRows,
  expected: 104,
} as const;
const up = {
  dpi: 480,
  direction: "up",
  offset: 72.18181610107422,
  height: 440,
  content: 598,
  rows: upRows,
  expected: 32,
} as const;
const top = { ...ordinary, dpi: 400, direction: "up", offset: 0.4, expected: 0 } as const;
const empty = { ...ordinary, noList: true, stockArrows: true, rows: [], offset: 100 };
const scenarios: Scenario[] = [
  { ...ordinary, id: "matched-list" },
  { ...cap, id: "fractional-bottom-cap", line: 192 },
  { ...cap, id: "row-bottom-before-cap", content: 102.5, expected: 40 },
  { ...down, id: "fractional-visible-bottom", line: 192 },
  { ...down, id: "row-bottom-outside-tolerance", offset: 69.5, expected: 72 },
  { ...ordinary, id: "trailing-content", line: 192, offset: 390, content: 600, expected: 400 },
  { ...up, id: "fractional-visible-top", line: 192 },
  { ...up, id: "row-top-outside-tolerance", offset: 75, expected: 215 / 3 },
  {
    ...ordinary,
    id: "leading-content",
    line: 192,
    direction: "up",
    offset: 100,
    content: 600,
    rows: [300, 340, 380].map((y) => [y, 40]),
    expected: 0,
  },
  { ...top, id: "top-snap", line: 294, topControl: "hit" },
  { ...top, id: "top-hidden-control", expected: 0.4, topControl: "hidden" },
  { ...ordinary, id: "stock-popup", line: 315, noList: true },
  { ...empty, id: "empty-popup-up", line: 327, direction: "up", expected: 100 - 200 / 3, edge: 0 },
  { ...empty, id: "empty-popup-down", line: 327, expected: 100 + 200 / 3, edge: 200 },
  {
    ...empty,
    id: "empty-popup-at-bottom",
    line: 345,
    offset: 200,
    expected: 200,
    topControl: "hidden",
  },
  {
    ...empty,
    id: "empty-popup-at-bottom-with-hit",
    offset: 200,
    expected: 200,
    topControl: "hit",
    alreadyAtEdge: true,
  },
  {
    ...ordinary,
    id: "unregistered-popup-rows",
    noList: true,
    offset: 100,
    expected: 100 + 200 / 3,
    unregistered: true,
    stockArrows: true,
  },
  {
    ...ordinary,
    id: "registered-popup-rows",
    noList: true,
    stockArrows: true,
    offset: 100,
    expected: 120,
  },
  { ...empty, id: "empty-explicit-list", noList: false, expected: 100 + 200 / 3, edge: 200 },
];

let bounds: Frame["bounds"] = {};
const fabric = createPopupWindowHarness({
  getBoundingClientRect: (node) => bounds[node.tag] ?? [0, 0, 0, 0],
});
const { StyleSheet, Text, View } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");

function Fixture({ scenario }: { scenario: Scenario }) {
  const {
    height,
    content,
    rows,
    direction,
    topControl,
    noList,
    unregistered,
    stockArrows,
    alreadyAtEdge,
  } = scenario;
  const shape = { width: 200, height, maxHeight: height };
  const hitBox = { zIndex: 1, width: 200, height: 12, left: 0, position: "absolute" } as const;
  const renderHitBox = ({ children, style, ...props }: ViewProps) => {
    const { display: _display, ...visibleStyle } = StyleSheet.flatten(style) ?? {};
    return (
      <View {...props} style={alreadyAtEdge ? visibleStyle : { ...hitBox, top: 0 }}>
        <Text>{children}</Text>
      </View>
    );
  };
  const items = (
    <>
      <View testID="spacer" style={{ height: content }} />
      {rows.map(([top, rowHeight], index) => {
        const props = {
          testID: `item-${index}`,
          style: { position: "absolute", top, height: rowHeight, width: 200 } as const,
        };
        const text = <Text>Item {index}</Text>;
        return unregistered ? (
          <View key={index} {...props}>
            {text}
          </View>
        ) : (
          <Select.Item key={index} value={String(index)} {...props}>
            {text}
          </Select.Item>
        );
      })}
    </>
  );
  return (
    <View testID="surface">
      <PortalHost>
        <Select.Root open modal={false}>
          <Select.Trigger testID="trigger">Open</Select.Trigger>
          <Select.Portal>
            <Select.Positioner alignItemWithTrigger={false}>
              <Select.Popup testID="popup" style={shape}>
                <Select.ScrollUpArrow
                  testID="up"
                  keepMounted
                  style={stockArrows ? hitBox : { ...hitBox, top: 0 }}
                  render={topControl === "hit" && direction === "up" ? renderHitBox : undefined}
                />
                {noList ? (
                  items
                ) : (
                  <Select.List testID="list" style={shape}>
                    {items}
                  </Select.List>
                )}
                <Select.ScrollDownArrow
                  testID="down"
                  keepMounted
                  style={stockArrows ? hitBox : { ...hitBox, top: height - 12, bottom: undefined }}
                  render={topControl === "hit" && direction === "down" ? renderHitBox : undefined}
                />
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      </PortalHost>
    </View>
  );
}

const exchange = process.env.RNBASE_SELECT_ARROW_GEOMETRY_EXCHANGE;
const filter = new RegExp(process.env.RNBASE_SELECT_ARROW_GEOMETRY_FILTER ?? ".");
const selected = scenarios.filter(({ id }) => filter.test(id));
const surface = 1;
const find = (id: string) => fabric.find(surface, id)!;
const realSetTimeout = setTimeout;

function applyDrawOrder(node: ReturnType<typeof projectPopupWindow>) {
  // Fabric orders siblings by z-index before mounting them into Android Views.
  node.children.sort((a, b) => Number(a.props.zIndex ?? 0) - Number(b.props.zIndex ?? 0));
  node.children.forEach(applyDrawOrder);
}

function write(name: string, value: unknown) {
  const path = join(exchange!, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}
async function read(name: string, timeout: number): Promise<Frame> {
  const path = join(exchange!, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(path) && Date.now() < deadline) {
    await React.act(async () => new Promise((resolve) => realSetTimeout(resolve, 10)));
  }
  if (!existsSync(path)) throw new Error(`Android did not answer ${name}`);
  return JSON.parse(readFileSync(path, "utf8"));
}

beforeAll(() => {
  if (exchange) write("scenarios", { cases: selected.map(({ id, dpi }) => ({ id, dpi })) });
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  bounds = {};
});

(exchange ? test : test.skip).each(selected)(
  "$id through the stock Android scroller",
  async (scenario) => {
    const {
      id,
      direction,
      offset,
      height,
      content,
      expected,
      topControl,
      noList,
      dpi,
      rows,
      edge,
      alreadyAtEdge,
    } = scenario;
    const viewportId = noList ? "popup" : "list";
    let step = 0;
    const trace: object[] = [];
    let nodes = new Map<number, PopupWindowNode>();
    let viewport = -1;
    let popup = -1;
    let arrow = -1;
    const density = dpi / 160;
    const px = (value: number) => Math.round(value * density);

    function checkVisibleRows(frame: Frame) {
      const [left, top, width, height] = frame.visible[viewport]!;
      for (const index of rows.keys()) {
        const tag = find(`item-${index}`).tag;
        const [x, y, w, h] = frame.bounds[tag]!;
        const clippedLeft = Math.max(left, x);
        const clippedTop = Math.max(top, y);
        const clippedWidth = Math.min(left + width, x + w) - clippedLeft;
        const clippedHeight = Math.min(top + height, y + h) - clippedTop;
        if (px(clippedWidth) <= 0 || px(clippedHeight) <= 0) {
          expect(frame.visible[tag]).toBeUndefined();
        } else {
          expect(frame.visible[tag]?.map(px)).toEqual(
            [clippedLeft, clippedTop, clippedWidth, clippedHeight].map(px),
          );
        }
      }
    }

    async function packet(action: "mount" | "hover" | "settle") {
      const prefix = id + "-" + step++;
      const previous = nodes;
      nodes = new Map();
      const tree = projectPopupWindow(find("surface"), nodes, [
        "scrollEnabled",
        "scrollEventThrottle",
        "zIndex",
        "top",
        "bottom",
      ]);
      applyDrawOrder(tree);
      viewport = find(viewportId).tag;
      popup = find("popup").tag;
      arrow = find(direction).tag;
      const commands = fabric.dispatchCommand.mock.calls
        .filter(([, name]) => name === "scrollTo")
        .map(([node, name, args]) => ({ tag: node.tag, name, args }));
      fabric.dispatchCommand.mockClear();
      write(prefix + "-request", {
        tree,
        action,
        commands,
        geometry: scenario,
        viewport,
        popup,
        arrow,
      });
      const frame = await read(prefix + "-result", step === 1 ? 300_000 : 45_000);
      bounds = frame.bounds;
      await fabric.dispatchBatch(
        frame.events.flatMap(({ tag, type, payload }) => {
          const node = nodes.get(tag) ?? previous.get(tag);
          return node ? [{ node, type, payload }] : [];
        }),
      );
      trace.push({ action, viewport, popup, arrow, frame, commands });
      return frame;
    }

    try {
      await React.act(async () =>
        fabric.renderer.render(<Fixture scenario={scenario} />, surface, null, true),
      );
      const before = await packet("mount");
      expect(before.kind).toBe("ReactScrollView");
      expect(before.density).toBe(density);
      expect(new Set(before.scrollers)).toEqual(new Set(noList ? [popup] : [popup, viewport]));
      expect(before.viewportPx).toBe(px(height));
      expect(before.contentPx).toBe(px(content));
      expect(before.offsetPx).toBe(px(offset));
      expect(before.bounds[viewport]?.[3]).toBe(height);
      expect(before.visible[viewport]?.[3]).toBe(height);
      checkVisibleRows(before);
      const viewportTop = before.bounds[viewport]![1];
      for (const [index, [top, measuredHeight]] of rows.entries()) {
        const rect = before.bounds[find(`item-${index}`).tag]!;
        expect(rect[1] - viewportTop + before.offsetPx / density).toBeCloseTo(px(top) / density, 5);
        expect(rect[3]).toBeCloseTo((px(top + measuredHeight) - px(top)) / density, 5);
      }
      if (offset) {
        const scroll = before.events.find(
          ({ type, tag }) => type === "topScroll" && tag === viewport,
        );
        expect(scroll).toBeDefined();
        expect((scroll!.payload.contentOffset as { y: number }).y).toBeCloseTo(
          px(offset) / density,
          5,
        );
      }

      jest.useFakeTimers({ doNotFake: ["Date", "performance", "queueMicrotask", "setImmediate"] });
      const hover = await packet("hover");
      const moves = hover.events.filter(
        ({ type, tag }) => type === "topPointerMove" && tag === arrow,
      );
      expect(moves.map(({ payload }) => payload.pointerType)).toEqual(
        topControl === "hidden" ? [] : ["mouse"],
      );
      expect(Boolean(hover.visible[arrow])).toBe(topControl !== "hidden");
      if (edge !== undefined) {
        const [left, top, width, height] = hover.visible[viewport]!;
        expect(hover.visible[find("up").tag]).toEqual([left, top, width, 12]);
        expect(hover.visible[find("down").tag]).toEqual([left, top + height - 12, width, 12]);
      }
      await React.act(async () => jest.advanceTimersByTimeAsync(39));
      const pending = await packet("settle");
      expect(pending.receipts).toEqual([]);
      expect(pending.offsetPx).toBe(px(offset));

      await React.act(async () => jest.advanceTimersByTimeAsync(1));
      const landed = await packet("settle");
      expect(landed.offsetPx).toBe(px(expected));
      checkVisibleRows(landed);
      if (topControl === "hidden" || alreadyAtEdge) {
        expect(landed.receipts).toEqual([]);
      } else {
        expect(landed.receipts).toHaveLength(1);
        const [receipt] = landed.receipts;
        expect(receipt).toMatchObject({
          origin: "arrow",
          tag: viewport,
          beforePx: px(offset),
          afterPx: px(expected),
        });
        expect(receipt!.args[1]).toBeCloseTo(expected, 4);
        expect([receipt!.args[0], receipt!.args[2]]).toEqual([0, false]);
        expect(landed.events).toContainEqual(
          expect.objectContaining({ type: "topScroll", tag: viewport }),
        );
      }
      if (edge !== undefined) {
        expect(landed.visible[arrow]).toEqual(hover.visible[arrow]);
        await React.act(async () => jest.advanceTimersByTimeAsync(40));
        const arrived = await packet("settle");
        expect(arrived.offsetPx).toBe(px(edge));
        expect(arrived.receipts).toEqual([
          {
            origin: "arrow",
            tag: viewport,
            args: [0, edge, false],
            beforePx: px(expected),
            afterPx: px(edge),
          },
        ]);
      }
      if (topControl || edge !== undefined) {
        await React.act(async () => jest.advanceTimersByTimeAsync(400));
        const idle = await packet("settle");
        expect(idle.receipts).toEqual([]);
        expect(idle.offsetPx).toBe(px(edge ?? expected));
        if (edge !== undefined || topControl === "hidden")
          expect(idle.visible[arrow]).toBeUndefined();
        if (!noList) expect(idle.offsets[popup]).toBe(0);
      }
    } finally {
      jest.useRealTimers();
      write(id + "-" + step + "-request", { action: "done" });
      write(id + "-summary", { scenario, trace });
    }
  },
);
