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

const fabric = createPopupWindowHarness({ viewFocus: true });
const { View, Text, TextInput, Pressable } =
  require("react-native") as typeof import("react-native");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const exchange = process.env.RNBASE_COMBOBOX_CHIP_FOCUS_EXCHANGE!;
const genericKeys = process.env.RNBASE_COMBOBOX_CHIP_FOCUS_GENERIC_KEYS !== "false";
const legacyBridge = process.env.RNBASE_COMBOBOX_CHIP_FOCUS_LEGACY_BRIDGE === "1";
const surface = 1;
const cases = [
  { id: "243", title: "closes the popup when a chip receives focus" },
  {
    id: "arrow",
    title: "ArrowLeft moves from the open editor to the last chip and closes the popup",
  },
  { id: "cancel", title: "a canceled focus-out leaves the popup open and the chip focused" },
  { id: "custom", title: "a TextInput-rendered chip keeps its native public focus method" },
  { id: "215", title: "does not dismiss the popup when clicking a chip (outsidePress is blocked)" },
  { id: "276", title: "should handle keyboard navigation when enabled" },
  {
    id: "318",
    title: "returns focus to the input for activation, vertical navigation, and text entry",
  },
  { id: "450", title: "focuses the next chip after removing a chip rendered from the value" },
  { id: "tab", title: "Tab reaches the ordinary outside control without stopping on a chip" },
  {
    id: "legacy-default",
    title: "keeps the stock chip nonfocusable without the native chip registration capability",
  },
] as const;
type ID = (typeof cases)[number]["id"];
const filter = new RegExp(process.env.RNBASE_COMBOBOX_CHIP_FOCUS_FILTER ?? ".");
const selectedCases = cases.filter(
  ({ id }) =>
    filter.test(id) &&
    (legacyBridge
      ? ["legacy-default", "custom", "215", "tab"].includes(id)
      : id !== "legacy-default"),
);
const opensByDefault = ["243", "arrow", "cancel", "custom", "215", "legacy-default"];
type FocusHost = React.ComponentRef<typeof Combobox.Chip>;
type Observation =
  | { name: "open"; open: boolean; reason: string; event: unknown; canceled: boolean }
  | { name: "value"; values: string[]; reason: string; event: unknown }
  | { name: "chip-focus"; host: string; event: unknown };
type Frame = {
  beforeInput: number;
  focus: number;
  focusIdentity?: number;
  listVisible: boolean;
  selection: [number, number];
  hit: number;
  genericKeys: boolean;
  nodes: { tag: number; focusable: boolean; focused: boolean; viewClass: string }[];
  events: { tag: number; type: string; payload: { target?: number; key?: string } }[];
};

const find = (id: string) => fabric.find(surface, id);
const tag = (id: string) => find(id)?.tag;
const inspected = ["editor", "chips", "chip-apple", "chip-banana", "chip-cherry", "after"];
const chipNavigationKeys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Delete"];

function Fixture({
  id,
  report,
  chips,
}: {
  id: ID;
  report: (observation: Observation) => void;
  chips: Map<string, FocusHost>;
}) {
  const inChips = id === "arrow" || id === "450";
  const editor = <Combobox.Input testID="editor" showSoftInputOnFocus={false} />;
  return (
    <View testID="surface">
      <PortalHost>
        <Combobox.Root<string, true>
          multiple
          defaultOpen={opensByDefault.includes(id)}
          defaultValue={
            id === "318"
              ? ["apple"]
              : id === "276" || id === "450"
                ? ["apple", "banana", "cherry"]
                : ["apple", "banana"]
          }
          onOpenChange={(open, details) => {
            if (id === "cancel" && details.reason === "focus-out") details.cancel();
            report({
              name: "open",
              open,
              reason: details.reason,
              event: details.event,
              canceled: details.isCanceled,
            });
          }}
          onValueChange={(values, { reason, event }) =>
            report({ name: "value", values, reason, event })
          }
        >
          {!inChips && editor}
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup testID="popup">
                <Combobox.List testID="list">
                  <Combobox.Item value="a">
                    <Text>a</Text>
                  </Combobox.Item>
                  <Combobox.Item value="b">
                    <Text>b</Text>
                  </Combobox.Item>
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
          <Combobox.Chips testID="chips">
            <Combobox.Value>
              {(values: string[]) => (
                <>
                  {values.map((value) => (
                    <Combobox.Chip
                      key={value}
                      testID={`chip-${value}`}
                      render={
                        id === "custom" && value === "apple" ? (
                          <TextInput showSoftInputOnFocus={false} />
                        ) : undefined
                      }
                      ref={(host) => {
                        if (host) chips.set(value, host);
                        else chips.delete(value);
                      }}
                      onFocus={(event) =>
                        report({ name: "chip-focus", host: value, event: event.nativeEvent })
                      }
                    >
                      <Text>{value}</Text>
                    </Combobox.Chip>
                  ))}
                  {inChips && editor}
                </>
              )}
            </Combobox.Value>
          </Combobox.Chips>
        </Combobox.Root>
        <Pressable testID="after" onPress={() => {}}>
          <Text>After</Text>
        </Pressable>
      </PortalHost>
    </View>
  );
}

function write(file: string, value: unknown) {
  const path = join(exchange, file + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read(file: string): Promise<Frame> {
  const path = join(exchange, file + ".json");
  const deadline = Date.now() + 120_000;
  while (!existsSync(path) && Date.now() < deadline) await wait(10);
  return JSON.parse(readFileSync(path, "utf8"));
}

beforeAll(() => write("scenarios", { ids: selectedCases.map(({ id }) => `chip-focus-${id}`) }));
beforeEach(() =>
  jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] }),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  jest.useRealTimers();
});

it.each(selectedCases)(
  "$title",
  async ({ id }) => {
    const name = `chip-focus-${id}`;
    const trace: unknown[] = [];
    const calls: Observation[] = [];
    const chips = new Map<string, FocusHost>();
    let previous = new Map<number, PopupWindowNode>();
    let step = 0;

    async function packet(label: string, action = "", options: object = {}) {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(find("surface")!, nodes, ["height", "focusNonTabStop"]);
      const commands = takePopupFocusCommands(fabric, ["setTextAndSelection"]);
      const tags = Object.fromEntries(inspected.map((part) => [part, tag(part)]));
      const prefix = `${name}-${step++}`;
      write(prefix + "-send", {
        tree,
        commands,
        action,
        input: tag("editor"),
        popup: tag("popup"),
        list: tag("list"),
        inspect: Object.values(tags).filter((part) => part != null),
        traceChipFocus: true,
        ...options,
      });
      const result = await read(prefix + "-receive");
      for (const { tag: target, type, payload } of result.events) {
        const node = nodes.get(target) ?? previous.get(target);
        if (node) await fabric.dispatchNode(node, type, payload);
      }
      previous = nodes;
      trace.push({ label, commands, tags, result, calls: [...calls] });
      return result;
    }

    async function settle(label: string) {
      let result = await packet(label);
      for (let i = 0; i < 3; i++) {
        await React.act(async () => jest.advanceTimersByTime(17));
        result = await packet(`${label} frame ${i}`);
      }
      return result;
    }

    async function focusChip(value: string) {
      expect(chips.get(value)).toBeDefined();
      await React.act(async () => chips.get(value)!.focus());
      return settle(`public focus on ${value}`);
    }

    async function press(key: string, origin: string, inspectingKey = true) {
      const originTag = tag(origin);
      expect(originTag).toBeDefined();
      const down = await packet(`${key} down`, "key-down", { key });
      expect(down.beforeInput).toBe(originTag);
      const chipNavigation = origin.startsWith("chip-") && chipNavigationKeys.includes(key);
      if (chipNavigation) expect(down.focus).toBe(originTag);
      if (inspectingKey && (down.genericKeys || chipNavigation)) {
        expect(down.events.filter(({ type }) => type === "topKeyDown")).toEqual([
          expect.objectContaining({
            tag: originTag,
            payload: expect.objectContaining({ key, target: originTag }),
          }),
        ]);
      }
      await packet(`${key} up`, "key-up");
      return settle(key);
    }

    async function click(host: string) {
      const target = tag(host);
      expect(target).toBeDefined();
      const down = await packet(`${host} mouse down`, "mouse-down", { target });
      const up = await packet(`${host} mouse up`, "mouse-up");
      expect([down.hit, up.hit]).toEqual([target, target]);
      return settle(`${host} click`);
    }

    function expectFocus(result: Frame, host: string) {
      const target = tag(host);
      expect(target).toBeDefined();
      expect(result.focus).toBe(target);
      expect(result.nodes).toEqual(
        expect.arrayContaining([expect.objectContaining({ tag: target, focused: true })]),
      );
      expect(result.focusIdentity).toBeDefined();
    }

    try {
      await React.act(async () =>
        fabric.renderer.render(
          <Fixture id={id} report={(entry) => calls.push(entry)} chips={chips} />,
          surface,
          null,
          true,
        ),
      );
      const mounted = await settle("initial mount");
      expect(mounted.genericKeys).toBe(genericKeys);
      if (id === "243" || id === "legacy-default") {
        expect(mounted.nodes).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ tag: tag("chip-apple"), focusable: false, focused: false }),
          ]),
        );
      }
      if (opensByDefault.includes(id)) {
        expect(mounted.listVisible).toBe(true);
        const editor = await click("editor");
        expectFocus(editor, "editor");
        expect(editor.listVisible).toBe(true);
        calls.length = 0;
        if (id === "legacy-default") {
          const final = await focusChip("apple");
          expectFocus(final, "editor");
          expect(final.focusIdentity).toBe(editor.focusIdentity);
          expect(final.listVisible).toBe(true);
          expect(final.nodes).toContainEqual(
            expect.objectContaining({ tag: tag("chip-apple"), focusable: false, focused: false }),
          );
          expect(calls).toEqual([]);
        } else if (id === "215") {
          const final = await click("chip-apple");
          expectFocus(final, "editor");
          expect(final.focusIdentity).toBe(editor.focusIdentity);
          expect(final.listVisible).toBe(true);
          expect(calls.filter(({ name: callback }) => callback === "open")).toEqual([]);
        } else {
          const apple = id === "arrow" ? "banana" : "apple";
          if (id === "arrow") expect(editor.selection).toEqual([0, 0]);
          const final =
            id === "arrow" ? await press("ArrowLeft", "editor") : await focusChip(apple);
          expectFocus(final, `chip-${apple}`);
          expect(final.focusIdentity).not.toBe(editor.focusIdentity);
          expect(final.listVisible).toBe(id === "cancel");
          const focuses = calls.filter((call) => call.name === "chip-focus");
          const changes = calls.filter((call) => call.name === "open");
          expect(focuses).toEqual([
            expect.objectContaining({
              host: apple,
              event: expect.objectContaining({ target: tag(`chip-${apple}`) }),
            }),
          ]);
          expect(changes).toEqual([
            expect.objectContaining({
              open: false,
              reason: "focus-out",
              canceled: id === "cancel",
            }),
          ]);
          expect(changes[0]!.event).toBe(focuses[0]!.event);
          expect(calls.filter(({ name: callback }) => callback === "value")).toEqual([]);
          if (id === "custom") {
            expect(final.nodes).toEqual(
              expect.arrayContaining([
                expect.objectContaining({
                  tag: tag("chip-apple"),
                  viewClass: "ReactEditText",
                  focused: true,
                }),
              ]),
            );
          }
          if (id === "243") {
            const stockChip = tag("chip-apple");
            expect(final.nodes).toEqual(
              expect.arrayContaining([
                expect.objectContaining({
                  tag: stockChip,
                  viewClass: "ReactViewGroup",
                  focused: true,
                }),
              ]),
            );
            await packet("move focus off the chip", "focus", { target: tag("after") });
            const after = await settle("ordinary control focused");
            expectFocus(after, "after");
            expect(after.nodes).toEqual(
              expect.arrayContaining([
                expect.objectContaining({ tag: stockChip, focusable: false, focused: false }),
              ]),
            );
            expect(calls.filter(({ name: callback }) => callback === "open")).toHaveLength(1);
          }
        }
      } else if (id === "276") {
        expectFocus(await focusChip("apple"), "chip-apple");
        expectFocus(await press("ArrowRight", "chip-apple"), "chip-banana");
        expectFocus(await press("ArrowRight", "chip-banana"), "chip-cherry");
        expectFocus(await press("ArrowRight", "chip-cherry"), "editor");
        expectFocus(await focusChip("apple"), "chip-apple");
        expectFocus(await press("ArrowLeft", "chip-apple"), "editor");
      } else if (id === "318") {
        for (const key of genericKeys
          ? ["Enter", " ", "ArrowDown", "ArrowUp", "a"]
          : ["ArrowDown", "ArrowUp"]) {
          expectFocus(await focusChip("apple"), "chip-apple");
          calls.length = 0;
          const final = await press(key, "chip-apple");
          expectFocus(final, "editor");
          if (key === "ArrowDown" || key === "ArrowUp") {
            expect(final.listVisible).toBe(true);
            expect(calls.filter((call) => call.name === "open")).toEqual([
              expect.objectContaining({
                open: true,
                reason: "list-navigation",
                event: expect.objectContaining({ key, target: tag("chip-apple") }),
              }),
            ]);
            expect((await press("Escape", "editor", false)).listVisible).toBe(false);
          } else {
            expect(final.listVisible).toBe(false);
          }
        }
      } else if (id === "450") {
        const cherry = tag("chip-cherry");
        expectFocus(await focusChip("banana"), "chip-banana");
        expectFocus(await press("Delete", "chip-banana"), "chip-cherry");
        expect(tag("chip-cherry")).toBe(cherry);
        expect(find("chip-banana")).toBeUndefined();
        expect(calls.filter((call) => call.name === "value")).toEqual([
          expect.objectContaining({
            values: ["apple", "cherry"],
            reason: "none",
            event: expect.objectContaining({ key: "Delete" }),
          }),
        ]);
      } else {
        await packet("focus editor with closed popup", "focus", { target: tag("editor") });
        expectFocus(await settle("editor focused"), "editor");
        expectFocus(await press("Tab", "editor"), "chips");
        expectFocus(await press("Tab", "chips"), "after");
        expect(calls.filter(({ name: callback }) => callback === "chip-focus")).toEqual([]);
      }
    } finally {
      write(`${name}-${step}-send`, { action: "done" });
      write(`${name}-observations`, trace);
    }
  },
  165_000,
);
