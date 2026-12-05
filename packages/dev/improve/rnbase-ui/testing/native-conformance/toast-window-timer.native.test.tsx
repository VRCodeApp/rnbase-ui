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
const { View, DeviceEventEmitter, NativeModules } = native;
const pointerEvents = process.env.RNBASE_TOAST_TIMER_POINTER_EVENTS !== "0";
const bridge = process.env.RNBASE_TOAST_TIMER_MOUSE_BRIDGE;
type MouseIdentity = [number, number, number, number];
const mouseEvents = new Map<string, NativeEvent>();
Object.defineProperty(NativeModules, "RnbaseMouseModifiers", {
  value:
    bridge === "missing"
      ? undefined
      : {
          getPrimaryPressRoute: (...identity: MouseIdentity) =>
            mouseEvents.get(identity.join(":"))?.primaryPressRoute ?? 0,
          isNonPrimaryPress: (...identity: MouseIdentity) =>
            mouseEvents.get(identity.join(":"))?.nonPrimaryPress ?? false,
          ...(bridge !== "press-only" && {
            isPrimaryResponderClick: (...identity: MouseIdentity) =>
              mouseEvents.get(identity.join(":"))?.primaryResponderClick ?? false,
          }),
        },
});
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

type NativeEvent = {
  tag: number;
  type: string;
  payload: Record<string, unknown>;
  primaryPressRoute?: number;
  nonPrimaryPress?: boolean;
  primaryResponderClick?: boolean;
};
type DeviceEvent =
  | { name: "appStateFocusChange"; payload: boolean }
  | { name: "appStateDidChange"; payload: { app_state: "active" | "background" } };
type Status = { appState: string; windowFocused: boolean };
type Frame = Status & {
  before: number;
  focus: number;
  hit?: number;
  hitPath?: number[];
  input?: { action: number; buttons: number; tool: number; source: number; downTime: number };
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
  write("scenarios", { ids: cases, pointerEvents });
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

function List({ scene, contact }: { scene: string; contact: (phase: string) => void }) {
  const { toasts } = Toast.useToastManager();
  return toasts.map((toast) => (
    <Toast.Root
      key={toast.id}
      toast={toast}
      testID="timed-toast"
      swipeDirection={scene === "1889-no-swipe" ? [] : undefined}
      onPointerUp={
        scene === "1889-veto"
          ? (event) => {
              contact("pointer-up");
              event.preventDefault();
            }
          : undefined
      }
      onPointerDown={scene === "1889-start-veto" ? (event) => event.preventDefault() : undefined}
      onTouchEnd={
        scene === "1889-veto"
          ? (event) => {
              contact("touch-end");
              event.preventDefault();
            }
          : undefined
      }
      onTouchStart={
        scene === "1889-start-veto"
          ? (event) => {
              contact("touch-start");
              event.preventDefault();
            }
          : undefined
      }
    >
      <Toast.Title testID={scene.startsWith("1889") ? "toast-title" : undefined} />
      {scene === "1889-child" && (
        <Button
          testID="toast-button"
          accessibilityLabel="Action"
          onPress={() => contact("child-press")}
        />
      )}
    </Toast.Root>
  ));
}

it.each(cases)("replays Toast timer route %s with stock AppState delivery", async (id: string) => {
  const evidence: unknown[] = [];
  const closes: number[] = [];
  const additions: number[] = [];
  const contacts: string[] = [];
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
    mouseEvents.clear();
    for (const event of frame.events) {
      if (!event.type.startsWith("topTouch")) continue;
      const { targetSurface, target: eventTarget, identifier, timestamp } = event.payload;
      mouseEvents.set([targetSurface, eventTarget, identifier, timestamp].join(":"), event);
    }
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
      contacts: contacts.slice(),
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
  async function hover(
    name: "timed-toast" | "toast-title" | "toast-button" | "outside",
    expectedExpanded = pointerEvents && name !== "outside",
  ) {
    const frame = await packet("hover", tag(name));
    expect(frame.hitPath).toContain(tag(name));
    if (pointerEvents)
      expect(frame.events).toContainEqual(
        expect.objectContaining({
          type: "topPointerMove",
          tag: frame.hit,
          payload: expect.objectContaining({ pointerType: "mouse", buttons: 0 }),
        }),
      );
    else expect(frame.events.filter(({ type }) => type.startsWith("topPointer"))).toEqual([]);
    expect(expanded()).toBe(expectedExpanded);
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
                <List scene={id} contact={(phase) => contacts.push(phase)} />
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
    } else if (id === "1889-hover-only") {
      await hover("toast-title");
      if (pointerEvents) {
        await survives(400);
        await hover("outside");
      }
      await expiresAt(300);
    } else if (id.startsWith("1889")) {
      const root = tag("timed-toast");
      const name = id === "1889-child" ? "toast-button" : "toast-title";
      const target = tag(name);
      expect(target).not.toBe(root);
      expect((await hover(name)).focus).toBe(-1);
      const timed = id === "1889-timed-contact";
      if (timed) await survives(100);
      const finger = id === "1889-finger";
      const pointerType = finger ? "touch" : "mouse";
      const button = id === "1889-secondary" ? 2 : 0;
      const down = await packet("press", target);
      expect(down.hit).toBe(target);
      expect(down.input).toMatchObject({ action: 0, source: finger ? 4098 : 8194 });
      expect(down.events).toContainEqual(
        expect.objectContaining({
          tag: target,
          type: "topTouchStart",
          primaryPressRoute: finger || id === "1889-secondary" ? 0 : pointerEvents ? 2 : 1,
          nonPrimaryPress: id === "1889-secondary",
        }),
      );
      if (pointerEvents && id !== "1889-chord")
        expect(down.events).toContainEqual(
          expect.objectContaining({
            tag: target,
            type: "topPointerDown",
            payload: expect.objectContaining({ pointerType, button }),
          }),
        );
      if (timed) await survives(400);
      if (id === "1889-drag") {
        const away = await packet("drag", target);
        const back = await packet("return", target);
        expect(away.hit).toBe(target);
        expect(back.point).toEqual(down.point);
        expect(away.point![0] - down.point![0]).toBe(20);
      }
      if (id === "1889-swipe") await packet("drag", target);
      const canceled = id === "1889-cancel";
      const releaseTarget = id === "1889-outside" ? tag("outside") : target;
      const up = await packet(canceled ? "cancel" : "release", releaseTarget);
      expect(up.hitPath).toContain(releaseTarget);
      expect(up.input).toMatchObject({
        action: canceled ? 3 : 1,
        source: down.input?.source,
        downTime: down.input?.downTime,
      });
      expect(up.events).toContainEqual(
        expect.objectContaining({
          tag: target,
          type: canceled ? "topTouchCancel" : "topTouchEnd",
        }),
      );
      const release = up.events.find(
        (event) => event.type === "topTouchEnd" && event.tag === target,
      );
      if (release?.primaryResponderClick !== undefined) {
        expect(release.primaryResponderClick).toBe(
          !pointerEvents &&
            ![
              "1889-drag",
              "1889-swipe",
              "1889-secondary",
              "1889-chord",
              "1889-finger",
              "1889-outside",
            ].includes(id),
        );
      }
      if (pointerEvents && !canceled && id !== "1889-outside" && id !== "1889-chord") {
        expect(up.events).toContainEqual(
          expect.objectContaining({
            tag: target,
            type: "topPointerUp",
            payload: expect.objectContaining({ pointerType }),
          }),
        );
      } else if (pointerEvents && canceled) {
        expect(up.events.map((event) => event.type)).toContain("topPointerCancel");
      }
      await packet("settle");
      const clicked = await packet("settle");
      if (id === "1889" || id === "1889-no-swipe" || timed) {
        expect(down.focus).not.toBe(root);
        if (pointerEvents)
          expect(up.events).toContainEqual(
            expect.objectContaining({
              tag: target,
              type: "topClick",
              payload: expect.objectContaining({ pointerType: "mouse" }),
            }),
          );
        if (!pointerEvents && (bridge === "missing" || bridge === "press-only")) {
          expect(clicked.focus).not.toBe(root);
          await expiresAt(timed ? 200 : 300);
        } else if (timed && clicked.focus === root) {
          await hover("outside", true);
          await survives(600);
          const outside = tag("outside");
          expect((await packet("focus", outside)).focus).toBe(outside);
          await expiresAt(pointerEvents ? 300 : 200);
        } else {
          await tick(600);
          expect({ focus: clicked.focus, present: activeToast(), closes }).toEqual({
            focus: root,
            present: true,
            closes: [],
          });
        }
      } else {
        expect(clicked.focus).not.toBe(root);
        if (id === "1889-veto")
          expect(contacts).toEqual(pointerEvents ? ["touch-end", "pointer-up"] : ["touch-end"]);
        if (id === "1889-start-veto") expect(contacts).toEqual(["touch-start"]);
        if (id === "1889-child") expect(contacts).toEqual(["child-press"]);
        if (id === "1889-swipe") expect(closes).toEqual([Date.now()]);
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
