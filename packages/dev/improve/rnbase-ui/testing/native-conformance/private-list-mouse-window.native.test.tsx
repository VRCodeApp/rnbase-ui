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

type Bounds = Record<number, [number, number, number, number]>;
type Pointer = { tag: number; type: string; payload: Record<string, unknown> };
type Receipt = {
  bounds: Bounds;
  events: Pointer[];
  hit: number;
  hitPath: number[];
  focus: number;
  input: Record<string, unknown>;
  identities: Record<number, { testID: string; nodeId: string; focused: boolean }>;
};
type Step =
  | { name: "settle" }
  | { name: "focus"; tag: number }
  | { name: "hover" | "down" | "up"; x: number; y: number };
type Scenario = {
  line: string;
  title: string;
  props?: {
    focusItemOnOpen?: boolean;
    focusItemOnHover?: boolean;
    selectedIndex?: number;
    clipped?: boolean;
  };
  hover?: "first" | "second";
  leave?: "outside" | "root" | "clip" | "row";
  afterFocus?: boolean;
};

const scenarios: Scenario[] = [
  {
    line: "606",
    title: "focuses the first item on click when true",
    props: { focusItemOnOpen: true },
  },
  {
    line: "614",
    title: "does not focus the first item on click when false",
    props: { focusItemOnOpen: false },
  },
  {
    line: "746",
    title: "cancels pending item focus when the pointer leaves before focus lands",
    props: { focusItemOnOpen: true },
    hover: "first",
    leave: "outside",
  },
  {
    line: "801",
    title: "true - focuses item on hover and syncs the active index",
    hover: "second",
    leave: "root",
  },
  {
    line: "813",
    title: "true - syncs an item on hover when activeIndex is null but selectedIndex matches",
    props: { focusItemOnOpen: false, selectedIndex: 1 },
    hover: "second",
  },
  {
    line: "825",
    title: "false - does not focus item on hover and does not sync the active index",
    props: { focusItemOnOpen: false, focusItemOnHover: false },
    hover: "second",
  },
  {
    line: "835",
    title:
      "clears the active item when the pointer leaves a clipped container while still within the item bounds",
    props: { clipped: true },
    hover: "second",
    leave: "clip",
  },
  {
    line: "delayed",
    title: "lets initial focus land when the pointer leaves one frame later",
    props: { focusItemOnOpen: true },
    hover: "first",
    leave: "outside",
    afterFocus: true,
  },
  {
    line: "transit",
    title: "preserves a row-to-row hover transition before the leave frame",
    hover: "second",
    leave: "row",
  },
];

const exchange = process.env.RNBASE_PRIVATE_LIST_MOUSE_EXCHANGE!;
const stockOnly = process.env.RNBASE_PRIVATE_LIST_STOCK_ONLY === "1";
let bounds: Bounds = {};
const fabric = createPopupWindowHarness({
  getBoundingClientRect: (node) => bounds[node.tag] ?? [0, 0, 0, 0],
});
const { View, findNodeHandle } = require("react-native") as typeof import("react-native");
const { MouseNavigationFixture } =
  require("#private-list-navigation-fixture") as typeof import("#private-list-navigation-fixture");
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const active = () =>
  [0, 1, 2].find((index) => find(`item-${index}`)?.props?.accessibilityState?.selected) ?? null;
const id = (line: string) => `private-${line}`;

function write(name: string, value: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read(name: string): Promise<Receipt> {
  const path = join(exchange, name + ".json");
  for (let attempt = 0; attempt < 12_000; attempt += 1) {
    if (existsSync(path)) return JSON.parse(readFileSync(path, "utf8"));
    await wait(10);
  }
  throw new Error(`Android did not send ${name}`);
}

beforeAll(() =>
  write(
    "leave-scenarios",
    scenarios.map(({ line }) => id(line)),
  ),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  bounds = {};
  jest.useRealTimers();
});

describe("useListNavigation", () => {
  for (const scenario of scenarios) {
    describe(
      scenario.line === "606" || scenario.line === "614"
        ? "prop: focusItemOnOpen"
        : "prop: focusItemOnHover",
      () => {
        it(
          scenario.title,
          async () => {
            jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
            const navigation: Array<{
              index: number | null;
              currentTarget?: number;
              target?: number;
              nativeEvent?: unknown;
            }> = [];
            const openings: unknown[] = [];
            const onOpening = (event: unknown) => openings.push(event);
            const onNavigate = (index: number | null, event?: React.SyntheticEvent) =>
              navigation.push({
                index,
                currentTarget: event ? findNodeHandle(event.currentTarget as never) : undefined,
                target: event ? findNodeHandle(event.target as never) : undefined,
                nativeEvent: event?.nativeEvent,
              });
            let step = 0;
            const trace: unknown[] = [];

            async function exchangeStep(label: string, action: Step) {
              const name = `${id(scenario.line)}-${step++}`;
              const nodes = new Map<number, PopupWindowNode>();
              const tree = projectPopupWindow(find("surface")!, nodes, [
                "position",
                "left",
                "top",
                "height",
                "width",
                "overflow",
              ]);
              const commands = takePopupFocusCommands(fabric);
              write(name + "-request", { action, tree, commands });
              const receipt = await read(name + "-result");
              bounds = receipt.bounds;
              for (const { tag, type, payload } of receipt.events) {
                const node = nodes.get(tag);
                if (node) await fabric.dispatchNode(node, type, payload);
              }
              const result = {
                label,
                action,
                commands,
                receipt,
                active: active(),
                navigation: navigation.slice(),
              };
              trace.push(result);
              return result;
            }

            async function tick(label: string) {
              await React.act(async () => jest.advanceTimersByTime(16));
              return exchangeStep(label, { name: "settle" });
            }

            try {
              await React.act(async () =>
                fabric.renderer.render(
                  <View testID="surface">
                    <MouseNavigationFixture
                      {...scenario.props}
                      {...{ onOpening, onNavigate, stockOnly }}
                    />
                  </View>,
                  surface,
                  null,
                  true,
                ),
              );
              const reference = find("reference")!.tag;
              await exchangeStep("focus-reference", { name: "focus", tag: reference });
              const openingPoint = { x: 90, y: 44 };
              await exchangeStep("hover-reference", { name: "hover", ...openingPoint });
              const down = await exchangeStep("down", { name: "down", ...openingPoint });
              const up = await exchangeStep("up", { name: "up", ...openingPoint });
              const beforeFrame = await exchangeStep("before-frame", { name: "settle" });
              const row0 = find("item-0")?.tag;
              const row1 = find("item-1")?.tag;
              const row2 = find("item-2")?.tag;
              const child = find("item-child")?.tag;
              const root = find("floating")?.tag;
              let hover;
              let hoverFocus;
              let lateFocus;
              let leave;
              if (scenario.hover) {
                hover = await exchangeStep("hover-item", {
                  name: "hover",
                  x: 60,
                  y: scenario.hover === "first" ? 110 : 134,
                });
                hoverFocus = await exchangeStep("after-hover", { name: "settle" });
              }
              if (scenario.afterFocus) lateFocus = await tick("before-delayed-leave");
              if (scenario.leave) {
                const point = {
                  outside: [300, 230],
                  root: [60, 192],
                  clip: [60, 150],
                  row: [60, 170],
                }[scenario.leave];
                leave = await exchangeStep("leave", { name: "hover", x: point[0], y: point[1] });
              }
              const firstFrame = await tick("first-frame");
              const secondFrame = await tick("second-frame");

              expect(down.receipt.hit).toBe(reference);
              expect(up.receipt.hit).toBe(reference);
              expect(down.receipt.input).toMatchObject({
                source: 8194,
                tool: 3,
                buttons: 1,
                action: 0,
              });
              expect(up.receipt.input).toMatchObject({
                source: 8194,
                tool: 3,
                buttons: 0,
                action: 1,
                downTime: down.receipt.input.downTime,
              });
              expect(openings).toHaveLength(1);
              expect(openings[0]).toMatchObject({
                pointerType: "mouse",
                button: 0,
                buttons: 0,
                target: reference,
              });
              expect(firstFrame.receipt.bounds[root!]).toEqual([
                36,
                100,
                132,
                scenario.props?.clipped ? 40 : 106,
              ]);
              expect(beforeFrame.active).toBe(scenario.props?.focusItemOnOpen === true ? 0 : null);
              if (scenario.hover === "second") {
                expect(hover!.receipt.hit).toBe(child);
                expect(hover!.receipt.hitPath).toContain(row1);
                expect(hover!.receipt.events).toEqual(
                  expect.arrayContaining([
                    expect.objectContaining({ type: "topPointerEnter", tag: row1 }),
                    expect.objectContaining({ type: "topPointerMove", tag: child }),
                  ]),
                );
                if (scenario.props?.focusItemOnHover === false) {
                  expect(hoverFocus!.receipt.focus).not.toBe(row1);
                } else {
                  expect(hoverFocus!.receipt.focus).toBe(
                    stockOnly ? beforeFrame.receipt.focus : row1,
                  );
                  expect(hoverFocus!.navigation).toMatchObject([
                    { index: 1, currentTarget: row1, target: child },
                  ]);
                }
              } else if (hover) {
                expect(hover.receipt.hit).toBe(row0);
              }
              if (leave) {
                const from = scenario.hover === "first" ? row0 : row1;
                expect(leave.receipt.events).toContainEqual({
                  tag: from,
                  type: "topPointerLeave",
                  payload: expect.objectContaining({
                    pointerType: "mouse",
                    button: -1,
                    buttons: 0,
                  }),
                });
                if (scenario.leave === "clip") {
                  expect(leave.receipt.hitPath).not.toContain(root);
                  expect(leave.receipt.bounds[row1!]).toEqual([36, 128, 132, 28]);
                }
                if (scenario.leave === "root") expect(leave.receipt.hitPath).toContain(root);
                if (scenario.leave === "outside")
                  expect(leave.receipt.hit).toBe(find("outside")!.tag);
                if (scenario.leave === "row") expect(leave.receipt.hit).toBe(row2);
                else expect(leave.active).toBe(scenario.hover === "first" ? 0 : 1);
              }

              if (scenario.props?.focusItemOnOpen === true) {
                expect(beforeFrame.receipt.focus).not.toBe(row0);
                expect(beforeFrame.commands).toEqual([]);
              }
              if (lateFocus)
                expect(lateFocus.receipt.focus).toBe(stockOnly ? beforeFrame.receipt.focus : row0);
              const expected = {
                "606": { index: [0], active: 0, focus: row0 },
                "614": { index: [], active: null, focus: beforeFrame.receipt.focus },
                "746": { index: [0, null], active: null, focus: beforeFrame.receipt.focus },
                "801": { index: [1, null], active: null, focus: root },
                "813": { index: [1], active: 1, focus: row1 },
                "825": { index: [], active: null, focus: beforeFrame.receipt.focus },
                "835": { index: [1, null], active: null, focus: root },
                delayed: { index: [0, null], active: null, focus: root },
                transit: { index: [1, 2], active: 2, focus: row2 },
              }[scenario.line]!;
              expect(secondFrame.active).toBe(expected.active);
              expect(secondFrame.receipt.focus).toBe(
                stockOnly ? beforeFrame.receipt.focus : expected.focus,
              );
              expect(navigation.map(({ index }) => index)).toEqual(expected.index);
              if (!stockOnly && expected.focus !== beforeFrame.receipt.focus) {
                expect(secondFrame.receipt.identities[expected.focus!]?.focused).toBe(true);
              }
              if (scenario.line === "746") {
                expect(firstFrame.commands).toEqual([]);
                expect(secondFrame.commands).toEqual([]);
                expect(secondFrame.receipt.focus).not.toBe(root);
              }
            } finally {
              write(`${id(scenario.line)}-${step}-request`, { action: { name: "done" } });
              write(`${id(scenario.line)}-summary`, {
                title: scenario.title,
                stockOnly,
                trace,
                openings,
              });
            }
          },
          150_000,
        );
      },
    );
  }
});
