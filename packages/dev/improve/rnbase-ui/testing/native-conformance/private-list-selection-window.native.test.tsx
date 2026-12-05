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

const exchange = process.env.RNBASE_PRIVATE_LIST_SELECTION_EXCHANGE!;
const stock = process.env.RNBASE_PRIVATE_LIST_SELECTION_STOCK_FLAGS === "1";
const fabric = createPopupWindowHarness({ viewFocus: !stock, imperativeEvents: !stock });
const { View } = require("react-native") as typeof import("react-native");
const { holdFrames } =
  require("#floating-focus-replay-fixture") as typeof import("#floating-focus-replay-fixture");
const { SelectionNavigationFixture } =
  require("#private-list-navigation-fixture") as typeof import("#private-list-navigation-fixture");
const surface = 1;
const find = (name: string) => fabric.find(surface, name)!;
const scenarios = [
  { id: "1398", title: "selectedIndex changing does not steal focus" },
  { id: "arrow", title: "moves real item focus on ArrowDown without changing selection" },
];

type Reading = {
  before: number;
  beforeCommands: number;
  focus: number;
  focusClass: string | null;
  focusIdentity: number;
  focusTimeline: [phase: string, from: number, to: number][];
  windowFocused: boolean;
  genericKeys: boolean;
  imperativeFocus: boolean;
  imperativeEvents: boolean;
  rejectedCommands: unknown[];
  events: { tag: number; type: string; payload: Record<string, unknown> }[];
  keyInput?: { keyCode: number; action: number };
};

function write(name: string, value: unknown) {
  const path = join(exchange, `${name}.json`);
  writeFileSync(`${path}.tmp`, JSON.stringify(value));
  renameSync(`${path}.tmp`, path);
}

async function read(name: string): Promise<Reading> {
  const path = join(exchange, `${name}.json`);
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    if (existsSync(path)) return JSON.parse(readFileSync(path, "utf8"));
    await wait(10);
  }
  throw new Error(`Android did not publish ${name}`);
}

beforeAll(() => write("scenarios", { ids: scenarios.map(({ id }) => id) }));
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.dispatchCommand.mockClear();
  fabric.reset();
});

describe("useListNavigation", () => {
  test.each(scenarios)("$title", async ({ id }) => {
    const frames = holdFrames();
    const navigation: { index: number | null; nativeEvent: unknown }[] = [];
    const trace: object[] = [];
    let step = 0;

    async function render(selectedOverride?: number, mounted = true) {
      await React.act(async () =>
        fabric.renderer.render(
          <View testID="surface" collapsable={false}>
            <SelectionNavigationFixture
              mounted={mounted}
              selectedOverride={selectedOverride}
              onNavigate={(index, event) =>
                navigation.push({ index, nativeEvent: event?.nativeEvent })
              }
            />
          </View>,
          surface,
          null,
          true,
        ),
      );
    }

    async function packet(label: string, action?: string, target?: number, key?: string) {
      const name = `${id}-${step++}`;
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(find("surface"), nodes);
      const commands = takePopupFocusCommands(fabric);
      write(`${name}-send`, { tree, commands, action, target, key });
      const receipt = await read(`${name}-receive`);
      await fabric.dispatchBatch(
        receipt.events.flatMap(({ tag, type, payload }) => {
          const node = nodes.get(tag);
          return node ? [{ node, type, payload }] : [];
        }),
      );
      const state = {
        label,
        ...receipt,
        commands,
        indices: JSON.parse(String(fabric.find(surface, "indices")?.props?.nativeID ?? "null")),
        navigation: navigation.slice(),
      };
      trace.push(state);
      expect(state).toMatchObject({
        windowFocused: true,
        genericKeys: !stock,
        imperativeFocus: !stock,
        imperativeEvents: !stock,
        rejectedCommands: [],
      });
      return state;
    }

    write(`${id}-plan`, { initialFocusReplay: true, tracePopupFocus: true });
    try {
      await render(undefined, false);
      expect(await packet("mount the native focus scope")).toMatchObject({
        focus: -1,
        indices: null,
        commands: [],
      });
      await render();
      const reference = find("reference").tag;
      const popup = find("floating").tag;
      const initialItem = find("item-1").tag;
      const nextItem = find("item-2").tag;
      const initial = await packet("mount the already open list");
      expect(initial).toMatchObject({
        focus: initialItem,
        focusClass: "ReactViewGroup",
        indices: [1, null],
        navigation: [],
      });
      expect(initial.commands).toEqual([
        { tag: expect.any(Number), name: "focusPopupView", args: [initialItem] },
      ]);
      expect(find("item-1").props).toMatchObject({
        role: "option",
        accessibilityState: { selected: false },
      });
      await frames.next();
      expect(await packet("after initial focus settles")).toMatchObject({
        focus: initialItem,
        focusIdentity: initial.focusIdentity,
        indices: [1, null],
        commands: [],
      });

      if (id === "arrow") {
        const down = await packet("stock ArrowDown", "key-down", undefined, "ArrowDown");
        expect(down).toMatchObject({
          focus: initialItem,
          keyInput: { keyCode: 20, action: 0 },
          indices: [2, null],
          commands: [],
        });
        expect(down.navigation).toEqual([
          {
            index: 2,
            nativeEvent: expect.objectContaining({ key: "ArrowDown", focusedTag: initialItem }),
          },
        ]);
        expect(down.events).toEqual([
          expect.objectContaining({
            type: "topHardwareKey",
            payload: expect.objectContaining({ key: "ArrowDown", focusedTag: initialItem }),
          }),
        ]);
        const released = await packet("release ArrowDown and apply the focus request", "key-up");
        expect(released).toMatchObject({
          focus: nextItem,
          keyInput: { keyCode: 20, action: 1 },
          focusTimeline: [["commands", initialItem, nextItem]],
          indices: [2, null],
          commands: [{ tag: expect.any(Number), name: "focusMenuTarget", args: [nextItem] }],
        });
        expect(released.events.map(({ type, tag }) => [type, tag])).toEqual([
          ["topBlur", initialItem],
          ["topFocus", nextItem],
        ]);
        await frames.next();
        expect(await packet("after navigation settles")).toMatchObject({
          focus: nextItem,
          focusIdentity: released.focusIdentity,
          indices: [2, null],
          commands: [],
          navigation: down.navigation,
        });
      } else {
        const focused = await packet(
          "focus the reference before activation",
          "focus-from-touch",
          reference,
        );
        expect(focused).toMatchObject({
          focus: reference,
          focusClass: "ReactViewGroup",
          indices: [1, null],
          commands: [],
          focusTimeline: [["action", initialItem, reference]],
        });
        const click = await packet(
          "stock reference click selects the already active option",
          "view-click",
          reference,
        );
        expect(click).toMatchObject({
          focus: reference,
          focusIdentity: focused.focusIdentity,
          indices: [1, 1],
          commands: [],
          navigation: [],
          focusTimeline: [],
        });
        expect(click.events).toContainEqual(
          expect.objectContaining({ type: "topClick", tag: reference }),
        );
        expect(find("item-1").props?.accessibilityState?.selected).toBe(true);

        await frames.next();
        await frames.next();
        expect(await packet("settle the selection commit")).toMatchObject({
          focus: reference,
          focusIdentity: focused.focusIdentity,
          indices: [1, 1],
          commands: [],
          navigation: [],
          focusTimeline: [],
        });
        await render(3);
        await frames.next();
        expect(await packet("rerender with a different selected index")).toMatchObject({
          focus: reference,
          focusIdentity: focused.focusIdentity,
          indices: [1, 3],
          commands: [],
          navigation: [],
          focusTimeline: [],
        });
        const itemOwner = await packet("focus the active item", "focus-from-touch", initialItem);
        expect(itemOwner).toMatchObject({ focus: initialItem, indices: [1, 3], commands: [] });
        await render(0);
        await frames.next();
        expect(await packet("selection changes while the item owns focus")).toMatchObject({
          focus: initialItem,
          focusIdentity: itemOwner.focusIdentity,
          indices: [1, 0],
          commands: [],
          navigation: [],
          focusTimeline: [],
        });
      }
      expect(find("reference").tag).toBe(reference);
      expect(find("floating").tag).toBe(popup);
      expect(find("item-1").tag).toBe(initialItem);
      expect(find("item-2").tag).toBe(nextItem);
    } finally {
      write(`${id}-trace`, trace);
      write(`${id}-${step}-send`, { action: "done" });
    }
  });
});
