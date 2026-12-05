import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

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

const fabric = createFabricHarness({ viewFocus: true, imperativeEvents: true });
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { View, Pressable } = require("react-native") as typeof import("react-native");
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
  events: { tag: number; type: string; payload: Record<string, unknown> }[];
  accessibilityDisabled: boolean;
};
type Choice = "checkbox" | "switch" | "radio";
type Phase = "down" | "repeat" | "up";
type Key = "Enter" | " ";
type Step = { phase: Phase; key: Key | "Tab" } | { phase: "focus" | "tap" };
type Scenario = {
  id: string;
  choice: Choice;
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
};

const cases: Scenario[] = [
  { id: "checkbox-333-space", choice: "checkbox", keys: [" "] },
  { id: "checkbox-346-enter", choice: "checkbox", keys: ["Enter"] },
  { id: "checkbox-766-submit", choice: "checkbox", keys: ["Enter"], form: "owner", submit: true },
  {
    id: "checkbox-805-child-veto",
    choice: "checkbox",
    keys: ["Enter"],
    form: "owner",
    veto: "down",
  },
  {
    id: "checkbox-833-form-veto",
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
  "accessibilityState",
  "inputTag",
  "buttonActivation",
  "choiceActivation",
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

async function read(name: string): Promise<Frame> {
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
  const owner = React.createRef<React.ComponentRef<typeof Form>>();
  const defaultButton = React.createRef<React.ComponentRef<typeof SubmitButton>>();
  const change = jest.fn((value: unknown, details: { event: unknown; cancel(): void }) => {
    if (veto === "change") details.cancel();
    return [value, details.event] as const;
  });
  const click = jest.fn((event: { nativeEvent: unknown }) => event.nativeEvent);
  const parentClick = jest.fn((event: { nativeEvent: unknown }) => event.nativeEvent);
  const parentCapture = jest.fn((event: KeyEvent) => event.nativeEvent);
  const defaultClick = jest.fn((event: { nativeEvent: unknown; preventDefault(): void }) => {
    if (veto === "submitter") event.preventDefault();
    return event.nativeEvent;
  });
  const otherClick = jest.fn();
  const focus = jest.fn();
  const down = jest.fn((event: KeyEvent) => {
    if (veto === "down") event.preventDefault();
    return {
      event: event.nativeEvent,
      correctHost: event.target === ref.current && event.currentTarget === ref.current,
    };
  });
  const up = jest.fn((event: KeyEvent) => {
    if (veto === "up") event.preventDefault();
    return {
      event: event.nativeEvent,
      correctHost: event.target === ref.current && event.currentTarget === ref.current,
    };
  });
  const formDown = jest.fn((event: KeyEvent) => {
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
    onKeyDown(event: KeyEvent) {
      if ((event.nativeEvent as { key?: string }).key !== "Tab") down(event);
    },
    onKeyUp(event: KeyEvent) {
      if ((event.nativeEvent as { key?: string }).key !== "Tab") up(event);
    },
    render: nativeButton ? <Pressable /> : undefined,
  };
  const external = form === "external" || form === "nested-external";
  const element =
    choice === "radio" ? (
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
      onClick={parentClick}
      onKeyDownCapture={(event) => {
        if (event.nativeEvent.key !== "Tab") parentCapture(event);
      }}
      onKeyDown={(event) => {
        if (veto === "wrapper") event.preventDefault();
      }}
    >
      {choiceElement}
    </View>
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
      {form === "owner" && choiceTree}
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
            {choiceTree}
            <SubmitButton type="submit" onClick={otherClick} />
          </Form>
        ) : (
          form !== "owner" && choiceTree
        )}
        {ownerTree}
        <View testID="after" focusable />
      </View>,
      surface,
      null,
      true,
    ),
  );

  const steps: Step[] =
    choice === "radio" && !disabled
      ? [{ phase: "focus" }]
      : [
          { phase: "down", key: "Tab" },
          { phase: "up", key: "Tab" },
        ];
  for (const key of keys) {
    for (const phase of ["down", "repeat", "up"] as const) steps.push({ phase, key });
  }
  if (scenario.tap) steps.push({ phase: "tap" });
  write(`${id}-plan`, { tree: project(find("tree")), steps, genericKeys });

  const probe = find("probe");
  const observations = [];
  for (const [index, step] of steps.entries()) {
    const prefix = `${id}-${index}`;
    fabric.dispatchCommand.mockClear();
    if (step.phase === "focus") await React.act(async () => ref.current!.focus());
    write(`${prefix}-input`, { commands: commandLog() });
    fabric.dispatchCommand.mockClear();
    const received = await read(`${prefix}-events`);
    await deliver(received);
    const commands = commandLog();
    write(`${prefix}-react`, { commands });
    const settled = await read(`${prefix}-settled`);
    await deliver(settled);
    observations.push({
      step,
      received,
      settled,
      commands,
      checked: (find("probe").props as { accessibilityState?: { checked?: boolean } })
        .accessibilityState?.checked,
      changed: change.mock.calls.length,
      clicked: click.mock.calls.length,
      parentClicked: parentClick.mock.calls.length,
      defaults: defaultClick.mock.calls.length,
      submitted: onSubmit.mock.calls.length,
      keys: [down.mock.calls.length, up.mock.calls.length],
    });
  }
  write(`${id}-observations`, observations);

  expect(probe.name).toBe("RCTView");
  expect(focus).toHaveBeenCalledTimes(disabled ? 0 : 1);
  let checked = false;
  let changes = 0;
  let clicks = 0;
  let submits = 0;
  let submitClicks = 0;
  let downs = 0;
  let ups = 0;
  for (const observation of observations) {
    const { step, received, settled } = observation;
    if (step.phase !== "tap") {
      expect(settled.focused).toBe(find(disabled ? "after" : "probe").tag);
    }
    if (disabled) expect(settled.accessibilityDisabled).toBe(true);
    const key = "key" in step ? step.key : undefined;
    if (!disabled && key && key !== "Tab") {
      const rising = step.phase !== "up";
      const type = rising ? "topKeyDown" : "topKeyUp";
      const keyEvents = received.events.filter(
        (event) => event.tag === probe.tag && event.type === type,
      );
      const choiceKeys = keyEvents.filter(({ payload }) => payload.rnbaseChoiceKey);
      expect(keyEvents).toHaveLength(genericKeys ? 2 : 1);
      expect(choiceKeys.map(({ payload }) => payload)).toEqual([
        expect.objectContaining({
          key,
          code: key === " " ? "Space" : "Enter",
          target: probe.tag,
          repeat: step.phase === "repeat",
        }),
      ]);
      const event = rising ? down.mock.results[downs++]?.value : up.mock.results[ups++]?.value;
      expect(event).toEqual({ event: choiceKeys[0].payload, correctHost: true });
    }
    const activation =
      !disabled &&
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
        if (veto !== "change") checked = !checked;
      }
    }
    if (key === "Enter" && step.phase === "down") {
      if (scenario.submit) ++submits;
      if (scenario.submit || veto === "submitter") ++submitClicks;
    }
    expect({
      checked: observation.checked,
      changed: observation.changed,
      clicked: observation.clicked,
      defaults: observation.defaults,
      submitted: observation.submitted,
      keys: observation.keys,
    }).toEqual({
      checked,
      changed: changes,
      clicked: clicks,
      defaults: submitClicks,
      submitted: submits,
      keys: [downs, ups],
    });
  }
  expect(otherClick).not.toHaveBeenCalled();
  expect(otherSubmit).not.toHaveBeenCalled();
  expect(parentCapture).toHaveBeenCalledTimes(genericKeys ? 2 * downs : downs);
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
