import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";
import type { ViewProps } from "react-native";

jest.setTimeout(360_000);
jest.unmock("react-native/Libraries/Components/TextInput/TextInput");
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

type Rect = [number, number, number, number];
const surface = 1;
const scene: Rect = [0, 0, 200, 80];
const rects: Record<string, Rect> = {
  input: [0, 0, 200, 20],
  first: [20, 24, 60, 24],
  second: [110, 24, 60, 24],
};
const fabric = createFabricHarness({
  getBoundingClientRect: (node) => rectFor(node),
  getInnerSize: (node) => {
    const [, , width, height] = rectFor(node);
    return [width, height];
  },
});
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { NumberField } =
  require("@rnbase-ui/react/number-field") as typeof import("@rnbase-ui/react/number-field");
const exchange = process.env.RNBASE_NUMBER_FIELD_SCRUB_EXCHANGE!;
const find = (id: string) => fabric.find(surface, id)!;
type Node = NonNullable<ReturnType<typeof fabric.find>>;
type Pointer = "down" | "move" | "up" | "cancel";
type NativeEvent = {
  type: string;
  payload: {
    target: number;
    pointerId?: number;
    pointerType?: string;
    button?: number;
    buttons?: number;
  };
};
type Frame = { hit: number; events: NativeEvent[]; eventTime: number };
const controls = ["first", "second"] as const;
type Control = (typeof controls)[number];
const actions = {
  down: [0, "topPointerDown"],
  up: [1, "topPointerUp"],
  move: [2, "topPointerMove"],
  cancel: [3, "topPointerCancel"],
} as const;
let request = 0;

function rectFor(node: Node): Rect {
  return rects[node.props?.testID ?? ""] ?? scene;
}

function project(node: Node, nodes: Map<number, Node>, parentRect = scene): object {
  nodes.set(node.tag, node);
  const props = node.props as
    | (Node["props"] & Pick<ViewProps, "onPointerMove" | "pointerEvents">)
    | null;
  const rect = rects[props?.testID ?? ""] ?? parentRect;
  return {
    tag: node.tag,
    name: node.name,
    rect,
    move: Boolean(props?.onPointerMove),
    pointerEvents: props?.pointerEvents,
    children: node.children.map((child) => project(child, nodes, rect)),
  };
}

function write(name: string, value: object) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});
afterAll(() => write(`request-${request}`, { done: true }));

async function verify(
  id: string,
  check: (field: Awaited<ReturnType<typeof mount>>) => Promise<void>,
) {
  const field = await mount();
  try {
    await check(field);
  } finally {
    write(id, { trace: field.trace });
  }
}

async function mount() {
  const changes: [number | null, string][] = [];
  const commits: [number | null, string][] = [];
  const clicks: Control[] = [];
  const trace: object[] = [];
  const retained = new Map<number, Node>();
  let attach = true;
  await React.act(async () => {
    fabric.renderer.render(
      <NumberField.Root
        testID="root"
        defaultValue={0}
        style={({ scrubbing }) => ({ opacity: scrubbing ? 0.5 : 1 })}
        onValueChange={(value, details) => changes.push([value, details.reason])}
        onValueCommitted={(value, details) => commits.push([value, details.reason])}
      >
        <NumberField.Input testID="input" />
        <NumberField.ScrubArea testID="first" onClick={() => clicks.push("first")}>
          <NumberField.ScrubAreaCursor testID="first-cursor" />
        </NumberField.ScrubArea>
        <NumberField.ScrubArea testID="second" onClick={() => clicks.push("second")}>
          <NumberField.ScrubAreaCursor testID="second-cursor" />
        </NumberField.ScrubArea>
      </NumberField.Root>,
      surface,
      null,
      true,
    );
  });
  function snapshot() {
    return {
      value: find("input").props?.text,
      scrubbing: find("root").props?.opacity === 0.5,
      cursor: controls.filter((area) => find(`${area}-cursor`)),
      changes: [...changes],
      commits: [...commits],
      clicks: [...clicks],
    };
  }
  let eventTime = 0;
  async function mouse(phase: Pointer, x: number, area: Control, late = false) {
    const step = request++;
    const nodes = new Map<number, Node>();
    const tree = project(find("root"), nodes);
    const [action, eventName] = actions[phase];
    write(`request-${step}`, {
      tree,
      ...(attach && { pointerEvents: true }),
      tool: 3,
      action,
      buttons: phase === "down" || phase === "move" ? 1 : 0,
      contacts: [[1, x, 36]],
    });
    attach = false;
    const path = join(exchange, `response-${step}.json`);
    const deadline = Date.now() + (step === 0 ? 300_000 : 30_000);
    while (!existsSync(path)) {
      if (Date.now() > deadline) throw new Error(`No Android result for ${phase} on ${area}`);
      await new Promise<void>((resolve) => setTimeout(resolve, 10));
    }
    const frame = JSON.parse(readFileSync(path, "utf8")) as Frame;
    eventTime = frame.eventTime;
    const events = frame.events.map(({ type, payload }) => {
      const node = nodes.get(payload.target) ?? retained.get(payload.target);
      if (!node) throw new Error(`No Fabric host for ${type} tag ${payload.target}`);
      return { node, type, payload };
    });
    for (const [tag, node] of nodes) retained.set(tag, node);
    await fabric.dispatchBatch(events);
    const tag = find(area).tag;
    const pointer = frame.events.find(({ type }) => type === eventName);
    const state = {
      ...snapshot(),
      captured: controls.filter((control) =>
        fabric.pointerCapture.set.mock.calls.some(
          ([node, id]) => node.tag === find(control).tag && fabric.pointerCapture.has(node, id),
        ),
      ),
    };
    trace.push({ phase, x, area, state, ...frame });
    expect(frame.hit).toBe(tag);
    expect(pointer?.payload).toMatchObject({ target: tag, pointerType: "mouse" });
    if (phase === "down" || phase === "up") {
      expect(pointer?.payload).toMatchObject({
        button: late ? -1 : 0,
        buttons: phase === "down" ? 1 : 0,
      });
    }
    if (late) {
      expect(frame.events).toContainEqual(
        expect.objectContaining({
          type: "topClick",
          payload: expect.objectContaining({ target: tag, pointerType: "mouse" }),
        }),
      );
    }
    return state;
  }
  return { mouse, snapshot, trace, eventTime: () => eventTime };
}

function expectOwner(
  state: { scrubbing: boolean; cursor: Control[]; captured: Control[] },
  area: Control | null,
) {
  expect(state.scrubbing).toBe(area !== null);
  expect(state.cursor).toEqual(area === null ? [] : [area]);
  expect(state.captured).toEqual(area === null ? [] : [area]);
}

test("a quick mouse contact leaves a separate 10-point drag free to commit", async () => {
  await verify("quick-and-drag", async ({ mouse, snapshot, eventTime }) => {
    expect(snapshot()).toEqual({
      value: "0",
      scrubbing: false,
      cursor: [],
      changes: [],
      commits: [],
      clicks: [],
    });
    const down = await mouse("down", 50, "first");
    const started = eventTime();
    expectOwner(down, "first");
    expect(down.commits).toEqual([]);
    const quick = await mouse("up", 50, "first");
    expect(eventTime() - started).toBeLessThanOrEqual(32);
    expectOwner(quick, null);
    expect(quick).toMatchObject({
      value: "0",
      changes: [],
      commits: [[0, "scrub"]],
      clicks: ["first"],
    });

    expectOwner(await mouse("down", 50, "first"), "first");
    const move = await mouse("move", 60, "first");
    expectOwner(move, "first");
    expect(move).toMatchObject({ value: "10", changes: [[10, "scrub"]], commits: [[0, "scrub"]] });
    const up = await mouse("up", 60, "first");
    expectOwner(up, null);
    expect(up).toMatchObject({
      value: "10",
      changes: [[10, "scrub"]],
      commits: [
        [0, "scrub"],
        [10, "scrub"],
      ],
      clicks: ["first"],
    });
  });
});

test("an ordinary Android mouse drag commits once at release", async () => {
  await verify("ordinary-drag", async ({ mouse }) => {
    expectOwner(await mouse("down", 50, "first"), "first");
    const move = await mouse("move", 60, "first");
    expectOwner(move, "first");
    expect(move).toMatchObject({ value: "10", changes: [[10, "scrub"]], commits: [] });
    const up = await mouse("up", 60, "first");
    expectOwner(up, null);
    expect(up).toMatchObject({
      value: "10",
      changes: [[10, "scrub"]],
      commits: [[10, "scrub"]],
      clicks: [],
    });
  });
});

test("cancel and a late release leave the next scrub area free to take ownership", async () => {
  await verify("cancel-and-late-release", async ({ mouse }) => {
    expectOwner(await mouse("down", 50, "first"), "first");
    expectOwner(await mouse("move", 60, "first"), "first");
    const canceled = await mouse("cancel", 60, "first");
    expectOwner(canceled, null);
    expect(canceled).toMatchObject({
      value: "10",
      changes: [[10, "scrub"]],
      commits: [],
      clicks: [],
    });
    const late = await mouse("up", 60, "first", true);
    expect(late).toEqual(canceled);

    expectOwner(await mouse("down", 140, "second"), "second");
    expectOwner(await mouse("move", 150, "second"), "second");
    const up = await mouse("up", 150, "second");
    expectOwner(up, null);
    expect(up).toMatchObject({
      value: "20",
      changes: [
        [10, "scrub"],
        [20, "scrub"],
      ],
      commits: [[20, "scrub"]],
      clicks: [],
    });
  });
});
