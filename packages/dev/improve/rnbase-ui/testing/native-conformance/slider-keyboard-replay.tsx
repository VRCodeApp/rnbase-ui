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
  | "accessibilityState"
  | "accessibilityValue"
>;
type Tree = { tag: number; props: HostProps; children: Tree[] };
type Action =
  | { kind: "focus"; target: string }
  | { kind: "tab"; target: string; shiftKey: boolean }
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
  before: string;
  after: string;
  events: { tag: number; type: string; payload: KeyPayload }[];
};

let plan: { title: string; tree: Tree; actions: Action[] } | undefined;
let path: string;
let trials: Trial[] | undefined;
let focused: string;

function readTree(host: Host): Tree {
  expect(host.name).toBe("RCTView");
  const {
    testID,
    focusable,
    accessible,
    accessibilityRole,
    accessibilityState,
    accessibilityValue,
  } = host.props as ViewProps;
  return {
    tag: host.tag,
    props: {
      testID,
      focusable,
      accessible,
      accessibilityRole,
      accessibilityState,
      accessibilityValue,
    },
    children: host.children.map(readTree),
  };
}

export async function mount(tree: React.ReactNode) {
  await React.act(async () =>
    fabric.renderer.render(
      <View testID="surface">
        <View testID="before" focusable />
        {tree}
        <View testID="after" focusable />
      </View>,
      surface,
      null,
      true,
    ),
  );
  focused = "before";
  const title = expect.getState().currentTestName!;
  plan = { title, tree: readTree(find("surface")), actions: [] };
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
    plan = undefined;
    trials = undefined;
  }
});

function observe(action: Action) {
  const trial = trials?.[plan!.actions.length];
  plan!.actions.push(action);
  if (verify) {
    expect(trial).toBeDefined();
    expect(trial?.action).toEqual(action);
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
  await fabric.dispatch(surface, focused, "topBlur", { relatedTarget: find(next).tag });
  await fabric.dispatch(surface, next, "topFocus", { relatedTarget: find(focused).tag });
  focused = next;
}

export function tabTo(target: string, shiftKey = false) {
  return moveFocus({ kind: "tab", target, shiftKey });
}

export function focusThumb(target: string) {
  return moveFocus({ kind: "focus", target });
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
