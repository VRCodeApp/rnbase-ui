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
type Point = { x: number; y: number };
type Pointer = {
  target: number;
  clientX: number;
  clientY: number;
  pointerType: string;
  timestamp: number;
};
type Frame<T> = {
  hit: T;
  motion: Point & { source: number; action: number; toolType: number; buttons: number };
  events: { type: string; target: T; payload: Pointer }[];
};
type Observation = {
  tag: number;
  className: string;
  alpha: number;
  effectiveAlpha: number;
  shown: boolean;
  bounds: Rect;
};
type Recording = {
  origin: Point;
  cases: Record<string, Frame<string>[]>;
  opacity?: Record<string, Observation[]>;
};

const surface = 1;
const scene: Rect = [0, 0, 400, 400];
const rects: Record<string, Rect> = {
  trigger: [20, 60, 80, 40],
  "second-trigger": [135, 60, 80, 40],
  outside: [260, 15, 100, 85],
  positioner: [20, 120, 100, 55],
};
const exchange = process.env.RNBASE_POPUP_HOVER_EXCHANGE;
const recording: Recording = exchange
  ? { origin: { x: 0, y: 0 }, cases: {} }
  : require("#popup-hover-delay-events");
const wait = setTimeout;
const wallTime = Date.now;
const startupTimeout = 300_000;
let deferAnchorMeasurement = false;

const fabric = createFabricHarness({
  getMeasureRect: (node) => rects[node.props?.testID ?? ""] ?? scene,
  getBoundingClientRect(node) {
    if (deferAnchorMeasurement && node.props?.testID === "trigger") return [0, 0, 0, 0];
    const [x, y, w, h] = rects[node.props?.testID ?? ""] ?? scene;
    return [x + recording.origin.x, y + recording.origin.y, w, h];
  },
});
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { BackHandler, View } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { PreviewCard } =
  require("@rnbase-ui/react/preview-card") as typeof import("@rnbase-ui/react/preview-card");
const { Tooltip } =
  require("@rnbase-ui/react/tooltip") as typeof import("@rnbase-ui/react/tooltip");

type Node = NonNullable<ReturnType<typeof fabric.find>>;
type ProjectedProps = Node["props"] & { pointerEvents?: string; left?: number; top?: number };
type Actions = { close(): void; unmount(): void };
type Details = { reason: string; preventUnmountOnClose(): void };
const find = (id: string) => fabric.find(surface, id);
const popup = () => find("popup");
const isOpen = () => popup()?.props?.accessibilityState?.expanded;

let request = 0;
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

function project(
  node: Node,
  nodes: Map<string, Node>,
  parentRect: Rect = scene,
  path = "scene",
  useCommittedPosition = false,
) {
  const props = node.props as ProjectedProps | null;
  const id = props?.testID;
  const layout = (id && rects[id]) || parentRect;
  const rect: Rect =
    id === "positioner" && useCommittedPosition && props?.left != null && props.top != null
      ? [props.left, props.top, layout[2], layout[3]]
      : layout;
  nodes.set(id ?? path, node);
  return {
    tag: node.tag,
    name: node.name,
    rect,
    opacity: props?.opacity,
    pointerEvents: props?.pointerEvents,
    listeners: Object.fromEntries(
      Object.entries(props ?? {}).filter(([key, value]) => key.startsWith("onPointer") && value),
    ),
    children: node.children.map((child, index): unknown =>
      project(child, nodes, rect, `${id ?? path}/${index}`, useCommittedPosition),
    ),
  };
}

async function move(
  destination: "trigger" | "second-trigger" | "outside",
  recordedTitle = expect.getState().currentTestName!,
) {
  const trial = expect.getState().currentTestName!;
  const [left, top] = rects[destination];
  const x = left + 15;
  const y = top + 15;
  const nodes = new Map<string, Node>();
  const tree = project(find("scene")!, nodes);
  let frame: Frame<string>;
  if (exchange) {
    const step = request++;
    const now = Date.now();
    write("request-" + step, {
      tree,
      x,
      y,
      windowMotion: true,
      measure: true,
      reset: sample === 0,
      elapsed: sample ? now - lastTime : 0,
    });
    lastTime = now;
    const response = await read<{
      hit: number;
      motion: Frame<string>["motion"];
      events: { type: string; payload: Pointer }[];
    }>("response-" + step);
    const names = new Map(Array.from(nodes, ([name, node]) => [node.tag, name]));
    frame = {
      hit: names.get(response.hit)!,
      motion: response.motion,
      events: response.events.map(({ type, payload }) => ({
        type,
        target: names.get(payload.target)!,
        payload,
      })),
    };
    (recording.cases[trial] ??= []).push(frame);
  } else {
    const recordedFrame = recording.cases[recordedTitle]?.[sample];
    if (!recordedFrame) throw new Error(`Missing Android sample ${sample} for ${recordedTitle}`);
    frame = recordedFrame;
  }
  sample++;
  expect(frame.hit).toBe(destination);
  expect(frame.motion).toMatchObject({
    source: 8194, // SOURCE_MOUSE
    action: 7, // ACTION_HOVER_MOVE
    toolType: 3, // TOOL_TYPE_MOUSE
    buttons: 0,
    x: x + recording.origin.x,
    y: y + recording.origin.y,
  });
  expect(frame.events).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ type: "topPointerEnter", target: destination }),
    ]),
  );
  await fabric.dispatchBatch(
    frame.events.map(({ type, target, payload }) => {
      const node = nodes.get(target);
      expect(node).toBeDefined();
      expect(payload).toMatchObject({ pointerType: "mouse", clientX: x, clientY: y });
      return { node: node!, type, payload: { ...payload, target: node!.tag } };
    }),
  );
  return frame.events;
}

async function moveAway(
  previous: "trigger" | "second-trigger",
  next: "outside" | "second-trigger",
) {
  expect(await move(next)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ type: "topPointerLeave", target: previous }),
    ]),
  );
}

async function tick(ms: number) {
  await React.act(async () => jest.advanceTimersByTimeAsync(ms));
}

beforeAll(async () => {
  if (exchange) recording.origin = await read("surface", startupTimeout);
  expect(recording.origin.x).toBeGreaterThan(0);
  expect(recording.origin.y).toBeGreaterThan(0);
}, startupTimeout + 10_000);
afterAll(() => {
  if (exchange) {
    write("request-" + request, { done: true });
    write("recording", recording);
  }
});
beforeEach(() => {
  sample = 0;
  jest.useFakeTimers();
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  deferAnchorMeasurement = false;
  jest.useRealTimers();
});

describe("<Tooltip.Root />", () => {
  // The pinned declaration renders the same contained Tooltip in all three outer rows.
  describe.each(["contained triggers", "detached triggers", "multiple detached triggers"])(
    "when using %s",
    () => {
      describe("animations", () => {
        it("inline opacity: 0 is removed before user CSS transitions run", async () => {
          deferAnchorMeasurement = true;
          await React.act(async () =>
            fabric.renderer.render(
              <View testID="scene">
                <PortalHost>
                  <Tooltip.Root>
                    <Tooltip.Trigger testID="trigger" delay={0} accessibilityLabel="Trigger" />
                    <Tooltip.Portal>
                      <Tooltip.Positioner testID="positioner">
                        <Tooltip.Popup
                          testID="popup"
                          style={{ opacity: 1 }}
                          accessibilityLabel="Tooltip"
                        />
                      </Tooltip.Positioner>
                    </Tooltip.Portal>
                  </Tooltip.Root>
                </PortalHost>
              </View>,
              surface,
              null,
              true,
            ),
          );
          expect(popup()).toBeUndefined();
          await move(
            "trigger",
            "src/tooltip/root/TooltipRoot.test.tsx › <Tooltip.Root /> › Popup conformance › prop: onOpenChange opens once the hover delay ends without a `close` action",
          );
          await tick(0);

          async function observe(
            elapsed: number,
          ): Promise<{ effectiveAlpha: number; bounds?: Rect }> {
            const positioner = find("positioner")!;
            const panel = popup()!;
            expect(panel.props?.opacity).toBe(1);
            if (!exchange) {
              return { effectiveAlpha: positioner.props?.opacity ?? 1 };
            }
            const step = request++;
            write("request-" + step, {
              tree: project(find("scene")!, new Map(), scene, "scene", true),
              observe: panel.tag,
              elapsed,
            });
            const { observation } = await read<{ observation: Observation }>("response-" + step);
            const samples = (recording.opacity ??= {});
            (samples[expect.getState().currentTestName!] ??= []).push(observation);
            expect(observation).toEqual(
              expect.objectContaining({
                tag: panel.tag,
                className: "ReactViewGroup",
                shown: true,
                alpha: 1,
              }),
            );
            return observation;
          }

          const pending = await observe(0);
          const host = popup()!.tag;
          deferAnchorMeasurement = false;
          const left = () => (find("positioner")?.props as ProjectedProps | null)?.left;
          let elapsed = 0;
          while (elapsed < 80 && left() === 0) {
            await tick(1);
            elapsed++;
          }
          expect(left()).toBeGreaterThan(0);
          const positioned = await observe(elapsed);
          expect(popup()?.tag).toBe(host);
          if (positioned.bounds) expect(positioned.bounds).not.toEqual(pending.bounds);
          const alphas = [pending.effectiveAlpha, positioned.effectiveAlpha];
          for (const frame of [16, 16, 168]) {
            await tick(frame);
            const next = await observe(frame);
            expect(next.bounds).toEqual(positioned.bounds);
            alphas.push(next.effectiveAlpha);
            expect(popup()?.tag).toBe(host);
          }
          expect(alphas).toEqual([0, 1, 1, 1, 1]);
        });
      });
    },
  );
});

for (const [folder, part, Overlay] of [
  ["preview-card", "PreviewCard", PreviewCard],
  ["tooltip", "Tooltip", Tooltip],
] as const) {
  async function mount({
    defaultOpen = false,
    retain = defaultOpen,
    second = false,
  }: {
    defaultOpen?: boolean;
    retain?: boolean;
    second?: boolean;
  } = {}) {
    const back = jest.spyOn(BackHandler, "addEventListener");
    const outsideEnter = jest.fn();
    const actionsRef = React.createRef<Actions>();
    const triggers = {
      trigger: React.createRef<React.ComponentRef<typeof View>>(),
      "second-trigger": React.createRef<React.ComponentRef<typeof View>>(),
    };
    const changes = jest.fn((open: boolean, details: Details) => {
      if (retain && !open) details.preventUnmountOnClose();
    });
    await React.act(async () =>
      fabric.renderer.render(
        <View testID="scene">
          <PortalHost>
            <View testID="outside" onPointerEnter={outsideEnter} />
            <Overlay.Root defaultOpen={defaultOpen} actionsRef={actionsRef} onOpenChange={changes}>
              <Overlay.Trigger
                ref={triggers.trigger}
                testID="trigger"
                id="trigger"
                accessibilityLabel="First"
                delay={100}
                closeDelay={120}
              />
              {second && (
                <Overlay.Trigger
                  ref={triggers["second-trigger"]}
                  testID="second-trigger"
                  id="second-trigger"
                  accessibilityLabel="Second"
                  delay={100}
                  closeDelay={120}
                />
              )}
              <Overlay.Portal>
                <Overlay.Positioner testID="positioner">
                  <Overlay.Popup
                    render={(props, state) => (
                      <View
                        {...props}
                        testID="popup"
                        accessibilityState={{ expanded: state.open }}
                      />
                    )}
                  />
                </Overlay.Positioner>
              </Overlay.Portal>
            </Overlay.Root>
          </PortalHost>
        </View>,
        surface,
        null,
        true,
      ),
    );
    expect(changes).not.toHaveBeenCalled();
    expect(isOpen()).toBe(defaultOpen ? true : undefined);
    const initialTag = popup()?.tag;
    if (defaultOpen) {
      const [event, listener] = back.mock.calls.at(-1)!;
      expect(event).toBe("hardwareBackPress");
      await React.act(async () =>
        expect(listener({ type: event, timeStamp: Date.now() })).toBe(true),
      );
      expect(changes.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
        [false, "escape-key"],
      ]);
      expect(popup()?.tag).toBe(initialTag);
      expect(isOpen()).toBe(false);
      changes.mockClear();
    }
    return {
      changes,
      initialTag,
      outsideEnter,
      close: async () => React.act(async () => actionsRef.current!.close()),
      expectOpenFrom: (trigger: keyof typeof triggers) => {
        expect(triggers[trigger].current).not.toBeNull();
        expect(changes).toHaveBeenCalledTimes(1);
        expect(changes).toHaveBeenCalledWith(
          true,
          expect.objectContaining({
            reason: "trigger-hover",
            trigger: triggers[trigger].current,
            event: expect.objectContaining({ target: find(trigger)!.tag, pointerType: "mouse" }),
          }),
        );
        expect(isOpen()).toBe(true);
      },
    };
  }

  describe(`src/${folder}/root/${part}Root.test.tsx › <${part}.Root /> › Popup conformance › prop: onOpenChange`, () => {
    it("cancels a pending hover open when the `close` action is called", async () => {
      const { changes, close } = await mount();
      await move("trigger");
      await tick(50);
      expect(changes).not.toHaveBeenCalled();
      expect(popup()).toBeUndefined();
      await close();
      await tick(150);
      expect(changes).not.toHaveBeenCalled();
      expect(popup()).toBeUndefined();
    });

    it("cancels a pending hover open when the `close` action is called while the popup is still mounted", async () => {
      const { changes, close, initialTag } = await mount({ defaultOpen: true });
      await move("trigger");
      await tick(50);
      expect(changes).not.toHaveBeenCalled();
      expect(isOpen()).toBe(false);
      await close();
      await tick(150);
      expect(changes).not.toHaveBeenCalled();
      expect(popup()?.tag).toBe(initialTag);
      expect(isOpen()).toBe(false);
    });

    it("reopens a popup that is still mounted once the hover delay ends without a `close` action", async () => {
      const { changes, expectOpenFrom, initialTag } = await mount({ defaultOpen: true });
      await move("trigger");
      await tick(99);
      expect(changes).not.toHaveBeenCalled();
      expect(popup()?.tag).toBe(initialTag);
      expect(isOpen()).toBe(false);
      await tick(1);
      expectOpenFrom("trigger");
      expect(popup()?.tag).toBe(initialTag);
      await tick(100);
      expectOpenFrom("trigger");
      expect(popup()?.tag).toBe(initialTag);
    });

    it("is not called when the pointer leaves the trigger before the hover delay ends", async () => {
      const { changes, outsideEnter } = await mount();
      await move("trigger");
      await tick(50);
      await moveAway("trigger", "outside");
      expect(outsideEnter).toHaveBeenCalledTimes(1);
      await tick(150);
      expect(changes).not.toHaveBeenCalled();
      expect(popup()).toBeUndefined();
    });

    it("opens once the hover delay ends without a `close` action", async () => {
      const { changes, expectOpenFrom } = await mount();
      await move("trigger");
      await tick(99);
      expect(changes).not.toHaveBeenCalled();
      expect(popup()).toBeUndefined();
      await tick(1);
      expectOpenFrom("trigger");
      await tick(100);
      expectOpenFrom("trigger");
    });
  });

  describe(`${part} stock Android hover controls`, () => {
    it("a return to the same trigger interrupts a retained hover exit", async () => {
      const { changes, expectOpenFrom } = await mount({ retain: true });
      await move("trigger");
      await tick(100);
      expectOpenFrom("trigger");
      const openTag = popup()?.tag;
      await moveAway("trigger", "outside");
      await tick(150);
      expect(changes.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
        [true, "trigger-hover"],
        [false, "trigger-hover"],
      ]);
      expect(isOpen()).toBe(false);
      expect(popup()?.tag).toBe(openTag);
      changes.mockClear();
      await move("trigger");
      expectOpenFrom("trigger");
      expect(popup()?.tag).toBe(openTag);
      await tick(200);
      expectOpenFrom("trigger");
    });

    it("a new trigger owns the popup after the first trigger's delay expires", async () => {
      const { changes, expectOpenFrom } = await mount({ second: true });
      await move("trigger");
      await tick(50);
      await moveAway("trigger", "second-trigger");
      await tick(99);
      expect(changes).not.toHaveBeenCalled();
      expect(popup()).toBeUndefined();
      await tick(1);
      expectOpenFrom("second-trigger");
    });
  });
}
