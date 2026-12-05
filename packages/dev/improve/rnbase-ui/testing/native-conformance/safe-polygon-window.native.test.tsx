import * as React from "react";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/Utilities/Platform", () =>
  jest.requireActual("react-native/Libraries/Utilities/Platform.android"),
);
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

type Point = readonly [x: number, y: number];
type Box = [x: number, y: number, width: number, height: number];
type Frame = { local: Box; root: Box; window: Box; shown: boolean };
type Event = {
  type: string;
  payload: {
    target: number;
    clientX: number;
    clientY: number;
    pointerId: number;
    pointerType: string;
  };
};
type Reply = {
  frames: Record<number, Frame>;
  events: Event[];
  hit?: number;
  motion?: {
    pointerId: number;
    toolType: number;
    source: number;
    action: number;
    buttons: number;
    x: number;
    y: number;
    time: number;
  };
};

const noBox: Box = [0, 0, 0, 0];
let frames: Reply["frames"] = {};
const fabric = createFabricHarness({
  getBoundingClientRect: ({ tag }) => frames[tag]?.window ?? noBox,
  getMeasureRect: ({ tag }) => frames[tag]?.root ?? noBox,
});
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { View } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { PreviewCard } =
  require("@rnbase-ui/react/preview-card") as typeof import("@rnbase-ui/react/preview-card");
const { PopupTreeNode, usePopupNodeId } = jest.requireActual<{
  PopupTreeNode: React.ComponentType<{ id?: string; children: React.ReactNode }>;
  usePopupNodeId: () => string | undefined;
}>("../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/tree/PopupTree.js");

type Side = "top" | "bottom" | "left" | "right";
type Child = "open" | "contextless" | "closed";
type Change = { open: boolean; reason: string; time: number };

const center: Point = [50, 50];
const triggerOrigin: Point = [150, 150];
const extent = 100;
const gap = 20;
const cardSize = { width: extent, height: extent };
const noCollision = { side: "none", align: "none" } as const;
// Pinned input points. On Android the right and bottom edges themselves
// already hit the gap, so begin those two moves one pixel inside the trigger.
const placements = {
  top: { edge: [50, 0], trough: [50, -10], away: [50, 150] },
  bottom: { edge: [50, 99], trough: [50, 110], away: [50, -50] },
  left: { edge: [0, 50], trough: [-10, 50], away: [150, 50] },
  right: { edge: [99, 50], trough: [110, 50], away: [-50, 50] },
} satisfies Record<Side, Record<"edge" | "trough" | "away", Point>>;

function ContextlessNode({ children }: { children: React.ReactNode }) {
  const id = usePopupNodeId();
  return <PopupTreeNode id={id}>{children}</PopupTreeNode>;
}

function ChildCard({ child }: { child: Child }) {
  const card = (
    <PreviewCard.Root open={child !== "closed"}>
      <PreviewCard.Trigger testID="child-trigger" style={{ width: 30, height: 30 }} />
      <PreviewCard.Portal keepMounted>
        <PreviewCard.Positioner
          disableAnchorTracking
          side="bottom"
          style={{ width: 35, height: 35 }}
        >
          <PreviewCard.Popup testID="child-popup" style={{ width: 35, height: 35 }} />
        </PreviewCard.Positioner>
      </PreviewCard.Portal>
    </PreviewCard.Root>
  );
  return child === "contextless" ? <ContextlessNode>{card}</ContextlessNode> : card;
}

function Fixture({
  side,
  child,
  closeDelay,
  change,
}: {
  side: Side;
  child?: Child;
  closeDelay: number;
  change: NonNullable<React.ComponentProps<typeof PreviewCard.Root>["onOpenChange"]>;
}) {
  return (
    <View testID="scene">
      <PortalHost style={{ flex: 1 }}>
        <View
          testID="outside"
          style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}
        />
        <PreviewCard.Root onOpenChange={change}>
          <PreviewCard.Trigger
            testID="trigger"
            delay={0}
            closeDelay={closeDelay}
            style={{
              position: "absolute",
              left: triggerOrigin[0],
              top: triggerOrigin[1],
              ...cardSize,
            }}
          />
          <PreviewCard.Portal>
            <PreviewCard.Positioner
              testID="positioner"
              side={side}
              align="start"
              sideOffset={gap}
              collisionAvoidance={noCollision}
              disableAnchorTracking
              style={cardSize}
            >
              <PreviewCard.Popup testID="popup" style={cardSize}>
                {child && <ChildCard child={child} />}
              </PreviewCard.Popup>
            </PreviewCard.Positioner>
          </PreviewCard.Portal>
        </PreviewCard.Root>
      </PortalHost>
    </View>
  );
}

const exchange = process.env.RNBASE_SAFE_POLYGON_EXCHANGE!;
const yoga = process.env.RNBASE_SAFE_POLYGON_YOGA!;
const surface = 1;
const wallTime = Date.now;
const wallWait = setTimeout;
let request = 0;
let testTime = 0;
let lastPacketTime = 0;
let changes: Change[];
type Sample = {
  label: string;
  time: number;
  hosts: Record<string, Frame>;
  motion: Reply["motion"];
  hit: string | undefined;
  events: (Event & { owner: string | undefined })[];
  changes: Change[];
};
let samples: Sample[];
const recording = { origin: { x: 0, y: 0 }, cases: {} as Record<string, Sample[]> };
type Node = NonNullable<ReturnType<typeof fabric.find>>;
const find = (id: string) => fabric.find(surface, id);

function write(name: string, value: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read<T>(name: string, timeout = 60_000): Promise<T> {
  const path = join(exchange, name + ".json");
  const deadline = wallTime() + timeout;
  while (!existsSync(path)) {
    if (wallTime() >= deadline) throw new Error("Timed out waiting for Android " + path);
    await new Promise<void>((resolve) => wallWait(resolve, 10));
  }
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

const yogaKeys = [
  "display",
  "position",
  "flexDirection",
  "flexWrap",
  "alignItems",
  "left",
  "top",
  "right",
  "bottom",
  "width",
  "height",
  "flex",
  "flexShrink",
];

function layout(nodes: Map<number, Node>) {
  const rows: string[] = [];
  function add(node: Node, parent: number) {
    nodes.set(node.tag, node);
    const props = node.props as Record<string, unknown> | null;
    const values = yogaKeys.flatMap((key) => {
      const value = props?.[key];
      if (value == null) return [];
      if (typeof value !== "number" && typeof value !== "string") {
        throw new Error("Unsupported Yoga value for " + key);
      }
      return [[key, value]];
    });
    rows.push([node.tag, parent, values.length, ...values.flat()].join(" "));
    for (const child of node.children) add(child, node.tag);
  }
  add(find("scene")!, 0);
  const result = execFileSync(yoga, {
    input: ["400 400 " + rows.length, ...rows].join("\n"),
    encoding: "utf8",
  });
  return Object.fromEntries(
    result
      .trim()
      .split("\n")
      .map((line) => {
        const [tag, ...box] = line.split(" ").map(Number);
        return [tag, box as Box];
      }),
  );
}

function project(node: Node, boxes: Record<number, Box>, parent: Point = [0, 0]) {
  const [left, top, width, height] = boxes[node.tag];
  const x = parent[0] + left;
  const y = parent[1] + top;
  const props = node.props as Record<string, unknown> | null;
  return {
    tag: node.tag,
    name: node.name,
    rect: [x, y, width, height],
    hidden: props?.display === "none",
    pointerEvents: props?.pointerEvents,
    listeners: Object.fromEntries(
      Object.entries(props ?? {}).filter(([key, value]) => key.startsWith("onPointer") && value),
    ),
    children: node.children.map((child): unknown => project(child, boxes, [x, y])),
  };
}

async function tick(ms: number) {
  testTime += ms;
  await React.act(async () => jest.advanceTimersByTimeAsync(ms));
}

async function packet(label: string, point?: Point, reset = false): Promise<Sample> {
  const nodes = new Map<number, Node>();
  const boxes = layout(nodes);
  const step = request++;
  const coordinates = point && { x: triggerOrigin[0] + point[0], y: triggerOrigin[1] + point[1] };
  write("request-" + step, {
    tree: project(find("scene")!, boxes),
    ...coordinates,
    elapsed: testTime - lastPacketTime,
    measure: true,
    reset,
  });
  lastPacketTime = testTime;
  const result = await read<Reply>("response-" + step);
  const previous = frames;
  frames = result.frames;
  const name = (tag: number | undefined) =>
    tag === undefined ? undefined : nodes.get(tag)?.props?.testID;
  for (const [tag, node] of nodes) {
    const [x, y, width, height] = frames[tag].local;
    if (node.props?.onLayout && !previous[tag]?.local.every((v, i) => v === frames[tag].local[i])) {
      await fabric.dispatchNode(node, "topLayout", { layout: { x, y, width, height } });
    }
  }
  for (const { type, payload } of result.events) {
    const target = nodes.get(payload.target);
    if (target) await fabric.dispatchNode(target, type, payload);
  }
  await tick(0);
  const sample = {
    label,
    time: testTime,
    hosts: Object.fromEntries(
      [...nodes.keys()].flatMap((tag) => (name(tag) ? [[name(tag), frames[tag]]] : [])),
    ),
    motion: result.motion,
    hit: name(result.hit),
    events: result.events.map((event) => ({ ...event, owner: name(event.payload.target) })),
    changes: [...changes],
  };
  samples.push(sample);
  if (coordinates) {
    expect(sample.motion).toMatchObject({
      ...coordinates,
      pointerId: 0,
      toolType: 3,
      source: 8194,
      action: 7,
      buttons: 0,
    });
  }
  return sample;
}

const state = () => changes.map(({ open, reason }) => [open, reason]);
const opened = [[true, "trigger-hover"]];
const closed = [...opened, [false, "trigger-hover"]];

function expectMove(sample: Sample, target: string, leave?: string) {
  expect(sample.hit).toBe(target);
  const { x, y, pointerId } = sample.motion!;
  const payload = expect.objectContaining({
    clientX: x,
    clientY: y,
    pointerId,
    pointerType: "mouse",
  });
  expect(sample.events).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ type: "topPointerMove", owner: target, payload }),
      ...(leave
        ? [expect.objectContaining({ type: "topPointerLeave", owner: leave, payload })]
        : []),
    ]),
  );
}

async function open(side: Side, child?: Child, point: Point = center, closeDelay = 0) {
  await React.act(async () =>
    fabric.renderer.render(
      <Fixture
        {...{ side, child, closeDelay }}
        change={(open, { reason }) => changes.push({ open, reason, time: testTime })}
      />,
      surface,
      null,
      true,
    ),
  );
  expectMove(await packet("enter trigger", point, true), "trigger");
  expect(state()).toEqual(opened);
  await packet("measure positioned hosts");
  await packet("update positioning from native layout");
  const settled = await packet("settled geometry");
  const trigger = settled.hosts.trigger.root;
  expect(trigger).toEqual([...triggerOrigin, extent, extent]);
  expect(settled.hosts.trigger.window.slice(0, 2)).not.toEqual(triggerOrigin);
  const [x, y, width, height] = settled.hosts.positioner.root;
  const [tx, ty, tw, th] = trigger;
  expect([width, height]).toEqual([extent, extent]);
  expect(settled.hosts.popup).toMatchObject({ root: [x, y, width, height], shown: true });
  expect(
    {
      top: [x - tx, ty - (y + height)],
      bottom: [x - tx, y - (ty + th)],
      left: [y - ty, tx - (x + width)],
      right: [y - ty, x - (tx + tw)],
    }[side],
  ).toEqual([0, gap]);
  if (child) expect(settled.hosts["child-popup"].shown).toBe(child !== "closed");
  return [x - tx + width / 2, y - ty + height / 2] as const;
}

beforeAll(async () => {
  recording.origin = await read("surface", 300_000);
  expect(recording.origin.x).toBeGreaterThan(0);
  expect(recording.origin.y).toBeGreaterThan(0);
}, 310_000);
beforeEach(() => {
  jest.useFakeTimers();
  frames = {};
  testTime = 0;
  lastPacketTime = 0;
  changes = [];
  samples = recording.cases[expect.getState().currentTestName!] = [];
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  jest.useRealTimers();
});
afterAll(() => {
  write("recording", recording);
  write("request-" + request, { done: true });
});

describe("safePolygon", () => {
  it.each([
    ["does not close when a nested child is open", "open"],
    [
      "does not close when an open nested child is behind a contextless intermediary node",
      "contextless",
    ],
    ["closes after intent timeout when no nested child is open", "closed"],
  ] as const)("%s", async (_title, child) => {
    // A longer native watchdog separates the pinned polygon timer from fallback close.
    await open("right", child, [8, 0], 80);
    expectMove(await packet("last move owned by the trigger", [2, 0]), "trigger");
    expectMove(await packet("leave on pinned off-edge point", [3, -1]), "outside", "trigger");
    expect(state()).toEqual(opened);
    await tick(39);
    expect((await packet("before deadline")).hosts.popup.shown).toBe(true);
    expect(state()).toEqual(opened);
    await tick(1);
    const atDeadline = await packet("at deadline");
    expect(state()).toEqual(child === "closed" ? closed : opened);
    expect(atDeadline.hosts.popup?.shown ?? false).toBe(child !== "closed");
    await tick(10);
    const atFifty = await packet("pinned observation at 50 ms");
    expect(state()).toEqual(child === "closed" ? closed : opened);
    if (child !== "closed") {
      const [x, y, width, height] = atFifty.hosts["child-popup"].root;
      expectMove(
        await packet("continue across the window to the open child", [
          x + Math.floor(width / 2) - triggerOrigin[0],
          y + Math.floor(height / 2) - triggerOrigin[1],
        ]),
        "child-popup",
      );
      expect(state()).toEqual(opened);
    }
  });

  it.each(Object.keys(placements) as Side[])(
    "keeps open while moving through the trough on %s placement",
    async (side) => {
      const landing = await open(side, undefined, placements[side].edge);
      expectMove(
        await packet("cross into measured trough", placements[side].trough),
        "outside",
        "trigger",
      );
      expect(state()).toEqual(opened);
      await tick(39);
      expectMove(await packet("land on popup", landing), "popup");
      await tick(50);
      expect((await packet("after landing")).hosts.popup.shown).toBe(true);
      expect(state()).toEqual(opened);
    },
  );

  it.each(Object.keys(placements) as Side[])(
    "closes when moving away from corridor on %s placement",
    async (side) => {
      await open(side, undefined, placements[side].edge);
      expectMove(
        await packet("move to pinned opposite point", placements[side].away),
        "outside",
        "trigger",
      );
      expect(state()).toEqual(closed);
      expect(changes[1].time).toBe(0);
      expect((await packet("after opposite move")).hosts.popup?.shown ?? false).toBe(false);
    },
  );

  it("resets traversal state for a new handler invocation", async () => {
    await open("right", undefined, placements.right.edge);
    expectMove(await packet("first gap", placements.right.trough), "outside", "trigger");
    await tick(10);
    expectMove(await packet("land at pinned popup point", [130, 50]), "popup");
    await tick(10);
    expectMove(await packet("return to trigger", placements.right.edge), "trigger", "popup");
    await tick(5);
    expectMove(await packet("second gap", placements.right.trough), "outside", "trigger");
    await tick(26);
    expect((await packet("past both old deadlines")).hosts.popup.shown).toBe(true);
    expect(state()).toEqual(opened);
    await tick(13);
    expect((await packet("before new deadline")).hosts.popup.shown).toBe(true);
    await tick(1);
    expect((await packet("new deadline")).hosts.popup?.shown ?? false).toBe(false);
    expect(state()).toEqual(closed);
    expect(changes[1].time).toBe(65);
  });
});

it("expires its native watchdog when the mouse stops in the trough", async () => {
  await open("right", undefined, placements.right.edge, 80);
  expectMove(await packet("stop in the trough", placements.right.trough), "outside", "trigger");
  await tick(79);
  expect((await packet("stationary before deadline")).hosts.popup.shown).toBe(true);
  await tick(1);
  expect((await packet("stationary at deadline")).hosts.popup?.shown ?? false).toBe(false);
  expect(state()).toEqual(closed);
  expect(changes[1].time).toBe(80);
});
