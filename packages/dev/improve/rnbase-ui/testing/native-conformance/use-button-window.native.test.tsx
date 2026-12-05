import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";
import type { ViewProps } from "react-native";

jest.setTimeout(180_000);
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
  const registry = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
  const props = {
    RnbaseHardwareKeyScope: {
      ...(process.env.RNBASE_USE_BUTTON_LEGACY !== "1" && { buttonActivation: "boolean" }),
      inputTag: "number",
      keyBindings: "Array",
    },
    RnbaseDisabledFocusRegistration: { targetTag: "number" },
  };
  const managers = Object.fromEntries(
    Object.entries(props).map(([name, fields]) => [
      name,
      registry.get(name, () => {
        const base =
          require("react-native/Libraries/Renderer/shims/ReactNativeViewConfigRegistry").get(
            "RCTView",
          );
        return {
          ...base,
          uiViewClassName: name,
          validAttributes: {
            ...base.validAttributes,
            ...Object.fromEntries(Object.keys(fields).map((field) => [field, true])),
          },
        };
      }),
    ]),
  );
  return new Proxy(native, {
    get(target, prop, receiver) {
      if (prop === "UIManager") {
        return {
          ...target.UIManager,
          hasViewManagerConfig: (name: string) =>
            name in props || target.UIManager.hasViewManagerConfig(name),
          getViewManagerConfig: (name: keyof typeof props) =>
            name in props
              ? { NativeProps: props[name] }
              : target.UIManager.getViewManagerConfig(name),
        };
      }
      if (prop === "requireNativeComponent") {
        return (name: string) => managers[name] ?? target.requireNativeComponent(name);
      }
      return Reflect.get(target, prop, receiver);
    },
  });
});

const fabric = createFabricHarness({ viewFocus: true, imperativeEvents: true });
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { View, Pressable } = require("react-native") as typeof import("react-native");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { Form } = require("@rnbase-ui/react/form") as typeof import("@rnbase-ui/react/form");
const { Toolbar } =
  require("@rnbase-ui/react/toolbar") as typeof import("@rnbase-ui/react/toolbar");
const { requireNativeComponent } = require("react-native") as typeof import("react-native");
const HardwareScope = requireNativeComponent<ViewProps>("RnbaseHardwareKeyScope");
const { host } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { useButton } =
  require("@rnbase-ui/react/internals/use-button") as typeof import("@rnbase-ui/react/internals/use-button");
const { CompositeRoot } =
  require("@rnbase-ui/react/internals/composite") as typeof import("@rnbase-ui/react/internals/composite");
const { useMergedRefs } =
  require("@rnbase-ui/utils/useMergedRefs") as typeof import("@rnbase-ui/utils/useMergedRefs");
const { useNativeButtonKeyboard } = require(
  join(
    require.resolve("@rnbase-ui/react/package.json"),
    "../dist/native/internals/NativeHardwareKeyScope.native.js",
  ),
) as {
  useNativeButtonKeyboard(
    this: void,
    ref: React.RefObject<React.ComponentRef<typeof View> | null>,
    enabled: boolean,
    excludeFromTab: boolean,
  ): { activate?: (event: React.KeyboardEvent) => void; registration: React.ReactNode };
};
const surface = 1;
const find = (id: string) => fabric.find(surface, id)!;
const hosts = { a: host("a"), button: host("button"), div: host("div"), span: host("span") };
const exchange = process.env.RNBASE_USE_BUTTON_EXCHANGE;
const stock = process.env.RNBASE_USE_BUTTON_STOCK === "1";
const genericKeys = stock || process.env.RNBASE_USE_BUTTON_GENERIC === "1";
const legacy = process.env.RNBASE_USE_BUTTON_LEGACY === "1";

type Key = " " | "Enter" | "Tab" | "Escape";
type Phase = "down" | "repeat" | "up";
type Step =
  | { phase: Phase; key: Key; repeatCount?: number }
  | { phase: "focus" | "focus-after" | "focus-child" | "tap" | "replace" };
type Options = {
  tag?: keyof typeof hosts;
  native?: boolean;
  composite?: boolean;
  context?: boolean;
  nested?: boolean;
  disabled?: boolean;
  role?: string;
  tabIndex?: number;
  veto?: "down" | "up" | "base-down" | "base-up" | "base-both";
  forwardRef?: boolean;
  custom?: boolean;
  press?: "observe" | "veto";
  ancestor?: "observe" | "veto";
  child?: boolean;
  scope?: boolean;
  publicButton?: "custom" | "stock";
  formAction?: "submit" | "reset" | "veto-submit" | "veto-reset" | "ordinary";
};
type Scenario = Options & {
  id: string;
  steps: Step[];
  expected: string[][];
};
function key(phase: Phase, key: Key): Step {
  return { phase, key };
}
const space = [key("down", " "), key("up", " ")];
const enter = [key("down", "Enter"), key("up", "Enter")];
const enterRepeat: Step = { phase: "repeat", key: "Enter", repeatCount: 3 };
const spaceRepeat: Step = { phase: "repeat", key: " ", repeatCount: 3 };
const tab = [key("down", "Tab"), key("up", "Tab")];
const focus: Step = { phase: "focus" };
const duringDown = [["down", "click"], ["up"]];
const duringUp = [["down"], ["up", "click"]];
function row(id: string, options: Options, steps: Step[], expected: string[][]): Scenario {
  return { id, ...options, steps: [focus, ...steps], expected: [["focus"], ...expected] };
}

const cases: Scenario[] = [
  {
    id: "19-Enter",
    native: false,
    steps: [...tab, ...enter],
    expected: [["focus"], genericKeys ? ["up"] : [], ...duringDown],
  },
  {
    id: "19-Space",
    native: false,
    steps: [...tab, ...space],
    expected: [["focus"], genericKeys ? ["up"] : [], ...duringUp],
  },
  row("120", { tag: "button", disabled: true }, [], []),
  row(
    "136",
    { tag: "button", context: true, disabled: true, forwardRef: true },
    [{ phase: "replace" }, focus],
    [[], ["focus"]],
  ),
  {
    id: "170",
    native: false,
    disabled: true,
    steps: [...tab, ...enter, ...space, { phase: "tap" }, ...tab],
    expected: [["focus"], [], [], [], [], [], ["blur"], [], []],
  },
  row("282", { native: false }, space, duringUp),
  row("311", { native: false, composite: true, tabIndex: 0 }, space, duringDown),
  row("345", { tag: "a", native: false, composite: true }, space, duringDown),
  row("368", { tag: "a", native: false, composite: true, role: "menuitem", veto: "down" }, space, [
    ["down"],
    ["up"],
  ]),
  row(
    "390",
    { tag: "div", native: false, composite: true, role: "gridcell", tabIndex: 0, veto: "down" },
    space,
    [["down"], ["up"]],
  ),
  row(
    "412",
    { tag: "div", native: false, composite: true, role: "switch", tabIndex: 0, veto: "down" },
    space,
    duringDown,
  ),
  row("434", { tag: "button", composite: true }, space, duringDown),
  row("463", { tag: "button", composite: true }, space, duringDown),
  row(
    "483",
    { native: false, composite: true, nested: true, tabIndex: 0 },
    [...space, ...enter],
    [...duringDown, ...duringDown],
  ),
  row("565", { native: false, composite: true, tabIndex: 0, veto: "base-down" }, space, [
    ["down"],
    ["up"],
  ]),
  row(
    "597",
    { native: false, tabIndex: 0, veto: "base-both" },
    [...enter, ...space],
    [["down"], ["up"], ["down"], ["up"]],
  ),
  row("597-up-only", { native: false, tabIndex: 0, veto: "base-up" }, space, [["down"], ["up"]]),
  row("635", { native: false, tabIndex: 0, veto: "down" }, enter, [["down"], ["up"]]),
  row("662", { native: false, tabIndex: 0, veto: "up" }, space, [["down"], ["up"]]),
  row("689", { native: false, context: true, tabIndex: 0 }, space, duringDown),
  row("725", { tag: "button", context: true }, space, duringDown),
  row("756", { native: false, composite: false, context: true }, space, duringUp),
  row("787", { native: false }, enter, duringDown),
  row(
    "repeat-composite",
    { native: false, composite: true, tabIndex: 0 },
    [space[0], key("repeat", " "), space[1]],
    [["down", "click"], ["repeat"], ["up"]],
  ),
  row(
    "repeat-standalone",
    { native: false },
    [space[0], key("repeat", " "), space[1], enter[0], key("repeat", "Enter"), enter[1]],
    [["down"], ["repeat"], ["up", "click"], ["down", "click"], ["repeat"], ["up"]],
  ),
  row(
    "stock-pressable",
    { native: false, custom: true },
    [...space, ...enter],
    [...duringUp, ...duringDown],
  ),
  row("press-click-identity", { native: false, press: "observe" }, space, [
    ["down"],
    ["up", "press", "click"],
  ]),
  row("press-veto", { native: false, press: "veto" }, space, [["down"], ["up", "press"]]),
  {
    id: "disabled-tab-exit",
    native: false,
    disabled: true,
    steps: [...tab, ...enter, ...space, ...tab],
    expected: [["focus"], [], [], [], [], [], ["blur"], []],
  },
];

if (genericKeys && !stock) {
  cases.push(
    row(
      "public-custom-repeat",
      { publicButton: "custom" },
      [enter[0], enterRepeat, enter[1], ...enter, space[0], spaceRepeat, space[1]],
      [["down", "click"], ["repeat"], ["up"], ...duringDown, ["down"], ["repeat"], ["up", "click"]],
    ),
    row(
      "public-stock-release",
      { publicButton: "stock" },
      [enter[0], enterRepeat, enter[1], ...space],
      [["down"], ["down"], ["up", "click"], ["down"], ["up", "click"]],
    ),
    row(
      "early-scope-repeat",
      { native: true, composite: true, tag: "button", scope: true, ancestor: "observe" },
      [space[0], spaceRepeat, space[1], key("down", "Escape"), key("up", "Escape")],
      [["down", "click"], ["repeat"], ["up"], ["down"], ["up"]],
    ),
    row(
      "ancestor-veto-with-repeat",
      { native: false, ancestor: "veto" },
      [enter[0], enterRepeat, enter[1], ...space],
      [["down"], ["repeat"], ["up"], ["down"], ["up", "click"]],
    ),
    row(
      "callback-veto-with-repeat",
      { native: false, veto: "up", ancestor: "observe" },
      [space[0], spaceRepeat, space[1], ...enter],
      [["down"], ["repeat"], ["up"], ...duringDown],
    ),
    row(
      "focus-moves-between-key-phases",
      { native: false },
      [space[0], { phase: "focus-after" }, spaceRepeat, space[1], focus, ...space],
      [["down"], ["blur"], [], [], ["focus"], ...duringUp],
    ),
    row(
      "focus-returns-before-release",
      { native: false },
      [space[0], { phase: "focus-after" }, focus, spaceRepeat, space[1], ...space],
      [["down"], ["blur"], ["focus"], ["repeat"], ["up"], ...duringUp],
    ),
    row(
      "focused-descendant-keeps-generic-events",
      { native: false, child: true, ancestor: "observe" },
      [{ phase: "focus-child" }, enter[0], enterRepeat, enter[1], focus, ...enter],
      [["blur"], ["down"], ["down"], ["up"], ["focus"], ...duringDown],
    ),
  );
}

if (!stock && (!legacy || genericKeys)) {
  const activation = legacy ? duringUp : duringDown;
  cases.push(
    row("507-submit", { publicButton: "stock", formAction: "submit" }, space, activation),
    row("507-veto-submit", { publicButton: "stock", formAction: "veto-submit" }, space, activation),
    row("536-reset", { publicButton: "stock", formAction: "reset" }, space, activation),
    row("536-veto-reset", { publicButton: "stock", formAction: "veto-reset" }, space, activation),
    row("536-ordinary", { publicButton: "stock", formAction: "ordinary" }, space, activation),
  );
}

if (legacy) {
  cases.push(
    row(
      "legacy-custom-ordinary-key",
      { publicButton: "custom" },
      [key("down", "Escape"), key("up", "Escape")],
      [["down"], ["up"]],
    ),
  );
}

type ProbeEvent = {
  target: unknown;
  currentTarget: unknown;
  nativeEvent: {
    key?: string;
    repeat?: boolean;
    detail?: number;
    target?: number;
    rnbaseButtonKey?: boolean;
  };
  preventDefault(): void;
  preventBaseUIHandler?(): void;
};
type Call = {
  name: string;
  targetMatches: boolean;
  currentTargetMatches: boolean;
  native: ProbeEvent["nativeEvent"];
  event: ProbeEvent;
};
type Probe = {
  current: React.ComponentRef<typeof View> | null;
  calls: Call[];
  formCalls: {
    type: string;
    targetMatches: boolean;
    currentTargetMatches: boolean;
    submitterMatches?: boolean;
    preventedBefore: boolean;
    preventedAfter: boolean;
  }[];
  callOrder: string[];
  restoredDisabled?: boolean;
  ancestor: { phase: string; payload: ProbeEvent["nativeEvent"] }[];
};

function Fixture({
  scenario,
  probe,
  revision,
}: {
  scenario: Scenario;
  probe: Probe;
  revision: number;
}) {
  const form = React.useRef<React.ComponentRef<typeof Form>>(null);
  const button = <HookButton scenario={scenario} probe={probe} revision={revision} />;
  const recordFormAction = (event: React.SyntheticEvent) => {
    probe.callOrder.push(event.type);
    const preventedBefore = event.isDefaultPrevented();
    event.preventDefault();
    probe.formCalls.push({
      type: event.type,
      targetMatches: Object.is(event.target, form.current),
      currentTargetMatches: Object.is(event.currentTarget, form.current),
      ...(event.type === "submit" && {
        submitterMatches:
          "submitter" in event.nativeEvent && event.nativeEvent.submitter === probe.current,
      }),
      preventedBefore,
      preventedAfter: event.isDefaultPrevented(),
    });
  };
  const content = scenario.formAction ? (
    <Form ref={form} onReset={recordFormAction} onSubmit={recordFormAction}>
      <Toolbar.Root>{button}</Toolbar.Root>
    </Form>
  ) : (
    button
  );
  const scoped = scenario.scope ? <HardwareScope>{content}</HardwareScope> : content;
  const onAncestorKey = (phase: string) => (event: ProbeEvent) => {
    probe.ancestor.push({ phase, payload: event.nativeEvent });
    if (
      scenario.ancestor === "veto" &&
      phase === "capture-down" &&
      event.nativeEvent.key === "Enter"
    ) {
      event.preventDefault();
    }
  };
  return (
    <View
      testID="tree"
      collapsable={false}
      {...(scenario.ancestor && {
        onKeyDownCapture: onAncestorKey("capture-down"),
        onKeyUpCapture: onAncestorKey("capture-up"),
        onKeyDown: onAncestorKey("bubble-down"),
        onKeyUp: onAncestorKey("bubble-up"),
      })}
    >
      <View testID="before" focusable />
      {scenario.context ? <CompositeRoot>{scoped}</CompositeRoot> : scoped}
      <View testID="after" focusable />
    </View>
  );
}

function HookButton({
  scenario,
  probe,
  revision,
}: {
  scenario: Scenario;
  probe: Probe;
  revision: number;
}) {
  const { disabled, native, composite, nested, role, veto, tabIndex, custom } = scenario;
  const keyboardRef = React.useRef<React.ComponentRef<typeof View>>(null);
  const keyboard = useNativeButtonKeyboard(
    keyboardRef,
    !stock && !disabled && !scenario.publicButton,
    false,
  );
  const keyboardOptions = { native, composite, activateKeyboardClick: keyboard.activate };
  const button = useButton({
    ...keyboardOptions,
    disabled,
    focusableWhenDisabled: disabled || undefined,
  });
  const inner = useButton(keyboardOptions);
  const observe = (name: string) => (event: ProbeEvent) => {
    const phase = name === "down" && event.nativeEvent.repeat ? "repeat" : name;
    probe.callOrder.push(phase);
    probe.calls.push({
      name: phase,
      targetMatches: event.target === probe.current,
      currentTargetMatches: event.currentTarget === probe.current,
      native: event.nativeEvent,
      event,
    });
    if ((name === "down" && veto === "down") || (name === "up" && veto === "up"))
      event.preventDefault();
    if (
      (name === "down" && veto === "base-down") ||
      (name === "up" && veto === "base-up") ||
      ((name === "down" || name === "up") && veto === "base-both")
    ) {
      event.preventBaseUIHandler?.();
    }
    if (name === "press" && scenario.press === "veto") event.preventDefault();
    if (name === "click" && scenario.formAction?.startsWith("veto-")) event.preventDefault();
  };
  const remember = React.useCallback(
    (value: React.ComponentRef<typeof View> | null) => {
      probe.current = value;
    },
    [probe],
  );
  const ref = useMergedRefs(keyboardRef, remember, scenario.forwardRef ? button.buttonRef : null);
  const events = {
    onKeyDown: observe("down"),
    onKeyUp: observe("up"),
    onClick: observe("click"),
    ...(scenario.press && { onPress: observe("press") }),
    onFocus(event: ProbeEvent) {
      if (event.target === event.currentTarget) observe("focus")(event);
    },
    onBlur(event: ProbeEvent) {
      if (event.target === event.currentTarget) observe("blur")(event);
    },
  };
  if (scenario.publicButton) {
    const action = scenario.formAction;
    const type = action === "veto-submit" ? "submit" : action === "veto-reset" ? "reset" : action;
    const element = (
      <Button
        ref={remember}
        testID="probe"
        type={type === "ordinary" ? undefined : type}
        nativeButton={scenario.publicButton === "stock"}
        render={scenario.publicButton === "custom" ? <Pressable /> : undefined}
        {...events}
      />
    );
    return scenario.formAction ? <Toolbar.Button render={element} /> : element;
  }
  const handlers = {
    ...events,
    testID: "probe",
    ...(tabIndex === undefined ? {} : { tabIndex }),
    ...(role === undefined ? {} : { role }),
    ...(scenario.tag === "a" ? { href: "#test" } : {}),
    ...(scenario.id === "136" ? { disabled: true } : {}),
  };
  const props = button.getButtonProps(nested ? inner.getButtonProps(handlers) : handlers);
  if (scenario.id === "136") probe.restoredDisabled = props.disabled;
  const Host = hosts[scenario.tag ?? "span"];
  return (
    <>
      {custom ? (
        <Pressable {...props} key={revision} ref={ref} onPress={props.onClick} />
      ) : (
        <Host {...props} key={revision} ref={ref}>
          {scenario.child && (
            <View
              testID="child"
              focusable
              onKeyDownCapture={(event) => event.preventDefault()}
              onClick={(event) => event.stopPropagation()}
            />
          )}
        </Host>
      )}
      {keyboard.registration}
    </>
  );
}

type Node = ReturnType<typeof find>;
type NativeRecord = {
  type: string;
  tag: number;
  nativeClass: string;
  payload: ProbeEvent["nativeEvent"];
};
type Frame = {
  focused: number;
  events: NativeRecord[];
  enabled: boolean;
  clickable: boolean;
  accessibilityDisabled: boolean;
};
const projectedProps = [
  "testID",
  "focusable",
  "accessible",
  "role",
  "accessibilityState",
  "inputTag",
  "buttonActivation",
  "keyBindings",
  "targetTag",
] as const;
function project(node: Node): {
  tag: number;
  name: string;
  props: Record<string, unknown>;
  children: ReturnType<typeof project>[];
} {
  const props = (node.props ?? {}) as Record<string, unknown>;
  return {
    tag: node.tag,
    name: node.name,
    props: Object.fromEntries(
      projectedProps.flatMap((key) => (props[key] === undefined ? [] : [[key, props[key]]])),
    ),
    children: node.children.map(project),
  };
}

function write(name: string, value: unknown) {
  const file = join(exchange!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}
async function read(name: string): Promise<Frame> {
  const file = join(exchange!, name + ".json");
  const limit = Date.now() + 150_000;
  while (!existsSync(file) && Date.now() < limit) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return JSON.parse(readFileSync(file, "utf8"));
}

const selection = new RegExp(process.env.RNBASE_USE_BUTTON_FILTER ?? ".");
const selected = cases.filter(({ id }) => selection.test(id));
beforeAll(() => {
  if (exchange) write("scenarios", { ids: selected.map(({ id }) => id) });
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

(exchange ? test : test.skip).each(selected)("Android useButton $id", async (scenario) => {
  const probe: Probe = { current: null, calls: [], formCalls: [], callOrder: [], ancestor: [] };
  const stockActivation = scenario.publicButton === "stock" && (!scenario.formAction || legacy);
  const render = async (revision: number) =>
    React.act(async () =>
      fabric.renderer.render(
        <Fixture scenario={scenario} probe={probe} revision={revision} />,
        surface,
        null,
        true,
      ),
    );
  await render(0);
  const firstTag = find("probe").tag;
  const props = find("probe").props as ViewProps;
  const issues: string[] = [];
  function check(fn: () => void) {
    try {
      fn();
    } catch (error) {
      issues.push(String(error));
    }
  }
  check(() => {
    expect(find("probe").name).toBe("RCTView");
    expect(Boolean(props.accessibilityState?.disabled)).toBe(Boolean(scenario.disabled));
    if (scenario.id === "136") expect(probe.restoredDisabled).toBe(false);
    if (scenario.role)
      expect(props.role).toBe(scenario.role === "gridcell" ? "cell" : scenario.role);
  });
  write(scenario.id + "-plan", {
    tree: project(find("tree")),
    genericKeys: genericKeys || scenario.disabled,
    steps: scenario.steps,
  });
  const observations = [];
  let focusTag = find("before").tag;
  for (const [index, step] of scenario.steps.entries()) {
    const prefix = scenario.id + "-" + index;
    fabric.dispatchCommand.mockClear();
    if (step.phase === "focus") {
      await React.act(async () => probe.current!.focus());
    }
    if (step.phase === "focus-after" || step.phase === "focus-child") {
      const node = find(step.phase === "focus-after" ? "after" : "child");
      await React.act(async () => fabric.dispatchCommand(node, "focus", []));
    }
    if (step.phase === "replace") {
      await render(1);
      check(() => {
        expect(find("probe").tag).not.toBe(firstTag);
        expect(probe.restoredDisabled).toBe(false);
      });
    }
    const commands = () =>
      fabric.dispatchCommand.mock.calls.map(([node, command, args]) => ({
        tag: node.tag,
        command,
        args,
      }));
    write(prefix + "-input", {
      commands: commands(),
      ...(step.phase === "replace" && { tree: project(find("tree")) }),
    });
    fabric.dispatchCommand.mockClear();
    const before = await read(prefix + "-events");
    const deliver = async (frame: Frame) => {
      const nodes = new Map<number, Node>();
      const walk = (node: Node) => {
        nodes.set(node.tag, node);
        node.children.forEach(walk);
      };
      walk(find("tree"));
      for (const event of frame.events) {
        const node = nodes.get(event.tag);
        if (!node && step.phase === "replace") continue;
        if (!node) throw new Error("Android event has no committed Fabric target: " + event.tag);
        await fabric.dispatchNode(node, event.type, event.payload);
      }
    };
    await deliver(before);
    const activation = commands();
    write(prefix + "-react", { commands: activation });
    const settled = await read(prefix + "-settled");
    await deliver(settled);

    const calls = probe.calls.splice(0);
    const formCalls = probe.formCalls.splice(0);
    const callOrder = probe.callOrder.splice(0);
    const ancestor = probe.ancestor.splice(0);
    if (scenario.expected[index].includes("focus")) focusTag = find("probe").tag;
    if (scenario.expected[index].includes("blur")) focusTag = find("after").tag;
    if (step.phase === "focus-child") focusTag = find("child").tag;
    if (step.phase === "replace") focusTag = find("before").tag;
    if (step.phase === "tap") focusTag = -1; // Android enters touch mode on contact.
    if (focusTag === -1 && "key" in step && step.key === "Tab") focusTag = find("before").tag;
    observations.push({
      step,
      before,
      commands: activation,
      settled,
      ancestor,
      formCalls,
      callOrder,
      calls: calls.map(({ name, targetMatches, currentTargetMatches, native }) => ({
        name,
        targetMatches,
        currentTargetMatches,
        native,
      })),
    });
    check(() => {
      const formAction = scenario.formAction;
      const expectedFormAction =
        (formAction === "reset" || formAction === "submit") &&
        step.phase === (legacy ? "up" : "down");
      expect(callOrder).toEqual(
        expectedFormAction ? [...scenario.expected[index], formAction] : scenario.expected[index],
      );
      expect(formCalls).toEqual(
        expectedFormAction
          ? [
              {
                type: formAction,
                targetMatches: true,
                currentTargetMatches: true,
                ...(formAction === "submit" && { submitterMatches: true }),
                preventedBefore: false,
                preventedAfter: true,
              },
            ]
          : [],
      );
    });
    check(() => {
      expect({ step, focus: settled.focused, calls: calls.map(({ name }) => name) }).toEqual({
        step,
        focus: focusTag,
        calls: scenario.expected[index],
      });
    });
    check(() => {
      const targetsChild = scenario.child && "key" in step && focusTag === find("child").tag;
      expect(
        calls.every(
          ({ targetMatches, currentTargetMatches }) =>
            currentTargetMatches && targetMatches === !targetsChild,
        ),
      ).toBe(true);
      if (scenario.disabled) {
        expect(settled.enabled).toBe(true);
        expect(settled.clickable).toBe(false);
        expect(settled.accessibilityDisabled).toBe(true);
      }
      if ("key" in step && step.key !== "Tab") {
        const target = focusTag;
        const type = step.phase === "up" ? "topKeyUp" : "topKeyDown";
        const keyEvents = before.events.filter(
          (event) => event.tag === target && event.type === type,
        );
        expect(keyEvents.map(({ payload }) => payload.key)).toEqual([step.key]);
        const linked = target === find("probe").tag && !stockActivation && !scenario.disabled;
        const owned =
          linked &&
          step.key !== "Escape" &&
          (!genericKeys || step.phase === "repeat" || scenario.scope);
        if (owned) {
          expect(keyEvents[0].nativeClass).toBe("HardwareKeyEvent");
          expect(keyEvents[0].payload).toMatchObject({
            rnbaseButtonKey: true,
            repeat: step.phase === "repeat",
          });
        } else if (genericKeys && !scenario.disabled) {
          expect(keyEvents[0].nativeClass).toBe(
            step.phase === "up" ? "KeyUpEvent" : "KeyDownEvent",
          );
          expect(keyEvents[0].payload.repeat).toBeUndefined();
        }
        for (const call of calls) {
          expect(call.native.target).toBe(target);
          if (call.name !== "click" || !stockActivation) {
            expect(call.native.key).toBe(step.key);
          }
          if (call.name === "click" && !stock && !stockActivation)
            expect(call.native.detail).toBe(0);
        }
        if (scenario.ancestor) {
          const phase = step.phase === "up" ? "up" : "down";
          expect(ancestor.map((call) => call.phase)).toEqual([
            `capture-${phase}`,
            `bubble-${phase}`,
          ]);
          expect(ancestor.map((call) => call.payload)).toEqual([
            keyEvents[0].payload,
            keyEvents[0].payload,
          ]);
        }
        if (stockActivation || targetsChild) {
          expect(before.events.filter(({ type }) => type === "topClick")).toHaveLength(
            Number(step.phase === "up"),
          );
          expect(settled.events.filter(({ type }) => type === "topClick")).toHaveLength(0);
          expect(activation.filter(({ command }) => command === "activateButton")).toHaveLength(0);
        } else if (!stock) {
          const expectedClick = scenario.expected[index].some(
            (name) => name === "click" || name === "press",
          );
          expect(settled.events.filter(({ type }) => type === "topClick")).toHaveLength(
            Number(expectedClick),
          );
          expect(activation.filter(({ command }) => command === "activateButton")).toHaveLength(
            Number(expectedClick),
          );
          expect(before.events.filter(({ type }) => type === "topClick")).toHaveLength(0);
        }
      }
      if (step.phase === "tap") {
        expect(
          before.events
            .filter(({ tag, type }) => tag === find("probe").tag && type.startsWith("topTouch"))
            .map(({ type }) => type),
        ).toEqual(["topTouchStart", "topTouchEnd"]);
      }
      const press = calls.find(({ name }) => name === "press");
      const click = calls.find(({ name }) => name === "click");
      if (press && click) expect(press.event).toBe(click.event);
    });
  }
  write(scenario.id + "-observations", { observations, issues });
  expect(issues).toEqual([]);
});
