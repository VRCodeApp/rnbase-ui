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

const imperativeFocus = process.env.RNBASE_TOAST_TIMER_VIEW_FOCUS === "1";
const fabric = createPopupWindowHarness({ viewFocus: imperativeFocus });
const native = require("react-native") as typeof import("react-native");
const { View, TextInput, DeviceEventEmitter, NativeModules } = native;
const pointerEvents = process.env.RNBASE_TOAST_TIMER_POINTER_EVENTS !== "0";
const nativeHover = !pointerEvents && process.env.RNBASE_TOAST_TIMER_LEGACY_HOVER !== "1";
const hoverAvailable = pointerEvents || nativeHover;
const genericKeys = process.env.RNBASE_TOAST_TIMER_GENERIC_KEYS === "1";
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
  genericKeys: boolean;
  imperativeFocus: boolean;
  hosts?: Record<number, { identity: number; focusable: boolean; accessibilityDisabled: boolean }>;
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
  write("scenarios", { ids: cases, pointerEvents, genericKeys, imperativeFocus });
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

function List({
  scene,
  contact,
  actionRef,
  closeRef,
}: {
  scene: string;
  contact: (phase: string) => void;
  actionRef: React.RefObject<React.ComponentRef<typeof Toast.Action> | null>;
  closeRef: React.RefObject<React.ComponentRef<typeof Toast.Close> | null>;
}) {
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
      <Toast.Title
        testID={
          scene.startsWith("1889") ? "toast-title" : scene.startsWith("934") ? toast.id : undefined
        }
      />
      {(scene.startsWith("1355") || scene.startsWith("973-") || scene === "ref-controls") && (
        <>
          <Toast.Close ref={closeRef} testID="close" accessibilityLabel="Close" />
          <Toast.Action testID="action" ref={actionRef} />
        </>
      )}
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
  const focusCallbacks: { target: number; time: number }[] = [];
  const closedToasts: string[] = [];
  const vetoes: number[] = [];
  const applied: ReturnType<typeof takePopupFocusCommands> = [];
  let step = 0;
  let addOnFocus: { remove(): void } | undefined;
  const manager = Toast.createToastManager();
  const originTimer = id.startsWith("1355");
  const pauseOnF6 = id.startsWith("885");
  const redirectOnFocus = id.startsWith("905");
  const closeOnFocus = id.startsWith("934");
  const overlap = id.startsWith("973-");
  const focusTransfer = overlap || id === "1023" || id === "1053" || id === "1295";
  const refControls = id === "ref-controls";
  const focusTimer = refControls || pauseOnF6 || redirectOnFocus || closeOnFocus || focusTransfer;
  const actionRef = React.createRef<React.ComponentRef<typeof Toast.Action>>();
  const closeRef = React.createRef<React.ComponentRef<typeof Toast.Close>>();
  let focusAddButton: () => void;
  const mouseOrigin = id.startsWith("1355-mouse") || pauseOnF6;
  let setOriginDisabled: React.Dispatch<React.SetStateAction<boolean>>;
  let vetoTab = id === "1355-veto";
  const timeout = id.startsWith("1889") || id === "1923" ? 300 : 5000;
  const activeToast = () => Boolean(find("timed-toast"));
  const expanded = () => find("viewport")?.props?.borderTopWidth === 2;
  const addToast = (toastId: string, title: string) => {
    additions.push(Date.now());
    manager.add({
      id: toastId,
      title,
      ...((originTimer || overlap || refControls) && { actionProps: { children: "Action" } }),
      onClose: () => {
        closes.push(Date.now());
        closedToasts.push(toastId);
      },
    });
  };
  const add = () =>
    addToast(closeOnFocus ? "first" : "timer", closeOnFocus ? "first" : "Timed Toast");
  function Content() {
    const [disabled, setDisabled] = React.useState(false);
    const originRef = React.useRef<React.ComponentRef<typeof Button>>(null);
    const editorRef = React.useRef<React.ComponentRef<typeof TextInput>>(null);
    setOriginDisabled = setDisabled;
    focusAddButton = () => originRef.current?.focus();
    const outside = <Button testID="outside">{originTimer ? "Other" : "Outside"}</Button>;
    return (
      <>
        {id === "1355-mouse-return" && outside}
        {id === "905-editor" ? (
          <TextInput ref={editorRef} testID="origin" showSoftInputOnFocus={false} />
        ) : (
          !focusTransfer &&
          (originTimer || focusTimer) && (
            <Button
              ref={originRef}
              testID="origin"
              disabled={disabled}
              onClick={mouseOrigin ? add : undefined}
            >
              {mouseOrigin ? "Add" : "Origin"}
            </Button>
          )
        )}
        {!focusTransfer && id !== "1355-mouse-return" && outside}
        <Toast.Viewport
          testID="viewport"
          style={({ expanded: open }) => ({ borderTopWidth: open ? 2 : 0 })}
          onFocus={
            focusTimer
              ? (event) => {
                  focusCallbacks.push({
                    target: Number(event.nativeEvent.target),
                    time: Date.now(),
                  });
                  if (id === "905") originRef.current?.focus();
                  if (id === "905-editor") editorRef.current?.focus();
                  if (id === "934") manager.close();
                }
              : undefined
          }
          onKeyDown={(event) => {
            const key = event.nativeEvent as { key?: string; rnbaseToastKey?: boolean };
            if (vetoTab && key.rnbaseToastKey && key.key === "Tab") {
              vetoTab = false;
              vetoes.push(tag("action"));
              event.preventDefault();
            }
          }}
        >
          <List
            scene={id}
            actionRef={actionRef}
            closeRef={closeRef}
            contact={(phase) => contacts.push(phase)}
          />
        </Toast.Viewport>
        {focusTransfer && (
          <Button ref={originRef} testID="origin" onClick={add}>
            Add
          </Button>
        )}
      </>
    );
  }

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
    if (originTimer || focusTimer) applied.push(...commands);
    const observe =
      originTimer || focusTimer
        ? ["origin", "outside", "viewport", "timed-toast", "close", "action"].flatMap((name) => {
            const node = find(name);
            return node ? [node.tag] : [];
          })
        : undefined;
    write(prefix + "-send", { action, target, commands, tree, observe });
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
    expect(frame.genericKeys).toBe(genericKeys);
    expect(frame.imperativeFocus).toBe(imperativeFocus);
    record(action, frame, commands);
    return frame;
  }
  function record(
    action: string,
    frame?: Frame,
    commands?: ReturnType<typeof takePopupFocusCommands>,
  ) {
    evidence.push({
      action,
      frame,
      ...(originTimer && { commands, vetoes: vetoes.slice() }),
      ...(focusTimer && {
        commands,
        focusCallbacks: focusCallbacks.slice(),
        closedToasts: closedToasts.slice(),
      }),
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
    const previouslyClosed = closes.slice();
    await tick(remaining - 1);
    expect(activeToast()).toBe(true);
    expect(closes).toEqual(previouslyClosed);
    await tick(1);
    expect(closes).toEqual([...previouslyClosed, Date.now()]);
    expect(activeToast()).toBe(false);
  }
  async function press(
    key: "f6" | "tab" | "shift-tab",
    from: number,
    to: number,
    scoped: boolean,
    entry?: number,
  ) {
    const start = applied.length;
    const shortcut = key === "f6" ? "F6" : "Tab";
    const down = await packet(`${key}-down`);
    const up = await packet(`${key}-up`);
    const entered = await packet("settle");
    const settled = await packet("settle");
    expect([down.keyPhase, up.keyPhase]).toEqual([0, 1]);
    expect(down.before).toBe(from);
    expect(settled.focus).toBe(to);
    const commands = applied.slice(start);
    const delivered = [...down.events, ...up.events].filter(
      ({ payload }) => payload.rnbaseToastKey,
    );
    if (scoped) {
      expect([down.focus, up.focus]).toEqual([from, from]);
      expect(delivered).toEqual([
        expect.objectContaining({
          type: "topKeyDown",
          ...(from !== -1 && { tag: from }),
          payload: expect.objectContaining({ key: shortcut }),
        }),
      ]);
      if (to !== from || entry !== undefined) {
        expect(
          commands.filter(
            ({ name, args }) => name === "applyToastShortcut" && args[1] === shortcut,
          ),
        ).toEqual([
          expect.objectContaining({
            name: "applyToastShortcut",
            args: [delivered[0].tag, shortcut, key === "shift-tab"],
          }),
        ]);
        if (entry !== undefined) {
          expect(entered.focus).toBe(entry);
          expect(entered.events).toContainEqual(
            expect.objectContaining({ tag: entry, type: "topFocus" }),
          );
        } else {
          expect(commands).toHaveLength(1);
        }
      } else {
        expect(commands).toEqual([]);
      }
    } else {
      expect(delivered).toEqual([]);
      expect(commands).toEqual([]);
      expect([down.focus, up.focus]).toEqual([to, to]);
      const keyEvents = [...down.events, ...up.events].filter(
        ({ type }) => type === "topKeyDown" || type === "topKeyUp",
      );
      expect(keyEvents).toEqual(
        genericKeys
          ? [
              expect.objectContaining({
                type: "topKeyDown",
                tag: from,
                payload: expect.objectContaining({ key: "Tab" }),
              }),
              expect.objectContaining({
                type: "topKeyUp",
                tag: to,
                payload: expect.objectContaining({ key: "Tab" }),
              }),
            ]
          : [],
      );
    }
    return settled;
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
  let hoveredViewport = 0;
  async function hover(
    name: "timed-toast" | "toast-title" | "toast-button" | "outside" | "viewport" | "origin",
    expectedExpanded = hoverAvailable && name !== "outside" && name !== "origin",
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
    const viewport = name === "outside" || name === "origin" ? 0 : tag("viewport");
    const transitions = frame.events.filter(({ type }) => type === "topToastScopeHover");
    if (nativeHover && viewport !== hoveredViewport) {
      expect(transitions).toEqual([
        expect.objectContaining({
          payload: expect.objectContaining({ previousViewport: hoveredViewport, viewport }),
        }),
      ]);
    } else {
      expect(transitions).toEqual([]);
    }
    hoveredViewport = viewport;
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
              <Content />
            </Toast.Provider>
          </PortalHost>
        </View>,
        surface,
        null,
        true,
      ),
    );
    if (id !== "1262" && !mouseOrigin && !focusTransfer) await React.act(async () => add());
    await packet("settle");
    await packet("settle");

    if (refControls) {
      const origin = tag("origin");
      const action = actionRef.current!;
      const close = closeRef.current!;
      await React.act(async () => focusAddButton());
      const initial = await packet("settle");
      expect(initial.focus).toBe(origin);
      await React.act(async () => action.focus());
      expect((await packet("settle")).focus).toBe(tag("action"));
      await React.act(async () => setOriginDisabled(true));
      await packet("settle");
      applied.length = 0;
      await React.act(async () => focusAddButton());
      expect((await packet("settle")).focus).toBe(tag("action"));
      expect(applied.filter(({ name }) => name === "focusPopupView")).toEqual([]);
      await React.act(async () => close.focus());
      expect((await packet("settle")).focus).toBe(tag("close"));
      await React.act(async () => setOriginDisabled(false));
      await React.act(async () => focusAddButton());
      const restored = await packet("settle");
      expect(restored.focus).toBe(origin);
      expect(restored.hosts?.[origin]?.identity).toBe(initial.hosts?.[origin]?.identity);
      await React.act(async () => manager.close());
      await tick(100);
      await packet("settle");
      expect(actionRef.current).toBeNull();
      expect(closeRef.current).toBeNull();
      applied.length = 0;
      await React.act(async () => {
        action.focus();
        close.focus();
      });
      expect((await packet("settle")).focus).toBe(origin);
      expect(applied.filter(({ name }) => name === "focusPopupView")).toEqual([]);
    } else if (focusTransfer) {
      const origin = tag("origin");
      const viewport = tag("viewport");
      if (id !== "1295") {
        await React.act(async () => focusAddButton());
        expect((await packet("settle")).focus).toBe(origin);
      }
      const clicked = await packet("click", origin);
      expect([clicked.before, clicked.focus]).toEqual(id === "1295" ? [-1, -1] : [origin, origin]);
      expect(clicked.events).toContainEqual(
        expect.objectContaining({ tag: origin, type: "topClick" }),
      );
      expect(additions).toEqual([0]);
      expect(activeToast()).toBe(true);
      if (overlap) await survives(1000);
      const entry = await press("f6", clicked.focus, viewport, true, viewport);
      expect(expanded()).toBe(true);
      expect(entry.hosts?.[origin]?.identity).toBe(clicked.hosts?.[origin]?.identity);
      if (overlap) {
        const action = tag("action");
        const focus = async (name: "action" | "origin") => {
          const target = tag(name);
          await React.act(async () => {
            if (name === "origin") focusAddButton();
            else actionRef.current?.focus();
          });
          const frame = await packet("settle");
          expect(frame.focus).toBe(target);
          expect(frame.hosts?.[target]?.identity).toBe(entry.hosts?.[target]?.identity);
        };
        await focus("action");
        expect((await hover("viewport", true)).focus).toBe(action);
        if (id === "973-hovering") await focus("origin");
        else expect((await hover("origin", true)).focus).toBe(action);
        expect(expanded()).toBe(true);
        await survives(5001);
        if (id === "973-hovering") expect((await hover("origin", false)).focus).toBe(origin);
        else await focus("origin");
        expect((await packet("settle")).focus).toBe(origin);
        expect(expanded()).toBe(false);
        await expiresAt(4000);
        expect(closes).toEqual([10001]);
      } else if (id === "1053") {
        await press("tab", viewport, tag("timed-toast"), true);
        await survives(5001);
      } else {
        await survives(5001);
        if (id === "1023") {
          await press("shift-tab", viewport, origin, true);
        } else {
          await React.act(async () => focusAddButton());
          const transfer = await packet("settle");
          expect(transfer.focus).toBe(origin);
        }
        expect(expanded()).toBe(false);
        await expiresAt(5000);
        await tick(1);
        expect(activeToast()).toBe(false);
      }
    } else if (focusTimer) {
      const origin = tag("origin");
      const viewport = tag("viewport");
      let before: Frame;
      if (mouseOrigin) {
        const down = await packet("press", origin);
        expect(additions).toEqual([]);
        const up = await packet("release", origin);
        expect([down.hit, up.hit]).toEqual([origin, origin]);
        expect(up.point).toEqual(down.point);
        expect([down.input?.buttons, up.input?.buttons]).toEqual([1, 0]);
        before = await packet("settle");
        expect(before.focus).toBe(-1);
      } else {
        if (id === "905") {
          await React.act(async () => focusAddButton());
          before = await packet("settle");
        } else {
          before = await packet("focus", origin);
        }
        expect(before.focus).toBe(origin);
      }
      expect(additions).toEqual([0]);
      expect(activeToast()).toBe(true);
      expect(expanded()).toBe(false);

      if (id === "885-no-f6") {
        await expiresAt(5000);
        expect(focusCallbacks).toEqual([]);
      } else {
        const redirects = id === "905-editor" || id === "905";
        const returns = redirects || id === "934";
        const settled = await press(
          "f6",
          before.focus,
          returns ? origin : viewport,
          true,
          viewport,
        );
        expect(focusCallbacks).toEqual([{ target: viewport, time: 0 }]);
        expect(before.hosts?.[origin]?.identity).toEqual(expect.any(Number));
        expect(settled.hosts?.[origin]?.identity).toBe(before.hosts?.[origin]?.identity);
        expect(expanded()).toBe(!returns);
        if (returns) {
          expect(settled.events).toContainEqual(
            expect.objectContaining({ tag: viewport, type: "topBlur" }),
          );
          expect(settled.events).toContainEqual(
            expect.objectContaining({ tag: origin, type: "topFocus" }),
          );
        }

        if (redirects) {
          if (id === "905") {
            expect(applied.filter(({ name }) => name === "focusPopupView")).toEqual([
              expect.objectContaining({ args: [origin] }),
              expect.objectContaining({ args: [origin] }),
            ]);
          } else {
            expect(applied.filter(({ name }) => name === "focus")).toEqual([
              expect.objectContaining({ tag: origin }),
            ]);
          }
          await expiresAt(5000);
          await tick(1);
        } else if (id === "934") {
          expect(applied).toContainEqual(
            expect.objectContaining({
              name: "applyToastShortcut",
              args: [viewport, "RestoreBeforeClose", false],
            }),
          );
          await tick(100);
          expect(closedToasts).toEqual(["first"]);
          expect(closes).toEqual([0]);
          expect(activeToast()).toBe(false);
          expect((await packet("settle")).focus).toBe(origin);

          await React.act(async () => addToast("second", "second"));
          await packet("settle");
          expect(additions).toEqual([0, 100]);
          expect(find("first")).toBeUndefined();
          expect(find("second")).toBeDefined();
          expect(expanded()).toBe(false);
          expect((await hover("viewport")).focus).toBe(origin);
          if (hoverAvailable) {
            await tick(5001);
            expect(find("second")).toBeDefined();
            expect(closedToasts).toEqual(["first"]);
            const left = await hover("outside");
            expect(left.focus).toBe(origin);
            if (pointerEvents)
              expect(left.events).toContainEqual(
                expect.objectContaining({ tag: viewport, type: "topPointerLeave" }),
              );
          }
          await expiresAt(5000);
          await tick(1);
          expect(closedToasts).toEqual(["first", "second"]);
          expect(closes).toEqual([0, hoverAvailable ? 10101 : 5100]);
          expect(focusCallbacks).toHaveLength(1);
        } else {
          expect(applied.filter(({ name }) => name === "focus")).toEqual([]);
          if (id === "934-no-close") {
            await tick(100);
            expect(find("first")).toBeDefined();
          }
          await survives(5001);
          if (id !== "885") {
            const focused = await packet("focus", origin);
            expect([focused.before, focused.focus]).toEqual([viewport, origin]);
            expect(expanded()).toBe(false);
            await expiresAt(5000);
          }
        }
      }
    } else if (originTimer) {
      const origin = tag("origin");
      const outside = tag("outside");
      const viewport = tag("viewport");
      if (mouseOrigin) {
        const down = await packet("press", origin);
        expect(additions).toEqual([]);
        const up = await packet("release", origin);
        expect([down.hit, up.hit]).toEqual([origin, origin]);
        expect(up.point).toEqual(down.point);
        expect([down.input?.buttons, up.input?.buttons]).toEqual([1, 0]);
        expect(additions).toEqual([0]);
        expect((await packet("settle")).focus).toBe(-1);
      } else {
        expect((await packet("focus", origin)).focus).toBe(origin);
      }
      const elapsed = id === "1355" ? 0 : 1000;
      if (elapsed) await survives(elapsed);
      const initial = await press("f6", mouseOrigin ? -1 : origin, viewport, true);
      expect(expanded()).toBe(true);
      const root = tag("timed-toast");
      expect((await packet("focus", root)).focus).toBe(root);
      const keepOrigin = id === "1355-mouse-return" || id === "1355-veto";
      if (!keepOrigin) {
        await React.act(async () => setOriginDisabled(true));
        const disabled = await packet("settle");
        expect(disabled.focus).toBe(root);
        expect(disabled.hosts?.[origin]).toMatchObject({
          identity: initial.hosts?.[origin]?.identity,
          accessibilityDisabled: true,
        });
      }
      if (elapsed) await survives(6000);
      const close = tag("close");
      const action = tag("action");
      await press("tab", root, close, false);
      await press("tab", close, action, false);
      if (id === "1355-veto") {
        await press("tab", action, action, true);
        expect(vetoes).toEqual([action]);
        expect(expanded()).toBe(true);
        await survives(6000);
      }
      const returned = await press("tab", action, keepOrigin ? origin : outside, keepOrigin);
      expect(expanded()).toBe(false);
      if (id === "1355") {
        const focused = await packet("focus", outside);
        expect([focused.before, focused.focus]).toEqual([outside, outside]);
      }
      if (id === "1355-fresh-origin") {
        await React.act(async () => setOriginDisabled(false));
        const second = await press("f6", outside, viewport, true);
        expect(second.hosts?.[outside]).toEqual(returned.hosts?.[outside]);
        expect(expanded()).toBe(true);
        expect((await packet("focus", root)).focus).toBe(root);
        await press("tab", root, close, false);
        await press("tab", close, action, false);
        await press("tab", action, outside, true);
        expect(expanded()).toBe(false);
      }
      await expiresAt(5000 - elapsed);
      if (!elapsed) await tick(1);
    } else if (id === "1262") {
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
      if (pointerEvents)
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
    } else if (id === "hover-boundaries") {
      // Touch exploration can supply Android hover events with a finger tool.
      // It must not start a mouse hover visit.
      const finger = await packet("finger-hover", tag("timed-toast"));
      expect(finger.input?.tool).toBe(1);
      expect(finger.events.some(({ type }) => type === "topToastScopeHover")).toBe(false);
      await packet("finger-hover", tag("outside"));
      expect(expanded()).toBe(false);
      await survives(1000);
      await hover("timed-toast");
      const stationary = await packet("hover", tag("viewport"));
      expect(stationary.events.some(({ type }) => type === "topToastScopeHover")).toBe(false);
      expect(expanded()).toBe(hoverAvailable);
      if (hoverAvailable) {
        await survives(5001);
        const exit = await packet("hover-exit", tag("viewport"));
        expect(exit.input?.action).toBe(10);
        expect(expanded()).toBe(false);
        if (nativeHover)
          expect(exit.events).toContainEqual(
            expect.objectContaining({
              type: "topToastScopeHover",
              payload: expect.objectContaining({ previousViewport: tag("viewport"), viewport: 0 }),
            }),
          );
        const pen = await packet("pen-hover", tag("timed-toast"));
        expect(pen.input?.tool).toBe(2);
        expect(expanded()).toBe(true);
        await survives(5001);
        await packet("pen-hover", tag("outside"));
        expect(expanded()).toBe(false);
      }
      await expiresAt(4000);
    } else if (id === "1889-hover-only") {
      await hover("toast-title");
      if (hoverAvailable) {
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
          if (nativeHover) await hover("outside");
          await expiresAt(timed && !hoverAvailable ? 200 : 300);
        } else if (timed && clicked.focus === root) {
          await hover("outside", true);
          await survives(600);
          const outside = tag("outside");
          expect((await packet("focus", outside)).focus).toBe(outside);
          await expiresAt(hoverAvailable ? 300 : 200);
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
