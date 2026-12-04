import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.setTimeout(360_000);
jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Components/TextInput/TextInput");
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
  const attributes = {
    RnbaseHardwareKeyScope: {
      inputTag: "number",
      buttonActivation: "boolean",
      keyBindings: "Array",
      menuBindings: "Array",
      menuTabAnchor: "Map",
      menuTrigger: "boolean",
      dialogKeyboardMode: "String",
      textInputMode: "String",
    },
  };
  const managers = Object.fromEntries(
    Object.entries(attributes).map(([name, props]) => [
      name,
      registry.get(name, () => {
        const {
          get,
        } = require("react-native/Libraries/Renderer/shims/ReactNativeViewConfigRegistry");
        const base = get("RCTView");
        return {
          ...base,
          uiViewClassName: name,
          directEventTypes:
            name === "RnbaseHardwareKeyScope"
              ? {
                  ...base.directEventTypes,
                  topHardwareKey: { registrationName: "onHardwareKey" },
                }
              : base.directEventTypes,
          validAttributes: {
            ...base.validAttributes,
            ...Object.fromEntries(Object.keys(props).map((key) => [key, true])),
          },
        };
      }),
    ]),
  );
  return new Proxy(native, {
    get(target, key, receiver) {
      if (key === "UIManager")
        return {
          ...native.UIManager,
          hasViewManagerConfig: (name: keyof typeof attributes) =>
            name in attributes || native.UIManager.hasViewManagerConfig(name),
          getViewManagerConfig: (name: keyof typeof attributes) =>
            name in attributes
              ? { NativeProps: attributes[name] }
              : native.UIManager.getViewManagerConfig(name),
        };
      if (key === "requireNativeComponent")
        return (name: string) => managers[name] ?? native.requireNativeComponent(name);
      return Reflect.get(target, key, receiver);
    },
  });
});

jest.unmock("react-native/Libraries/Components/ScrollView/ScrollView");

type Rect = [number, number, number, number];
type AndroidEvent = { tag: number; type: string; payload: Record<string, unknown> };
type Reading = {
  bounds: Record<number, Rect>;
  offset: number;
  events: AndroidEvent[];
  focus: number;
  hit: number;
  rejectedCommands: { tag: number; name: string }[];
};
let bounds: Reading["bounds"] = {};
const fabric = createFabricHarness({
  viewFocus: true,
  imperativeEvents: true,
  getBoundingClientRect: (node) => bounds[node.tag] ?? [0, 0, 0, 0],
});
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { View, Text } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");

const items = Array.from({ length: 12 }, (_, i) => `Item ${i}`);
const listStyle = { height: 100, padding: 0 };
const row = ({ highlighted }: { highlighted: boolean }) => ({
  height: 30,
  borderBottomWidth: highlighted ? 2 : 0,
});
const families = ["menu", "select", "combobox"] as const;
type Family = (typeof families)[number];

function Fixture({
  family,
  scenario,
  onActivate,
}: {
  family: Family;
  scenario: string;
  onActivate: (target: string) => void;
}) {
  const content =
    family === "menu" ? (
      <Menu.Root>
        <Menu.Trigger testID="trigger">Open menu</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup testID="popup">
              {scenario === "space-unrelated" && (
                <View
                  testID="unrelated-button"
                  role="button"
                  focusable
                  onClick={() => onActivate("unrelated")}
                />
              )}
              <Menu.List testID="scroller" style={listStyle}>
                {items.map((item, index) => (
                  <Menu.Item
                    key={item}
                    style={row}
                    testID={`row-${index}`}
                    disabled={index === 1 && scenario === "space-disabled"}
                    closeOnClick={scenario !== "space-no-generic"}
                    onKeyDown={(event) => {
                      if (scenario === "space-key-veto" && "key" in event && event.key === " ") {
                        event.preventDefault();
                      }
                    }}
                    onClick={(event) => {
                      onActivate(item);
                      if (scenario === "space-click-veto") event.preventBaseUIHandler();
                    }}
                  >
                    <Text>{item}</Text>
                  </Menu.Item>
                ))}
              </Menu.List>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    ) : family === "select" ? (
      <Select.Root>
        <Select.Trigger testID="trigger">
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner alignItemWithTrigger={false}>
            <Select.Popup testID="popup">
              <Select.List testID="scroller" style={listStyle}>
                {items.map((item, index) => (
                  <Select.Item key={item} value={item} style={row} testID={`row-${index}`}>
                    <Select.ItemText>{item}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    ) : (
      <Combobox.Root items={items}>
        <Combobox.Input testID="trigger" />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup testID="popup">
              <Combobox.List testID="scroller" style={listStyle}>
                {(item: string) => (
                  <Combobox.Item
                    key={item}
                    value={item}
                    style={row}
                    testID={`row-${items.indexOf(item)}`}
                  >
                    <Text>{item}</Text>
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    );
  return (
    <View testID="surface">
      <PortalHost>{content}</PortalHost>
    </View>
  );
}

const surface = 1;
const find = (id: string) => fabric.find(surface, id);
type Node = NonNullable<ReturnType<typeof find>>;
const nativeNames = new Set([
  "RCTView",
  "RCTScrollView",
  "RCTScrollContentView",
  "AndroidTextInput",
  "RnbaseHardwareKeyScope",
]);
const nativeProps = [
  "testID",
  "focusable",
  "accessible",
  "pointerEvents",
  "height",
  "scrollsChildToFocus",
  "scrollEnabled",
  "scrollEventThrottle",
  "inputTag",
  "keyBindings",
  "menuBindings",
  "menuTabAnchor",
  "menuTrigger",
  "textInputMode",
  "dialogKeyboardMode",
  "buttonActivation",
  "onClick",
  "onPointerEnter",
  "onPointerLeave",
  "onPointerMove",
  "onPointerDown",
  "onPointerUp",
] as const;
type Projection = {
  tag: number;
  name: string;
  props: Record<string, unknown>;
  children: Projection[];
};
function project(node: Node, nodes: Map<number, Node>): Projection {
  nodes.set(node.tag, node);
  return {
    tag: node.tag,
    name: node.name,
    props: Object.fromEntries(
      nativeProps.flatMap((key) => {
        const value = (node.props as Record<string, unknown> | undefined)?.[key];
        return value === undefined ? [] : [[key, value]];
      }),
    ),
    children: node.children
      .filter((child) => nativeNames.has(child.name))
      .map((child) => project(child, nodes)),
  };
}

const exchange = process.env.RNBASE_POPUP_SCROLL_EXCHANGE;
const scheduleExchangePoll = setTimeout;
const filter = new RegExp(process.env.RNBASE_POPUP_SCROLL_FILTER ?? ".");
type Scenario = { family: Family; name: string; line: number | "native"; id: string };
const menuSpaceScenarios = [
  "space-activation",
  "space-no-generic",
  "space-key-veto",
  "space-click-veto",
  "space-disabled",
  "space-unrelated",
  "space-canceled-release",
].map<Scenario>((name) => ({ family: "menu", name, line: "native", id: `menu-${name}` }));
const scenarios = families
  .flatMap<Scenario>((family) => {
    const cases: [name: string, line: number][] = [
      ["stationary", 418],
      ["edges", 444],
      ["opening", 515],
      ["minimal", 754],
    ];
    if (family !== "combobox") cases.push(["end-home", 718], ["typeahead", 786]);
    if (family === "menu") cases.push(["wrap", 883]);
    return cases.map(([name, line]) => ({ family, name, line, id: `${family}-${name}` }));
  })
  .concat(menuSpaceScenarios)
  .filter(({ id }) => filter.test(id));
function write(name: string, value: unknown) {
  const path = join(exchange!, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}
async function read(name: string): Promise<Reading> {
  const path = join(exchange!, name + ".json");
  const deadline = Date.now() + 240_000;
  while (!existsSync(path) && Date.now() < deadline) {
    await React.act(async () => new Promise((resolve) => scheduleExchangePoll(resolve, 10)));
  }
  return JSON.parse(readFileSync(path, "utf8"));
}
const highlight = () =>
  items.flatMap((_, index) =>
    find(`row-${index}`)?.props?.borderBottomWidth === 2 ? [index] : [],
  );

beforeAll(() => {
  if (exchange)
    write(
      "scenarios",
      scenarios.map(({ id }) => id),
    );
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  bounds = {};
  jest.useRealTimers();
});

type Action = {
  name: string;
  key?: string;
  canceled?: boolean;
  x?: number;
  y?: number;
  tag?: number;
};
(exchange ? test : test.skip).each(scenarios)(
  "Android popup list — $id (upstream $line)",
  async ({ id, name, family }) => {
    const usesTypeahead = name === "typeahead" || name === "space-canceled-release";
    if (usesTypeahead) {
      // Advance UI frames with Android and exclude time spent waiting for the exchange files.
      jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] });
    }
    let step = 0;
    let current!: Reading;
    const trace: {
      action: Action;
      reading: Reading;
      highlighted: number[];
      open: boolean;
      activationCount: number;
    }[] = [];
    const activations: string[] = [];
    const popupCommands: { tag: number; name: string; args: unknown[] }[] = [];
    const isOpen = () => find("trigger")?.props?.accessibilityState?.expanded === true;
    fabric.dispatchCommand.mockClear();
    await React.act(async () =>
      fabric.renderer.render(
        <Fixture family={family} scenario={name} onActivate={(item) => activations.push(item)} />,
        surface,
        null,
        true,
      ),
    );

    async function request(action: Action) {
      const nodes = new Map<number, Node>();
      const tree = project(find("surface")!, nodes);
      const commands = fabric.dispatchCommand.mock.calls
        .filter(([, command]) => ["scrollTo", "focus", "focusMenuTarget", "blur"].includes(command))
        .map(([node, command, args]) => ({ tag: node.tag, name: command, args }));
      popupCommands.push(...commands.filter(({ name }) => name === "scrollTo"));
      fabric.dispatchCommand.mockClear();
      const file = `${id}-${step++}`;
      write(file + "-request", { action, tree, commands });
      current = await read(file + "-result");
      bounds = current.bounds;
      for (const event of current.events) {
        const target = nodes.get(event.tag);
        if (target) await fabric.dispatchNode(target, event.type, event.payload);
      }
      trace.push({
        action,
        reading: current,
        highlighted: highlight(),
        open: isOpen(),
        activationCount: activations.length,
      });
      return current;
    }

    async function settle() {
      for (let frame = 0; frame < 3; frame++) {
        if (usesTypeahead) {
          await React.act(async () => {
            jest.advanceTimersByTime(17);
          });
        } else {
          await React.act(
            async () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
          );
        }
        await request({ name: "settle" });
      }
    }

    async function open(key?: string) {
      await request({ name: "focus", tag: find("trigger")!.tag });
      if (key) await press(key);
      else {
        const [x, y] = bounds[find("trigger")!.tag]!;
        const down = await request({ name: "mouse-down", x: x + 10, y: y + 10 });
        expect(down.hit).toBe(find("trigger")!.tag);
        await request({ name: "mouse-up", x: x + 10, y: y + 10 });
        await settle();
      }
      expect(find("scroller")?.name).toBe("RCTScrollView");
      expect(isOpen()).toBe(true);
    }

    async function press(key: string) {
      const result = await request({ name: "down", key });
      expect(
        result.events.some(
          (event) =>
            (event.type === "topHardwareKey" || event.type === "topKeyDown") &&
            event.payload.key === key,
        ),
      ).toBe(true);
      await request({ name: "up", key });
      await settle();
    }

    const keyEvents = (reading: Reading) =>
      reading.events.filter(({ type }) => /^top(?:KeyDown|KeyUp|Click)$/.test(type));

    async function menuSpace(tag: number, canceled = false) {
      const down = await request({ name: "down", key: " " });
      expect(down.focus).toBe(tag);
      expect(keyEvents(down)).toEqual([
        { tag, type: "topKeyDown", payload: expect.objectContaining({ key: " ", code: "Space" }) },
      ]);
      const activationCount = activations.length;
      const up = await request({ name: "up", key: " ", canceled });
      await settle();
      const blurred = [...down.events, ...up.events].some(
        (event) => event.tag === tag && event.type === "topBlur",
      );
      return { release: keyEvents(up), activationCount, blurred };
    }

    async function navigate(from: number, to: number) {
      for (let index = from; index !== to;) {
        await press(to > from ? "ArrowDown" : "ArrowUp");
        index += to > from ? 1 : -1;
        expect(highlight()).toEqual([index]);
      }
    }

    function visible(index: number) {
      const [, top, , height] = current.bounds[find(`row-${index}`)!.tag]!;
      const [, viewportTop, , viewportHeight] = current.bounds[find("scroller")!.tag]!;
      expect(height).toBe(30);
      expect(viewportHeight).toBe(100);
      expect(top).toBeGreaterThanOrEqual(viewportTop - 1);
      expect(top + height).toBeLessThanOrEqual(viewportTop + viewportHeight + 1);
    }

    function partlyVisible(index: number, edge: "top" | "bottom") {
      const [, top, , height] = current.bounds[find(`row-${index}`)!.tag]!;
      const [, viewportTop, , viewportHeight] = current.bounds[find("scroller")!.tag]!;
      if (edge === "top") {
        expect(top).toBeLessThan(viewportTop);
        expect(top + height).toBeGreaterThan(viewportTop);
      } else {
        const bottom = viewportTop + viewportHeight;
        expect(top).toBeLessThan(bottom);
        expect(top + height).toBeGreaterThan(bottom);
      }
    }

    async function hover(y: number, index?: number) {
      const [left, top] = current.bounds[find("scroller")!.tag]!;
      const result = await request({ name: "hover", x: left + 10, y: top + y });
      if (index !== undefined) expect(result.hit).toBe(find(`row-${index}`)!.tag);
      await settle();
      if (index !== undefined) expect(highlight()).toEqual([index]);
      return result;
    }

    try {
      if (name === "opening" || name === "wrap") {
        await open("ArrowUp");
        expect(highlight()).toEqual([11]);
        expect(current.offset).toBe(260);
        visible(11);
        if (name === "wrap") {
          await press("ArrowDown");
          expect(highlight()).toEqual([0]);
          expect(current.offset).toBe(0);
          visible(0);
        }
      } else if (name === "edges") {
        await open();
        expect(current.offset).toBe(0);
        partlyVisible(3, "bottom");
        await hover(95, 3);
        expect(current.offset).toBe(0);
        await request({ name: "user-scroll", y: 45 });
        await settle();
        expect(current.offset).toBe(45);
        partlyVisible(1, "top");
        await hover(5, 1);
        expect(current.offset).toBe(45);
        expect(popupCommands).toEqual([]);
      } else if (name === "stationary") {
        await open();
        await hover(45, 1);
        const initial = current.offset;
        await navigate(1, 9);
        expect(current.offset).toBeGreaterThan(initial);
        const stationary = await hover(45);
        expect(stationary.hit).not.toBe(find("row-1")!.tag);
        expect(stationary.events).toContainEqual(
          expect.objectContaining({ tag: find("row-1")!.tag, type: "topPointerLeave" }),
        );
        if (family !== "combobox") {
          expect(stationary.events).toContainEqual(
            expect.objectContaining({ tag: stationary.hit, type: "topPointerEnter" }),
          );
        }
        expect(stationary.events.some(({ type }) => type === "topPointerMove")).toBe(false);
        expect(highlight()).toEqual([9]);
        visible(9);
        const hit = items.findIndex((_, index) => stationary.hit === find(`row-${index}`)!.tag);
        expect(hit).toBeGreaterThanOrEqual(0);
        expect(hit).not.toBe(9);
        await hover(46, hit);
      } else if (name.startsWith("space-") && name !== "space-canceled-release") {
        const unrelated = name === "space-unrelated";
        await open(unrelated ? undefined : "ArrowDown");
        const target = find(
          unrelated ? "unrelated-button" : name === "space-disabled" ? "row-1" : "row-0",
        )!.tag;
        await request({ name: "focus", tag: target });
        const { release, activationCount } = await menuSpace(target);
        if (unrelated) {
          expect(release).toEqual([
            { tag: target, type: "topKeyUp", payload: expect.objectContaining({ key: " " }) },
            { tag: target, type: "topClick", payload: {} },
          ]);
          expect(activationCount).toBe(0);
          expect(activations).toEqual(["unrelated"]);
          expect(isOpen()).toBe(true);
        } else {
          const closes = name === "space-activation";
          expect(release).toEqual([
            {
              tag: closes ? expect.any(Number) : target,
              type: "topKeyUp",
              payload: expect.objectContaining({ key: " " }),
            },
          ]);
          const expected = name === "space-key-veto" || name === "space-disabled" ? [] : ["Item 0"];
          expect(activationCount).toBe(expected.length);
          expect(activations).toEqual(expected);
          expect(isOpen()).toBe(!closes);
        }
      } else {
        await open("ArrowDown");
        const openingHighlight = highlight();
        expect(openingHighlight).toHaveLength(1);
        if (name === "minimal") {
          expect(openingHighlight).toEqual([0]);
          await navigate(0, 8);
          visible(8);
          expect(current.offset).toBe(170);
          const offset = current.offset;
          const count = popupCommands.length;
          await navigate(8, 7);
          expect(current.offset).toBe(offset);
          expect(popupCommands.length).toBe(count);
          await navigate(7, 9);
          visible(9);
          expect(current.offset - offset).toBeGreaterThan(0);
          expect(current.offset - offset).toBeLessThanOrEqual(31);
          expect(current.offset).toBe(200);
          const lowerOffset = current.offset;
          await navigate(9, 2);
          visible(2);
          expect(current.offset).toBeLessThan(lowerOffset);
          expect(current.offset).toBe(60);
        } else if (name === "end-home") {
          await press("End");
          visible(11);
          expect(current.offset).toBe(260);
          await press("Home");
          visible(0);
          expect(current.offset).toBe(0);
        } else if (family === "menu") {
          for (const key of "Item") await press(key);
          const match = (openingHighlight[0]! + 1) % items.length;
          expect(highlight()).toEqual([match]);
          const target = find(`row-${match}`)!.tag;
          const { release, blurred } = await menuSpace(target, name === "space-canceled-release");
          await press("9");
          expect(highlight()).toEqual([9]);
          visible(9);
          expect(current.offset).toBe(200);
          expect(current.focus).toBe(find("row-9")!.tag);
          expect(release).toEqual([
            { tag: target, type: "topKeyUp", payload: expect.objectContaining({ key: " " }) },
          ]);
          expect(blurred).toBe(false);
          expect(activations).toEqual([]);
          expect(isOpen()).toBe(true);
        } else {
          for (const key of "Item 9") await press(key);
          expect(highlight()).toEqual([9]);
          visible(9);
          expect(current.offset).toBe(200);
        }
      }
      const viewport = find("scroller")?.tag;
      for (const command of popupCommands) {
        expect(command.tag).toBe(viewport);
        expect(command.args).toEqual([0, expect.any(Number), false]);
        expect(command.args[1]).toBeGreaterThanOrEqual(0);
        expect(command.args[1]).toBeLessThanOrEqual(260);
      }
    } finally {
      write(id + "-summary", { trace, popupCommands, activations });
      write(`${id}-${step}-request`, { action: { name: "done" } });
    }
  },
);
