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
const { Tooltip } =
  require("@rnbase-ui/react/tooltip") as typeof import("@rnbase-ui/react/tooltip");
const { PreviewCard } =
  require("@rnbase-ui/react/preview-card") as typeof import("@rnbase-ui/react/preview-card");

const exchange = process.env.RNBASE_HOVER_TRIGGER_WINDOW_RETURN_EXCHANGE!;
const genericKeys = process.env.RNBASE_HOVER_RETURN_GENERIC_KEYS === "true";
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
  key?: [number, number];
  popupAttached: boolean;
  deviceEvents: DeviceEvent[];
  events: NativeEvent[];
};
type Notice = { open: boolean; reason: string; trigger: unknown };
type Overlay = "tooltip" | "preview";

const filter = new RegExp(process.env.RNBASE_HOVER_RETURN_FILTER ?? ".");
const cases = (["tooltip", "preview"] as const)
  .flatMap((overlay) =>
    (["window", "restore", "activity"] as const).map((route) => ({
      overlay,
      route,
      id: `${overlay}-${route}`,
    })),
  )
  .filter(({ id }) => filter.test(id));

function write(name: string, data: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(data));
  renameSync(path + ".tmp", path);
}
async function read<T>(name: string) {
  const path = join(exchange, name + ".json");
  const deadline = Date.now() + 180_000;
  while (!existsSync(path) && Date.now() < deadline) await wait(10);
  if (!existsSync(path)) throw new Error(`No Android response for ${name}`);
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

beforeAll(async () => {
  write("scenarios", { ids: cases.map(({ id }) => id) });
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

function Fixture({ overlay, notice }: { overlay: Overlay; notice: (notice: Notice) => void }) {
  function changed(open: boolean, details: { reason: string; event: unknown }) {
    const event = details.event as { target?: unknown };
    notice({ open, reason: details.reason, trigger: event.target });
  }
  return (
    <View testID="surface">
      <PortalHost>
        <Button testID="outside">Outside</Button>
        {overlay === "tooltip" ? (
          <Tooltip.Root onOpenChange={changed}>
            <Tooltip.Trigger testID="trigger">Trigger</Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Positioner>
                <Tooltip.Popup testID="popup">Content</Tooltip.Popup>
              </Tooltip.Positioner>
            </Tooltip.Portal>
          </Tooltip.Root>
        ) : (
          <PreviewCard.Root onOpenChange={changed}>
            <PreviewCard.Trigger href="#" delay={0} testID="trigger">
              Trigger
            </PreviewCard.Trigger>
            <PreviewCard.Portal>
              <PreviewCard.Positioner>
                <PreviewCard.Popup testID="popup">Content</PreviewCard.Popup>
              </PreviewCard.Positioner>
            </PreviewCard.Portal>
          </PreviewCard.Root>
        )}
      </PortalHost>
    </View>
  );
}

it.each(cases)(
  "$id stays dismissed across stock focus delivery",
  async ({ overlay, route, id }) => {
    const trace: unknown[] = [];
    const changes: Notice[] = [];
    let step = 0;
    let watchedPopup: number | undefined;

    async function packet(
      action: string,
      fields: { target?: number; key?: "Tab" | "Escape" } = {},
    ) {
      const prefix = `${id}-${step++}`;
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(find("surface")!, nodes);
      write(prefix + "-send", {
        action,
        ...fields,
        commands: takePopupFocusCommands(fabric),
        tree,
        popup: watchedPopup,
      });
      const frame = await read<Frame>(prefix + "-receive");
      for (const { name, payload } of frame.deviceEvents) {
        await React.act(async () => DeviceEventEmitter.emit(name, payload));
      }
      for (const { tag: eventTag, type, payload } of frame.events) {
        const node = nodes.get(eventTag);
        if (node) await fabric.dispatchNode(node, type, payload);
      }
      expect(native.AppState.currentState).toBe(frame.appState);
      trace.push({ action, ...fields, frame, popup: find("popup")?.tag, changes: changes.slice() });
      return frame;
    }

    async function press(key: "Tab" | "Escape", source: number) {
      const code = key === "Tab" ? 61 : 111;
      const down = await packet("down", { key });
      const up = await packet("up", { key });
      expect(down.key).toEqual([code, 0]);
      expect(up.key).toEqual([code, 1]);
      expect(down.before).toBe(source);
      return { down, up };
    }
    async function waitForRender() {
      await React.act(async () => jest.advanceTimersByTimeAsync(50));
      return packet("settle");
    }
    async function windowSignal(focused: boolean) {
      const frame = await packet(focused ? "window-focus" : "window-blur");
      expect(frame.windowFocused).toBe(focused);
      expect(frame.appState).toBe("active");
      expect(frame.deviceEvents).toEqual([{ name: "appStateFocusChange", payload: focused }]);
      return frame;
    }
    async function lifecycle(active: boolean) {
      const frame = await packet(active ? "activity-resume" : "activity-pause");
      expect(frame.windowFocused).toBe(true);
      expect(frame.appState).toBe(active ? "active" : "background");
      expect(frame.deviceEvents).toEqual([
        { name: "appStateDidChange", payload: { app_state: active ? "active" : "background" } },
      ]);
    }
    function hostEvent(frame: Frame, type: string, target: number) {
      expect(frame.events).toContainEqual(
        expect.objectContaining({
          type,
          tag: target,
          payload: expect.objectContaining({ target }),
        }),
      );
    }

    try {
      const boot = await read<Status & { genericKeys: boolean }>(id + "-boot");
      expect(boot).toEqual({ appState: "active", windowFocused: true, genericKeys });
      mockInitialAppState = boot.appState;
      expect(native.AppState.isAvailable).toBe(true);
      expect(native.AppState.currentState).toBe(boot.appState);
      await React.act(async () =>
        fabric.renderer.render(
          <Fixture overlay={overlay} notice={(entry) => changes.push(entry)} />,
          surface,
          null,
          true,
        ),
      );
      const outside = tag("outside");
      const trigger = tag("trigger");
      expect((await packet("focus", { target: outside })).focus).toBe(outside);
      expect(find("popup")).toBeFalsy();
      const tab = await press("Tab", outside);
      expect(tab.up.focus).toBe(trigger);
      expect([...tab.down.events, ...tab.up.events]).toContainEqual(
        expect.objectContaining({ type: "topFocus", tag: trigger }),
      );
      await waitForRender();
      expect(changes).toEqual([{ open: true, reason: "trigger-focus", trigger }]);
      watchedPopup = tag("popup");
      expect((await packet("settle")).popupAttached).toBe(true);

      const escape = await press("Escape", trigger);
      expect(escape.up.focus).toBe(trigger);
      const deliveredDown = genericKeys ? escape.down : escape.up;
      expect(deliveredDown.events).toContainEqual(
        expect.objectContaining({
          type: "topKeyDown",
          tag: trigger,
          payload: expect.objectContaining({
            key: "Escape",
            target: trigger,
            ...(!genericKeys && { rnbaseHoverEscape: expect.any(Number) }),
          }),
        }),
      );
      if (genericKeys) {
        expect(escape.up.events).toContainEqual(
          expect.objectContaining({
            type: "topKeyUp",
            tag: trigger,
            payload: expect.objectContaining({ key: "Escape", target: trigger }),
          }),
        );
      } else {
        expect(escape.down.events).toEqual([]);
      }
      const dismissed = await waitForRender();
      expect(dismissed.popupAttached).toBe(false);
      expect(find("popup")).toBeFalsy();
      expect(changes).toEqual([
        { open: true, reason: "trigger-focus", trigger },
        { open: false, reason: "escape-key", trigger },
      ]);

      if (route === "window") {
        const lost = await windowSignal(false);
        const regained = await windowSignal(true);
        expect([lost.focus, regained.focus]).toEqual([trigger, trigger]);
        expect(
          [...lost.events, ...regained.events].filter(
            ({ type }) => type === "topFocus" || type === "topBlur",
          ),
        ).toEqual([]);
      } else {
        if (route === "activity") await lifecycle(false);
        else await windowSignal(false);
        const cleared = await packet("clear-trigger", { target: trigger });
        hostEvent(cleared, "topBlur", trigger);
        if (route === "activity") await lifecycle(true);
        else await windowSignal(true);
        const restored = await packet("restore-trigger", { target: trigger });
        expect(restored.focus).toBe(trigger);
        hostEvent(restored, "topFocus", trigger);
      }
      const afterReturn = await waitForRender();
      const closedAfterReturn = !find("popup");
      const requestsAfterReturn = changes.slice();

      const left = await packet("focus", { target: outside });
      expect(left.focus).toBe(outside);
      hostEvent(left, "topBlur", trigger);
      const retab = await press("Tab", outside);
      expect(retab.up.focus).toBe(trigger);
      await waitForRender();
      expect(tag("popup")).not.toBe(watchedPopup);

      expect(afterReturn.popupAttached).toBe(false);
      expect(closedAfterReturn).toBe(true);
      expect(requestsAfterReturn).toHaveLength(2);
      expect(changes).toEqual([
        { open: true, reason: "trigger-focus", trigger },
        { open: false, reason: "escape-key", trigger },
        { open: true, reason: "trigger-focus", trigger },
      ]);
    } finally {
      write(`${id}-${step}-send`, { action: "done" });
      write(id + "-summary", trace);
    }
  },
);
