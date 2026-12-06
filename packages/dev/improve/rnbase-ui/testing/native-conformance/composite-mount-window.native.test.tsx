import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.setTimeout(150_000);
jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Components/TextInput/TextInput");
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
  const name = "RnbaseHardwareKeyScope";
  const props = {
    compositeEndpointTags: "Array",
    compositeArrowExclusions: "Array",
    compositeTabOrientation: "String",
    compositeTabOnly: "boolean",
    compositeTabStop: "number",
  };
  const Scope = registry.get(name, () => {
    const base = require("react-native/Libraries/Renderer/shims/ReactNativeViewConfigRegistry").get(
      "RCTView",
    );
    return {
      ...base,
      uiViewClassName: name,
      validAttributes: {
        ...base.validAttributes,
        compositeEndpointTags: true,
        compositeArrowExclusions: true,
        compositeTabOrientation: true,
        compositeTabOnly: true,
        compositeTabStop: true,
      },
    };
  });
  return new Proxy(native, {
    get(target, key, receiver) {
      if (key === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (candidate: string) =>
            candidate === name || native.UIManager.hasViewManagerConfig(candidate),
          getViewManagerConfig: (candidate: string) =>
            candidate === name
              ? { NativeProps: props }
              : native.UIManager.getViewManagerConfig(candidate),
        };
      }
      if (key === "requireNativeComponent") {
        return (candidate: string) =>
          candidate === name ? Scope : native.requireNativeComponent(candidate);
      }
      return Reflect.get(target, key, receiver);
    },
  });
});

const stock = process.env.RNBASE_COMPOSITE_MOUNT_STOCK === "1";
const fabric = createFabricHarness({ viewFocus: !stock, imperativeEvents: !stock });
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { TextInput, View } = require("react-native") as typeof import("react-native");
const { CompositeItem, CompositeRoot } =
  require("@rnbase-ui/react/internals/composite") as typeof import("@rnbase-ui/react/internals/composite");

const surface = 1;
const directory = process.env.RNBASE_COMPOSITE_MOUNT_EXCHANGE;
const { selected } = require("#composite-mount-cases") as {
  selected: { id: string; title: string }[];
};
type Host = NonNullable<ReturnType<typeof fabric.find>>;
type Frame = {
  focus: number;
  forward: number[];
  reverse: number[];
  identities: Record<string, number>;
  children: Record<string, number[]>;
  events: { tag: number; type: string; payload: Record<string, unknown> }[];
};
type Key = "Tab" | "Shift+Tab" | "ArrowDown" | "ArrowRight";

function node(id: string) {
  const host = fabric.find(surface, id);
  if (!host) throw new Error(`Missing committed host ${id}`);
  return host;
}

function project(host: Host): {
  tag: number;
  name: string;
  props: Record<string, unknown>;
  children: ReturnType<typeof project>[];
} {
  const props = (host.props ?? {}) as Record<string, unknown>;
  return {
    tag: host.tag,
    name: host.name,
    props: Object.fromEntries(
      [
        "testID",
        "focusable",
        "autoFocus",
        "accessible",
        "accessibilityState",
        "role",
        "compositeEndpointTags",
        "compositeArrowExclusions",
        "compositeTabOrientation",
        "compositeTabOnly",
        "compositeTabStop",
      ]
        .filter((key) => props[key] !== undefined)
        .map((key) => [key, props[key]]),
    ),
    children: host.children
      .filter(({ name }) =>
        ["RCTView", "AndroidTextInput", "RnbaseHardwareKeyScope"].includes(name),
      )
      .map(project),
  };
}

const outerMetadata = { disabled: true, focusableWhenDisabled: true };
const innerMetadata = { disabled: true, focusableWhenDisabled: false };
type ItemMap = Parameters<
  NonNullable<Parameters<typeof CompositeRoot<typeof outerMetadata, {}>>[0]["onMapChange"]>
>[0];
type ItemHost = ItemMap extends Map<infer Host, unknown> ? Host : never;
const NestedItem = React.forwardRef<ItemHost, React.ComponentPropsWithoutRef<typeof CompositeItem>>(
  function NestedItem(props, ref) {
    return <CompositeItem tag="button" metadata={innerMetadata} refs={[ref]} {...props} />;
  },
);

function NestedItems({
  excluded,
  observe,
}: {
  excluded: boolean;
  observe: (map: ItemMap) => void;
}) {
  const [map, setMap] = React.useState<ItemMap>(() => new Map());
  const disabledIndices = Array.from(map.values())
    .filter((item) => item.disabled && !item.focusableWhenDisabled)
    .map((item) => item.index);
  React.useLayoutEffect(() => observe(map), [map, observe]);
  return (
    <CompositeRoot<typeof outerMetadata, {}>
      data-testid="composite"
      orientation="horizontal"
      disabledIndices={disabledIndices}
      onMapChange={setMap}
    >
      <CompositeItem tag="button" data-testid="first" metadata={outerMetadata} />
      <CompositeItem
        tag="button"
        metadata={excluded ? innerMetadata : outerMetadata}
        render={<NestedItem data-testid="second" />}
      />
      <CompositeItem
        tag="button"
        metadata={outerMetadata}
        render={<NestedItem data-testid="third" />}
      />
    </CompositeRoot>
  );
}

function Fixture({ id, second, groups }: { id: string; second: boolean; groups: string[] }) {
  const focused = React.useRef<React.ComponentRef<typeof View>>(null);
  React.useEffect(() => {
    if (id === "1079-effect") focused.current?.focus();
  }, [id]);
  return (
    <View testID="surface">
      <View testID="before" focusable />
      {id === "ordinary" ? (
        <View testID="middle" focusable />
      ) : id === "260" ? (
        <CompositeRoot data-testid="composite">
          {groups.map((group) => (
            <View key={group} testID={`group-${group}`} role="group">
              <CompositeItem data-testid={group} />
            </View>
          ))}
        </CompositeRoot>
      ) : (
        <CompositeRoot data-testid="composite">
          <CompositeItem tag="button" data-testid="first" />
          {second &&
            (id === "1079-effect" ? (
              <CompositeItem tag="button" data-testid="second" refs={[focused]} />
            ) : (
              <CompositeItem tag="input" render={<TextInput testID="second" autoFocus />} />
            ))}
        </CompositeRoot>
      )}
      <View testID="after" focusable />
    </View>
  );
}

function write(name: string, value: unknown) {
  const file = join(directory!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

async function read(name: string): Promise<Frame> {
  const file = join(directory!, name + ".json");
  const deadline = Date.now() + 100_000;
  while (!existsSync(file) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return JSON.parse(readFileSync(file, "utf8")) as Frame;
}

beforeAll(() => {
  if (directory) write("scenarios", { ids: selected.map(({ id }) => id) });
});

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

(directory ? test : test.skip).each(selected)("$title", async ({ id }) => {
  let step = 0;
  const nested = id.startsWith("1451");
  let excludeSecond = id === "1451-excluded";
  let published: ItemMap = new Map();
  const observe = (map: ItemMap) => {
    published = map;
  };
  const issues: string[] = [];
  const evidence: unknown[] = [];
  const tracked = id === "260" ? ["a", "b", "c"] : ["first", "second"];
  const check = (description: string, assert: () => void) => {
    try {
      assert();
    } catch (error) {
      issues.push(`${description}: ${String(error)}`);
    }
  };
  function render(second = true, groups = ["a", "b", "c"]) {
    return React.act(async () => {
      fabric.renderer.render(
        nested ? (
          <View testID="surface">
            <View testID="before" focusable />
            {React.createElement(
              id === "1451-strict" ? React.StrictMode : React.Fragment,
              null,
              <NestedItems excluded={excludeSecond} observe={observe} />,
            )}
            <View testID="after" focusable />
          </View>
        ) : (
          <Fixture id={id} second={second} groups={groups} />
        ),
        surface,
        null,
        false,
      );
    });
  }
  async function exchange(action: object = {}) {
    const name = `${id}-${step++}`;
    const root = node("surface");
    const tree = project(root);
    const commands = fabric.dispatchCommand.mock.calls.splice(0).map(([host, name, args]) => ({
      tag: host.tag,
      name,
      args,
    }));
    write(name + "-request", { tree, commands, ...action });
    const frame = await read(name + "-frame");
    const hosts = new Map<number, Host>();
    function collect(host: Host) {
      hosts.set(host.tag, host);
      host.children.forEach(collect);
    }
    collect(root);
    for (const event of frame.events) {
      const host = hosts.get(event.tag);
      if (host) await fabric.dispatchNode(host, event.type, event.payload);
    }
    evidence.push({ action, frame, commands });
    return frame;
  }
  const focus = (name: string) => fabric.dispatchCommand(node(name), "focus", []);
  function focused(frame: Frame, name: string, phase: string) {
    check(phase, () => expect(frame.focus).toBe(node(name).tag));
  }
  function tabStop(frame: Frame, name: string) {
    const tags = tracked.flatMap((item) => fabric.find(surface, item)?.tag ?? []);
    const expected = node(name).tag;
    check(`${name} is the only forward and reverse stop`, () => {
      expect(frame.forward.filter((tag) => tags.includes(tag))).toEqual([expected]);
      expect(frame.reverse.filter((tag) => tags.includes(tag))).toEqual([expected]);
    });
  }
  async function press(key: Key, destination: string, verifyCommand = false) {
    const source = await exchange({ down: key });
    const commands = fabric.dispatchCommand.mock.calls;
    if (verifyCommand) {
      check(key, () =>
        expect(
          commands.some(
            ([host, command]) => host.tag === node(destination).tag && command === "focus",
          ),
        ).toBe(true),
      );
    } else {
      focused(source, destination, `${key} down`);
    }
    const after = await exchange({ up: true });
    focused(after, destination, `${key} up`);
    return after;
  }

  fabric.dispatchCommand.mockClear();
  try {
    await render(id !== "1105");
    if (nested) {
      const entry = await exchange({ start: node("before").tag });
      const tags = ["first", "second", "third"].map((id) => node(id).tag);
      const rows = Array.from(published.values(), ({ index, disabled, focusableWhenDisabled }) => [
        index,
        disabled,
        focusableWhenDisabled,
      ]);
      expect(rows).toEqual([
        [0, true, true],
        [1, true, id !== "1451-excluded"],
        [2, true, true],
      ]);
      expect(project(node("composite")).props.compositeEndpointTags).toEqual(tags);
      expect(entry.children[node("composite").tag]).toEqual(tags);
      expect(entry.forward.filter((tag) => tags.includes(tag))).toEqual([tags[0]]);
      focused(entry, "before", "start outside");
      await press("Tab", "first");
      for (const target of id === "1451-excluded" ? ["third"] : ["second", "third"]) {
        const release = await press("ArrowRight", target);
        expect(tags.map((tag) => release.identities[tag])).toEqual(
          tags.map((tag) => entry.identities[tag]),
        );
      }
      if (excludeSecond) {
        excludeSecond = false;
        await render();
        await exchange({ start: node("first").tag });
        const restored = await press("ArrowRight", "second");
        expect(restored.identities[tags[1]!]).toBe(entry.identities[tags[1]!]);
      }
      expect(issues).toEqual([]);
      return;
    }
    if (id === "260" || id === "1105" || id === "ordinary") focus("before");
    const first = await exchange();
    const settled = await exchange();
    let destination = "second";
    if (id === "260") {
      await render(true, ["b", "a", "c"]);
      const moved = await exchange();
      tabStop(moved, "b");
      check("reorder retains every group and item View", () => {
        expect(moved.children[node("composite").tag]).toEqual(
          ["b", "a", "c"].map((name) => node(`group-${name}`).tag),
        );
        for (const name of [...tracked, ...tracked.map((item) => `group-${item}`)]) {
          const tag = node(name).tag;
          expect(first.identities[tag]).toBeDefined();
          expect(moved.identities[tag]).toBe(first.identities[tag]);
        }
      });
      focus("b");
      focused(await exchange(), "b", "before ArrowDown");
      await press("ArrowDown", "a", true);
      destination = "a";
    } else if (id === "ordinary") {
      await press("Tab", "middle");
      destination = "middle";
    } else {
      if (id === "1105") {
        tabStop(settled, "first");
        await render();
        const mounted = await exchange();
        focused(mounted, "second", "stock autoFocus when attached");
        check("First retains its native View after the insertion", () => {
          expect(mounted.identities[node("first").tag]).toBe(first.identities[node("first").tag]);
        });
      } else {
        focused(first, "second", "mounted focus");
      }
      tabStop(await exchange(), "second");
    }
    await press("Tab", "after");
    await press("Shift+Tab", destination);
    await press("Shift+Tab", "before");
    await press("Tab", destination);
  } finally {
    write(`${id}-${step}-request`, { done: true });
    write(`${id}-observations`, { evidence, issues });
  }
  expect(issues).toEqual([]);
});
