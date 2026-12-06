import * as React from "react";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ViewProps } from "react-native";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Text/Text");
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
    ...(process.env.RNBASE_TABS_ROVING_PHASE === "baseline"
      ? {}
      : {
          compositeTabOrientation: "String",
          compositeTabStop: "number",
          ...(process.env.RNBASE_TABS_ROVING_PHASE !== "pristine" && {
            compositeCaptureAllArrows: "boolean",
          }),
        }),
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

const phase = process.env.RNBASE_TABS_ROVING_PHASE;
const exchange = process.env.RNBASE_TABS_ROVING_EXCHANGE;
const verifyPublicFocus = !!exchange && (phase === "capture" || phase === "verify");
const imperative = verifyPublicFocus ? process.env.RNBASE_TABS_ROVING_IMPERATIVE === "1" : true;
const fabric = createFabricHarness({ viewFocus: imperative, imperativeEvents: imperative });
const { findNodeHandle, Pressable } = require("react-native") as typeof import("react-native");
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { ToggleGroup } =
  require("@rnbase-ui/react/toggle-group") as typeof import("@rnbase-ui/react/toggle-group");
const { Toggle } = require("@rnbase-ui/react/toggle") as typeof import("@rnbase-ui/react/toggle");
const { Tabs } = require("@rnbase-ui/react/tabs") as typeof import("@rnbase-ui/react/tabs");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { Popover } =
  require("@rnbase-ui/react/popover") as typeof import("@rnbase-ui/react/popover");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { DirectionProvider } =
  require("@rnbase-ui/react/direction-provider") as typeof import("@rnbase-ui/react/direction-provider");

const surface = 1;
const values = ["first", "middle", "last"] as const;
type Tab = (typeof values)[number];
type Host = Tab | "before" | "after";
type Modifier = "shiftKey" | "ctrlKey" | "altKey" | "metaKey";
type Step = {
  key: string;
  to: Host;
  modifier?: Modifier;
  hold?: boolean;
  cancel?: boolean;
  spatial?: boolean;
};
type Scenario = {
  id: string;
  line?: number;
  toggle?: boolean;
  orientation?: "horizontal" | "vertical";
  direction?: "ltr" | "rtl";
  start: Host;
  steps: Step[];
  activate?: boolean;
  disabled?: Tab;
  customMiddle?: "enabled" | "disabled";
  publicFocus?: boolean;
  loopFocus?: boolean;
  update?: "remove" | "selection" | "async";
  composition?: "nested" | "popover" | "dialog";
};

const axes = [
  {
    layout: "ltr",
    orientation: "horizontal",
    direction: "ltr",
    previous: "ArrowLeft",
    next: "ArrowRight",
  },
  {
    layout: "rtl",
    orientation: "horizontal",
    direction: "rtl",
    previous: "ArrowRight",
    next: "ArrowLeft",
  },
  {
    layout: "vertical",
    orientation: "vertical",
    direction: "ltr",
    previous: "ArrowUp",
    next: "ArrowDown",
  },
] as const;
const modifiers = {
  shiftKey: "Shift",
  ctrlKey: "Control",
  altKey: "Alt",
  metaKey: "Meta",
} as const;

const cases: Scenario[] = axes.flatMap(({ layout, orientation, direction, previous, next }) => {
  const rows: Scenario[] = [
    { line: 1331, start: "first", steps: [{ key: previous, to: "last" }] },
    { line: 1365, start: "middle", steps: [{ key: previous, to: "first" }] },
    { line: 1399, start: "last", disabled: "middle", steps: [{ key: previous, to: "middle" }] },
    { line: 1429, start: "first", activate: true, steps: [{ key: previous, to: "last" }] },
    { line: 1464, start: "middle", activate: true, steps: [{ key: previous, to: "first" }] },
    { line: 1500, start: "last", disabled: "middle", steps: [{ key: previous, to: "middle" }] },
    { line: 1531, start: "last", steps: [{ key: next, to: "first" }] },
    { line: 1565, start: "middle", steps: [{ key: next, to: "last" }] },
    {
      line: 1599,
      start: "first",
      disabled: "middle",
      steps: [
        { key: next, to: "middle" },
        { key: next, to: "last" },
      ],
    },
    { line: 1639, start: "last", activate: true, steps: [{ key: next, to: "first" }] },
    { line: 1674, start: "middle", activate: true, steps: [{ key: next, to: "last" }] },
    {
      line: 1710,
      start: "first",
      disabled: "middle",
      steps: [
        { key: next, to: "middle" },
        { key: next, to: "last" },
      ],
    },
    ...Object.entries(modifiers).map(([property, key]) => ({
      id: key,
      line: 1750,
      start: "before" as const,
      steps: [
        { key: "Tab", to: "first" as const },
        { key, modifier: property as Modifier, hold: true, to: "first" as const },
        { key: next, modifier: property as Modifier, to: "first" as const },
        { key, modifier: property as Modifier, hold: true, to: "first" as const },
        { key: previous, modifier: property as Modifier, to: "first" as const },
      ],
    })),
    {
      id: "no-wrap-first",
      start: "first",
      loopFocus: false,
      steps: [{ key: previous, to: "first" }],
    },
    { id: "no-wrap-last", start: "last", loopFocus: false, steps: [{ key: next, to: "last" }] },
  ].map((row) => ({
    ...row,
    id: [row.line, "id" in row ? row.id : "", layout].filter(Boolean).join("-"),
    orientation,
    direction,
    publicFocus: row.start !== "before",
  })) as Scenario[];
  return rows;
});
if (verifyPublicFocus) {
  cases.push(
    {
      id: "list-110",
      start: "first",
      publicFocus: true,
      disabled: "middle",
      steps: [{ key: "ArrowRight", to: "middle" }],
    },
    {
      id: "list-132",
      start: "first",
      publicFocus: true,
      customMiddle: "disabled",
      steps: [
        { key: "ArrowRight", to: "last" },
        { key: "ArrowLeft", to: "first" },
      ],
    },
    {
      id: "list-custom-enabled",
      start: "first",
      publicFocus: true,
      customMiddle: "enabled",
      steps: [{ key: "ArrowRight", to: "middle" }],
    },
  );
  for (const [key, start, to, manual, automatic, disabled] of [
    ["Home", "last", "first", 1798, 1826, 1855],
    ["End", "first", "last", 1888, 1916, 1945],
  ] as const) {
    for (const activate of [false, true]) {
      for (const isDisabled of [false, true]) {
        const line = isDisabled ? disabled : activate ? automatic : manual;
        cases.push({
          id: isDisabled ? `${line}-${activate ? "automatic" : "manual"}` : String(line),
          line,
          start,
          publicFocus: true,
          activate,
          disabled: isDisabled ? to : undefined,
          steps: [{ key, to }],
        });
      }
    }
  }
}
cases.push(
  {
    id: "1166-removal",
    line: 1166,
    start: "before",
    update: "remove",
    steps: [
      { key: "Tab", to: "first" },
      { key: "ArrowRight", to: "middle" },
      { key: "Tab", to: "after" },
      { key: "Tab", modifier: "shiftKey", to: "middle" },
    ],
  },
  {
    id: "2609-external-value",
    line: 2609,
    start: "first",
    update: "selection",
    steps: [{ key: "ArrowRight", to: "middle" }],
  },
  {
    id: "2530-automatic",
    line: 2530,
    publicFocus: true,
    start: "first",
    update: "async",
    activate: true,
    disabled: "middle",
    steps: [
      { key: "ArrowRight", to: "middle" },
      { key: "ArrowRight", to: "last" },
    ],
  },
  {
    id: "2530-manual",
    line: 2530,
    publicFocus: true,
    start: "first",
    update: "async",
    disabled: "middle",
    steps: [
      { key: "ArrowRight", to: "middle" },
      { key: "ArrowRight", to: "last" },
      { key: "Enter", to: "last" },
    ],
  },
  {
    id: "2386-nested",
    line: 2386,
    start: "first",
    composition: "nested",
    update: "async",
    steps: [
      { key: "ArrowRight", to: "middle" },
      { key: "Enter", to: "middle" },
    ],
  },
  {
    id: "2443-popover",
    line: 2443,
    start: "first",
    composition: "popover",
    steps: [{ key: "ArrowRight", to: "middle" }],
  },
  {
    id: "2487-dialog",
    line: 2487,
    start: "first",
    composition: "dialog",
    steps: [{ key: "ArrowRight", to: "middle" }],
  },
  {
    id: "selected-entry",
    start: "before",
    steps: [
      { key: "Tab", to: "last" },
      { key: "Tab", to: "after" },
      { key: "Tab", modifier: "shiftKey", to: "last" },
    ],
  },
);

const toggleCases: Scenario[] = [
  ...["ltr", "rtl"].flatMap((direction) =>
    (["horizontal", "vertical"] as const).map((orientation): Scenario => {
      const rtl = direction === "rtl";
      const horizontal = orientation === "horizontal";
      const next = horizontal ? (rtl ? "ArrowLeft" : "ArrowRight") : "ArrowDown";
      const previous = horizontal ? (rtl ? "ArrowRight" : "ArrowLeft") : "ArrowUp";
      const ignoredNext = horizontal ? "ArrowDown" : rtl ? "ArrowLeft" : "ArrowRight";
      const ignoredPrevious = horizontal ? "ArrowUp" : rtl ? "ArrowRight" : "ArrowLeft";
      return {
        id: `413-${direction}-${orientation}`,
        toggle: true,
        direction: rtl ? "rtl" : "ltr",
        orientation,
        start: "before",
        steps: [
          { key: "Tab", to: "first" },
          { key: next, to: "middle" },
          { key: next, to: "last" },
          { key: next, to: "first" },
          { key: previous, to: "last" },
          { key: previous, to: "middle" },
          { key: ignoredNext, to: "middle" },
          { key: ignoredPrevious, to: "middle" },
        ],
      };
    }),
  ),
  {
    id: "caller-cancellation-and-tab-exit",
    toggle: true,
    start: "before",
    steps: [
      { key: "Tab", to: "first" },
      { key: "ArrowRight", to: "first", cancel: true },
      { key: "ArrowRight", to: "middle" },
      { key: "Tab", to: "after" },
      { key: "Tab", modifier: "shiftKey", to: "middle" },
      { key: "Home", to: "first" },
      { key: "End", to: "last" },
    ],
  },
  {
    id: "outside-spatial-focus",
    toggle: true,
    start: "before",
    steps: [{ key: "ArrowRight", to: "after", spatial: true }],
  },
];

type Record = {
  type: string;
  tag: number;
  payload: { target?: number; key?: string; focusedTag?: number };
};
type StepResult = {
  before: number;
  afterCommit: number;
  afterDown: number;
  afterCommands: number;
  after: number;
  releasedModifier?: Record[];
  heldMetaState?: number;
  down: Record[];
  focus: Record[];
  up: Record[];
};
type TabReading = {
  tag: number;
  identity: number;
  enabled: boolean;
  focused: boolean;
  selected: boolean;
};
type Result = {
  entryHosts: TabReading[];
  finalHosts: TabReading[];
  cleanup?: Record[];
  entryOrigin?: number;
  entryFocus: number;
  setup: Record[];
  steps: StepResult[];
};
type Projection = { before: number; after: number; initial: { tabs: { id: Tab; tag: number }[] } };

const baseline = phase === "baseline";
const genericKeys = process.env.RNBASE_TABS_GENERIC_KEYS === "1";
const node = (id: Host | "list") => fabric.find(surface, id)!;
const tag = (id: Host | "list") => node(id).tag;

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

type ListKey = Parameters<NonNullable<React.ComponentProps<typeof Tabs.List>["onKeyDown"]>>[0];
type ToggleKey = Parameters<NonNullable<React.ComponentProps<typeof Toggle>["onKeyDown"]>>[0];
type ChangeDetails = Parameters<
  NonNullable<React.ComponentProps<typeof Tabs.Root>["onValueChange"]>
>[1];

test.each(cases)("Android Tabs roving focus: $id", replay);
test.each(toggleCases)("Android ToggleGroup roving focus: $id", replay);

function disabledRegistrations(list: ReturnType<typeof node>) {
  const targets = new Map<number, number>();
  function visit(child: typeof list) {
    if (child.name === "RnbaseDisabledFocusRegistration") {
      const { targetTag } = child.props as { targetTag: number };
      targets.set(targetTag, child.tag);
    }
    child.children.forEach(visit);
  }
  visit(list);
  return targets;
}

async function replay(scenario: Scenario) {
  const { toggle } = scenario;
  const initialTab = React.createRef<React.ComponentRef<typeof Tabs.Tab>>();
  const hasNativeRoving = !baseline && !(toggle && phase === "pristine");
  const initialValue =
    scenario.update === "remove" || scenario.id === "selected-entry"
      ? 2
      : scenario.start === "before"
        ? 0
        : values.indexOf(scenario.start as Tab);
  let expectedValue = initialValue;
  let expectedStop = values[initialValue]!;
  const heldKeyCalls: string[] = [];
  const asyncValues: unknown[] = [];
  let cancelKey = false;
  const keyCallback = jest.fn<void, [ListKey]>();
  const toggleKey = jest.fn<void, [ToggleKey]>();
  const tabKey = jest.fn<void, [unknown]>();
  const tabClick = jest.fn<void, [unknown, number | null]>();
  const focusCallback = jest.fn<void, [Host, unknown]>();
  const change = jest.fn<void, [unknown, Pick<ChangeDetails, "reason" | "event">]>();
  let updateValue: React.Dispatch<React.SetStateAction<number>>;
  let showLast: React.Dispatch<React.SetStateAction<boolean>>;
  function Fixture() {
    const [value, setValue] = React.useState(initialValue);
    const [keepLast, setKeepLast] = React.useState(true);
    updateValue = setValue;
    showLast = setKeepLast;
    const tabs = (
      <Tabs.Root
        value={value}
        orientation={scenario.orientation}
        onValueChange={(next, details) => {
          change(next, details);
          if (scenario.update === "async") {
            asyncValues.push(next);
            void Promise.resolve().then(() => setValue(next as number));
          }
        }}
      >
        <Tabs.List
          id="list"
          data-testid="list"
          loopFocus={scenario.loopFocus}
          activateOnFocus={scenario.activate}
          onKeyDown={(event) => {
            event.persist();
            keyCallback(event);
            if (scenario.line === 1750) heldKeyCalls.push(event.nativeEvent.key);
          }}
        >
          {values.map(
            (id, index) =>
              (keepLast || id !== "last") && (
                <Tabs.Tab
                  key={id}
                  ref={scenario.start === id ? initialTab : undefined}
                  id={id}
                  data-testid={id}
                  value={index}
                  disabled={scenario.disabled === id}
                  render={
                    id === "middle" && scenario.customMiddle ? (
                      <Pressable disabled={scenario.customMiddle === "disabled"} />
                    ) : undefined
                  }
                  onKeyDownCapture={(event) => tabKey(event.nativeEvent)}
                  onClickCapture={(event) =>
                    tabClick(
                      event.nativeEvent,
                      findNodeHandle(event.target as unknown as React.Component) ?? null,
                    )
                  }
                  onFocus={(event) => focusCallback(id, event.nativeEvent)}
                >
                  {scenario.line === 2530 && ["First", "Disabled", "Third"][index]}
                </Tabs.Tab>
              ),
          )}
        </Tabs.List>
        {scenario.composition === "nested" && (
          <>
            <Tabs.Panel value={0} data-testid="inner-panel-1" />
            <Tabs.Panel value={1} data-testid="inner-panel-2" />
          </>
        )}
      </Tabs.Root>
    );
    let content = toggle ? (
      <ToggleGroup
        data-testid="list"
        orientation={scenario.orientation}
        onValueChange={change}
        onKeyDown={(event) => {
          event.persist();
          keyCallback(event);
        }}
      >
        {(["one", "two", "three"] as const).map((value, index) => {
          const id = values[index]!;
          return (
            <Toggle
              key={value}
              data-testid={id}
              value={value}
              onFocus={(event) => focusCallback(id, event.nativeEvent)}
              onKeyDownCapture={(event) => {
                tabKey(event.nativeEvent);
              }}
              onKeyDown={(event) => {
                toggleKey(event);
                if (cancelKey) event.preventDefault();
              }}
            />
          );
        })}
      </ToggleGroup>
    ) : (
      tabs
    );
    if (scenario.composition === "nested") {
      content = (
        <Tabs.Root defaultValue="outer-1">
          <Tabs.List data-testid="outer-list">
            <Tabs.Tab value="outer-1" data-testid="outer-1" />
            <Tabs.Tab value="outer-2" data-testid="outer-2" />
          </Tabs.List>
          <Tabs.Panel value="outer-1">{tabs}</Tabs.Panel>
          <Tabs.Panel value="outer-2" data-testid="outer-panel-2" />
        </Tabs.Root>
      );
    } else if (scenario.composition === "popover") {
      content = (
        <PortalHost>
          <Popover.Root>
            <Popover.Trigger data-testid="launch" />
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup data-testid="popup">{tabs}</Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </PortalHost>
      );
    } else if (scenario.composition === "dialog") {
      content = (
        <PortalHost>
          <Dialog.Root>
            <Dialog.Trigger data-testid="launch" />
            <Dialog.Portal>
              <Dialog.Popup data-testid="popup">{tabs}</Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </PortalHost>
      );
    }
    return (
      <DirectionProvider direction={scenario.direction ?? "ltr"}>
        <Button
          id="before"
          data-testid="before"
          onFocus={(event) => focusCallback("before", event.nativeEvent)}
        />
        {content}
        <Button
          id="after"
          data-testid="after"
          onFocus={(event) => focusCallback("after", event.nativeEvent)}
        />
      </DirectionProvider>
    );
  }
  await React.act(async () => fabric.renderer.render(<Fixture />, surface, null, true));
  if (scenario.composition === "dialog" || scenario.composition === "popover") {
    expect(fabric.find(surface, "list")).toBeUndefined();
    await fabric.dispatch(surface, "launch", "topClick");
    expect(fabric.find(surface, "popup")).toBeDefined();
  }
  const listProps = () =>
    node("list").props as {
      compositeEndpointTags: number[];
      compositeTabOrientation?: string;
      compositeCaptureAllArrows?: boolean;
      compositeTabStop?: number;
    };
  const selected = (id: Tab) => (node(id).props as ViewProps).accessibilityState?.selected;
  const mounted = () => values.filter((id) => fabric.find(surface, id));
  const exportList = () => {
    const registrations = disabledRegistrations(node("list"));
    return {
      tag: tag("list"),
      ...listProps(),
      tabs: mounted().map((id) => ({
        id,
        tag: tag(id),
        registrationTag: registrations.get(tag(id)) ?? null,
        state: (node(id).props as ViewProps).accessibilityState ?? {},
        focusable: (node(id).props as ViewProps).focusable,
        accessible: (node(id).props as ViewProps).accessible,
      })),
    };
  };
  const checkState = () => {
    if (toggle) {
      for (const id of mounted()) {
        expect((node(id).props as ViewProps).accessibilityState?.checked).toBe(false);
      }
    } else {
      expect(mounted().filter(selected)).toEqual(
        mounted().filter((id) => values.indexOf(id) === expectedValue),
      );
    }
    expect(listProps().compositeEndpointTags).toEqual(mounted().map(tag));
    if (hasNativeRoving) expect(listProps().compositeTabStop).toBe(tag(expectedStop));
  };
  expect(node("list").name).toBe("RnbaseHardwareKeyScope");
  expect(listProps().compositeTabOrientation).toBe(
    hasNativeRoving ? (scenario.orientation ?? "horizontal") : undefined,
  );
  expect(listProps().compositeCaptureAllArrows).toBe(toggle && hasNativeRoving ? true : undefined);
  checkState();
  const initial = exportList();
  if (scenario.id.startsWith("list-")) {
    const [first, middle, last] = initial.tabs;
    expect(first!.registrationTag).toBeNull();
    expect(last!.registrationTag).toBeNull();
    expect(middle!.state.disabled ?? false).toBe(scenario.customMiddle !== "enabled");
    expect(middle!.focusable).toBe(scenario.customMiddle !== "disabled");
    if (scenario.disabled) expect(middle!.registrationTag).toBeGreaterThan(0);
    else expect(middle!.registrationTag).toBeNull();
  }
  let source = scenario.start;

  const captured =
    phase === "verify"
      ? (JSON.parse(readFileSync(join(exchange!, scenario.id + "-events.json"), "utf8")) as Result)
      : undefined;
  const projection = captured
    ? (JSON.parse(readFileSync(join(exchange!, scenario.id + "-tree.json"), "utf8")) as Projection)
    : undefined;
  const recordedHosts = new Map<Host, number>(
    projection
      ? [
          ["before", projection.before],
          ["after", projection.after],
          ...projection.initial.tabs.map(({ id, tag: target }): [Tab, number] => [id, target]),
        ]
      : [],
  );
  const deliver = async (records: Record[]) => {
    for (const { type, tag: target, payload } of records) {
      // RN's stock ViewGroupClickEvent identifies its View in the event envelope.
      expect(payload.target).toBe(type === "topClick" ? undefined : target);
      // Each Fabric process allocates its own tags. Rebase via the initial committed host
      // identities and keep the original Android target in the raw trace assertions.
      const host = [...recordedHosts].find(([, recorded]) => recorded === target)?.[0];
      expect(host).toBeDefined();
      if (payload.focusedTag !== undefined) expect(payload.focusedTag).toBe(target);
      await fabric.dispatch(surface, host!, type, {
        ...payload,
        target: type === "topClick" ? undefined : tag(host!),
        ...(payload.focusedTag !== undefined && { focusedTag: tag(host!) }),
      });
    }
  };
  const publicEntry = verifyPublicFocus && scenario.publicFocus;
  let entryCommands;
  if (publicEntry) {
    fabric.dispatchCommand.mockClear();
    await React.act(async () => initialTab.current!.focus());
    entryCommands = fabric.dispatchCommand.mock.calls.map(([host, command, args]) => ({
      tag: host.tag,
      command,
      args,
    }));
    if (captured) {
      expect(captured.entryOrigin).toBe(recordedHosts.get("before"));
      expect(captured.entryFocus).toBe(recordedHosts.get(source));
      expect(entryCommands).toEqual([
        { tag: tag("list"), command: "focusCompositeTab", args: [-1, tag(source)] },
      ]);
    }
  }
  if (captured) await deliver(captured.setup);
  else await fabric.dispatch(surface, source, "topFocus");
  expect(focusCallback.mock.calls.map(([id]) => id)).toEqual([source]);
  expect(change).not.toHaveBeenCalled();
  let update;
  if (scenario.update === "remove") {
    await React.act(async () => showLast(false));
    expectedStop = "first";
    checkState();
    update = exportList();
  }
  if (scenario.update === "selection") {
    await React.act(async () => updateValue(2));
    expectedValue = 2;
    checkState();
    update = exportList();
  }
  const steps = [];
  for (const [index, step] of scenario.steps.entries()) {
    const { key, to, modifier, spatial } = step;
    cancelKey = !!step.cancel;
    fabric.dispatchCommand.mockClear();
    keyCallback.mockClear();
    toggleKey.mockClear();
    tabKey.mockClear();
    tabClick.mockClear();
    focusCallback.mockClear();
    change.mockClear();
    const result = captured?.steps[index];
    const navigation = key.startsWith("Arrow") || key === "Home" || key === "End";
    const navigates = navigation && !spatial && to !== source;
    const fromTab = source !== "before" && source !== "after";
    const ownedKey =
      !spatial && (navigation || Object.values(modifiers).some((name) => name === key));
    if (result) {
      expect(result.before).toBe(recordedHosts.get(source));
      expect(result.afterDown).toBe(recordedHosts.get(key === "Tab" || spatial ? to : source));
      expect(result.afterCommands).toBe(recordedHosts.get(to));
      expect(result.after).toBe(recordedHosts.get(to));
      if (scenario.line === 1750 && index === 3) {
        expect(result.releasedModifier?.map(({ type, payload }) => [type, payload.key])).toEqual([
          ["topKeyUp", key],
        ]);
        await deliver(result.releasedModifier!);
      } else {
        expect(result.releasedModifier).toBeUndefined();
      }
      if (scenario.line === 1750 && navigation) {
        // Android KeyEvent modifier masks. The Window compares the held key's mask
        // with the arrow event before dispatching that arrow.
        const masks = { shiftKey: 1, ctrlKey: 4096, altKey: 2, metaKey: 65536 };
        expect(result.heldMetaState).toBe(masks[modifier!]);
      }
      await deliver(result.down);
      if (ownedKey) {
        expect(
          result.down.map(({ type, tag: target, payload }) => [type, target, payload.key]),
        ).toEqual([["topKeyDown", recordedHosts.get(source), key]]);
        expect(
          result.up.map(({ type, tag: target, payload }) => [type, target, payload.key]),
        ).toEqual(step.hold ? [] : [["topKeyUp", recordedHosts.get(to), key]]);
      }
    } else if (ownedKey) {
      await fabric.dispatch(surface, source, "topKeyDown", {
        key,
        ...(modifier && { [modifier]: true }),
        ...(hasNativeRoving && navigation && { rnbaseCompositeKey: true }),
      });
    }
    if (ownedKey && fromTab) {
      expect(tabKey).toHaveBeenCalledTimes(1);
      const [nativeEvent] = tabKey.mock.calls[0]!;
      expect(nativeEvent).toMatchObject({
        key,
        target: tag(source),
        ...(modifier && { [modifier]: true }),
      });
      if (toggle) {
        expect(toggleKey).toHaveBeenCalledTimes(1);
        expect(toggleKey.mock.calls[0]![0].nativeEvent).toBe(nativeEvent);
      }
      if (!toggle || !navigates) {
        expect(keyCallback).toHaveBeenCalledTimes(1);
        const [event] = keyCallback.mock.calls[0]!;
        expect(findNodeHandle(event.target as unknown as React.Component)).toBe(tag(source));
        expect(event.nativeEvent).toBe(nativeEvent);
        expect(event.defaultPrevented ?? false).toBe(navigates || cancelKey);
      }
    } else if (spatial) {
      expect(keyCallback).not.toHaveBeenCalled();
      expect(tabKey).not.toHaveBeenCalled();
      expect(toggleKey).not.toHaveBeenCalled();
    }
    const commands = fabric.dispatchCommand.mock.calls.flatMap(([host, command, args]) =>
      ["focus", "focusTarget", "focusCompositeTab"].includes(command)
        ? [{ tag: host.tag, command, args }]
        : [],
    );
    if (hasNativeRoving) {
      expect(commands).toEqual(
        navigates
          ? [{ tag: tag("list"), command: "focusCompositeTab", args: [tag(source), tag(to)] }]
          : [],
      );
    } else if (toggle) {
      expect(commands).toEqual(navigates ? [{ tag: tag(to), command: "focus", args: [] }] : []);
    }
    expect(change).not.toHaveBeenCalled();
    if (result) {
      await deliver(result.focus);
      if (!(publicEntry && navigation)) await deliver(result.up);
    } else if (source !== to) {
      await fabric.dispatch(surface, source, "topBlur");
      await fabric.dispatch(surface, to, "topFocus");
    } else if (key === "Enter") {
      await fabric.dispatch(surface, to, "topClick", { target: undefined });
    }
    expect(focusCallback.mock.calls.map(([id]) => id)).toEqual(source === to ? [] : [to]);
    const willActivate =
      navigates &&
      scenario.activate &&
      to !== scenario.disabled &&
      values.indexOf(to as Tab) !== expectedValue;
    if (willActivate || key === "Enter") {
      expect(change).toHaveBeenCalledTimes(1);
      const [value, details] = change.mock.calls[0]!;
      expect(value).toBe(values.indexOf(to as Tab));
      expect(details.reason).toBe("none");
      if (willActivate) {
        expect(details.event).toMatchObject({ target: tag(to) });
        expect(details.event).toBe(focusCallback.mock.calls[0]![1]);
      } else {
        expect(tabClick).toHaveBeenCalledTimes(1);
        expect(tabClick.mock.calls[0]![1]).toBe(tag(to));
        expect(details.event).toBe(tabClick.mock.calls[0]![0]);
      }
      if (scenario.update === "async") expectedValue = value as number;
    } else {
      expect(change).not.toHaveBeenCalled();
    }
    if (to !== "before" && to !== "after") expectedStop = to;
    checkState();
    if (publicEntry && navigation && result) {
      const changeCount = change.mock.calls.length;
      const focusCount = focusCallback.mock.calls.length;
      await deliver(result.up);
      expect(change).toHaveBeenCalledTimes(changeCount);
      expect(focusCallback).toHaveBeenCalledTimes(focusCount);
      expect(keyCallback).toHaveBeenCalledTimes(1);
      checkState();
    }
    if (scenario.line === 1750 && navigation) {
      const expected = scenario.steps.slice(1, index + 1).map((item) => item.key);
      expect(heldKeyCalls).toEqual(expected);
      expect(change).not.toHaveBeenCalled();
    }
    if (scenario.line === 2530) {
      if (result) expect(result.afterCommit).toBe(recordedHosts.get(to));
      expect(asyncValues).toEqual(expectedValue === 2 ? [2] : []);
    }
    steps.push({ ...step, from: tag(source), target: tag(to), commands, list: exportList() });
    source = to;
  }
  if (captured) {
    expect(captured.steps).toHaveLength(steps.length);
    if (scenario.id.startsWith("list-") || scenario.id.startsWith("no-wrap-")) {
      for (const id of values) {
        const nativeTag = recordedHosts.get(id);
        const entry = captured.entryHosts.find((host) => host.tag === nativeTag)!;
        const final = captured.finalHosts.find((host) => host.tag === nativeTag)!;
        expect(entry.focused).toBe(id === scenario.start);
        expect(final.focused).toBe(id === source);
        expect(final.identity).toBe(entry.identity);
        expect(final.selected).toBe(id === scenario.start);
        if (scenario.customMiddle === "disabled" && id === "middle") {
          expect(entry.enabled).toBe(false);
          expect(final.enabled).toBe(false);
        }
      }
    }
    if (scenario.line === 1750) {
      expect(
        captured.cleanup?.map(({ type, tag: target, payload }) => [type, target, payload.key]),
      ).toEqual([["topKeyUp", recordedHosts.get("first"), scenario.steps[1]!.key]]);
      await deliver(captured.cleanup!);
      expect(heldKeyCalls).toHaveLength(4);
      expect(change).not.toHaveBeenCalled();
    }
  }
  if (scenario.composition === "nested") {
    const outerSelected = (id: string) =>
      (fabric.find(surface, id)?.props as ViewProps | undefined)?.accessibilityState?.selected;
    expect(outerSelected("outer-1")).toBe(true);
    expect(outerSelected("outer-2")).toBe(false);
    expect(fabric.find(surface, "inner-panel-1")).toBeUndefined();
    expect(fabric.find(surface, "inner-panel-2")).toBeDefined();
  }
  if (exchange && (phase === "capture" || phase === "pristine" || baseline)) {
    writeFileSync(
      join(exchange, scenario.id + "-tree.json"),
      JSON.stringify({
        genericKeys,
        imperativeFocus: verifyPublicFocus && imperative,
        entryCommands,
        toggle,
        outsideSpatial: scenario.id === "outside-spatial-focus",
        direction: scenario.direction ?? "ltr",
        orientation: scenario.orientation ?? "horizontal",
        start: tag(scenario.start),
        before: tag("before"),
        after: tag("after"),
        initial,
        update,
        steps,
        ...(scenario.composition === "nested" && {
          outer: {
            tag: fabric.find(surface, "outer-list")!.tag,
            tabs: ["outer-1", "outer-2"].map((id) => fabric.find(surface, id)!.tag),
          },
        }),
      }),
    );
  }
  if (scenario.composition === "nested") {
    await fabric.dispatch(surface, "outer-2", "topClick");
    expect(fabric.find(surface, "list")).toBeUndefined();
    expect(fabric.find(surface, "outer-panel-2")).toBeDefined();
  }
}
