import * as React from "react";
import { readFileSync, writeFileSync } from "node:fs";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/Utilities/Platform", () =>
  jest.requireActual("react-native/Libraries/Utilities/Platform.android"),
);
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

type Contact = { target: number; targetSurface?: number; timestamp: number; identifier?: number };
type Phase = {
  type: string;
  payload: Contact & { changedTouches?: Contact[]; touches?: Contact[] };
};
type Trial = { events: Phase[]; modifiers?: number };
type Identity = [surface: number, target: number, pointer: number, timestamp: number];
type Mode = "default" | "pointer";
type Choice = "checkbox" | "switch" | "radio";

let pending: { identity: Identity; modifiers: number } | undefined;
const consumeReleaseModifiers = jest.fn((...identity: Identity) => {
  if (!pending || !identity.every((part, index) => part === pending?.identity[index])) return -1;
  const { modifiers } = pending;
  pending = undefined;
  return modifiers;
});

const fabric = createFabricHarness();
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { NativeModules, View } = require("react-native") as typeof import("react-native");
// Supply the Java interop method's recorded response through React Native's module registry.
const loadMouseModifiers = jest.fn(() => ({ consumeReleaseModifiers }));
Object.defineProperty(NativeModules, "RnbaseMouseModifiers", { get: loadMouseModifiers });
const { Checkbox } =
  require("@rnbase-ui/react/checkbox") as typeof import("@rnbase-ui/react/checkbox");
const { Switch } = require("@rnbase-ui/react/switch") as typeof import("@rnbase-ui/react/switch");
const { Radio } = require("@rnbase-ui/react/radio") as typeof import("@rnbase-ui/react/radio");
const { RadioGroup } =
  require("@rnbase-ui/react/radio-group") as typeof import("@rnbase-ui/react/radio-group");

const surface = 1;
const hostsFile = process.env.RNBASE_CHOICE_MODIFIER_HOSTS;
const receiptFile = process.env.RNBASE_CHOICE_MODIFIER_EVENTS;
const live = receiptFile
  ? (JSON.parse(readFileSync(receiptFile, "utf8")) as {
      surface: number;
      cases: Record<string, Trial>;
    })
  : undefined;
const offline = require("#android-choice-modifier-events") as Record<string, Trial>;
const hosts: Record<string, { target: number; parent: number; descendant?: number }> = {};

beforeAll(async () => {
  // The first stock Pressable mount initializes Fabric's native view and responder modules.
  await React.act(async () => fabric.renderer.render(<Checkbox.Root />, surface, null, true));
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
}, 180_000);

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  pending = undefined;
});

afterAll(() => {
  if (hostsFile) writeFileSync(hostsFile, JSON.stringify({ surface, cases: hosts }));
  if (live) {
    expect(live.surface).toBe(surface);
    expect(Object.keys(hosts).sort()).toEqual(Object.keys(live.cases).sort());
  }
});

function retarget(payload: Phase["payload"], target: number) {
  const update = (contact: Contact) => ({ ...contact, target });
  return {
    ...update(payload),
    ...(payload.changedTouches && { changedTouches: payload.changedTouches.map(update) }),
    ...(payload.touches && { touches: payload.touches.map(update) }),
  };
}

async function check(choice: Choice, mode: Mode, scenario: string, mask?: number) {
  const id = `${choice}/${mode}/${scenario}`;
  const stopped = scenario === "stop";
  const prevented = scenario === "prevent-default";
  const canceled = scenario === "details-cancel";
  const keyboard = scenario === "keyboard";
  const click = jest.fn(
    (event: {
      stopPropagation(): void;
      preventDefault(): void;
      isDefaultPrevented(): boolean;
      isPropagationStopped(): boolean;
      nativeEvent: unknown;
    }) => {
      if (stopped) event.stopPropagation();
      if (prevented) event.preventDefault();
    },
  );
  const change = jest.fn(
    (_value: string | boolean, details: { cancel(): void; event: unknown }) => {
      if (canceled) details.cancel();
      return details;
    },
  );
  const capture = jest.fn();
  const bubble = jest.fn();
  const touchEnd = jest.fn();
  const props = { testID: "choice", onClick: click };
  const child = stopped ? <View testID="descendant" /> : undefined;
  const element =
    choice === "checkbox" ? (
      <Checkbox.Root {...props} onCheckedChange={change}>
        {child}
      </Checkbox.Root>
    ) : choice === "switch" ? (
      <Switch.Root {...props} onCheckedChange={change}>
        {child}
      </Switch.Root>
    ) : (
      <Radio.Root {...props} value="a">
        {child}
      </Radio.Root>
    );
  const parent = (
    <View testID="parent" onClickCapture={capture} onClick={bubble} onTouchEnd={touchEnd}>
      {element}
    </View>
  );
  await React.act(async () =>
    fabric.renderer.render(
      choice === "radio" ? (
        <RadioGroup key={id} onValueChange={change}>
          {parent}
        </RadioGroup>
      ) : (
        React.cloneElement(parent, { key: id })
      ),
      surface,
      null,
      true,
    ),
  );
  const tag = (testID: string) => {
    const node = fabric.find(surface, testID);
    expect(node?.name).toBe("RCTView");
    return node!.tag;
  };
  const targetId = stopped ? "descendant" : "choice";
  const target = tag(targetId);
  hosts[id] = {
    target: tag("choice"),
    parent: tag("parent"),
    ...(stopped && { descendant: target }),
  };
  expect(fabric.find(surface, "parent")!.children.map((node) => node.tag)).toEqual([
    hosts[id].target,
  ]);
  if (stopped) {
    expect(fabric.find(surface, "choice")!.children.map((node) => node.tag)).toContain(target);
  }
  expect(loadMouseModifiers).toHaveBeenCalledTimes(1);
  if (hostsFile) return;

  const trial = live ? live.cases[id] : offline[`${mode}/${scenario}`];
  expect(trial).toBeDefined();
  expect(trial!.modifiers).toBe(mask);
  const phases = trial!.events.map((phase) => ({
    ...phase,
    payload: live ? phase.payload : retarget(phase.payload, target),
  }));
  const end = phases.find((phase) => phase.type === "topTouchEnd")?.payload;
  let identity: Identity | undefined;
  if (end) {
    expect(end.targetSurface).toBe(surface);
    expect(end.identifier).toEqual(expect.any(Number));
    expect(end).not.toHaveProperty("shiftKey");
    identity = [surface, target, end.identifier!, end.timestamp];
  }
  const checked = () => fabric.find(surface, "choice")?.props;
  expect(checked()).toHaveProperty("accessibilityState.checked", false);
  consumeReleaseModifiers.mockClear();
  if (keyboard) await fabric.dispatch(surface, targetId, "topFocus");
  for (const { type, payload } of phases) {
    expect(payload.target).toBe(target);
    for (const contact of [...(payload.changedTouches ?? []), ...(payload.touches ?? [])]) {
      expect(contact.target).toBe(target);
      expect(contact.targetSurface).toBe(surface);
    }
    if (
      type === "topTouchEnd" &&
      identity &&
      trial!.modifiers !== undefined &&
      trial!.modifiers >= 0
    ) {
      pending = { identity, modifiers: trial!.modifiers };
    }
    await fabric.dispatch(surface, targetId, type, payload);
    if (type === "topTouchStart" || type === "topPointerDown" || type === "topKeyDown") {
      expect(click).not.toHaveBeenCalled();
      expect(change).not.toHaveBeenCalled();
    }
  }
  expect(click).toHaveBeenCalledTimes(1);
  expect(capture).toHaveBeenCalledTimes(mode === "pointer" && !keyboard ? 1 : 0);
  expect(bubble).toHaveBeenCalledTimes(mode === "pointer" && !keyboard && !stopped ? 1 : 0);
  const event = click.mock.calls[0][0];
  expect(event.isDefaultPrevented()).toBe(prevented);
  expect(event.isPropagationStopped()).toBe(stopped);
  expect(change).toHaveBeenCalledTimes(prevented ? 0 : 1);
  if (!prevented) {
    expect(change.mock.calls[0][0]).toBe(choice === "radio" ? "a" : true);
    expect(change.mock.calls[0][1].event).toBe(event.nativeEvent);
    if (scenario === "shift-held") {
      expect(change.mock.results[0].value).toHaveProperty("event.shiftKey", true);
    }
    if (mask !== undefined && mask >= 0) {
      expect(event.nativeEvent).toMatchObject({
        ...end,
        shiftKey: Boolean(mask & 1),
        ctrlKey: Boolean(mask & 2),
        altKey: Boolean(mask & 4),
        metaKey: Boolean(mask & 8),
      });
    } else if (keyboard) {
      expect(event.nativeEvent).toMatchObject({ key: " ", shiftKey: false });
    } else {
      expect(event.nativeEvent).toEqual(end);
      expect(event.nativeEvent).not.toHaveProperty("shiftKey");
    }
  }
  if (end) {
    expect(touchEnd).toHaveBeenCalledTimes(1);
    expect(touchEnd.mock.calls[0][0].nativeEvent).toEqual(end);
  }
  expect(consumeReleaseModifiers.mock.calls).toEqual(identity ? [identity] : []);
  expect(checked()).toHaveProperty("accessibilityState.checked", !prevented && !canceled);
}

async function checkMouseRelease(choice: Choice, scenario: string, mask: number) {
  for (const mode of ["default", "pointer"] as const) {
    await check(choice, mode, scenario, mask);
  }
}

describe("<Checkbox.Root /> › interactions", () => {
  it("should report keyboard modifier event properties when calling onCheckedChange", () =>
    checkMouseRelease("checkbox", "shift-held", 1));
});

describe("<Switch.Root /> › prop: onCheckedChange", () => {
  it("should report keyboard modifier event properties when calling onCheckedChange", () =>
    checkMouseRelease("switch", "shift-held", 1));
});

describe("<RadioGroup /> › prop: onValueChange", () => {
  it("should report keyboard modifier event properties when calling onCheckedChange", () =>
    checkMouseRelease("radio", "shift-held", 1));
});

describe("Android choice modifier delivery", () => {
  for (const choice of ["checkbox", "switch", "radio"] as const) {
    it.each([
      ["shift-released", 0],
      ["shift-pressed", 1],
      ["plain", 0],
      ["control", 2],
      ["alt", 4],
      ["meta", 8],
    ] as const)(`reports %s at mouse release on ${choice}`, (scenario, mask) =>
      checkMouseRelease(choice, scenario, mask),
    );
  }

  it("keeps finger and Space activation separate from mouse modifiers", async () => {
    for (const mode of ["default", "pointer"] as const) {
      await check("checkbox", mode, "finger", -1);
      await check("checkbox", mode, "keyboard");
    }
  });

  it("preserves choice cancellation and parent propagation on the original responder event", async () => {
    for (const mode of ["default", "pointer"] as const) {
      await check("checkbox", mode, "details-cancel", 1);
      await check("checkbox", mode, "prevent-default", 1);
      await check("checkbox", mode, "stop", 1);
    }
  });
});
