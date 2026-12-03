import * as React from "react";
import { createFabricHarness, type FabricHost } from "@-/dev.improve.rnbase-ui.testing.native";
import type { Slider as SliderTypes } from "@rnbase-ui/react/slider";
import type { ViewProps } from "react-native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const react = jest.requireActual<typeof React>("react");
  const scope = "RnbaseHardwareKeyScope";
  return new Proxy(native, {
    get(target, name, receiver) {
      if (name === "Platform") return { ...native.Platform, OS: "android" };
      if (name === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (viewName: string) =>
            viewName === scope || native.UIManager.hasViewManagerConfig(viewName),
          getViewManagerConfig: (viewName: string) =>
            viewName === scope
              ? {
                  NativeProps:
                    process.env.RNBASE_SLIDER_KEY_MANAGER === "legacy"
                      ? { menuBindings: "Array" }
                      : { menuBindings: "Array", sliderThumb: "boolean" },
                }
              : native.UIManager.getViewManagerConfig(viewName),
        };
      }
      if (name === "requireNativeComponent") {
        return (viewName: string) =>
          viewName === scope
            ? ({
                inputTag,
                sliderThumb,
                ...props
              }: import("react-native").ViewProps & { inputTag: number; sliderThumb: boolean }) =>
                react.createElement(native.View, {
                  ...props,
                  testID: sliderThumb ? `slider-keys-${inputTag}` : "other-key-scope",
                })
            : native.requireNativeComponent(viewName);
      }
      return Reflect.get(target, name, receiver);
    },
  });
});

const fabric = createFabricHarness({ viewFocus: true });
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);

const { Field } = require("@rnbase-ui/react/field") as typeof import("@rnbase-ui/react/field");
const { Slider } = require("@rnbase-ui/react/slider") as typeof import("@rnbase-ui/react/slider");
const { DirectionProvider } =
  require("@rnbase-ui/react/direction-provider") as typeof import("@rnbase-ui/react/direction-provider");

const surface = 1;
const legacy = process.env.RNBASE_SLIDER_KEY_MANAGER === "legacy";
type Direction = React.ComponentProps<typeof DirectionProvider>["direction"];
type KeyEvent = Parameters<NonNullable<SliderTypes.Thumb.Props["onKeyDown"]>>[0];
type ActionEvent = Parameters<NonNullable<SliderTypes.Thumb.Props["onAccessibilityAction"]>>[0];

function mount(tree: React.ReactNode) {
  return React.act(async () => fabric.renderer.render(tree, surface, null, true));
}

const find = (id: string) => fabric.find(surface, id);
const dispatch = (id: string, type: string, data?: object) =>
  fabric.dispatch(surface, id, type, data);
const viewProps = (id: string) => find(id)?.props as ViewProps | undefined;
const now = (id: string) => viewProps(id)?.accessibilityValue?.now;
const registration = (id: string) => find(`slider-keys-${find(id)?.tag}`);

function key(id: string, name: string, shiftKey = false, phase = "topKeyDown") {
  return dispatch(id, phase, {
    focusedTag: find(id)?.tag,
    key: name,
    code: name,
    shiftKey,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    repeat: false,
  });
}

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

it("uses the same host, callbacks and event identity with or without the Slider manager prop", async () => {
  const thumb = React.createRef<FabricHost>();
  const state = jest.fn();
  const focus = jest.fn();
  const blur = jest.fn();
  const currentTarget = jest.fn();
  const onKeyDown = jest.fn((event: KeyEvent) => currentTarget(event.currentTarget));
  const onKeyUp = jest.fn();
  const change = jest.fn<void, [number | number[], SliderTypes.Root.ChangeEventDetails]>();
  const commit = jest.fn<void, [number | number[], SliderTypes.Root.CommitEventDetails]>();
  await mount(
    <Field.Root>
      <Slider.Root name="volume" defaultValue={40} onValueChange={change} onValueCommitted={commit}>
        <Slider.Control>
          <Slider.Thumb
            testID="thumb"
            ref={thumb}
            onFocus={focus}
            onBlur={blur}
            onKeyDown={onKeyDown}
            onKeyUp={onKeyUp}
            style={(current) => {
              state(current.focused);
              return {};
            }}
          />
        </Slider.Control>
      </Slider.Root>
    </Field.Root>,
  );
  const host = thumb.current;
  if (legacy) {
    expect(registration("thumb")).toBeUndefined();
  } else {
    expect(registration("thumb")?.props).toMatchObject({
      importantForAccessibility: "no-hide-descendants",
      pointerEvents: "none",
    });
  }
  expect(find("thumb")?.props).toMatchObject({
    accessible: true,
    focusable: true,
    accessibilityRole: "adjustable",
    accessibilityValue: { now: 40 },
  });

  await dispatch("thumb", "topFocus");
  await key("thumb", "ArrowRight");
  await key("thumb", "ArrowRight", false, "topKeyUp");
  expect(now("thumb")).toBe(41);
  expect(thumb.current).toBe(host);
  expect(state).toHaveBeenLastCalledWith(true);
  expect(focus).toHaveBeenCalledTimes(1);
  expect(blur).not.toHaveBeenCalled();
  expect(onKeyDown).toHaveBeenCalledTimes(1);
  expect(onKeyUp).toHaveBeenCalledTimes(1);
  const event = onKeyDown.mock.calls[0]![0];
  expect(event.target).toBe(host);
  expect(currentTarget).toHaveBeenCalledWith(host);
  expect(change).toHaveBeenCalledTimes(1);
  expect(change).toHaveBeenCalledWith(
    41,
    expect.objectContaining({ reason: "keyboard", activeThumbIndex: 0 }),
  );
  expect(change.mock.calls[0]![1].event).toMatchObject({
    key: "ArrowRight",
    target: { name: "volume", value: 41 },
  });
  expect(commit).toHaveBeenCalledTimes(1);
  expect(commit).toHaveBeenCalledWith(41, expect.objectContaining({ reason: "keyboard" }));
  expect(commit.mock.calls[0]![1].event).toBe(event.nativeEvent);
  expect(fabric.dispatchCommand).not.toHaveBeenCalled();
});

const { keyboardCases } = jest.requireActual<{
  keyboardCases: {
    direction: Direction;
    orientation: NonNullable<SliderTypes.Root.Props["orientation"]>;
    incrementKeys: string[];
    decrementKeys: string[];
  }[];
}>("#slider-tables");

it.each(keyboardCases)(
  "preserves pinned $direction $orientation arrows, Shift and page steps",
  async ({ direction, orientation, incrementKeys, decrementKeys }) => {
    const change = jest.fn();
    const commit = jest.fn();
    await mount(
      <DirectionProvider direction={direction}>
        <Slider.Root
          defaultValue={20}
          orientation={orientation}
          largeStep={5}
          onValueChange={change}
          onValueCommitted={commit}
        >
          <Slider.Control>
            <Slider.Thumb testID="thumb" />
          </Slider.Control>
        </Slider.Root>
      </DirectionProvider>,
    );
    await dispatch("thumb", "topFocus");
    for (const [index, increment] of incrementKeys.entries()) {
      const decrement = decrementKeys[index]!;
      await key("thumb", increment);
      await key("thumb", decrement);
      await key("thumb", increment, true);
      await key("thumb", decrement, true);
    }
    await key("thumb", "PageUp");
    await key("thumb", "PageDown");
    expect(now("thumb")).toBe(20);
    const expected = [...incrementKeys.flatMap(() => [21, 20, 25, 20]), 25, 20];
    expect(change.mock.calls.map(([value]) => value)).toEqual(expected);
    expect(commit.mock.calls.map(([value]) => value)).toEqual(expected);
  },
);

it("registers each eligible range thumb and keeps the accessible host through disable and enable", async () => {
  const first = React.createRef<FabricHost>();
  const second = React.createRef<FabricHost>();
  const change = jest.fn();
  const commit = jest.fn();
  function Range({ disabled }: { disabled: boolean }) {
    return (
      <Slider.Root
        defaultValue={[20, 50]}
        min={7}
        max={77}
        minStepsBetweenValues={2}
        onValueChange={change}
        onValueCommitted={commit}
      >
        <Slider.Control>
          <Slider.Thumb index={0} ref={first} testID="first" />
          <Slider.Thumb index={1} ref={second} testID="second" disabled={disabled} />
          <Slider.Thumb index={2} testID="extra" />
        </Slider.Control>
      </Slider.Root>
    );
  }
  await mount(<Range disabled={false} />);
  const firstHost = first.current;
  const secondHost = second.current;
  if (!legacy) {
    expect(registration("first")?.tag).toEqual(expect.any(Number));
    expect(registration("second")?.tag).toEqual(expect.any(Number));
    expect(registration("first")?.tag).not.toBe(registration("second")?.tag);
  }
  expect(registration("extra")).toBeUndefined();
  await dispatch("first", "topFocus");
  await key("first", "End");
  await key("first", "End");
  await dispatch("first", "topBlur");
  await dispatch("second", "topFocus");
  await key("second", "End");
  await key("second", "Home");
  await mount(<Range disabled />);
  expect(registration("second")).toBeUndefined();
  expect(viewProps("second")?.accessibilityState?.disabled).toBe(true);
  await key("second", "ArrowUp");
  await dispatch("second", "topAccessibilityAction", { actionName: "increment" });
  await mount(<Range disabled={false} />);
  expect(first.current).toBe(firstHost);
  expect(second.current).toBe(secondHost);
  if (!legacy) expect(registration("second")).toBeDefined();
  expect(change.mock.calls.map(([value, details]) => [value, details.activeThumbIndex])).toEqual([
    [[48, 50], 0],
    [[48, 77], 1],
    [[48, 50], 1],
  ]);
  expect(commit.mock.calls.map(([value]) => value)).toEqual([
    [48, 50],
    [48, 77],
    [48, 50],
  ]);
});

it("keeps normal accessibility actions and the public key cancellation path", async () => {
  const onKeyDown = jest.fn((event: KeyEvent) => {
    if (event.nativeEvent.key === "ArrowRight") event.preventDefault();
  });
  const action = jest.fn<void, [ActionEvent]>();
  const change = jest.fn<void, [number | number[], SliderTypes.Root.ChangeEventDetails]>();
  const commit = jest.fn<void, [number | number[], SliderTypes.Root.CommitEventDetails]>();
  await mount(
    <Slider.Root defaultValue={40} step={2} onValueChange={change} onValueCommitted={commit}>
      <Slider.Control>
        <Slider.Thumb testID="thumb" onKeyDown={onKeyDown} onAccessibilityAction={action} />
      </Slider.Control>
    </Slider.Root>,
  );
  await dispatch("thumb", "topFocus");
  await key("thumb", "ArrowRight");
  await key("thumb", "Tab");
  expect(now("thumb")).toBe(40);
  expect(change).not.toHaveBeenCalled();
  expect(commit).not.toHaveBeenCalled();
  expect(onKeyDown.mock.calls.map(([event]) => event.nativeEvent.key)).toEqual([
    "ArrowRight",
    "Tab",
  ]);
  await dispatch("thumb", "topAccessibilityAction", { actionName: "increment" });
  await dispatch("thumb", "topAccessibilityAction", { actionName: "decrement" });
  expect(now("thumb")).toBe(40);
  expect(change.mock.calls.map(([value]) => value)).toEqual([42, 40]);
  expect(commit.mock.calls.map(([value]) => value)).toEqual([42, 40]);
  action.mock.calls.forEach(([event], index) => {
    expect(change.mock.calls[index]![1].reason).toBe("input-change");
    expect(change.mock.calls[index]![1].event).toMatchObject({
      actionName: event.nativeEvent.actionName,
      target: { value: index === 0 ? 42 : 40 },
    });
    expect(commit.mock.calls[index]![1].event).toBe(event.nativeEvent);
  });
});
