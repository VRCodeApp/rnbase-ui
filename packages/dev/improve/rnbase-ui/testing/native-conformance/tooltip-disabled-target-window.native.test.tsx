import * as React from "react";
import type { TooltipRootProps, TooltipTriggerState } from "@rnbase-ui/react/tooltip";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  type PopupWindowNode,
} from "#popup-window-fabric";

type Rect = [number, number, number, number];
type Point = [number, number];
const windowRect: Rect = [0, 0, 400, 720];
const rects: Record<string, Rect> = {
  first: [40, 80, 100, 40],
  second: [170, 80, 100, 40],
  outside: [40, 190, 100, 40],
  positioner: [40, 125, 100, 35],
};
const bounds = new Map<number, Rect>();
const fabric = createPopupWindowHarness({
  getBoundingClientRect: ({ tag }) => bounds.get(tag) ?? windowRect,
  imperativeEvents: true,
});
const { View, Text } = require("react-native") as typeof import("react-native");
const { PortalHost, host } =
  require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Tooltip } =
  require("@rnbase-ui/react/tooltip") as typeof import("@rnbase-ui/react/tooltip");
const { Toolbar } =
  require("@rnbase-ui/react/toolbar") as typeof import("@rnbase-ui/react/toolbar");
const ButtonHost = host("button");
const exchange = process.env.RNBASE_TOOLTIP_DISABLED_TARGET_EXCHANGE!;
const cases = [
  ["116-disabled-toolbar", "delayed disabled Toolbar.Button"],
  ["control-enabled-toolbar", "delayed enabled Toolbar.Button"],
  ["718-rendered-disabled", "handoff to the rendered disabled button"],
  ["control-rendered-enabled", "handoff to the rendered enabled button"],
  ["control-logically-disabled-hover", "a logically disabled trigger does not own hover"],
  ["574-logically-disabled-focus", "focus on a logically disabled trigger closes the open Tooltip"],
] as const;
const filter = new RegExp(process.env.RNBASE_TOOLTIP_DISABLED_TARGET_FILTER ?? ".");
const selected = cases.filter(([id]) => filter.test(id));
const find = (name: string) => fabric.find(1, name);
const tag = (name: string) => find(name)?.tag;

type Observation = {
  bounds: Rect;
  visible: Rect | null;
  identity: number;
  enabled: boolean;
  axEnabled: boolean;
  focusable: boolean;
  focused: boolean;
  axClickable: boolean;
};
type Frame = {
  point?: Point;
  hit?: number;
  motion?: [number, number, number, number];
  bounds: Record<number, Observation>;
  focus: number;
  focusAccepted?: boolean;
  events: { tag: number; type: string; payload: Record<string, unknown> }[];
};
type Tree = ReturnType<typeof projectPopupWindow> & { rect?: Rect };

function geometry(node: Tree, parent = windowRect) {
  node.rect =
    node.name === "RnbaseDisabledFocusRegistration"
      ? [0, 0, 0, 0]
      : (rects[String(node.props.testID)] ?? parent);
  if (node.props.role !== "button") delete node.props.role;
  if (node.props.accessibilityRole !== "button") delete node.props.accessibilityRole;
  node.children.forEach((child) => geometry(child, node.rect));
}

function text(node: PopupWindowNode): string {
  return node.name === "RCTRawText" ? (node.props?.text ?? "") : node.children.map(text).join("");
}

function write(name: string, value: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read<T>(name: string): Promise<T> {
  const path = join(exchange, name + ".json");
  const deadline = jest.getRealSystemTime() + 150_000;
  while (!existsSync(path) && jest.getRealSystemTime() < deadline) await wait(10);
  if (!existsSync(path)) throw new Error("Missing Android response " + name);
  return JSON.parse(readFileSync(path, "utf8"));
}

beforeAll(async () => {
  write("scenarios", { ids: selected.map(([id]) => id) });
  await read("android-ready");
});
beforeEach(() =>
  jest.useFakeTimers({ now: 0, doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] }),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(1));
  fabric.reset();
  bounds.clear();
  jest.useRealTimers();
});

it.each(selected)(
  "%s %s",
  async (id) => {
    const toolbar = id.endsWith("toolbar");
    const disabled = id.startsWith("116") || id.startsWith("718");
    const focusCase = id.startsWith("574");
    const logicallyDisabled = focusCase || id === "control-logically-disabled-hover";
    const first = React.createRef<React.ComponentRef<typeof Tooltip.Trigger>>();
    const second = React.createRef<React.ComponentRef<typeof Tooltip.Trigger>>();
    const handle = Tooltip.createHandle<number>();
    const notices: { open: boolean; reason: string; owner: string | null; at: number }[] = [];
    const trace: unknown[] = [];
    let step = 0;
    const content = (label: string) => (
      <Tooltip.Portal>
        <Tooltip.Positioner testID="positioner">
          <Tooltip.Popup testID="popup">
            <Text>{label}</Text>
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    );
    const report: NonNullable<TooltipRootProps<number>["onOpenChange"]> = (open, details) => {
      const owner =
        details.trigger && details.trigger === first.current
          ? "first"
          : details.trigger && details.trigger === second.current
            ? "second"
            : null;
      notices.push({ open, reason: details.reason, owner, at: Date.now() });
    };
    const appearance = ({ open }: TooltipTriggerState) => ({ borderTopWidth: open ? 2 : 0 });
    const popup = () => {
      const node = find("popup");
      return node ? { tag: node.tag, text: text(node) } : null;
    };
    const active = (name: string) => find(name)?.props?.borderTopWidth === 2;
    let previous = new Map<number, PopupWindowNode>();

    async function frame(
      label: string,
      action: { point?: Point; enter?: boolean; focus?: number } = {},
    ) {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(
        find("scene")!,
        nodes,
        [
          "opacity",
          "onPointerOver",
          "onPointerOut",
          "targetTag",
          "targetDisabled",
          "targetHoverable",
        ],
        ["RnbaseDisabledFocusRegistration"],
      );
      geometry(tree);
      const prefix = id + "-" + step++;
      write(prefix + "-send", {
        tree,
        inspectFocus: true,
        measure: ["first", "second", "outside", "popup"].flatMap((name) => tag(name) ?? []),
        ...action,
      });
      const receipt = await read<Frame>(prefix + "-receive");
      for (const [nativeTag, entry] of Object.entries(receipt.bounds))
        bounds.set(Number(nativeTag), entry.bounds);
      await fabric.dispatchBatch(
        receipt.events.flatMap(({ tag: target, type, payload }) => {
          const node = nodes.get(target) ?? previous.get(target);
          return node ? [{ node, type, payload }] : [];
        }),
      );
      previous = nodes;
      trace.push({
        label,
        at: Date.now(),
        receipt,
        popup: popup(),
        active: { first: active("first"), second: active("second") },
        notices: [...notices],
      });
      write(id + "-observations", trace);
      return receipt;
    }

    const advance = (time: number) => React.act(async () => jest.advanceTimersByTime(time));
    const atFirst: Point = [57, 95];
    const atSecond: Point = [185, 95];
    async function enterFirst() {
      const enter = await frame("first hover enter", { point: atFirst, enter: true });
      expect(enter.motion).toEqual([9, 8194, 3, 0]);
      const move = await frame("first hover move", { point: [58, 96] });
      expect(move.motion).toEqual([7, 8194, 3, 0]);
      return { enter, move };
    }

    const render = (showTriggers: boolean, optOut = false) =>
      React.act(async () =>
        fabric.renderer.render(
          <View testID="scene">
            <PortalHost>
              <View testID="outside" focusable collapsable={false} onPointerMove={() => {}} />
              {showTriggers &&
                (toolbar ? (
                  <Toolbar.Root>
                    <Tooltip.Root onOpenChange={report}>
                      <Tooltip.Trigger
                        ref={first}
                        render={<Toolbar.Button testID="first" disabled={disabled} />}
                        delay={20}
                        style={appearance}
                      >
                        Push
                      </Tooltip.Trigger>
                      {content("Nothing to push")}
                    </Tooltip.Root>
                  </Toolbar.Root>
                ) : (
                  <>
                    <Tooltip.Trigger
                      handle={handle}
                      ref={first}
                      id="first"
                      testID="first"
                      payload={1}
                      delay={0}
                      closeDelay={0}
                      style={appearance}
                    >
                      Trigger 1
                    </Tooltip.Trigger>
                    <Tooltip.Trigger
                      handle={handle}
                      ref={second}
                      id="second"
                      testID="second"
                      payload={2}
                      delay={0}
                      closeDelay={0}
                      style={appearance}
                      disabled={logicallyDisabled || optOut}
                      render={
                        logicallyDisabled ? undefined : (
                          <ButtonHost disabled={disabled}>Trigger 2</ButtonHost>
                        )
                      }
                    >
                      {logicallyDisabled ? "Trigger 2" : undefined}
                    </Tooltip.Trigger>
                    <Tooltip.Root handle={handle} onOpenChange={report}>
                      {({ payload }) => content(String(payload))}
                    </Tooltip.Root>
                  </>
                ))}
            </PortalHost>
          </View>,
          1,
          null,
          true,
        ),
      );

    try {
      await render(false);
      await frame("focus outside before mounting triggers", { focus: tag("outside") });
      await render(true);
      const initial = await frame("mounted");
      expect(initial.focus).toBe(tag("outside"));
      expect(popup()).toBeNull();

      if (focusCase) {
        const firstFocus = await frame("focus first host", { focus: tag("first") });
        expect(firstFocus.focusAccepted).toBe(true);
        expect(firstFocus.focus).toBe(tag("first"));
        expect(popup()?.text).toBe("1");
        const secondFocus = await frame("focus disabled second host", { focus: tag("second") });
        await advance(60);
        await frame("focus close committed");
        expect(secondFocus.bounds[tag("second")!]?.axEnabled).toBe(false);
        expect(secondFocus.focusAccepted).toBe(true);
        expect(secondFocus.focus).toBe(tag("second"));
        expect(secondFocus.events).toContainEqual(
          expect.objectContaining({
            tag: tag("second"),
            type: "topFocus",
          }),
        );
        expect(popup()).toBeNull();
        expect(active("second")).toBe(false);
        expect(notices.map(({ open, reason, owner }) => [open, reason, owner])).toEqual([
          [true, "trigger-focus", "first"],
          [false, "trigger-focus", "first"],
        ]);
        return;
      }

      const { enter, move } = await enterFirst();
      expect(move.focus).toBe(tag("outside"));
      if (toolbar) {
        expect(move.bounds[tag("first")!]?.axEnabled).toBe(!disabled);
        expect(move.bounds[tag("first")!]?.focusable).toBe(true);
        expect(popup()).toBeNull();
        await advance(19);
        await frame("one millisecond before open");
        expect(notices).toEqual([]);
        expect(popup()).toBeNull();
        await advance(1);
        const opened = await frame("delay elapsed");
        expect(move.hit).toBe(tag("first"));
        expect([...enter.events, ...move.events]).toContainEqual(
          expect.objectContaining({
            tag: tag("first"),
            type: "topPointerEnter",
          }),
        );
        expect(move.events).toContainEqual(
          expect.objectContaining({
            tag: tag("first"),
            type: "topPointerMove",
          }),
        );
        expect(opened.focus).toBe(tag("outside"));
        expect(opened.bounds[popup()!.tag]?.visible).not.toBeNull();
        expect(popup()?.text).toBe("Nothing to push");
        expect(notices).toEqual([{ open: true, reason: "trigger-hover", owner: "first", at: 20 }]);
        return;
      }

      const opened = await frame("first popup committed");
      expect(popup()?.text).toBe("1");
      const original = popup()!.tag;
      const identity = opened.bounds[original]!.identity;
      const moved = await frame("move onto second", { point: atSecond });
      expect(moved.bounds[tag("second")!]?.axEnabled).toBe(!(disabled || logicallyDisabled));
      expect(moved.focus).toBe(tag("outside"));
      await advance(60);
      const switched = await frame("after handoff");
      expect(switched.focus).toBe(tag("outside"));
      if (logicallyDisabled) {
        expect(popup()).toBeNull();
        expect(active("second")).toBe(false);
        expect(notices.map(({ open, reason, owner }) => [open, reason, owner])).toEqual([
          [true, "trigger-hover", "first"],
          [false, "trigger-hover", "first"],
        ]);
        return;
      }

      expect(moved.hit).toBe(tag("second"));
      for (const type of ["topPointerEnter", "topPointerMove"]) {
        expect(moved.events).toContainEqual(expect.objectContaining({ tag: tag("second"), type }));
      }
      expect(popup()).toEqual({ tag: original, text: "2" });
      expect(switched.bounds[original]?.identity).toBe(identity);
      expect(switched.bounds[original]?.visible).not.toBeNull();
      expect([active("first"), active("second")]).toEqual([false, true]);
      if (disabled) {
        expect(moved.bounds[tag("second")!]?.focusable).toBe(false);
        const attempt = await frame("rendered disabled host declines focus", {
          focus: tag("second"),
        });
        expect(attempt.focusAccepted).toBe(false);
        expect(attempt.focus).toBe(tag("outside"));
      }
      expect(notices.map(({ open, reason, owner }) => [open, reason, owner])).toEqual([
        [true, "trigger-hover", "first"],
        [true, "trigger-hover", "second"],
      ]);
      if (disabled) {
        const target = tag("second")!;
        await render(true, true);
        const optedOut = await frame("same disabled host opts out of tooltip hover");
        expect(tag("second")).toBe(target);
        expect(optedOut.bounds[target]).toMatchObject({ enabled: false, axEnabled: false });
        await frame("move outside", { point: [60, 200] });
        const reentry = await frame("reenter opted-out disabled host", { point: atSecond });
        expect(reentry.hit).not.toBe(target);
      }
    } finally {
      write(id + "-" + step + "-send", { done: true });
      write(id + "-observations", trace);
    }
  },
  225_000,
);
