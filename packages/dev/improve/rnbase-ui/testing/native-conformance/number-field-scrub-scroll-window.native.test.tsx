import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.setTimeout(360_000);
jest.unmock("react-native/Libraries/Components/TextInput/TextInput");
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

const fabric = createFabricHarness();
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { NumberField } =
  require("@rnbase-ui/react/number-field") as typeof import("@rnbase-ui/react/number-field");
const { ScrollView, View } = require("react-native") as typeof import("react-native");
const directory = process.env.RNBASE_NUMBER_FIELD_SCRUB_SCROLL_EXCHANGE!;
const packed = process.env.SELECT_PACKAGE_STAGE!;
const surface = 1;
const find = (id: string) => fabric.find(surface, id)!;
type Host = ReturnType<typeof find>;
type Rect = [x: number, y: number, width: number, height: number];
type Contact = [id: number, x: number, y: number];
type Motion = { action: number; contacts: Contact[]; index: number; tool: number };
type Touch = { identifier: number; target: number };
type Frame = {
  hit?: number;
  eventTime?: number;
  events: {
    type: string;
    payload: { target: number; touches?: Touch[]; changedTouches?: Touch[] };
  }[];
  scroll: {
    x: number;
    y: number;
    height: number;
    contentHeight: number;
    owner: number;
    blocksNative: boolean;
  };
};
const bounds: Record<string, Rect> = {
  scene: [0, 0, 390, 640],
  scroll: [20, 60, 260, 210],
  content: [20, 60, 260, 800],
  root: [20, 60, 260, 290],
  input: [35, 85, 100, 40],
  scrub: [35, 150, 110, 110],
  peer: [155, 150, 110, 110],
};
const action = { down: 0, up: 1, move: 2, cancel: 3, add: 5, lift: 6 } as const;
let request = 0;

function project(node: Host, nodes: Map<number, Host>, parent: Rect): object {
  const rect = bounds[node.props?.testID ?? ""] ?? parent;
  nodes.set(node.tag, node);
  return {
    tag: node.tag,
    name: node.name,
    rect,
    move: Boolean(node.props?.testID === "scrub"),
    ...(node.name === "RCTScrollView" && { snap: { paging: false, interval: 0 } }),
    children: node.children.map((child) =>
      project(child, nodes, node.name === "RCTScrollView" ? bounds.content! : rect),
    ),
  };
}

function write(name: string, value: object) {
  const path = join(directory, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

beforeAll(() => {
  expect(require.resolve("@rnbase-ui/react/number-field")).toContain(join(packed, "node_modules"));
});

afterAll(() => write(`request-${request}`, { done: true }));

async function replay(
  pointerEvents: boolean,
  scene: string,
  run: (mounted: Awaited<ReturnType<typeof mount>>) => Promise<void>,
) {
  const mounted = await mount(pointerEvents);
  try {
    await run(mounted);
  } finally {
    write(`${scene}-${pointerEvents ? "pointer" : "responder"}`, {
      tags: mounted.tags,
      trace: mounted.trace,
    });
    await mounted.cancelRemaining();
    await React.act(async () => fabric.renderer.stopSurface(surface));
    fabric.reset();
  }
}

async function mount(pointerEvents: boolean) {
  const changes: [number | null, string][] = [];
  const commits: [number | null, string][] = [];
  const scrollOffsets: number[] = [];
  const clicks: string[] = [];
  const trace: unknown[] = [];
  await React.act(async () => {
    fabric.renderer.render(
      <View testID="scene" collapsable={false}>
        <ScrollView
          testID="scroll"
          scrollEventThrottle={16}
          onScroll={(event) => scrollOffsets.push(event.nativeEvent.contentOffset.y)}
        >
          <View testID="content" collapsable={false}>
            <NumberField.Root
              testID="root"
              defaultValue={0}
              style={({ scrubbing }) => ({ opacity: scrubbing ? 0.5 : 1 })}
              onValueChange={(value, details) => changes.push([value, details.reason])}
              onValueCommitted={(value, details) => commits.push([value, details.reason])}
            >
              <NumberField.Input testID="input" />
              <NumberField.ScrubArea testID="scrub" onClick={() => clicks.push("scrub")} />
              <View testID="peer" collapsable={false} />
            </NumberField.Root>
          </View>
        </ScrollView>
      </View>,
      surface,
      null,
      true,
    );
  });
  const tags = { scrub: find("scrub").tag, peer: find("peer").tag, scroll: find("scroll").tag };
  let attach = true;
  let active: Contact[] = [];
  async function frame(motion?: Motion) {
    const step = request++;
    const nodes = new Map<number, Host>();
    const responders = fabric.setIsJSResponder.mock.calls.map(([{ tag }, active, block]) => ({
      tag,
      active,
      block,
    }));
    fabric.setIsJSResponder.mockClear();
    write(`request-${step}`, {
      tree: project(find("scene"), nodes, bounds.scene!),
      ...(attach && { pointerEvents, fabricTransport: true, relayNativeGestures: true }),
      scrollTag: tags.scroll,
      commands: [],
      responders,
      ...motion,
      eventTime: 1000 + step * 50,
    });
    attach = false;
    const response = join(directory, `response-${step}.json`);
    const deadline = Date.now() + (step === 0 ? 300_000 : 30_000);
    while (!existsSync(response)) {
      if (Date.now() > deadline) throw new Error(`No Android result for step ${step}`);
      await wait(10);
    }
    const result = JSON.parse(readFileSync(response, "utf8")) as Frame;
    await fabric.dispatchBatch(
      result.events.map(({ type, payload }) => {
        const node = nodes.get(payload.target);
        if (!node) throw new Error(`Missing ${type} target ${payload.target}`);
        return { node, type, payload };
      }),
    );
    const state = {
      value: find("input").props?.text,
      scrubbing: find("root").props?.opacity === 0.5,
      changes: [...changes],
      commits: [...commits],
      clicks: [...clicks],
      scrollOffsets: [...scrollOffsets],
    };
    trace.push({ motion, responders, ...result, state });
    return { ...result, state };
  }
  function sample(kind: keyof typeof action, contacts: Contact[], index = 0) {
    active = kind === "up" || kind === "cancel" ? [] : contacts;
    if (kind === "lift") active = contacts.filter((_, i) => i !== index);
    return frame({ action: action[kind], contacts, index, tool: 1 });
  }
  async function cancelRemaining() {
    if (active.length) await sample("cancel", active);
  }
  expect((await frame()).scroll).toMatchObject({ height: 210, contentHeight: 800, y: 0 });
  return { tags, frame, sample, trace, cancelRemaining };
}

function expectContacts(frame: Frame, expected: number[]) {
  const start = frame.events.find(({ type }) => type === "topTouchStart");
  expect(start?.payload.touches?.map(({ identifier }) => identifier)).toEqual(expected);
}

const first = (x: number, y: number): Contact => [1, x, y];
const second = (x: number, y: number): Contact => [2, x, y];

describe.each([false, true])(
  "Android NumberField scrub and scroll with pointer dispatch %s",
  (pointerEvents) => {
    it("75 keeps a single scrub in the child and lets the same drag scroll from a nearby peer", async () => {
      await replay(pointerEvents, "75-single", async ({ tags, frame, sample }) => {
        const down = await sample("down", [first(65, 220)]);
        expect(down.hit).toBe(tags.scrub);
        expectContacts(down, [1]);
        expect((await frame()).scroll).toMatchObject({
          owner: tags.scrub,
          blocksNative: true,
          y: 0,
        });
        await sample("move", [first(83, 184)]);
        const held = await sample("move", [first(96, 141)]);
        expect(held.scroll).toMatchObject({ y: 0, blocksNative: true });
        expect(held.state).toMatchObject({
          value: "31",
          scrubbing: true,
          changes: [
            [18, "scrub"],
            [31, "scrub"],
          ],
          commits: [],
          scrollOffsets: [],
        });
        const up = await sample("up", [first(96, 141)]);
        expect(up.state).toMatchObject({
          value: "31",
          scrubbing: false,
          commits: [[31, "scrub"]],
          clicks: [],
        });
        expect((await frame()).scroll).toMatchObject({ y: 0, owner: -1, blocksNative: false });

        const peer = await sample("down", [first(185, 220)]);
        expect(peer.hit).toBe(tags.peer);
        await sample("move", [first(203, 184)]);
        const scrolled = await sample("move", [first(216, 141)]);
        expect(scrolled.scroll.y).toBeGreaterThan(0);
        expect(scrolled.state.scrollOffsets).toContain(scrolled.scroll.y);
        await sample("cancel", [first(216, 141)]);
        expect((await frame()).state).toMatchObject({
          value: "31",
          changes: held.state.changes,
          commits: [[31, "scrub"]],
          clicks: [],
        });
      });
    });

    it("83 hands two simultaneous contacts to the parent before movement", async () => {
      await replay(pointerEvents, "83-handoff", async ({ tags, frame, sample }) => {
        const down = await sample("down", [first(65, 220)]);
        expect(down.hit).toBe(tags.scrub);
        expect((await frame()).scroll).toMatchObject({
          owner: tags.scrub,
          blocksNative: true,
          y: 0,
        });
        const add = await sample("add", [first(65, 220), second(105, 220)], 1);
        const afterAdd = await frame();
        const intercepted = await sample("move", [first(73, 184), second(113, 184)]);
        const moved = await sample("move", [first(81, 141), second(121, 141)]);
        await sample("lift", [first(81, 141), second(121, 141)], 1);
        await sample("up", [first(81, 141)]);
        const ended = await frame();
        expect(add.hit).toBe(tags.scrub);
        expectContacts(add, [1, 2]);
        expect(add.state).toMatchObject({
          value: "0",
          scrubbing: false,
          changes: [],
          commits: [],
          clicks: [],
        });
        expect(afterAdd.scroll).toMatchObject({ blocksNative: false, y: 0 });
        expect(intercepted.events.map(({ type }) => type)).toEqual(
          expect.arrayContaining(["topTouchCancel", "topScrollBeginDrag"]),
        );
        expect(moved.scroll.y).toBeGreaterThan(0);
        expect(moved.state.scrollOffsets).toContain(moved.scroll.y);
        expect(ended.state).toMatchObject({
          value: "0",
          scrubbing: false,
          changes: [],
          commits: [],
          clicks: [],
        });
        expect(ended.scroll).toMatchObject({ owner: -1, blocksNative: false });
      });
    });

    it("83 keeps a quick second finger lift from resuming or committing the original scrub", async () => {
      await replay(pointerEvents, "83-quick-lift", async ({ frame, sample }) => {
        await sample("down", [first(65, 220)]);
        await sample("move", [first(73, 220)]);
        expectContacts(await sample("add", [first(73, 220), second(105, 220)], 1), [1, 2]);
        await sample("lift", [first(73, 220), second(105, 220)], 1);
        const remainder = await sample("move", [first(91, 220)]);
        expect(remainder.state).toMatchObject({
          value: "8",
          scrubbing: false,
          changes: [[8, "scrub"]],
          commits: [],
          clicks: [],
        });
        const up = await sample("up", [first(91, 220)]);
        expect(up.state).toMatchObject({
          value: "8",
          scrubbing: false,
          changes: [[8, "scrub"]],
          commits: [],
          clicks: [],
        });
        expect((await frame()).scroll).toMatchObject({ y: 0, owner: -1, blocksNative: false });

        await sample("down", [first(65, 220)]);
        await sample("move", [first(75, 220)]);
        expect((await sample("up", [first(75, 220)])).state).toMatchObject({
          value: "18",
          scrubbing: false,
          commits: [[18, "scrub"]],
        });
      });
    });

    it("75 clears a canceled scrub without committing and restores scrolling", async () => {
      await replay(pointerEvents, "75-cancel", async ({ tags, frame, sample }) => {
        await sample("down", [first(65, 220)]);
        const held = await sample("move", [first(75, 206)]);
        expect(held.state).toMatchObject({ value: "10", scrubbing: true, commits: [] });
        expect(held.scroll).toMatchObject({ owner: tags.scrub, blocksNative: true, y: 0 });
        const canceled = await sample("cancel", [first(75, 206)]);
        const cleaned = await frame();
        await sample("down", [first(185, 220)]);
        await sample("move", [first(185, 184)]);
        const scrolled = await sample("move", [first(185, 141)]);
        await sample("up", [first(185, 141)]);
        expect(canceled.events.some(({ type }) => type === "topTouchCancel")).toBe(true);
        expect(canceled.state).toMatchObject({
          value: "10",
          scrubbing: false,
          changes: [[10, "scrub"]],
          commits: [],
          clicks: [],
        });
        expect(cleaned.scroll).toMatchObject({ y: 0, owner: -1, blocksNative: false });
        expect(scrolled.scroll.y).toBeGreaterThan(0);
      });
    });
  },
);
