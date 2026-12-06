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
import { derivePopupYogaLayout, popupYogaStyles } from "#popup-yoga-fixture";

type Box = [number, number, number, number];
type Point = [number, number];
type Frame = {
  focus: number;
  hit: number;
  bounds: Record<number, Box>;
  layouts: Record<number, Box>;
  events: {
    tag: number;
    type: string;
    payload: Record<string, unknown>;
    projectedInitialText?: boolean;
  }[];
  nodes: { tag: number; focused: boolean; identity: number; viewClass: string }[];
  editorConnection?: { accepted: boolean };
  tapInput?: { point: Point; source: number; tool: number; action: number; downTime: number };
  hoverInput?: { point: Point; source: number; action: number; tool: number };
};
let bounds: Frame["bounds"] = {};
const fabric = createPopupWindowHarness({
  viewFocus: false,
  imperativeEvents: false,
  getBoundingClientRect: ({ tag }) => bounds[tag] ?? [0, 0, 0, 0],
});
const { View, TextInput } = require("react-native") as typeof import("react-native");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const exchange = process.env.RNBASE_FILTER_POPUP_FOCUS_EXCHANGE!;
const yoga = process.env.RNBASE_FILTER_POPUP_FOCUS_YOGA!;
const pointers = process.env.RNBASE_FILTER_POPUP_FOCUS_POINTER === "1";
const screen = [400, 720] as const;
const ids = ["53", "75", "105", "133"] as const;
const find = (name: string) => fabric.find(1, name);

function FilterPopup({
  name,
  portal,
  children,
  focusablePopup = false,
}: React.PropsWithChildren<{
  name: "parent" | "child";
  portal: boolean;
  focusablePopup?: boolean;
}>) {
  const child = name === "child";
  const popup = (
    <Menu.Positioner
      side="bottom"
      align="start"
      style={
        portal
          ? { width: child ? 140 : 240 }
          : { position: "relative", left: 0, top: 0, width: 140 }
      }
    >
      <Menu.Popup
        testID={name + "-popup"}
        tabIndex={-1}
        render={focusablePopup ? <View focusable /> : undefined}
        style={{ width: child ? 140 : 240, height: child ? 108 : 300 }}
      >
        <Menu.Input
          testID={name + "-editor"}
          aria-label={name + " filter"}
          style={{ width: 120, height: 42 }}
          showSoftInputOnFocus={false}
        />
        <Menu.List testID={name + "-list"} style={{ width: 120, height: 36 }} />
        {children}
      </Menu.Popup>
    </Menu.Positioner>
  );
  return (
    <Menu.FilterProvider>
      <Menu.Root open modal={false}>
        <Menu.Trigger testID={name + "-trigger"} style={{ width: 100, height: 30 }}>
          {name}
        </Menu.Trigger>
        {portal ? <Menu.Portal>{popup}</Menu.Portal> : popup}
      </Menu.Root>
    </Menu.FilterProvider>
  );
}

function write(name: string, data: unknown) {
  const file = join(exchange, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(data));
  renameSync(file + ".tmp", file);
}
async function read(name: string): Promise<Frame> {
  const file = join(exchange, name + ".json");
  const deadline = Date.now() + 125_000;
  while (!existsSync(file) && Date.now() < deadline) await wait(12);
  if (!existsSync(file)) throw new Error("Missing Android Window reply for " + name);
  return JSON.parse(readFileSync(file, "utf8")) as Frame;
}
beforeAll(() => write("scenarios", { ids, pointerEvents: pointers, imperativeFocus: false }));
beforeEach(() =>
  jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] }),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(1));
  fabric.reset();
  bounds = {};
  jest.useRealTimers();
});
it.each(ids)(
  "FilterDropdown.Root line %s",
  async (id) => {
    const nested = id === "105" || id === "133";
    await React.act(async () =>
      fabric.renderer.render(
        <View testID="surface">
          <PortalHost>
            {id === "53" && (
              <TextInput
                testID="other-editor"
                style={{ width: 100, height: 40 }}
                showSoftInputOnFocus={false}
              />
            )}
            <View
              testID="outside"
              accessibilityRole="button"
              focusable
              style={{ width: 100, height: 40 }}
            />
            <FilterPopup name="parent" portal focusablePopup={id === "75"}>
              {nested && <FilterPopup name="child" portal={id === "105"} />}
            </FilterPopup>
          </PortalHost>
        </View>,
        1,
        null,
        true,
      ),
    );
    let index = 0;
    let nodes = new Map<number, PopupWindowNode>();
    let layouts: Frame["layouts"] = {};
    const interested = [
      "outside",
      "other-editor",
      "parent-trigger",
      "parent-popup",
      "parent-list",
      "parent-editor",
      "child-trigger",
      "child-popup",
      "child-editor",
    ];
    const expectedEditor = nested ? "child-editor" : "parent-editor";
    async function packet(
      action = "",
      options: { target?: number; point?: Point; mouse?: boolean } = {},
    ) {
      const label = id + "-" + index++;
      const last = nodes;
      nodes = new Map();
      const tree = projectPopupWindow(find("surface")!, nodes, [
        ...popupYogaStyles,
        "onLayout",
        "textInputMode",
        "filterTrigger",
        "readOnlyText",
      ]);
      write(label + "-send", {
        tree,
        window: screen,
        frames: derivePopupYogaLayout(yoga, tree, screen),
        commands: takePopupFocusCommands(fabric, ["setTextAndSelection"]),
        input: find(expectedEditor)?.tag,
        inspect: interested.flatMap((name) => find(name)?.tag ?? []),
        traceMouse: true,
        probeInputConnection: true,
        coalesceTextChanges: true,
        action,
        ...options,
      });
      const frame = await read(label + "-receive");
      bounds = frame.bounds;
      const changes = [...nodes].flatMap(([tag, node]) => {
        const box = frame.layouts[tag];
        if (!node.props?.onLayout || !box || box.every((v, i) => v === layouts[tag]?.[i]))
          return [];
        const [x, y, width, height] = box;
        return [{ node, type: "topLayout", payload: { layout: { x, y, width, height } } }];
      });
      layouts = frame.layouts;
      await fabric.dispatchBatch([
        ...changes,
        ...frame.events.flatMap((event) => {
          const node = nodes.get(event.tag) ?? last.get(event.tag);
          return node && !event.projectedInitialText
            ? [{ node, type: event.type, payload: event.payload }]
            : [];
        }),
      ]);
      await React.act(async () => jest.advanceTimersByTimeAsync(20));
      return frame;
    }
    async function settle() {
      await packet();
      return packet();
    }
    function point(name: string): Point {
      const [x, y, width, height] = bounds[find(name)!.tag];
      expect(width).toBeGreaterThan(6);
      expect(height).toBeGreaterThan(6);
      return [x + width - 4, y + height - 4];
    }
    async function click(name: string) {
      const tag = find(name)!.tag,
        p = point(name);
      const down = await packet("tap-down", { point: p, mouse: true });
      const up = await packet("tap-up", { point: p, mouse: true });
      expect(down.tapInput).toMatchObject({ point: p, source: 8194, tool: 3, action: 0 });
      expect(up.tapInput).toMatchObject({
        point: p,
        source: 8194,
        tool: 3,
        action: 1,
        downTime: down.tapInput!.downTime,
      });
      expect(down.hit).toBe(tag);
      expect(up.hit).toBe(tag);
      return settle();
    }
    async function focus(name: string) {
      await packet("focus", { target: find(name)!.tag });
      return settle();
    }
    function assertEditor(frame: Frame, name: string, identity?: number) {
      const tag = find(name)!.tag;
      expect(frame.focus).toBe(tag);
      expect(frame.nodes.find((node) => node.tag === tag)).toMatchObject({
        viewClass: "ReactEditText",
        focused: true,
        ...(identity === undefined ? {} : { identity }),
      });
      if (name === expectedEditor) expect(frame.editorConnection?.accepted).toBe(true);
    }
    try {
      await settle();
      const initial = await settle();
      const target = find(expectedEditor)!.tag;
      const identity = initial.nodes.find((node) => node.tag === target)!.identity;
      if (id === "53") {
        assertEditor(await click("other-editor"), "other-editor");
        assertEditor(await click("parent-editor"), expectedEditor, identity);
        assertEditor(await click("parent-list"), expectedEditor, identity);
        assertEditor(await click("parent-popup"), expectedEditor, identity);
        return;
      }
      const origin = nested ? "parent-editor" : "outside";
      const popup = nested ? "child-popup" : "parent-popup";
      if (nested) {
        const parent = find("parent-popup")!.tag,
          child = find("child-popup")!.tag;
        const contains = (node: PopupWindowNode): boolean =>
          node.tag === child || node.children.some(contains);
        expect(contains(nodes.get(parent)!)).toBe(id === "133");
      }
      await packet("mouse-hover-point", { point: point("outside") });
      expect((await focus(origin)).focus).toBe(find(origin)!.tag);
      const p = point(popup);
      const hover = await packet("mouse-hover-point", { point: p });
      expect(hover.hit).toBe(find(popup)!.tag);
      expect(hover.hoverInput).toMatchObject({ point: p, source: 8194, action: 7, tool: 3 });
      const afterHover = await settle();
      if (pointers) {
        expect(hover.events).toContainEqual(
          expect.objectContaining({
            type: "topPointerMove",
            tag: find(popup)!.tag,
            payload: expect.objectContaining({ pointerType: "mouse", buttons: 0 }),
          }),
        );
        assertEditor(afterHover, expectedEditor, identity);
      } else {
        expect(hover.events.filter((event) => event.type.startsWith("topPointer"))).toEqual([]);
        expect(afterHover.focus).toBe(find(origin)!.tag);
      }
      if (id === "75") {
        expect((await focus("outside")).focus).toBe(find("outside")!.tag);
        const entry = await packet("focus", { target: find(popup)!.tag });
        expect(entry.events).toContainEqual(
          expect.objectContaining({ type: "topFocus", tag: find(popup)!.tag }),
        );
        assertEditor(await settle(), expectedEditor, identity);
      }
    } finally {
      write(id + "-" + index + "-send", { action: "done" });
    }
  },
  180_000,
);
