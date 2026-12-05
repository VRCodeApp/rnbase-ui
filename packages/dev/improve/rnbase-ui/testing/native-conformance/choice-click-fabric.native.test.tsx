import * as React from "react";
import { readFileSync, writeFileSync } from "node:fs";
import { dispatchMousePhase, mouse, type MousePhase } from "#android-choice-mouse";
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

const fabric = createFabricHarness();
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { Pressable, View } = require("react-native") as typeof import("react-native");
const { Checkbox } =
  require("@rnbase-ui/react/checkbox") as typeof import("@rnbase-ui/react/checkbox");
const { Switch } = require("@rnbase-ui/react/switch") as typeof import("@rnbase-ui/react/switch");
const { Radio } = require("@rnbase-ui/react/radio") as typeof import("@rnbase-ui/react/radio");
const { RadioGroup } =
  require("@rnbase-ui/react/radio-group") as typeof import("@rnbase-ui/react/radio-group");
const surface = 1;
const hostsFile = process.env.RNBASE_CHOICE_MODIFIER_HOSTS;
const eventsFile = process.env.RNBASE_CHOICE_MODIFIER_EVENTS;
const hosts: Record<string, { target: number; parent: number }> = {};
const captured = eventsFile
  ? (JSON.parse(readFileSync(eventsFile, "utf8")) as {
      surface: number;
      cases: Record<string, { events: MousePhase[] }>;
    })
  : undefined;

function dispatchPhase(phase: MousePhase, id = "control") {
  return dispatchMousePhase(fabric, surface, id, phase);
}

function mouseTrial(name: string, route: "default" | "enabled") {
  const id = `${name}/${route === "enabled" ? "pointer" : "default"}/plain`;
  hosts[id] = {
    target: fabric.find(surface, "control")!.tag,
    parent: fabric.find(surface, "ancestor")!.tag,
  };
  if (hostsFile) return undefined;
  return captured ? captured.cases[id].events : mouse[route];
}

function deliverMousePhase(phase: MousePhase) {
  if (!captured) return dispatchPhase(phase);
  expect(phase.payload.target).toBe(fabric.find(surface, "control")!.tag);
  return fabric.dispatch(surface, "control", phase.type, phase.payload);
}

afterAll(() => {
  if (hostsFile) writeFileSync(hostsFile, JSON.stringify({ surface, cases: hosts }));
  if (captured) {
    expect(captured.surface).toBe(surface);
    expect(Object.keys(captured.cases).sort()).toEqual(Object.keys(hosts).sort());
  }
});

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

async function click(name: "Checkbox" | "Switch" | "Radio", nativeButton: boolean, stop: boolean) {
  for (const route of ["click", "default", "enabled"] as const) {
    const change = jest.fn();
    const capture = jest.fn();
    const parent = jest.fn();
    const touchEnd = jest.fn();
    const child = jest.fn((event: { stopPropagation(): void; nativeEvent: unknown }) => {
      if (stop) event.stopPropagation();
    });
    const props = {
      testID: "control",
      nativeButton,
      render: nativeButton ? <Pressable /> : undefined,
      onClick: child,
    };
    const Control = name === "Checkbox" ? Checkbox.Root : Switch.Root;
    const control =
      name === "Radio" ? (
        <Radio.Root {...props} value="a" />
      ) : (
        <Control {...props} onCheckedChange={change} />
      );
    const ancestor = (
      <View
        key={route}
        testID="ancestor"
        onClickCapture={capture}
        onClick={parent}
        onTouchEnd={touchEnd}
      >
        {control}
      </View>
    );
    await React.act(async () =>
      fabric.renderer.render(
        name === "Radio" ? (
          <RadioGroup key={route} onValueChange={change}>
            {ancestor}
          </RadioGroup>
        ) : (
          ancestor
        ),
        surface,
        null,
        true,
      ),
    );
    const host = () => fabric.find(surface, "control");
    expect(host()?.props).toHaveProperty("accessibilityState.checked", false);
    if (route === "click") {
      await fabric.dispatch(surface, "control", "topClick");
    } else {
      const phases = mouseTrial(`${name}-${nativeButton}-${stop ? "stop" : "bubble"}`, route);
      if (!phases) continue;
      let released = false;
      let compatibilityClick = false;
      for (const phase of phases) {
        await deliverMousePhase(phase);
        if (phase.type === "topTouchEnd") released = true;
        if (phase.type === "topClick") compatibilityClick = true;
        expect(child).toHaveBeenCalledTimes(Number(released));
        expect(change).toHaveBeenCalledTimes(Number(released));
        expect(touchEnd).toHaveBeenCalledTimes(Number(released));
        expect(capture).toHaveBeenCalledTimes(Number(compatibilityClick));
        expect(parent).toHaveBeenCalledTimes(Number(compatibilityClick && !stop));
        expect(host()?.props).toHaveProperty("accessibilityState.checked", released);
      }
      expect(child.mock.calls[0][0].nativeEvent).toHaveProperty("changedTouches");
    }
    expect(capture).toHaveBeenCalledTimes(route === "default" ? 0 : 1);
    expect(touchEnd).toHaveBeenCalledTimes(route === "click" ? 0 : 1);
    expect(child).toHaveBeenCalledTimes(1);
    expect(parent).toHaveBeenCalledTimes(route === "default" || stop ? 0 : 1);
    expect(change).toHaveBeenCalledTimes(1);
    expect(change.mock.calls[0][0]).toBe(name === "Radio" ? "a" : true);
    expect(change.mock.calls[0][1].event).toBe(child.mock.calls[0][0].nativeEvent);
    if (route !== "click") expect(change.mock.calls[0][1].event).not.toHaveProperty("shiftKey");
    if (route === "click") expect(capture.mock.calls[0][0] === child.mock.calls[0][0]).toBe(true);
    if (route === "enabled") {
      expect(capture.mock.calls[0][0].nativeEvent).toHaveProperty("pointerType", "mouse");
    }
    if (parent.mock.calls.length) {
      expect(parent.mock.calls[0][0] === capture.mock.calls[0][0]).toBe(true);
    }
    expect(host()?.props).toHaveProperty("accessibilityState.checked", true);
  }
}

describe("<Checkbox.Root /> › prop: onClick", () => {
  it.each([false, true])(
    "propagates a single click event to ancestors per user click (nativeButton=%s)",
    (nativeButton) => click("Checkbox", nativeButton, false),
  );
  it.each([false, true])(
    "does not propagate to ancestors when stopPropagation() is called (nativeButton=%s)",
    (nativeButton) => click("Checkbox", nativeButton, true),
  );
});

describe("<Switch.Root /> › prop: onClick", () => {
  it.each([false, true])(
    "propagates a single click event to ancestors per user click (nativeButton=%s)",
    (nativeButton) => click("Switch", nativeButton, false),
  );
  it.each([false, true])(
    "does not propagate to ancestors when stopPropagation() is called (nativeButton=%s)",
    (nativeButton) => click("Switch", nativeButton, true),
  );
});

describe("<Radio.Root /> › prop: onClick", () => {
  it.each([false, true])(
    "propagates a single click event to ancestors per user click (nativeButton=%s)",
    (nativeButton) => click("Radio", nativeButton, false),
  );
  it.each([false, true])(
    "does not propagate to ancestors when stopPropagation() is called (nativeButton=%s)",
    (nativeButton) => click("Radio", nativeButton, true),
  );
});

describe("Android choice click delivery", () => {
  it("consumes only the matching pointer click after a stopped release", async () => {
    const parent = jest.fn();
    const capture = jest.fn();
    const change = jest.fn();
    await React.act(async () =>
      fabric.renderer.render(
        <View onClick={parent}>
          <Checkbox.Root
            testID="control"
            onCheckedChange={change}
            onClickCapture={capture}
            onClick={(event) => event.stopPropagation()}
          >
            <View testID="descendant" />
          </Checkbox.Root>
        </View>,
        surface,
        null,
        true,
      ),
    );
    for (const phase of mouse.enabled.slice(0, -1)) await dispatchPhase(phase);
    expect(change).toHaveBeenCalledTimes(1);
    const click = mouse.enabled.at(-1)!;
    expect(click.type).toBe("topClick");
    await dispatchPhase({
      ...click,
      payload: { ...click.payload, timestamp: click.payload.timestamp + 1 },
    });
    await dispatchPhase({
      ...click,
      payload: { ...click.payload, pointerId: click.payload.pointerId! + 1 },
    });
    await dispatchPhase(click, "descendant");
    expect(parent).toHaveBeenCalledTimes(3);
    await fabric.dispatch(surface, "control", "topClick", {
      pointerId: click.payload.pointerId,
      timestamp: click.payload.timestamp,
    });
    expect(change).toHaveBeenCalledTimes(2);
    await dispatchPhase(click);
    expect(parent).toHaveBeenCalledTimes(3);
    await dispatchPhase(click);
    expect(parent).toHaveBeenCalledTimes(4);
    expect(capture).toHaveBeenCalledTimes(6);
    expect(change).toHaveBeenCalledTimes(2);
  });

  it("keeps a nested radio press on the inner Pressable", async () => {
    for (const nativeButton of [false, true]) {
      for (const route of ["default", "enabled"] as const) {
        const parent = jest.fn();
        const child = jest.fn();
        const change = jest.fn();
        const name = `nested-radio-${nativeButton}`;
        await React.act(async () =>
          fabric.renderer.render(
            <RadioGroup key={`${name}/${route}`} onValueChange={change}>
              <Pressable testID="ancestor" onPress={parent}>
                <Radio.Root
                  testID="control"
                  value="a"
                  nativeButton={nativeButton}
                  render={nativeButton ? <Pressable /> : undefined}
                  onClick={child}
                />
              </Pressable>
            </RadioGroup>,
            surface,
            null,
            true,
          ),
        );
        const phases = mouseTrial(name, route);
        if (!phases) continue;
        for (const phase of phases) await deliverMousePhase(phase);
        expect(child).toHaveBeenCalledTimes(1);
        expect(change).toHaveBeenCalledTimes(1);
        expect(fabric.find(surface, "control")?.props).toHaveProperty(
          "accessibilityState.checked",
          true,
        );
        expect(parent).not.toHaveBeenCalled();
      }
    }
  });

  it.each(["default", "enabled"] as const)(
    "keeps stock Pressable and ancestor View activation separate in %s mouse mode",
    async (route) => {
      const press = jest.fn();
      const click = jest.fn();
      const touchEnd = jest.fn();
      await React.act(async () =>
        fabric.renderer.render(
          <View testID="ancestor" onClick={click} onTouchEnd={touchEnd}>
            <Pressable testID="control" onPress={press} />
          </View>,
          surface,
          null,
          true,
        ),
      );
      const phases = mouseTrial("stock-pressable", route);
      if (!phases) return;
      for (const phase of phases) await deliverMousePhase(phase);
      expect(press).toHaveBeenCalledTimes(1);
      expect(touchEnd).toHaveBeenCalledTimes(1);
      expect(click).toHaveBeenCalledTimes(route === "enabled" ? 1 : 0);
    },
  );
});
