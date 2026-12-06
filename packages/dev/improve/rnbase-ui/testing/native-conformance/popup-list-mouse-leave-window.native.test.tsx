import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  type PopupWindowNode,
} from "#popup-window-fabric";

type Rect = [number, number, number, number];
type NativeEvent = { tag: number; type: string; payload: Record<string, unknown> };
type Reading = {
  bounds: Record<number, Rect>;
  identities: Record<number, { testID: string; nativeID?: string; focused: boolean }>;
  events: NativeEvent[];
  focus: number;
  hit: number;
  keyFocus: number;
  input: { x?: number; y?: number; rootWidth?: number; action?: number };
  hoverIntercept: number[];
};
let bounds: Reading["bounds"] = {};
const fabric = createPopupWindowHarness({
  getBoundingClientRect: (node) => bounds[node.tag] ?? [0, 0, 0, 0],
});
const { View, Text, Pressable } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");

const items = Array.from({ length: 12 }, (_, index) => `Item ${index}`);
const list = { height: 100, padding: 0 };
const style = ({ highlighted }: { highlighted: boolean }) => ({
  height: 30,
  borderBottomWidth: highlighted ? 2 : 0,
});
const families = ["menu", "select", "combobox"] as const;
type Family = (typeof families)[number];
const surface = 1;

function Fixture({
  family,
  activate,
  select,
  nestedRef,
  disconnectedRef,
  afterRef,
  defaultOpen,
}: {
  family: Family;
  activate: (name: string) => void;
  select: (name: string | null) => void;
  nestedRef?: React.Ref<React.ComponentRef<typeof View>>;
  disconnectedRef?: React.Ref<React.ComponentRef<typeof View>>;
  afterRef?: React.Ref<React.ComponentRef<typeof View>>;
  defaultOpen?: boolean;
}) {
  function child(item: string) {
    return (
      <View
        testID={item === items[2] ? "nested" : undefined}
        ref={item === items[2] ? nestedRef : undefined}
      >
        {item === items[2] && disconnectedRef && (
          <View testID="to-disconnect" ref={disconnectedRef} />
        )}
        <Text>{item}</Text>
      </View>
    );
  }
  const content = {
    menu: (
      <Menu.Root defaultOpen={defaultOpen}>
        <Menu.Trigger testID="trigger">Open menu</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup testID="popup">
              <Menu.List testID="scroller" style={list}>
                {items.map((item, index) => (
                  <Menu.Item
                    key={item}
                    label={item}
                    testID={`row-${index}`}
                    style={style}
                    onClick={() => activate(item)}
                  >
                    {child(item)}
                  </Menu.Item>
                ))}
              </Menu.List>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    ),
    select: (
      <Select.Root<string> defaultOpen={defaultOpen} onValueChange={select}>
        <Select.Trigger testID="trigger">
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner alignItemWithTrigger={false}>
            <Select.Popup testID="popup">
              <Select.List testID="scroller" style={list}>
                {items.map((item, index) => (
                  <Select.Item
                    key={item}
                    value={item}
                    testID={`row-${index}`}
                    style={style}
                    onClick={() => activate(item)}
                  >
                    {index === 2 ? (
                      <View testID="nested" ref={nestedRef}>
                        {disconnectedRef && <View testID="to-disconnect" ref={disconnectedRef} />}
                        <Select.ItemText>{item}</Select.ItemText>
                      </View>
                    ) : (
                      <Select.ItemText>{item}</Select.ItemText>
                    )}
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    ),
    combobox: (
      <Combobox.Root defaultOpen={defaultOpen} items={items} onValueChange={select}>
        <Combobox.Input testID="trigger" />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup testID="popup">
              <Combobox.List testID="scroller" style={list}>
                {(item: string) => (
                  <Combobox.Item
                    key={item}
                    value={item}
                    testID={`row-${items.indexOf(item)}`}
                    style={style}
                    onClick={() => activate(item)}
                  >
                    {child(item)}
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    ),
  }[family];
  return (
    <View testID="surface">
      <PortalHost>
        <Pressable testID="before" onPress={() => activate("before")}>
          <Text>Before</Text>
        </Pressable>
        {content}
      </PortalHost>
      <Pressable ref={afterRef} testID="after" onPress={() => activate("after")}>
        <Text>After</Text>
      </Pressable>
    </View>
  );
}

const exchange = process.env.RNBASE_POPUP_MOUSE_LEAVE_EXCHANGE!;
const poll = setTimeout;
const find = (id: string) => fabric.find(surface, id)!;
const highlight = () =>
  items.flatMap((_, index) =>
    find(`row-${index}`)?.props?.borderBottomWidth === 2 ? [index] : [],
  );
const isOpen = () => find("trigger").props?.accessibilityState?.expanded === true;
function activeDescendant() {
  const handle = find("trigger").handle as {
    stateNode: { canonical: { currentProps: { "aria-activedescendant"?: string } } };
  };
  return handle.stateNode.canonical.currentProps["aria-activedescendant"];
}

function write(name: string, value: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}
async function read(name: string): Promise<Reading> {
  const path = join(exchange, name + ".json");
  const deadline = Date.now() + 90_000;
  while (!existsSync(path) && Date.now() < deadline) {
    await new Promise((resolve) => poll(resolve, 8));
  }
  return JSON.parse(readFileSync(path, "utf8"));
}

type Tree = ReturnType<typeof projectPopupWindow>;
function addListProps(tree: Tree, nodes: Map<number, PopupWindowNode>) {
  const props = nodes.get(tree.tag)!.props as Record<string, unknown> | undefined;
  // This harness loads the AAR classes and resource IDs without Android string resources.
  delete tree.props.accessibilityRole;
  delete tree.props.role;
  for (const key of [
    "height",
    "scrollsChildToFocus",
    "submitBehavior",
    "returnKeyType",
    "multiline",
  ]) {
    if (props?.[key] !== undefined) tree.props[key] = props[key];
  }
  tree.children.forEach((child) => addListProps(child, nodes));
}

const scenarioFilter = new RegExp(process.env.RNBASE_POPUP_MOUSE_LEAVE_FILTER ?? ".");
const cases = families
  .flatMap((family) =>
    (["outside", "nested", "exit", "enter-control"] as const).map((transition) => ({
      family,
      transition,
      id: `${family}-${transition}`,
    })),
  )
  .filter(({ id }) => scenarioFilter.test(id));

beforeAll(() =>
  write(
    "leave-scenarios",
    cases.map(({ id }) => id),
  ),
);
beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] });
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  fabric.dispatchCommand.mockClear();
  bounds = {};
  jest.useRealTimers();
});

type Action = { name: string; x?: number; y?: number };
async function replay({ id, family, transition }: (typeof cases)[number]) {
  const activations: string[] = [];
  const selections: (string | null)[] = [];
  let step = 0;
  let reading!: Reading;
  const trace: {
    [key: string]: unknown;
    commands: { tag: number; name: string; args: unknown[] }[];
    reading: Reading;
  }[] = [];
  await React.act(async () =>
    fabric.renderer.render(
      <Fixture
        family={family}
        activate={(item) => activations.push(item)}
        select={(item) => selections.push(item)}
      />,
      surface,
      null,
      true,
    ),
  );

  async function request(action: Action) {
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface"), nodes);
    addListProps(tree, nodes);
    const commands = fabric.dispatchCommand.mock.calls
      .filter(([, name]) =>
        ["focus", "blur", "focusMenuTarget", "focusTarget", "focusPopupView"].includes(name),
      )
      .map(([node, name, args]) => ({ tag: node.tag, name, args }));
    fabric.dispatchCommand.mockClear();
    const prefix = `${id}-${step++}`;
    write(prefix + "-request", { action, tree, commands });
    reading = await read(prefix + "-result");
    bounds = reading.bounds;
    const deliveries = [];
    for (const { tag, type, payload } of reading.events) {
      const target = nodes.get(tag);
      if (!target) continue;
      await fabric.dispatchNode(target, type, payload);
      deliveries.push({
        tag,
        type,
        highlighted: highlight(),
        activeDescendant: activeDescendant() ?? null,
      });
    }
    trace.push({
      action,
      commands,
      reading,
      deliveries,
      highlighted: highlight(),
      open: isOpen(),
      activeDescendant: activeDescendant() ?? null,
      activations: [...activations],
      selections: [...selections],
    });
    return { reading, deliveries };
  }

  async function settle() {
    for (let index = 0; index < 3; index++) {
      await React.act(async () => jest.advanceTimersByTime(17));
      await request({ name: "settle" });
    }
  }

  function point(name: string, action = "hover") {
    const [x, y, width, height] = bounds[find(name).tag]!;
    expect(width).toBeGreaterThan(0);
    expect(height).toBeGreaterThan(0);
    return { name: action, x: x + Math.floor(width / 2), y: y + Math.floor(height / 2) };
  }

  function focusOnItem(index: number) {
    const item = reading.identities[find(`row-${index}`).tag]!;
    const expected = find(family === "combobox" ? "trigger" : `row-${index}`);
    expect(reading.focus).toBe(expected.tag);
    expect(reading.identities[expected.tag]).toMatchObject({
      testID: expected.props!.testID,
      focused: true,
    });
    expect(highlight()).toEqual([index]);
    if (family === "combobox") {
      expect(item.nativeID).toEqual(expect.any(String));
      expect(activeDescendant()).toBe(item.nativeID);
    }
  }

  async function pressEnter() {
    const before = reading.focus;
    const down = await request({ name: "enter-down" });
    expect(down.reading.keyFocus).toBe(before);
    await request({ name: "enter-up" });
    await settle();
  }

  try {
    await request({ name: "settle" });
    expect((await request(point("trigger", "down"))).reading.hit).toBe(find("trigger").tag);
    await request(point("trigger", "up"));
    await settle();
    expect(isOpen()).toBe(true);
    const hover = await request(point("row-1"));
    expect(hover.reading.hit).toBe(find("row-1").tag);
    await settle();
    focusOnItem(1);

    if (transition === "enter-control") {
      await pressEnter();
      expect(activations).toEqual([items[1]]);
      expect(selections).toEqual(family === "menu" ? [] : [items[1]]);
      expect(isOpen()).toBe(false);
      return;
    }

    const previous = find("row-1").tag;
    const destination = transition === "nested" ? "nested" : "after";
    const action =
      transition === "exit" ? { name: "exit", y: point("row-1").y } : point(destination);
    const moved = await request(action);
    expect(moved.reading.hoverIntercept).toContain(transition === "exit" ? 10 : 7);
    const leave = moved.reading.events.find(
      ({ tag, type }) => tag === previous && type === "topPointerLeave",
    )!;
    expect(leave.payload).toMatchObject({
      pointerType: "mouse",
      target: previous,
      button: -1,
      buttons: 0,
      pointerId: expect.any(Number),
      timestamp: expect.any(Number),
      clientX: moved.reading.input.x,
      clientY: moved.reading.input.y,
    });
    expect(leave.payload).not.toHaveProperty("relatedTarget");
    expect(leave.payload).not.toHaveProperty("timeStamp");
    if (transition === "nested") {
      const child = find("nested");
      expect(child.tag).not.toBe(find("row-2").tag);
      expect(moved.reading.hit).toBe(child.tag);
      expect(moved.reading.events).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            tag: child.tag,
            type: "topPointerMove",
            payload: expect.objectContaining({
              target: child.tag,
              pointerId: leave.payload.pointerId,
              timestamp: leave.payload.timestamp,
            }),
          }),
        ]),
      );
      await settle();
      focusOnItem(2);
      expect(
        moved.deliveries.find(({ tag, type }) => tag === previous && type === "topPointerLeave")
          ?.highlighted,
      ).toEqual([1]);
      const settled = trace.slice(-3);
      const focusEvents = settled.flatMap(({ reading: result }) =>
        result.events.filter(({ type }) => type === "topFocus").map(({ tag }) => tag),
      );
      expect(focusEvents).toEqual(family === "combobox" ? [] : [find("row-2").tag]);
      // Commands from the transition through its settled focus must go straight to the item.
      expect(
        settled
          .flatMap(({ commands }) => commands)
          .filter(
            ({ tag, name, args }) =>
              (name === "focus" && tag === find("popup").tag) ||
              ((name === "focusPopupView" || name === "focusMenuTarget") &&
                [find("popup").tag, find("scroller").tag].includes(args[0] as number)),
          ),
      ).toEqual([]);
    } else {
      if (transition === "outside") {
        expect(moved.reading.hit).toBe(find(destination).tag);
      } else {
        expect(moved.reading.hit).toBe(-1);
        expect(moved.reading.input.x).toBeGreaterThan(moved.reading.input.rootWidth!);
      }
      await settle();
      expect(highlight()).toEqual([]);
      if (family === "combobox") expect(activeDescendant()).toBeUndefined();
      const owner = reading.identities[reading.focus];
      expect(owner.focused).toBe(true);
      expect(family === "combobox" ? ["trigger"] : ["popup", "scroller"]).toContain(owner.testID);
      expect(isOpen()).toBe(true);
      await pressEnter();
      expect(activations).toEqual([]);
      expect(selections).toEqual([]);
    }
  } finally {
    write(`${id}-${step}-request`, { action: { name: "done" } });
    write(`${id}-trace`, trace);
  }
}

if (cases.length) test.each(cases)("mounted Android popup mouse: $id", replay, 180_000);

async function explicitTargets(family: Family) {
  const nested = React.createRef<React.ComponentRef<typeof View>>();
  const removed = React.createRef<React.ComponentRef<typeof View>>();
  const after = React.createRef<React.ComponentRef<typeof View>>();
  const activate = jest.fn();
  const select = jest.fn();
  const mount = (includeRemoved: boolean) =>
    React.act(async () =>
      fabric.renderer.render(
        <Fixture
          defaultOpen
          family={family}
          activate={activate}
          select={select}
          nestedRef={nested}
          disconnectedRef={includeRemoved ? removed : undefined}
          afterRef={after}
        />,
        surface,
        null,
        true,
      ),
    );
  await mount(true);
  const mouse = { pointerType: "mouse", pointerId: 0, buttons: 0 };
  await React.act(async () => {
    jest.advanceTimersByTime(51);
  });
  expect(isOpen()).toBe(true);
  const disconnected = removed.current!;
  expect(nested.current?.contains(disconnected)).toBe(true);
  await mount(false);
  expect(removed.current).toBeNull();
  expect(disconnected.isConnected).toBe(false);
  expect(nested.current?.isConnected).toBe(true);
  expect(after.current?.isConnected).toBe(true);

  const observations = [];
  try {
    for (const [label, target, expected] of [
      ["connected child", nested.current, [1]],
      ["outside host", after.current, []],
      ["explicit null", null, []],
      ["disconnected child", disconnected, []],
    ] as const) {
      await fabric.dispatch(surface, "row-1", "topPointerMove", mouse);
      expect(highlight()).toEqual([1]);
      // This field is supplied only to JS Fabric. The Android exchange never adds it.
      await fabric.dispatch(surface, "row-1", "topPointerLeave", {
        ...mouse,
        relatedTarget: target,
      });
      await React.act(async () => {
        jest.advanceTimersByTime(51);
      });
      const observed = { target: label, highlighted: highlight() };
      observations.push(observed);
      expect(observed).toEqual({ target: label, highlighted: expected });
    }
  } finally {
    write(`${family}-related-target-trace`, observations);
  }
  expect(activate).not.toHaveBeenCalled();
  expect(select).not.toHaveBeenCalled();
}

const explicitFamilies = families.filter((family) =>
  scenarioFilter.test(`${family}-related-target`),
);
if (explicitFamilies.length) {
  test.each(explicitFamilies)("JS Fabric explicit destination controls: %s", explicitTargets);
}
