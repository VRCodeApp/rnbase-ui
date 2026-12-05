import * as React from "react";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ViewProps } from "react-native";
import { fabric } from "#slider-keyboard-fabric";

const { View } = require("react-native") as typeof import("react-native");
const directory = process.env.RNBASE_SLIDER_KEY_EXCHANGE;
const verify = process.env.RNBASE_SLIDER_KEY_PHASE === "verify";
const manager = process.env.RNBASE_SLIDER_KEY_MANAGER ?? "current";
const legacy = manager === "legacy";
export const genericSliderKeys = process.env.RNBASE_SLIDER_GENERIC_KEYS === "1";
export const receivesSliderEnter = genericSliderKeys || !legacy;
const surface = 1;
const find = (id: string) => fabric.find(surface, id)!;

type Host = ReturnType<typeof find>;
type HostProps = Pick<
  ViewProps,
  | "testID"
  | "focusable"
  | "accessible"
  | "accessibilityRole"
  | "accessibilityActions"
  | "accessibilityState"
  | "accessibilityValue"
> & {
  inputTag?: number;
  sliderThumb?: boolean;
  sliderTabOnly?: boolean;
  skipKeyboardTab?: boolean;
};
type Tree = { name: string; tag: number; props: HostProps; children: Tree[] };
type FocusEvent = { type: "topBlur" | "topFocus"; target: string };
type FocusReplayEvent =
  | FocusEvent
  | { type: "topKeyDown" | "topKeyUp"; target: string; shiftKey: boolean };
type Command = { tag: number; name: string; args: unknown[] };
type Action =
  | { kind: "focus"; target: string }
  | { kind: "tab"; target: string | null; shiftKey: boolean }
  | { kind: "adjust"; target: string; actionName: "increment" | "decrement"; value: number }
  | { kind: "render"; target: string | null; tree: Tree; commands?: Command[] }
  | { kind: "enter"; target: string; phase: "down" | "repeat" | "up" | "cancel" }
  | {
      kind: "key";
      target: string;
      key: string;
      shiftKey: boolean;
      route: "adjustment" | "unregistered" | "outside";
    };
type KeyPayload = {
  key: string;
  shiftKey: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  target: number;
  focusedTag: number;
  timestamp?: number;
};
type Trial = {
  action: Action;
  before: string | null;
  after: string | null;
  afterProps?: string | null;
  events: {
    tag: number;
    type: string;
    payload: KeyPayload | { actionName: string } | { target: number };
  }[];
};

let plan:
  | {
      title: string;
      manager: string;
      tree: Tree;
      initialFocus: string | null;
      actions: Action[];
      nativeFocusEvents: boolean;
    }
  | undefined;
let path: string;
let trials: Trial[] | undefined;
let focused: string | null;
let hasNeighbors: boolean;

function readTree(host: Host): Tree {
  expect(["RCTView", "RnbaseSliderControl", "RnbaseHardwareKeyScope"]).toContain(host.name);
  const {
    testID,
    focusable,
    accessible,
    accessibilityRole,
    accessibilityActions,
    accessibilityState,
    accessibilityValue,
    inputTag,
    sliderThumb,
    sliderTabOnly,
    skipKeyboardTab,
  } = host.props as HostProps;
  return {
    name: host.name,
    tag: host.tag,
    props: {
      testID,
      focusable,
      accessible,
      accessibilityRole,
      accessibilityActions,
      accessibilityState,
      accessibilityValue,
      inputTag,
      sliderThumb,
      sliderTabOnly,
      skipKeyboardTab,
    },
    children: host.children.map(readTree),
  };
}

async function render(tree: React.ReactNode) {
  await React.act(async () =>
    fabric.renderer.render(
      <View testID="surface">
        {hasNeighbors && <View testID="before" focusable />}
        {tree}
        {hasNeighbors && <View testID="after" focusable />}
      </View>,
      surface,
      null,
      true,
    ),
  );
}

export async function mount(
  tree: React.ReactNode,
  { neighbors = true, nativeFocusEvents = false } = {},
) {
  hasNeighbors = neighbors;
  await render(tree);
  focused = hasNeighbors ? "before" : null;
  const title = expect.getState().currentTestName!;
  plan = {
    title,
    manager,
    tree: readTree(find("surface")),
    initialFocus: focused,
    actions: [],
    nativeFocusEvents,
  };
  if (directory) {
    path = join(directory, createHash("sha256").update(title).digest("hex").slice(0, 20));
    if (verify) {
      expect(JSON.parse(readFileSync(path + "-tree.json", "utf8")).tree).toEqual(
        JSON.parse(JSON.stringify(plan.tree)),
      );
      trials = JSON.parse(readFileSync(path + "-events.json", "utf8"));
    }
  }
}

afterEach(async () => {
  try {
    if (plan && directory && !verify) writeFileSync(path + "-tree.json", JSON.stringify(plan));
    if (trials) expect(plan?.actions).toHaveLength(trials.length);
  } finally {
    await React.act(async () => fabric.renderer.stopSurface(surface));
    fabric.reset();
    fabric.dispatchCommand.mockClear();
    plan = undefined;
    trials = undefined;
  }
});

function observe(action: Action) {
  const trial = trials?.[plan!.actions.length];
  plan!.actions.push(action);
  if (verify) {
    expect(trial).toBeDefined();
    expect(trial?.action).toEqual(JSON.parse(JSON.stringify(action)));
    expect(trial?.before).toBe(focused);
  }
  return trial;
}

async function moveFocus(action: Extract<Action, { kind: "tab" | "focus" }>) {
  const trial = observe(action);
  if (plan!.nativeFocusEvents) {
    const tab = genericSliderKeys && action.kind === "tab" ? action : null;
    const changes: FocusReplayEvent[] = [];
    if (tab && focused)
      changes.push({ type: "topKeyDown", target: focused, shiftKey: tab.shiftKey });
    if (action.target !== focused) {
      if (focused) changes.push({ type: "topBlur", target: focused });
      if (action.target) changes.push({ type: "topFocus", target: action.target });
    }
    if (tab && tab.target) {
      changes.push({ type: "topKeyUp", target: tab.target, shiftKey: tab.shiftKey });
    }
    await replayFocus(trial, action.target, changes);
    return;
  }
  if (trial) {
    expect(trial.events).toEqual([]);
    expect(trial.after).toBe(action.target);
  }
  const next = trial?.after ?? action.target;
  if (next === focused) return;
  if (focused) {
    await fabric.dispatch(surface, focused, "topBlur", { relatedTarget: next && find(next).tag });
  }
  if (next) {
    await fabric.dispatch(surface, next, "topFocus", {
      relatedTarget: focused && find(focused).tag,
    });
  }
  focused = next;
}

export function tabTo(target: string | null, shiftKey = false) {
  return moveFocus({ kind: "tab", target, shiftKey });
}

export function focusThumb(target: string) {
  return moveFocus({ kind: "focus", target });
}

async function replayFocus(
  trial: Trial | undefined,
  target: string | null,
  changes: FocusReplayEvent[],
  previous?: { name: string; tag: number },
) {
  const expected = changes.map((change) => {
    const { target: name, type } = change;
    const tag = name === previous?.name ? previous.tag : find(name).tag;
    const payload =
      "shiftKey" in change
        ? {
            target: tag,
            key: "Tab",
            code: "Tab",
            shiftKey: change.shiftKey,
            altKey: false,
            ctrlKey: false,
            metaKey: false,
          }
        : { target: tag };
    return { tag, type, payload };
  });
  if (trial) {
    expect(trial.after).toBe(target);
    const untimed = trial.events.map((event) => {
      if (!("key" in event.payload)) return event;
      const { timestamp, ...payload } = event.payload;
      expect(timestamp).toEqual(expect.any(Number));
      return { ...event, payload };
    });
    expect(untimed).toEqual(expected);
  }
  const mounted = (trial?.events ?? expected).flatMap((event, index) => {
    const node = fabric.find(surface, changes[index]!.target);
    return node?.tag === event.tag ? [{ node, type: event.type, payload: event.payload }] : [];
  });
  if (mounted.length > 0) await fabric.dispatchBatch(mounted);
  focused = target;
}

export async function updateSlider(
  tree: React.ReactNode,
  focusUpdate?: {
    target: string | null;
    events: FocusEvent[];
    afterProps?: string;
    blur?: string;
    onCommit?: () => void;
  },
) {
  const previous = focused ? { name: focused, tag: find(focused).tag } : undefined;
  fabric.dispatchCommand.mockClear();
  await render(tree);
  if (focusUpdate) {
    focusUpdate.onCommit?.();
    const commands = fabric.dispatchCommand.mock.calls.map(([node, name, args]) => ({
      tag: node.tag,
      name,
      args,
    }));
    const trial = observe({
      kind: "render",
      target: focusUpdate.target,
      tree: readTree(find("surface")),
      commands,
    });
    await replayFocus(trial, focusUpdate.target, focusUpdate.events, previous);
    if (trial) {
      expect(trial.afterProps).toBe(focusUpdate.afterProps ?? focusUpdate.target);
      expect(commands).toEqual(
        focusUpdate.blur ? [{ tag: find(focusUpdate.blur).tag, name: "blur", args: [] }] : [],
      );
    }
    return;
  }
  const trial = observe({ kind: "render", target: focused, tree: readTree(find("surface")) });
  if (trial) {
    expect(trial.events).toEqual([]);
    expect(trial.after).toBe(focused);
  }
}

export async function adjustThumb(
  target: string,
  actionName: "increment" | "decrement",
  value: number,
) {
  const trial = observe({ kind: "adjust", target, actionName, value });
  if (trial) {
    expect(trial.after).toBe(focused);
    expect(trial.events).toEqual([
      { tag: find(target).tag, type: "topAccessibilityAction", payload: { actionName } },
    ]);
  }
  await fabric.dispatch(
    surface,
    target,
    "topAccessibilityAction",
    trial?.events[0]?.payload ?? {
      actionName,
    },
  );
}

export async function keyDown(
  target: string,
  key: string,
  shiftKey = false,
  route: Extract<Action, { kind: "key" }>["route"] = "adjustment",
) {
  expect(focused).toBe(target);
  const trial = observe({ kind: "key", target, key, shiftKey, route });
  const tag = find(target).tag;
  const expected = {
    key,
    shiftKey,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    target: tag,
    focusedTag: tag,
  };
  if (trial) {
    expect(trial.after).toBe(target);
    if (route === "adjustment") {
      expect(trial.events.map(({ type, tag: eventTag }) => [type, eventTag])).toEqual([
        ["topKeyDown", tag],
        ["topKeyUp", tag],
      ]);
      for (const event of trial.events) {
        const { focusedTag, ...stock } = expected;
        expect(event.payload).toMatchObject(genericSliderKeys ? stock : { ...stock, focusedTag });
        await fabric.dispatch(surface, target, event.type, event.payload);
      }
      return trial.events[0]!.payload;
    }
    expect(trial.events).toEqual([]);
  }
  if (route !== "outside") {
    // Extra thumbs are unregistered. Check their handler even when the host supplies a key.
    await fabric.dispatch(surface, target, "topKeyDown", expected);
  }
  return expected;
}

export async function enterPhase(
  target: string,
  phase: Extract<Action, { kind: "enter" }>["phase"],
  registeredThumb = true,
) {
  expect(focused).toBe(target);
  const trial = observe({ kind: "enter", target, phase });
  const tag = find(target).tag;
  const expected = {
    target: tag,
    key: "Enter",
    code: "Enter",
    shiftKey: false,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    ...(!genericSliderKeys && { focusedTag: tag, repeat: phase === "repeat" }),
  };
  const types = [];
  const keyAvailable = genericSliderKeys || (registeredThumb && !legacy);
  if (keyAvailable && (phase !== "cancel" || genericSliderKeys)) {
    types.push(phase === "down" || phase === "repeat" ? "topKeyDown" : "topKeyUp");
  }
  if (phase === "up") types.push("topClick");

  if (trial) {
    expect(trial.after).toBe(target);
    expect(trial.events.map(({ type, tag: eventTag }) => [type, eventTag])).toEqual(
      types.map((type) => [type, tag]),
    );
    for (const event of trial.events) {
      if (event.type !== "topClick") expect(event.payload).toMatchObject(expected);
      await fabric.dispatch(surface, target, event.type, event.payload);
    }
  } else {
    // Renderer-only runs use the expected payload shape. Mounted verification replays
    // only events emitted by the Android window for this phase.
    for (const type of types) {
      await fabric.dispatch(surface, target, type, type === "topClick" ? {} : expected);
    }
  }
}

export function expectValue(target: string, now: number) {
  expect(find(target).props).toMatchObject({
    accessibilityRole: "adjustable",
    accessibilityValue: { now },
  });
}
