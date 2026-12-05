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

const fabric = createPopupWindowHarness({
  getBoundingClientRect: () => [0, 0, 240, 48],
  imperativeEvents: false,
  viewFocus: false,
});
const { View } = require("react-native") as typeof import("react-native");
const { Accordion } =
  require("@rnbase-ui/react/accordion") as typeof import("@rnbase-ui/react/accordion");
const { Collapsible } =
  require("@rnbase-ui/react/collapsible") as typeof import("@rnbase-ui/react/collapsible");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");

const exchange = process.env.RNBASE_DISCLOSURE_TRIGGER_EXCHANGE!;
const pointerEvents = process.env.RNBASE_DISCLOSURE_TRIGGER_POINTER_EVENTS === "1";
const keepNativeEnabled = process.env.RNBASE_DISCLOSURE_TRIGGER_KEEP_ENABLED === "1";
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const filter = new RegExp(process.env.RNBASE_DISCLOSURE_TRIGGER_FILTER ?? ".");
const scenarios = (["accordion", "collapsible", "button"] as const).flatMap((family) =>
  (["view", "stock"] as const).flatMap((host) => {
    const id = family + "-" + host;
    return filter.test(id) ? [{ id, family, host }] : [];
  }),
);

type MouseInput = {
  action: string;
  x: number;
  y: number;
  buttons: number;
  source: number;
  downTime: number;
};
type Host = { identity: number; nativeClass: string; attached: boolean; shown: boolean };
type Frame = {
  focus: number;
  focusIdentity: number;
  windowFocused: boolean;
  hit: number;
  targetEnabled: boolean;
  targetFocusable: boolean;
  targetShown: boolean;
  genericKeys: boolean;
  imperativeFocus: boolean;
  imperativeEvents: boolean;
  pointerEvents: boolean;
  keyInput?: {
    action: number;
    keyCode: number;
    metaState: number;
    source: number;
    downTime: number;
  };
  mouseInput: MouseInput[];
  visibleTags: number[];
  accessibility: Record<number, { bounds: [number, number, number, number]; enabled: boolean }>;
  observedHosts: Record<number, Host>;
  events: { tag: number; type: string; payload: { target?: number } }[];
};

function write(file: string, data: unknown) {
  const path = join(exchange, file + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(data));
  renameSync(path + ".tmp", path);
}

async function read(file: string): Promise<Frame> {
  const path = join(exchange, file + ".json");
  const deadline = Date.now() + 60_000;
  while (!existsSync(path) && Date.now() < deadline) await wait(10);
  if (!existsSync(path)) throw new Error("No Android frame for " + file);
  return JSON.parse(readFileSync(path, "utf8")) as Frame;
}

jest.setTimeout(120_000);
beforeAll(() => write("scenarios", { ids: scenarios.map(({ id }) => id) }));
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  jest.useRealTimers();
});

test.each(scenarios)("stock Android disclosure trigger $id", async ({ id, family, host }) => {
  jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] });
  const onOpenChange = jest.fn<void, [boolean]>();
  const onValueChange = jest.fn<void, [string[]]>();
  const onClick = jest.fn();
  const siblingClick = jest.fn();
  let index = 0;
  const trace: unknown[] = [];

  function Fixture({ disabled }: { disabled: boolean }) {
    const trigger = {
      testID: "trigger",
      accessibilityLabel: "Disclosure trigger",
      nativeButton: host === "stock",
      render: host === "view" ? <View /> : undefined,
    };
    return (
      <View testID="surface">
        <Button testID="before" accessibilityLabel="Before trigger" onClick={siblingClick} />
        {family === "accordion" ? (
          <Accordion.Root<string> onValueChange={onValueChange}>
            <Accordion.Item value="alpha" disabled={disabled} onOpenChange={onOpenChange}>
              <Accordion.Header testID="trigger-parent">
                <Accordion.Trigger {...trigger} />
              </Accordion.Header>
              <Accordion.Panel testID="panel" />
            </Accordion.Item>
          </Accordion.Root>
        ) : family === "collapsible" ? (
          <Collapsible.Root testID="trigger-parent" disabled={disabled} onOpenChange={onOpenChange}>
            <Collapsible.Trigger {...trigger} />
            <Collapsible.Panel testID="panel" />
          </Collapsible.Root>
        ) : (
          <Button {...trigger} disabled={disabled} onClick={onClick} />
        )}
        <Button testID="after" accessibilityLabel="After trigger" onClick={siblingClick} />
      </View>
    );
  }

  const render = (disabled: boolean) =>
    React.act(async () =>
      fabric.renderer.render(<Fixture disabled={disabled} />, surface, null, true),
    );

  async function phase(label: string, action?: string, target = "trigger") {
    const file = id + "-" + index++;
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface")!, nodes);
    const tags = ["before", "trigger", "after", "panel"].flatMap((part) => find(part)?.tag ?? []);
    const trigger = find("trigger")!.tag;
    const commands = takePopupFocusCommands(fabric);
    write(file + "-send", {
      tree,
      commands,
      action,
      target: find(target)?.tag,
      trigger,
      key: "Tab",
      observeHosts: tags,
      observeTags: tags,
      observeAccessibility: [trigger],
    });
    const result = await read(file + "-receive");
    await fabric.dispatchBatch(
      result.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    await React.act(async () => jest.advanceTimersByTimeAsync(34));
    trace.push({
      label,
      commandCount: commands.length,
      ...result,
      triggerState: find("trigger")?.props?.accessibilityState,
      triggerFocusableProp: find("trigger")?.props?.focusable,
      openCalls: [...onOpenChange.mock.calls],
      valueCalls: [...onValueChange.mock.calls],
      buttonClicks: onClick.mock.calls.length,
    });
    return result;
  }

  async function tab(label: string, reverse = false) {
    if (reverse) await phase(label + " Shift down", "shift-down");
    const down = await phase(label + " Tab down", reverse ? "shift-tab-down" : "key-down");
    const up = await phase(label + " Tab up", reverse ? "shift-tab-up" : "key-up");
    if (reverse) await phase(label + " Shift up", "shift-up");
    return { down, up, reverse };
  }

  async function mouse(label: string) {
    const down = await phase(label + " mouse down", "mouse-down");
    const up = await phase(label + " mouse up", "mouse-up");
    return { down, up, settled: await phase(label + " settled") };
  }

  write(id + "-plan", {
    initialFocusReplay: true,
    tracePopupFocus: true,
    keepDisclosureTriggerEnabled: keepNativeEnabled,
  });
  try {
    await render(true);
    const trigger = find("trigger")!.tag;
    const before = find("before")!.tag;
    const after = find("after")!.tag;
    const disabledHit = (find("trigger-parent") ?? find("surface"))!.tag;
    const initial = await phase("disabled initial");
    const initiallyFocusable = find("trigger")?.props?.focusable;
    const start = await phase("focus before", "focus-from-touch", "before");
    const disabledForward = await tab("disabled forward");
    await phase("focus after for disabled reverse", "focus-from-touch", "after");
    const disabledReverse = await tab("disabled reverse", true);
    const disabledMouse = await mouse("initially disabled");
    const disabledState = find("trigger")?.props?.accessibilityState;
    const panelInitiallyClosed = !find("panel");
    const initialCalls = [
      onOpenChange.mock.calls.length,
      onValueChange.mock.calls.length,
      onClick.mock.calls.length,
    ];

    await render(false);
    const enabled = await phase("enabled same host");
    const enabledFocusable = find("trigger")?.props?.focusable;
    const restart = await phase("focus before after enabling", "focus-from-touch", "before");
    const enabledForward = [
      await tab("enabled forward to trigger"),
      await tab("enabled forward past trigger"),
    ];
    const enabledReverse = [
      await tab("enabled reverse to trigger", true),
      await tab("enabled reverse past trigger", true),
    ];
    const opened = await mouse("enabled");
    const openPanel = find("panel")?.tag;
    const expanded = find("trigger")?.props?.accessibilityState?.expanded;
    const closed = await mouse("enabled again");
    const collapsed = find("trigger")?.props?.accessibilityState?.expanded;

    await phase("focus before disabling", "focus-from-touch", "before");
    const focusedBeforeDisabling = await tab("focus trigger before disabling");
    await render(true);
    const disabledAgain = await phase("disabled again same host");
    const disabledAgainFocusable = find("trigger")?.props?.focusable;
    const recheck = await phase("focus before after disabling", "focus-from-touch", "before");
    const againForward = await tab("disabled again forward");
    await phase("focus after for disabled again reverse", "focus-from-touch", "after");
    const againReverse = await tab("disabled again reverse", true);
    const againMouse = await mouse("disabled again");

    for (const frame of [initial, enabled, disabledAgain]) {
      expect(frame).toMatchObject({
        genericKeys: false,
        imperativeFocus: false,
        imperativeEvents: false,
        pointerEvents,
        targetShown: true,
        windowFocused: true,
        observedHosts: {
          [trigger]: {
            ...initial.observedHosts[trigger],
            nativeClass: "ReactViewGroup",
            attached: true,
            shown: true,
          },
          [before]: initial.observedHosts[before],
          [after]: initial.observedHosts[after],
        },
      });
    }
    expect(new Set([before, trigger, after]).size).toBe(3);
    expect(find("trigger")!.tag).toBe(trigger);
    expect(focusedBeforeDisabling.up.focus).toBe(trigger);
    expect([start, restart, recheck].map((frame) => frame.focus)).toEqual([before, before, before]);
    const traversal = [
      disabledForward,
      disabledReverse,
      ...enabledForward,
      ...enabledReverse,
      againForward,
      againReverse,
    ];
    expect(traversal.map(({ up }) => up.focus)).toEqual([
      after,
      before,
      trigger,
      after,
      trigger,
      before,
      after,
      before,
    ]);
    for (const { down, up, reverse } of traversal) {
      expect(down.keyInput).toMatchObject({ action: 0, keyCode: 61, source: 257 });
      expect(up.keyInput).toMatchObject({
        action: 1,
        keyCode: 61,
        source: 257,
        downTime: down.keyInput?.downTime,
      });
      expect(Boolean(down.keyInput!.metaState & 1)).toBe(reverse);
      expect(up.focusIdentity).toBe(up.observedHosts[up.focus].identity);
    }
    expect([initial, enabled, disabledAgain].map((frame) => frame.targetEnabled)).toEqual([
      false,
      true,
      false,
    ]);
    expect([initiallyFocusable, enabledFocusable, disabledAgainFocusable]).toEqual([
      false,
      true,
      false,
    ]);
    expect([initial, enabled, disabledAgain].map((frame) => frame.targetFocusable)).toEqual([
      true,
      true,
      true,
    ]);
    expect(
      [initial, enabled, disabledAgain].map((frame) => frame.accessibility[trigger].enabled),
    ).toEqual([false, true, false]);

    const [left, top, width, height] = enabled.accessibility[trigger].bounds;
    expect(width).toBeGreaterThan(0);
    expect(height).toBeGreaterThan(0);
    for (const [{ down, up }, hit] of [
      [disabledMouse, disabledHit],
      [opened, trigger],
      [closed, trigger],
      [againMouse, disabledHit],
    ] as const) {
      const point = { x: left + width / 2, y: top + height / 2, source: 8194 };
      expect(down).toMatchObject({ hit, mouseInput: [{ ...point, buttons: 1 }] });
      expect(up).toMatchObject({
        hit,
        mouseInput: [{ ...point, buttons: 0, downTime: down.mouseInput[0].downTime }],
      });
      expect(down.events).toContainEqual(
        expect.objectContaining({ tag: hit, type: "topTouchStart" }),
      );
      expect(up.events).toContainEqual(expect.objectContaining({ tag: hit, type: "topTouchEnd" }));
    }
    expect(disabledState).toMatchObject({ disabled: true });
    expect(panelInitiallyClosed).toBe(true);
    expect(initialCalls).toEqual([0, 0, 0]);
    expect(siblingClick).not.toHaveBeenCalled();
    expect(onClick).toHaveBeenCalledTimes(family === "button" ? 2 : 0);
    if (family !== "button") {
      expect(expanded).toBe(true);
      expect(openPanel).toBeDefined();
      expect(opened.settled.visibleTags).toContain(openPanel);
      expect(collapsed).toBe(false);
      expect(closed.settled.visibleTags).not.toContain(openPanel);
      expect(onOpenChange.mock.calls.map(([value]) => value)).toEqual([true, false]);
      expect(find("panel")).toBeUndefined();
    }
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(
      family === "accordion" ? [["alpha"], []] : [],
    );
  } finally {
    write(id + "-trace", trace);
    write(id + "-" + index + "-send", { action: "done" });
  }
});
