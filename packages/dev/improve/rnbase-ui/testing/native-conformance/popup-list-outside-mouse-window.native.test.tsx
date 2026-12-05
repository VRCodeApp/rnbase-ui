import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import type { ViewProps } from "react-native";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

type Rect = [number, number, number, number];
type Point = [number, number];
type NativeEvent = { tag: number; type: string; payload: Record<string, unknown> };
type Reading = {
  bounds: Record<number, Rect>;
  focus: number;
  hit: number;
  hitAncestors: number[];
  input?: {
    point: Point;
    action: number;
    buttons: number;
    source: number;
    tool: number;
    downTime: number;
  };
  events: NativeEvent[];
};
type Action = { name: "settle" | "hover" | "down" | "up"; point?: Point };
type Callback =
  | { name: "item" | "value"; value: string | null }
  | { name: "outside"; target: number | undefined }
  | { name: "open"; open: boolean; reason: string; event: unknown };

const exchange = process.env.RNBASE_POPUP_OUTSIDE_MOUSE_EXCHANGE!;
const surface = 1;
let bounds: Reading["bounds"] = {};
const fabric = createPopupWindowHarness({
  getBoundingClientRect: (node) => bounds[node.tag] ?? [0, 0, 0, 0],
});
const { View, Text, Pressable } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");

const find = (id: string) => fabric.find(surface, id);
const tag = (id: string) => {
  const node = find(id);
  if (!node) throw new Error(`No mounted host for ${id}`);
  return node.tag;
};
const isOpen = () => find("trigger")?.props?.accessibilityState?.expanded === true;
const families = ["menu", "select", "combobox"] as const;
type Family = (typeof families)[number];
const items = Array.from({ length: 12 }, (_, index) => `Item ${index}`);
const highlightedItems = () =>
  items.flatMap((_, index) =>
    find(`row-${index}`)?.props?.borderBottomWidth === 2 ? [index] : [],
  );
const list = { height: 120, padding: 0 };
const item = ({ highlighted }: { highlighted: boolean }) => ({
  height: 32,
  borderBottomWidth: highlighted ? 2 : 0,
});

function Fixture({ family, report }: { family: Family; report: (entry: Callback) => void }) {
  function onOpenChange(open: boolean, details: { reason: string; event: unknown }) {
    report({ name: "open", open, reason: details.reason, event: details.event });
  }
  function onValueChange(value: string | null) {
    report({ name: "value", value });
  }
  return (
    <View testID="surface">
      <PortalHost testID="host">
        <Pressable testID="before">
          <Text>Before</Text>
        </Pressable>
        {family === "menu" ? (
          <Menu.Root onOpenChange={onOpenChange}>
            <Menu.Trigger testID="trigger">Open menu</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup testID="popup">
                  <Menu.List testID="scroller" style={list}>
                    {items.map((value, index) => (
                      <Menu.Item
                        key={value}
                        label={value}
                        testID={`row-${index}`}
                        style={item}
                        onClick={() => report({ name: "item", value })}
                      >
                        <Text>{value}</Text>
                      </Menu.Item>
                    ))}
                  </Menu.List>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        ) : family === "select" ? (
          <Select.Root<string> onOpenChange={onOpenChange} onValueChange={onValueChange}>
            <Select.Trigger testID="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner alignItemWithTrigger={false}>
                <Select.Popup testID="popup">
                  <Select.List testID="scroller" style={list}>
                    {items.map((value, index) => (
                      <Select.Item
                        key={value}
                        value={value}
                        testID={`row-${index}`}
                        style={item}
                        onClick={() => report({ name: "item", value })}
                      >
                        <Select.ItemText>{value}</Select.ItemText>
                      </Select.Item>
                    ))}
                  </Select.List>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        ) : (
          <Combobox.Root items={items} onOpenChange={onOpenChange} onValueChange={onValueChange}>
            <Combobox.Input testID="trigger" showSoftInputOnFocus={false} />
            <Combobox.Portal>
              <Combobox.Positioner>
                <Combobox.Popup testID="popup">
                  <Combobox.List testID="scroller" style={list}>
                    {(value: string) => (
                      <Combobox.Item
                        key={value}
                        value={value}
                        testID={`row-${items.indexOf(value)}`}
                        style={item}
                        onClick={() => report({ name: "item", value })}
                      >
                        <Text>{value}</Text>
                      </Combobox.Item>
                    )}
                  </Combobox.List>
                </Combobox.Popup>
              </Combobox.Positioner>
            </Combobox.Portal>
          </Combobox.Root>
        )}
        <Pressable
          testID="after"
          onPress={(event) => report({ name: "outside", target: event.nativeEvent.target })}
        >
          <Text>After</Text>
        </Pressable>
      </PortalHost>
    </View>
  );
}

function write(name: string, value: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read(name: string): Promise<Reading> {
  const path = join(exchange, name + ".json");
  const deadline = Date.now() + 180_000;
  while (!existsSync(path) && Date.now() < deadline) {
    await wait(8);
  }
  return JSON.parse(readFileSync(path, "utf8"));
}

type Tree = ReturnType<typeof projectPopupWindow>;
function projectGeometry(tree: Tree) {
  // The AAR classes here lack Android's string resources for RN accessibility roles.
  delete tree.props.accessibilityRole;
  delete tree.props.role;
  tree.children.forEach(projectGeometry);
}

beforeAll(async () => {
  write("scenarios", { ids: families });
  await read("android-ready");
}, 190_000);
beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] });
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  bounds = {};
  jest.useRealTimers();
});

it.each(families)(
  "%s mounts an outside mouse click and a closed same-point control",
  async (family) => {
    const callbacks: Callback[] = [];
    const trace: unknown[] = [];
    let step = 0;
    const modal = family !== "combobox";
    async function request(action: Action, label: string = action.name) {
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
      projectGeometry(tree);
      const prefix = `${family}-${step++}`;
      write(prefix + "-send", { action, tree, commands: takePopupFocusCommands(fabric) });
      const reading = await read(prefix + "-receive");
      bounds = reading.bounds;
      const backdrop = reading.hitAncestors.some((ancestor) => {
        const props = nodes.get(ancestor)?.props as
          | Pick<ViewProps, "accessible" | "importantForAccessibility">
          | undefined;
        return (
          props?.accessible === false && props.importantForAccessibility === "no-hide-descendants"
        );
      });
      const delivered = [];
      for (const { tag: target, type, payload } of reading.events) {
        const node = nodes.get(target);
        if (!node) continue;
        await fabric.dispatchNode(node, type, payload);
        delivered.push({ type, target, open: isOpen(), callbacks: callbacks.length });
      }
      const state = {
        label,
        action,
        delivered,
        backdrop,
        open: isOpen(),
        highlighted: highlightedItems(),
        callbacks: callbacks.slice(),
      };
      trace.push({ reading, ...state });
      return { ...reading, ...state };
    }

    async function settle() {
      for (let i = 0; i < 3; i++) {
        await React.act(async () => jest.advanceTimersByTime(17));
        await request({ name: "settle" });
      }
    }
    function point(id: string): Point {
      const [x, y, width, height] = bounds[tag(id)]!;
      expect(width).toBeGreaterThan(0);
      expect(height).toBeGreaterThan(0);
      return [x + width / 2, y + height / 2];
    }
    function mouseClick(down: Reading, up: Reading, target: number, coordinates: Point) {
      expect(down.hit).toBe(target);
      expect(up.hit).toBe(target);
      expect(down.input).toMatchObject({
        point: coordinates,
        action: 0,
        buttons: 1,
        source: 8194,
        tool: 3,
      });
      expect(up.input).toMatchObject({
        point: coordinates,
        action: 1,
        buttons: 0,
        source: 8194,
        tool: 3,
        downTime: down.input!.downTime,
      });
      const pointer = { target, pointerType: "mouse", button: 0, isPrimary: true };
      expect(down.events).toContainEqual({
        type: "topPointerDown",
        tag: target,
        payload: expect.objectContaining({ ...pointer, buttons: 1 }),
      });
      expect(up.events).toContainEqual({
        type: "topPointerUp",
        tag: target,
        payload: expect.objectContaining({ ...pointer, buttons: 0 }),
      });
      expect(up.events).toContainEqual({
        type: "topClick",
        tag: target,
        payload: expect.objectContaining({ target, pointerType: "mouse", button: 0, buttons: 0 }),
      });
    }

    try {
      await React.act(async () =>
        fabric.renderer.render(
          <Fixture family={family} report={(entry) => callbacks.push(entry)} />,
          surface,
          null,
          true,
        ),
      );
      await settle();
      const after = tag("after");
      const outside = point("after");
      const opening = point("trigger");
      const openingDown = await request({ name: "down", point: opening }, "trigger-down");
      const openingUp = await request({ name: "up", point: opening }, "trigger-up");
      mouseClick(openingDown, openingUp, tag("trigger"), opening);
      await settle();
      expect(isOpen()).toBe(true);
      expect((await request({ name: "hover", point: point("row-1") }, "hover-item")).hit).toBe(
        tag("row-1"),
      );
      await settle();
      expect(highlightedItems()).toEqual([1]);
      expect(callbacks).toEqual([expect.objectContaining({ name: "open", open: true })]);
      expect(point("after")).toEqual(outside);
      callbacks.length = 0;
      const down = await request({ name: "down", point: outside }, "outside-down");
      await settle();
      const openWhileHeld = isOpen();
      const up = await request({ name: "up", point: outside }, "outside-up");
      await settle();
      const outsideCallbacks = callbacks.slice();
      const closedAfterOutside = !isOpen();

      expect(tag("after")).toBe(after);
      expect(point("after")).toEqual(outside);
      callbacks.length = 0;
      const controlDown = await request({ name: "down", point: outside }, "closed-down");
      const controlUp = await request({ name: "up", point: outside }, "closed-up");
      await settle();
      mouseClick(controlDown, controlUp, after, outside);
      expect(controlDown.callbacks).toEqual([]);
      expect(callbacks).toEqual([{ name: "outside", target: after }]);
      expect(isOpen()).toBe(false);

      const outsideTarget = modal ? down.hit : after;
      mouseClick(down, up, outsideTarget, outside);
      expect([down.backdrop, up.backdrop]).toEqual([modal, modal]);
      if (modal) expect(outsideTarget).not.toBe(after);
      expect(down.open).toBe(modal);
      expect(openWhileHeld).toBe(modal);
      expect(up.open).toBe(false);
      expect(closedAfterOutside).toBe(true);
      const dismissal = {
        name: "open",
        open: false,
        reason: "outside-press",
        event: (modal ? up : down).events.find(
          ({ type, tag }) =>
            type === (modal ? "topTouchEnd" : "topPointerDown") && tag === outsideTarget,
        )?.payload,
      };
      expect(dismissal.event).toBeDefined();
      expect(down.callbacks).toEqual(modal ? [] : [dismissal]);
      expect(outsideCallbacks).toEqual(
        modal ? [dismissal] : [dismissal, { name: "outside", target: after }],
      );
    } finally {
      write(`${family}-${step}-send`, { action: { name: "done" } });
      write(`${family}-summary`, trace);
    }
  },
  240_000,
);
