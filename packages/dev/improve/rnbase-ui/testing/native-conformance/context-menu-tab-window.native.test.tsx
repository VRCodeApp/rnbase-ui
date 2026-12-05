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
type NativeEvent = { tag: number; type: string; payload: Record<string, unknown> };
type Reading = {
  bounds: Record<number, Rect>;
  shown: number[];
  focusBeforeCommit: number;
  focusBeforeInput: number;
  focus: number;
  focusClass: string;
  focusTestID: string;
  focusAccessibility: string;
  focusIdentity: number;
  focusChanges: [number, number][];
  touchMode: boolean;
  genericKeys: boolean;
  hit: number;
  windowFocus: boolean;
  events: NativeEvent[];
};
type Action =
  | { name: "settle" }
  | { name: "focus-editor"; tag: number }
  | { name: "key-down" | "key-up"; backward: boolean }
  | { name: "mouse-down" | "mouse-up"; point: [number, number] };

const originals = [
  {
    id: "backward",
    title: "returns focus to the focused surface when closing with Shift+Tab",
    backward: true,
  },
  {
    id: "forward",
    title: "returns focus to the focused surface when closing with Tab",
    backward: false,
  },
] as const;
const controls = [
  {
    id: "editor-origin",
    title: "returns to the editor that was focused before the mouse press",
    backward: false,
  },
  { id: "disabled-origin", title: "closes without focusing a disabled origin", backward: true },
  { id: "removed-origin", title: "closes without focusing a disconnected origin", backward: false },
  { id: "close-veto", title: "lets the consumer veto the Tab close", backward: true },
  { id: "key-veto", title: "lets the popup key handler prevent the Tab close", backward: false },
  {
    id: "explicit-focus",
    title: "honors explicit finalFocus and reports a keyboard close",
    backward: false,
  },
  { id: "no-final-focus", title: "honors finalFocus false", backward: true },
  { id: "caller-focus", title: "preserves the focus chosen by onOpenChange", backward: true },
  { id: "nested-dialog", title: "gives a nested Dialog ownership of Tab", backward: false },
  {
    id: "retained-popup",
    title: "records a fresh focus origin when a kept-mounted popup reopens",
    backward: false,
  },
] as const;
type Scenario = (typeof originals | typeof controls)[number];
const scenarios =
  process.env.RNBASE_CONTEXT_MENU_TAB_ORIGINALS_ONLY === "1"
    ? originals
    : [...originals, ...controls];
const exchange = process.env.RNBASE_CONTEXT_MENU_TAB_EXCHANGE!;
const surface = 1;
const wallClock = Date.now;
let bounds: Reading["bounds"] = {};
const fabric = createPopupWindowHarness({
  getBoundingClientRect: (node) => bounds[node.tag] ?? [0, 0, 0, 0],
});
const { Pressable, Text, TextInput, View } =
  require("react-native") as typeof import("react-native");
const { ContextMenu } =
  require("@rnbase-ui/react/context-menu") as typeof import("@rnbase-ui/react/context-menu");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
type OnOpenChange = NonNullable<React.ComponentProps<typeof ContextMenu.Root>["onOpenChange"]>;

function Fixture({
  onOpenChange,
  scenario,
  surfaceState,
  dialogOpen,
  afterEditor,
  finalFocusType,
}: {
  onOpenChange: OnOpenChange;
  scenario: Scenario["id"];
  surfaceState: "present" | "disabled" | "removed";
  dialogOpen: boolean;
  afterEditor: React.RefObject<React.ComponentRef<typeof TextInput> | null>;
  finalFocusType: (type: string) => void;
}) {
  const dialogEditor = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  return (
    <View testID="surface">
      <PortalHost>
        <TextInput testID="before" defaultValue="Before" />
        <ContextMenu.Root onOpenChange={onOpenChange}>
          {surfaceState !== "removed" && (
            <ContextMenu.Trigger
              testID="trigger"
              disabled={surfaceState === "disabled"}
              render={<Pressable accessibilityRole="button" />}
            >
              <Text>Surface</Text>
            </ContextMenu.Trigger>
          )}
          <ContextMenu.Portal keepMounted={scenario === "retained-popup"}>
            <ContextMenu.Positioner style={{ width: 120, height: 40 }} testID="positioner">
              <ContextMenu.Popup
                testID="context-popup"
                finalFocus={
                  scenario === "no-final-focus"
                    ? false
                    : scenario === "explicit-focus"
                      ? (type) => {
                          finalFocusType(type);
                          return afterEditor.current;
                        }
                      : undefined
                }
                onKeyDown={scenario === "key-veto" ? (event) => event.preventDefault() : undefined}
              >
                <ContextMenu.Item testID="item">Item</ContextMenu.Item>
                {dialogOpen && (
                  <Dialog.Root defaultOpen>
                    <Dialog.Portal>
                      <Dialog.Popup testID="nested-dialog" initialFocus={dialogEditor}>
                        <TextInput ref={dialogEditor} testID="dialog-first" defaultValue="First" />
                        <TextInput testID="dialog-second" defaultValue="Second" />
                      </Dialog.Popup>
                    </Dialog.Portal>
                  </Dialog.Root>
                )}
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>
        <TextInput ref={afterEditor} testID="after" defaultValue="After" />
      </PortalHost>
    </View>
  );
}

function write(name: string, value: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read(name: string, timeout = 120_000): Promise<Reading> {
  const path = join(exchange, name + ".json");
  const deadline = wallClock() + timeout;
  while (!existsSync(path) && wallClock() < deadline) await wait(10);
  if (!existsSync(path)) throw new Error(`Android did not send ${name}`);
  return JSON.parse(readFileSync(path, "utf8")) as Reading;
}

const find = (id: string) => fabric.find(surface, id);
function omitUnstagedRoleResources(tree: ReturnType<typeof projectPopupWindow>) {
  delete tree.props.accessibilityRole;
  delete tree.props.role;
  tree.children.forEach(omitUnstagedRoleResources);
}

const tag = (id: string) => {
  const node = find(id);
  if (!node) throw new Error(`Missing Fabric host ${id}`);
  return node.tag;
};

beforeAll(async () => {
  write("scenarios", { ids: scenarios.map(({ id }) => id) });
  await read("android-ready", 240_000);
}, 250_000);

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  bounds = {};
  jest.useRealTimers();
});

describe("<ContextMenu.Root />", () => {
  for (const { id, title, backward } of scenarios) {
    it(
      title,
      async () => {
        jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
        const changes: { open: boolean; reason: string; event: unknown }[] = [];
        const focusTypes: string[] = [];
        const afterEditor = React.createRef<React.ComponentRef<typeof TextInput>>();
        const trace: unknown[] = [];
        const onOpenChange: OnOpenChange = (open, details) => {
          changes.push({ open, reason: details.reason, event: details.event });
          if (!open && id === "close-veto") details.cancel();
          if (!open && id === "caller-focus") afterEditor.current?.focus();
        };
        async function mount(
          surfaceState: "present" | "disabled" | "removed" = "present",
          dialogOpen = false,
        ) {
          await React.act(async () =>
            fabric.renderer.render(
              <Fixture
                onOpenChange={onOpenChange}
                scenario={id}
                surfaceState={surfaceState}
                dialogOpen={dialogOpen}
                afterEditor={afterEditor}
                finalFocusType={(type) => focusTypes.push(type)}
              />,
              surface,
              null,
              true,
            ),
          );
        }
        let step = 0;

        async function request(action: Action) {
          const nodes = new Map<number, PopupWindowNode>();
          const tree = projectPopupWindow(find("surface")!, nodes, [
            "height",
            "width",
            "top",
            "left",
            "position",
          ]);
          omitUnstagedRoleResources(tree);
          const prefix = `${id}-${step++}`;
          const commands = takePopupFocusCommands(fabric);
          write(prefix + "-send", { action, tree, commands });
          const reading = await read(prefix + "-receive");
          bounds = reading.bounds;
          await fabric.dispatchBatch(
            reading.events.flatMap(({ tag, type, payload }) => {
              const node = nodes.get(tag);
              return node ? [{ node, type, payload }] : [];
            }),
          );
          trace.push({
            action,
            reading,
            commands,
            popup: find("context-popup")?.tag,
            changes: changes.slice(),
          });
          expect(reading.windowFocus).toBe(true);
          return reading;
        }

        async function key(backward: boolean) {
          const down = await request({ name: "key-down", backward });
          const up = await request({ name: "key-up", backward });
          return { down, up };
        }

        async function frames(count: number) {
          let reading!: Reading;
          for (let frame = 0; frame < count; frame++) {
            await React.act(async () => jest.advanceTimersByTime(20));
            reading = await request({ name: "settle" });
          }
          return reading;
        }

        try {
          await mount();
          const before = tag("before");
          const after = tag("after");
          const trigger = tag("trigger");
          const precedingEditor = await request({ name: "focus-editor", tag: before });
          expect(precedingEditor).toMatchObject({
            focus: before,
            focusClass: "ReactEditText",
          });
          const entry = await key(false);
          expect(entry.down).toMatchObject({ focusBeforeInput: before, focus: trigger });
          expect(entry.up).toMatchObject({ focus: trigger, focusClass: "ReactViewGroup" });
          const identity = entry.up.focusIdentity;
          expect((await key(false)).up).toMatchObject({
            focus: after,
            focusClass: "ReactEditText",
          });
          expect((await key(true)).up).toMatchObject({ focus: trigger, focusIdentity: identity });
          expect((await key(true)).up).toMatchObject({
            focus: before,
            focusClass: "ReactEditText",
          });
          expect((await key(false)).up).toMatchObject({ focus: trigger, focusIdentity: identity });
          const original = id === "editor-origin" ? (await key(false)).up : entry.up;
          expect(original.focus).toBe(id === "editor-origin" ? after : trigger);
          const [x, y, width, height] = bounds[trigger];
          const point: [number, number] = [x + width / 2, y + height / 2];
          const opening = await request({ name: "mouse-down", point });
          expect(opening).toMatchObject({ focusBeforeInput: original.focus, hit: trigger });
          expect(opening.events).toContainEqual(
            expect.objectContaining({
              tag: trigger,
              type: "topPointerDown",
              payload: expect.objectContaining({ button: 2, buttons: 2, pointerType: "mouse" }),
            }),
          );
          await React.act(async () => jest.advanceTimersByTime(20));
          await request({ name: "mouse-up", point });
          const opened = await frames(4);
          const popup = tag("context-popup");
          expect(find("context-popup")?.name).toBe("RCTView");
          const committedNodes = new Map<number, PopupWindowNode>();
          projectPopupWindow(find("surface")!, committedNodes);
          const tabAnchors = Array.from(committedNodes.values())
            .filter((node) => node.name === "RnbaseHardwareKeyScope")
            .flatMap(({ props }) =>
              props && "menuTabAnchor" in props ? [props.menuTabAnchor] : [],
            );
          expect(tabAnchors).toEqual([{ tag: popup, backwardOnly: false, contextMenu: true }]);
          expect(changes).toEqual([
            expect.objectContaining({ open: true, reason: "trigger-press" }),
          ]);
          expect(opened).toMatchObject({ focus: popup, focusClass: "ReactViewGroup" });
          if (id === "nested-dialog") {
            await mount("present", true);
            const inDialog = await frames(6);
            expect(inDialog.focus).toBe(tag("dialog-first"));
            expect((await key(false)).up.focus).toBe(tag("dialog-second"));
            expect((await key(true)).up.focus).toBe(tag("dialog-first"));
            expect(tag("context-popup")).toBe(popup);
            expect(changes).toHaveLength(1);
            return;
          }
          if (id === "disabled-origin" || id === "removed-origin") {
            await mount(id === "disabled-origin" ? "disabled" : "removed");
            const updated = await frames(2);
            expect(updated.focus).toBe(popup);
            if (id === "disabled-origin") {
              expect(find("trigger")?.props?.accessibilityState?.disabled).toBe(true);
            } else {
              expect(updated.bounds[trigger]).toBeUndefined();
            }
          }
          const closing = await key(backward);
          const closed = await frames(5);
          expect(closing.down).toMatchObject({ focusBeforeInput: popup, focus: popup });
          expect(closing.up).toMatchObject({ focusBeforeInput: popup, focus: popup });
          const tabEvents = [...closing.down.events, ...closing.up.events].filter(
            ({ type, payload }) => type === "topKeyDown" && payload.key === "Tab",
          );
          expect(tabEvents).toEqual([
            expect.objectContaining({
              tag: popup,
              payload: expect.objectContaining({
                key: "Tab",
                shiftKey: backward,
                target: popup,
                rnbaseContextMenuTab: popup,
              }),
            }),
          ]);
          if (id === "close-veto" || id === "key-veto") {
            expect(tag("context-popup")).toBe(popup);
            expect(closed.focus).toBe(popup);
            expect(changes).toHaveLength(id === "close-veto" ? 2 : 1);
            return;
          }
          if (id === "retained-popup") {
            expect(tag("context-popup")).toBe(popup);
            expect(closed.shown).not.toContain(popup);
          } else {
            expect(find("context-popup")).toBeUndefined();
            expect(closed.bounds[popup]).toBeUndefined();
          }
          expect(changes).toEqual([
            expect.objectContaining({ open: true, reason: "trigger-press" }),
            expect.objectContaining({ open: false, reason: "focus-out" }),
          ]);
          if (id === "explicit-focus" || id === "caller-focus") {
            expect(closed).toMatchObject({ focus: after, focusClass: "ReactEditText" });
            if (id === "explicit-focus") expect(focusTypes).toEqual(["keyboard"]);
            return;
          }
          if (id === "disabled-origin" || id === "removed-origin" || id === "no-final-focus") {
            expect(closed.focus).not.toBe(trigger);
            return;
          }
          expect(closed).toMatchObject({
            focus: original.focus,
            focusIdentity: original.focusIdentity,
          });
          if (id === "editor-origin") return;
          if (id === "retained-popup") {
            const editor = (await key(false)).up;
            expect(editor.focus).toBe(after);
            expect(await request({ name: "mouse-down", point })).toMatchObject({
              focusBeforeInput: after,
              hit: trigger,
            });
            await React.act(async () => jest.advanceTimersByTime(20));
            await request({ name: "mouse-up", point });
            expect(await frames(4)).toMatchObject({
              focus: popup,
              focusIdentity: opened.focusIdentity,
            });
            await key(true);
            const secondClose = await frames(5);
            expect(secondClose).toMatchObject({
              focus: after,
              focusIdentity: editor.focusIdentity,
            });
            expect(secondClose.shown).not.toContain(popup);
            expect(changes.map(({ open, reason }) => [open, reason])).toEqual([
              [true, "trigger-press"],
              [false, "focus-out"],
              [true, "trigger-press"],
              [false, "focus-out"],
            ]);
            return;
          }

          expect((await key(false)).up).toMatchObject({
            focus: after,
            focusClass: "ReactEditText",
          });
          expect((await key(true)).up).toMatchObject({ focus: trigger, focusIdentity: identity });
          expect((await key(true)).up).toMatchObject({
            focus: before,
            focusClass: "ReactEditText",
          });
        } finally {
          write(`${id}-${step}-send`, { action: { name: "done" } });
          write(`${id}-summary`, { title, trace, changes, focusTypes });
        }
      },
      150_000,
    );
  }
});
