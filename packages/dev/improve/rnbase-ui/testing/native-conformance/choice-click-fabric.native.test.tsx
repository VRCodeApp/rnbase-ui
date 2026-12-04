import * as React from "react";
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
type Phase = {
  type: string;
  payload: {
    target: number;
    pointerId?: number;
    timestamp: number;
    touches?: { target: number }[];
    changedTouches?: { target: number }[];
  };
};
const mouse = require(
  process.env.RNBASE_CHOICE_CLICK_EVENTS ??
    "./android-drawer-text-selection/choice-click-events.json",
) as Record<"default" | "enabled", Phase[]>;

async function dispatchPhase(phase: Phase, id = "control") {
  const target = fabric.find(surface, id)!.tag;
  const payload = { ...phase.payload, target };
  for (const field of ["touches", "changedTouches"] as const) {
    if (payload[field]) payload[field] = payload[field].map((touch) => ({ ...touch, target }));
  }
  await fabric.dispatch(surface, id, phase.type, payload);
}

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

async function click(name: "Checkbox" | "Switch" | "Radio", nativeButton: boolean, stop: boolean) {
  for (const route of ["click", "enabled", "default"] as const) {
    const change = jest.fn();
    const capture = jest.fn();
    const parent = jest.fn();
    const child = jest.fn((event: { stopPropagation(): void }) => {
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
      <View key={route} onClickCapture={capture} onClick={parent}>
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
      for (const phase of mouse[route]) await dispatchPhase(phase);
    }
    expect(capture).toHaveBeenCalledTimes(route === "default" ? 0 : 1);
    expect(child).toHaveBeenCalledTimes(1);
    expect(parent).toHaveBeenCalledTimes(route === "default" || stop ? 0 : 1);
    expect(change).toHaveBeenCalledTimes(1);
    expect(change.mock.calls[0][0]).toBe(name === "Radio" ? "a" : true);
    if (route === "click") expect(capture.mock.calls[0][0] === child.mock.calls[0][0]).toBe(true);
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
    const parent = jest.fn();
    const change = jest.fn();
    await React.act(async () =>
      fabric.renderer.render(
        <RadioGroup onValueChange={change}>
          <Pressable onPress={parent}>
            <Radio.Root testID="control" value="a" />
          </Pressable>
        </RadioGroup>,
        surface,
        null,
        true,
      ),
    );
    for (const phase of mouse.enabled) await dispatchPhase(phase);
    expect(change).toHaveBeenCalledTimes(1);
    expect(fabric.find(surface, "control")?.props).toHaveProperty(
      "accessibilityState.checked",
      true,
    );
    expect(parent).not.toHaveBeenCalled();
  });
});
