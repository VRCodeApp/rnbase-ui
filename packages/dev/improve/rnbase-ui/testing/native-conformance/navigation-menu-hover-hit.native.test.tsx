import * as React from "react";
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

type Rect = [x: number, y: number, width: number, height: number];

const surface = 1;
const scene: Rect = [0, 0, 400, 400];
const rects: Record<string, Rect> = {
  scene: scene,
  "top-root": [10, 35, 165, 135],
  "top-list": [10, 35, 165, 135],
  "top-a": [20, 60, 80, 40],
  "top-b": [128, 91, 45, 32],
  "top-c": [128, 135, 45, 32],
  outside: [175, 85, 48, 60],
  "inline-root": [10, 165, 355, 155],
  "inline-list": [10, 169, 165, 133],
  "inline-a": [20, 195, 80, 40],
  "inline-b": [128, 226, 45, 32],
  "inline-c": [128, 270, 45, 32],
  "inline-neighbor": [175, 220, 48, 60],
  "inline-popup": [225, 165, 140, 155],
};
let origin: { x: number; y: number };
let panel: Rect;
const fabric = createFabricHarness({
  getBoundingClientRect(node) {
    const [x, y, w, h] =
      node.props?.testID === "top-popup" ? panel : (rects[node.props?.testID ?? ""] ?? scene);
    return [x + origin.x, y + origin.y, w, h];
  },
});
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { View } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { NavigationMenu } =
  require("@rnbase-ui/react/navigation-menu") as typeof import("@rnbase-ui/react/navigation-menu");

function Items({ name, primary }: { name: string; primary?: React.ReactNode }) {
  return (
    <NavigationMenu.List testID={name + "-list"}>
      {["a", "b", "c"].map((value) => (
        <NavigationMenu.Item key={value} value={value} testID={name + "-item-" + value}>
          <NavigationMenu.Trigger testID={name + "-" + value} accessibilityLabel={value} />
          <NavigationMenu.Content testID={name + "-content-" + value}>
            {value === "a" && primary ? (
              primary
            ) : (
              <NavigationMenu.Link
                href={"#" + value}
                accessibilityLabel={value}
                testID={name + "-link-" + value}
              />
            )}
          </NavigationMenu.Content>
        </NavigationMenu.Item>
      ))}
    </NavigationMenu.List>
  );
}

function Fixture({
  nested,
  topChange,
  inlineChange,
  neighborHover,
}: {
  nested: boolean;
  topChange: (value: string | null) => void;
  inlineChange: (value: string | null) => void;
  neighborHover: () => void;
}) {
  return (
    <View testID="scene">
      <PortalHost testID="portal-host">
        <View testID="outside" onPointerEnter={neighborHover} />
        <NavigationMenu.Root<string> testID="top-root" onValueChange={topChange}>
          <Items
            name="top"
            primary={
              nested && (
                <>
                  <NavigationMenu.Root<string>
                    testID="inline-root"
                    defaultValue="a"
                    onValueChange={inlineChange}
                  >
                    <Items name="inline" />
                    <NavigationMenu.Viewport testID="inline-popup" />
                  </NavigationMenu.Root>
                  <View testID="inline-neighbor" onPointerEnter={neighborHover} />
                </>
              )
            }
          />
          <NavigationMenu.Portal testID="top-portal">
            <NavigationMenu.Positioner testID="top-popup">
              <NavigationMenu.Popup testID="top-popup-inner">
                <NavigationMenu.Viewport testID="top-viewport" />
              </NavigationMenu.Popup>
            </NavigationMenu.Positioner>
          </NavigationMenu.Portal>
        </NavigationMenu.Root>
      </PortalHost>
    </View>
  );
}

type Node = NonNullable<ReturnType<typeof fabric.find>>;
const find = (id: string) => fabric.find(surface, id);
type Event = {
  type: string;
  payload: { target: number; offsetX: number; clientX: number; timestamp: number };
};
type Frame = { hit: number; events: Event[] };
type Recording = {
  origin: typeof origin;
  frames: Record<string, Frame[]>;
};
const exchange = process.env.RNBASE_NAVIGATION_HOVER_EXCHANGE;
const recording: Recording = exchange
  ? { origin: { x: 0, y: 0 }, frames: {} }
  : require("#navigation-hover-hit-events");
const wait = setTimeout;
const wallTime = Date.now;
const startupTimeout = 300_000;
let request = 0;
let trial = "";
let sample = 0;
let lastTime = 0;

function write(name: string, value: unknown) {
  const path = join(exchange!, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read<T>(name: string, timeout = 60_000): Promise<T> {
  const path = join(exchange!, name + ".json");
  const deadline = wallTime() + timeout;
  while (!existsSync(path)) {
    if (wallTime() >= deadline) throw new Error("Timed out waiting for Android to write " + path);
    await new Promise<void>((resolve) => wait(resolve, 10));
  }
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function project(node: Node, nodes: Map<number, Node>, parentRect: Rect = scene) {
  nodes.set(node.tag, node);
  const id = node.props?.testID ?? "";
  const rect = id === "top-popup" ? panel : (rects[id.replace("-item-", "-")] ?? parentRect);
  const props = node.props as (Node["props"] & { pointerEvents?: string }) | null;
  const listeners = Object.fromEntries(
    Object.entries(props ?? {}).filter(([key, value]) => key.startsWith("onPointer") && value),
  );
  return {
    tag: node.tag,
    name: node.name,
    rect,
    pointerEvents: props?.pointerEvents,
    listeners,
    children: node.children.map((child): unknown => project(child, nodes, rect)),
  };
}

async function hover(x: number, y: number, reset = false) {
  const nodes = new Map<number, Node>();
  const tree = project(find("scene")!, nodes);
  const now = Date.now();
  if (reset) lastTime = now;
  let frame: Frame;
  if (exchange) {
    const step = request++;
    write("request-" + step, { tree, x, y, reset, elapsed: now - lastTime });
    frame = await read<Frame>("response-" + step);
    (recording.frames[trial] ??= []).push(frame);
  } else {
    frame = recording.frames[trial][sample];
    expect(frame).toBeDefined();
  }
  sample++;
  lastTime = now;
  const { hit, events } = frame;
  const named = (tag: number) => nodes.get(tag)?.props?.testID ?? nodes.get(tag)?.name;
  for (const { type, payload } of events) {
    const target = nodes.get(payload.target);
    if (target) await fabric.dispatchNode(target, type, payload);
  }
  return {
    hit: named(hit),
    events: events.map((event) => ({ ...event, target: named(event.payload.target) })),
  };
}

async function tick(ms: number) {
  await React.act(async () => jest.advanceTimersByTimeAsync(ms));
}

beforeAll(async () => {
  if (exchange) recording.origin = await read("surface", startupTimeout);
  origin = recording.origin;
}, startupTimeout + 10_000);
afterAll(() => {
  if (exchange) {
    write("request-" + request, { done: true });
    write("recording", recording);
  }
});
beforeEach(() => {
  trial = expect.getState().currentTestName!;
  sample = 0;
  jest.useFakeTimers();
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  jest.useRealTimers();
});

function hoverTrial(name: "top" | "inline") {
  const nested = name === "inline";
  const y = nested ? 135 : 0;
  const neighbor = nested ? "inline-neighbor" : "outside";
  const active = () =>
    ["a", "b", "c"].find(
      (value) =>
        find(name + "-" + value)?.props?.["accessibilityState"]?.expanded ||
        find(name + "-content-" + value),
    );

  async function open() {
    panel = nested ? [10, 145, 370, 230] : [225, 30, 140, 155];
    const topChange = jest.fn();
    const inlineChange = jest.fn();
    const neighborHover = jest.fn();
    await React.act(async () =>
      fabric.renderer.render(
        <Fixture {...{ nested, topChange, inlineChange, neighborHover }} />,
        surface,
        null,
        true,
      ),
    );
    expect((await hover(77, 90, true)).hit).toBe("top-a");
    await tick(50);
    expect(topChange.mock.calls.map(([value]) => value)).toEqual(["a"]);
    expect(find("top-content-a")).toBeDefined();
    if (nested) {
      expect((await hover(77, 225)).hit).toBe("inline-a");
    }
    expect(active()).toBe("a");
    return { changes: nested ? inlineChange : topChange, neighborHover };
  }

  async function crossToPanel() {
    const { changes, neighborHover } = await open();
    const crossing = await hover(135, 102 + y);
    expect(crossing.hit).toBe(name + "-b");
    expect(crossing.events.map(({ type, target }) => [type, target])).toEqual(
      expect.arrayContaining([
        ["topPointerLeave", name + "-a"],
        ["topPointerEnter", name + "-b"],
      ]),
    );
    const leave = crossing.events.find(({ type }) => type === "topPointerLeave");
    expect(leave?.payload).toMatchObject({ clientX: 135, offsetX: 7 });
    await tick(35);
    expect((await hover(160, 104 + y)).hit).toBe(name + "-b");
    await tick(35);
    expect((await hover(183, 110 + y)).hit).toBe(neighbor);
    expect(neighborHover).toHaveBeenCalledTimes(1);
    await tick(35);
    expect((await hover(208, 111 + y)).hit).toBe(neighbor);
    await tick(35);
    expect(active()).toBe("a");
    expect((await hover(238, 111 + y)).hit).toBe(name + "-link-a");
    await tick(100);
    expect(active()).toBe("a");
    expect(changes.mock.calls.map(([value]) => value)).toEqual(nested ? [] : ["a"]);
  }

  async function switchOutsidePath() {
    const { changes, neighborHover } = await open();
    expect((await hover(147, 150 + y)).hit).toBe(name + "-c");
    await tick(50);
    expect(active()).toBe("c");
    expect(changes.mock.calls.map(([value]) => value)).toEqual(nested ? ["c"] : ["a", "c"]);
    expect(neighborHover).not.toHaveBeenCalled();
  }

  async function pauseOnPath() {
    const { changes } = await open();
    await hover(135, 102 + y);
    await tick(100);
    expect(active()).toBeUndefined();
    expect(changes.mock.calls.map(([value]) => value)).toEqual(nested ? [null] : ["a", null]);
  }

  return { crossToPanel, switchOutsidePath, pauseOnPath };
}

describe("top NavigationMenu", () => {
  const { crossToPanel, switchOutsidePath, pauseOnPath } = hoverTrial("top");
  it(
    "keeps the hovered panel open across its sibling trigger and a separately hit view",
    crossToPanel,
  );
  it("activates a directly hovered sibling outside the path", switchOutsidePath);
  it("closes after a stationary pointer leaves the active trigger", pauseOnPath);
});

describe("inline NavigationMenu", () => {
  const { crossToPanel, switchOutsidePath, pauseOnPath } = hoverTrial("inline");
  it(
    "keeps the hovered panel open across its sibling trigger and a separately hit view",
    crossToPanel,
  );
  it("activates a directly hovered sibling outside the path", switchOutsidePath);
  it("closes after a stationary pointer leaves the active trigger", pauseOnPath);
});
