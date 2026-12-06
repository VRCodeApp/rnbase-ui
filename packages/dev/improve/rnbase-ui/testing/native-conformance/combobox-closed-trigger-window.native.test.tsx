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

const bounds = new Map<number, [number, number, number, number]>();
const fabric = createPopupWindowHarness({
  getBoundingClientRect: ({ tag }) => bounds.get(tag) ?? [0, 0, 0, 0],
});
const { Pressable, Text, View } = require("react-native") as typeof import("react-native");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { ComboboxRestorationProbe, SparseComboboxRegistry } =
  require("#combobox-restoration-probe") as typeof import("#combobox-restoration-probe");

const exchange = process.env.RNBASE_COMBOBOX_CLOSED_TRIGGER_EXCHANGE!;
const generic = process.env.RNBASE_COMBOBOX_CLOSED_TRIGGER_GENERIC_KEYS !== "false";
const cases = [
  { id: "202-sparse", expected: null },
  { id: "202-registered", expected: "apple" },
  { id: "early-mouse-escape", keepMounted: false, expected: "apricot" },
  { id: "early-veto", keepMounted: false, expected: "apricot" },
  { id: "early-escape", keepMounted: false, expected: "apricot" },
  { id: "1058-false", keepMounted: false, expected: "apricot" },
  { id: "1058-true", keepMounted: true, expected: "apricot" },
  { id: "1100", reordered: ["apricot", "apple", "banana"], expected: "apricot" },
  { id: "reorder-three-matches", reordered: ["apricot", "apple", "avocado"], expected: "avocado" },
  { id: "read-only", readOnly: true, expected: "apple" },
  { id: "outside", outside: true, expected: "apple" },
] as const;
const filter = new RegExp(process.env.RNBASE_COMBOBOX_CLOSED_TRIGGER_FILTER ?? ".");
const selected = cases.filter(({ id }) => filter.test(id));
const find = (id: string) => fabric.find(1, id);
const tag = (id: string) => find(id)?.tag;
const original = ["apple", "apricot", "banana"];

type Frame = {
  beforeInput: number;
  focus: number;
  focusIdentity?: number;
  genericKeys: boolean;
  hit: number;
  listVisible: boolean;
  popupVisible: boolean;
  inputKey?: { keyCode: number; action: number; source: number; unicode: number };
  nodes: {
    tag: number;
    bounds: [number, number, number, number];
    shown: boolean;
    focused: boolean;
    viewClass: string;
  }[];
  events: {
    tag: number;
    type: string;
    payload: { key?: string; focusedTag?: number; target?: number; pointerType?: string };
  }[];
};

function write(name: string, value: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read(name: string): Promise<Frame> {
  const path = join(exchange, name + ".json");
  const deadline = Date.now() + 120_000;
  while (!existsSync(path) && Date.now() < deadline) await wait(10);
  return JSON.parse(readFileSync(path, "utf8"));
}

function text(node: PopupWindowNode): string {
  return node.name === "RCTRawText" ? (node.props?.text ?? "") : node.children.map(text).join("");
}

beforeAll(() => write("scenarios", { ids: selected.map(({ id }) => "closed-trigger-" + id) }));
beforeEach(() =>
  jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] }),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(1));
  fabric.reset();
  bounds.clear();
  jest.useRealTimers();
});

it.each(selected)(
  "$id",
  async (scenario) => {
    const name = "closed-trigger-" + scenario.id;
    const sparse = scenario.id === "202-sparse" || scenario.id === "202-registered";
    const keyboardOpening = scenario.id === "early-escape" || scenario.id === "early-veto";
    const beforeFrame = keyboardOpening || scenario.id === "early-mouse-escape";
    let holdOpeningFrame = false;
    let preventKey = scenario.id === "early-veto";
    let vetoClose = preventKey;
    const initial =
      scenario.id === "reorder-three-matches" ? [...original.slice(0, 2), "avocado"] : original;
    const reordered: readonly string[] | undefined =
      "reordered" in scenario ? scenario.reordered : undefined;
    const opens: [boolean, string][] = [];
    const selections: [string | null, string][] = [];
    const trace: unknown[] = [];
    let state:
      | Parameters<NonNullable<React.ComponentProps<typeof ComboboxRestorationProbe>["report"]>>[0]
      | undefined;
    const report: NonNullable<React.ComponentProps<typeof ComboboxRestorationProbe>["report"]> = (
      next,
    ) => {
      state = next;
    };
    let reorderCalls = 0;
    let step = 0;
    let previous = new Map<number, PopupWindowNode>();

    function App() {
      const [order, setOrder] = React.useState<readonly string[]>(initial);
      return (
        <View testID="surface">
          <PortalHost>
            <Combobox.Root<string>
              defaultValue={sparse ? undefined : "apple"}
              readOnly={"readOnly" in scenario ? scenario.readOnly : undefined}
              onOpenChange={(value, details) => {
                opens.push([value, details.reason]);
                if (vetoClose && details.reason === "escape-key") details.cancel();
              }}
              onValueChange={(value, { reason }) => selections.push([value, reason])}
            >
              {sparse && (
                <SparseComboboxRegistry appleRegistered={scenario.id === "202-registered"} />
              )}
              <Combobox.Trigger
                testID="trigger"
                onKeyDown={
                  scenario.id === "early-veto"
                    ? (event) => {
                        if (preventKey && event.nativeEvent.key === "Escape")
                          event.preventDefault();
                      }
                    : undefined
                }
              >
                <Text>{sparse ? "Open" : <Combobox.Value />}</Text>
              </Combobox.Trigger>
              <ComboboxRestorationProbe report={report} />
              {!sparse && (
                <Combobox.Portal
                  {...("keepMounted" in scenario && { keepMounted: scenario.keepMounted })}
                >
                  <Combobox.Positioner>
                    <Combobox.Popup testID="popup">
                      <Combobox.List testID="list">
                        {order.map((value) => (
                          <Combobox.Item key={value} testID={value} value={value}>
                            <Text>{value}</Text>
                          </Combobox.Item>
                        ))}
                      </Combobox.List>
                    </Combobox.Popup>
                  </Combobox.Positioner>
                </Combobox.Portal>
              )}
            </Combobox.Root>
            {reordered && (
              <Pressable
                testID="reorder"
                onPress={() => {
                  reorderCalls++;
                  setOrder(reordered);
                }}
              >
                <Text>reorder</Text>
              </Pressable>
            )}
            {"outside" in scenario && <View testID="outside" focusable />}
          </PortalHost>
        </View>
      );
    }

    async function packet(
      label: string,
      action = "",
      fields: { target?: number; key?: string } = {},
    ) {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(find("surface")!, nodes);
      const commands = takePopupFocusCommands(fabric);
      const prefix = name + "-" + step++;
      write(prefix + "-send", {
        tree,
        action,
        commands,
        ...fields,
        list: tag("list"),
        popup: tag("popup"),
        inspect: ["trigger", "reorder", "outside", "popup", "list", ...initial].flatMap(
          (part) => tag(part) ?? [],
        ),
        traceInputKey: true,
      });
      const result = await read(prefix + "-receive");
      for (const node of result.nodes) bounds.set(node.tag, node.bounds);
      await fabric.dispatchBatch(
        result.events.flatMap(({ tag: target, type, payload }) => {
          const node = nodes.get(target) ?? previous.get(target);
          return node ? [{ node, type, payload }] : [];
        }),
      );
      previous = nodes;
      if (!holdOpeningFrame) await React.act(async () => jest.advanceTimersByTime(17));
      trace.push({
        label,
        commands,
        result,
        state,
        value: text(find("trigger")!),
        order: find("list")?.children.map(text),
        opens: [...opens],
        selections: [...selections],
        reorderCalls,
      });
      return result;
    }

    async function settle(label: string) {
      await packet(label);
      await packet(label);
      return packet(label);
    }

    async function click(id: string) {
      const target = tag(id);
      expect(target).toBeDefined();
      const down = await packet(id + " down", "mouse-down", { target });
      const up = await packet(id + " up", "mouse-up", { target });
      expect([down.hit, up.hit]).toEqual([target, target]);
      expect(down.events).toContainEqual(
        expect.objectContaining({
          tag: target,
          type: "topPointerDown",
          payload: expect.objectContaining({ pointerType: "mouse" }),
        }),
      );
      return settle(id + " committed");
    }

    async function press(key: "Enter" | "Escape" | "a") {
      const down = await packet(key + " down", "key-down", { key });
      const up = await packet(key + " up", "key-up");
      expect(down.inputKey).toMatchObject({
        action: 0,
        keyCode: { Enter: 66, Escape: 111, a: 29 }[key],
        source: 257,
      });
      expect(up.inputKey).toMatchObject({
        action: 1,
        keyCode: down.inputKey!.keyCode,
        source: 257,
      });
      return { down, up, settled: await settle(key + " committed") };
    }

    try {
      await React.act(async () => fabric.renderer.render(<App />, 1, null, true));
      const mounted = await settle("initial");
      expect(mounted.genericKeys).toBe(generic);
      expect(mounted.listVisible).toBe(false);
      const trigger = tag("trigger")!;
      if (sparse) {
        expect(state?.selectedValue).toBe(null);
        const focused = await packet("focus closed trigger", "focus", { target: trigger });
        expect(focused.focus).toBe(trigger);
        expect(focused.focusIdentity).toEqual(expect.any(Number));
        const key = await press("a");
        expect(key.down.beforeInput).toBe(trigger);
        expect(key.down.inputKey?.unicode).toBe(97);
        for (const [frame, type] of [
          [key.down, "topKeyDown"],
          [key.up, "topKeyUp"],
        ] as const) {
          expect(
            frame.events.filter((event) => event.type === type || event.type === "topHardwareKey"),
          ).toEqual([
            expect.objectContaining({
              tag: trigger,
              type,
              payload: expect.objectContaining({ key: "a", target: trigger }),
            }),
          ]);
        }
        expect(key.settled.focusIdentity).toBe(focused.focusIdentity);
        expect(key.settled.listVisible).toBe(false);
        expect(opens).toEqual([]);
        expect(state?.selectedValue).toBe(scenario.expected);
        expect(selections).toEqual(scenario.expected ? [["apple", "none"]] : []);
        return;
      }
      expect(text(find("trigger")!)).toBe("apple");

      if (beforeFrame) {
        await packet("focus trigger before opening", "focus", { target: trigger });
        holdOpeningFrame = true;
      }
      const opened = keyboardOpening ? (await press("Enter")).settled : await click("trigger");
      expect(opened.listVisible).toBe(true);
      expect(opened.popupVisible).toBe(true);
      expect(opened.focus).toBe(
        scenario.id === "early-mouse-escape" ? -1 : holdOpeningFrame ? trigger : tag("popup"),
      );
      expect(opens).toEqual([[true, "trigger-press"]]);

      if (scenario.id === "early-veto") {
        expect((await press("Escape")).settled.focus).toBe(trigger);
        expect(opens).toEqual([[true, "trigger-press"]]);
        preventKey = false;
        const vetoed = await press("Escape");
        expect(vetoed.settled.focus).toBe(trigger);
        expect(vetoed.settled.listVisible).toBe(true);
        expect(opens).toEqual([
          [true, "trigger-press"],
          [false, "escape-key"],
        ]);
        vetoClose = false;
      }
      const escaped = await press("Escape");
      if (holdOpeningFrame) expect(escaped.down.beforeInput).toBe(opened.focus);
      holdOpeningFrame = false;
      const closed = beforeFrame ? await settle("after Escape frames") : escaped.settled;
      expect(closed.listVisible).toBe(false);
      expect(closed.popupVisible).toBe(false);
      expect(closed.focus).toBe(trigger);
      expect(closed.focusIdentity).toBeDefined();
      expect(opens).toEqual([
        [true, "trigger-press"],
        ...(scenario.id === "early-veto" ? [[false, "escape-key"]] : []),
        [false, "escape-key"],
      ]);
      expect(state).toEqual({ activeIndex: null, selectedIndex: 0, selectedValue: "apple" });
      expect(selections).toEqual([]);

      let reorderedState: typeof state;
      if (reordered) {
        // The upstream reorder is fireEvent.click, which changes the order without
        // carrying Android's touch-mode or focus transition into the closed trigger.
        await fabric.dispatch(1, "reorder", "topClick");
        const changed = await settle("scripted reorder committed");
        expect(reorderCalls).toBe(1);
        expect(changed.listVisible).toBe(false);
        expect(changed.focus).toBe(trigger);
        expect(find("list")?.children.map(text)).toEqual(reordered);
        reorderedState = state;
      }
      if ("outside" in scenario) await packet("outside focus", "focus", { target: tag("outside") });
      const owner = "outside" in scenario ? tag("outside") : trigger;
      const printable = await press("a");
      expect(printable.down.beforeInput).toBe(owner);
      expect(printable.down.inputKey?.unicode).toBe(97);
      expect(printable.settled.focus).toBe(owner);
      expect(printable.settled.listVisible).toBe(false);
      expect(opens).toHaveLength(scenario.id === "early-veto" ? 3 : 2);
      expect(text(find("trigger")!)).toBe(scenario.expected);
      if (reordered) {
        expect(reorderedState).toEqual({
          activeIndex: null,
          selectedIndex: 1,
          selectedValue: "apple",
        });
      }
      expect(state).toEqual({
        activeIndex: null,
        selectedIndex: (reordered ?? initial).indexOf(scenario.expected),
        selectedValue: scenario.expected,
      });
      if (owner === trigger) expect(printable.settled.focusIdentity).toBe(closed.focusIdentity);
      const receivesKey = generic || scenario.expected !== "apple";
      for (const [frame, type] of [
        [printable.down, "topKeyDown"],
        [printable.up, "topKeyUp"],
      ] as const) {
        expect(
          frame.events.filter((event) => event.type === type || event.type === "topHardwareKey"),
        ).toEqual(
          receivesKey
            ? [
                expect.objectContaining({
                  type,
                  tag: owner,
                  payload: expect.objectContaining({ key: "a", target: owner }),
                }),
              ]
            : [],
        );
      }
      expect(selections).toEqual(
        scenario.expected === "apple" ? [] : [[scenario.expected, "none"]],
      );
    } finally {
      write(name + "-" + step + "-send", { action: "done" });
      write(name + "-observations", trace);
    }
  },
  165_000,
);
