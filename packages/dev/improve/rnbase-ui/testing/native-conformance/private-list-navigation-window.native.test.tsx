import * as React from "react";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Text/Text");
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
  const scope = "RnbaseHardwareKeyScope";
  const nativeProps = {
    keyBindings: "Array",
    menuBindings: "Array",
    menuTrigger: "boolean",
    inputTag: "number",
    menuTabAnchor: "Map",
  };
  const Scope = registry.get(scope, () => ({
    uiViewClassName: scope,
    directEventTypes: { topHardwareKey: { registrationName: "onHardwareKey" } },
    validAttributes: Object.fromEntries(Object.keys(nativeProps).map((prop) => [prop, true])),
  }));
  const disabled = "RnbaseDisabledFocusRegistration";
  const disabledProps = { targetTag: "number" };
  const Disabled = registry.get(disabled, () => ({
    uiViewClassName: disabled,
    validAttributes: { targetTag: true },
  }));
  return new Proxy(native, {
    get(target, prop, receiver) {
      if (prop === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (key: string) =>
            key === scope || key === disabled || native.UIManager.hasViewManagerConfig(key),
          getViewManagerConfig: (key: string) =>
            key === scope
              ? { NativeProps: nativeProps }
              : key === disabled
                ? { NativeProps: disabledProps }
                : native.UIManager.getViewManagerConfig(key),
        };
      }
      if (prop === "requireNativeComponent") {
        return (key: string) =>
          key === scope ? Scope : key === disabled ? Disabled : native.requireNativeComponent(key);
      }
      return Reflect.get(target, prop, receiver);
    },
  });
});

const fabric = createFabricHarness({
  imperativeEvents: true,
  viewFocus: process.env.RNBASE_LIST_STOCK_VIEW_FOCUS === "1",
});
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { View } = require("react-native") as typeof import("react-native");
const { WindowNavigationFixture } =
  require("#private-list-navigation-fixture") as typeof import("#private-list-navigation-fixture");

const surface = 1;
type Host = NonNullable<ReturnType<typeof fabric.find>>;
type Props = React.ComponentProps<typeof WindowNavigationFixture>;
type Arrow = "ArrowDown" | "ArrowUp" | "ArrowLeft" | "ArrowRight";
type Step = { action: Arrow | "Enter" | "click" | "focus"; expected?: string };
type Scenario = { id: string; props?: Props; steps: Step[] };
const item = (index: number) => `item-${index}`;
const move = (action: Arrow, expected: number[], repeats = 1): Step[] =>
  expected.flatMap((index) => [
    ...Array.from({ length: repeats - 1 }, () => ({ action })),
    { action, expected: item(index) },
  ]);
const focus = (index: number): Step => ({ action: "focus", expected: item(index) });
const line = (line: number, action: Arrow, expected: number[], props?: Props): Scenario => ({
  id: String(line),
  props,
  steps: move(action, expected),
});
const horizontal = { orientation: "horizontal" } as const;
const rtlHorizontal = { ...horizontal, rtl: true };
const labels = (length: number) => Array.from({ length }, (_, index) => `Item ${index}`);
const grid = {
  ...horizontal,
  columns: 5,
  labels: labels(49),
  openOnArrowKeyDown: false,
  disabledIndices: [0, 1, 2, 3, 4, 5, 6, 7, 10, 15, 45, 48],
};
const complex = {
  ...grid,
  columns: 7,
  labels: labels(37),
  disabledIndices: [0, 1, 2, 3, 4, 5, 6, 9, 14, 23, 35],
};
const bothLoop = { orientation: "both", loopFocus: true } as const;
const start = (index: number): Step => ({ action: "Enter", expected: item(index) });
const complexScenarios = [false, true].flatMap((rtl): Scenario[] => {
  const forward = rtl ? "ArrowLeft" : "ArrowRight";
  const backward = rtl ? "ArrowRight" : "ArrowLeft";
  const props = { ...complex, rtl };
  return [
    {
      id: `1210-${rtl}`,
      props,
      steps: [
        start(7),
        ...move(forward, [8, 10]),
        ...move(forward, [13], 3),
        ...move(forward, [15]),
        ...move(forward, [20], 5),
        ...move(forward, [24], 3),
        ...move(forward, [34], 10),
        ...move(forward, [36]),
      ],
    },
    {
      id: `1250-${rtl}`,
      props,
      steps: [
        start(7),
        focus(36),
        ...move(backward, [34]),
        ...move(backward, [28], 6),
        ...move(backward, [20], 7),
        ...move(backward, [7], 11),
      ],
    },
    {
      id: `1296-${rtl}`,
      props: { ...props, ...bothLoop },
      steps: [start(7), focus(36), ...move(forward, [36])],
    },
  ];
});

const scenarios: Scenario[] = [
  line(183, "ArrowRight", [0], horizontal),
  line(194, "ArrowDown", [0]),
  line(204, "ArrowUp", [2]),
  line(214, "ArrowDown", [0, 1, 2, 2]),
  line(240, "ArrowUp", [2, 1, 0, 0]),
  {
    id: "266",
    props: { disableFirstItem: true, disabledIndices: [], loopFocus: true },
    steps: [...move("ArrowDown", [1, 2]), ...move("ArrowUp", [1, 0])],
  },
  {
    id: "291",
    props: { hiddenIndices: [0], disabledIndices: [], loopFocus: true },
    steps: [...move("ArrowDown", [1]), ...move("ArrowUp", [2])],
  },
  line(444, "ArrowDown", [0, 1, 2, 0], { loopFocus: true }),
  line(470, "ArrowUp", [2, 1, 0, 2], { loopFocus: true }),
  line(498, "ArrowRight", [0, 1, 2, 2], horizontal),
  line(524, "ArrowLeft", [2, 1, 0, 0], horizontal),
  line(552, "ArrowLeft", [0, 1, 2, 2], rtlHorizontal),
  line(578, "ArrowRight", [2, 1, 0, 0], rtlHorizontal),
  {
    id: "686",
    steps: [...move("ArrowDown", [0]), { action: "focus", expected: "reference" }],
  },
  {
    id: "732",
    props: { disabledIndices: [0] },
    steps: [...move("ArrowDown", [1]), ...move("ArrowUp", [1])],
  },
  {
    id: "898",
    props: grid,
    steps: [{ action: "click", expected: "reference" }, ...move("ArrowDown", [8])],
  },
  { id: "909", props: grid, steps: [start(8)] },
  {
    id: "918",
    props: grid,
    steps: [
      start(8),
      ...move("ArrowRight", [9, 11]),
      ...move("ArrowRight", [14], 3),
      ...move("ArrowRight", [16]),
    ],
  },
  {
    id: "935",
    props: grid,
    steps: [start(8), focus(47), ...move("ArrowLeft", [46, 44]), ...move("ArrowLeft", [41], 3)],
  },
  {
    id: "953",
    props: grid,
    steps: [start(8), ...move("ArrowDown", [13, 18, 23, 28])],
  },
  {
    id: "968",
    props: grid,
    steps: [start(8), focus(47), ...move("ArrowUp", [42, 37, 32, 27])],
  },
  {
    id: "986",
    props: { ...grid, loopFocus: true },
    steps: [start(8), ...move("ArrowDown", [8], 8)],
  },
  {
    id: "1004",
    props: { ...grid, loopFocus: true },
    steps: [start(8), focus(43), ...move("ArrowUp", [43], 8)],
  },
  {
    id: "1024",
    props: { ...grid, ...bothLoop },
    steps: [
      start(8),
      ...move("ArrowRight", [9, 8]),
      ...move("ArrowLeft", [9, 8]),
      ...move("ArrowDown", [13]),
      ...move("ArrowRight", [14, 11]),
      ...move("ArrowLeft", [14]),
    ],
  },
  {
    id: "1049",
    props: { ...grid, ...bothLoop },
    steps: [start(8), focus(46), ...move("ArrowRight", [47, 46]), ...move("ArrowLeft", [47, 46])],
  },
  { id: "1197", props: complex, steps: [start(7)] },
  ...complexScenarios,
];

type Projection = {
  tag: number;
  name: string;
  props: Record<string, unknown> & { testID?: string; targetTag?: number };
  children: Projection[];
};
const propsToProject = [
  "testID",
  "role",
  "accessible",
  "focusable",
  "accessibilityState",
  "importantForAccessibility",
  "display",
  "keyBindings",
  "menuBindings",
  "targetTag",
];
function project(host: Host): Projection {
  return {
    tag: host.tag,
    name: host.name,
    props: Object.fromEntries(
      Object.entries(host.props ?? {}).filter(([key]) => propsToProject.includes(key)),
    ),
    children: host.children
      .filter(({ name }) =>
        ["RCTView", "RnbaseHardwareKeyScope", "RnbaseDisabledFocusRegistration"].includes(name),
      )
      .map(project),
  };
}
function flatten(tree: Projection): Projection[] {
  return [tree, ...tree.children.flatMap(flatten)];
}
type EventRecord = { type: string; tag: number; payload: Record<string, unknown> };
type ReceiptStep = {
  before: number;
  held: number;
  after: number;
  down: EventRecord[];
  up: EventRecord[];
  focus: EventRecord[];
};
type Receipt = { setup: EventRecord[]; steps: ReceiptStep[] };
type FocusCommand = { tag: number; name: string; args: unknown[] };
type Plan = { initial: Projection; steps: { tree: Projection; commands: FocusCommand[] }[] };

const phase = process.env.RNBASE_LIST_WINDOW_PHASE;
const exchange = process.env.RNBASE_LIST_WINDOW_EXCHANGE;
const live = (id: string) => fabric.find(surface, id)!;
const projection = () => project(live("surface"));
const focusCommands = () =>
  fabric.dispatchCommand.mock.calls
    .filter(([, name]) => name === "focus" || name === "focusTarget" || name === "focusMenuTarget")
    .map(([node, name, args]) => ({ tag: node.tag, name, args }));

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

test.each(scenarios)("Android list navigation window: $id", async ({ id, props, steps }) => {
  const navigate = jest.fn();
  await React.act(async () =>
    fabric.renderer.render(
      <View testID="surface">
        <WindowNavigationFixture {...props} onNavigate={navigate} />
      </View>,
      surface,
      null,
      true,
    ),
  );
  const initial = projection();
  const scope = () =>
    live("surface").children.find(({ name }) => name === "RnbaseHardwareKeyScope")!;
  expect(scope()).toBeDefined();
  expect(live("floating")).toBeUndefined();
  const plan: Plan | undefined =
    phase === "verify"
      ? JSON.parse(readFileSync(join(exchange!, id + "-tree.json"), "utf8"))
      : undefined;
  const receipt: Receipt | undefined = plan
    ? JSON.parse(readFileSync(join(exchange!, id + "-events.json"), "utf8"))
    : undefined;
  if (receipt) expect(receipt.steps).toHaveLength(steps.length);
  const recorded = [plan?.initial, ...(plan?.steps.map(({ tree }) => tree) ?? [])]
    .filter((tree): tree is Projection => tree != null)
    .flatMap(flatten);
  const recordedTag = (testID: string) =>
    recorded.find((node) => node.props.testID === testID)?.tag;
  const deliver = async (records: EventRecord[]) => {
    for (const { type, tag, payload } of records) {
      const node = recorded.find((host) => host.tag === tag)!;
      const host = node.name === "RnbaseHardwareKeyScope" ? scope() : live(node.props.testID!);
      expect(host).toBeDefined();
      const source =
        payload.focusedTag == null
          ? undefined
          : recorded.find((candidate) => candidate.tag === payload.focusedTag)?.props.testID;
      await fabric.dispatchNode(host, type, {
        ...payload,
        ...(source == null ? {} : { focusedTag: live(source).tag }),
      });
    }
  };

  if (receipt) {
    expect(receipt.setup).toEqual([
      expect.objectContaining({ type: "topFocus", tag: recordedTag("reference") }),
    ]);
    await deliver(receipt.setup);
  } else {
    await fabric.dispatch(surface, "reference", "topFocus");
  }
  let source = "reference";
  const captured = [];
  for (const [index, { action, expected }] of steps.entries()) {
    const result = receipt?.steps[index];
    if (result) {
      expect(result.before).toBe(recordedTag(source));
      expect(result.held).toBe(action === "focus" ? recordedTag(expected!) : result.before);
    }
    const from = live(source).tag;
    fabric.dispatchCommand.mockClear();
    navigate.mockClear();
    const arrow = action.startsWith("Arrow");
    if (arrow) {
      const keys = result?.down ?? [];
      if (result) {
        expect(keys).toHaveLength(1);
        expect(keys[0]).toMatchObject({
          type: "topHardwareKey",
          payload: { key: action, focusedTag: recordedTag(source) },
        });
        await deliver(keys);
        expect(result.up).toEqual([]);
      } else {
        await fabric.dispatchNode(scope(), "topHardwareKey", { key: action, focusedTag: from });
      }
      expect(navigate.mock.calls.length).toBeLessThanOrEqual(1);
      for (const [, event] of navigate.mock.calls) {
        expect(event.nativeEvent).toMatchObject({ key: action, focusedTag: from });
      }
    } else if (action === "focus") {
      if (result) {
        expect(result.down.map(({ type, tag }) => [type, tag])).toEqual([
          ["topBlur", recordedTag(source)],
          ["topFocus", recordedTag(expected!)],
        ]);
        await deliver(result.down);
      } else {
        await fabric.dispatch(surface, source, "topBlur");
        await fabric.dispatch(surface, expected!, "topFocus");
      }
    } else if (action === "Enter" && result) {
      expect(result.down).toEqual([]);
      expect(result.up).toEqual([
        expect.objectContaining({
          type: "topClick",
          tag: recordedTag(source),
        }),
      ]);
      await deliver(result.up);
    } else {
      await fabric.dispatch(
        surface,
        source,
        "topClick",
        action === "click" ? { pointerType: "mouse" } : {},
      );
    }
    expect(live("floating")).toBeDefined();
    const commands = focusCommands();
    const tree = projection();
    const nodes = flatten(tree);
    const targetCommand = commands.at(-1);
    const destination = targetCommand && commandTarget(targetCommand, nodes);
    const requested = nodes.find(({ tag }) => tag === destination)?.props.testID;
    if (targetCommand) expect(requested).toBeDefined();
    const next = action === "focus" ? expected! : (requested ?? source);
    if (expected) expect(next).toBe(expected);
    if (next !== source && action !== "focus") expect(commands).toHaveLength(1);
    if (result) {
      const capturedStep = plan!.steps[index]!;
      const capturedNodes = flatten(capturedStep.tree);
      const summarize = (command: FocusCommand, hosts: Projection[]) => ({
        command: command.name,
        destination: hosts.find(({ tag }) => tag === commandTarget(command, hosts))!.props.testID,
      });
      expect(commands.map((command) => summarize(command, nodes))).toEqual(
        capturedStep.commands.map((command) => summarize(command, capturedNodes)),
      );
      expect(result.after).toBe(recordedTag(next));
      if (next !== source && action !== "focus") {
        expect(result.focus.map(({ type, tag }) => [type, tag])).toEqual([
          ["topBlur", recordedTag(source)],
          ["topFocus", recordedTag(next)],
        ]);
      }
      await deliver(result.focus);
    } else if (next !== source && action !== "focus") {
      await fabric.dispatch(surface, source, "topBlur");
      await fabric.dispatch(surface, next, "topFocus");
    }
    const selected = flatten(projection())
      .filter((node) => (node.props.accessibilityState as { selected?: boolean })?.selected)
      .map((node) => node.props.testID);
    expect(selected).toEqual(next === "reference" ? [] : [next]);
    if (props?.columns && next !== "reference") {
      expect(live(next).props).toMatchObject({ role: "option" });
    }
    if (id === "183") {
      expect(live("floating").props).toMatchObject({ role: "menu" });
      expect(live("floating").props).not.toHaveProperty("aria-orientation");
      expect(live("floating").props).not.toHaveProperty("accessibilityOrientation");
    }
    captured.push({
      action,
      from,
      target: live(next).tag,
      commands,
      tree,
    });
    source = next;
  }
  if (phase === "capture") {
    writeFileSync(
      join(exchange!, id + "-tree.json"),
      JSON.stringify({
        initial,
        steps: captured,
        columns: props?.columns ?? (props?.orientation === "horizontal" ? 3 : 1),
        rtl: props?.rtl ?? false,
      }),
    );
  }
});

function commandTarget(command: FocusCommand, hosts: Projection[]) {
  if (command.name === "focusMenuTarget") return command.args[0];
  if (command.name === "focusTarget")
    return hosts.find(({ tag }) => tag === command.tag)!.props.targetTag;
  return command.tag;
}
