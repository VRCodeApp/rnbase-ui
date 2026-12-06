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
      buttonActivation: "boolean",
      choiceActivation: "boolean",
      focusDisabledRadio: "boolean",
      inputTag: "number",
      keyBindings: "Array",
      menuBindings: "Array",
      menuTrigger: "boolean",
      skipKeyboardTab: "boolean",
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
          directEventTypes: {
            ...base.directEventTypes,
            topHardwareKey: { registrationName: "onHardwareKey" },
          },
          validAttributes: {
            ...base.validAttributes,
            ...Object.fromEntries(Object.keys(fields).map((key) => [key, true])),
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

const imperative = process.env.RNBASE_CHOICE_KEY_IMPERATIVE !== "0";
const fabric = createFabricHarness({ viewFocus: imperative, imperativeEvents: imperative });
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { View, Pressable, requireNativeComponent } =
  require("react-native") as typeof import("react-native");
const HardwareScope = requireNativeComponent<ViewProps>("RnbaseHardwareKeyScope");
const { Checkbox } =
  require("@rnbase-ui/react/checkbox") as typeof import("@rnbase-ui/react/checkbox");
const { Switch } = require("@rnbase-ui/react/switch") as typeof import("@rnbase-ui/react/switch");
const { Radio } = require("@rnbase-ui/react/radio") as typeof import("@rnbase-ui/react/radio");
const { RadioGroup } =
  require("@rnbase-ui/react/radio-group") as typeof import("@rnbase-ui/react/radio-group");
const { Field } = require("@rnbase-ui/react/field") as typeof import("@rnbase-ui/react/field");
const { Form } = require("@rnbase-ui/react/form") as typeof import("@rnbase-ui/react/form");
const { host } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const SubmitButton = host("button");

const exchange = process.env.RNBASE_CHOICE_KEY_EXCHANGE;
const surface = 1;
const find = (id: string) => fabric.find(surface, id)!;
type Node = ReturnType<typeof find>;
type ProjectedNode = {
  tag: number;
  name: string;
  props: Record<string, unknown>;
  children: ProjectedNode[];
};
type KeyEvent = {
  nativeEvent: unknown;
  target: unknown;
  currentTarget: unknown;
  defaultPrevented?: boolean | undefined;
  preventDefault(): void;
};
type Frame = {
  focused: number;
  events: { tag: number; type: string; nativeClass?: string; payload: Record<string, unknown> }[];
  accessibilityDisabled: boolean;
  enabled: boolean;
};
type ChoiceNode = {
  tag: number;
  identity: number;
  className: string;
  checkable: boolean;
  checked: boolean;
  focused: boolean;
};
type Choice = "checkbox" | "switch" | "radio";
type Phase = "down" | "repeat" | "up";
type ChoiceKey = "Enter" | " ";
type Key = ChoiceKey | "Escape";
type Step = { phase: Phase; key: Key | "Tab" } | { phase: "focus" | "focus-sibling" | "tap" };
type Scenario = {
  id: string;
  choice: Choice;
  standaloneField?: boolean;
  keys: Key[];
  form?: "owner" | "external" | "nested-external";
  submitter?: "missing" | "disabled";
  submit?: boolean;
  veto?: "down" | "up" | "change" | "form" | "wrapper" | "submitter";
  nativeButton?: boolean;
  role?: "button" | "checkbox";
  readOnly?: boolean;
  disabled?: boolean;
  tap?: boolean;
  scope?: boolean;
  sibling?: boolean;
  captureVeto?: { phase: "down" | "up"; key: ChoiceKey };
};

const cases: Scenario[] = [
  {
    id: "radio-field-260-disabled",
    choice: "radio",
    keys: [],
    standaloneField: true,
    disabled: true,
  },
  { id: "radio-field-readonly", choice: "radio", keys: [], standaloneField: true, readOnly: true },
  { id: "checkbox-333-space", choice: "checkbox", keys: [" "] },
  { id: "checkbox-346-enter", choice: "checkbox", keys: ["Enter"] },
  { id: "checkbox-766-submit", choice: "checkbox", keys: ["Enter"], form: "owner", submit: true },
  {
    id: "checkbox-804-child-veto",
    choice: "checkbox",
    keys: ["Enter"],
    form: "owner",
    veto: "down",
  },
  {
    id: "checkbox-832-form-veto",
    choice: "checkbox",
    keys: ["Enter"],
    form: "owner",
    veto: "form",
  },
  {
    id: "checkbox-866-readonly",
    choice: "checkbox",
    keys: ["Enter"],
    form: "owner",
    readOnly: true,
    submit: true,
  },
  {
    id: "checkbox-895-native-button",
    choice: "checkbox",
    keys: ["Enter"],
    form: "owner",
    nativeButton: true,
    submit: true,
  },
  {
    id: "checkbox-931-no-submitter",
    choice: "checkbox",
    keys: ["Enter"],
    form: "owner",
    submitter: "missing",
  },
  {
    id: "checkbox-958-disabled-submitter",
    choice: "checkbox",
    keys: ["Enter"],
    form: "owner",
    submitter: "disabled",
  },
  {
    id: "checkbox-1010-external",
    choice: "checkbox",
    keys: ["Enter"],
    form: "external",
    submit: true,
  },
  {
    id: "checkbox-1936-native-button",
    choice: "checkbox",
    keys: ["Enter", " "],
    nativeButton: true,
    tap: true,
  },
  { id: "switch-116-enter", choice: "switch", keys: ["Enter"] },
  { id: "switch-116-space", choice: "switch", keys: [" "] },
  {
    id: "switch-1343-native-button",
    choice: "switch",
    keys: ["Enter", " "],
    nativeButton: true,
    tap: true,
  },
  { id: "radio-group-73-space", choice: "radio", keys: [" "] },
  { id: "radio-group-97-enter", choice: "radio", keys: ["Enter"] },
  {
    id: "checkbox-space-form",
    choice: "checkbox",
    keys: [" ", "Enter"],
    form: "owner",
    submit: true,
  },
  {
    id: "checkbox-wrapper-veto",
    choice: "checkbox",
    keys: ["Enter"],
    form: "owner",
    veto: "wrapper",
  },
  {
    id: "checkbox-submitter-veto",
    choice: "checkbox",
    keys: ["Enter"],
    form: "owner",
    veto: "submitter",
  },
  {
    id: "checkbox-external-over-enclosing",
    choice: "checkbox",
    keys: ["Enter"],
    form: "nested-external",
    submit: true,
  },
  { id: "switch-enter-form", choice: "switch", keys: ["Enter"], form: "owner" },
  { id: "radio-enter-form", choice: "radio", keys: ["Enter"], form: "owner" },
  { id: "checkbox-role-override", choice: "checkbox", keys: ["Enter", " "], role: "button" },
  { id: "switch-role-override", choice: "switch", keys: ["Enter", " "], role: "checkbox" },
  { id: "radio-role-override", choice: "radio", keys: ["Enter", " "], role: "button" },
  ...(["checkbox", "switch", "radio"] as const).flatMap((choice): Scenario[] => [
    { id: `${choice}-space-veto-down`, choice, keys: [" "], veto: "down" },
    { id: `${choice}-space-veto-up`, choice, keys: [" "], veto: "up" },
    { id: `${choice}-space-veto-change`, choice, keys: [" "], veto: "change" },
    { id: `${choice}-disabled`, choice, keys: ["Enter", " "], disabled: true },
  ]),
  { id: "switch-enter-veto-down", choice: "switch", keys: ["Enter"], veto: "down" },
  ...[false, true].flatMap((scope): Scenario[] => {
    const route = scope ? "ancestor" : "standalone";
    return [
      {
        id: `checkbox-capture-${route}`,
        choice: "checkbox",
        keys: [" ", "Enter"],
        form: "owner",
        captureVeto: { phase: "down", key: "Enter" },
        scope,
      },
      {
        id: `switch-capture-${route}`,
        choice: "switch",
        keys: ["Enter", " "],
        captureVeto: { phase: "down", key: "Enter" },
        scope,
      },
      {
        id: `radio-capture-${route}`,
        choice: "radio",
        keys: [" "],
        captureVeto: { phase: "up", key: " " },
        scope,
      },
      {
        id: `sibling-and-plain-${route}`,
        choice: "checkbox",
        keys: ["Escape"],
        sibling: true,
        scope,
      },
    ];
  }),
];

const filter = new RegExp(process.env.RNBASE_CHOICE_KEY_FILTER ?? ".");
const selected = [false, true].flatMap((genericKeys) =>
  cases
    .map((scenario) => ({
      ...scenario,
      genericKeys,
      id: `${scenario.id}-${genericKeys ? "generic" : "default"}`,
    }))
    .filter(({ id }) => filter.test(id)),
);
const projectedProps = [
  "testID",
  "focusable",
  "accessible",
  "role",
  "accessibilityRole",
  "accessibilityState",
  "inputTag",
  "buttonActivation",
  "choiceActivation",
  "focusDisabledRadio",
  "keyBindings",
  "menuTrigger",
  "skipKeyboardTab",
  "targetTag",
];

function project(node: Node): ProjectedNode {
  const props = (node.props ?? {}) as Record<string, unknown>;
  return {
    tag: node.tag,
    name: node.name,
    props: Object.fromEntries(
      projectedProps.filter((key) => props[key] !== undefined).map((key) => [key, props[key]]),
    ),
    children: node.children.map(project),
  };
}

function write(name: string, value: unknown) {
  const file = join(exchange!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

async function read<T = Frame>(name: string): Promise<T> {
  const file = join(exchange!, name + ".json");
  const limit = Date.now() + 150_000;
  while (!existsSync(file) && Date.now() < limit) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return JSON.parse(readFileSync(file, "utf8"));
}

function commandLog() {
  return fabric.dispatchCommand.mock.calls.map(([node, command, args]) => ({
    tag: node.tag,
    command,
    args,
  }));
}

async function deliver(frame: Frame) {
  const nodes = new Map<number, Node>();
  function visit(node: Node) {
    nodes.set(node.tag, node);
    node.children.forEach(visit);
  }
  visit(find("tree"));
  for (const event of frame.events) {
    const node = nodes.get(event.tag);
    if (!node) throw new Error(`No committed Fabric target for ${event.type} at ${event.tag}`);
    await fabric.dispatchNode(node, event.type, event.payload);
  }
}

beforeAll(() => {
  if (exchange) write("scenarios", { ids: selected.map(({ id }) => id) });
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

(exchange ? test : test.skip).each(selected)("Android public choice $id", async (scenario) => {
  const { id, choice, keys, form, submitter, veto, nativeButton, readOnly, disabled, genericKeys } =
    scenario;
  const ref = React.createRef<React.ComponentRef<typeof Checkbox.Root>>();
  const wrapper = React.createRef<React.ComponentRef<typeof View>>();
  const sibling = React.createRef<React.ComponentRef<typeof View>>();
  const owner = React.createRef<React.ComponentRef<typeof Form>>();
  const defaultButton = React.createRef<React.ComponentRef<typeof SubmitButton>>();
  const change = jest.fn(
    (
      value: unknown,
      details: { event: unknown; reason: string; isCanceled: boolean; cancel(): void },
    ) => {
      if (veto === "change") details.cancel();
      return [value, details.event] as const;
    },
  );
  const click = jest.fn((event: { nativeEvent: unknown }) => event.nativeEvent);
  const parentClick = jest.fn((event: { nativeEvent: unknown }) => event.nativeEvent);
  const siblingClick = jest.fn();
  const keyCalls: { name: string; event: KeyEvent; hostsMatch: boolean; prevented: boolean }[] = [];
  function recordKey(name: string, event: KeyEvent, currentTarget: unknown) {
    const { key, target } = event.nativeEvent as { key?: string; target?: number };
    if (key === "Tab") return;
    keyCalls.push({
      name,
      event,
      hostsMatch:
        event.target ===
          (scenario.sibling && target === find("sibling").tag ? sibling.current : ref.current) &&
        event.currentTarget === currentTarget,
      prevented: event.defaultPrevented === true,
    });
  }
  function capture(phase: "down" | "up", event: KeyEvent) {
    // Veto the first notification for this Android phase, as a one-shot consumer would.
    if (
      keyCalls.length === 0 &&
      scenario.captureVeto?.phase === phase &&
      scenario.captureVeto.key === (event.nativeEvent as { key?: string }).key
    )
      event.preventDefault();
    recordKey(`parent-capture-${phase}`, event, wrapper.current);
  }
  const defaultClick = jest.fn((event: { nativeEvent: unknown; preventDefault(): void }) => {
    if (veto === "submitter") event.preventDefault();
    return event.nativeEvent;
  });
  const otherClick = jest.fn();
  const focus = jest.fn(
    (event: { target: unknown; currentTarget: unknown }) =>
      event.target === ref.current && event.currentTarget === ref.current,
  );
  const down = jest.fn((event: KeyEvent) => {
    recordKey("child-down", event, ref.current);
    if (veto === "down") event.preventDefault();
    return {
      event: event.nativeEvent,
      correctHost: event.target === ref.current && event.currentTarget === ref.current,
    };
  });
  const up = jest.fn((event: KeyEvent) => {
    recordKey("child-up", event, ref.current);
    if (veto === "up") event.preventDefault();
    return {
      event: event.nativeEvent,
      correctHost: event.target === ref.current && event.currentTarget === ref.current,
    };
  });
  const formDown = jest.fn((event: KeyEvent) => {
    recordKey("form-down", event, owner.current);
    const result = {
      prevent: event.defaultPrevented,
      event: event.nativeEvent,
      correctHost: event.target === ref.current && event.currentTarget === owner.current,
    };
    if (veto === "form") event.preventDefault();
    return result;
  });
  const onSubmit = jest.fn((event: KeyEvent) => {
    event.preventDefault();
    return {
      form: event.currentTarget,
      target: event.target,
      submitter: (event.nativeEvent as Event & { submitter?: unknown }).submitter,
      event: event.nativeEvent,
    };
  });
  const onFormSubmit = jest.fn();
  const otherSubmit = jest.fn();
  const props = {
    testID: "probe",
    ref,
    ...(scenario.role && { role: scenario.role }),
    nativeButton,
    disabled,
    readOnly,
    onClick: click,
    onFocus: focus,
    onKeyDownCapture: (event: KeyEvent) => recordKey("child-capture-down", event, ref.current),
    onKeyUpCapture: (event: KeyEvent) => recordKey("child-capture-up", event, ref.current),
    onKeyDown(event: KeyEvent) {
      if ((event.nativeEvent as { key?: string }).key !== "Tab") down(event);
    },
    onKeyUp(event: KeyEvent) {
      if ((event.nativeEvent as { key?: string }).key !== "Tab") up(event);
    },
    render: nativeButton ? <Pressable /> : undefined,
  };
  const external = form === "external" || form === "nested-external";
  const element = scenario.standaloneField ? (
    <Field.Root
      render={(fieldProps, state) => (
        <View {...fieldProps} testID={state.focused ? "field-focused" : "field-idle"} />
      )}
    >
      <Radio.Root value="a" {...props} />
    </Field.Root>
  ) : choice === "radio" ? (
    <RadioGroup name="test-choice" onValueChange={change}>
      <Radio.Root value="a" {...props} />
    </RadioGroup>
  ) : choice === "checkbox" ? (
    <Checkbox.Root
      {...props}
      onCheckedChange={change}
      {...(external && { form: "owner", name: "test-choice" })}
    />
  ) : (
    <Switch.Root {...props} name="test-choice" onCheckedChange={change} />
  );
  const choiceElement =
    choice === "checkbox" && form === "owner" ? (
      <Field.Root name="test-choice">{element}</Field.Root>
    ) : (
      element
    );
  const choiceTree = (
    <View
      ref={wrapper}
      collapsable={false}
      onClick={parentClick}
      onKeyDownCapture={(event) => capture("down", event)}
      onKeyUpCapture={(event) => capture("up", event)}
      onKeyDown={(event) => {
        recordKey("parent-down", event, wrapper.current);
        if (veto === "wrapper") event.preventDefault();
      }}
      onKeyUp={(event) => recordKey("parent-up", event, wrapper.current)}
    >
      {choiceElement}
      {scenario.sibling && (
        <View
          testID="sibling"
          ref={sibling}
          focusable
          onClick={siblingClick}
          onKeyDown={(event) => recordKey("sibling-down", event, sibling.current)}
          onKeyUp={(event) => recordKey("sibling-up", event, sibling.current)}
        />
      )}
    </View>
  );
  const routedChoiceTree = scenario.scope ? (
    <HardwareScope>{choiceTree}</HardwareScope>
  ) : (
    choiceTree
  );
  const ownerTree = form && (
    <Form
      id="owner"
      ref={owner}
      testID="owner"
      onKeyDown={formDown}
      onSubmit={onSubmit}
      onFormSubmit={onFormSubmit}
    >
      {form === "owner" && routedChoiceTree}
      {submitter !== "missing" && (
        <SubmitButton
          testID="submit"
          type="submit"
          ref={defaultButton}
          disabled={submitter === "disabled"}
          onClick={defaultClick}
        />
      )}
      {submitter === "disabled" && <SubmitButton type="submit" onClick={otherClick} />}
    </Form>
  );
  await React.act(async () =>
    fabric.renderer.render(
      <View testID="tree" collapsable={false}>
        <View testID="before" focusable />
        {form === "nested-external" ? (
          <Form onSubmit={otherSubmit}>
            {routedChoiceTree}
            <SubmitButton type="submit" onClick={otherClick} />
          </Form>
        ) : (
          form !== "owner" && routedChoiceTree
        )}
        {ownerTree}
        <View testID="after" focusable />
      </View>,
      surface,
      null,
      true,
    ),
  );

  const tab: Step[] = [
    { phase: "down", key: "Tab" },
    { phase: "up", key: "Tab" },
  ];
  const steps: Step[] = choice === "radio" && !disabled ? [{ phase: "focus" }] : [...tab];
  if (scenario.standaloneField) {
    expect(find("field-idle")).toBeDefined();
    if (disabled) {
      steps.push(
        { phase: "focus" },
        { phase: "focus" },
        { phase: "down", key: " " },
        { phase: "up", key: " " },
        { phase: "down", key: "Enter" },
        { phase: "up", key: "Enter" },
      );
    }
    steps.push(...tab);
    // Wrap to Before, then cross the formerly focused disabled radio again.
    if (disabled) steps.push(...tab, ...tab);
  }
  for (const key of keys) {
    for (const phase of ["down", "repeat", "up"] as const) steps.push({ phase, key });
  }
  // A plain stock View only implements ref.focus() when RN's imperative focus flag is on.
  const siblingEntry: Step = imperative
    ? { phase: "focus-sibling" }
    : { phase: "down", key: "Tab" };
  if (scenario.sibling) {
    steps.push(siblingEntry);
    if (!imperative) steps.push({ phase: "up", key: "Tab" });
    for (const key of ["Enter", " "] as const) {
      for (const phase of ["down", "repeat", "up"] as const) steps.push({ phase, key });
    }
  }
  if (scenario.tap) steps.push({ phase: "tap" });
  write(`${id}-plan`, {
    tree: project(find("tree")),
    steps,
    genericKeys,
    imperative,
    choiceNodes: true,
  });
  const initialNode = await read<ChoiceNode>(`${id}-initial-node`);

  const probe = find("probe");
  let previousState = (probe.props as ViewProps).accessibilityState;
  const observations = [];
  for (const [index, step] of steps.entries()) {
    const prefix = `${id}-${index}`;
    fabric.dispatchCommand.mockClear();
    if (step.phase === "focus") await React.act(async () => ref.current!.focus());
    if (step.phase === "focus-sibling") await React.act(async () => sibling.current!.focus());
    keyCalls.length = 0;
    write(`${prefix}-input`, { commands: commandLog() });
    fabric.dispatchCommand.mockClear();
    const received = await read(`${prefix}-events`);
    await deliver(received);
    const commands = commandLog();
    write(`${prefix}-react`, { commands });
    const settled = await read(`${prefix}-settled`);
    await deliver(settled);
    const current = find("probe");
    const state = (current.props as ViewProps).accessibilityState;
    write(`${prefix}-committed`, {
      tag: current.tag,
      ...(state !== previousState && { accessibilityState: state ?? null }),
    });
    previousState = state;
    const node = await read<ChoiceNode>(`${prefix}-node`);
    observations.push({
      node,
      step,
      received,
      settled,
      commands,
      checked: state?.checked,
      ...(scenario.standaloneField && {
        fieldState: find("field-focused") ? "focused" : find("field-idle") ? "idle" : "missing",
      }),
      changed: change.mock.calls.length,
      ...(choice === "radio" && {
        radioChanges: change.mock.calls.map(([value, { event, reason, isCanceled }]) => ({
          value,
          event,
          reason,
          isCanceled,
        })),
        focusMatches: focus.mock.results.map(({ value }) => value),
      }),
      clicked: click.mock.calls.length,
      parentClicked: parentClick.mock.calls.length,
      siblingClicked: siblingClick.mock.calls.length,
      defaults: defaultClick.mock.calls.length,
      submitted: onSubmit.mock.calls.length,
      keys: [down.mock.calls.length, up.mock.calls.length],
      keyCalls: keyCalls.map(({ event, ...call }) => ({ ...call, payload: event.nativeEvent })),
      sameKeyEvent: keyCalls.every(({ event }) => event === keyCalls[0].event),
    });
  }
  write(`${id}-observations`, observations);

  expect(probe.name).toBe("RCTView");
  expect(initialNode).toMatchObject({ tag: probe.tag, checked: false, focused: false });
  if (!scenario.role) {
    const classes = {
      checkbox: "android.widget.CheckBox",
      switch: "android.widget.Switch",
      radio: "android.widget.RadioButton",
    };
    expect(initialNode).toMatchObject({ className: classes[choice], checkable: true });
  }
  if (scenario.standaloneField) {
    let expected = "before";
    for (const { step, received, settled, node, fieldState, checked } of observations) {
      if (step.phase === "focus") expected = "probe";
      if (step.phase === "down" && step.key === "Tab")
        expected = expected === "after" ? "before" : "after";
      const ownsFocus = expected === "probe";
      expect(settled.focused).toBe(find(expected).tag);
      expect(received.events.filter(({ type }) => type === "topClick")).toHaveLength(0);
      if (disabled && !ownsFocus) expect(settled.enabled).toBe(false);
      expect(node).toMatchObject({
        identity: initialNode.identity,
        focused: ownsFocus,
        checked: false,
      });
      expect(settled.accessibilityDisabled).toBe(Boolean(disabled));
      expect(fieldState).toBe(ownsFocus && !disabled ? "focused" : "idle");
      expect(checked).toBe(false);
    }
    expect(click).not.toHaveBeenCalled();
    return;
  }
  expect(focus).toHaveBeenCalledTimes(disabled ? 0 : 1);
  if (choice === "radio" && !disabled) expect(focus.mock.results[0]?.value).toBe(true);
  let checked = false;
  let changes = 0;
  let clicks = 0;
  let submits = 0;
  let submitClicks = 0;
  let siblingClicks = 0;
  let downs = 0;
  let ups = 0;
  let focused = disabled ? "after" : "probe";
  for (const observation of observations) {
    const { step, received, settled } = observation;
    if (step === siblingEntry) focused = "sibling";
    if (step.phase !== "tap") {
      expect(settled.focused).toBe(find(focused).tag);
    }
    if (disabled) expect(settled.accessibilityDisabled).toBe(true);
    const key = "key" in step ? step.key : undefined;
    if (!disabled && key && key !== "Tab") {
      const rising = step.phase !== "up";
      const phase = rising ? "down" : "up";
      const type = rising ? "topKeyDown" : "topKeyUp";
      const target = find(focused).tag;
      const linked = focused === "probe" && key !== "Escape";
      const keyEvents = received.events.filter((event) => event.type === type);
      if (linked || genericKeys) {
        expect(keyEvents).toEqual([
          expect.objectContaining({
            tag: target,
            nativeClass: linked ? "HardwareKeyEvent" : rising ? "KeyDownEvent" : "KeyUpEvent",
            payload: expect.objectContaining({ key, target }),
          }),
        ]);
        const payload = keyEvents[0].payload;
        if (linked) {
          expect(payload).toMatchObject({
            code: key === " " ? "Space" : "Enter",
            repeat: step.phase === "repeat",
            rnbaseChoiceKey: true,
          });
        } else {
          expect(payload.rnbaseChoiceKey).toBeUndefined();
        }
        expect(observation.keyCalls.map(({ name }) => name)).toEqual([
          `parent-capture-${phase}`,
          ...(focused === "probe"
            ? [`child-capture-${phase}`, `child-${phase}`]
            : [`sibling-${phase}`]),
          `parent-${phase}`,
          ...(rising && form === "owner" ? ["form-down"] : []),
        ]);
        expect(observation.sameKeyEvent).toBe(true);
        expect(observation.keyCalls[0].payload).toEqual(payload);
        for (const call of observation.keyCalls) {
          expect(call.hostsMatch).toBe(true);
          expect(call.payload).toBe(observation.keyCalls[0].payload);
        }
        if (scenario.captureVeto?.key === key && scenario.captureVeto.phase === phase) {
          expect(observation.keyCalls.every(({ prevented }) => prevented)).toBe(true);
        }
        if (focused === "probe") {
          const event = rising ? down.mock.results[downs++]?.value : up.mock.results[ups++]?.value;
          expect(event).toEqual({ event: payload, correctHost: true });
        }
      } else {
        expect(keyEvents).toHaveLength(0);
        expect(observation.keyCalls).toHaveLength(0);
      }
      const stockClick = Number(focused === "sibling" && step.phase === "up");
      expect(received.events.filter(({ type }) => type === "topClick")).toHaveLength(stockClick);
      siblingClicks += stockClick;
    }
    const activation =
      !disabled &&
      focused === "probe" &&
      !(key && scenario.captureVeto?.key === key) &&
      (step.phase === "tap" ||
        (key === " " && step.phase === "up" && veto !== "up" && veto !== "down") ||
        (choice === "switch" && key === "Enter" && step.phase === "down" && veto !== "down"));
    if (activation) {
      const native = click.mock.results[clicks]?.value;
      if (step.phase !== "tap") {
        expect(native).toMatchObject({ key, target: probe.tag, detail: 0 });
        expect(parentClick.mock.results[clicks]?.value).toBe(native);
      }
      ++clicks;
      if (!readOnly) {
        expect(change.mock.results[changes++]?.value).toEqual([
          choice === "radio" ? "a" : !checked,
          native,
        ]);
        expect(change.mock.results[changes - 1]?.value?.[1] === native).toBe(true);
        if (choice === "radio") {
          expect(observation.radioChanges?.[changes - 1]).toEqual({
            value: "a",
            reason: "none",
            isCanceled: veto === "change",
            event: native,
          });
        }
        if (veto !== "change") checked = !checked;
      }
    }
    if (focused === "probe" && key === "Enter" && step.phase === "down") {
      if (scenario.submit) {
        const lastKeyDown = form === "owner" ? formDown : down;
        const submitterOrder = defaultClick.mock.invocationCallOrder[submitClicks];
        const submitOrder = onSubmit.mock.invocationCallOrder[submits];
        expect(submitterOrder).toBeGreaterThan(lastKeyDown.mock.invocationCallOrder[downs - 1]);
        expect(submitOrder).toBeGreaterThan(submitterOrder);
        expect(onFormSubmit.mock.invocationCallOrder[submits]).toBeGreaterThan(submitOrder);
        ++submits;
      }
      if (scenario.submit || veto === "submitter") ++submitClicks;
    }
    expect(observation.node).toMatchObject({
      identity: initialNode.identity,
      className: initialNode.className,
      checkable: initialNode.checkable,
      tag: probe.tag,
      checked,
      focused: settled.focused === probe.tag,
    });
    expect({
      checked: observation.checked,
      changed: observation.changed,
      clicked: observation.clicked,
      siblingClicked: observation.siblingClicked,
      defaults: observation.defaults,
      submitted: observation.submitted,
      keys: observation.keys,
    }).toEqual({
      checked,
      changed: changes,
      clicked: clicks,
      siblingClicked: siblingClicks,
      defaults: submitClicks,
      submitted: submits,
      keys: [downs, ups],
    });
  }
  expect(otherClick).not.toHaveBeenCalled();
  expect(otherSubmit).not.toHaveBeenCalled();
  if (form === "owner") {
    expect(formDown).toHaveBeenCalledTimes(downs);
    expect(formDown.mock.results.map(({ value }) => value.correctHost)).toEqual(
      Array(downs).fill(true),
    );
    expect(
      formDown.mock.results.every(
        ({ value }, index) => value.event === down.mock.results[index].value.event,
      ),
    ).toBe(true);
  } else expect(formDown).not.toHaveBeenCalled();
  if (veto === "form") expect(formDown.mock.results[0]?.value.prevent).toBe(false);
  if (veto === "down" && form === "owner")
    expect(formDown.mock.results[0]?.value.prevent).toBe(true);
  expect(onFormSubmit).toHaveBeenCalledTimes(submits);
  if (submits) {
    const result = onSubmit.mock.results[0].value;
    expect(result.form === owner.current && result.target === owner.current).toBe(true);
    expect(result.submitter === defaultButton.current).toBe(true);
    expect(defaultClick.mock.results[0].value).toMatchObject({ key: "Enter" });
    expect(onFormSubmit.mock.calls[0][0]).toEqual({ "test-choice": checked });
    expect(onFormSubmit.mock.calls[0][1].event === result.event).toBe(true);
  }
});
