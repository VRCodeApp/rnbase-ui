import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import type { GestureResponderEvent, PointerEvent, ViewStyle } from "react-native";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

type Point = [number, number];
type Device = "primary" | "secondary" | "touch";
type Action =
  | { name: "settle" }
  | { name: "down" | "move" | "up" | "cancel"; point: Point; elapsed: number; device: Device };
type NativePacket = {
  pointerEvents: boolean;
  bounds: Record<number, [number, number, number, number]>;
  hit: number;
  hitPath: number[];
  observed: { tag: number; identity: number; shown: boolean; translation: Point } | null;
  input?: { source: number; tool: number; action: number; buttons: number; downTime: number };
  events: {
    tag: number;
    type: string;
    payload: Record<string, unknown>;
    nonPrimaryPress?: boolean;
  }[];
};
type ContactIdentity = [surface: number, target: number, pointer: number, time: number];
type Calls = { name: string; target?: number; button?: number }[];

jest.setTimeout(300_000);
const exchange = process.env.RNBASE_TOAST_SWIPE_EXCHANGE!;
const pointerEvents = process.env.RNBASE_TOAST_SWIPE_POINTER_EVENTS === "1";
const surface = 1;
let bounds: NativePacket["bounds"] = {};
const fabric = createPopupWindowHarness({
  viewFocus: false,
  imperativeEvents: false,
  getBoundingClientRect: (node) => bounds[node.tag] ?? [0, 0, 0, 0],
});
const { NativeModules, View } = require("react-native") as typeof import("react-native");
let press: { identity: ContactIdentity; nonPrimary: boolean } | undefined;
const isNonPrimaryPress = jest.fn((...identity: ContactIdentity) =>
  Boolean(press?.nonPrimary && identity.every((value, index) => value === press?.identity[index])),
);
Object.defineProperty(NativeModules, "RnbaseMouseModifiers", {
  get: () => ({ isNonPrimaryPress }),
});
const { Toast } = require("@rnbase-ui/react/toast") as typeof import("@rnbase-ui/react/toast");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
type SwipeScenario = { id: string; device: Device; next?: Device; veto?: boolean };
const selected: SwipeScenario[] = require("#toast-swipe-window-cases");

function write(name: string, data: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(data));
  renameSync(path + ".tmp", path);
}

async function read<T>(name: string): Promise<T> {
  const path = join(exchange, name + ".json");
  const deadline = Date.now() + 120_000;
  while (!existsSync(path) && Date.now() < deadline) await wait(8);
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

beforeAll(async () => {
  write("scenarios", { ids: selected.map(({ id }) => id) });
  await read("android-ready");
});

beforeEach(() =>
  jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] }),
);

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  bounds = {};
  press = undefined;
  isNonPrimaryPress.mockClear();
  jest.useRealTimers();
});

const find = (id: string) => fabric.find(surface, id);
const frame = () => React.act(async () => jest.advanceTimersByTimeAsync(17));

function readTranslation(transform: ViewStyle["transform"]): Point {
  if (typeof transform === "string") {
    throw new Error("Expected Toast to commit native transform entries");
  }
  const x = transform?.find((entry) => entry?.translateX !== undefined)?.translateX ?? 0;
  const y = transform?.find((entry) => entry?.translateY !== undefined)?.translateY ?? 0;
  if (typeof x !== "number" || typeof y !== "number") {
    throw new Error("Expected Toast to commit numeric translations");
  }
  return [x, y];
}

it.each(selected)("stock Android Toast swipe from $id", async (scenario) => {
  const { id, device, next, veto } = scenario;
  const outside = id.startsWith("outside-");
  const interrupt = outside || id === "far-release" || id === "window-cancel";
  const manager = Toast.createToastManager();
  const calls: Calls = [];
  const trace: unknown[] = [];
  let step = 0;
  let toastTag: number | undefined;
  let lastContact = -1;

  function remember(name: string, { nativeEvent }: GestureResponderEvent | PointerEvent) {
    const target =
      "target" in nativeEvent && typeof nativeEvent.target === "number"
        ? nativeEvent.target
        : undefined;
    const button = "button" in nativeEvent ? nativeEvent.button : undefined;
    calls.push({ name, target, button });
  }

  function Fixture() {
    const { add, toasts } = Toast.useToastManager();
    return (
      <>
        <Button
          testID="trigger"
          onClick={() => {
            calls.push({ name: "add" });
            add({ id: "toast", title: "Saved", onClose: () => calls.push({ name: "close" }) });
          }}
        >
          Add toast
        </Button>
        <Toast.Viewport style={{ position: "absolute", top: 64, left: 0, width: 300, height: 120 }}>
          {toasts.map((toast) => (
            <Toast.Root
              key={toast.id}
              toast={toast}
              testID="toast-root"
              swipeDirection={interrupt ? undefined : "right"}
              style={({ swiping, swipeDirection }) => ({
                borderBottomWidth: swiping ? 2 : 0,
                borderRightWidth: swipeDirection === "right" ? 2 : 0,
              })}
              onTouchStart={(event) => remember("touch-start", event)}
              onResponderGrant={(event) => remember("responder-grant", event)}
              onPointerDown={(event) => {
                remember("pointer-down", event);
                if (veto) event.preventDefault();
              }}
              onPointerMove={(event) => remember("pointer-move", event)}
              onPointerUp={(event) => remember("pointer-up", event)}
            >
              <Toast.Title />
            </Toast.Root>
          ))}
        </Toast.Viewport>
      </>
    );
  }

  const closeCalls = () => calls.filter(({ name }) => name === "close").length;
  function publicState() {
    const host = find("toast-root");
    return {
      mounted: Boolean(host),
      swiping: host?.props?.borderBottomWidth === 2,
      right: host?.props?.borderRightWidth === 2,
      transform: host?.props?.transform,
      closeCalls: closeCalls(),
    };
  }

  async function send(action: Action) {
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface")!, nodes, [
      "position",
      "top",
      "left",
      "width",
      "height",
      "onPointerCancel",
    ]);
    const prefix = id + "-" + step++;
    const root = find("toast-root");
    const translation = root && readTranslation(root.props?.transform);
    write(prefix + "-send", {
      action,
      tree,
      observe: toastTag,
      translation: toastTag === undefined ? undefined : translation,
      commands: takePopupFocusCommands(fabric),
    });
    const packet = await read<NativePacket>(prefix + "-receive");
    expect(packet.pointerEvents).toBe(pointerEvents);
    bounds = packet.bounds;
    const start = packet.events.find(({ nonPrimaryPress }) => nonPrimaryPress !== undefined);
    if (start) {
      const { targetSurface, target, identifier, timestamp } = start.payload;
      press = {
        identity: [targetSurface, target, identifier, timestamp] as ContactIdentity,
        nonPrimary: start.nonPrimaryPress!,
      };
    }
    await fabric.dispatchBatch(
      packet.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    press = undefined;
    const state = publicState();
    trace.push({
      action,
      packet,
      state,
      calls: calls.slice(),
      lookups: isNonPrimaryPress.mock.calls.slice(),
    });
    return { packet, state };
  }

  try {
    await React.act(async () =>
      fabric.renderer.render(
        <View testID="surface">
          <PortalHost>
            <Toast.Provider toastManager={manager} timeout={0}>
              <Fixture />
            </Toast.Provider>
          </PortalHost>
        </View>,
        surface,
        null,
        true,
      ),
    );
    await send({ name: "settle" });
    const triggerTag = find("trigger")!.tag;
    const [addX, addY, addWidth, addHeight] = bounds[triggerTag]!;
    const triggerPoint: Point = [addX + addWidth / 2, addY + addHeight / 2];
    for (const name of ["down", "up"] as const) {
      const result = await send({
        name,
        device: "primary",
        point: triggerPoint,
        elapsed: name === "down" ? 0 : 50,
      });
      expect(result.packet.hit).toBe(triggerTag);
    }
    await frame();
    toastTag = find("toast-root")!.tag;
    const initial = await send({ name: "settle" });
    const [x, y, width] = bounds[toastTag]!;
    expect(width).toBeGreaterThan(200);
    const identity = initial.packet.observed?.identity;
    expect(identity).toEqual(expect.any(Number));
    expect(initial.packet.observed).toMatchObject({
      tag: toastTag,
      shown: true,
      translation: [0, 0],
    });
    const origin: Point = [x + 100, y + 36];
    const destination: Point = [origin[0] + 100, origin[1]];
    expect(calls.filter(({ name }) => name === "add")).toEqual([{ name: "add" }]);

    async function drag(input: Device, dismiss: boolean) {
      const callbackIndex = calls.length;
      const lookupIndex = isNonPrimaryPress.mock.calls.length;
      const mouse = input !== "touch";
      const buttons = mouse ? (input === "primary" ? 1 : 2) : 0;
      const down = await send({ name: "down", device: input, point: origin, elapsed: 0 });
      const move = await send({ name: "move", device: input, point: destination, elapsed: 65 });
      const translated = await send({ name: "settle" });
      const up = await send({ name: "up", device: input, point: destination, elapsed: 130 });
      await frame();
      const released = await send({ name: "settle" });
      expect(down.packet.input).toMatchObject({
        source: mouse ? 8194 : 4098,
        tool: mouse ? 3 : 1,
        buttons,
        action: 0,
      });
      expect(move.packet.input).toMatchObject({ buttons, action: 2 });
      expect(up.packet.input).toMatchObject({ buttons: 0, action: 1 });
      expect(move.packet.input?.downTime).toBe(down.packet.input?.downTime);
      expect(up.packet.input?.downTime).toBe(down.packet.input?.downTime);
      expect(down.packet.input!.downTime).toBeGreaterThan(lastContact);
      lastContact = down.packet.input!.downTime;
      for (const [phase, result] of [
        ["Start", down],
        ["Move", move],
        ["End", up],
      ] as const) {
        expect(result.packet.hit).toBe(toastTag);
        expect(result.packet.hitPath).toContain(toastTag);
        const touch = result.packet.events.find(({ type }) => type === "topTouch" + phase);
        expect(touch?.tag).toBe(toastTag);
        expect(touch?.payload).not.toHaveProperty("button");
        expect(touch?.payload).not.toHaveProperty("pointerType");
      }
      const pointerDown = down.packet.events.find(({ type }) => type === "topPointerDown");
      if (pointerEvents) {
        expect(pointerDown).toMatchObject({
          tag: toastTag,
          payload: {
            pointerType: mouse ? "mouse" : "touch",
            button: input === "secondary" ? 2 : 0,
          },
        });
        if (mouse) expect(pointerDown?.payload.buttons).toBe(buttons);
      } else {
        expect(pointerDown).toBeUndefined();
        expect(
          [...move.packet.events, ...up.packet.events].some(({ type }) =>
            type.startsWith("topPointer"),
          ),
        ).toBe(false);
      }
      expect(down.state).toMatchObject({ swiping: false, right: false, closeCalls: 0 });
      expect(move.state).toMatchObject({ swiping: dismiss, right: dismiss, closeCalls: 0 });
      expect(translated.packet.observed).toMatchObject({
        identity,
        translation: [dismiss ? 100 : 0, 0],
      });
      expect(translated.packet.bounds[toastTag!][0]).toBe(x + (dismiss ? 100 : 0));
      expect(released.state).toMatchObject({
        mounted: !dismiss,
        swiping: false,
        closeCalls: dismiss ? 1 : 0,
      });
      if (dismiss) expect(released.packet.observed).toBeNull();
      else
        expect(released.packet.observed).toMatchObject({
          identity,
          shown: true,
          translation: [0, 0],
        });
      const touchStart = down.packet.events.find(({ type }) => type === "topTouchStart")!;
      if (touchStart.nonPrimaryPress !== undefined) {
        expect(touchStart.nonPrimaryPress).toBe(input === "secondary");
        const { targetSurface, target, identifier, timestamp } = touchStart.payload;
        expect(isNonPrimaryPress.mock.calls.slice(lookupIndex)).toEqual([
          [targetSurface, target, identifier, timestamp],
        ]);
      }
      const grants = calls.slice(callbackIndex).filter(({ name }) => name === "responder-grant");
      expect(grants).toHaveLength(dismiss && (!pointerEvents || !mouse) ? 1 : 0);
    }

    if (interrupt) {
      const cancel = id.endsWith("-cancel");
      const start: Point = cancel ? origin : [x + width - 12, origin[1]];
      const delta = outside ? 5300 : cancel ? 100 : -5300;
      const end: Point = [start[0] + delta, start[1]];
      const down = await send({ name: "down", device, point: start, elapsed: 0 });
      await send({
        name: "move",
        device,
        point: [start[0] + Math.sign(delta), start[1]],
        elapsed: 15,
      });
      const move = await send({ name: "move", device, point: end, elapsed: 65 });
      const translated = await send({ name: "settle" });
      const release = await send({
        name: cancel ? "cancel" : "up",
        device,
        point: end,
        elapsed: 130,
      });
      await frame();
      const reset = await send({ name: "settle" });
      expect(down.packet.hit).toBe(toastTag);
      expect(release.packet.input?.downTime).toBe(down.packet.input?.downTime);
      expect(release.packet.input?.action).toBe(cancel ? 3 : 1);
      expect(release.packet.events).toContainEqual(
        expect.objectContaining({
          tag: toastTag,
          type: cancel ? "topTouchCancel" : "topTouchEnd",
        }),
      );
      if (outside) {
        expect(release.packet.hitPath).not.toContain(toastTag);
        expect(move.state).toMatchObject({ swiping: true, right: true });
        expect(translated.packet.observed?.translation).toEqual([5300, 0]);
        if (!cancel) {
          expect(reset.state).toMatchObject({ mounted: false, closeCalls: 1 });
          expect(reset.packet.observed).toBeNull();
          return;
        }
      } else if (cancel) {
        expect(move.state).toMatchObject({ swiping: true, right: true });
        expect(translated.packet.observed?.translation).toEqual([100, 0]);
      } else {
        expect(release.packet.hitPath).not.toContain(toastTag);
        expect(move.state).toMatchObject({ swiping: true, right: false });
        expect(translated.packet.observed?.translation[0]).toBeCloseTo(-Math.sqrt(5300), 3);
        expect(translated.packet.observed?.translation[1]).toBe(0);
      }
      expect(reset.packet.observed).toMatchObject({ identity, shown: true, translation: [0, 0] });
      expect(reset.state).toMatchObject({
        mounted: true,
        swiping: false,
        right: false,
        closeCalls: 0,
      });
      if (!cancel) {
        const fresh = await send({ name: "down", device, point: origin, elapsed: 0 });
        expect(fresh.packet.input?.downTime).toBeGreaterThanOrEqual(
          release.packet.input!.downTime + 130,
        );
        if (pointerEvents) {
          expect(fresh.packet.events).toContainEqual(
            expect.objectContaining({
              type: "topPointerDown",
              tag: toastTag,
              payload: expect.objectContaining({ button: -1, buttons: 1 }),
            }),
          );
        }
        await send({ name: "move", device, point: [origin[0] + 1, origin[1]], elapsed: 15 });
        const accepted: Point = [origin[0] + 50, origin[1]];
        await send({ name: "move", device, point: accepted, elapsed: 65 });
        await send({ name: "up", device, point: accepted, elapsed: 130 });
        await frame();
        const dismissed = await send({ name: "settle" });
        expect(dismissed.state).toMatchObject({ mounted: false, closeCalls: 1 });
      }
      return;
    }
    await drag(device, device !== "secondary" && !veto);
    if (next) await drag(next, true);
  } finally {
    write(id + "-" + step + "-send", { action: { name: "done" } });
    write(id + "-summary", { calls, trace });
  }
});
