import * as React from "react";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ViewProps } from "react-native";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.setTimeout(90_000);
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
  const disabled = "RnbaseDisabledFocusRegistration";
  const scope = "RnbaseHardwareKeyScope";
  const legacy = process.env.RNBASE_COMPOSITE_FOCUS_PHASE === "legacy";
  const Registration = registry.get(disabled, () => ({
    uiViewClassName: disabled,
    validAttributes: { targetTag: true },
  }));
  const Scope = registry.get(scope, () => ({
    uiViewClassName: scope,
    validAttributes: { compositeEndpointTags: true, testID: true },
  }));
  return new Proxy(native, {
    get(target, prop, receiver) {
      if (prop === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (key: string) =>
            key === disabled || key === scope || native.UIManager.hasViewManagerConfig(key),
          getViewManagerConfig: (key: string) =>
            key === scope
              ? {
                  NativeProps: legacy
                    ? { sliderThumb: "boolean" }
                    : { compositeEndpointTags: "Array" },
                }
              : native.UIManager.getViewManagerConfig(key),
        };
      }
      if (prop === "requireNativeComponent") {
        return (key: string) =>
          key === disabled
            ? Registration
            : key === scope
              ? Scope
              : native.requireNativeComponent(key);
      }
      return Reflect.get(target, prop, receiver);
    },
  });
});

const fabric = createFabricHarness({ viewFocus: true, imperativeEvents: true });
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { View } = require("react-native") as typeof import("react-native");
const { Tabs } = require("@rnbase-ui/react/tabs") as typeof import("@rnbase-ui/react/tabs");
const { Toggle } = require("@rnbase-ui/react/toggle") as typeof import("@rnbase-ui/react/toggle");
const { ToggleGroup } =
  require("@rnbase-ui/react/toggle-group") as typeof import("@rnbase-ui/react/toggle-group");
const { useRender } =
  require("@rnbase-ui/react/use-render") as typeof import("@rnbase-ui/react/use-render");

const root = 1;
const items = ["first", "middle", "last"] as const;
const toggleValues = ["one", "two", "three"] as const;
type Item = (typeof items)[number];
type Key = "ArrowLeft" | "ArrowRight" | "Home" | "End";
type Scenario = {
  id: string;
  start: Item;
  steps: readonly (readonly [Key, Item])[];
  toggle?: boolean;
  middle?: "stock-disabled" | "custom-disabled" | "custom-enabled";
  loopFocus?: boolean;
  endpoint?: { activateOnFocus: boolean; disabled: boolean };
};

const cases: Scenario[] = [
  { id: "tabs-first", start: "first", loopFocus: false, steps: [["ArrowLeft", "first"]] },
  { id: "tabs-last", start: "last", loopFocus: false, steps: [["ArrowRight", "last"]] },
  {
    id: "tabs-disabled",
    start: "first",
    middle: "stock-disabled",
    steps: [["ArrowRight", "middle"]],
  },
  {
    id: "tabs-skip",
    start: "first",
    middle: "custom-disabled",
    steps: [
      ["ArrowRight", "last"],
      ["ArrowLeft", "first"],
    ],
  },
  {
    id: "toggle-home",
    start: "first",
    toggle: true,
    steps: [
      ["ArrowRight", "middle"],
      ["ArrowRight", "last"],
      ["Home", "first"],
      ["ArrowRight", "middle"],
      ["Home", "first"],
    ],
  },
  {
    id: "toggle-end",
    start: "first",
    toggle: true,
    steps: [
      ["End", "last"],
      ["ArrowLeft", "middle"],
      ["End", "last"],
    ],
  },
  {
    id: "tabs-wrap-control",
    start: "first",
    loopFocus: true,
    steps: [
      ["ArrowLeft", "last"],
      ["ArrowRight", "first"],
    ],
  },
  {
    id: "tabs-enabled-control",
    start: "first",
    middle: "custom-enabled",
    steps: [["ArrowRight", "middle"]],
  },
  ...(["Home", "End"] as const).flatMap((key) =>
    (["manual", "automatic", "disabled-manual", "disabled-automatic"] as const).map(
      (mode): Scenario => ({
        id: `tabs-${key.toLowerCase()}-${mode}`,
        start: key === "Home" ? "last" : "first",
        steps: [[key, key === "Home" ? "first" : "last"]],
        endpoint: {
          activateOnFocus: mode.endsWith("automatic"),
          disabled: mode.startsWith("disabled"),
        },
      }),
    ),
  ),
];

type NativeRecord = { type: string; tag: number; payload: { target: number; key?: string } };
type AndroidResult = {
  start: number;
  setup: NativeRecord[];
  focusWithoutRegistration?: number;
  steps: {
    before: number;
    after: number;
    down: NativeRecord[];
    focus: NativeRecord[];
    up: NativeRecord[];
  }[];
};
const exchange = process.env.RNBASE_COMPOSITE_FOCUS_EXCHANGE;
const phase = process.env.RNBASE_COMPOSITE_FOCUS_PHASE;
const observations = phase
  ? undefined
  : (JSON.parse(
      readFileSync(
        join(__dirname, "android-focus-scope", "composite-focus-observations.json"),
        "utf8",
      ),
    ) as Record<string, AndroidResult>);
const host = (id: Item) => fabric.find(root, id)!;
const tag = (id: Item) => host(id).tag;

function CustomButton(props: React.ComponentProps<"button">) {
  return useRender({ defaultTagName: "button", props: { ...props } });
}

function focusCommands() {
  return fabric.dispatchCommand.mock.calls.flatMap(([node, command, args]) => {
    if (command !== "focus" && command !== "focusTarget") return [];
    expect(args).toEqual([]);
    const target =
      command === "focusTarget" ? (node.props as { targetTag: number }).targetTag : node.tag;
    expect(target).toBeGreaterThan(0);
    return [{ tag: node.tag, command, target }];
  });
}

async function deliver(id: Item, record: NativeRecord) {
  // The Android projection keeps its own View tags. Rebase only their identity to this render.
  expect(record.tag).toBe(record.payload.target);
  await fabric.dispatch(root, id, record.type, { ...record.payload, target: tag(id) });
}

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(root));
  fabric.reset();
});

test.each(cases)("mounted Android composite focus: $id", async (scenario) => {
  const focused = jest.fn<void, [Item]>();
  const blurred = jest.fn<void, [Item]>();
  const changed = jest.fn();
  const listKeys = jest.fn<void, [{ defaultPrevented?: boolean | undefined }]>();
  const endpoint = scenario.steps[0]![1];
  const disabledItem = scenario.endpoint?.disabled
    ? endpoint
    : scenario.middle === "stock-disabled"
      ? "middle"
      : undefined;
  await React.act(async () => {
    fabric.renderer.render(
      scenario.toggle ? (
        <ToggleGroup data-testid="composite">
          {items.map((id, index) => (
            <Toggle
              data-testid={id}
              key={id}
              value={toggleValues[index]}
              onFocus={() => focused(id)}
              onBlur={() => blurred(id)}
            />
          ))}
        </ToggleGroup>
      ) : (
        <Tabs.Root value={items.indexOf(scenario.start)} onValueChange={changed}>
          <Tabs.List
            data-testid="composite"
            loopFocus={scenario.loopFocus}
            activateOnFocus={scenario.endpoint?.activateOnFocus}
            onKeyDown={(event) => {
              event.persist();
              listKeys(event);
            }}
          >
            {items.map((id, value) => (
              <Tabs.Tab
                id={id}
                data-testid={id}
                key={id}
                value={value}
                disabled={id === disabledItem}
                render={
                  id === "middle" && scenario.middle?.startsWith("custom") ? (
                    <CustomButton type="button" disabled={scenario.middle === "custom-disabled"} />
                  ) : undefined
                }
                onFocus={() => focused(id)}
                onBlur={() => blurred(id)}
              />
            ))}
          </Tabs.List>
        </Tabs.Root>
      ),
      root,
      null,
      true,
    );
  });
  const composite = fabric.find(root, "composite")!;
  const { compositeEndpointTags } = composite.props as { compositeEndpointTags?: number[] };
  const hosts = items.map((id) => {
    const node = host(id);
    const { accessible, focusable, accessibilityState, role } = node.props as ViewProps;
    expect(node.name).toBe("RCTView");
    expect(role).toBe(scenario.toggle ? "button" : "tab");
    return { tag: node.tag, accessible, focusable, disabled: accessibilityState?.disabled, role };
  });
  if (scenario.middle?.endsWith("disabled")) {
    expect(hosts[1]).toMatchObject({
      disabled: true,
      focusable: scenario.middle === "stock-disabled",
    });
  }
  if (phase === "legacy") {
    expect(composite.name).toBe("RCTView");
    expect(compositeEndpointTags).toBeUndefined();
  } else {
    expect(composite.name).toBe("RnbaseHardwareKeyScope");
    expect(compositeEndpointTags).toEqual(hosts.map(({ tag: hostTag }) => hostTag));
  }

  const stored =
    exchange && phase === "verify"
      ? (JSON.parse(
          readFileSync(join(exchange, `${scenario.id}-events.json`), "utf8"),
        ) as AndroidResult)
      : observations?.[scenario.id];
  if (phase !== "capture" && phase !== "legacy") expect(stored).toBeDefined();
  const recordedTags = new Map<Item, number>();
  let source = scenario.start;
  if (stored) recordedTags.set(source, stored.start);

  fabric.dispatchCommand.mockClear();
  if (!scenario.toggle) {
    const document = fabric.renderer.getPublicInstanceFromRootTag(root);
    await React.act(async () => document.getElementById(source)!.focus());
    expect(focusCommands()).toEqual([{ tag: tag(source), command: "focus", target: tag(source) }]);
  }
  const setupCommand = focusCommands()[0];
  const setupFocus = stored?.setup.filter((event) => event.type === "topFocus");
  if (setupFocus) {
    expect(setupFocus.map((event) => event.tag)).toEqual([stored?.start]);
    if (scenario.toggle) {
      expect(stored?.setup.map(({ type, payload }) => [type, payload.key])).toEqual([
        ["topFocus", undefined],
        ["topKeyUp", "Tab"],
      ]);
    }
    await deliver(source, setupFocus[0]!);
    if (scenario.toggle) {
      await deliver(source, stored!.setup[1]!);
      expect(focusCommands()).toEqual([]);
    }
  } else {
    await fabric.dispatch(root, source, "topFocus");
  }
  expect(focused.mock.calls).toEqual([[source]]);
  if (stored && disabledItem) {
    expect(stored.focusWithoutRegistration).toBe(stored.start);
  }
  const steps = [];
  changed.mockClear();
  listKeys.mockClear();
  for (const [index, [key, destination]] of scenario.steps.entries()) {
    focused.mockClear();
    blurred.mockClear();
    fabric.dispatchCommand.mockClear();
    const result = stored?.steps[index];
    const move = destination !== source;
    if (result) {
      if (!recordedTags.has(destination)) recordedTags.set(destination, result.after);
      expect(result.before).toBe(recordedTags.get(source));
      expect(result.after).toBe(recordedTags.get(destination));
      expect(new Set(recordedTags.values()).size).toBe(recordedTags.size);
      expect(result.down.map(({ type, tag, payload }) => [type, tag, payload.key])).toEqual([
        ["topKeyDown", result.before, key],
      ]);
      await deliver(source, result.down[0]!);
    } else {
      await fabric.dispatch(root, source, "topKeyDown", { key });
    }
    const commands = focusCommands();
    const focusMethod = destination === disabledItem ? "focusTarget" : "focus";
    expect(commands.map(({ target, command }) => [target, command])).toEqual(
      move ? [[tag(destination), focusMethod]] : [],
    );
    expect(focused).not.toHaveBeenCalled();
    expect(blurred).not.toHaveBeenCalled();
    steps.push({ key, from: tag(source), to: tag(destination), command: commands[0] });
    if (result) {
      expect(result.focus.map(({ type, tag }) => [type, tag])).toEqual(
        move
          ? [
              ["topBlur", result.before],
              ["topFocus", result.after],
            ]
          : [],
      );
      if (move) {
        await deliver(source, result.focus[0]!);
        await deliver(destination, result.focus[1]!);
      }
      expect(result.up.map(({ type, tag, payload }) => [type, tag, payload.key])).toEqual([
        ["topKeyUp", result.after, key],
      ]);
      await deliver(destination, result.up[0]!);
    } else if (move) {
      await fabric.dispatch(root, source, "topBlur");
      await fabric.dispatch(root, destination, "topFocus");
    }
    expect(focused.mock.calls).toEqual(move ? [[destination]] : []);
    expect(blurred.mock.calls).toEqual(move ? [[source]] : []);
    expect(focusCommands()).toEqual(commands);
    expect((host(destination).props as ViewProps).focusable).toBe(true);
    if (scenario.endpoint) {
      expect(listKeys).toHaveBeenCalledTimes(1);
      expect(listKeys.mock.calls[0]![0].defaultPrevented).toBe(true);
      expect(changed.mock.calls.map(([value]) => value)).toEqual(
        scenario.endpoint.activateOnFocus && !scenario.endpoint.disabled
          ? [items.indexOf(destination)]
          : [],
      );
    }
    source = destination;
  }
  if (stored) expect(stored.steps).toHaveLength(steps.length);
  if (exchange && phase === "capture") {
    writeFileSync(
      join(exchange, `${scenario.id}-tree.json`),
      JSON.stringify({
        hosts,
        scope: { tag: composite.tag, tags: compositeEndpointTags },
        disabledTag: disabledItem ? tag(disabledItem) : undefined,
        setupCommand,
        steps,
      }),
    );
  }
});

test("a Tabs.List with a View render override tracks only its current tabs", async () => {
  const render = (showMiddle: boolean) =>
    React.act(async () => {
      fabric.renderer.render(
        <Tabs.Root defaultValue={0}>
          <Tabs.List data-testid="composite" render={<View />}>
            <Tabs.Tab data-testid="first" value={0} />
            <View testID="unrelated" focusable />
            {showMiddle && <Tabs.Tab data-testid="middle" value={1} />}
            <Tabs.Tab data-testid="last" value={2} />
          </Tabs.List>
        </Tabs.Root>,
        root,
        null,
        true,
      );
    });
  await render(true);
  const scope = fabric.find(root, "composite")!;
  const tags = () =>
    (fabric.find(root, "composite")!.props as { compositeEndpointTags?: number[] })
      .compositeEndpointTags;
  expect(tags()).toEqual(phase === "legacy" ? undefined : items.map(tag));
  await render(false);
  expect(fabric.find(root, "composite")!.tag).toBe(scope.tag);
  expect(tags()).toEqual(phase === "legacy" ? undefined : [tag("first"), tag("last")]);
});
