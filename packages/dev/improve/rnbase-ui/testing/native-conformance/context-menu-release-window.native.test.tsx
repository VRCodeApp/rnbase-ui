import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

type Point = [number, number];
type Rect = [number, number, number, number];
type StockEvent = { tag: number; type: string; payload: Record<string, unknown> };
type Motion = { name: "down" | "move" | "up"; point: Point; elapsed: number };
type Reading = {
  bounds: Record<number, Rect>;
  hit: number;
  input?: {
    action: number;
    source: number;
    tool: number;
    buttons: number;
    downTime: number;
    eventTime: number;
  };
  events: StockEvent[];
};
type Change = { open: boolean; reason: string; event: unknown };

const scenarios = [
  {
    id: "outside-499",
    title: "does not cancel opening menu on mouseup after mousedown outside before 500ms",
    elapsed: 499,
    closes: false,
  },
  {
    id: "outside-501",
    title: "cancels opening menu on mouseup after mousedown outside after 500ms",
    elapsed: 501,
    closes: true,
  },
  {
    id: "removed-501",
    title: "aborts the pending document mouseup listener when the trigger unmounts",
    elapsed: 501,
    removesTrigger: true,
    closes: false,
  },
  {
    id: "outside-500",
    title: "cancels opening at the 500ms boundary on the same outside path",
    elapsed: 500,
    closes: true,
  },
  {
    id: "item-501",
    title: "keeps the menu open on the same delayed release over a menu item",
    elapsed: 501,
    inside: true,
    closes: false,
  },
];

const exchange = process.env.RNBASE_CONTEXT_MENU_RELEASE_EXCHANGE!;
const surface = 1;
let bounds: Reading["bounds"] = {};
const fabric = createPopupWindowHarness({
  getBoundingClientRect: (node) => bounds[node.tag] ?? [0, 0, 0, 0],
});
const { View } = require("react-native") as typeof import("react-native");
const { ContextMenu } =
  require("@rnbase-ui/react/context-menu") as typeof import("@rnbase-ui/react/context-menu");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
type OpenChange = React.ComponentProps<typeof ContextMenu.Root>["onOpenChange"];

function Fixture({
  showTrigger,
  onOpenChange,
  onItemClick,
}: {
  showTrigger: boolean;
  onOpenChange: OpenChange;
  onItemClick: () => void;
}) {
  return (
    <View testID="surface">
      <PortalHost>
        <View
          testID="outside"
          collapsable={false}
          style={{ position: "absolute", left: 80, top: 400, width: 200, height: 40 }}
        />
        <ContextMenu.Root onOpenChange={onOpenChange}>
          {showTrigger && <ContextMenu.Trigger testID="trigger">Surface</ContextMenu.Trigger>}
          <ContextMenu.Portal>
            <ContextMenu.Positioner testID="positioner" style={{ width: 120, height: 40 }}>
              <ContextMenu.Popup testID="context-popup" style={{ width: 120, height: 40 }}>
                <ContextMenu.Item testID="item" onClick={onItemClick}>
                  Action
                </ContextMenu.Item>
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>
      </PortalHost>
    </View>
  );
}

function write(name: string, value: unknown) {
  const path = join(exchange, `${name}.json`);
  writeFileSync(`${path}.tmp`, JSON.stringify(value));
  renameSync(`${path}.tmp`, path);
}

async function read(name: string): Promise<Reading> {
  const path = join(exchange, `${name}.json`);
  for (let attempt = 0; attempt < 12_000; attempt += 1) {
    if (existsSync(path)) return JSON.parse(readFileSync(path, "utf8"));
    await wait(10);
  }
  throw new Error(`Android did not send ${name}`);
}

type Tree = ReturnType<typeof projectPopupWindow>;
function omitUnstagedRoleResources(tree: Tree) {
  delete tree.props.accessibilityRole;
  delete tree.props.role;
  tree.children.forEach(omitUnstagedRoleResources);
}

function find(id: string) {
  return fabric.find(surface, id);
}

function point(tag: number): Point {
  const [x, y, width, height] = bounds[tag];
  expect(width).toBeGreaterThan(0);
  expect(height).toBeGreaterThan(0);
  return [x + width / 2, y + height / 2];
}

beforeAll(async () => {
  write("scenarios", { ids: scenarios.map(({ id }) => id) });
  await read("android-ready");
}, 150_000);

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  bounds = {};
  jest.useRealTimers();
});

describe("<ContextMenu.Trigger />", () => {
  for (const { id, title, elapsed, closes, inside, removesTrigger } of scenarios) {
    it(
      title,
      async () => {
        jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
        const changes: Change[] = [];
        const onOpenChange: OpenChange = (open, { reason, event }) => {
          changes.push({ open, reason, event });
        };
        const onItemClick = jest.fn();
        const trace: unknown[] = [];
        let step = 0;

        async function mount(showTrigger: boolean) {
          await React.act(async () =>
            fabric.renderer.render(
              <Fixture
                showTrigger={showTrigger}
                onOpenChange={onOpenChange}
                onItemClick={onItemClick}
              />,
              surface,
              null,
              true,
            ),
          );
        }

        async function request(action: Motion | { name: "settle" }) {
          const nodes = new Map<number, PopupWindowNode>();
          const tree = projectPopupWindow(find("surface")!, nodes, [
            "position",
            "width",
            "height",
            "top",
            "left",
            "right",
            "bottom",
            "zIndex",
          ]);
          omitUnstagedRoleResources(tree);
          const prefix = `${id}-${step++}`;
          write(`${prefix}-send`, { action, tree, commands: takePopupFocusCommands(fabric) });
          const receipt = await read(`${prefix}-receive`);
          bounds = receipt.bounds;
          for (const { tag, type, payload } of receipt.events) {
            const node = nodes.get(tag);
            if (node) await fabric.dispatchNode(node, type, payload);
          }
          trace.push({
            action,
            receipt,
            changes: changes.slice(),
            popup: find("context-popup")?.tag,
          });
          return { ...receipt, nodes };
        }

        try {
          await mount(true);
          await request({ name: "settle" });
          const trigger = find("trigger")!.tag;
          const outside = find("outside")!.tag;
          const outsidePoint = point(outside);
          const down = await request({ name: "down", point: point(trigger), elapsed: 0 });
          expect(down.hit).toBe(trigger);
          const opening = down.events.find(
            ({ tag, type }) => tag === trigger && type === "topPointerDown",
          );
          expect(opening?.payload).toMatchObject({
            target: trigger,
            pointerId: expect.any(Number),
            pointerType: "mouse",
            button: 2,
            buttons: 2,
          });
          expect(changes).toEqual([
            { open: true, reason: "trigger-press", event: opening?.payload },
          ]);
          const openedAt = Date.now();

          await React.act(async () => jest.advanceTimersByTime(100));
          if (removesTrigger) await mount(false);
          const held = await request({ name: "settle" });
          expect(find("context-popup")).toBeDefined();
          expect(held.bounds[trigger] !== undefined).toBe(!removesTrigger);
          if (removesTrigger) expect(find("trigger")).toBeUndefined();
          expect(point(outside)).toEqual(outsidePoint);
          const destination = inside ? point(find("item")!.tag) : outsidePoint;
          const move = await request({ name: "move", point: destination, elapsed: 100 });
          expect(changes).toHaveLength(1);
          expect(move.events).toContainEqual({
            tag: move.hit,
            type: "topPointerMove",
            payload: expect.objectContaining({ pointerId: opening?.payload.pointerId, buttons: 2 }),
          });

          await React.act(async () => jest.advanceTimersByTime(elapsed - 100));
          expect(Date.now() - openedAt).toBe(elapsed);
          const up = await request({ name: "up", point: destination, elapsed });
          expect(up.hit).toBe(move.hit);
          if (inside) {
            expect(up.hit).toBe(find("item")!.tag);
          } else {
            const recipient = up.nodes.get(up.hit);
            expect(recipient?.props).toMatchObject({
              accessible: false,
              importantForAccessibility: "no-hide-descendants",
            });
            expect(up.hit).not.toBe(outside);
          }
          expect(down.input).toMatchObject({ action: 0, source: 8194, tool: 3, buttons: 2 });
          expect(move.input).toMatchObject({
            action: 2,
            source: 8194,
            tool: 3,
            buttons: 2,
            downTime: down.input!.downTime,
          });
          expect(up.input).toMatchObject({
            action: 1,
            source: 8194,
            tool: 3,
            buttons: 0,
            downTime: down.input!.downTime,
          });
          expect(up.input!.eventTime - down.input!.eventTime).toBe(elapsed);
          const release = up.events.find(
            ({ tag, type }) => tag === up.hit && type === "topPointerUp",
          );
          expect(release?.payload).toMatchObject({
            target: up.hit,
            pointerId: opening?.payload.pointerId,
            pointerType: "mouse",
            button: 2,
            buttons: 0,
            timeStamp: up.input!.eventTime,
          });

          expect(changes).toEqual([
            { open: true, reason: "trigger-press", event: opening?.payload },
            ...(closes ? [{ open: false, reason: "cancel-open", event: release?.payload }] : []),
          ]);
          await React.act(async () => jest.advanceTimersByTime(501));
          const settled = await request({ name: "settle" });
          expect(changes).toHaveLength(closes ? 2 : 1);
          expect(Boolean(find("context-popup"))).toBe(!closes);
          if (!closes) expect(settled.bounds[find("context-popup")!.tag]).toBeDefined();
          if (!removesTrigger)
            expect(find("trigger")?.props?.accessibilityState?.expanded).toBe(!closes);
          expect(onItemClick).not.toHaveBeenCalled();
        } finally {
          write(`${id}-${step}-send`, { action: { name: "done" } });
          write(`${id}-summary`, {
            title,
            trace,
            changes,
            itemClicks: onItemClick.mock.calls.length,
          });
        }
      },
      150_000,
    );
  }
});
