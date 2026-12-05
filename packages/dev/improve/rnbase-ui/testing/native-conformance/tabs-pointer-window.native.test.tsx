import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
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
  const registry = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
  const scope = "RnbaseHardwareKeyScope";
  const disabled = "RnbaseDisabledFocusRegistration";
  const props = {
    compositeEndpointTags: "Array",
    compositeTabOrientation: "String",
    compositeTabStop: "number",
  };
  const Scope = registry.get(scope, () => ({
    uiViewClassName: scope,
    validAttributes: { ...props, testID: true },
  }));
  const Registration = registry.get(disabled, () => ({
    uiViewClassName: disabled,
    validAttributes: { targetTag: true },
  }));
  return new Proxy(native, {
    get(target, property, receiver) {
      if (property === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (name: string) =>
            name === scope || name === disabled || native.UIManager.hasViewManagerConfig(name),
          getViewManagerConfig: (name: string) =>
            name === scope ? { NativeProps: props } : native.UIManager.getViewManagerConfig(name),
        };
      }
      if (property === "requireNativeComponent") {
        return (name: string) =>
          name === scope
            ? Scope
            : name === disabled
              ? Registration
              : native.requireNativeComponent(name);
      }
      return Reflect.get(target, property, receiver);
    },
  });
});

const nativeRects = new Map<number, [number, number, number, number]>();
const fabric = createFabricHarness({
  viewFocus: true,
  imperativeEvents: true,
  getBoundingClientRect: ({ tag }) => nativeRects.get(tag) ?? [0, 0, 0, 0],
});
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { View } = require("react-native") as typeof import("react-native");
const { Tabs } = require("@rnbase-ui/react/tabs") as typeof import("@rnbase-ui/react/tabs");
const exchange = process.env.RNBASE_TABS_POINTER_EXCHANGE!;
const selectedCases = new RegExp(process.env.RNBASE_TABS_POINTER_FILTER ?? ".");
const surface = 1;
type Node = NonNullable<ReturnType<typeof fabric.find>>;
type Target = "one" | "two";
type Action = "focus" | "hover" | "down" | "up" | "cancel" | "arrow-down" | "arrow-up" | "settle";
type Step = { action: Action; target?: Target };
type Scenario = {
  id: string;
  title: string;
  line?: number;
  activate?: boolean;
  controlled?: boolean;
  startValue?: number;
  disabled?: boolean;
  cancelChange?: boolean;
  touch?: boolean;
  secondary?: boolean;
  steps: Step[];
  changes: [phase: Action, value: number, direction: string][];
  selected: number;
};
type Frame = {
  before: number;
  focus: number;
  hit: number;
  selected: boolean[];
  rects: [number, number, number, number][];
  touchMode: boolean;
  events: {
    tag: number;
    type: string;
    payload: { button?: number; buttons?: number; pointerType?: string };
  }[];
};

const root = "<Tabs.Root /> › prop: onValueChange › ";
const tab = "<Tabs.Tab /> › pointer interaction › ";
const primary = (target: Target, release: Action = "up"): Step[] => [
  { action: "hover", target },
  { action: "down", target },
  { action: "settle" },
  { action: release, target },
];
const focusOne: Step = { action: "focus", target: "one" };
const focusTwo: Step = { action: "focus", target: "two" };
const arrow: Step[] = [{ action: "arrow-down" }, { action: "arrow-up" }];
const settle: Step = { action: "settle" };
const cases: Scenario[] = [
  {
    id: "automatic-down",
    line: 522,
    title: root + "when `activateOnFocus = true` should call onValueChange on pointerdown",
    activate: true,
    controlled: true,
    steps: [focusOne, ...primary("two"), settle],
    changes: [["down", 1, "right"]],
    selected: 0,
  },
  {
    id: "manual-click",
    line: 539,
    title: root + "should call onValueChange when clicking",
    controlled: true,
    steps: [focusOne, ...primary("two"), settle],
    changes: [["up", 1, "right"]],
    selected: 0,
  },
  {
    id: "secondary-click",
    line: 557,
    title: root + "should not call onValueChange on non-main button clicks",
    controlled: true,
    secondary: true,
    steps: [focusOne, ...primary("two"), settle],
    changes: [],
    selected: 0,
  },
  {
    id: "active-click",
    line: 573,
    title: root + "should not call onValueChange when already active",
    controlled: true,
    steps: [focusOne, ...primary("one"), settle],
    changes: [],
    selected: 0,
  },
  {
    id: "automatic-arrow",
    line: 589,
    title:
      root +
      "when `activateOnFocus = true` should call onValueChange if an unactive tab gets focused",
    activate: true,
    controlled: true,
    steps: [focusOne, ...arrow, settle],
    changes: [["arrow-up", 1, "right"]],
    selected: 0,
  },
  {
    id: "manual-focus",
    line: 614,
    title:
      root +
      "when `activateOnFocus = false` should not call onValueChange if an unactive tab gets focused",
    controlled: true,
    startValue: 1,
    steps: [focusOne, settle],
    changes: [],
    selected: 1,
  },
  {
    id: "active-automatic",
    line: 136,
    title: tab + "does not re-commit the value when the active tab is pressed",
    activate: true,
    steps: [focusOne, ...primary("one"), settle],
    changes: [],
    selected: 0,
  },
  {
    id: "automatic-selected",
    title: "projects the automatic mouse selection while the primary button is held",
    activate: true,
    steps: [focusOne, ...primary("two"), settle],
    changes: [["down", 1, "right"]],
    selected: 1,
  },
  {
    id: "disabled",
    line: 147,
    title: tab + "does not activate a disabled tab that is pressed and focused",
    activate: true,
    disabled: true,
    steps: [focusOne, ...primary("two"), focusTwo, settle],
    changes: [],
    selected: 0,
  },
  {
    id: "secondary-held",
    line: 164,
    title: tab + "does not activate a tab focused by a held secondary-button press",
    activate: true,
    secondary: true,
    steps: [focusOne, ...primary("two").slice(0, 2), focusTwo, settle],
    changes: [],
    selected: 0,
  },
  ...(["up", "cancel"] as const).map((release) => ({
    id: "secondary-" + release,
    line: release === "up" ? 178 : 196,
    title:
      tab +
      "activates on focus again once a secondary-button press has " +
      (release === "up" ? "ended" : "been cancelled"),
    activate: true,
    secondary: true,
    steps: [focusOne, ...primary("two", release), focusOne, ...arrow, settle],
    changes: [["arrow-up", 1, "right"]] as Scenario["changes"],
    selected: 1,
  })),
  {
    id: "veto-down",
    title: "honors Tabs.Root cancel() on mouse down without retrying on release",
    activate: true,
    cancelChange: true,
    steps: [focusOne, ...primary("two"), settle],
    changes: [["down", 1, "right"]],
    selected: 0,
  },
  {
    id: "veto-up",
    title: "honors Tabs.Root cancel() on mouse release",
    cancelChange: true,
    steps: [focusOne, ...primary("two"), settle],
    changes: [["up", 1, "right"]],
    selected: 0,
  },
  {
    id: "mouse-to-arrow",
    title: "keeps the clicked tab as the origin of the next hardware arrow",
    steps: [focusOne, ...primary("two"), ...arrow, settle],
    changes: [["up", 1, "right"]],
    selected: 1,
  },
  {
    id: "mouse-cancel",
    title: "keeps focus on the pressed tab when a manual mouse press is canceled",
    steps: [focusOne, ...primary("two", "cancel"), settle],
    changes: [],
    selected: 0,
  },
  {
    id: "touch",
    title: "changes a manual tab once on stock touch release",
    touch: true,
    steps: [focusOne, { action: "down", target: "two" }, { action: "up", target: "two" }, settle],
    changes: [["up", 1, "right"]],
    selected: 1,
  },
  {
    id: "touch-cancel",
    title: "leaves the manual tab selected when the touch is canceled",
    touch: true,
    steps: [
      focusOne,
      { action: "down", target: "two" },
      { action: "cancel", target: "two" },
      settle,
    ],
    changes: [],
    selected: 0,
  },
];

function write(name: string, value: unknown) {
  const file = join(exchange, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

async function receive(name: string) {
  const file = join(exchange, name + "-receive.json");
  const deadline = Date.now() + 110_000;
  while (!existsSync(file) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return JSON.parse(readFileSync(file, "utf8")) as Frame;
}

const hostProps = [
  "testID",
  "role",
  "accessible",
  "accessibilityRole",
  "focusable",
  "accessibilityState",
  "compositeEndpointTags",
  "compositeTabOrientation",
  "compositeTabStop",
  "targetTag",
  "importantForAccessibility",
  "pointerEvents",
];
function project(node: Node, nodes: Map<number, Node>): unknown {
  nodes.set(node.tag, node);
  const props = Object.fromEntries(
    Object.entries(node.props ?? {}).flatMap<[string, unknown]>(([name, value]) =>
      hostProps.includes(name)
        ? [[name, value]]
        : name === "onClick" || name.startsWith("onPointer")
          ? [[name, Boolean(value)]]
          : [],
    ),
  );
  return {
    tag: node.tag,
    name: node.name,
    props,
    children: node.children.map((child) => project(child, nodes)),
  };
}

const scenarios = cases.filter(({ id }) => selectedCases.test(id));
beforeAll(() =>
  write("scenarios", { cases: scenarios.map(({ id, steps }) => ({ id, packets: steps.length })) }),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  nativeRects.clear();
});

test.each(scenarios)(
  "$title",
  async (scenario) => {
    let phase: Action = "settle";
    const changes: Scenario["changes"] = [];
    const publicCalls: [Action, string, string | number | undefined][] = [];
    const value = scenario.startValue ?? 0;
    const find = (id: string) => fabric.find(surface, id)!;
    const renderTab = (id: Target, tabValue: number) => (
      <Tabs.Tab
        testID={id}
        value={tabValue}
        disabled={id === "two" && scenario.disabled}
        onFocus={() => publicCalls.push([phase, "focus", id])}
        onPointerDown={(event) =>
          publicCalls.push([phase, "pointerDown", event.nativeEvent.pointerType])
        }
        onPointerUp={(event) =>
          publicCalls.push([phase, "pointerUp", event.nativeEvent.pointerType])
        }
        onClick={() => publicCalls.push([phase, "click", id])}
      />
    );
    await React.act(async () =>
      fabric.renderer.render(
        <View testID="surface">
          <View testID="before" focusable />
          <Tabs.Root
            {...(scenario.controlled ? { value } : { defaultValue: value })}
            onValueChange={(next, details) => {
              changes.push([phase, Number(next), details.activationDirection]);
              publicCalls.push([phase, "change", Number(next)]);
              if (scenario.cancelChange) details.cancel();
            }}
          >
            <Tabs.List testID="toolbar" activateOnFocus={scenario.activate}>
              {renderTab("one", 0)}
              {renderTab("two", 1)}
            </Tabs.List>
          </Tabs.Root>
        </View>,
        surface,
        null,
        true,
      ),
    );
    const tabs = [find("one").tag, find("two").tag];
    const frames: { action: Action; frame: Frame; selected: boolean[] }[] = [];
    for (const [index, step] of scenario.steps.entries()) {
      phase = step.action;
      const nodes = new Map<number, Node>();
      const tree = project(find("surface"), nodes);
      const commands = fabric.dispatchCommand.mock.calls.map(([host, name, args]) => ({
        tag: host.tag,
        name,
        args,
      }));
      fabric.dispatchCommand.mockClear();
      const prefix = scenario.id + "-" + index;
      write(prefix + "-send", {
        tree,
        commands,
        tabs,
        action: phase,
        target: step.target && find(step.target).tag,
        touch: scenario.touch,
        buttons: scenario.secondary ? 2 : 1,
      });
      const frame = await receive(prefix);
      tabs.forEach((tag, index) => nativeRects.set(tag, frame.rects[index]!));
      await fabric.dispatchBatch(
        frame.events.flatMap(({ tag, type, payload }) => {
          const node = nodes.get(tag);
          return node ? [{ node, type, payload }] : [];
        }),
      );
      const selected = ["one", "two"].map(
        (id) => find(id).props?.accessibilityState?.selected === true,
      );
      frames.push({ action: phase, frame, selected });
    }
    write(scenario.id + "-summary", {
      title: scenario.title,
      line: scenario.line,
      changes,
      publicCalls,
      frames,
    });
    expect(changes).toEqual(scenario.changes);
    expect(frames.at(-1)?.selected).toEqual([scenario.selected === 0, scenario.selected === 1]);
    expect(frames.at(-1)?.frame.selected).toEqual([
      scenario.selected === 0,
      scenario.selected === 1,
    ]);
    if (scenario.id === "automatic-down") {
      const down = frames.find(({ action }) => action === "down")!.frame;
      expect(down.hit).toBe(tabs[1]);
      expect(down.events.filter(({ type }) => type === "topPointerDown")).toEqual([
        expect.objectContaining({
          tag: tabs[1],
          payload: expect.objectContaining({ button: 0, buttons: 1, pointerType: "mouse" }),
        }),
      ]);
      expect(publicCalls.filter(([, name]) => name === "pointerDown")).toHaveLength(1);
      expect(publicCalls.filter(([action]) => action === "down")).toEqual([
        ["down", "pointerDown", "mouse"],
        ["down", "change", 1],
      ]);
    }
    if (scenario.id === "secondary-click") {
      const release = frames.find(({ action }) => action === "up")!.frame;
      expect(release.hit).toBe(tabs[1]);
      expect(release.events.filter(({ type }) => type === "topClick")).toEqual([
        expect.objectContaining({
          tag: tabs[1],
          payload: expect.objectContaining({ button: 2, buttons: 0, pointerType: "mouse" }),
        }),
      ]);
      expect(publicCalls.filter(([, name]) => name === "click")).toEqual([["up", "click", "two"]]);
    }
    if (scenario.id === "manual-click") {
      expect(publicCalls.filter(([action]) => action === "up")).toEqual([
        ["up", "click", "two"],
        ["up", "change", 1],
        ["up", "pointerUp", "mouse"],
      ]);
    }
    const mouseDown = scenario.steps.find(({ action }) => action === "down");
    if (mouseDown?.target && !scenario.disabled && !scenario.secondary && !scenario.touch) {
      const down = frames.find(({ action }) => action === "down")!;
      const held = frames.find(({ action }) => action === "settle")!;
      if (scenario.id === "automatic-selected") {
        expect(down.selected).toEqual([false, true]);
        expect(held.frame.selected).toEqual([false, true]);
      } else if (scenario.id === "mouse-to-arrow") {
        expect(down.selected).toEqual([true, false]);
        expect(held.frame.selected).toEqual([true, false]);
      }
      expect(held.frame.focus).toBe(find(mouseDown.target).tag);
      expect(
        frames.find(({ action }) => action === "up" || action === "cancel")?.frame.before,
      ).toBe(find(mouseDown.target).tag);
      expect(frames.at(-1)?.frame.focus).toBe(
        scenario.id === "mouse-to-arrow" ? tabs[0] : find(mouseDown.target).tag,
      );
    }
    if (
      scenario.id === "manual-focus" ||
      scenario.id === "disabled" ||
      scenario.id === "secondary-held" ||
      (scenario.id !== "mouse-to-arrow" &&
        scenario.steps.some(({ action }) => action === "arrow-up"))
    ) {
      expect(frames.at(-1)?.frame.focus).toBe(scenario.id === "manual-focus" ? tabs[0] : tabs[1]);
    }
  },
  150_000,
);
