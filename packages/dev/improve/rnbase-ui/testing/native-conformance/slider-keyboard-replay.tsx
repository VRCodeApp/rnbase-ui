import * as React from "react";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ViewProps } from "react-native";
import { fabric } from "#slider-keyboard-fabric";

const { View } = require("react-native") as typeof import("react-native");
const directory = process.env.RNBASE_SLIDER_KEY_EXCHANGE;
const verify = process.env.RNBASE_SLIDER_KEY_PHASE === "verify";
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
> & { inputTag?: number; sliderThumb?: boolean; skipKeyboardTab?: boolean };
type Tree = { name: string; tag: number; props: HostProps; children: Tree[] };
type Action =
  | { kind: "focus"; target: string }
  | { kind: "tab"; target: string | null; shiftKey: boolean }
  | { kind: "adjust"; target: string; actionName: "increment" | "decrement"; value: number }
  | { kind: "render"; target: string | null; tree: Tree }
  | {
      kind: "key";
      target: string;
      key: string;
      shiftKey: boolean;
      route: "adjustment" | "generic" | "unregistered" | "outside";
    };
type KeyPayload = {
  key: string;
  shiftKey: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  target: number;
  focusedTag: number;
};
type Trial = {
  action: Action;
  before: string | null;
  after: string | null;
  events: { tag: number; type: string; payload: KeyPayload | { actionName: string } }[];
};

let plan: { title: string; tree: Tree; initialFocus: string | null; actions: Action[] } | undefined;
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

export async function mount(tree: React.ReactNode, { neighbors = true } = {}) {
  hasNeighbors = neighbors;
  await render(tree);
  focused = hasNeighbors ? "before" : null;
  const title = expect.getState().currentTestName!;
  plan = { title, tree: readTree(find("surface")), initialFocus: focused, actions: [] };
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

export async function updateSlider(tree: React.ReactNode) {
  await render(tree);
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
        expect(event.payload).toMatchObject(expected);
        await fabric.dispatch(surface, target, event.type, event.payload);
      }
      return trial.events[0]!.payload;
    }
    if (route === "generic") {
      expect(trial.events.map(({ type, tag: eventTag }) => [type, eventTag])).toEqual([
        ["topClick", tag],
      ]);
      await fabric.dispatch(surface, target, "topClick", trial.events[0]!.payload);
    } else {
      expect(trial.events).toEqual([]);
    }
  }
  if (route !== "outside") {
    // Enter and extra thumbs have no adjustment relay. Also exercise the
    // public handler when a host supplies the ordinary RN keyboard event.
    await fabric.dispatch(surface, target, "topKeyDown", expected);
  }
  return expected;
}

export function expectValue(target: string, now: number) {
  expect(find(target).props).toMatchObject({
    accessibilityRole: "adjustable",
    accessibilityValue: { now },
  });
}
