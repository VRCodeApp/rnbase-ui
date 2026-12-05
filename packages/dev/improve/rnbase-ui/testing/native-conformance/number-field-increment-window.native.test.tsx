import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import type { GestureResponderEvent, ViewProps } from "react-native";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

jest.setTimeout(240_000);
type Rect = [number, number, number, number];
type Identity = [surface: number, target: number, pointer: number, time: number];
type Payload = {
  target: number;
  targetSurface?: number;
  identifier?: number;
  timestamp?: number;
  pointerType?: string;
  pointerId?: number;
  button?: number;
  buttons?: number;
  detail?: number;
};
type Packet = {
  bounds: Record<number, Rect>;
  hit: number;
  hitPath: number[];
  pointerEvents: boolean;
  input?: {
    point: [number, number];
    source: number;
    buttons: number;
    tool: number;
    downTime: number;
  };
  observed?: { tag: number; identity: number };
  events: { type: string; tag: number; payload: Payload; primaryPressRoute?: number }[];
};
type Action =
  | { name: "settle" }
  | {
      name: "down" | "up" | "cancel";
      point: [number, number];
      device: "primary" | "touch";
      elapsed: number;
    };

const exchange = process.env.RNBASE_NUMBER_FIELD_INCREMENT_EXCHANGE!;
const pointers = process.env.RNBASE_NUMBER_FIELD_INCREMENT_POINTER_EVENTS === "1";
const legacy = process.env.RNBASE_NUMBER_FIELD_INCREMENT_LEGACY_BRIDGE === "1";
const surface = 1;
const delay = 400;
const interval = 60;
let bounds: Packet["bounds"] = {};
const fabric = createPopupWindowHarness({
  getBoundingClientRect: (node) => bounds[node.tag] ?? [0, 0, 0, 0],
});
const { NativeModules, View } = require("react-native") as typeof import("react-native");
let primaryPress: { identity: Identity; route: number } | undefined;
const getPrimaryPressRoute = jest.fn((...identity: Identity) =>
  primaryPress && identity.every((part, index) => part === primaryPress?.identity[index])
    ? primaryPress.route
    : 0,
);
Object.defineProperty(NativeModules, "RnbaseMouseModifiers", {
  get: () => (legacy ? {} : { getPrimaryPressRoute }),
});
const { NumberField } =
  require("@rnbase-ui/react/number-field") as typeof import("@rnbase-ui/react/number-field");

const scenarios = [
  "34-release",
  "held",
  "cancel",
  "value-veto",
  "finger",
  ...(pointers ? ["pointer-veto"] : []),
];
const selected = legacy ? ["34-release", "finger"] : scenarios;
const packed = process.env.SELECT_PACKAGE_STAGE!;

function write(name: string, value: unknown) {
  const file = join(exchange, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

async function read(name: string) {
  const file = join(exchange, name + ".json");
  const deadline = Date.now() + 180_000;
  while (!existsSync(file)) {
    if (Date.now() > deadline) throw new Error(`No Android packet for ${name}`);
    await wait(10);
  }
  return JSON.parse(readFileSync(file, "utf8")) as Packet;
}

beforeAll(async () => {
  expect(require.resolve("@rnbase-ui/react/number-field")).toContain(join(packed, "node_modules"));
  write("scenarios", { ids: selected });
  await read("android-ready");
});
beforeEach(() =>
  jest.useFakeTimers({ doNotFake: ["Date", "performance", "queueMicrotask", "setImmediate"] }),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  getPrimaryPressRoute.mockClear();
  bounds = {};
  jest.useRealTimers();
});

type Pointer = Parameters<NonNullable<ViewProps["onPointerUp"]>>[0];

describe("Android NumberField Increment window", () => {
  it.each(selected)("%s", async (id) => {
    const changes: [number | null, string][] = [];
    const commits: [number | null, string][] = [];
    const calls: { phase: string; target: number }[] = [];
    const trace: unknown[] = [];
    let veto = true;
    let step = 0;
    let clock = 0;
    const find = (name: string) => fabric.find(surface, name)!;
    const observe = (phase: string) => (event: Pointer | GestureResponderEvent) => {
      const target: unknown = Reflect.get(event.nativeEvent, "target");
      if (typeof target !== "number") throw new Error(`Missing native tag for ${phase}`);
      calls.push({ phase, target });
    };

    function state() {
      return {
        value: find("input").props?.text,
        changes: [...changes],
        commits: [...commits],
        calls: [...calls],
      };
    }
    async function tick(duration: number) {
      clock += duration;
      await React.act(async () => jest.advanceTimersByTime(duration));
      const result = state();
      trace.push({ tick: duration, clock, state: result });
      return result;
    }
    async function request(action: Action) {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(find("outside"), nodes, [
        "position",
        "left",
        "top",
        "width",
        "height",
      ]);
      const packetName = `${id}-${step++}`;
      write(packetName + "-send", {
        action,
        tree,
        commands: takePopupFocusCommands(fabric),
        observe: find("button").tag,
      });
      const packet = await read(packetName + "-receive");
      expect(packet.pointerEvents).toBe(pointers);
      bounds = packet.bounds;
      const deliveries = [];
      for (const event of packet.events) {
        const { tag, type, payload, primaryPressRoute } = event;
        if (!type.startsWith("topTouch") && !type.startsWith("topPointer") && type !== "topClick")
          continue;
        const node = nodes.get(tag);
        if (!node) throw new Error(`Missing host for ${type} tag ${tag}`);
        primaryPress = primaryPressRoute
          ? {
              identity: [
                payload.targetSurface!,
                payload.target,
                payload.identifier!,
                payload.timestamp!,
              ],
              route: primaryPressRoute,
            }
          : undefined;
        await fabric.dispatchNode(node, type, payload);
        deliveries.push({ type, tag, state: state() });
      }
      primaryPress = undefined;
      const result = { action, packet, deliveries, clock, state: state() };
      trace.push(result);
      return result;
    }

    try {
      await React.act(async () =>
        fabric.renderer.render(
          <View testID="outside" collapsable={false} onPointerUp={observe("outside-up")}>
            <View
              testID="ancestor"
              collapsable={false}
              onPointerUp={(event) => {
                observe("ancestor-up")(event);
                event.stopPropagation();
              }}
              onTouchStart={observe("touch-start")}
              onTouchEnd={observe("touch-end")}
              onTouchCancel={observe("touch-cancel")}
            >
              <NumberField.Root
                defaultValue={0}
                onValueChange={(value, details) => {
                  changes.push([value, details.reason]);
                  if (id === "value-veto" && veto) {
                    veto = false;
                    details.cancel();
                  }
                }}
                onValueCommitted={(value, details) => commits.push([value, details.reason])}
              >
                <NumberField.Increment
                  testID="button"
                  style={{ position: "absolute", left: 24, top: 70, width: 52, height: 35 }}
                  onPointerDown={(event) => {
                    observe("button-down")(event);
                    if (id === "pointer-veto" && veto) {
                      veto = false;
                      event.preventBaseUIHandler();
                    }
                  }}
                  onPointerUp={observe("button-up")}
                  onPressIn={observe("press-in")}
                  onPressOut={observe("press-out")}
                />
                <NumberField.Input
                  testID="input"
                  style={{ position: "absolute", left: 24, top: 130, width: 90, height: 40 }}
                />
              </NumberField.Root>
            </View>
          </View>,
          surface,
          null,
          true,
        ),
      );
      expect(state().value).toBe("0");
      const mounted = await request({ name: "settle" });
      const button = find("button").tag;
      const ancestor = find("ancestor").tag;
      const [left, top, width, height] = mounted.packet.bounds[button]!;
      expect([width, height]).toEqual([52, 35]);
      const point: [number, number] = [left + 20, top + 15];
      const device = id === "finger" ? "touch" : "primary";
      async function sample(name: "down" | "up" | "cancel", elapsed: number) {
        const sample = await request({ name, point, elapsed, device });
        const { packet } = sample;
        expect(packet.hit).toBe(button);
        expect(packet.hitPath).toContain(ancestor);
        expect(packet.observed).toEqual(mounted.packet.observed);
        const touchPhase = { down: "topTouchStart", up: "topTouchEnd", cancel: "topTouchCancel" }[
          name
        ];
        const pointerPhase = {
          down: "topPointerDown",
          up: "topPointerUp",
          cancel: "topPointerCancel",
        }[name];
        const types = packet.events.map(({ type }) => type);
        expect(types).toContain(touchPhase);
        const touch = packet.events.find(({ type }) => type === touchPhase)!;
        expect(touch).toMatchObject({ tag: button, payload: { target: button, identifier: 0 } });
        expect(touch.payload).not.toHaveProperty("pointerType");
        expect(touch.payload).not.toHaveProperty("button");
        if (pointers) {
          expect(types.indexOf(pointerPhase)).toBeGreaterThan(types.indexOf(touchPhase));
          expect(packet.events.find(({ type }) => type === pointerPhase)).toMatchObject({
            tag: button,
            payload: {
              target: button,
              pointerId: 0,
              pointerType: device === "primary" ? "mouse" : "touch",
            },
          });
          if (device === "primary" && name === "up") {
            expect(packet.events.find(({ type }) => type === "topClick")).toMatchObject({
              tag: button,
              payload: { target: button, detail: 0 },
            });
          }
        } else {
          expect(types.some((type) => type.startsWith("topPointer"))).toBe(false);
        }
        return sample.state;
      }

      const down = await sample("down", 0);
      if (id === "34-release" || id === "finger") {
        await tick(20);
        const up = await sample("up", 20);
        await tick(delay);
        await tick(interval);
        const end = await tick(interval);
        expect(down.value).toBe(id === "finger" || (legacy && !pointers) ? "0" : "1");
        expect(up.value).toBe("1");
        expect(down.calls).toContainEqual({ phase: "press-in", target: button });
        expect(end.calls).toContainEqual({ phase: "press-out", target: button });
        expect(end).toMatchObject({
          value: "1",
          changes: [[1, "increment-press"]],
          commits: [[1, "increment-press"]],
        });
        const upCalls = up.calls.filter(({ phase }) => phase.endsWith("-up"));
        expect(upCalls).toEqual(
          pointers
            ? [
                { phase: "button-up", target: button },
                { phase: "ancestor-up", target: button },
              ]
            : [],
        );
      } else {
        const firstDeadline = await tick(delay);
        const firstRepeat = await tick(interval);
        const secondRepeat = await tick(interval);
        const thirdRepeat = await tick(interval);
        const terminal = await sample(id === "cancel" ? "cancel" : "up", clock);
        const stopped = await tick(delay + interval * 2);
        const active = id === "held" || id === "cancel";
        expect([
          down.value,
          firstDeadline.value,
          firstRepeat.value,
          secondRepeat.value,
          thirdRepeat.value,
        ]).toEqual(active ? ["1", "1", "2", "3", "4"] : ["0", "0", "0", "0", "0"]);
        expect(thirdRepeat.commits).toEqual([]);
        if (id === "value-veto") expect(down.changes).toEqual([[1, "increment-press"]]);
        expect(stopped.value).toBe(active ? "4" : "0");
        expect(stopped.changes).toEqual(
          active
            ? [1, 2, 3, 4].map((value) => [value, "increment-press"])
            : id === "value-veto"
              ? [[1, "increment-press"]]
              : [],
        );
        expect(stopped.commits).toEqual(
          id === "pointer-veto" ? [] : [[active ? 4 : 0, "increment-press"]],
        );
        expect(
          terminal.calls.some(
            ({ phase, target }) =>
              phase === (id === "cancel" ? "touch-cancel" : "touch-end") && target === button,
          ),
        ).toBe(true);

        const fresh = await sample("down", 0);
        const repeated = await tick(delay + interval);
        const freshUp = await sample("up", delay + interval);
        expect(fresh.value).toBe(active ? "5" : "1");
        expect(repeated.value).toBe(active ? "6" : "2");
        expect(freshUp.commits).toEqual([...stopped.commits, [active ? 6 : 2, "increment-press"]]);
        expect((await tick(delay + interval)).value).toBe(repeated.value);
      }
    } finally {
      write(`${id}-observations`, { trace, lookups: getPrimaryPressRoute.mock.calls });
      write(`${id}-${step}-send`, { action: { name: "done" } });
    }
  });
});
