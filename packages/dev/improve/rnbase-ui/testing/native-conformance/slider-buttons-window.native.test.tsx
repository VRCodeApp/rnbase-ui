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
type Identity = [surface: number, target: number, contact: number, time: number];
type Device = "secondary" | "primary" | "touch" | "pen";
type Phase = "down" | "up" | "cancel" | "move" | "button-press" | "button-release";
type Action =
  | { name: "settle" }
  | { name: Phase; point: [number, number]; device: Device; elapsed: number; buttons?: number };
type Packet = {
  bounds: Record<number, Rect>;
  hit: number;
  pointerEvents: boolean;
  input?: {
    point: [number, number];
    source: number;
    buttons: number;
    tool: number;
    downTime: number;
  };
  events: {
    type: string;
    tag: number;
    payload: Record<string, number | string>;
    nonPrimaryPress?: boolean;
    nonPrimaryMouse?: boolean;
  }[];
};

const exchange = process.env.RNBASE_SLIDER_BUTTONS_EXCHANGE!;
const pointers = process.env.RNBASE_SLIDER_POINTER_EVENTS === "1";
const olderBridge = process.env.RNBASE_SLIDER_OLD_BUTTON_BRIDGE === "1";
const surface = 1;
let bounds: Packet["bounds"] = {};
const fabric = createPopupWindowHarness({
  getBoundingClientRect: (node) => bounds[node.tag] ?? [0, 0, 0, 0],
});
const { NativeModules, View } = require("react-native") as typeof import("react-native");
let press: { identity: Identity; nonPrimary: boolean } | undefined;
const isNonPrimaryPress = jest.fn((...identity: Identity) =>
  Boolean(press?.nonPrimary && identity.every((part, i) => part === press?.identity[i])),
);
Object.defineProperty(NativeModules, "RnbaseMouseModifiers", {
  get: () => (olderBridge ? {} : { isNonPrimaryPress }),
});
const { Slider } = require("@rnbase-ui/react/slider") as typeof import("@rnbase-ui/react/slider");

const scenarios = [
  {
    id: "secondary",
    title: "ignores a secondary mouse press on the same measured track",
    device: "secondary",
  },
  {
    id: "primary",
    title: "changes on primary mouse down and commits on release",
    device: "primary",
  },
  { id: "finger", title: "changes and commits for a touchscreen contact", device: "touch" },
  { id: "pen", title: "changes and commits for an unbuttoned stylus tip", device: "pen" },
  {
    id: "cancel-then-primary",
    title: "keeps a canceled secondary press separate from the next primary press",
    device: "secondary",
  },
  {
    id: "chord",
    title: "keeps the primary drag through a secondary button release",
    device: "primary",
  },
] as const;
const selected = scenarios.filter(({ id }) => !olderBridge || id === "secondary");

function write(name: string, content: unknown) {
  const file = join(exchange, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(content));
  renameSync(file + ".tmp", file);
}

async function read(name: string): Promise<Packet> {
  const file = join(exchange, name + ".json");
  const deadline = Date.now() + 180_000;
  while (!existsSync(file) && Date.now() < deadline) await wait(10);
  return JSON.parse(readFileSync(file, "utf8"));
}

beforeAll(async () => {
  write("scenarios", { ids: selected.map(({ id }) => "slider-" + id) });
  await read("android-ready");
}, 190_000);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  bounds = {};
  isNonPrimaryPress.mockClear();
});

it.each(selected)(
  "Android Slider mouse ownership › $title",
  async ({ id, device }) => {
    const change = jest.fn();
    const commit = jest.fn();
    type Pointer = Parameters<NonNullable<ViewProps["onPointerDown"]>>[0];
    const ancestorDown = jest.fn((event: Pointer) => event.nativeEvent);
    const controlDown = jest.fn((event: Pointer) => event.nativeEvent);
    const controlUp = jest.fn((event: Pointer) => event.nativeEvent);
    const responderTouch = jest.fn(
      (event: Parameters<NonNullable<ViewProps["onTouchStart"]>>[0]) => event.nativeEvent,
    );
    const trace: unknown[] = [];
    const find = (name: string) => fabric.find(surface, name)!;
    let step = 0;
    async function request(action: Action) {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(
        find("surface"),
        nodes,
        ["position", "left", "top", "width", "height"],
        ["RnbaseSliderControl"],
      );
      const prefix = "slider-" + id + "-" + step++;
      write(prefix + "-send", { action, tree, commands: takePopupFocusCommands(fabric) });
      const result = await read(prefix + "-receive");
      expect(result.pointerEvents).toBe(pointers);
      bounds = result.bounds;
      for (const { tag, type, payload, nonPrimaryPress } of result.events) {
        const node = nodes.get(tag);
        if (!node) continue;
        press =
          nonPrimaryPress == null
            ? undefined
            : {
                identity: [
                  payload.targetSurface,
                  payload.target,
                  payload.identifier,
                  payload.timestamp,
                ] as Identity,
                nonPrimary: nonPrimaryPress,
              };
        await fabric.dispatchNode(node, type, payload);
      }
      const record = {
        action,
        result,
        now: (find("thumb").props as ViewProps).accessibilityValue?.now,
        changes: change.mock.calls.map(([value, details]) => [
          value,
          details.reason,
          details.activeThumbIndex,
        ]),
        commits: commit.mock.calls.map(([value, details]) => [value, details.reason]),
      };
      trace.push(record);
      return record;
    }

    try {
      await React.act(async () =>
        fabric.renderer.render(
          <View testID="surface" onPointerDown={ancestorDown}>
            <Slider.Root defaultValue={50} onValueChange={change} onValueCommitted={commit}>
              <Slider.Control
                testID="control"
                style={{ position: "absolute", top: 80, left: 20, width: 100, height: 20 }}
                onPointerDown={controlDown}
                onPointerUp={controlUp}
                onTouchStart={responderTouch}
              >
                <Slider.Thumb testID="thumb" style={{ left: 45, top: 5, width: 10, height: 10 }} />
              </Slider.Control>
            </Slider.Root>
          </View>,
          surface,
          null,
          true,
        ),
      );
      expect(find("control").name).toBe("RnbaseSliderControl");
      const mounted = await request({ name: "settle" });
      const control = find("control").tag;
      const [left, top, width, height] = mounted.result.bounds[control]!;
      expect([width, height]).toEqual([100, 20]);
      const motion = (
        name: Phase,
        elapsed: number,
        source: Device = device,
        x = 41,
        buttons?: number,
      ) => request({ name, point: [left + x, top + 10], device: source, elapsed, buttons });
      const down = await motion("down", 0);
      if (id === "chord") {
        const pressed = await motion("button-press", 10, "primary", 41, 3);
        const released = await motion("button-release", 20, "primary", 41, 1);
        const move = await motion("move", 30, "primary", 68);
        const up = await motion("up", 40, "primary", 68);
        expect(pressed.commits).toEqual([]);
        expect(released.result.input?.buttons).toBe(1);
        expect(released.commits).toEqual([]);
        expect(move.changes).toEqual([
          [41, "track-press", 0],
          [68, "drag", 0],
        ]);
        expect(up.commits).toEqual([[68, "drag"]]);
        return;
      }
      const terminal = await motion(id === "cancel-then-primary" ? "cancel" : "up", 20);
      const fresh = id === "cancel-then-primary" ? await motion("down", 0, "primary") : undefined;
      const final = fresh ? await motion("up", 20, "primary") : terminal;
      const mouse = device === "primary" || device === "secondary";
      expect(down.result.hit).toBe(control);
      expect(down.result.input).toMatchObject({
        source: mouse ? 8194 : device === "pen" ? 16386 : 4098,
        tool: mouse ? 3 : device === "pen" ? 2 : 1,
        buttons: device === "secondary" ? 2 : device === "primary" ? 1 : 0,
      });
      expect(terminal.result.input?.downTime).toBe(down.result.input?.downTime);
      expect(terminal.result.input?.buttons).toBe(0);
      if (fresh)
        expect(fresh.result.input?.downTime).toBeGreaterThan(terminal.result.input!.downTime);
      const [touch] = down.result.events.filter((event) => event.type === "topTouchStart");
      expect(touch).toBeDefined();
      expect(touch!.payload.button).toBeUndefined();
      expect(touch!.payload.pointerType).toBeUndefined();
      if (mouse && pointers) {
        const pointer = controlDown.mock.results[0]?.value;
        expect(pointer).toMatchObject({
          pointerType: "mouse",
          button: device === "secondary" ? 2 : 0,
        });
        expect(pointer).toBe(ancestorDown.mock.results[0]?.value);
        if (id !== "cancel-then-primary")
          expect(controlUp.mock.results[0]?.value).toMatchObject({
            pointerType: "mouse",
            buttons: 0,
          });
      } else if (!pointers) expect(controlDown).not.toHaveBeenCalled();
      if (device === "secondary") {
        expect(
          terminal.result.events.find((event) => event.type === "topTouchEnd")?.nonPrimaryMouse,
        ).toBe(id === "cancel-then-primary" ? undefined : true);
        if (olderBridge) {
          expect(down.changes).toEqual([[41, "track-press", 0]]);
          expect(final.commits).toEqual([[41, "track-press"]]);
          return;
        }
        expect(down).toMatchObject({ now: 50, changes: [], commits: [] });
        expect(terminal).toMatchObject({ now: 50, changes: [], commits: [] });
        if (touch!.nonPrimaryPress != null)
          expect(isNonPrimaryPress.mock.calls).toContainEqual([
            touch!.payload.targetSurface,
            touch!.payload.target,
            touch!.payload.identifier,
            touch!.payload.timestamp,
          ]);
        if (!fresh) return;
      }
      expect((fresh ?? down).changes).toEqual([[41, "track-press", 0]]);
      expect((fresh ?? down).commits).toEqual([]);
      expect(final).toMatchObject({ now: 41, commits: [[41, "track-press"]] });
      expect(responderTouch).toHaveBeenCalled();
    } finally {
      write("slider-" + id + "-" + step + "-send", { action: { name: "done" } });
      write("slider-" + id + "-observations", { trace, lookups: isNonPrimaryPress.mock.calls });
    }
  },
  165_000,
);
