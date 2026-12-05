import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";
import type { ViewProps } from "react-native";

jest.setTimeout(360_000);

type Rect = [x: number, y: number, width: number, height: number];
type Frame = {
  bounds: Record<number, Rect>;
  visible: Record<number, Rect>;
  focusBefore: number;
  focus: number;
  offset: number;
  content: number;
  viewport: number;
  events: { tag: number; type: string; payload: Record<string, unknown> }[];
  receipts: { tag: number; args: [number, number, boolean]; beforePx: number; afterPx: number }[];
};

let bounds: Frame["bounds"] = {};
const measures: { tag: number; report: (...args: Rect) => void }[] = [];
const fabric = createPopupWindowHarness({
  getBoundingClientRect: (node) => bounds[node.tag] ?? [0, 0, 0, 0],
  measureInWindow: (node, report) => {
    const mounted = bounds[node.tag];
    if (mounted) report(...mounted);
    else measures.push({ tag: node.tag, report });
  },
});
const { DeviceEventEmitter, Dimensions, Text, View } =
  require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");

const surface = 1;
const get = (id: string) => fabric.find(surface, id);
const isHighlighted = new Map<number, boolean>();
const items = Array.from({ length: 30 }, (_, index) => `Item ${index}`);

function renderLabel({ children, ...props }: ViewProps) {
  return (
    <View {...props}>
      <Text>{children}</Text>
    </View>
  );
}

function Fixture({ maxHeight }: { maxHeight: number }) {
  return (
    <View testID="surface">
      <PortalHost>
        <Select.Root defaultValue="Item 1" modal={false}>
          <Select.Trigger
            testID="trigger"
            style={{ position: "absolute", left: 20, bottom: 160, height: 30, width: 120 }}
          >
            <Select.Value testID="value" render={renderLabel} />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner testID="positioner" style={{ width: 180 }}>
              <Select.Popup testID="popup" style={{ maxHeight }}>
                {items.map((item, index) => (
                  <Select.Item
                    key={item}
                    value={item}
                    testID={`item-${index}`}
                    style={({ highlighted }) => {
                      isHighlighted.set(index, highlighted);
                      return { height: 30 };
                    }}
                  >
                    <Select.ItemText testID={`label-${index}`} render={renderLabel}>
                      {item}
                    </Select.ItemText>
                  </Select.Item>
                ))}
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
const trials = [
  { id: "aligned-growth", maxHeight: 400, heights: [220, 300, 400], offsets: [0, 0, 380] },
  { id: "fixed-cap", maxHeight: 220, heights: [220, 220, 220], offsets: [0, 80, 560] },
].filter(({ id }) => filter.test(id));
const realSetTimeout = setTimeout;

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
  if (exchange) write("growth-scenarios", { ids: trials.map(({ id }) => id) });
});

(exchange ? test : test.skip).each(trials)(
  "$id focuses and reveals the highlighted option through the window",
  async ({ id, maxHeight, heights, offsets }) => {
    let packetIndex = 0;
    let nodes = new Map<number, PopupWindowNode>();
    const trace: unknown[] = [];
    const checkpoints: Record<number, unknown> = {};
    const originalWindow = Dimensions.get("window");
    const screen = Dimensions.get("screen");
    const dimensionEvent = (window: typeof originalWindow) =>
      DeviceEventEmitter.emit("didUpdateDimensions", { window, screen });

    async function packet(action: "focus" | "down" | "up" | "settle") {
      const prefix = id + "-" + packetIndex++;
      const previous = nodes;
      nodes = new Map();
      const tree = projectPopupWindow(get("surface")!, nodes, [
        "top",
        "left",
        "height",
        "scrollEnabled",
        "scrollEventThrottle",
        "scrollsChildToFocus",
      ]);
      const popup = get("popup")?.tag;
      const positioner = get("positioner")?.tag;
      const commands = takePopupFocusCommands(fabric, ["scrollTo"]);
      write(prefix + "-request", {
        action,
        tree,
        commands,
        popup,
        positioner,
        maxHeight,
        trigger: get("trigger")!.tag,
      });
      const frame = await read(prefix + "-result", packetIndex === 1 ? 300_000 : 45_000);
      bounds = frame.bounds;
      await React.act(async () => {
        for (const { tag, report } of measures.splice(0)) report(...(bounds[tag] ?? [0, 0, 0, 0]));
      });
      await fabric.dispatchBatch(
        frame.events.flatMap(({ tag, type, payload }) => {
          const node = nodes.get(tag) ?? previous.get(tag);
          return node ? [{ node, type, payload }] : [];
        }),
      );
      trace.push({
        action,
        commands,
        focusBefore: frame.focusBefore,
        focus: frame.focus,
        offset: frame.offset,
        viewport: frame.viewport,
        events: frame.events,
        receipts: frame.receipts,
      });
      return frame;
    }

    async function settle() {
      let frame: Frame;
      for (let attempt = 0; attempt < 12; attempt++) {
        await React.act(async () => jest.advanceTimersByTimeAsync(17));
        frame = await packet("settle");
        if (attempt >= 1 && !fabric.dispatchCommand.mock.calls.length && !measures.length)
          return frame;
      }
      throw new Error("Mounted layout and focus did not settle");
    }

    async function down() {
      const press = await packet("down");
      expect(press.events).toContainEqual(
        expect.objectContaining({
          type: "topHardwareKey",
          payload: expect.objectContaining({ key: "ArrowDown" }),
        }),
      );
      await packet("up");
      return settle();
    }

    function check(frame: Frame, item: number, stage: number) {
      const option = get(`item-${item}`)!.tag;
      const positioner = get("positioner")!.tag;
      const popup = get("popup")!.tag;
      checkpoints[item] = {
        focus: frame.focus,
        option,
        active: [...isHighlighted].filter(([, highlighted]) => highlighted),
        positioner: frame.bounds[positioner],
        popup: frame.bounds[popup],
        content: frame.content,
        offset: frame.offset,
        item: frame.bounds[option],
        visible: frame.visible[option],
        itemZero: frame.bounds[get("item-0")!.tag],
        visibleZero: frame.visible[get("item-0")!.tag],
      };
      expect(frame.focus).toBe(option);
      expect(
        [...isHighlighted].filter(([, highlighted]) => highlighted).map(([index]) => index),
      ).toEqual([item]);
      expect(frame.content).toBe(900);
      expect(frame.viewport).toBe(heights[stage]);
      expect(frame.bounds[positioner]![3]).toBe(heights[stage]);
      expect(frame.offset).toBe(offsets[stage]);
      expect(frame.visible[option]).toEqual(frame.bounds[option]);
      if (id === "aligned-growth" && stage === 1) {
        const first = get("item-0")!.tag;
        expect(frame.visible[first]).toEqual(frame.bounds[first]);
      }
    }

    jest.useFakeTimers({ doNotFake: ["Date", "performance", "queueMicrotask", "setImmediate"] });
    try {
      await React.act(async () => dimensionEvent({ ...originalWindow, width: 400, height: 720 }));
      await React.act(async () =>
        fabric.renderer.render(<Fixture maxHeight={maxHeight} />, surface, null, true),
      );
      const before = await packet("focus");
      expect(before.focus).toBe(get("trigger")!.tag);
      expect(before.bounds[before.focus]).toEqual([20, 530, 120, 30]);
      check(await down(), 1, 0);
      let frame = before;
      for (let index = 2; index <= 25; index++) {
        frame = await down();
        expect(frame.focus).toBe(get(`item-${index}`)!.tag);
        if (index === 9) check(frame, index, 1);
      }
      check(frame, 25, 2);
    } finally {
      await React.act(async () => fabric.renderer.stopSurface(surface));
      await React.act(async () => dimensionEvent(originalWindow));
      jest.useRealTimers();
      fabric.reset();
      bounds = {};
      measures.length = 0;
      isHighlighted.clear();
      write(id + "-" + packetIndex + "-request", { action: "done" });
      write(id + "-summary", { id, maxHeight, checkpoints, trace });
    }
  },
);
