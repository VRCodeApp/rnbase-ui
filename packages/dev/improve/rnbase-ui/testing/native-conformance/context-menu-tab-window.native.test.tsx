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
  | { name: "focus-editor" | "focus-popup-control"; tag: number }
  | { name: "key-down" | "key-up"; backward: boolean }
  | { name: "mouse-down" | "mouse-up"; point: [number, number] };

const originals = [
  { id: "backward", title: "returns focus to the focused surface when closing with Shift+Tab" },
  { id: "forward", title: "returns focus to the focused surface when closing with Tab" },
];
const wrongFocus = process.env.RNBASE_CONTEXT_MENU_TAB_WRONG_FOCUS === "1";
const assertOriginals = process.env.RNBASE_CONTEXT_MENU_TAB_ASSERT_ORIGINALS === "1";
const scenarios = [
  ...originals.map((test) => ({ ...test, backward: test.id === "backward", focusPopup: false })),
  ...originals.map((test) => ({
    id: `focused-${test.id}`,
    title: `audits ${test.id === "backward" ? "Shift+Tab" : "Tab"} after Android focuses the popup directly`,
    backward: test.id === "backward",
    focusPopup: true,
  })),
];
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
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
type OnOpenChange = NonNullable<React.ComponentProps<typeof ContextMenu.Root>["onOpenChange"]>;

function Fixture({
  onOpenChange,
  focusNeighborOnClose,
}: {
  onOpenChange: OnOpenChange;
  focusNeighborOnClose: boolean;
}) {
  const afterEditor = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  return (
    <View testID="surface">
      <PortalHost>
        <TextInput testID="before" defaultValue="Before" />
        <ContextMenu.Root onOpenChange={onOpenChange}>
          <ContextMenu.Trigger testID="trigger" render={<Pressable accessibilityRole="button" />}>
            <Text>Surface</Text>
          </ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner style={{ width: 120, height: 40 }} testID="positioner">
              <ContextMenu.Popup
                testID="context-popup"
                finalFocus={focusNeighborOnClose ? () => afterEditor.current : undefined}
              >
                <ContextMenu.Item testID="item">Item</ContextMenu.Item>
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
  for (const { id, title, backward, focusPopup } of scenarios) {
    it(
      title,
      async () => {
        jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
        const changes: { open: boolean; reason: string; event: unknown }[] = [];
        const trace: unknown[] = [];
        const onOpenChange: OnOpenChange = (open, { reason, event }) => {
          changes.push({ open, reason, event });
        };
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
          await React.act(async () =>
            fabric.renderer.render(
              <Fixture
                onOpenChange={onOpenChange}
                focusNeighborOnClose={wrongFocus && focusPopup}
              />,
              surface,
              null,
              true,
            ),
          );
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
          const [x, y, width, height] = bounds[trigger];
          const point: [number, number] = [x + width / 2, y + height / 2];
          const opening = await request({ name: "mouse-down", point });
          expect(opening).toMatchObject({ focusBeforeInput: trigger, hit: trigger });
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
          expect(changes).toEqual([
            expect.objectContaining({ open: true, reason: "trigger-press" }),
          ]);

          const focused = focusPopup
            ? await request({ name: "focus-popup-control", tag: popup })
            : opened;
          const closing = await key(backward);
          const closed = await frames(5);

          if (!focusPopup && !assertOriginals) {
            expect(opened).toMatchObject({ focus: -1, touchMode: true });
            expect(closing.down).toMatchObject({ focusBeforeInput: -1, focus: before });
            expect(closing.down.events.filter(({ type }) => type === "topKeyDown")).toEqual([]);
            for (const reading of [closing.up, closed]) {
              expect(reading).toMatchObject({
                focus: before,
                focusClass: "ReactEditText",
                focusIdentity: precedingEditor.focusIdentity,
              });
            }
            expect(tag("context-popup")).toBe(popup);
            expect(closed.bounds[popup]).toBeDefined();
            expect(changes).toHaveLength(1);
            return;
          }

          expect(focused).toMatchObject({ focus: popup, focusClass: "ReactViewGroup" });
          expect(closing.down.focusBeforeInput).toBe(popup);
          if (focusPopup) {
            expect(closing.down).toMatchObject(
              backward
                ? {
                    focusClass: "ReactViewGroup",
                    focusTestID: "",
                    focusAccessibility: "no-hide-descendants",
                  }
                : { focusClass: "ReactViewGroup", focusTestID: "item" },
            );
            if (!closing.down.genericKeys) {
              expect(closing.down.events.filter(({ type }) => type === "topKeyDown")).toEqual([]);
              expect(closing.up.focus).toBe(closing.down.focus);
              expect(closed.focus).toBe(closing.down.focus);
              expect(tag("context-popup")).toBe(popup);
              expect(changes).toHaveLength(1);
              return;
            }

            expect(closing.down.events).toContainEqual(
              expect.objectContaining({
                tag: popup,
                type: "topKeyDown",
                payload: expect.objectContaining({ key: "Tab", shiftKey: backward, target: popup }),
              }),
            );
            expect(changes).toEqual([
              expect.objectContaining({ open: true, reason: "trigger-press" }),
              expect.objectContaining({
                open: false,
                reason: "focus-out",
                event: expect.objectContaining({ key: "Tab", shiftKey: backward, target: popup }),
              }),
            ]);
          }

          expect(find("context-popup")).toBeUndefined();
          expect(closed.bounds[popup]).toBeUndefined();
          expect(closed).toMatchObject({ focus: trigger, focusIdentity: identity });
          if (focusPopup) {
            expect(closing.up).toMatchObject({ focus: trigger, focusIdentity: identity });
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
          write(`${id}-summary`, { title, trace, changes });
        }
      },
      150_000,
    );
  }
});
