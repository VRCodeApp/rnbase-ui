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
type Point = [number, number];
type NativeEvent = { type: string; tag: number; payload: Record<string, unknown> };
type Frame = {
  point?: Point;
  rootOrigin?: Point;
  hit?: number;
  ancestors?: number[];
  motion?: [action: number, source: number, tool: number, buttons: number];
  events: NativeEvent[];
};
type Notice = {
  open: boolean;
  reason: string;
  trigger: string | null;
  target: number | undefined;
  ownerBefore: string | null;
  at: number;
};

const scene: Rect = [0, 0, 380, 600];
const rects: Record<string, Rect> = {
  scene,
  outside: [270, 40, 90, 94],
  active: [28, 60, 100, 48],
  child: [84, 70, 32, 27],
  wrapper: [132, 56, 110, 60],
  sibling: [168, 60, 62, 48],
  positioner: [20, 177, 130, 44],
};
const points = {
  active: [49, 80],
  child: [96, 81],
  wrapper: [144, 86],
  sibling: [198, 82],
  outside: [300, 80],
} satisfies Record<string, Point>;

const fabric = createPopupWindowHarness({
  getBoundingClientRect: (node) => rects[node.props?.testID ?? ""] ?? scene,
});
const { View, Text } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Tooltip } =
  require("@rnbase-ui/react/tooltip") as typeof import("@rnbase-ui/react/tooltip");

const surface = 1;
const find = (name: string) => fabric.find(surface, name);
const exchange = process.env.RNBASE_HOVER_WRAPPER_OWNERSHIP_EXCHANGE!;
const filter = new RegExp(process.env.RNBASE_HOVER_WRAPPER_FILTER ?? ".");
const cases = [
  "disabled",
  "reverse",
  "enabled",
  "nested",
  "leave",
  "cancel-disabled",
  "aborted-handoff",
  "late-handoff",
  "late-aborted-handoff",
  "vetoed-handoff",
  "return-handoff",
] as const;
const selected = cases.filter((id) => filter.test(id));
const isOwner = (name: string) => find(name)?.props?.borderTopWidth === 2;
const owner = () => (isOwner("active") ? "active" : isOwner("sibling") ? "sibling" : null);
const triggerStyle = ({ open }: { open: boolean }) => ({ borderTopWidth: open ? 2 : 0 });
const tag = (name: string) => {
  const node = find(name);
  if (!node) throw new Error(`Missing stock host ${name}`);
  return node.tag;
};

type Tree = ReturnType<typeof projectPopupWindow> & { rect?: Rect };
function setGeometry(node: Tree, parent = scene) {
  const id = node.props.testID as string;
  node.rect = rects[id] ?? parent;
  delete node.props.role;
  delete node.props.accessibilityRole;
  node.children.forEach((child) => setGeometry(child, node.rect));
}

function Fixture({
  enabled,
  siblingDelay,
  vetoSibling,
  report,
}: {
  enabled: boolean;
  siblingDelay: number;
  vetoSibling: boolean;
  report: (notice: Notice) => void;
}) {
  const active = React.useRef<React.ComponentRef<typeof View>>(null);
  const sibling = React.useRef<React.ComponentRef<typeof View>>(null);
  return (
    <View testID="scene">
      <PortalHost>
        <View testID="outside" />
        <Tooltip.Root
          disableHoverablePopup
          onOpenChange={(open, details) => {
            const trigger =
              details.trigger === active.current
                ? "active"
                : details.trigger === sibling.current
                  ? "sibling"
                  : details.trigger == null
                    ? null
                    : "unexpected host";
            const event = details.event as unknown as { target?: number };
            report({
              open,
              reason: details.reason,
              trigger,
              target: event.target,
              ownerBefore: owner(),
              at: Date.now(),
            });
            if (open && trigger === "sibling" && vetoSibling) details.cancel();
          }}
        >
          <Tooltip.Trigger
            ref={active}
            id="active"
            testID="active"
            delay={100}
            closeDelay={120}
            style={triggerStyle}
          >
            <View testID="child" collapsable={false}>
              <Text>Active</Text>
            </View>
          </Tooltip.Trigger>
          <View testID="wrapper" collapsable={false}>
            <Tooltip.Trigger
              ref={sibling}
              id="sibling"
              testID="sibling"
              disabled={!enabled}
              delay={siblingDelay}
              closeDelay={120}
              style={triggerStyle}
            >
              Sibling
            </Tooltip.Trigger>
          </View>
          <Tooltip.Portal>
            <Tooltip.Positioner testID="positioner">
              <Tooltip.Popup testID="popup">Content</Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        </Tooltip.Root>
      </PortalHost>
    </View>
  );
}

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

jest.setTimeout(300_000);
beforeAll(async () => {
  write("scenarios", { ids: selected });
  await read("android-ready");
});
beforeEach(() => {
  jest.useFakeTimers({ now: 0, doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  jest.useRealTimers();
});

it.each(selected)("%s keeps exact Tooltip hover ownership", async (id) => {
  const changes: Notice[] = [];
  const trace: unknown[] = [];
  const enabled = id === "enabled" || id.endsWith("handoff");
  const siblingDelay =
    id.startsWith("late-") || id === "vetoed-handoff" || id === "return-handoff" ? 200 : 100;
  let step = 0;
  function record(action: string, frame?: Frame) {
    trace.push({
      action,
      frame,
      time: Date.now(),
      owner: owner(),
      popup: find("popup")?.tag,
      changes: changes.slice(),
    });
  }
  async function move(destination: keyof typeof points) {
    const prefix = `${id}-${step++}`;
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("scene")!, nodes, ["onPointerOver", "onPointerOut"]);
    setGeometry(tree);
    write(prefix + "-send", { tree, point: points[destination] });
    const frame = await read<Frame>(prefix + "-receive");
    for (const { type, tag: target, payload } of frame.events) {
      const node = nodes.get(target);
      if (node) await fabric.dispatchNode(node, type, payload);
    }
    record(destination, frame);
    expect(frame.point).toEqual(points[destination]);
    expect(frame.motion).toEqual([7, 8194, 3, 0]);
    const hit = destination === "sibling" && !enabled ? "wrapper" : destination;
    expect(frame.hit).toBe(tag(hit));
    return frame;
  }
  async function tick(ms: number) {
    await React.act(async () => jest.advanceTimersByTimeAsync(ms));
    record("clock");
  }
  function expectOpen(requested: "active" | "sibling", at: number, before: string | null = null) {
    expect(owner()).toBe(requested);
    expect(find("popup")).toBeTruthy();
    expect(changes.at(-1)).toEqual({
      open: true,
      reason: "trigger-hover",
      trigger: requested,
      target: tag(requested),
      ownerBefore: before,
      at,
    });
  }
  function expectClosed() {
    expect(owner()).toBeNull();
    expect(find("popup")).toBeFalsy();
  }
  async function openActive() {
    const start = Date.now();
    await move("active");
    await tick(99);
    expect(changes).toEqual([]);
    await tick(1);
    expectOpen("active", start + 100);
    expect(changes).toHaveLength(1);
  }
  function expectActiveClosed(at: number, count = 2) {
    expectClosed();
    expect(changes).toHaveLength(count);
    expect(changes.at(-1)).toEqual({
      open: false,
      reason: "trigger-hover",
      trigger: "active",
      target: tag("active"),
      ownerBefore: "active",
      at,
    });
  }

  try {
    await React.act(async () =>
      fabric.renderer.render(
        <Fixture
          enabled={enabled}
          siblingDelay={siblingDelay}
          vetoSibling={id === "vetoed-handoff"}
          report={(notice) => changes.push(notice)}
        />,
        surface,
        null,
        true,
      ),
    );
    await move("outside");
    expectClosed();

    if (id === "reverse") {
      await move("sibling");
      await tick(150);
      await move("wrapper");
      expect(changes).toEqual([]);
      await openActive();
      return;
    }
    if (id === "cancel-disabled") {
      await move("active");
      await tick(50);
      await move("wrapper");
      await move("sibling");
      await tick(200);
      expect(changes).toEqual([]);
      expectClosed();
      return;
    }
    await openActive();
    const beforeTransfer = tag("popup");
    if (id === "nested") {
      const child = await move("child");
      expect(child.ancestors).toContain(tag("active"));
      expect(child.events).not.toContainEqual(
        expect.objectContaining({
          tag: tag("active"),
          type: "topPointerLeave",
        }),
      );
      await tick(300);
      expectOpen("active", 100);
      expect(tag("popup")).toBe(beforeTransfer);
      expect(changes).toHaveLength(1);
    } else if (id === "enabled" || id === "late-handoff") {
      await move("wrapper");
      const sibling = await move("sibling");
      expect(sibling.ancestors).toContain(tag("wrapper"));
      await tick(siblingDelay - 1);
      expectOpen("active", 100);
      await tick(1);
      expectOpen("sibling", 100 + siblingDelay, "active");
      expect(tag("popup")).toBe(beforeTransfer);
      await tick(120);
      expectOpen("sibling", 100 + siblingDelay, "active");
      expect(changes).toHaveLength(2);
    } else if (id === "aborted-handoff" || id === "late-aborted-handoff") {
      await move("wrapper");
      await move("sibling");
      const elapsed = id === "aborted-handoff" ? 40 : 140;
      await tick(elapsed);
      expectOpen("active", 100);
      await move("outside");
      if (elapsed < 120) {
        await tick(119 - elapsed);
        expectOpen("active", 100);
        expect(changes).toHaveLength(1);
        await tick(1);
      } else {
        await tick(0);
      }
      expectActiveClosed(100 + Math.max(elapsed, 120));
      await tick(500);
      expectActiveClosed(100 + Math.max(elapsed, 120));
    } else if (id === "return-handoff") {
      await move("sibling");
      await tick(140);
      await move("active");
      await tick(500);
      expectOpen("active", 100);
      expect(tag("popup")).toBe(beforeTransfer);
      expect(changes).toHaveLength(1);
    } else if (id === "vetoed-handoff") {
      await move("wrapper");
      await move("sibling");
      await tick(siblingDelay - 1);
      expectOpen("active", 100);
      expect(changes).toHaveLength(1);
      await tick(1);
      expect(changes[1]).toEqual({
        open: true,
        reason: "trigger-hover",
        trigger: "sibling",
        target: tag("sibling"),
        ownerBefore: "active",
        at: 300,
      });
      expectActiveClosed(300, 3);
    } else {
      const left = await move(id === "leave" ? "outside" : "wrapper");
      expect(left.events).toContainEqual(
        expect.objectContaining({
          type: "topPointerLeave",
          tag: tag("active"),
        }),
      );
      if (id === "disabled") {
        const disabled = await move("sibling");
        expect(disabled.ancestors).toContain(tag("wrapper"));
      }
      await tick(119);
      expectOpen("active", 100);
      expect(tag("popup")).toBe(beforeTransfer);
      expect(changes).toHaveLength(1);
      await tick(1);
      expectActiveClosed(220);
    }
  } finally {
    write(`${id}-${step}-send`, { done: true });
    write(id + "-summary", trace);
  }
});
