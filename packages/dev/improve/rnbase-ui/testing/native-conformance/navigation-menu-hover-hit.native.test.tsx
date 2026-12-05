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
  "owner-root": [10, 30, 180, 100],
  "owner-list": [10, 30, 180, 100],
  "owner-a": [20, 56, 56, 44],
  "owner-b": [108, 56, 56, 44],
  "owner-inline-a": [20, 56, 56, 44],
  "owner-outside": [220, 150, 80, 70],
  "owner-positioner": [225, 40, 145, 90],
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
type Bounds = { root: Rect; window: Rect; shown: boolean };
type Frame = {
  hit?: number;
  events: Event[];
  frames?: Record<number, Bounds>;
  motion?: {
    x: number;
    y: number;
    action: number;
    pointerId: number;
    source: number;
    toolType: number;
    buttons: number;
    time: number;
  };
};
type Recording = {
  origin: typeof origin;
  frames: Record<string, Frame[]>;
};
const ownershipExchange = process.env.RNBASE_NAVIGATION_TRIGGER_OWNERSHIP_EXCHANGE;
const exchange = ownershipExchange ?? process.env.RNBASE_NAVIGATION_HOVER_EXCHANGE;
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
  const props = node.props as (Node["props"] & { display?: string; pointerEvents?: string }) | null;
  const listeners = Object.fromEntries(
    Object.entries(props ?? {}).filter(([key, value]) => key.startsWith("onPointer") && value),
  );
  return {
    tag: node.tag,
    name: node.name,
    rect,
    hidden: props?.display === "none",
    pointerEvents: props?.pointerEvents,
    listeners,
    children: node.children.map((child): unknown => project(child, nodes, rect)),
  };
}

async function hover(x?: number, y?: number, reset = false) {
  const nodes = new Map<number, Node>();
  const tree = project(find("scene")!, nodes);
  const now = Date.now();
  if (reset) lastTime = now;
  let frame: Frame;
  if (exchange) {
    const step = request++;
    write("request-" + step, {
      tree,
      x,
      y,
      reset,
      elapsed: now - lastTime,
      measure: !!ownershipExchange,
      windowMotion: !!ownershipExchange,
    });
    frame = await read<Frame>("response-" + step);
    (recording.frames[trial] ??= []).push(frame);
  } else {
    frame = recording.frames[trial][sample];
    expect(frame).toBeDefined();
  }
  sample++;
  lastTime = now;
  const { hit, events } = frame;
  const named = (tag?: number) =>
    tag === undefined ? undefined : (nodes.get(tag)?.props?.testID ?? nodes.get(tag)?.name);
  for (const { type, payload } of events) {
    const target = nodes.get(payload.target);
    if (target) await fabric.dispatchNode(target, type, payload);
  }
  return {
    frame,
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

type Change = { value: string | null; reason: string; time: number };

function OwnerFixture({
  controlled,
  registerReplace,
  change,
}: {
  controlled: boolean;
  registerReplace: (replace: () => void) => void;
  change: (value: string | null, reason: string) => void;
}) {
  const [value, setValue] = React.useState<string | null>(null);
  const [replaceA, setReplaceA] = React.useState(false);
  React.useEffect(() => {
    registerReplace(() => {
      setValue(null);
      setReplaceA(true);
    });
  }, [registerReplace]);
  return (
    <View testID="scene">
      <PortalHost>
        <View testID="owner-outside" onPointerMove={() => {}} />
        <NavigationMenu.Root<string>
          value={controlled ? value : undefined}
          testID="owner-root"
          onValueChange={(next, details) => {
            change(next, details.reason);
            setValue(next);
          }}
        >
          <NavigationMenu.List testID="owner-list">
            {["a", "b"].map((item) => (
              <NavigationMenu.Item key={item} value={item} testID={"owner-item-" + item}>
                {item === "a" && replaceA ? (
                  <NavigationMenu.Link
                    href="#a"
                    testID="owner-inline-a"
                    accessibilityLabel="A active"
                    onPointerMove={() => {}}
                  />
                ) : (
                  <>
                    <NavigationMenu.Trigger testID={"owner-" + item} accessibilityLabel={item} />
                    <NavigationMenu.Content testID={"owner-content-" + item}>
                      <NavigationMenu.Link
                        href={"#" + item}
                        testID={"owner-link-" + item}
                        accessibilityLabel={item + " link"}
                        onPointerMove={() => {}}
                      />
                    </NavigationMenu.Content>
                  </>
                )}
              </NavigationMenu.Item>
            ))}
          </NavigationMenu.List>
          <NavigationMenu.Portal keepMounted={!controlled}>
            <NavigationMenu.Positioner testID="owner-positioner">
              <NavigationMenu.Popup testID="owner-popup">
                <NavigationMenu.Viewport />
              </NavigationMenu.Popup>
            </NavigationMenu.Positioner>
          </NavigationMenu.Portal>
        </NavigationMenu.Root>
      </PortalHost>
    </View>
  );
}

if (ownershipExchange) {
  const cases = [
    { line: 584, name: "releases the open trigger after a controlled close and detach" },
    { line: 625, name: "cancels the pending trigger during a quick sweep with a retained portal" },
  ];

  describe("mounted NavigationMenu pointer ownership", () => {
    it.each(cases)("$line $name", async ({ line }) => {
      const start = Date.now();
      const changes: Change[] = [];
      const checkpoints: object[] = [];
      const controlled = line === 584;
      const a = [48, 78] as const;
      const b = [135, 78] as const;
      const outside = [249, 174] as const;
      const link = [246, 82] as const;
      let windowTime: number | undefined;
      let replaceTrigger: (() => void) | undefined;

      function change(value: string | null, reason: string) {
        changes.push({ value, reason, time: Date.now() - start });
      }
      function tag(name: string) {
        return find("owner-" + name)?.tag;
      }
      function expanded(name: "a" | "b") {
        return find("owner-" + name)?.props?.accessibilityState?.expanded ?? false;
      }
      async function sample(label: string, point?: readonly [number, number], reset = false) {
        const result = await hover(point?.[0], point?.[1], reset);
        const tags = Object.fromEntries(
          [
            "a",
            "b",
            "list",
            "inline-a",
            "positioner",
            "content-a",
            "content-b",
            "link-a",
            "link-b",
          ].map((name) => [name, tag(name)]),
        );
        const hosts = Object.fromEntries(
          Object.entries(tags).map(([name, id]) => [
            name,
            id === undefined ? undefined : result.frame.frames?.[id],
          ]),
        );
        const active = { a: expanded("a"), b: expanded("b") };
        const time = Date.now() - start;
        const mode = (find("owner-list")?.props as { pointerEvents?: string } | undefined)
          ?.pointerEvents;
        checkpoints.push({
          label,
          point,
          time,
          tags,
          hosts,
          active,
          mode,
          rawHit: result.frame.hit,
          hit: result.hit,
          motion: result.frame.motion,
          events: result.events,
          changes: [...changes],
        });
        if (point) {
          expect(result.frame.motion).toMatchObject({
            x: origin.x + point[0],
            y: origin.y + point[1],
            source: 8194,
            toolType: 3,
            pointerId: 0,
            action: 7,
            buttons: 0,
          });
          const nextTime = result.frame.motion!.time;
          windowTime ??= nextTime - time;
          expect(nextTime - windowTime).toBeGreaterThanOrEqual(time);
        }
        return { ...result, hosts, mode };
      }
      async function move(
        label: string,
        point: readonly [number, number],
        target: string,
        reset = false,
      ) {
        const result = await sample(label, point, reset);
        expect(result.hit).toBe(target);
        expect(result.events).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              type: "topPointerMove",
              target,
              payload: expect.objectContaining({ clientX: point[0], clientY: point[1] }),
            }),
          ]),
        );
        return result;
      }

      try {
        await React.act(async () =>
          fabric.renderer.render(
            <OwnerFixture
              controlled={controlled}
              change={change}
              registerReplace={(replace) => {
                replaceTrigger = replace;
              }}
            />,
            surface,
            null,
            true,
          ),
        );
        const tagA = tag("a");
        const tagB = tag("b");
        const list = tag("list");
        expect(tagA).toBeDefined();
        expect(tagB).toBeDefined();
        const entered = await move("enter A", a, "owner-a", true);
        const retained = tag("positioner");
        expect(entered.hosts.a?.root).toEqual(rects["owner-a"]);
        expect(entered.hosts.b?.root).toEqual(rects["owner-b"]);
        expect(entered.events).toContainEqual(
          expect.objectContaining({
            target: "owner-a",
            type: "topPointerEnter",
          }),
        );
        expect(changes).toEqual([]);

        if (controlled) {
          await tick(49);
          await sample("one millisecond before A opens");
          expect(changes).toEqual([]);
          expect(expanded("a")).toBe(false);
          await tick(1);
          const opened = await sample("A open with the pointer still on A");
          expect(opened.hosts["link-a"]?.shown).toBe(true);
          expect(opened.mode ?? "auto").toBe("auto");
          expect(expanded("a")).toBe(true);
          expect(changes).toEqual([{ value: "a", reason: "trigger-hover", time: 50 }]);

          expect(replaceTrigger).toBeDefined();
          await React.act(async () => replaceTrigger!());
          const detached = await sample("same-pointer commit removes A and closes");
          expect(detached.frame.motion).toBeUndefined();
          expect(detached.frame.events).toEqual([]);
          expect(tag("a")).toBeUndefined();
          expect(detached.frame.frames?.[tagA!]).toBeUndefined();
          expect(detached.hosts["link-a"]?.shown ?? false).toBe(false);
          expect(detached.hosts["inline-a"]?.shown).toBe(true);
          expect(detached.hosts["inline-a"]?.root).toEqual(rects["owner-a"]);
          expect(tag("b")).toBe(tagB);
          expect(tag("list")).toBe(list);
          expect(expanded("b")).toBe(false);
          expect(changes).toHaveLength(1);
        } else {
          expect(retained).toBeDefined();
          expect(entered.hosts.positioner?.shown).toBe(false);
          expect(entered.hosts["link-a"]?.shown ?? false).toBe(false);
          await tick(10);
          const swept = await move(
            "leave A for the outside before opening",
            outside,
            "owner-outside",
          );
          expect(swept.frame.motion!.time - entered.frame.motion!.time).toBeLessThan(50);
          expect(swept.events).toContainEqual(
            expect.objectContaining({
              target: "owner-a",
              type: "topPointerLeave",
            }),
          );
          await tick(40);
          await sample("the canceled open deadline");
          expect(changes).toEqual([]);
          expect(expanded("a")).toBe(false);
          await tick(10);
          const settled = await sample("the closed leave deadline");
          expect(settled.hosts.positioner?.shown).toBe(false);
          expect(settled.hosts["link-a"]?.shown ?? false).toBe(false);
          expect(tag("positioner")).toBe(retained);
          expect(tag("b")).toBe(tagB);
          expect(changes).toEqual([]);
        }

        const enteredB = await move("cross onto B", b, "owner-b");
        expect(enteredB.frame.hit).toBe(tagB);
        expect(enteredB.mode ?? "auto").toBe("auto");
        expect(enteredB.events).toContainEqual(
          expect.objectContaining({
            target: "owner-b",
            type: "topPointerEnter",
          }),
        );
        await tick(49);
        await sample("one millisecond before B opens");
        expect(expanded("b")).toBe(false);
        expect(changes.map(({ value }) => value)).toEqual(controlled ? ["a"] : []);
        await tick(1);
        const openedB = await sample("B opens");
        expect(expanded("b")).toBe(true);
        expect(openedB.hosts["link-b"]?.shown).toBe(true);
        expect(openedB.hosts["link-a"]?.shown ?? false).toBe(false);
        if (!controlled) expect(tag("positioner")).toBe(retained);
        expect(changes).toEqual([
          ...(controlled ? [{ value: "a", reason: "trigger-hover", time: 50 }] : []),
          { value: "b", reason: "trigger-hover", time: controlled ? 100 : 110 },
        ]);
        const inPanel = await move("B's committed content is hit", link, "owner-link-b");
        expect(inPanel.frame.hit).toBe(tag("link-b"));
        expect(tag("b")).toBe(tagB);
        expect(expanded("b")).toBe(true);
        expect(changes).toHaveLength(controlled ? 2 : 1);
      } finally {
        write("ownership-" + line, { checkpoints, changes });
      }
    });
  });
}
