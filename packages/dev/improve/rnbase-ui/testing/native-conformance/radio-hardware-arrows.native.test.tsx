import * as React from "react";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ViewProps } from "react-native";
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
    validAttributes: { style: { opacity: true } },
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
const { Field } = require("@rnbase-ui/react/field") as typeof import("@rnbase-ui/react/field");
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

type Route = "click" | "ltr" | "rtl" | "tab-ltr" | "tab-rtl" | "tab-readonly";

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
        <View testID="ancestor" onClick={parent}>
          {tabRoute && <Pressable testID="before" accessibilityRole="button" focusable />}
          <RadioGroup
            testID="group"
            defaultValue={route === "click" ? "a" : undefined}
            readOnly={route === "tab-readonly"}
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
  const checked = () => ids.map((id) => radioRegistration(id).checked);
  const readOnly = route === "tab-readonly";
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
    const hostsFile = process.env.RNBASE_RADIO_CLICK_HOSTS;
    const eventsFile = process.env.RNBASE_RADIO_CLICK_EVENTS;
    if (hostsFile) {
      const hostTags = { target: first, parent: host("ancestor").tag };
      writeFileSync(
        hostsFile,
        JSON.stringify({
          surface: root,
          cases: { "radio-arrow/default/plain": hostTags, "radio-arrow/pointer/plain": hostTags },
        }),
      );
    }
    if (eventsFile) {
      const receipt = JSON.parse(readFileSync(eventsFile, "utf8")) as {
        surface: number;
        cases: Record<string, { events: MousePhase[] }>;
      };
      expect(receipt.surface).toBe(root);
      for (const { type, payload } of receipt.cases["radio-arrow/pointer/plain"].events) {
        expect(payload.target).toBe(first);
        await fabric.dispatch(root, "a", type, payload);
      }
    } else {
      for (const phase of mouse.enabled) await dispatchMousePhase(fabric, root, "a", phase);
    }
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
  if (recorded) {
    expect(recorded.entry).toBe(first);
    expect(recorded.initialChecked).toEqual(initial.map((item) => item.checked));
  }
  const steps = [];
  let source = "a";
  for (const [index, [key, destination]] of keySequence(route).entries()) {
    const from = host(source).tag;
    const to = host(destination).tag;
    const row = recorded?.steps[index];
    if (key === "Tab" || key === "Shift+Tab") {
      const focusedTag = row?.focusedAfter ?? to;
      expect(focusedTag).toBe(to);
      await fabric.dispatch(root, source, "topBlur");
      await fabric.dispatch(root, destination, "topFocus", { target: focusedTag });
      expect(change.mock.calls.map(([value]) => value)).toEqual(values);
      if (ids.includes(destination)) {
        expect(focus).toHaveBeenLastCalledWith(destination, expect.anything());
        expect(host(destination).props).toHaveProperty("accessibilityState.checked", !readOnly);
      }
      verifyTabStop(ids.includes(destination) ? destination : source);
      if (row) expect(row.checked).toEqual(checked());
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
    expect(host(destination).props).toHaveProperty("accessibilityState.checked", !readOnly);
    expect(host(source).props).toHaveProperty("accessibilityState.checked", false);
    if (tabRoute) verifyTabStop(destination);
    if (!readOnly) values.push(destination);
    if (row) expect(row.checked).toEqual(checked());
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
      checked: checked(),
      commands: commands.map(([scope, name, args]) => ({ scope: scope.tag, name, args })),
    });
    source = destination;
  }
  expect(ids.map((id) => host(id).tag)).toEqual(initial.map((item) => item.tag));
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

type SelectionMode = "accepted" | "canceled" | "readOnly" | "disabled";
type FocusTransition = { from: number; to: number };
type SelectionReceipt = {
  entry: FocusTransition[];
  initialChecked: boolean[];
  steps: {
    payload: { key: string; focusedTag: number };
    eventTag: number;
    focusedAfter: number;
    focus: FocusTransition[];
    checked: boolean[];
  }[];
};

async function runSelection(mode: SelectionMode) {
  const ids = ["a", "b"] as const;
  const refs = {
    a: React.createRef<React.ComponentRef<typeof Radio.Root>>(),
    b: React.createRef<React.ComponentRef<typeof Radio.Root>>(),
  };
  const inputRefs = {
    a: React.createRef<React.ComponentRef<typeof Radio.Root>>(),
    b: React.createRef<React.ComponentRef<typeof Radio.Root>>(),
  };
  const focus = jest.fn();
  const blur = jest.fn();
  const change = jest.fn(
    (_: string, details: import("@rnbase-ui/react/radio-group").RadioGroup.ChangeEventDetails) => {
      if (mode === "canceled") details.cancel();
    },
  );

  await React.act(async () =>
    fabric.renderer.render(
      <Field.Root>
        <RadioGroup
          testID="group"
          readOnly={mode === "readOnly"}
          onValueChange={change}
          style={({ touched, dirty, filled }) => ({
            opacity: (Number(touched) + 2 * Number(dirty) + 4 * Number(filled)) / 7,
          })}
        >
          {ids.map((id) => (
            <Radio.Root
              key={id}
              value={id}
              testID={id}
              ref={refs[id]}
              inputRef={inputRefs[id]}
              disabled={mode === "disabled" && id === "b"}
              onFocus={(event) => focus(id, event.currentTarget)}
              onBlur={(event) => blur(id, event.currentTarget)}
            />
          ))}
        </RadioGroup>
      </Field.Root>,
      root,
      null,
      true,
    ),
  );
  const initial = ids.map(radioRegistration);
  expect(initial[0].tag).not.toBe(initial[1].tag);
  const instances = { a: refs.a.current, b: refs.b.current };
  const groupTag = host("group").tag;
  const directory = process.env.RNBASE_RADIO_ARROW_EXCHANGE;
  const basename = "selection-" + mode;
  const recorded: SelectionReceipt | undefined =
    directory && process.env.RNBASE_RADIO_ARROW_PHASE === "verify"
      ? JSON.parse(readFileSync(join(directory, basename + "-events.json"), "utf8"))
      : undefined;

  function fieldState() {
    // RadioGroup's public style callback maps its three Field flags onto the committed host.
    const opacity = host("group").props?.opacity;
    expect(typeof opacity).toBe("number");
    const flags = Math.round(Number(opacity) * 7);
    return { touched: Boolean(flags & 1), dirty: Boolean(flags & 2), filled: Boolean(flags & 4) };
  }

  async function deliverFocus(transitions: FocusTransition[]) {
    for (const { from, to } of transitions) {
      const previous = ids.find((id) => host(id).tag === from);
      const next = ids.find((id) => host(id).tag === to);
      if (previous) await fabric.dispatch(root, previous, "topBlur", { target: from });
      if (next) await fabric.dispatch(root, next, "topFocus", { target: to });
    }
  }

  function assertState(selected?: (typeof ids)[number]) {
    expect(host("group").tag).toBe(groupTag);
    const state = { checked: ids.map((id) => radioRegistration(id).checked), ...fieldState() };
    expect(state).toEqual({
      checked: ids.map((id) => id === selected),
      touched: !!selected,
      dirty: !!selected,
      filled: !!selected,
    });
    for (const [index, id] of ids.entries()) {
      expect(host(id).tag).toBe(initial[index].tag);
      expect(instances[id]).not.toBeNull();
      expect(refs[id].current === instances[id]).toBe(true);
      expect(inputRefs[id].current === instances[id]).toBe(true);
    }
    return state;
  }

  const initialFocus = recorded?.entry ?? [{ from: -1, to: host("a").tag }];
  expect(initialFocus.map(({ to }) => to)).toEqual([host("a").tag]);
  if (recorded) expect(recorded.initialChecked).toEqual([false, false]);
  await deliverFocus(initialFocus);
  expect(focus.mock.calls).toHaveLength(1);
  expect(focus.mock.lastCall?.[1] === instances.a).toBe(true);
  expect(change).not.toHaveBeenCalled();
  const steps = [];
  const settled = [assertState()];
  const moves =
    mode === "disabled"
      ? ([
          ["ArrowDown", "a", "a"],
          ["ArrowUp", "a", "a"],
        ] as const)
      : ([
          ["ArrowDown", "a", "b"],
          ["ArrowUp", "b", "a"],
        ] as const);
  for (const [index, [key, from, to]] of moves.entries()) {
    const row = recorded?.steps[index];
    const fromTag = host(from).tag;
    const toTag = host(to).tag;
    const scope = host(scopeID(from));
    const payload = row?.payload ?? { key, focusedTag: fromTag, repeat: false };
    expect(payload).toMatchObject({ key, focusedTag: fromTag });
    if (row) expect(row.eventTag).toBe(scope.tag);
    fabric.dispatchCommand.mockClear();
    await fabric.dispatch(root, scopeID(from), "topHardwareKey", payload);
    const commands = fabric.dispatchCommand.mock.calls
      .filter(([, name]) => name === "focusMenuTarget")
      .map(([node, name, args]) => ({ scope: node.tag, name, args }));
    expect(commands).toEqual(
      from === to ? [] : [{ scope: host(scopeID(to)).tag, name: "focusMenuTarget", args: [toTag] }],
    );
    const canChange = mode === "accepted" || mode === "canceled";
    expect(change.mock.calls.map(([value]) => value)).toEqual(
      canChange ? moves.slice(0, index + 1).map((move) => move[2]) : [],
    );
    if (canChange) {
      expect(change.mock.lastCall?.[1]).toMatchObject({
        reason: "none",
        isCanceled: mode === "canceled",
        event: expect.objectContaining({ key, focusedTag: fromTag }),
      });
    }
    const selected = mode === "accepted" ? to : undefined;
    const { checked } = assertState(selected);
    const transitions = from === to ? [] : [{ from: fromTag, to: toTag }];
    if (row) {
      expect(row.focus).toEqual(transitions);
      expect(row.focusedAfter).toBe(toTag);
      expect(row.checked).toEqual(checked);
    }
    await deliverFocus(row?.focus ?? transitions);
    React.act(() => jest.advanceTimersByTime(32));
    settled.push(assertState(selected));
    expect(focus.mock.calls).toHaveLength(from === to ? 1 : index + 2);
    expect(blur.mock.calls).toHaveLength(from === to ? 0 : index + 1);
    expect(focus.mock.lastCall?.[0]).toBe(to);
    expect(focus.mock.lastCall?.[1] === instances[to]).toBe(true);
    if (from !== to) {
      expect(blur.mock.lastCall?.[0]).toBe(from);
      expect(blur.mock.lastCall?.[1] === instances[from]).toBe(true);
    }
    steps.push({
      key,
      from: fromTag,
      to: toTag,
      commands,
      checked,
      shiftKey: false,
      excluded: ids
        .map(radioRegistration)
        .filter((item) => item.skipTab)
        .map((item) => item.tag),
    });
  }
  if (directory && recorded) {
    writeFileSync(
      join(directory, basename + "-verified.json"),
      JSON.stringify({
        groupTag,
        radios: Object.fromEntries(ids.map((id, index) => [id, initial[index].tag])),
        focusCallbacks: focus.mock.calls.map(([id]) => id),
        blurCallbacks: blur.mock.calls.map(([id]) => id),
        changes: change.mock.calls.map(([value, details]) => ({
          value,
          canceled: details.isCanceled,
          reason: details.reason,
        })),
        settled,
      }),
    );
  }
  if (directory && !recorded) {
    writeFileSync(
      join(directory, basename + "-tree.json"),
      JSON.stringify({
        ...groupRegistration(),
        selection: true,
        initial,
        initialExcluded: initial.filter((item) => item.skipTab).map((item) => item.tag),
        steps,
      }),
    );
  }
}

async function runSelectionWithFrames(mode: SelectionMode) {
  jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
  try {
    await runSelection(mode);
  } finally {
    jest.useRealTimers();
  }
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

describe("<RadioGroup />", () => {
  it("should automatically select radio upon navigation", () => runSelectionWithFrames("accepted"));

  describe("prop: onValueChange", () => {
    it("does not change state when canceled via arrow key navigation", () =>
      runSelectionWithFrames("canceled"));
  });

  it.each(["readOnly", "disabled"] as const)(
    "preserves unchecked Field state during both arrows with %s",
    (mode) => runSelectionWithFrames(mode),
  );
});

it("uses one selection per shifted arrow with generic Android key events enabled", () =>
  run("ltr", true));

it("moves native focus through the RadioGroup without any selection when it is read-only", () =>
  run("tab-readonly"));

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
      if (recorded)
        expect(recorded.checked).toEqual(Array.from({ length: 4 }, () => [false, false]));
      await fabric.dispatch(root, "a", "topBlur");
      await fabric.dispatch(root, "after", "topFocus", { target: stops[1] });
      expectEmpty();
      await fabric.dispatch(root, "after", "topBlur");
      await fabric.dispatch(root, "a", "topFocus", { target: stops[2] });
      expectEmpty();
      expect(focus.mock.calls).toEqual([["a"], ["after"], ["a"]]);
      expect([host("a").tag, host("b").tag, host("after").tag]).toEqual([
        first.tag,
        second.tag,
        outside.tag,
      ]);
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
  const ids = ["a", "b", "c"] as const;
  const directory = process.env.RNBASE_RADIO_ARROW_EXCHANGE;
  const verifying = directory && process.env.RNBASE_RADIO_ARROW_PHASE === "verify";
  const recorded = verifying
    ? JSON.parse(readFileSync(join(directory, "removal-events.json"), "utf8"))
    : undefined;
  function choices(showLast: boolean, override = false) {
    return React.act(async () =>
      fabric.renderer.render(
        <View>
          <Pressable testID="before" accessibilityRole="button" focusable />
          <RadioGroup value="b" testID="group" onValueChange={change}>
            <Radio.Root value="a" testID="a" tabIndex={override ? 0 : undefined} />
            <Radio.Root value="b" testID="b" tabIndex={override ? -1 : undefined} />
            {showLast && <Radio.Root value="c" testID="c" />}
          </RadioGroup>
          <Pressable testID="after" accessibilityRole="button" focusable />
        </View>,
        root,
        null,
        true,
      ),
    );
  }
  const skipped = (id: string) =>
    (host(scopeID(id)).props as { skipKeyboardTab?: boolean }).skipKeyboardTab === true;
  const exclusions = (remaining: readonly string[]) =>
    remaining.filter(skipped).map((id) => host(id).tag);
  await choices(true);
  const initial = ids.map(radioRegistration);
  const [a, b, c] = initial.map(({ tag }) => tag);
  const initialExcluded = exclusions(ids);
  expect(initialExcluded).toEqual([a, c]);
  expect(initial.map(({ checked }) => checked)).toEqual([false, true, false]);
  if (recorded) {
    expect(recorded.entry).toBe(b);
    expect(recorded.initialChecked).toEqual([false, true, false]);
  }
  await fabric.dispatch(root, "b", "topFocus", { target: recorded?.entry ?? b });
  const key = recorded?.steps[0];
  const payload = key?.payload ?? {
    key: "ArrowDown",
    focusedTag: b,
    shiftKey: false,
    repeat: false,
  };
  expect(payload).toMatchObject({ key: "ArrowDown", focusedTag: b, shiftKey: false });
  if (key) expect(key.eventTag).toBe(initial[1].scope);
  fabric.dispatchCommand.mockClear();
  await fabric.dispatch(root, scopeID("b"), "topHardwareKey", payload);
  const commands = fabric.dispatchCommand.mock.calls
    .filter(([, name]) => name === "focusMenuTarget")
    .map(([node, name, args]) => ({ scope: node.tag, name, args }));
  expect(commands).toEqual([{ scope: initial[2].scope, name: "focusMenuTarget", args: [c] }]);
  if (key) {
    expect(key.focusedAfter).toBe(c);
    expect(key.checked).toEqual([false, true, false]);
    expect(key.forwardCandidates).toEqual([c]);
    expect(key.backwardCandidates).toEqual([c]);
  }
  await fabric.dispatch(root, "b", "topBlur", { target: b });
  await fabric.dispatch(root, "c", "topFocus", { target: key?.focusedAfter ?? c });
  expect(change.mock.calls.map(([value]) => value)).toEqual(["c"]);
  const highlightedExcluded = exclusions(ids);
  expect(highlightedExcluded).toEqual([a, b]);
  const checked = ids.map((id) => radioRegistration(id).checked);
  expect(checked).toEqual([false, true, false]);
  const group = groupRegistration();
  const before = {
    tag: host("before").tag,
    focusable: (host("before").props as ViewProps).focusable,
  };
  const after = { tag: host("after").tag, focusable: (host("after").props as ViewProps).focusable };

  await choices(false);
  expect(fabric.find(root, "c")).toBeUndefined();
  expect([host("a").tag, host("b").tag]).toEqual([a, b]);
  const removedExcluded = exclusions(["a", "b"]);
  expect(removedExcluded).toEqual([a]);
  if (recorded) {
    expect(recorded.removal.detached).toBe(c);
    expect(recorded.removal.checked).toEqual([false, true]);
    expect(recorded.removal.checkedAfterForward).toEqual([false, true]);
    expect(recorded.removal.checkedAfterBackward).toEqual([false, true]);
    expect(recorded.removal.fromBefore).toBe(b);
    expect(recorded.removal.fromAfter).toBe(b);
    expect(recorded.removal.forwardCandidates).toEqual([b]);
    expect(recorded.removal.backwardCandidates).toEqual([b]);
    await fabric.dispatch(root, "b", "topFocus", { target: recorded.removal.fromAfter });
    expect(change.mock.calls.map(([value]) => value)).toEqual(["c"]);
  }
  await choices(false, true);
  expect(["a", "b"].filter(skipped)).toEqual(["b"]);
  await choices(false);
  expect(["a", "b"].filter(skipped)).toEqual(["a"]);
  if (directory && !verifying) {
    writeFileSync(
      join(directory, "removal-tree.json"),
      JSON.stringify({
        ...group,
        initial,
        initialExcluded,
        before,
        after,
        steps: [
          {
            key: "ArrowDown",
            from: b,
            to: c,
            checked,
            shiftKey: false,
            commands,
            excluded: highlightedExcluded,
          },
        ],
        removal: { removed: c, retained: [a, b], excluded: removedExcluded },
      }),
    );
  }
});
