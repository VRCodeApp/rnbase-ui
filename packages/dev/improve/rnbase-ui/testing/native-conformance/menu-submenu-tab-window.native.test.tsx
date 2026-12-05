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

const exchange = process.env.RNBASE_MENU_SUBMENU_TAB_EXCHANGE;
const stockFlags = process.env.RNBASE_MENU_SUBMENU_TAB_STOCK_FLAGS === "1";
const genericKeys = !stockFlags && process.env.RNBASE_MENU_SUBMENU_TAB_GENERIC_KEYS === "1";
const viewFocus = !stockFlags && process.env.RNBASE_MENU_SUBMENU_TAB_VIEW_FOCUS !== "false";
const title = "closes submenus when focus is lost by shift-tabbing from a nested menu";
const rows = [
  { id: "1307-contained", name: "contained triggers", scenario: "original" },
  { id: "1307-detached", name: "detached triggers", scenario: "original" },
  { id: "outside-focus", name: "contained triggers", scenario: "outside" },
  { id: "cancel-close", name: "detached triggers", scenario: "cancel" },
] as const;
const selected = rows.filter(({ id }) =>
  new RegExp(process.env.RNBASE_MENU_SUBMENU_TAB_FILTER ?? ".").test(id),
);
const surface = 1;
const fabric = createPopupWindowHarness({
  getBoundingClientRect: ({ props }) =>
    props?.testID === "root-trigger" ? [0, 0, 240, 48] : [0, 48, 240, 96],
  viewFocus,
  imperativeEvents: !stockFlags,
});
const { View, TextInput } = require("react-native") as typeof import("react-native");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

type Row = (typeof rows)[number];
type MenuItem = React.ComponentRef<typeof Menu.Item>;
type Change = [owner: "parent" | "child", open: boolean, reason: string, canceled: boolean];

function Fixture({
  row,
  item,
  change,
}: {
  row: Row;
  item: React.Ref<MenuItem>;
  change: (entry: Change) => void;
}) {
  const [handle] = React.useState(() => Menu.createHandle());
  const outside = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const detached = row.name === "detached triggers";
  const trigger = (
    <Menu.Trigger handle={detached ? handle : undefined} testID="root-trigger">
      Toggle
    </Menu.Trigger>
  );
  return (
    <View testID="surface" collapsable={false}>
      <PortalHost>
        <Menu.Root
          handle={detached ? handle : undefined}
          onOpenChange={(open, details) =>
            change(["parent", open, details.reason, details.isCanceled])
          }
        >
          {!detached && trigger}
          <Menu.Portal>
            <Menu.Positioner testID="menu-positioner">
              <Menu.Popup testID="menu">
                <Menu.Item testID="item-1">Item 1</Menu.Item>
                <Menu.Item testID="item-2">Item 2</Menu.Item>
                <Menu.Item testID="item-3" disabled>
                  Item 3
                </Menu.Item>
                <Menu.SubmenuRoot
                  onOpenChange={(open, details) => {
                    if (!open && details.reason === "focus-out") {
                      if (row.scenario === "cancel") details.cancel();
                      if (row.scenario === "outside") outside.current?.focus();
                    }
                    change(["child", open, details.reason, details.isCanceled]);
                  }}
                >
                  <Menu.SubmenuTrigger testID="submenu-trigger">Item 4</Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner testID="submenu-positioner">
                      <Menu.Popup testID="submenu">
                        <Menu.Item ref={item} testID="item-4_1">
                          Item 4.1
                        </Menu.Item>
                        <Menu.Item testID="item-4_2">Item 4.2</Menu.Item>
                        <Menu.SubmenuRoot>
                          <Menu.SubmenuTrigger testID="nested-submenu-trigger">
                            Item 4.3
                          </Menu.SubmenuTrigger>
                          <Menu.Portal>
                            <Menu.Positioner>
                              <Menu.Popup testID="nested-submenu">
                                <Menu.Item testID="item-4_3_1">Item 4.3.1</Menu.Item>
                                <Menu.Item testID="item-4_3_2">Item 4.3.2</Menu.Item>
                              </Menu.Popup>
                            </Menu.Positioner>
                          </Menu.Portal>
                        </Menu.SubmenuRoot>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
                <Menu.Item testID="item-5">Item 5</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
        {detached && trigger}
        {row.scenario === "outside" && (
          <TextInput ref={outside} testID="sibling-outside" showSoftInputOnFocus={false} />
        )}
      </PortalHost>
    </View>
  );
}

type Reading = {
  focus: number;
  focusClass: string | null;
  focusTimeline: [string, number, number][];
  before: number;
  beforeCommands: number;
  focusAncestors: number[];
  visibleTags: number[];
  uptimeMs: number;
  genericKeys: boolean;
  imperativeFocus: boolean;
  imperativeEvents: boolean;
  hit: number;
  events: { tag: number; type: string; payload: Record<string, unknown> }[];
  observedHosts: Record<string, { identity: number; attached: boolean; shown: boolean }>;
};

function write(name: string, data: unknown) {
  const file = join(exchange!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(data));
  renameSync(file + ".tmp", file);
}

async function read(name: string): Promise<Reading> {
  const file = join(exchange!, name + ".json");
  const deadline = Date.now() + 40_000;
  while (!existsSync(file) && Date.now() < deadline) await wait(10);
  return JSON.parse(readFileSync(file, "utf8"));
}

beforeAll(() => {
  if (exchange) write("scenarios", { ids: selected.map(({ id }) => id) });
});

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

(exchange ? test : test.skip).each(selected)(
  "$id " + title,
  async (row) => {
    const item = React.createRef<MenuItem>();
    const parts = [
      "root-trigger",
      "menu",
      "submenu-trigger",
      "submenu",
      "item-4_1",
      "sibling-outside",
    ];
    const find = (part: string) => fabric.find(surface, part);
    const changes: Change[] = [];
    const labels = new Map<number, string>();
    const trace: unknown[] = [];
    const frames = new Map<number, FrameRequestCallback>();
    let nodes = new Map<number, PopupWindowNode>();
    let nextFrame = 0;
    let index = 0;
    jest.spyOn(globalThis, "requestAnimationFrame").mockImplementation((run) => {
      frames.set(++nextFrame, run);
      return nextFrame;
    });
    jest.spyOn(globalThis, "cancelAnimationFrame").mockImplementation((frame) => {
      if (frame != null) frames.delete(frame);
    });
    async function packet(label: string, action?: string, part?: string) {
      const prior = nodes;
      nodes = new Map();
      const tree = projectPopupWindow(find("surface")!, nodes);
      const commands = takePopupFocusCommands(fabric, ["focusMenuTabTarget"]);
      const name = row.id + "-" + index++;
      const tags = Object.fromEntries(parts.map((id) => [id, find(id)?.tag ?? null]));
      for (const [key, tag] of Object.entries(tags)) {
        if (tag != null) labels.set(tag, key);
      }
      write(name + "-send", {
        tree,
        action,
        commands,
        target: part && tags[part],
        observeTags: [...labels.keys()],
        observeHosts: [...labels.keys()],
      });
      const reading = await read(name + "-receive");
      await fabric.dispatchBatch(
        reading.events.flatMap(({ tag, type, payload }) => {
          const node = nodes.get(tag) ?? prior.get(tag);
          return node ? [{ node, type, payload }] : [];
        }),
      );
      const state = {
        label,
        ...reading,
        tags,
        commands,
        changes: [...changes],
        focused: labels.get(reading.focus) ?? reading.focus,
        hitPart: labels.get(reading.hit) ?? reading.hit,
      };
      trace.push(state);
      return state;
    }

    async function settle(label: string) {
      let state = await packet(label);
      for (let tick = 1; tick <= 3; tick++) {
        const pending = [...frames.values()];
        frames.clear();
        await React.act(async () => pending.forEach((run) => run(performance.now())));
        state = await packet(`${label} frame ${tick}`, "delay");
      }
      return state;
    }

    write(row.id + "-plan", {
      navigationReplay: true,
      initialFocusReplay: true,
      tracePopupFocus: true,
    });
    try {
      await React.act(async () =>
        fabric.renderer.render(
          <Fixture row={row} item={item} change={(entry) => changes.push(entry)} />,
          surface,
          null,
          true,
        ),
      );
      const pointerDown = await packet("press parent trigger", "mouse-down", "root-trigger");
      await packet("release parent trigger", "mouse-up", "root-trigger");
      const parent = await settle("parent opened");
      expect(pointerDown.hitPart).toBe("root-trigger");
      expect(parent.visibleTags).toContain(parent.tags.menu);
      expect(parent.tags.submenu).toBeNull();
      const hover = await packet("hover real submenu trigger", "hover", "submenu-trigger");
      // Preserve the original SubmenuTrigger's 100 ms hover delay.
      await React.act(async () => wait(125));
      const opened = await settle("child opened by hover");
      expect(hover.hitPart).toBe("submenu-trigger");
      expect(opened.visibleTags).toContain(opened.tags.submenu);
      await React.act(async () => item.current?.focus());
      const requested = await settle("after the public item focus request");
      const origin =
        !viewFocus && requested.focused !== "item-4_1"
          ? await packet(
              "stock native focus setup for the original item",
              "focus-from-touch",
              "item-4_1",
            )
          : requested;
      expect(origin.focused).toBe("item-4_1");
      expect(origin.focusClass).toBe("ReactViewGroup");
      expect(origin.genericKeys).toBe(genericKeys);
      expect(origin.imperativeFocus).toBe(viewFocus);
      expect(origin.imperativeEvents).toBe(!stockFlags);

      await packet("Shift down", "shift-down");
      const tabDown = await packet("Tab down with Shift held", "shift-tab-down");
      const closedOrRetained = await settle("after tab down before releasing");
      const tabUp = await packet("Tab release with Shift held", "shift-tab-up");
      await packet("Shift release", "shift-up");
      const end = await settle("after releasing Shift and Tab");

      const childTag = opened.tags.submenu!;
      const triggerTag = opened.tags["submenu-trigger"]!;
      const menuTag = opened.tags.menu!;
      const itemTag = origin.tags["item-4_1"]!;
      expect(tabDown.before).toBe(itemTag);
      expect(tabDown.focus).toBe(itemTag);
      expect(origin.focusAncestors).toContain(childTag);
      const tabEvent = (event: Reading["events"][number]) =>
        event.type === "topHardwareKey" && event.payload.key === "Tab";
      expect(tabDown.events.filter(tabEvent)).toEqual([
        expect.objectContaining({
          payload: expect.objectContaining({
            focusedTag: itemTag,
            menuTabTarget: triggerTag,
            shiftKey: true,
          }),
        }),
      ]);
      expect(tabUp.events.filter(tabEvent)).toEqual([]);
      expect(end.changes.slice(0, 2)).toEqual([
        ["parent", true, "trigger-press", false],
        ["child", true, "trigger-hover", false],
      ]);
      if (row.scenario === "original") {
        expect(closedOrRetained.observedHosts[childTag]?.attached).toBe(false);
        expect(closedOrRetained.focus).toBe(triggerTag);
        expect(tabUp.focus).toBe(triggerTag);
        expect(end.focus).toBe(triggerTag);
        expect(end.focusAncestors).toContain(menuTag);
        expect(end.observedHosts[triggerTag]).toEqual(opened.observedHosts[triggerTag]);
        expect(end.observedHosts[menuTag]).toEqual(opened.observedHosts[menuTag]);
        expect(end.changes.slice(2)).toEqual([["child", false, "focus-out", false]]);
      } else if (row.scenario === "cancel") {
        expect(end.changes.slice(2)).toEqual([["child", false, "focus-out", true]]);
        expect(end.focus).toBe(origin.tags["item-4_1"]);
        expect(end.visibleTags).toEqual(expect.arrayContaining([menuTag, childTag]));
        expect(end.observedHosts[itemTag]).toEqual(origin.observedHosts[itemTag]);
      } else {
        expect(end.focused).toBe("sibling-outside");
        expect(end.focusClass).toBe("ReactEditText");
        expect(end.observedHosts[childTag]?.attached).toBe(false);
        expect(tabUp.focused).toBe("sibling-outside");
        expect(end.changes.slice(2)).toEqual([
          ["child", false, "focus-out", false],
          ["parent", false, "focus-out", false],
        ]);
      }
    } finally {
      write(row.id + "-" + index + "-send", { action: "done" });
      write(row.id + "-summary", { row, changes, trace });
    }
  },
  120_000,
);
