import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as nextRead } from "node:timers/promises";
import type { ScrollViewProps } from "react-native";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Components/ScrollView/ScrollView");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/Utilities/Platform", () =>
  jest.requireActual("react-native/Libraries/Utilities/Platform.android"),
);
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

const fabric = createFabricHarness({ getBoundingClientRect: rect });
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { View, Platform, StyleSheet } = require("react-native") as typeof import("react-native");
const { ScrollArea } =
  require("@rnbase-ui/react/scroll-area") as typeof import("@rnbase-ui/react/scroll-area");

const directory = process.env.RNBASE_SCROLL_AREA_ANDROID_EXCHANGE!;
const surface = 1;
const find = (id: string) => fabric.find(surface, id)!;
const waitForFile = nextRead;
type Host = ReturnType<typeof find>;
type Rect = [x: number, y: number, width: number, height: number];
type Contact = [id: number, x: number, y: number];
type Payload = {
  target?: number;
  timestamp?: number;
  pointerId?: number;
  pointerType?: string;
  button?: number;
  buttons?: number;
  contentOffset?: { y: number };
  changedTouches?: { identifier: number; timestamp: number }[];
  touches?: { identifier: number }[];
};
type Motion = {
  action: number;
  tool: number;
  buttons: number;
  contacts: Contact[];
  index?: number;
};
type Frame = {
  hit?: number;
  eventTime?: number;
  events: { type: string; payload: Payload }[];
  scroll: {
    x: number;
    y: number;
    interval: number;
    offsets: number[] | null;
    paging: boolean;
    owner: number;
    blocksNative: boolean;
    width: number;
    height: number;
    contentHeight: number;
  };
};

let request = 0;
let contentHeight = 1000;
let offset = 0;
let frames: Frame[] = [];
const observations: object[] = [];
const interval = 100;
const offsets = [0, 100, 200, 300, 400, 500, 600, 700, 800];
const phase = { down: 0, up: 1, move: 2, cancel: 3, add: 5, lift: 6, hover: 7 };

function rect(node: Host): Rect {
  switch (node.props?.testID) {
    case "viewport":
      return [20, 60, 200, 200];
    case "track":
      return [220, 60, 12, 200];
    case "thumb":
      return [220, 60 + offset / 5, 12, 40];
    case "outside":
      return [280, 60, 100, 200];
    case "content":
      return [20, 60, 200, contentHeight];
    default:
      return [0, 0, 390, 640];
  }
}

function project(node: Host, nodes: Map<number, Host>, bounds = rect(node)): object {
  nodes.set(node.tag, node);
  const native = node.props as ScrollViewProps | null;
  const scroll = node.name === "RCTScrollView";
  return {
    tag: node.tag,
    name: node.name,
    rect: bounds,
    move: node.props?.testID === "thumb" || node.props?.testID === "track",
    ...(scroll && {
      snap: {
        paging: Boolean(native?.pagingEnabled),
        interval: native?.snapToInterval ?? 0,
        offsets: native?.snapToOffsets ?? null,
      },
    }),
    children: node.children.map((child) =>
      project(child, nodes, scroll ? [20, 60, 200, contentHeight] : undefined),
    ),
  };
}

function write(name: string, value: object) {
  const path = join(directory, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function frame(input?: Motion, newWindow = false) {
  const step = request++;
  const nodes = new Map<number, Host>();
  const viewport = find("viewport");
  const commands = fabric.dispatchCommand.mock.calls.map(([{ tag }, name, args]) => ({
    tag,
    name,
    args,
  }));
  const responders = fabric.setIsJSResponder.mock.calls.map(([{ tag }, active, block]) => ({
    tag,
    active,
    block,
  }));
  fabric.dispatchCommand.mockClear();
  fabric.setIsJSResponder.mockClear();
  const eventTime = 1000 + step * 40;
  write("request-" + step, {
    tree: project(find("scene"), nodes),
    ...(newWindow && { pointerEvents: true, fabricTransport: true }),
    scrollTag: viewport.tag,
    commands,
    responders,
    ...input,
    eventTime,
  });
  const path = join(directory, `response-${step}.json`);
  const deadline = Date.now() + (step === 0 ? 300_000 : 30_000);
  while (!existsSync(path)) {
    if (Date.now() > deadline) throw new Error(`No Android result for step ${step}`);
    await waitForFile(10);
  }
  const result = JSON.parse(readFileSync(path, "utf8")) as Frame;
  frames.push(result);
  offset = result.scroll.y;
  if (input) expect(result.eventTime).toBe(eventTime);
  await fabric.dispatchBatch(
    result.events.map(({ type, payload }) => {
      const node = type === "topScroll" ? viewport : nodes.get(payload.target!);
      if (!node) throw new Error(`Missing ${type} target ${payload.target}`);
      return { node, type, payload };
    }),
  );
  return result;
}

async function layout(thumb = true, overflowing = true) {
  contentHeight = overflowing ? 1000 : 200;
  offset = 0;
  const contentSize = jest.fn();
  await React.act(async () =>
    fabric.renderer.render(
      <View testID="scene">
        <ScrollArea.Root>
          <ScrollArea.Viewport
            testID="viewport"
            horizontal={false}
            snapToInterval={interval}
            snapToOffsets={offsets}
            pagingEnabled
            onContentSizeChange={contentSize}
          >
            <View testID="content" />
          </ScrollArea.Viewport>
          <ScrollArea.Scrollbar testID="track" keepMounted>
            {thumb && (
              <ScrollArea.Thumb
                testID="thumb"
                style={(state) => ({ opacity: state.scrolling ? 1 : 0.5 })}
              />
            )}
          </ScrollArea.Scrollbar>
        </ScrollArea.Root>
        <View testID="outside" />
      </View>,
      surface,
      null,
      true,
    ),
  );
  const { scroll } = await frame(undefined, true);
  expect(scroll).toMatchObject({ width: 200, height: 200, contentHeight, y: 0 });
  const viewport = find("viewport");
  const track = find("track");
  await fabric.dispatchBatch([
    {
      node: viewport,
      type: "topLayout",
      payload: { layout: { x: 20, y: 60, width: scroll.width, height: scroll.height } },
    },
    {
      node: viewport.children[0],
      type: "topLayout",
      payload: { layout: { x: 0, y: 0, width: scroll.width, height: scroll.contentHeight } },
    },
    {
      node: track,
      type: "topLayout",
      payload: { layout: { x: 220, y: 60, width: 12, height: 200 } },
    },
  ]);
  expect(contentSize).toHaveBeenLastCalledWith(200, contentHeight);
  if (thumb && overflowing) {
    const handle = find("thumb").handle as {
      stateNode: { canonical: { currentProps: ScrollViewProps } };
    };
    expect(StyleSheet.flatten(handle.stateNode.canonical.currentProps.style)).toMatchObject({
      height: 40,
    });
  }
}

function expectPolicy(scroll: Frame["scroll"], y: number, active = false) {
  expect(scroll).toMatchObject({
    x: 0,
    y,
    interval: active ? 0 : interval,
    offsets: active ? null : offsets,
    paging: !active,
  });
}

async function sample(
  kind: keyof typeof phase,
  contacts: Contact[],
  { tool = 3, buttons = 0, index = 0 }: { tool?: number; buttons?: number; index?: number } = {},
) {
  return frame({ action: phase[kind], tool, contacts, buttons, index });
}

const at = (y: number, id = 0): Contact => [id, 225, y];
const mouse = { buttons: 1 };
const right = { buttons: 2 };
const touch = { tool: 1 };
const native = async () => (await frame()).scroll;
const scrolling = (value: boolean) => expect(find("thumb").props?.opacity).toBe(value ? 1 : 0.5);

function pointer(result: Frame, type: string, payload: Partial<Payload>) {
  expect(result.events.find((event) => event.type === type)?.payload).toMatchObject(payload);
}

beforeAll(() => {
  expect(Platform.OS).toBe("android");
  expect(require.resolve("@rnbase-ui/react/scroll-area")).toContain(
    join(directory, "node_modules"),
  );
});

beforeEach(() => {
  // File exchange latency must not clear data-scrolling through the idle timeout.
  jest.useFakeTimers({ doNotFake: ["Date", "performance", "queueMicrotask", "setImmediate"] });
});

afterEach(async () => {
  observations.push({ test: expect.getState().currentTestName, frames });
  frames = [];
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  jest.useRealTimers();
});

afterAll(() => {
  write("observations", observations);
  write("request-" + request, { done: true });
});

describe("<ScrollArea.Scrollbar /> › track pointer down", () => {
  it("225 ignores non-primary pointer presses", async () => {
    await layout();
    const track = find("track").tag;
    const down = await sample("down", [at(167)], right);
    expect(down.hit).toBe(track);
    pointer(down, "topPointerDown", { target: track, pointerType: "mouse", button: 2, buttons: 2 });
    expectPolicy(await native(), 0);
    const move = await sample("move", [at(187)], right);
    pointer(move, "topPointerMove", { button: -1, buttons: 2 });
    expectPolicy(await native(), 0);
    const up = await sample("up", [at(187)]);
    pointer(up, "topPointerUp", { button: 2, buttons: 0 });
    const ended = await native();
    expectPolicy(ended, 0);
    expect(ended.owner).toBe(-1);
    scrolling(false);
  });

  it("261 does not start a track gesture without a thumb", async () => {
    for (const overflowing of [false, true]) {
      await layout(false, overflowing);
      const down = await sample("down", [at(160)], mouse);
      expect(down.hit).toBe(find("track").tag);
      const held = await native();
      expectPolicy(held, 0);
      expect(held.owner).toBe(-1);
      await sample("up", [at(160)]);
      expectPolicy(await native(), 0);
      await React.act(async () => fabric.renderer.stopSurface(surface));
      fabric.reset();
    }
  });

  it("moves an overflowing stock viewport for a primary track press and settles on release", async () => {
    await layout();
    const down = await sample("down", [at(167)], mouse);
    expect(down.hit).toBe(find("track").tag);
    pointer(down, "topPointerDown", { button: 0, buttons: 1 });
    const held = await native();
    expect(held.owner).toBe(find("track").tag);
    expect(held.blocksNative).toBe(true);
    expectPolicy(held, 435, true);
    await sample("up", [at(167)]);
    const ended = await native();
    expectPolicy(ended, 400);
    expect(ended.owner).toBe(-1);
  });
});

describe("<ScrollArea.Thumb />", () => {
  it("235 clears scrolling state on pointer cancel without releasing stale capture", async () => {
    await layout();
    expect((await sample("down", [at(80)], mouse)).hit).toBe(find("thumb").tag);
    await sample("move", [at(113)], mouse);
    expectPolicy(await native(), 165, true);
    scrolling(true);
    const cancel = await sample("cancel", [at(113)]);
    expect(cancel.events.map(({ type }) => type)).toEqual(
      expect.arrayContaining(["topTouchCancel", "topPointerCancel"]),
    );
    const ended = await native();
    expectPolicy(ended, 165);
    expect(ended.owner).toBe(-1);
    scrolling(false);
    expect(fabric.pointerCapture.release).not.toHaveBeenCalled();
  });

  it("305 ends a drag whose release was missed instead of scrolling on hover", async () => {
    await layout();
    await sample("down", [at(80)], mouse);
    await sample("move", [at(100)], mouse);
    expectPolicy(await native(), 100, true);
    const unrelated = await sample("hover", [at(107, 3)]);
    pointer(unrelated, "topPointerMove", { pointerId: 3, buttons: 0 });
    const afterUnrelated = await native();
    await sample("move", [at(116)], mouse);
    const beforeMatch = await native();
    const missingUp = await sample("hover", [at(130)]);
    pointer(missingUp, "topPointerMove", { pointerId: 0, buttons: 0 });
    expect(missingUp.events.map(({ type }) => type)).toEqual(["topPointerMove"]);
    const afterFirstHover = await native();
    const opacity = find("thumb").props?.opacity;
    await sample("hover", [at(136)]);
    const afterSecondHover = await native();
    await sample("up", [at(136)]);
    const afterLateRelease = await native();
    expectPolicy(afterUnrelated, 100, true);
    expectPolicy(beforeMatch, 180, true);
    expectPolicy(afterFirstHover, 180);
    expect(opacity).toBe(0.5);
    expectPolicy(afterSecondHover, 180);
    expectPolicy(afterLateRelease, 180);
    expect(afterLateRelease.owner).toBe(-1);
  });

  it.each([0, 4])(
    "accepts a fresh press after hover ends a drag without a terminal event (id %s)",
    async (id) => {
      await layout();
      await sample("down", [at(80)], mouse);
      await sample("move", [at(100)], mouse);
      expectPolicy(await native(), 100, true);
      await sample("hover", [at(107)]);
      expectPolicy(await native(), 100);

      const replacement = await sample("down", [at(108, id)], mouse);
      expect(replacement.hit).toBe(find("thumb").tag);
      expect(
        replacement.events
          .filter(({ type }) => type.startsWith("topTouch"))
          .map(({ type }) => type),
      ).toEqual(["topTouchStart"]);
      const held = await native();
      await sample("move", [at(121, id)], mouse);
      const moved = await native();
      await sample("up", [at(121, id)]);
      const released = await native();
      expectPolicy(held, 100, true);
      expectPolicy(moved, 165, true);
      expectPolicy(released, 200);
      expect(released.owner).toBe(-1);
    },
  );

  describe("scroll snap", () => {
    it("503 restores viewport scroll snap on pointer cancel", async () => {
      await layout();
      await sample("down", [at(80)], mouse);
      expectPolicy(await native(), 0, true);
      await sample("cancel", [at(80)]);
      const ended = await native();
      expectPolicy(ended, 0);
      expect(ended.owner).toBe(-1);
      scrolling(false);
    });

    it("517 ignores a second pointer while a drag is active", async () => {
      await layout();
      await sample("down", [at(80, 1)], touch);
      await sample("move", [at(100, 1)], touch);
      const duringSecond = await native();
      expectPolicy(duringSecond, 100, true);
      expect(duringSecond.owner).toBe(find("track").tag);
      const second = await sample("add", [at(100, 1), at(105, 2)], { ...touch, index: 1 });
      pointer(second, "topTouchStart", {
        changedTouches: [expect.objectContaining({ identifier: 2 })],
        touches: [
          expect.objectContaining({ identifier: 1 }),
          expect.objectContaining({ identifier: 2 }),
        ],
      });
      expectPolicy(await native(), 100, true);
      await sample("lift", [at(100, 1), at(105, 2)], { ...touch, index: 1 });
      expectPolicy(await native(), 100, true);
      await sample("move", [at(113, 1)], touch);
      expectPolicy(await native(), 165, true);
      await sample("up", [at(113, 1)], touch);
      const ended = await native();
      expectPolicy(ended, 200);
      expect(ended.owner).toBe(-1);
    });

    it("535 lets a new pointer take over when capture was silently dropped", async () => {
      await layout();
      await sample("down", [at(80, 1)], touch);
      await sample("move", [at(100, 1)], touch);
      expectPolicy(await native(), 100, true);
      const replacement = await sample("down", [at(108, 2)], touch);
      expect(replacement.hit).toBe(find("thumb").tag);
      pointer(replacement, "topTouchStart", {
        touches: [expect.objectContaining({ identifier: 2 })],
      });
      expectPolicy(await native(), 100, true);
      await sample("move", [at(121, 2)], touch);
      expectPolicy(await native(), 165, true);
      await sample("up", [at(121, 2)], touch);
      expectPolicy(await native(), 200);
    });

    it("555 ignores non-primary pointer presses", async () => {
      await layout();
      const down = await sample("down", [at(80)], right);
      expect(down.hit).toBe(find("thumb").tag);
      pointer(down, "topPointerDown", { button: 2, buttons: 2 });
      expectPolicy(await native(), 0);
      const move = await sample("move", [at(93)], right);
      pointer(move, "topPointerMove", { button: -1, buttons: 2 });
      expectPolicy(await native(), 0);
      const up = await sample("up", [at(93)]);
      pointer(up, "topPointerUp", { button: 2, buttons: 0 });
      const ended = await native();
      expectPolicy(ended, 0);
      expect(ended.owner).toBe(-1);
      scrolling(false);
      expect(fabric.pointerCapture.set).not.toHaveBeenCalled();
    });
  });
});
