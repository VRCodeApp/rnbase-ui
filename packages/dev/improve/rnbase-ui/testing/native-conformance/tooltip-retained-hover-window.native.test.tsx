import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  type PopupWindowNode,
} from "#popup-window-fabric";

type Point = [number, number];
type Rect = [number, number, number, number];
type NativeFrame = {
  point?: Point;
  hit?: number;
  motion?: [number, number, number, number];
  bounds: Record<number, { bounds: Rect; visible: Rect | null; identity: number }>;
  density: number;
  events: { tag: number; type: string; payload: Record<string, unknown> }[];
};

const windowRect: Rect = [0, 0, 400, 720];
const fixtureRects: Record<string, Rect> = {
  trigger: [40, 100, 300, 40],
  outside: [40, 180, 300, 40],
  foreign: [40, 250, 300, 40],
};
const nativeBounds = new Map<number, Rect>();
const pendingMeasurements = new Map<number, ((...rect: Rect) => void)[]>();
const fabric = createPopupWindowHarness({
  getBoundingClientRect: (node) => nativeBounds.get(node.tag) ?? windowRect,
  measureInWindow: (node, report) => {
    const bounds = nativeBounds.get(node.tag);
    if (bounds) report(...bounds);
    else if (node.props?.testID === "positioner") {
      const pending = pendingMeasurements.get(node.tag) ?? [];
      pending.push(report);
      pendingMeasurements.set(node.tag, pending);
    } else report(...windowRect);
  },
});
const { View, Text } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Tooltip } =
  require("@rnbase-ui/react/tooltip") as typeof import("@rnbase-ui/react/tooltip");

const surface = 1;
const find = (name: string) => fabric.find(surface, name);
const exchange = process.env.RNBASE_TOOLTIP_RETAINED_HOVER_EXCHANGE!;
const cases = [
  "retained",
  "still",
  "foreign",
  "prevented",
  "transient",
  "axis-none",
  "open-follow",
  "open-axis-none",
  "immediate",
  "delayed",
  "canceled",
] as const;
const filter = new RegExp(process.env.RNBASE_TOOLTIP_HOVER_FILTER ?? ".");
const selected = cases.filter((name) => filter.test(name));
const open = () => find("trigger")?.props?.borderTopWidth === 2;

function write(name: string, value: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read<T>(name: string) {
  const path = join(exchange, name + ".json");
  const deadline = jest.getRealSystemTime() + 180_000;
  while (!existsSync(path) && jest.getRealSystemTime() < deadline) await wait(10);
  if (!existsSync(path)) throw new Error(`No Android response for ${name}`);
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

type Tree = ReturnType<typeof projectPopupWindow> & { rect?: Rect };
function setGeometry(node: Tree, parent = windowRect) {
  const id = node.props.testID as string;
  node.rect = fixtureRects[id] ?? parent;
  if (id === "positioner") {
    node.rect = [Number(node.props.left ?? 0), Number(node.props.top ?? 0), 40, 20];
  }
  delete node.props.role;
  delete node.props.accessibilityRole;
  node.children.forEach((child) => setGeometry(child, node.rect));
}

type Notice = {
  open: boolean;
  reason: string;
  target: number | undefined;
  triggerMatches: boolean;
  at: number;
  inPointer: boolean;
  committed: boolean;
  hasPopup: boolean;
};

function Fixture({
  keepMounted,
  track,
  delay,
  controlled,
  holdOpen,
  preventOutside,
  controls,
  report,
  recordPointer,
}: {
  keepMounted: boolean;
  track: boolean;
  delay: number;
  controlled: boolean;
  holdOpen: boolean;
  preventOutside: boolean;
  controls: React.RefObject<((value: boolean) => void) | null>;
  report: (notice: Omit<Notice, "inPointer">) => void;
  recordPointer: (type: "enter" | "move") => void;
}) {
  const [isOpen, setOpen] = React.useState(false);
  const trigger = React.useRef<React.ComponentRef<typeof View>>(null);
  React.useImperativeHandle(controls, () => setOpen, []);
  return (
    <View testID="scene">
      <PortalHost>
        <View
          testID="outside"
          collapsable={false}
          onPointerMove={(event) => {
            if (preventOutside) event.preventDefault();
          }}
        />
        <Tooltip.Root
          open={controlled ? isOpen : undefined}
          trackCursorAxis={track ? "x" : "none"}
          onOpenChange={(next, details) => {
            report({
              open: next,
              reason: details.reason,
              target: (details.event as unknown as { target?: number }).target,
              triggerMatches: details.trigger === trigger.current,
              at: Date.now(),
              committed: open(),
              hasPopup: !!find("popup"),
            });
            if (controlled && (next || !holdOpen)) setOpen(next);
          }}
        >
          <Tooltip.Trigger
            ref={trigger}
            testID="trigger"
            delay={delay}
            onPointerEnter={() => recordPointer("enter")}
            onPointerMove={() => recordPointer("move")}
            style={({ open: state }) => ({ borderTopWidth: state ? 2 : 0 })}
          >
            Trigger
          </Tooltip.Trigger>
          <Tooltip.Portal keepMounted={keepMounted}>
            <Tooltip.Positioner testID="positioner" side="bottom" style={{ width: 40, height: 20 }}>
              <Tooltip.Popup testID="popup" style={{ width: 40, height: 20 }}>
                <Text>Content</Text>
              </Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        </Tooltip.Root>
      </PortalHost>
      <View testID="foreign" collapsable={false} onPointerMove={() => {}} />
    </View>
  );
}

jest.setTimeout(300_000);
beforeAll(async () => {
  write("scenarios", { ids: selected });
  await read("android-ready");
});
beforeEach(() => {
  nativeBounds.clear();
  pendingMeasurements.clear();
  jest.useFakeTimers({ now: 0, doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  jest.useRealTimers();
});

it.each(selected)("%s checks stock Window hover against the packed Tooltip", async (name) => {
  const positionCase = !["immediate", "delayed", "canceled"].includes(name);
  const openFollowCase = name === "open-follow" || name === "open-axis-none";
  const axisNone = name === "axis-none" || name === "open-axis-none";
  const keepMounted = positionCase && name !== "transient";
  const controls = React.createRef<(value: boolean) => void>();
  const changes: Notice[] = [];
  const pointer: {
    type: "enter" | "move";
    at: number;
    requests: number;
    committed: boolean;
    hasPopup: boolean;
  }[] = [];
  let dispatching = false;
  let step = 0;
  const trace: object[] = [];
  async function frame(label: string, point?: Point, hit?: string) {
    const prefix = `${name}-${step++}`;
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("scene")!, nodes, [
      "left",
      "top",
      "opacity",
      "onPointerOver",
      "onPointerOut",
    ]);
    setGeometry(tree);
    const tags = ["trigger", "positioner", "popup"].flatMap((id) => find(id)?.tag ?? []);
    write(prefix + "-send", { tree, measure: tags, point });
    const receipt = await read<NativeFrame>(prefix + "-receive");
    for (const [tag, measure] of Object.entries(receipt.bounds))
      nativeBounds.set(Number(tag), measure.bounds);
    const events = receipt.events.flatMap(({ tag, type, payload }) => {
      const node = nodes.get(tag);
      return node ? [{ node, type, payload }] : [];
    });
    const before = { open: open(), popup: find("popup")?.tag };
    // Fabric dispatches the event synchronously in act; this flag protects the interval
    // before React finishes the batch even if the renderer schedules a microtask.
    dispatching = true;
    const commit = fabric.dispatchBatch(events);
    dispatching = false;
    await commit;
    await React.act(async () => {
      for (const [tag, callbacks] of pendingMeasurements) {
        const bounds = nativeBounds.get(tag);
        if (bounds) {
          pendingMeasurements.delete(tag);
          callbacks.forEach((report) => report(...bounds));
        }
      }
    });
    const after = { open: open(), popup: find("popup")?.tag };
    trace.push({
      label,
      at: Date.now(),
      receipt,
      before,
      after,
      changes: changes.slice(),
      pointer: pointer.slice(),
    });
    write(name + "-trace", trace);
    expect(receipt.density).toBe(1);
    if (point) {
      expect(receipt.point).toEqual(point);
      expect(receipt.motion).toEqual([7, 8194, 3, 0]);
      expect(receipt.hit).toBe(find(hit!)!.tag);
      expect(receipt.events).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ tag: receipt.hit, type: "topPointerMove" }),
        ]),
      );
    }
    return receipt;
  }
  const mount = () =>
    React.act(async () => {
      fabric.renderer.render(
        <Fixture
          keepMounted={keepMounted}
          track={positionCase && !axisNone}
          controlled={positionCase}
          holdOpen={openFollowCase}
          preventOutside={name === "prevented"}
          delay={name === "delayed" || name === "canceled" ? 100 : 0}
          controls={controls}
          report={(notice) => changes.push({ ...notice, inPointer: dispatching })}
          recordPointer={(type) =>
            pointer.push({
              type,
              at: Date.now(),
              requests: changes.length,
              committed: open(),
              hasPopup: !!find("popup"),
            })
          }
        />,
        surface,
        null,
        true,
      );
    });
  const clock = (ms: number) => React.act(async () => jest.advanceTimersByTimeAsync(ms));
  const setOpen = (value: boolean) => React.act(async () => controls.current!(value));
  function measured(receipt: NativeFrame, id: string) {
    return receipt.bounds[find(id)!.tag];
  }
  function centerX(rect: Rect) {
    return rect[0] + rect[2] / 2;
  }

  try {
    await mount();
    const initial = await frame("initial");
    expect(measured(initial, "trigger").bounds).toEqual(fixtureRects.trigger);
    if (positionCase) {
      expect(initial.bounds[find("positioner")?.tag ?? 0]?.visible ?? null).toBeNull();
      await frame("enter trigger", [280, 120], "trigger");
      await frame("move within trigger", [280, 121], "trigger");
      await clock(64);
      const first = await frame("open at first point");
      expect(open()).toBe(true);
      const firstPositioner = measured(first, "positioner");
      const firstPopup = measured(first, "popup");
      const firstX = axisNone ? 190 : 280;
      expect(firstPositioner.bounds).toEqual([firstX - 20, 140, 40, 20]);
      expect(firstPositioner.visible).toEqual(firstPositioner.bounds);
      expect(firstPopup.visible).toEqual(firstPositioner.bounds);
      if (openFollowCase) {
        const followedX = axisNone ? 190 : 110;
        await frame("open movement on owning sibling", [110, 195], "outside");
        await clock(64);
        const followed = await frame("open sibling measurement");
        expect(open()).toBe(true);
        expect(measured(followed, "popup").visible).toEqual([followedX - 20, 140, 40, 20]);
        expect(measured(followed, "popup").identity).toBe(firstPopup.identity);
        await frame("open movement outside host", [200, 265], "foreign");
        await clock(64);
        const foreign = await frame("outside host measurement");
        expect(open()).toBe(true);
        expect(measured(foreign, "popup").visible).toEqual([followedX - 20, 140, 40, 20]);
        return;
      }
      await setOpen(false);
      const closed = await frame("controlled close");
      expect(open()).toBe(false);
      if (keepMounted) {
        expect(find("positioner")).toBeDefined();
        expect(find("popup")).toBeDefined();
        expect(measured(closed, "positioner")).toMatchObject({
          identity: firstPositioner.identity,
          visible: null,
        });
        expect(measured(closed, "popup")).toMatchObject({
          identity: firstPopup.identity,
          visible: null,
        });
      } else {
        expect(find("positioner")).toBeFalsy();
        expect(find("popup")).toBeFalsy();
      }
      const laterX = name === "retained" ? 100 : firstX;
      if (name !== "still") {
        await frame(
          "move while closed",
          name === "foreign" ? [100, 265] : [100, 195],
          name === "foreign" ? "foreign" : "outside",
        );
      }
      await clock(64);
      const moved = await frame("after closed movement");
      expect(open()).toBe(false);
      if (keepMounted) {
        expect(measured(moved, "positioner").identity).toBe(firstPositioner.identity);
        expect(measured(moved, "positioner").visible).toBeNull();
      }
      await setOpen(true);
      await frame("reopen commit");
      await clock(64);
      const reopened = await frame("controlled reopen");
      expect(open()).toBe(true);
      expect(centerX(measured(reopened, "positioner").visible!)).toBe(laterX);
      expect(measured(reopened, "positioner").visible).toEqual([laterX - 20, 140, 40, 20]);
      expect(measured(reopened, "popup").visible).toEqual([laterX - 20, 140, 40, 20]);
      if (keepMounted) {
        expect(measured(reopened, "positioner").identity).toBe(firstPositioner.identity);
        expect(measured(reopened, "popup").identity).toBe(firstPopup.identity);
      } else {
        expect(measured(reopened, "positioner").identity).not.toBe(firstPositioner.identity);
      }
      expect(changes.map(({ open: value, reason }) => [value, reason])).toEqual([
        [true, "trigger-hover"],
      ]);
      return;
    }

    expect(open()).toBe(false);
    expect(find("popup")).toBeFalsy();
    const hit = await frame("pointer enter", [280, 120], "trigger");
    expect(hit.events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ tag: find("trigger")!.tag, type: "topPointerEnter" }),
      ]),
    );
    const notice = {
      open: true,
      reason: "trigger-hover",
      target: find("trigger")!.tag,
      triggerMatches: true,
      at: name === "immediate" ? 0 : 100,
      inPointer: name === "immediate",
      committed: false,
      hasPopup: false,
    };
    if (name === "immediate") {
      expect(changes).toEqual([notice]);
      expect(pointer).toEqual([
        { type: "enter", at: 0, requests: 0, committed: false, hasPopup: false },
        { type: "move", at: 0, requests: 1, committed: false, hasPopup: false },
      ]);
      expect(open()).toBe(true);
      expect(find("popup")).toBeTruthy();
      const firstCommit = await frame("first post-dispatch mount, no clock");
      expect(measured(firstCommit, "popup")).toBeDefined();
      const visible = await frame("positioned and visible, no clock");
      expect(measured(visible, "popup").visible).toEqual([170, 140, 40, 20]);
      expect(Date.now()).toBe(0);
    } else {
      expect(changes).toEqual([]);
      expect(find("popup")).toBeFalsy();
      await clock(99);
      const beforeDeadline = await frame("99ms");
      expect(open()).toBe(false);
      expect(Object.keys(beforeDeadline.bounds)).toEqual([String(find("trigger")!.tag)]);
      if (name === "canceled") {
        await frame("leave before delay", [100, 195], "outside");
        await clock(101);
        await frame("after canceled deadline");
        expect(changes).toEqual([]);
        expect(find("popup")).toBeFalsy();
      } else {
        await clock(1);
        await frame("100ms commit");
        expect(changes).toEqual([notice]);
        expect(open()).toBe(true);
        const positioned = await frame("100ms visible");
        expect(measured(positioned, "popup").visible).toEqual([170, 140, 40, 20]);
      }
    }
  } finally {
    write(`${name}-${step}-send`, { done: true });
  }
});
