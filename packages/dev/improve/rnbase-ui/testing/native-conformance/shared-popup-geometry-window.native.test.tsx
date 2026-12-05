import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  type PopupWindowNode,
} from "#popup-window-fabric";

type Rect = [number, number, number, number];
type Size = [number, number];
type Direction = "ltr" | "rtl";
type PhysicalSide = "top" | "bottom" | "left" | "right";
type Side = PhysicalSide | "inline-start" | "inline-end";
type HostMeasurement = { bounds: Rect; visible: Rect | null; identity: number };
type Frame = {
  bounds: Record<number, HostMeasurement>;
  density: number;
  events: { tag: number; type: string; payload: Record<string, unknown> }[];
};

type Family = keyof typeof parts;
type ViewportFamily = keyof typeof viewportParts;
const directions = ["ltr", "rtl"] as const;
const sides: Side[] = ["top", "bottom", "left", "right", "inline-start", "inline-end"];
const windowRect: Rect = [0, 0, 400, 720];
const pinnedTrigger: Rect = [0, 0, 72, 36];
const dockingTrigger: Rect = [140, 124, 40, 24];
const clippingTrigger: Rect = [255, 120, 40, 24];
const signedTrigger: Rect = [20, 140, 40, 24];
const popupSize: Size = [52, 24];
const small: Size = [80, 40];
const large: Size = [116, 64];

type Scenario =
  | { id: string; kind: "positioner"; family: Family }
  | { id: string; kind: "toggle"; family: ViewportFamily }
  | { id: string; kind: "dock"; family: ViewportFamily; direction: Direction; side: Side }
  | { id: string; kind: "clip" | "signed"; family: "Popover" };

const native = new Map<number, HostMeasurement>();
const pending = new Map<number, ((...rect: Rect) => void)[]>();
const lastLayout = new Map<number, Size>();
type MeasurementFault = "anchor" | "viewport" | "size" | "boundary";
let measurementFault: MeasurementFault | undefined;
let inputSize: Size = popupSize;
const surface = 1;
const exchange = process.env.RNBASE_SHARED_POPUP_GEOMETRY_EXCHANGE!;
function measuredInput(node: Pick<PopupWindowNode, "tag" | "props">, rect: Rect): Rect {
  if (measurementFault === "anchor" && node.props?.testID === "trigger")
    return [rect[0] + 9, rect[1] + 7, rect[2], rect[3]];
  if (measurementFault === "viewport" && node.props?.testID === "trigger" && find("viewport"))
    return [rect[0] + 9, rect[1], rect[2], rect[3]];
  if (measurementFault === "size" && node.props?.testID === "positioner" && inputSize === large)
    return [rect[0], rect[1], ...small];
  if (measurementFault === "boundary" && node.props?.testID === "boundary")
    return [rect[0] + 19, rect[1], rect[2], rect[3]];
  return rect;
}

const fabric = createPopupWindowHarness({
  getBoundingClientRect: (node) => {
    const rect = native.get(node.tag)?.bounds;
    return rect ? measuredInput(node, rect) : [0, 0, 0, 0];
  },
  measureInWindow(node, callback) {
    const rect = native.get(node.tag)?.bounds;
    if (rect) {
      callback(...measuredInput(node, rect));
      return;
    }
    const callbacks = pending.get(node.tag) ?? [];
    callbacks.push(callback);
    pending.set(node.tag, callbacks);
  },
});
const find = (id: string) => fabric.find(surface, id);

const { Dimensions, View, Text } = require("react-native") as typeof import("react-native");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const { DirectionProvider } =
  require("@rnbase-ui/react/direction-provider") as typeof import("@rnbase-ui/react/direction-provider");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { Popover } =
  require("@rnbase-ui/react/popover") as typeof import("@rnbase-ui/react/popover");
const { PreviewCard } =
  require("@rnbase-ui/react/preview-card") as typeof import("@rnbase-ui/react/preview-card");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");
const { Tooltip } =
  require("@rnbase-ui/react/tooltip") as typeof import("@rnbase-ui/react/tooltip");

type Children<Props = unknown> = React.PropsWithChildren<Props>;
type GeometryParts = {
  Root: React.ComponentType<Children<{ open: boolean }>>;
  Trigger: React.ComponentType<
    Children<{ testID: string; style: import("react-native").ViewStyle }>
  >;
  Portal: React.ComponentType<Children>;
  Positioner: React.ComponentType<
    Pick<
      React.ComponentProps<typeof Popover.Positioner>,
      | "testID"
      | "children"
      | "side"
      | "align"
      | "collisionAvoidance"
      | "collisionBoundary"
      | "collisionPadding"
    > & { alignItemWithTrigger?: boolean }
  >;
  Popup: React.ComponentType<Children<{ testID: string }>>;
};

const viewportParts = { Menu, Popover, PreviewCard, Tooltip };
const parts = { Combobox, ...viewportParts, Select };
const families = Object.keys(parts) as Family[];
const viewportFamilies = Object.keys(viewportParts) as ViewportFamily[];

const baseline: Scenario[] = [
  ...families.map((family) => ({ id: `277-${family}`, kind: "positioner" as const, family })),
  ...viewportFamilies.map((family) => ({ id: `302-${family}`, kind: "toggle" as const, family })),
  ...viewportFamilies.flatMap((family) =>
    sides.flatMap((side) =>
      directions.map((direction) => ({
        id: `156-${family}-${side}-${direction}`,
        kind: "dock" as const,
        family,
        side,
        direction,
      })),
    ),
  ),
  { id: "control-measured-clip", kind: "clip", family: "Popover" },
  { id: "control-signed-clip", kind: "signed", family: "Popover" },
];

const controls = [
  { scene: "277-Menu", fault: "anchor", phase: "without", viewport: false },
  { scene: "302-Popover", fault: "viewport", phase: "mounted", viewport: true },
  { scene: "156-Tooltip-left-ltr", fault: "size", phase: "large", viewport: true },
  { scene: "control-measured-clip", fault: "boundary", phase: "narrow", viewport: false },
] as const;
const cases = [
  ...baseline.map((scenario) => ({ scenario, id: scenario.id, control: undefined })),
  ...controls.map((control) => {
    const id = `fault-${control.fault}`;
    return {
      scenario: { ...baseline.find((entry) => entry.id === control.scene)!, id },
      id,
      control,
    };
  }),
];
const filter = new RegExp(process.env.RNBASE_SHARED_POPUP_GEOMETRY_FILTER ?? ".");
const selected = cases.filter(({ id }) => filter.test(id));

function Fixture({
  scenario,
  trigger,
  boundaryWidth,
}: {
  scenario: Scenario;
  trigger: Rect;
  boundaryWidth: number;
}) {
  const Part: GeometryParts = parts[scenario.family];
  const [viewport, setViewport] = React.useState(scenario.kind === "dock");
  const boundary = React.useRef<React.ComponentRef<typeof View>>(null);
  const side =
    scenario.kind === "dock" ? scenario.side : scenario.kind === "signed" ? "left" : undefined;
  const avoidSide =
    scenario.kind === "dock" || scenario.kind === "clip" || scenario.kind === "signed";
  const triggerProps = {
    testID: "trigger",
    style: {
      position: "absolute" as const,
      left: trigger[0],
      top: trigger[1],
      width: trigger[2],
      height: trigger[3],
    },
  };
  const content = (
    <View
      testID="content"
      collapsable={false}
      style={{ width: inputSize[0], height: inputSize[1] }}
    >
      <Text>Content</Text>
    </View>
  );
  const Viewport =
    scenario.kind === "dock" || scenario.kind === "toggle"
      ? viewportParts[scenario.family].Viewport
      : null;
  return (
    <View testID="surface">
      <DirectionProvider direction={scenario.kind === "dock" ? scenario.direction : "ltr"}>
        <PortalHost testID="portal-host">
          {scenario.kind === "clip" && (
            <View
              ref={boundary}
              testID="boundary"
              collapsable={false}
              style={{ position: "absolute", left: 40, top: 50, width: boundaryWidth, height: 200 }}
            />
          )}
          <Part.Root open>
            {scenario.family === "Combobox" ? (
              <Combobox.Input {...triggerProps} />
            ) : scenario.family === "PreviewCard" ? (
              <PreviewCard.Trigger {...triggerProps} href="#">
                Trigger
              </PreviewCard.Trigger>
            ) : (
              <Part.Trigger {...triggerProps}>Trigger</Part.Trigger>
            )}
            <Part.Portal>
              <Part.Positioner
                testID="positioner"
                side={side}
                {...(scenario.family === "Select" && {
                  align: "center",
                  alignItemWithTrigger: false,
                })}
                {...(avoidSide && {
                  collisionAvoidance: {
                    side: "none" as const,
                    ...(scenario.kind === "signed" && { align: "none" as const }),
                  },
                })}
                {...(scenario.kind === "clip" && {
                  collisionBoundary: boundary,
                  collisionPadding: 0,
                })}
              >
                <Part.Popup testID="popup">
                  {viewport && Viewport ? (
                    <Viewport testID="viewport" transitionDuration={0}>
                      {content}
                    </Viewport>
                  ) : (
                    content
                  )}
                </Part.Popup>
              </Part.Positioner>
            </Part.Portal>
          </Part.Root>
        </PortalHost>
        {scenario.kind === "toggle" && (
          <Button testID="toggle" onClick={() => setViewport((value) => !value)}>
            Toggle Viewport
          </Button>
        )}
      </DirectionProvider>
    </View>
  );
}

type Tree = ReturnType<typeof projectPopupWindow> & { rect?: Rect };
function applyLayout(node: Tree, parent: Rect, insidePopup = false) {
  const id = node.props.testID;
  const positioner = id === "positioner";
  const spatial = insidePopup || positioner || id === "trigger" || id === "boundary";
  const [width, height] = positioner || insidePopup ? inputSize : parent.slice(2);
  node.rect = spatial
    ? [
        parent[0] + Number(node.props.left ?? 0),
        parent[1] + Number(node.props.top ?? 0),
        Number(node.props.width ?? width),
        Number(node.props.height ?? height),
      ]
    : parent;
  node.children.forEach((child) => applyLayout(child, node.rect!, insidePopup || positioner));
}

function expectedDock(
  side: Side,
  direction: Direction,
  size: Size,
  anchor: Rect = dockingTrigger,
): Rect {
  const edge: PhysicalSide =
    side === "inline-start"
      ? direction === "rtl"
        ? "right"
        : "left"
      : side === "inline-end"
        ? direction === "rtl"
          ? "left"
          : "right"
        : side;
  const [x, y, width, height] = anchor;
  const [w, h] = size;
  const centeredX = x + (width - w) / 2;
  const centeredY = y + (height - h) / 2;
  switch (edge) {
    case "top":
      return [centeredX, y - h, w, h];
    case "bottom":
      return [centeredX, y + height, w, h];
    case "left":
      return [x - w, centeredY, w, h];
    case "right":
      return [x + width, centeredY, w, h];
  }
}

function write(name: string, value: unknown) {
  const file = join(exchange, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}
async function read<T>(name: string): Promise<T> {
  const file = join(exchange, name + ".json");
  const deadline = Date.now() + 600_000;
  while (!existsSync(file) && Date.now() < deadline) await wait(10);
  if (!existsSync(file)) throw new Error(`No Android response for ${name}`);
  return JSON.parse(readFileSync(file, "utf8")) as T;
}

jest.setTimeout(720_000);
beforeAll(async () => {
  if (!exchange) return;
  const window = { width: 400, height: 720, scale: 1, fontScale: 1 };
  Dimensions.set({ window, screen: window });
  write("scenarios", { ids: selected.map(({ id }) => id) });
  await read("android-ready");
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  native.clear();
  pending.clear();
  lastLayout.clear();
});

(exchange ? it : it.skip).each(selected)(
  "$id mounted popup geometry",
  async ({ scenario, control }) => {
    measurementFault = control?.fault;
    const checks: string[] = [];
    const samples: unknown[] = [];
    let step = 0;
    const trigger =
      scenario.kind === "dock"
        ? dockingTrigger
        : scenario.kind === "clip"
          ? clippingTrigger
          : scenario.kind === "signed"
            ? signedTrigger
            : pinnedTrigger;
    const render = (boundaryWidth = 240) =>
      React.act(async () =>
        fabric.renderer.render(
          <Fixture scenario={scenario} trigger={trigger} boundaryWidth={boundaryWidth} />,
          surface,
          null,
          true,
        ),
      );

    async function exchangeFrame(activate?: string) {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(find("surface")!, nodes, ["left", "top", "width", "height"]);
      applyLayout(tree, windowRect);
      const name = scenario.id + "-" + step++;
      const activationTag = activate === undefined ? undefined : find(activate)?.tag;
      write(name + "-send", {
        tree,
        measure: [...nodes.keys()],
        activate: activationTag,
      });
      const frame = await read<Frame>(name + "-receive");
      expect(frame.density).toBe(1);
      if (activate) {
        expect(
          frame.events.filter(({ tag, type }) => tag === activationTag && type === "topClick"),
        ).toHaveLength(1);
      }
      native.clear();
      for (const [tag, rect] of Object.entries(frame.bounds)) native.set(Number(tag), rect);
      await React.act(async () => {
        for (const [tag, callbacks] of pending) {
          const node = nodes.get(tag);
          const measured = native.get(tag);
          if (!node || !measured) continue;
          pending.delete(tag);
          callbacks.forEach((callback) => callback(...measuredInput(node, measured.bounds)));
        }
      });
      const positioner = find("positioner");
      const positionerMeasure = positioner && native.get(positioner.tag);
      const events = frame.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag);
        return node ? [{ node, type, payload }] : [];
      });
      if (positioner && positionerMeasure) {
        const [x, y, width, height] = measuredInput(positioner, positionerMeasure.bounds);
        const previous = lastLayout.get(positioner.tag);
        if (previous?.[0] !== width || previous?.[1] !== height) {
          lastLayout.set(positioner.tag, [width, height]);
          events.push({
            node: positioner,
            type: "topLayout",
            payload: { layout: { x, y, width, height } },
          });
        }
      }
      await fabric.dispatchBatch(events);
      await React.act(async () => wait(24));
      return frame;
    }

    const measure = (id: string) => {
      const tag = find(id)?.tag;
      const data = tag === undefined ? undefined : native.get(tag);
      return data && { tag, ...data };
    };
    function check(name: string, assertion: () => void) {
      try {
        assertion();
      } catch (error) {
        checks.push(`${name}: ${String(error)}`);
      }
    }
    async function sample(
      phase: string,
      expected: Rect,
      shownViewport: boolean,
      wantedClip = expected,
    ) {
      lastLayout.clear();
      await exchangeFrame();
      await exchangeFrame();
      await exchangeFrame();
      const frames = {
        trigger: measure("trigger"),
        positioner: measure("positioner"),
        popup: measure("popup"),
        viewport: measure("viewport"),
        content: measure("content"),
        boundary: measure("boundary"),
        portalHost: measure("portal-host"),
      };
      samples.push({ phase, expected, wantedClip, frames });
      check(phase + " anchor", () => expect(frames.trigger?.bounds).toEqual(trigger));
      for (const id of ["positioner", "popup", "content"] as const) {
        check(phase + " " + id, () => {
          expect(frames[id]?.bounds).toEqual(expected);
          expect(frames[id]?.visible).toEqual(wantedClip);
        });
      }
      check(phase + " viewport", () => {
        if (shownViewport) {
          expect(frames.viewport?.bounds).toEqual(expected);
          expect(frames.viewport?.visible).toEqual(wantedClip);
        } else expect(frames.viewport).toBeUndefined();
      });
      return frames;
    }
    try {
      inputSize = scenario.kind === "positioner" || scenario.kind === "toggle" ? popupSize : small;
      await render();
      if (scenario.kind === "positioner" || scenario.kind === "toggle") {
        const expected: Rect = [10, 36, ...popupSize];
        const first = await sample("without", expected, false);
        if (scenario.kind === "toggle") {
          await exchangeFrame("toggle");
          const installed = await sample("mounted", expected, true);
          await exchangeFrame("toggle");
          const removed = await sample("removed", expected, false);
          for (const id of ["trigger", "positioner", "popup"] as const) {
            check("stable " + id, () => {
              expect(first[id]).toBeDefined();
              expect(installed[id]?.tag).toBe(first[id]?.tag);
              expect(removed[id]?.tag).toBe(first[id]?.tag);
              expect(installed[id]?.identity).toBe(first[id]?.identity);
              expect(removed[id]?.identity).toBe(first[id]?.identity);
            });
          }
        }
      } else if (scenario.kind === "dock") {
        const initial = await sample(
          "small",
          expectedDock(scenario.side, scenario.direction, small),
          true,
        );
        inputSize = large;
        await render();
        const grown = await sample(
          "large",
          expectedDock(scenario.side, scenario.direction, large),
          true,
        );
        for (const id of ["trigger", "positioner", "popup", "viewport", "content"] as const) {
          check("stable " + id, () => {
            expect(initial[id]).toBeDefined();
            expect(grown[id]?.tag).toBe(initial[id]?.tag);
            expect(grown[id]?.identity).toBe(initial[id]?.identity);
          });
        }
      } else if (scenario.kind === "clip") {
        const first = await sample("narrow", [200, 144, ...small], false);
        await render(300);
        const grown = await sample("wide", [235, 144, ...small], false);
        check("boundary grows on the same View", () => {
          expect(first.boundary?.bounds).toEqual([40, 50, 240, 200]);
          expect(grown.boundary?.bounds).toEqual([40, 50, 300, 200]);
          expect(grown.boundary?.identity).toBe(first.boundary?.identity);
        });
      } else {
        await sample(
          "window clip",
          expectedDock("left", "ltr", small, signedTrigger),
          false,
          [0, 132, 20, 40],
        );
      }
    } finally {
      write(scenario.id + "-" + step + "-send", { done: true });
      write(scenario.id + "-summary", { scenario, measurementFault, samples, checks });
    }
    const failed = control
      ? ["positioner", "popup", "content", ...(control.viewport ? ["viewport"] : [])].map(
          (host) => `${control.phase} ${host}`,
        )
      : [];
    expect(checks.map((entry) => entry.split(":", 1)[0])).toEqual(failed);
  },
);
