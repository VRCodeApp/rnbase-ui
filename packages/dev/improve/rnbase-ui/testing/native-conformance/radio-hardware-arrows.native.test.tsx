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
    validAttributes: {
      menuTrigger: true,
      keyBindings: true,
      inputTag: true,
      skipKeyboardTab: true,
    },
    directEventTypes: { topHardwareKey: { registrationName: "onHardwareKey" } },
  }));
  const groupName = "RnbaseRadioGroup";
  const Group = registry.get(groupName, () => ({
    uiViewClassName: groupName,
    validAttributes: {},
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
            key === name || key === groupName || native.UIManager.hasViewManagerConfig(key),
          getViewManagerConfig: (key: string) =>
            key === name
              ? { NativeProps: { menuBindings: "Array", skipKeyboardTab: "boolean" } }
              : native.UIManager.getViewManagerConfig(key),
        };
      if (prop === "requireNativeComponent")
        return (key: string) =>
          key === groupName
            ? Group
            : key === name
              ? Registration
              : native.requireNativeComponent(key);
      return Reflect.get(target, prop, receiver);
    },
  });
});

const fabric = createFabricHarness();
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { View, Pressable } = require("react-native") as typeof import("react-native");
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

type Route = "click" | "ltr" | "rtl" | "tab-ltr" | "tab-rtl";

function keySequence(route: Route) {
  const rtl = route.endsWith("rtl");
  const next = rtl ? "ArrowLeft" : "ArrowRight";
  const previous = rtl ? "ArrowRight" : "ArrowLeft";
  if (route === "click") return [["ArrowDown", "b"]] as const;
  if (route === "ltr" || route === "rtl")
    return [
      [next, "b"],
      ["ArrowDown", "c"],
    ] as const;
  return [
    ["ArrowDown", "b"],
    ["ArrowDown", "c"],
    ["ArrowDown", "a"],
    ["ArrowUp", "c"],
    ["ArrowUp", "b"],
    ["ArrowUp", "a"],
    [previous, "c"],
    [next, "a"],
    ["Tab", "after"],
    ["Shift+Tab", "a"],
    [previous, "c"],
    ["Shift+Tab", "before"],
    ["Tab", "c"],
  ] as const;
}

function radioRegistration(id: string) {
  const target = host(id);
  const props = target.props as ViewProps;
  const scope = fabric.find(root, scopeID(id));
  if (scope) expect(scope.props).toMatchObject({ inputTag: target.tag, menuTrigger: true });
  else expect(props.accessibilityState?.disabled).toBe(true);
  expect(props.role).toBe("radio");
  return {
    tag: target.tag,
    scope: scope?.tag,
    keys: (scope?.props as { keyBindings: string[] } | undefined)?.keyBindings ?? [],
    skipTab: (scope?.props as { skipKeyboardTab?: boolean } | undefined)?.skipKeyboardTab === true,
    focusable: props.focusable,
    role: props.role,
    accessible: props.accessible,
    checked: props.accessibilityState?.checked,
    disabled: props.accessibilityState?.disabled,
  };
}

function groupRegistration() {
  const group = host("group");
  const { role, focusable, accessible } = group.props as ViewProps;
  return { groupHost: group.name, groupProps: { role, focusable, accessible } };
}

async function run(route: Route, generic = false) {
  const tabRoute = route.startsWith("tab-");
  const focus = jest.fn();
  const parent = jest.fn();
  const child = jest.fn();
  const change = jest.fn();
  const ids = route === "click" ? ["a", "b"] : ["a", "b", "c"];
  await React.act(async () =>
    fabric.renderer.render(
      <DirectionProvider direction={route.endsWith("rtl") ? "rtl" : "ltr"}>
        <View onClick={parent}>
          {tabRoute && <Pressable testID="before" accessibilityRole="button" focusable />}
          <RadioGroup
            testID="group"
            defaultValue={route === "click" ? "a" : undefined}
            onValueChange={change}
          >
            {ids.map((id) => (
              <Radio.Root
                key={id}
                testID={id}
                value={id}
                onClick={child}
                onFocus={(event) => focus(id, event.currentTarget)}
              />
            ))}
          </RadioGroup>
          {tabRoute && <Pressable testID="after" accessibilityRole="button" focusable />}
        </View>
      </DirectionProvider>,
      root,
      null,
      true,
    ),
  );
  const initial = ids.map(radioRegistration);
  const exclusions = () =>
    ids
      .filter((id) => (host(scopeID(id)).props as { skipKeyboardTab?: boolean }).skipKeyboardTab)
      .map((id) => host(id).tag);
  function verifyTabStop(id: string) {
    expect(exclusions()).toEqual(
      ids.filter((other) => id !== other).map((other) => host(other).tag),
    );
  }
  if (tabRoute) {
    expect(host("group").name).toBe("RnbaseRadioGroup");
    verifyTabStop("a");
  }
  const initialExcluded = exclusions();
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
  const values: string[] = [];
  const directory = process.env.RNBASE_RADIO_ARROW_EXCHANGE;
  const sample = generic ? "generic" : route;
  const path = directory && join(directory, sample + "-events.json");
  const recorded =
    path && process.env.RNBASE_RADIO_ARROW_PHASE === "verify"
      ? JSON.parse(readFileSync(path, "utf8"))
      : undefined;
  const steps = [];
  let source = "a";
  for (const [index, [key, destination]] of keySequence(route).entries()) {
    const from = host(source).tag;
    const to = host(destination).tag;
    const row = recorded?.[index];
    if (key === "Tab" || key === "Shift+Tab") {
      const focusedTag = row?.focusedAfter ?? to;
      expect(focusedTag).toBe(to);
      await fabric.dispatch(root, source, "topBlur");
      await fabric.dispatch(root, destination, "topFocus", { target: focusedTag });
      expect(change.mock.calls.map(([value]) => value)).toEqual(values);
      if (ids.includes(destination)) {
        expect(focus).toHaveBeenLastCalledWith(destination, expect.anything());
        expect(host(destination).props).toHaveProperty("accessibilityState.checked", true);
      }
      verifyTabStop(values[values.length - 1]!);
      steps.push({ key, from, to, excluded: exclusions() });
      source = destination;
      continue;
    }
    const shiftKey = route === "ltr" || route === "rtl";
    const binding = shiftKey ? "Shift+" + key : key;
    expect(initial.find((item) => item.tag === from)?.keys).toContain(binding);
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
    if (tabRoute) verifyTabStop(destination);
    values.push(destination);
    expect(change.mock.calls.map(([value]) => value)).toEqual(values);
    expect(focus).toHaveBeenLastCalledWith(destination, expect.anything());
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
      from,
      to,
      excluded: exclusions(),
      shiftKey,
      commands: commands.map(([scope, name, args]) => ({ scope: scope.tag, name, args })),
    });
    source = destination;
  }
  if (directory && !recorded)
    writeFileSync(
      join(directory, sample + "-tree.json"),
      JSON.stringify({
        initial,
        initialExcluded,
        ...groupRegistration(),
        steps,
        ...(tabRoute && {
          before: {
            tag: host("before").tag,
            focusable: (host("before").props as ViewProps).focusable,
          },
          after: {
            tag: host("after").tag,
            focusable: (host("after").props as ViewProps).focusable,
          },
        }),
      }),
    );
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

describe("<RadioGroup /> › should manage arrow key navigation", () => {
  describe.each([{ direction: "ltr" }, { direction: "rtl" }] as const)(
    "direction: $direction",
    ({ direction }) => {
      it("moves focus with arrow keys and Tab", () =>
        run(direction === "ltr" ? "tab-ltr" : "tab-rtl"));
    },
  );
});

describe("<RadioGroup /> › should manage arrow key navigation", () => {
  it.each(["metaKey", "ctrlKey", "altKey", "single"] as const)(
    "does not select on refocus after an ignored arrow (%s)",
    async (scenario) => {
      const change = jest.fn();
      const focus = jest.fn();
      await React.act(async () =>
        fabric.renderer.render(
          <View>
            <RadioGroup testID="group" onValueChange={change}>
              <Radio.Root value="a" testID="a" aria-label="A" onFocus={() => focus("a")} />
              <Radio.Root value="b" testID="b" aria-label="B" disabled={scenario === "single"} />
            </RadioGroup>
            <Pressable
              testID="after"
              accessibilityRole="button"
              focusable
              onFocus={() => focus("after")}
            />
          </View>,
          root,
          null,
          true,
        ),
      );
      const first = radioRegistration("a");
      const second = radioRegistration("b");
      expect(first.checked).toBe(false);
      expect(second.disabled === true).toBe(scenario === "single");
      const outside = host("after");
      const directory = process.env.RNBASE_RADIO_ARROW_EXCHANGE;
      const basename = "ignored-" + scenario;
      const recorded =
        directory && process.env.RNBASE_RADIO_ARROW_PHASE === "verify"
          ? JSON.parse(readFileSync(join(directory, basename + "-events.json"), "utf8"))
          : undefined;
      await fabric.dispatch(root, "a", "topFocus", { target: first.tag });
      fabric.dispatchCommand.mockClear();
      if (scenario === "single") {
        const payload = recorded ? recorded.payload : { key: "ArrowDown", focusedTag: first.tag };
        expect(payload).toMatchObject({ key: "ArrowDown", focusedTag: first.tag });
        if (recorded) expect(recorded.eventTag).toBe(first.scope);
        await fabric.dispatch(root, scopeID("a"), "topHardwareKey", payload);
      } else {
        // These modified arrows have no scope binding. The Activity checks actual delivery.
        const modifier = scenario === "altKey" ? "Alt" : "Mod";
        expect(first.keys).not.toContain(modifier + "+ArrowDown");
        if (recorded) expect(recorded.payload).toBeUndefined();
      }
      expect(
        fabric.dispatchCommand.mock.calls.filter(([, command]) => command === "focusMenuTarget"),
      ).toEqual([]);
      const expectEmpty = () => {
        expect(host("a").props).toHaveProperty("accessibilityState.checked", false);
        expect(host("b").props).toHaveProperty("accessibilityState.checked", false);
        expect(change).not.toHaveBeenCalled();
      };
      expectEmpty();
      const stops = recorded ? recorded.focused : [first.tag, outside.tag, first.tag];
      expect(stops).toEqual([first.tag, outside.tag, first.tag]);
      await fabric.dispatch(root, "a", "topBlur");
      await fabric.dispatch(root, "after", "topFocus", { target: stops[1] });
      expectEmpty();
      await fabric.dispatch(root, "after", "topBlur");
      await fabric.dispatch(root, "a", "topFocus", { target: stops[2] });
      expectEmpty();
      expect(focus.mock.calls).toEqual([["a"], ["after"], ["a"]]);
      if (directory && !recorded) {
        const initial = [first, second];
        writeFileSync(
          join(directory, basename + "-tree.json"),
          JSON.stringify({
            ...groupRegistration(),
            initial,
            initialExcluded: initial.filter((item) => item.skipTab).map((item) => item.tag),
            after: { tag: outside.tag, focusable: (outside.props as ViewProps).focusable },
          }),
        );
      }
    },
  );
});

it("updates Android tab eligibility when a highlighted radio unmounts or the caller overrides it", async () => {
  const change = jest.fn();
  function choices(showLast: boolean, override = false) {
    return React.act(async () =>
      fabric.renderer.render(
        <RadioGroup value="b" testID="group" onValueChange={change}>
          <Radio.Root value="a" testID="a" tabIndex={override ? 0 : undefined} />
          <Radio.Root value="b" testID="b" tabIndex={override ? -1 : undefined} />
          {showLast && <Radio.Root value="c" testID="c" />}
        </RadioGroup>,
        root,
        null,
        true,
      ),
    );
  }
  const skipped = (id: string) =>
    (host(scopeID(id)).props as { skipKeyboardTab?: boolean }).skipKeyboardTab === true;
  await choices(true);
  expect(["a", "b", "c"].filter(skipped)).toEqual(["a", "c"]);
  await fabric.dispatch(root, "b", "topFocus", { target: host("b").tag });
  await fabric.dispatch(root, scopeID("b"), "topHardwareKey", {
    key: "ArrowDown",
    focusedTag: host("b").tag,
    repeat: false,
  });
  expect(change.mock.calls.map(([value]) => value)).toEqual(["c"]);
  expect(["a", "b", "c"].filter(skipped)).toEqual(["a", "b"]);
  expect(host("b").props).toHaveProperty("accessibilityState.checked", true);

  await choices(false);
  expect(fabric.find(root, "c")).toBeUndefined();
  expect(["a", "b"].filter(skipped)).toEqual(["a"]);
  await choices(false, true);
  expect(["a", "b"].filter(skipped)).toEqual(["b"]);
  await choices(false);
  expect(["a", "b"].filter(skipped)).toEqual(["a"]);
});
