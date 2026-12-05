import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { setTimeout as wait } from "node:timers/promises";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

jest.unmock("react-native/Libraries/AppState/AppState");

let mockInitialAppState: string;
jest.mock("react-native/Libraries/AppState/NativeAppState", () => ({
  __esModule: true,
  default: {
    getConstants: () => ({ initialAppState: mockInitialAppState }),
    getCurrentAppState: (receive: (state: { app_state: string }) => void) =>
      receive({ app_state: mockInitialAppState }),
    addListener: jest.fn(),
    removeListeners: jest.fn(),
  },
}));

jest.setTimeout(300_000);

const fabric = createPopupWindowHarness({});
const native = require("react-native") as typeof import("react-native");
const { View, DeviceEventEmitter } = native;
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Toast } = require("@rnbase-ui/react/toast") as typeof import("@rnbase-ui/react/toast");
const exchange = process.env.RNBASE_TOAST_WINDOW_TIMER_EXCHANGE!;
const surface = 1;
const find = (name: string) => fabric.find(surface, name);
function tag(name: string) {
  const node = find(name);
  if (!node) throw new Error(`Missing committed host ${name}`);
  return node.tag;
}

type NativeEvent = { tag: number; type: string; payload: Record<string, unknown> };
type DeviceEvent =
  | { name: "appStateFocusChange"; payload: boolean }
  | { name: "appStateDidChange"; payload: { app_state: "active" | "background" } };
type Status = { appState: string; windowFocused: boolean };
type Frame = Status & {
  before: number;
  focus: number;
  hit?: number;
  keyPhase?: number;
  point?: [number, number];
  deviceEvents: DeviceEvent[];
  events: NativeEvent[];
};

const cases = require("#toast-window-timer-cases") as string[];

function write(name: string, data: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(data));
  renameSync(path + ".tmp", path);
}
async function read<T>(name: string) {
  const path = join(exchange, name + ".json");
  const deadline = performance.now() + 180_000;
  while (!existsSync(path) && performance.now() < deadline) await wait(10);
  if (!existsSync(path)) throw new Error(`No Android response for ${name}`);
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

beforeAll(async () => {
  write("scenarios", { ids: cases });
  await read("android-ready");
});
beforeEach(() =>
  jest.useFakeTimers({ now: 0, doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] }),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.dispatchCommand.mockClear();
  jest.useRealTimers();
});

function List({ scene }: { scene: string }) {
  const { toasts } = Toast.useToastManager();
  return toasts.map((toast) => (
    <Toast.Root
      key={toast.id}
      toast={toast}
      testID="timed-toast"
      swipeDirection={scene === "1889-no-swipe" ? [] : undefined}
      onPointerUp={scene === "1889-veto" ? (event) => event.preventDefault() : undefined}
    >
      <Toast.Title testID={scene.startsWith("1889") ? "toast-title" : undefined} />
      {scene === "1889-child" && <Button testID="toast-button" accessibilityLabel="Action" />}
    </Toast.Root>
  ));
}

it.each(cases)("replays Toast timer route %s with stock AppState delivery", async (id: string) => {
  const evidence: unknown[] = [];
  const closes: number[] = [];
  const additions: number[] = [];
  let step = 0;
  let addOnFocus: { remove(): void } | undefined;
  const manager = Toast.createToastManager();
  const timeout = id.startsWith("1889") || id === "1923" ? 300 : 5000;
  const activeToast = () => Boolean(find("timed-toast"));
  const expanded = () => find("viewport")?.props?.borderTopWidth === 2;
  const add = () => {
    additions.push(Date.now());
    manager.add({ id: "timer", title: "Timed Toast", onClose: () => closes.push(Date.now()) });
  };
  async function packet(action: string, target?: number) {
    const prefix = `${id}-${step++}`;
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(
      find("surface")!,
      nodes,
      ["text"],
      id.startsWith("1889") ? ["RCTText", "RCTRawText"] : [],
    );
    const commands = takePopupFocusCommands(fabric);
    write(prefix + "-send", { action, target, commands, tree });
    const frame = await read<Frame>(prefix + "-receive");
    for (const { name, payload } of frame.deviceEvents) {
      await React.act(async () => DeviceEventEmitter.emit(name, payload));
    }
    for (const { tag: eventTag, type, payload } of frame.events) {
      const node = nodes.get(eventTag);
      if (node) await fabric.dispatchNode(node, type, payload);
    }
    expect(native.AppState.currentState).toBe(frame.appState);
    record(action, frame);
    return frame;
  }
  function record(action: string, frame?: Frame) {
    evidence.push({
      action,
      frame,
      time: Date.now(),
      present: activeToast(),
      expanded: expanded(),
      additions: additions.slice(),
      closes: closes.slice(),
    });
  }
  async function tick(time: number) {
    await React.act(async () => jest.advanceTimersByTimeAsync(time));
    record("clock");
  }
  async function survives(time: number) {
    await tick(time);
    expect(activeToast()).toBe(true);
    expect(closes).toEqual([]);
  }
  async function expiresAt(remaining: number) {
    await survives(remaining - 1);
    await tick(1);
    expect(closes).toEqual([Date.now()]);
    expect(activeToast()).toBe(false);
  }
  async function windowFocus(focused: boolean) {
    const frame = await packet(focused ? "window-focus" : "window-blur");
    expect(frame.windowFocused).toBe(focused);
    expect(frame.appState).toBe("active");
    expect(frame.deviceEvents).toEqual([{ name: "appStateFocusChange", payload: focused }]);
    return frame;
  }
  async function activity(active: boolean) {
    const frame = await packet(active ? "activity-resume" : "activity-pause");
    expect(frame.windowFocused).toBe(false);
    expect(frame.appState).toBe(active ? "active" : "background");
    expect(frame.deviceEvents).toEqual([
      { name: "appStateDidChange", payload: { app_state: active ? "active" : "background" } },
    ]);
    return frame;
  }
  async function hover(name: "timed-toast" | "toast-title" | "toast-button" | "outside") {
    const frame = await packet("hover", tag(name));
    expect(frame.hit).toBe(tag(name));
    expect(frame.events).toContainEqual(
      expect.objectContaining({
        type: "topPointerMove",
        tag: tag(name),
        payload: expect.objectContaining({ pointerType: "mouse", buttons: 0 }),
      }),
    );
    expect(expanded()).toBe(name !== "outside");
    return frame;
  }

  try {
    const boot = await read<Status>(id + "-boot");
    expect(boot).toEqual({ appState: "active", windowFocused: true });
    mockInitialAppState = boot.appState;
    expect(native.AppState.isAvailable).toBe(true);
    expect(native.AppState.currentState).toBe(boot.appState);
    await React.act(async () =>
      fabric.renderer.render(
        <View testID="surface">
          <PortalHost>
            <Toast.Provider toastManager={manager} timeout={timeout}>
              <Button testID="outside">Outside</Button>
              <Toast.Viewport
                testID="viewport"
                style={({ expanded: open }) => ({ borderTopWidth: open ? 2 : 0 })}
              >
                <List scene={id} />
              </Toast.Viewport>
            </Toast.Provider>
          </PortalHost>
        </View>,
        surface,
        null,
        true,
      ),
    );
    if (id !== "1262") await React.act(async () => add());
    await packet("settle");
    await packet("settle");

    if (id === "1262") {
      expect(activeToast()).toBe(false);
      await windowFocus(false);
      addOnFocus = native.AppState.addEventListener("focus", add);
      expect(activeToast()).toBe(false);
      await windowFocus(true);
      expect(activeToast()).toBe(true);
      expect(additions).toEqual([Date.now()]);
      await expiresAt(5000);
    } else if (id === "1390") {
      await survives(1000);
      await windowFocus(false);
      await survives(5000);
      await windowFocus(true);
      await expiresAt(4000);
    } else if (id === "1456") {
      await hover("timed-toast");
      await survives(1000);
      await windowFocus(false);
      const left = await hover("outside");
      expect(left.windowFocused).toBe(false);
      expect(left.events).toContainEqual(
        expect.objectContaining({
          tag: tag("timed-toast"),
          type: "topPointerLeave",
        }),
      );
      await survives(10000);
      await windowFocus(true);
      await expiresAt(5000);
    } else if (id === "1505") {
      const origin = tag("outside");
      const viewport = tag("viewport");
      expect((await packet("focus", origin)).focus).toBe(origin);
      const down = await packet("f6-down");
      expect(down.keyPhase).toBe(0);
      expect(down.before).toBe(origin);
      expect(down.events).toEqual([]);
      const up = await packet("f6-up");
      expect(up.keyPhase).toBe(1);
      expect(up.before).toBe(origin);
      expect(up.events).toContainEqual(
        expect.objectContaining({
          type: "topKeyDown",
          tag: origin,
          payload: expect.objectContaining({ key: "F6", rnbaseToastKey: true }),
        }),
      );
      await packet("settle");
      expect((await packet("settle")).focus).toBe(viewport);
      expect(expanded()).toBe(true);
      await survives(1000);
      await windowFocus(false);
      const transferred = await packet("focus", origin);
      expect(transferred.windowFocused).toBe(false);
      expect([transferred.before, transferred.focus]).toEqual([viewport, origin]);
      expect(transferred.events).toContainEqual(
        expect.objectContaining({ type: "topBlur", tag: viewport }),
      );
      expect(expanded()).toBe(false);
      await survives(10000);
      await windowFocus(true);
      await expiresAt(5000);
    } else if (id.startsWith("1889")) {
      const root = tag("timed-toast");
      const name = id === "1889-child" ? "toast-button" : "toast-title";
      const target = tag(name);
      expect(target).not.toBe(root);
      expect((await hover(name)).focus).toBe(-1);
      const pointerType = id === "1889-finger" ? "touch" : "mouse";
      const button = id === "1889-secondary" ? 2 : 0;
      const down = await packet("press", target);
      expect(down.hit).toBe(target);
      expect(down.events).toContainEqual(
        expect.objectContaining({
          tag: target,
          type: "topPointerDown",
          payload: expect.objectContaining({ pointerType, button }),
        }),
      );
      if (id === "1889-drag") {
        const away = await packet("drag", target);
        const back = await packet("return", target);
        expect(away.hit).toBe(target);
        expect(back.point).toEqual(down.point);
        expect(away.point![0] - down.point![0]).toBe(20);
      }
      const canceled = id === "1889-cancel";
      const up = await packet(canceled ? "cancel" : "release", target);
      expect(up.hit).toBe(target);
      if (!canceled) {
        expect(up.events).toContainEqual(
          expect.objectContaining({
            tag: target,
            type: "topPointerUp",
            payload: expect.objectContaining({ pointerType }),
          }),
        );
      } else {
        expect(up.events.map((event) => event.type)).toContain("topPointerCancel");
      }
      await packet("settle");
      const clicked = await packet("settle");
      if (id === "1889" || id === "1889-no-swipe") {
        expect(down.focus).not.toBe(root);
        expect(up.events).toContainEqual(
          expect.objectContaining({
            tag: target,
            type: "topClick",
            payload: expect.objectContaining({ pointerType: "mouse" }),
          }),
        );
        expect(clicked.focus).toBe(root);
        await survives(600);
      } else {
        expect(clicked.focus).not.toBe(root);
      }
    } else if (id === "1923") {
      await hover("timed-toast");
      await windowFocus(false);
      await survives(50);
      await windowFocus(true);
      expect(expanded()).toBe(true);
      await survives(650);
      await hover("outside");
      await expiresAt(300);
    } else {
      await survives(1000);
      await windowFocus(false);
      await activity(false);
      await survives(5000);
      await activity(true);
      await survives(5000);
      await windowFocus(true);
      await expiresAt(4000);
    }
  } finally {
    addOnFocus?.remove();
    write(`${id}-${step}-send`, { action: "done" });
    write(`${id}-summary`, evidence);
  }
});
