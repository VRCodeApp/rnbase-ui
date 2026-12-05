import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";
import type { PointerEvent as RNPointerEvent, ViewProps, ViewStyle } from "react-native";

jest.setTimeout(360_000);
jest.unmock("react-native/Libraries/Components/TextInput/TextInput");
jest.unmock("react-native/Libraries/Components/Pressable/Pressable");
jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Text/Text");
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
  amount: [30, 28, 24, 16],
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
const { Pressable, Text, View } = require("react-native") as typeof import("react-native");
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
type CaptureAction =
  | "focus"
  | "request"
  | "release"
  | "model-grant"
  | "model-loss"
  | "relative-mouse"
  | "relative-trackpad";
type CaptureProbe = {
  phase: CaptureAction;
  target: number;
  peer: number;
  editor: number;
  buttons: number;
};
type CaptureFrame = {
  target: number;
  focus: number;
  targetClass: string;
  inputChannel: boolean;
  before: boolean;
  targetCapture: boolean;
  peerCapture: boolean;
  notices: boolean[];
  capturedInput: Array<{
    target: number;
    source: number;
    tool: number;
    x: number;
    y: number;
    relativeX: number;
    relativeY: number;
    buttons: number;
  }>;
};
type Frame = { hit: number; events: NativeEvent[]; eventTime: number; capture?: CaptureFrame };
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
    ...(node.name === "RCTText" && {
      text: node.children.map((child) => child.props?.text ?? "").join(""),
    }),
    children: node.children
      .filter(({ name }) => name !== "RCTRawText")
      .map((child) => project(child, nodes, rect)),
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

function mountContactStream(tool = 3) {
  const retained = new Map<number, Node>();
  let attach = true;
  return async (phase: Pointer, x: number, capture?: CaptureProbe) => {
    const step = request++;
    const nodes = new Map<number, Node>();
    const tree = project(find("root"), nodes);
    write(`request-${step}`, {
      tree,
      ...(attach && { pointerEvents: true }),
      ...(capture
        ? { capture }
        : {
            tool,
            action: actions[phase][0],
            buttons: tool === 3 && (phase === "down" || phase === "move") ? 1 : 0,
            contacts: [[1, x, 36]],
          }),
    });
    attach = false;
    const path = join(exchange, `response-${step}.json`);
    const deadline = Date.now() + (step === 0 ? 300_000 : 30_000);
    while (!existsSync(path)) {
      if (Date.now() > deadline) throw new Error(`No Android result for ${phase} at ${x}`);
      await new Promise<void>((resolve) => setTimeout(resolve, 10));
    }
    const frame = JSON.parse(readFileSync(path, "utf8")) as Frame;
    const events = frame.events.map(({ type, payload }) => {
      const node = nodes.get(payload.target) ?? retained.get(payload.target);
      if (!node) throw new Error(`No Fabric host for ${type} tag ${payload.target}`);
      return { node, type, payload };
    });
    for (const [tag, node] of nodes) retained.set(tag, node);
    await fabric.dispatchBatch(events);
    return frame;
  };
}

async function verify(
  id: string,
  check: (field: Awaited<ReturnType<typeof mount>>) => Promise<void>,
  observeCapture = false,
) {
  const field = await mount(observeCapture);
  try {
    await check(field);
  } finally {
    write(id, { trace: field.trace });
  }
}

async function mount(observeCapture: boolean) {
  const changes: [number | null, string][] = [];
  const commits: [number | null, string][] = [];
  const clicks: Control[] = [];
  const trace: object[] = [];
  const callbacks: [string, number][] = [];
  const contact = mountContactStream();
  function observe(phase: string) {
    return ({ nativeEvent }: RNPointerEvent) => {
      const target: unknown = Reflect.get(nativeEvent, "target");
      if (typeof target !== "number") throw new Error(`Missing native target for ${phase}`);
      callbacks.push([phase, target]);
    };
  }
  const observedProps = observeCapture
    ? {
        onPointerDown: observe("down"),
        onPointerMove: observe("move"),
        onPointerUp: observe("up"),
        onPointerCancel: observe("cancel"),
        onPointerLeave: observe("leave"),
        onGotPointerCapture: observe("got"),
        onLostPointerCapture: observe("lost"),
      }
    : {};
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
        <NumberField.ScrubArea
          testID="first"
          onClick={() => clicks.push("first")}
          {...observedProps}
        >
          <NumberField.ScrubAreaCursor testID="first-cursor" />
        </NumberField.ScrubArea>
        <NumberField.ScrubArea
          testID="second"
          onClick={() => clicks.push("second")}
          {...observedProps}
        >
          <NumberField.ScrubAreaCursor testID="second-cursor" />
        </NumberField.ScrubArea>
      </NumberField.Root>,
      surface,
      null,
      true,
    );
  });
  function snapshot() {
    const visible = controls.filter((area) => find(`${area}-cursor`));
    return {
      value: find("input").props?.text,
      scrubbing: find("root").props?.opacity === 0.5,
      cursor: visible,
      ...(observeCapture && {
        cursorOffsets: visible.map((area) => {
          const host = find(area).children.find(({ children }) =>
            children.includes(find(`${area}-cursor`)),
          );
          const props:
            | (ViewStyle & Pick<ViewProps, "pointerEvents" | "importantForAccessibility">)
            | undefined = host?.props ?? undefined;
          const { left, top, transform, pointerEvents, importantForAccessibility } = props ?? {};
          return { area, left, top, transform, pointerEvents, importantForAccessibility };
        }),
      }),
      changes: [...changes],
      commits: [...commits],
      clicks: [...clicks],
    };
  }
  let eventTime = 0;
  async function mouse(phase: Pointer, x: number, area: Control, late = false) {
    const start = callbacks.length;
    const frame = await contact(phase, x);
    eventTime = frame.eventTime;
    const tag = find(area).tag;
    const pointer = frame.events.find(({ type }) => type === actions[phase][1]);
    const state = {
      ...snapshot(),
      captured: controls.filter((control) =>
        fabric.pointerCapture.set.mock.calls.some(
          ([node, id]) => node.tag === find(control).tag && fabric.pointerCapture.has(node, id),
        ),
      ),
    };
    trace.push({ phase, x, area, state, ...frame, callbacks: callbacks.slice(start) });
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
  async function capture(phase: CaptureAction, buttons = 0) {
    const start = callbacks.length;
    const frame = await contact("move", 0, {
      phase,
      buttons,
      target: find("first").tag,
      peer: find("second").tag,
      editor: find("input").tag,
    });
    const result = { ...frame, callbacks: callbacks.slice(start), state: snapshot() };
    trace.push(result);
    expect(frame.capture).toBeDefined();
    return { ...result, native: frame.capture! };
  }
  return { mouse, capture, callbacks, snapshot, trace, eventTime: () => eventTime };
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

test("an unacknowledged window capture and RN capture rejection leave the ordinary mouse path intact", async () => {
  await verify(
    "capture-unacknowledged",
    async ({ mouse, capture, callbacks }) => {
      fabric.pointerCapture.set.mockImplementationOnce(() => {
        throw Object.assign(new Error("Inactive pointer"), { name: "NotFoundError" });
      });
      const down = await mouse("down", 50, "first");
      expect(down).toMatchObject({ scrubbing: true, cursor: ["first"], captured: [] });
      expect(fabric.pointerCapture.set).toHaveBeenCalledTimes(1);

      await capture("focus");
      const request = await capture("request");
      expect(request.native).toMatchObject({
        targetClass: "ReactViewGroup",
        before: false,
        targetCapture: false,
        peerCapture: false,
        inputChannel: false,
        notices: [],
      });
      const relative = await capture("relative-mouse", 1);
      expect(relative.native.capturedInput).toEqual([]);
      expect(relative.callbacks).toEqual([]);
      expect(relative.state).toMatchObject({
        value: "0",
        scrubbing: true,
        cursor: ["first"],
        changes: [],
      });

      expect(await mouse("move", 60, "first")).toMatchObject({ value: "10", cursor: ["first"] });
      expectOwner(await mouse("up", 60, "first"), null);
      expect(callbacks.map(([phase]) => phase)).toEqual(
        expect.arrayContaining(["down", "move", "up"]),
      );
      expect(callbacks.some(([phase]) => phase === "got" || phase === "lost")).toBe(false);
    },
    true,
  );
});

test("a modeled window grant after a real quick click does not revive the scrub or move its cursor", async () => {
  await verify(
    "capture-late-window-notice",
    async ({ mouse, capture, snapshot, eventTime }) => {
      await capture("focus");
      expectOwner(await mouse("down", 50, "first"), "first");
      const down = eventTime();
      expect((await capture("request")).native.targetCapture).toBe(false);
      expectOwner(await mouse("up", 50, "first"), null);
      expect(eventTime() - down).toBeLessThan(30);
      const released = snapshot();
      expect(released).toMatchObject({ value: "0", commits: [[0, "scrub"]], clicks: ["first"] });
      const grant = await capture("model-grant");
      expect(grant.native).toMatchObject({
        before: false,
        targetCapture: true,
        peerCapture: true,
        notices: [true],
      });
      expect(grant.state).toEqual(released);
      expect(grant.callbacks).toEqual([]);

      const relative = await capture("relative-mouse");
      expect(relative.native.capturedInput).toEqual([
        expect.objectContaining({
          target: find("input").tag,
          source: 0x20004,
          x: 9,
          y: -4,
          buttons: 0,
        }),
      ]);
      expect(relative.callbacks).toEqual([]);
      expect(relative.state).toEqual(released);
      expect((await capture("release")).native).toMatchObject({
        before: true,
        targetCapture: true,
        peerCapture: true,
        inputChannel: false,
        notices: [],
      });
      const loss = await capture("model-loss");
      expect(loss.native).toMatchObject({
        before: true,
        targetCapture: false,
        peerCapture: false,
        notices: [false],
      });
      expect(loss.callbacks).toEqual([]);
      expect(loss.state).toEqual(released);
      expectOwner(await mouse("down", 140, "second"), "second");
      await mouse("move", 150, "second");
      expect(await mouse("up", 150, "second")).toMatchObject({
        value: "10",
        scrubbing: false,
        cursor: [],
        changes: [[10, "scrub"]],
        commits: [
          [0, "scrub"],
          [10, "scrub"],
        ],
        clicks: ["first"],
      });
    },
    true,
  );
});

test("a window capture loss does not synthesize an RN callback and a stock cancel retires the held owner", async () => {
  await verify(
    "capture-held-window-loss",
    async ({ mouse, capture, callbacks, snapshot }) => {
      expectOwner(await mouse("down", 50, "first"), "first");
      expectOwner(await mouse("move", 60, "first"), "first");
      const held = snapshot();
      expect(held).toMatchObject({
        value: "10",
        changes: [[10, "scrub"]],
        commits: [],
        cursorOffsets: [
          {
            area: "first",
            left: 40,
            top: 12,
            transform: [{ translateX: "-50%" }, { translateY: "-50%" }],
            pointerEvents: "none",
            importantForAccessibility: "no-hide-descendants",
          },
        ],
      });
      await capture("focus");
      await capture("request");
      const grant = await capture("model-grant");
      expect(grant.native).toMatchObject({ targetCapture: true, notices: [true] });
      expect(grant.callbacks).toEqual([]);

      const mouseSample = await capture("relative-mouse", 1);
      expect(mouseSample.native.capturedInput).toEqual([
        expect.objectContaining({
          target: find("input").tag,
          source: 0x20004,
          x: 9,
          y: -4,
          buttons: 1,
        }),
      ]);
      expect(mouseSample.callbacks).toEqual([]);
      expect(mouseSample.state).toEqual(held);

      const trackpad = await capture("relative-trackpad", 1);
      expect(trackpad.native.capturedInput).toEqual([
        expect.objectContaining({
          target: find("input").tag,
          source: 0x100008,
          tool: 1,
          x: 73,
          y: 51,
        }),
      ]);
      expect(trackpad.callbacks).toEqual([]);
      expect(trackpad.state).toEqual(held);

      const loss = await capture("model-loss");
      expect(loss.native).toMatchObject({ targetCapture: false, notices: [false] });
      expect(loss.callbacks).toEqual([]);
      expect(loss.state).toEqual(held);
      expectOwner(await mouse("cancel", 60, "first"), null);
      expect(callbacks).toContainEqual(["cancel", find("first").tag]);
      expect(callbacks.some(([phase]) => phase === "got" || phase === "lost")).toBe(false);
      const late = await mouse("up", 60, "first", true);
      expect(late).toMatchObject({
        value: "10",
        commits: [],
        clicks: [],
        cursor: [],
        captured: [],
      });
    },
    true,
  );
});

async function replayChildContact(
  id: string,
  journey: [phase: Pointer, x: number][],
  touch = false,
) {
  const childClick = jest.fn();
  const childPress = jest.fn();
  const scrubClick = jest.fn();
  const changes: [number | null, string][] = [];
  const commits: [number | null, string][] = [];
  const contact = mountContactStream(touch ? 1 : 3);
  await React.act(async () =>
    fabric.renderer.render(
      <NumberField.Root
        testID="root"
        defaultValue={0}
        style={({ scrubbing }) => ({ opacity: scrubbing ? 0.5 : 1 })}
        onValueChange={(value, details) => changes.push([value, details.reason])}
        onValueCommitted={(value, details) => commits.push([value, details.reason])}
      >
        <NumberField.ScrubArea testID="first" onClick={scrubClick}>
          {touch ? (
            <Pressable testID="amount" pointerEvents="box-only" onPress={childPress}>
              <Text>Amount</Text>
            </Pressable>
          ) : (
            <View testID="amount" pointerEvents="box-only" onClick={childClick}>
              <Text>Amount</Text>
            </View>
          )}
          <NumberField.ScrubAreaCursor testID="first-cursor" />
        </NumberField.ScrubArea>
      </NumberField.Root>,
      surface,
      null,
      true,
    ),
  );
  const child = find("amount").tag;
  const parent = find("first").tag;
  const trace = [];
  for (const [phase, x] of journey) {
    const frame = await contact(phase, x);
    trace.push({
      phase,
      x,
      ...frame,
      scrubbing: find("root").props?.opacity === 0.5,
      childClicks: childClick.mock.calls.map(([event]) => event.nativeEvent.target),
      childPresses: childPress.mock.calls.map(([event]) => event.nativeEvent.target),
      scrubClicks: scrubClick.mock.calls.map(([event]) => event.nativeEvent.target),
      changes: [...changes],
      commits: [...commits],
    });
  }
  write(id, { child, parent, trace });
  return { child, parent, trace };
}

test("an ordinary Android mouse click calls both Amount and its scrub area once", async () => {
  const { child, trace } = await replayChildContact("child-click", [
    ["down", 40],
    ["up", 40],
  ]);
  const [down, up] = trace;
  expect(down).toMatchObject({ hit: child, childClicks: [], scrubClicks: [], changes: [] });
  expect(up).toMatchObject({
    hit: child,
    childClicks: [child],
    scrubClicks: [child],
    childPresses: [],
    changes: [],
    commits: [[0, "scrub"]],
    scrubbing: false,
  });
  expect(down!.events).toContainEqual(expect.objectContaining({ type: "topTouchStart" }));
  expect(up!.events).toContainEqual(expect.objectContaining({ type: "topTouchEnd" }));
  expect(up!.events.filter(({ type }) => type === "topClick")).toEqual([
    expect.objectContaining({
      payload: expect.objectContaining({ target: child, pointerType: "mouse" }),
    }),
  ]);
});

test("dragging from Amount to its scrub area only commits the scrub", async () => {
  const { child, parent, trace } = await replayChildContact("child-drag", [
    ["down", 40],
    ["move", 60],
    ["up", 60],
  ]);
  expect(trace.map(({ hit }) => hit)).toEqual([child, parent, parent]);
  expect(trace[2]).toMatchObject({
    childClicks: [],
    scrubClicks: [],
    changes: [[20, "scrub"]],
    commits: [[20, "scrub"]],
    scrubbing: false,
  });
});

test("a nested Pressable owns its Android touch without scrubbing", async () => {
  const { child, trace } = await replayChildContact(
    "child-touch",
    [
      ["down", 40],
      ["up", 40],
    ],
    true,
  );
  expect(trace[0]).toMatchObject({ hit: child, scrubbing: false, childPresses: [] });
  expect(trace[1]).toMatchObject({
    hit: child,
    childPresses: [child],
    scrubClicks: [],
    changes: [],
    commits: [],
    scrubbing: false,
  });
});
