import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import type { PointerEvent } from "react-native";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";
import { derivePopupYogaLayout, popupYogaStyles } from "#popup-yoga-fixture";

type Point = [number, number];
type Box = [number, number, number, number];
type NativeEvent = {
  type: string;
  tag: number;
  payload: Record<string, unknown>;
  projectedInitialText?: boolean;
};
type Host = {
  tag: number;
  identity: number;
  bounds: Box;
  shown: boolean;
  focused: boolean;
  text?: string;
  viewClass: string;
  stateDescription?: string;
};
type Frame = {
  focus: number;
  text?: string;
  hit: number;
  probeHit?: number;
  popupVisible: boolean;
  genericKeys: boolean;
  bounds: Record<number, Box>;
  layouts: Record<number, Box>;
  nodes: Host[];
  events: NativeEvent[];
  layoutEvents: NativeEvent[];
  inputKey?: { action: number; keyCode: number; source: number; downTime?: number };
  hoverInput?: { point: Point; action: number; source: number; tool: number; buttons: number };
};

const noBounds: Box = [0, 0, 0, 0];
let nativeBounds: Frame["bounds"] = {};
const fabric = createPopupWindowHarness({
  getBoundingClientRect: ({ tag }) => nativeBounds[tag] ?? noBounds,
});
const { View } = require("react-native") as typeof import("react-native");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const exchange = process.env.RNBASE_FILTER_RESTING_MOUSE_EXCHANGE!;
const yoga = process.env.RNBASE_FILTER_RESTING_MOUSE_YOGA!;
const genericKeys = process.env.RNBASE_FILTER_RESTING_MOUSE_GENERIC === "true";
const surface = 1;
const windowSize = [400, 720] as const;
const options = ["Alpha", "Beta", "Gamma"] as const;
const rows = options.map((name) => ({ name, value: name.toLowerCase() }));
const scenarios: {
  family: "Menu" | "Select";
  id: string;
  title: string;
  variant: string;
}[] = require("#filter-editor-window-cases").selected;
const styles = {
  trigger: { width: 120, height: 44 },
  positioner: { width: 224 },
  editor: { width: 224, height: 42 },
  item: { width: 224, height: 40 },
  outside: { position: "absolute" as const, left: 300, top: 144, width: 80, height: 56 },
};

function write(name: string, data: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(data));
  renameSync(path + ".tmp", path);
}

async function read<T>(name: string, timeout: number): Promise<T> {
  const path = join(exchange, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(path) && Date.now() < deadline) await wait(8);
  if (!existsSync(path)) throw new Error("No Android reply for " + name);
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function center([left, top, width, height]: Box): Point {
  return [left + width / 2, top + height / 2];
}

const find = (name: string) => fabric.find(surface, name);
function editorActiveDescendant() {
  const handle = find("editor")?.handle as
    | { stateNode: { canonical: { currentProps: Record<string, unknown> } } }
    | undefined;
  return handle?.stateNode.canonical.currentProps["aria-activedescendant"];
}

function activeOption(frame: Frame) {
  const editor = find("editor")?.tag;
  return frame.nodes.find(({ tag }) => tag === editor)?.stateDescription;
}

jest.setTimeout(600_000);
beforeAll(() =>
  write("scenarios", {
    ids: scenarios.map(({ id }) => id),
    pointerEvents: true,
    waitForWindow: true,
  }),
);
beforeEach(() =>
  jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] }),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  nativeBounds = {};
  jest.useRealTimers();
});

it.each(scenarios)(
  // Keep each public component and upstream behavior visible in the inventory.
  "$family $title",
  async ({ family, id, variant }) => {
    await expect(read<{ windowFocused: boolean }>(id + "-ready", 420_000)).resolves.toEqual({
      windowFocused: true,
    });
    const changes: string[] = [];
    const opens: boolean[] = [];
    const clicks: string[] = [];
    const gammaLeaves: { pointerType: string; point: Point }[] = [];
    const onGammaLeave = ({ nativeEvent }: PointerEvent) => {
      gammaLeaves.push({
        pointerType: nativeEvent.pointerType,
        point: [nativeEvent.pageX, nativeEvent.pageY],
      });
    };
    const onOpenChange = (open: boolean) => opens.push(open);
    const onValueChange = (value: string) => changes.push(value);
    const relay = variant.startsWith("relay-");
    const scopeProps = ["filterTrigger", "textInputMode", "readOnlyText", "comboboxActiveOption"];
    await React.act(async () =>
      fabric.renderer.render(
        <View testID="surface">
          <PortalHost>
            {family === "Menu" ? (
              <Menu.FilterProvider autoHighlight={variant === "199"} onValueChange={onValueChange}>
                <Menu.Root modal={relay ? false : undefined} onOpenChange={onOpenChange}>
                  <Menu.Trigger testID="trigger" style={styles.trigger}>
                    Letters
                  </Menu.Trigger>
                  <Menu.Portal>
                    <Menu.Positioner side="bottom" align="start" style={styles.positioner}>
                      <Menu.Popup testID="popup">
                        <Menu.Input
                          testID="editor"
                          aria-label="Filter"
                          style={styles.editor}
                          showSoftInputOnFocus={false}
                        />
                        <Menu.List testID="list">
                          {rows.map(({ name, value }) => (
                            <Menu.Item
                              key={value}
                              testID={name}
                              style={styles.item}
                              onClick={() => clicks.push(name)}
                              onPointerLeave={name === "Gamma" ? onGammaLeave : undefined}
                            >
                              {name}
                            </Menu.Item>
                          ))}
                        </Menu.List>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.Root>
              </Menu.FilterProvider>
            ) : (
              <Select.FilterProvider
                autoHighlight={variant === "199"}
                onValueChange={onValueChange}
              >
                <Select.Root modal={relay ? false : undefined} onOpenChange={onOpenChange}>
                  <Select.Label>Letter</Select.Label>
                  <Select.Trigger testID="trigger" style={styles.trigger}>
                    <Select.Value />
                  </Select.Trigger>
                  <Select.Portal>
                    <Select.Positioner side="bottom" align="start" style={styles.positioner}>
                      <Select.Popup testID="popup">
                        <Select.Input
                          testID="editor"
                          aria-label="Filter"
                          style={styles.editor}
                          showSoftInputOnFocus={false}
                        />
                        <Select.List testID="list">
                          {rows.map(({ name, value }) => (
                            <Select.Item
                              key={value}
                              testID={name}
                              value={value}
                              style={styles.item}
                              onClick={() => clicks.push(name)}
                              onPointerLeave={name === "Gamma" ? onGammaLeave : undefined}
                            >
                              {name}
                            </Select.Item>
                          ))}
                        </Select.List>
                      </Select.Popup>
                    </Select.Positioner>
                  </Select.Portal>
                </Select.Root>
              </Select.FilterProvider>
            )}
          </PortalHost>
          <View testID="outside" style={styles.outside} />
        </View>,
        surface,
        null,
        true,
      ),
    );
    let index = 0;
    let nodes = new Map<number, PopupWindowNode>();
    let layouts: Frame["layouts"] = {};
    const trace: unknown[] = [];
    type Request = {
      action?: string;
      target?: number;
      key?: string;
      point?: Point;
      probePoint?: Point;
    };

    async function packet(label: string, request: Request = {}) {
      const prefix = id + "-" + index++;
      const previous = nodes;
      nodes = new Map();
      const tree = projectPopupWindow(find("surface")!, nodes, [
        ...popupYogaStyles,
        ...scopeProps,
        "onLayout",
      ]);
      const editor = find("editor")?.tag;
      const inspect = ["editor", "list", ...options].flatMap((name) => find(name)?.tag ?? []);
      write(prefix + "-send", {
        tree,
        window: windowSize,
        frames: derivePopupYogaLayout(yoga, tree, windowSize),
        commands: takePopupFocusCommands(fabric, ["setTextAndSelection", "commitFilterKey"]),
        inspect,
        input: editor,
        popup: find("popup")?.tag,
        coalesceTextChanges: true,
        freshKeyClock: relay,
        traceInputKey: request.action === "key-down" || request.action === "key-up",
        traceMouse: true,
        ...request,
      });
      const frame = await read<Frame>(prefix + "-receive", 60_000);
      nativeBounds = frame.bounds;
      const layoutEvents = [...nodes].flatMap(([tag, node]) => {
        const layout = frame.layouts[tag];
        if (
          !node.props?.onLayout ||
          !layout ||
          layouts[tag]?.every((value, i) => value === layout[i])
        ) {
          return [];
        }
        const [x, y, width, height] = layout;
        return [{ node, type: "topLayout", payload: { layout: { x, y, width, height } } }];
      });
      layouts = frame.layouts;
      await fabric.dispatchBatch([
        ...layoutEvents,
        ...frame.events.flatMap(({ tag, type, payload, projectedInitialText }) => {
          if (projectedInitialText) return [];
          const node = nodes.get(tag) ?? previous.get(tag);
          return node ? [{ node, type, payload }] : [];
        }),
      ]);
      await React.act(async () => jest.advanceTimersByTimeAsync(17));
      trace.push({
        label,
        request,
        frame,
        activeOption: activeOption(frame),
        changes: [...changes],
        gammaLeaves: [...gammaLeaves],
      });
      return frame;
    }

    async function settle(label: string, probePoint?: Point) {
      await packet(label + " frame", { probePoint });
      return packet(label + " settled", { probePoint });
    }

    async function pressKey(key: string) {
      const down = await packet(key + " down", { action: "key-down", key });
      const up = await packet(key + " up", { action: "key-up", key });
      return { down, up };
    }

    function hover(label: string, point: Point) {
      return packet(label, { action: "mouse-hover-point", point });
    }

    try {
      const initial = await packet("closed");
      const trigger = find("trigger")!.tag;
      const outside = find("outside")!.tag;
      const pressed = await packet("trigger mouse down", { action: "mouse-down", target: trigger });
      const released = await packet("trigger mouse up", { action: "mouse-up" });
      const opened = await settle("mouse opened");
      const editor = find("editor")!.tag;
      const openedEditor = opened.nodes.find(({ tag }) => tag === editor)!;
      expect(pressed.hit).toBe(trigger);
      expect(released.hit).toBe(trigger);
      expect(pressed.events).toContainEqual(
        expect.objectContaining({
          tag: trigger,
          type: "topPointerDown",
          payload: expect.objectContaining({ pointerType: "mouse", button: 0 }),
        }),
      );
      expect(opened.focus).toBe(editor);
      expect(openedEditor).toMatchObject({ focused: true, viewClass: "ReactEditText" });
      expect(opened.genericKeys).toBe(genericKeys);
      expect(activeOption(opened)).toBeUndefined();

      if (relay) {
        const refocused = await packet("focus the open trigger", {
          action: "focus-from-touch",
          target: trigger,
        });
        expect(refocused.focus).toBe(trigger);
        expect(refocused.popupVisible).toBe(true);
        expect(editorActiveDescendant()).toBeFalsy();
        const arrow = variant === "relay-arrow";
        const input = await pressKey(arrow ? "ArrowDown" : "b");
        expect(input.down.inputKey).toMatchObject({
          action: 0,
          keyCode: arrow ? 20 : 30,
          source: 257,
        });
        expect(input.up.inputKey).toMatchObject({
          action: 1,
          keyCode: arrow ? 20 : 30,
          source: 257,
        });
        expect(input.down.inputKey?.downTime).toEqual(expect.any(Number));
        expect(input.up.inputKey?.downTime).toBe(input.down.inputKey?.downTime);
        expect(input.down.events).toContainEqual(
          expect.objectContaining({
            type: genericKeys ? "topKeyDown" : "topHardwareKey",
            payload: expect.objectContaining({ key: arrow ? "ArrowDown" : "b" }),
          }),
        );
        const result = await settle("editor after trigger key");
        expect(result.focus).toBe(editor);
        expect(result.nodes.find(({ tag }) => tag === editor)?.identity).toBe(
          openedEditor.identity,
        );
        expect(result.popupVisible).toBe(true);
        if (arrow) {
          expect(activeOption(result)).toBe("Alpha");
          expect(editorActiveDescendant()).toBe(find("Alpha")!.props?.nativeID);
          expect(result.text).toBe("");
        } else {
          expect(result.text).toBe("b");
          expect(input.up.events).toContainEqual(
            expect.objectContaining({
              tag: editor,
              type: "topChange",
              payload: expect.objectContaining({ text: "b" }),
            }),
          );
          expect(options.filter((name) => find(name))).toEqual(["Beta"]);
          expect(result.nodes.find(({ tag }) => tag === find("Beta")!.tag)?.shown).toBe(true);
        }
        expect(changes).toEqual(arrow ? [] : ["b"]);
        expect(opens).toEqual([true]);
        expect(clicks).toEqual([]);
        return;
      }
      if (variant !== "199") {
        expect(editorActiveDescendant()).toBeFalsy();
        const withText = variant === "space-type";
        const activates = variant === "space-activate";
        if (withText) {
          await pressKey("a");
          await pressKey("l");
          expect((await settle("typed al")).text).toBe("al");
        }
        if (withText || activates) {
          await pressKey("ArrowDown");
          const highlighted = await settle("Alpha highlighted");
          expect(activeOption(highlighted)).toBe("Alpha");
          const alphaId = find("Alpha")?.props?.nativeID;
          expect(alphaId).toEqual(expect.any(String));
          expect(editorActiveDescendant()).toBe(alphaId);
          expect(highlighted.focus).toBe(editor);
        }
        const space = await pressKey(" ");
        expect(space.down.inputKey).toMatchObject({ action: 0, keyCode: 62, source: 257 });
        expect(space.up.inputKey).toMatchObject({ action: 1, keyCode: 62, source: 257 });
        if (withText) {
          expect(space.down.events).toContainEqual(
            expect.objectContaining({
              tag: editor,
              type: "topChange",
              payload: expect.objectContaining({ text: "al " }),
            }),
          );
        } else {
          expect(space.down.events).toContainEqual(
            expect.objectContaining({
              type: "topHardwareKey",
              payload: expect.objectContaining({ key: " " }),
            }),
          );
        }
        const result = await settle("after Space");
        expect(clicks).toEqual(activates ? ["Alpha"] : []);
        expect(opens).toEqual(activates ? [true, false] : [true]);
        expect(result.popupVisible).toBe(!activates);
        expect(changes).toEqual(withText ? ["a", "al", "al "] : []);
        if (activates) {
          expect(space.down.text).toBe("");
        } else {
          expect(result.focus).toBe(editor);
          expect(result.text).toBe(withText ? "al " : "");
          expect(result.nodes.find(({ tag }) => tag === editor)?.identity).toBe(
            openedEditor.identity,
          );
        }
        return;
      }

      const a = await pressKey("a");
      const first = await settle("filtered a");
      const [alpha, beta, gamma] = options.map((name) => find(name)!);
      const gammaId = gamma.props?.nativeID;
      expect(gammaId).toEqual(expect.any(String));
      expect(first.focus).toBe(editor);
      expect(first.text).toBe("a");
      expect(activeOption(first)).toBe("Alpha");
      expect(a.down.inputKey).toMatchObject({ keyCode: 29, action: 0, source: 257 });
      expect(a.up.inputKey).toMatchObject({ keyCode: 29, action: 1, source: 257 });
      expect(
        first.nodes.filter(
          ({ shown, tag }) => shown && [alpha.tag, beta.tag, gamma.tag].includes(tag),
        ),
      ).toHaveLength(3);
      expect(first.bounds[alpha.tag][1]).toBeLessThan(first.bounds[beta.tag][1]);
      expect(first.bounds[beta.tag][1]).toBeLessThan(first.bounds[gamma.tag][1]);
      const restingPoint = center(first.bounds[gamma.tag]);
      const hovered = await hover("mouse over Gamma", restingPoint);
      expect(hovered.hit).toBe(gamma.tag);
      expect(hovered.events).toContainEqual(
        expect.objectContaining({ tag: gamma.tag, type: "topPointerMove" }),
      );
      expect(activeOption(await settle("Gamma highlighted"))).toBe("Gamma");
      expect(gammaLeaves).toEqual([]);

      const m = await pressKey("m");
      const layout = await packet("layout only after am frame", { probePoint: restingPoint });
      const reflow = await packet("layout only after am settled", { probePoint: restingPoint });
      expect(m.down.inputKey).toMatchObject({ keyCode: 41, action: 0, source: 257 });
      expect(m.up.inputKey).toMatchObject({ keyCode: 41, action: 1, source: 257 });
      expect(reflow.focus).toBe(editor);
      expect(reflow.text).toBe("am");
      expect(find("Alpha")).toBeUndefined();
      expect(find("Beta")).toBeUndefined();
      expect(reflow.bounds[alpha.tag]).toBeUndefined();
      expect(reflow.bounds[beta.tag]).toBeUndefined();
      expect(find("Gamma")!.tag).toBe(gamma.tag);
      expect(find("Gamma")!.props?.nativeID).toBe(gammaId);
      const oldGamma = first.nodes.find(({ tag }) => tag === gamma.tag)!;
      const newGamma = reflow.nodes.find(({ tag }) => tag === gamma.tag)!;
      expect(newGamma).toMatchObject({ identity: oldGamma.identity, shown: true });
      expect(reflow.bounds[gamma.tag][1]).toBe(first.bounds[alpha.tag][1]);
      expect(reflow.bounds[gamma.tag][1]).toBe(reflow.bounds[find("list")!.tag][1]);
      expect(reflow.probeHit).not.toBe(gamma.tag);
      for (const frame of [m.up, layout, reflow]) {
        expect(frame.hoverInput).toBeUndefined();
        expect(frame.layoutEvents.filter(({ type }) => type === "topPointerLeave")).toEqual([]);
      }
      expect(gammaLeaves).toEqual([]);
      expect(activeOption(reflow)).toBe("Gamma");

      const sampled = await hover("same-point hover sample", restingPoint);
      expect(sampled.hoverInput).toMatchObject({
        point: restingPoint,
        action: 7,
        source: 8194,
        tool: 3,
        buttons: 0,
      });
      expect(sampled.hit).toBe(reflow.probeHit);
      expect(sampled.events).toContainEqual(
        expect.objectContaining({
          tag: gamma.tag,
          type: "topPointerLeave",
          payload: expect.objectContaining({ pointerType: "mouse", button: -1, buttons: 0 }),
        }),
      );
      expect(sampled.events.filter(({ type }) => type === "topPointerMove")).toEqual([]);
      const kept = await settle("same-point hover leave settled", restingPoint);
      expect(gammaLeaves).toEqual([{ pointerType: "mouse", point: restingPoint }]);
      expect(kept.focus).toBe(editor);
      expect(kept.nodes.find(({ tag }) => tag === editor)).toMatchObject({
        identity: openedEditor.identity,
        focused: true,
        text: "am",
        stateDescription: "Gamma",
      });

      const newPoint = center(reflow.bounds[gamma.tag]);
      expect(newPoint).not.toEqual(restingPoint);
      const reentered = await hover("mouse moves to Gamma's new row", newPoint);
      expect(reentered.hit).toBe(gamma.tag);
      expect(reentered.events).toContainEqual(
        expect.objectContaining({ tag: gamma.tag, type: "topPointerMove" }),
      );
      const outsidePoint = center(initial.bounds[outside]);
      expect(outsidePoint).not.toEqual(newPoint);
      const moved = await hover("mouse moves away from Gamma", outsidePoint);
      expect(moved.hit).toBe(outside);
      expect(moved.events).toContainEqual(
        expect.objectContaining({ tag: gamma.tag, type: "topPointerLeave" }),
      );
      const cleared = await settle("real movement leave settled");
      expect(gammaLeaves).toEqual([
        { pointerType: "mouse", point: restingPoint },
        { pointerType: "mouse", point: outsidePoint },
      ]);
      expect(cleared.focus).toBe(editor);
      expect(cleared.popupVisible).toBe(true);
      expect(cleared.nodes.find(({ tag }) => tag === editor)?.stateDescription).toBeUndefined();
      expect(changes).toEqual(["a", "am"]);
      expect(opens).toEqual([true]);
      expect(clicks).toEqual([]);
    } finally {
      write(id + "-trace", trace);
      write(id + "-" + index + "-send", { action: "done" });
    }
  },
);
