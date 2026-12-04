import * as React from "react";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ViewProps } from "react-native";
import { dispatchMousePhase, mouse } from "#android-choice-mouse";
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
jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const react = jest.requireActual<typeof React>("react");
  const name = "RnbaseHardwareKeyScope";
  const registry = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
  const Scope = registry.get(name, () => ({
    uiViewClassName: name,
    validAttributes: { menuTrigger: true, keyBindings: true, inputTag: true },
    directEventTypes: { topHardwareKey: { registrationName: "onHardwareKey" } },
  }));
  function Registration(props: { inputTag: number }) {
    return react.createElement(Scope, { ...props, testID: `keys-${props.inputTag}` });
  }
  return new Proxy(native, {
    get(target, prop, receiver) {
      if (prop === "UIManager")
        return {
          ...native.UIManager,
          hasViewManagerConfig: (key: string) =>
            key === name || native.UIManager.hasViewManagerConfig(key),
          getViewManagerConfig: (key: string) =>
            key === name
              ? { NativeProps: { menuBindings: "Array" } }
              : native.UIManager.getViewManagerConfig(key),
        };
      if (prop === "requireNativeComponent")
        return (key: string) => (key === name ? Registration : native.requireNativeComponent(key));
      return Reflect.get(target, prop, receiver);
    },
  });
});

const fabric = createFabricHarness();
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { View } = require("react-native") as typeof import("react-native");
const { RadioGroup } =
  require("@rnbase-ui/react/radio-group") as typeof import("@rnbase-ui/react/radio-group");
const { Radio } = require("@rnbase-ui/react/radio") as typeof import("@rnbase-ui/react/radio");
const { DirectionProvider } =
  require("@rnbase-ui/react/direction-provider") as typeof import("@rnbase-ui/react/direction-provider");
const root = 1;
const host = (id: string) => fabric.find(root, id)!;
const scopeID = (id: string) => `keys-${host(id).tag}`;

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(root));
  fabric.reset();
  fabric.dispatchCommand.mockClear();
});

async function run(route: "click" | "ltr" | "rtl", generic = false) {
  const parent = jest.fn();
  const child = jest.fn();
  const change = jest.fn();
  const ids = route === "click" ? ["a", "b"] : ["a", "b", "c"];
  await React.act(async () =>
    fabric.renderer.render(
      <DirectionProvider direction={route === "rtl" ? "rtl" : "ltr"}>
        <View onClick={parent}>
          <RadioGroup defaultValue={route === "click" ? "a" : undefined} onValueChange={change}>
            {ids.map((id) => (
              <Radio.Root key={id} testID={id} value={id} onClick={child} />
            ))}
          </RadioGroup>
        </View>
      </DirectionProvider>,
      root,
      null,
      true,
    ),
  );
  const initial = ids.map((id) => {
    const target = host(id);
    const props = target.props as ViewProps;
    const scope = host(scopeID(id));
    expect(scope.props).toMatchObject({ inputTag: target.tag, menuTrigger: true });
    expect(props.role).toBe("radio");
    return {
      tag: target.tag,
      scope: scope.tag,
      keys: (scope.props as { keyBindings: string[] }).keyBindings,
      focusable: props.focusable,
      role: props.role,
      accessible: props.accessible,
      checked: props.accessibilityState?.checked,
    };
  });
  const first = host("a").tag;
  if (route === "click") {
    for (const phase of mouse.enabled) await dispatchMousePhase(fabric, root, "a", phase);
    expect(parent).toHaveBeenCalledTimes(1);
    expect(child).toHaveBeenCalledTimes(1);
    expect(parent.mock.calls[0][0].nativeEvent.pointerType).toBe("mouse");
    expect(child.mock.calls[0][0].nativeEvent.identifier).toBeDefined();
    expect(host("a").props).toHaveProperty("accessibilityState.checked", true);
    parent.mockClear();
    child.mockClear();
  }
  await fabric.dispatch(root, "a", "topFocus", { target: first });
  change.mockClear();
  const keys =
    route === "click" ? ["ArrowDown"] : [route === "rtl" ? "ArrowLeft" : "ArrowRight", "ArrowDown"];
  const directory = process.env.RNBASE_RADIO_ARROW_EXCHANGE;
  const sample = generic ? "generic" : route;
  const path = directory && join(directory, sample + "-events.json");
  const recorded =
    path && process.env.RNBASE_RADIO_ARROW_PHASE === "verify"
      ? JSON.parse(readFileSync(path, "utf8"))
      : undefined;
  const steps = [];
  for (const [index, key] of keys.entries()) {
    const source = ids[index]!;
    const destination = ids[index + 1]!;
    const shiftKey = route !== "click";
    const binding = shiftKey ? "Shift+" + key : key;
    expect(initial[index]?.keys).toContain(binding);
    const row = recorded?.[index];
    const targetField = generic ? "target" : "focusedTag";
    const payload = row?.payload ?? {
      key,
      [targetField]: host(source).tag,
      shiftKey,
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      repeat: false,
    };
    expect(payload).toMatchObject({ key, [targetField]: host(source).tag, shiftKey });
    fabric.dispatchCommand.mockClear();
    const eventHost = generic ? source : scopeID(source);
    if (row) expect(row.eventTag).toBe(host(eventHost).tag);
    await fabric.dispatch(root, eventHost, generic ? "topKeyDown" : "topHardwareKey", payload);
    const commands = fabric.dispatchCommand.mock.calls.filter(
      ([, command]) => command === "focusMenuTarget",
    );
    expect(commands.map(([scope, , args]) => [scope.tag, args])).toEqual([
      [host(scopeID(destination)).tag, [host(destination).tag]],
    ]);
    const focusedTag = row?.focusedAfter ?? host(destination).tag;
    expect(focusedTag).toBe(host(destination).tag);
    await fabric.dispatch(root, source, "topBlur");
    await fabric.dispatch(root, destination, "topFocus", { target: focusedTag });
    expect(host(destination).props).toHaveProperty("accessibilityState.checked", true);
    expect(host(source).props).toHaveProperty("accessibilityState.checked", false);
    expect(change.mock.calls.map(([value]) => value)).toEqual(ids.slice(1, index + 2));
    if (generic)
      await fabric.dispatch(
        root,
        destination,
        "topKeyUp",
        row?.up ?? { ...payload, target: focusedTag },
      );
    expect(parent).not.toHaveBeenCalled();
    expect(child).not.toHaveBeenCalled();
    steps.push({
      key,
      shiftKey,
      commands: commands.map(([scope, name, args]) => ({ scope: scope.tag, name, args })),
    });
  }
  if (directory && !recorded)
    writeFileSync(join(directory, sample + "-tree.json"), JSON.stringify({ initial, steps }));
}

describe("<Radio.Root /> › prop: onClick", () => {
  it("does not propagate a click to ancestors when selecting with arrow keys", () => run("click"));
});
describe("<RadioGroup /> › should manage arrow key navigation", () => {
  describe.each([{ direction: "ltr" }, { direction: "rtl" }] as const)(
    "direction: $direction › modifier keys",
    ({ direction }) => {
      it("when Shift is pressed arrow keys move focus normally", () => run(direction));
    },
  );
});

it("uses one selection per shifted arrow with generic Android key events enabled", () =>
  run("ltr", true));
