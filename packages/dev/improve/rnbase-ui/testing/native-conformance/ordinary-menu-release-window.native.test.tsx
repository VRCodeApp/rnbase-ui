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

type Rect = [number, number, number, number];
type Point = [number, number];
type Device = "primary" | "secondary" | "touch";
type Action =
  | { name: "settle" | "key-down" | "key-up" }
  | { name: "focus"; tag: number }
  | { name: "down" | "up" | "cancel"; point: Point; elapsed: number; device: Device };
type Identity = [surface: number, target: number, pointer: number, timestamp: number];
type Packet = {
  pointerEvents: boolean;
  bounds: Record<number, Rect>;
  focus: number;
  hit: number;
  input?: { source: number; tool: number; action: number; buttons: number; downTime: number };
  events: {
    tag: number;
    type: string;
    payload: Record<string, unknown>;
    nonPrimaryMouse?: boolean;
  }[];
};

const exchange = process.env.RNBASE_ORDINARY_MENU_RELEASE_EXCHANGE!;
const pointers = process.env.RNBASE_ORDINARY_MENU_POINTER_EVENTS === "1";
const surface = 1;
let bounds: Packet["bounds"] = {};
const fabric = createPopupWindowHarness({
  getBoundingClientRect: (node) => bounds[node.tag] ?? [0, 0, 0, 0],
});
const { NativeModules, View } = require("react-native") as typeof import("react-native");
let release: { identity: Identity; nonPrimary: boolean } | undefined;
const isNonPrimaryRelease = jest.fn((...identity: Identity) =>
  Boolean(release?.nonPrimary && identity.every((part, i) => part === release?.identity[i])),
);
// Provide the Java module's recorded answer for this responder packet and its exact identity.
Object.defineProperty(NativeModules, "RnbaseMouseModifiers", {
  get: () => ({ isNonPrimaryRelease }),
});
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const scenarios = [
  { id: "secondary", device: "secondary" },
  { id: "secondary-kept-open", device: "secondary", closeOnClick: false },
  { id: "primary", device: "primary" },
  { id: "touch", device: "touch" },
  { id: "keyboard", device: "keyboard" },
  { id: "cancelled-primary", device: "primary", cancel: true },
  { id: "cancelled-secondary-then-primary", device: "secondary", cancel: true, thenPrimary: true },
] as const;
const filter = new RegExp(process.env.RNBASE_ORDINARY_MENU_RELEASE_FILTER ?? ".");
const selected = scenarios.filter(({ id }) => filter.test(id));

function write(name: string, data: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(data));
  renameSync(path + ".tmp", path);
}

async function read(name: string, timeout = 120_000): Promise<Packet> {
  const path = join(exchange, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(path) && Date.now() < deadline) await wait(8);
  return JSON.parse(readFileSync(path, "utf8"));
}

beforeAll(async () => {
  write("scenarios", { ids: selected.map(({ id }) => id) });
  await read("android-ready", 240_000);
}, 250_000);
beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] });
  isNonPrimaryRelease.mockClear();
  fabric.dispatchCommand.mockClear();
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  bounds = {};
  release = undefined;
  jest.useRealTimers();
});

it.each(selected)(
  "ordinary public Menu item handles $id on a stock Android window",
  async (scenario) => {
    const { id, device, cancel, thenPrimary, closeOnClick } = {
      cancel: false,
      thenPrimary: false,
      closeOnClick: true,
      ...scenario,
    };
    const trace: { action: Action; packet: Packet; clicks: number; presses: number }[] = [];
    const itemClicks = jest.fn();
    const itemPresses = jest.fn();
    const openChanges = jest.fn();
    let step = 0;

    async function request(action: Action) {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(fabric.find(surface, "surface")!, nodes, [
        "position",
        "width",
        "height",
        "top",
        "left",
        "right",
        "bottom",
      ]);
      function omitRoles(node: typeof tree) {
        delete node.props.role;
        delete node.props.accessibilityRole;
        node.children.forEach(omitRoles);
      }
      omitRoles(tree);
      const prefix = id + "-" + step++;
      write(prefix + "-send", { action, tree, commands: takePopupFocusCommands(fabric) });
      const packet = await read(prefix + "-receive");
      expect(packet.pointerEvents).toBe(pointers);
      bounds = packet.bounds;
      for (const event of packet.events) {
        const node = nodes.get(event.tag);
        if (!node) continue;
        if (event.nonPrimaryMouse !== undefined) {
          const { targetSurface, target, identifier, timestamp } = event.payload;
          release = {
            identity: [targetSurface, target, identifier, timestamp] as Identity,
            nonPrimary: event.nonPrimaryMouse,
          };
        }
        await fabric.dispatchNode(node, event.type, event.payload);
      }
      trace.push({
        action,
        packet,
        clicks: itemClicks.mock.calls.length,
        presses: itemPresses.mock.calls.length,
      });
      return packet;
    }

    try {
      await React.act(async () => {
        fabric.renderer.render(
          <View testID="surface">
            <PortalHost>
              <Menu.Root defaultOpen modal={false} onOpenChange={openChanges}>
                <Menu.Trigger testID="trigger">Toggle</Menu.Trigger>
                <Menu.Portal>
                  <Menu.Positioner style={{ width: 120, height: 92 }}>
                    <Menu.Popup testID="ordinary-popup">
                      <Menu.Item
                        {...{ onPress: itemPresses }}
                        testID="item"
                        closeOnClick={closeOnClick}
                        onClick={itemClicks}
                      >
                        Action
                      </Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
            </PortalHost>
          </View>,
          surface,
          null,
          true,
        );
      });
      for (let frame = 0; frame < 4; frame++) {
        await React.act(async () => jest.advanceTimersByTimeAsync(17));
        await request({ name: "settle" });
      }
      const item = fabric.find(surface, "item")!.tag;
      const [x, y, w, h] = bounds[item]!;
      expect(w).toBeGreaterThan(0);
      expect(h).toBeGreaterThan(0);
      const point: Point = [x + w / 2, y + h / 2];

      async function press(input: Device, name: "up" | "cancel") {
        const down = await request({ name: "down", point, device: input, elapsed: 0 });
        await React.act(async () => jest.advanceTimersByTimeAsync(108));
        const up = await request({ name, point, device: input, elapsed: 108 });
        const source = input === "touch" ? 4098 : 8194;
        const tool = input === "touch" ? 1 : 3;
        expect([down.hit, up.hit]).toEqual([item, item]);
        expect(down.input).toMatchObject({
          source,
          tool,
          buttons: input === "touch" ? 0 : input === "primary" ? 1 : 2,
          action: 0,
        });
        expect(up.input).toMatchObject({
          source,
          tool,
          buttons: 0,
          action: name === "cancel" ? 3 : 1,
          downTime: down.input!.downTime,
        });
        const responder = up.events.find(
          ({ tag, type }) =>
            tag === item && type === (name === "cancel" ? "topTouchCancel" : "topTouchEnd"),
        );
        expect(responder).toBeDefined();
        if (name === "up") expect(responder!.nonPrimaryMouse).toBe(input === "secondary");
        if (pointers && name === "up") {
          expect(up.events).toContainEqual(
            expect.objectContaining({
              tag: item,
              type: "topPointerUp",
              payload: expect.objectContaining({
                pointerType: input === "touch" ? "touch" : "mouse",
                button: input === "secondary" ? 2 : 0,
              }),
            }),
          );
        } else if (!pointers) {
          expect(up.events.some(({ type }) => type.startsWith("topPointer"))).toBe(false);
        }
      }

      if (device === "keyboard") {
        expect((await request({ name: "focus", tag: item })).focus).toBe(item);
        const down = await request({ name: "key-down" });
        const up = await request({ name: "key-up" });
        expect(down.input).toMatchObject({ source: 257, action: 0 });
        expect(up.input).toMatchObject({ source: 257, action: 1, downTime: down.input!.downTime });
      } else {
        await press(device, cancel ? "cancel" : "up");
        if (thenPrimary) {
          expect(itemClicks).not.toHaveBeenCalled();
          expect(itemPresses).not.toHaveBeenCalled();
          await press("primary", "up");
        }
      }
      const selectedItem = thenPrimary || (!cancel && device !== "secondary");
      expect(itemClicks).toHaveBeenCalledTimes(Number(selectedItem));
      expect(itemPresses).toHaveBeenCalledTimes(Number(selectedItem));
      expect(openChanges).toHaveBeenCalledTimes(Number(selectedItem));
      if (selectedItem) {
        expect(openChanges).toHaveBeenCalledWith(
          false,
          expect.objectContaining({ reason: "item-press" }),
        );
      } else {
        expect(fabric.find(surface, "ordinary-popup")).toBeDefined();
      }
      if (device === "secondary" && !cancel) {
        expect(isNonPrimaryRelease).toHaveBeenCalledWith(...release!.identity);
      }
    } finally {
      write(id + "-" + step + "-send", { action: { name: "done" } });
      write(id + "-summary", {
        pointers,
        itemClicks: itemClicks.mock.calls.length,
        itemPresses: itemPresses.mock.calls.length,
        changes: openChanges.mock.calls.map(([open, details]) => ({
          open,
          reason: details.reason,
        })),
        popup: fabric.find(surface, "ordinary-popup")?.tag,
        queries: isNonPrimaryRelease.mock.calls,
        trace,
      });
    }
  },
  300_000,
);
