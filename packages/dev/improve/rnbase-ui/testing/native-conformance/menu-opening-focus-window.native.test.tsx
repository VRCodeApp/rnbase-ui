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
  return new Proxy(native, {
    get(target, prop, receiver) {
      if (prop === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (key: string) =>
            key === scope || native.UIManager.hasViewManagerConfig(key),
          getViewManagerConfig: (key: string) =>
            key === scope
              ? { NativeProps: nativeProps }
              : native.UIManager.getViewManagerConfig(key),
        };
      }
      if (prop === "requireNativeComponent") {
        return (key: string) => (key === scope ? Scope : native.requireNativeComponent(key));
      }
      return Reflect.get(target, prop, receiver);
    },
  });
});

const fabric = createFabricHarness({
  viewFocus: true,
  imperativeEvents: true,
  getBoundingClientRect: ({ props }) =>
    props?.testID === "menu-positioner" ? [24, 88, 200, 240] : [24, 40, 200, 48],
});
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { Text, View } = require("react-native") as typeof import("react-native");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const surface = 1;
const view = (id: string) => fabric.find(surface, id)!;
type Host = ReturnType<typeof view>;
const rows = ["item-1", "item-2", "item-3", "submenu-trigger", "item-5"];
const triggerModes = [{ name: "contained triggers" }, { name: "detached triggers" }] as const;
type TriggerMode = (typeof triggerModes)[number]["name"];
type NativeEvent = { type: string; tag: number; payload: { key?: string; focusedTag?: number } };
type Receipt = {
  setup: NativeEvent[];
  down: NativeEvent[];
  up: NativeEvent[];
  focus: NativeEvent[];
  initialFocus: number;
  heldFocus: number;
  focused: number;
  keyboardFocusables: number[];
  itemDown?: NativeEvent[];
  itemUp?: NativeEvent[];
  withoutFocusCommand: number;
  scope: number;
  rows: number[];
};
const exchange = process.env.RNBASE_MENU_OPENING_EXCHANGE;
const capture = process.env.RNBASE_MENU_OPENING_CAPTURE === "1";
const highlightStyle = ({ highlighted }: { highlighted: boolean }) => ({
  borderBottomWidth: highlighted ? 2 : 0,
});

function MenuContents({
  detached,
  onOpenChange,
  onItemClick,
  trigger,
}: {
  detached: boolean;
  onOpenChange: React.ComponentProps<typeof Menu.Root>["onOpenChange"];
  onItemClick: React.ComponentProps<typeof Menu.Item>["onClick"];
  trigger: React.RefObject<React.ComponentRef<typeof View> | null>;
}) {
  const [handle] = React.useState(() => new Menu.Handle());
  const toggle = (
    <Menu.Trigger handle={detached ? handle : undefined} ref={trigger} testID="trigger">
      <Text>Toggle</Text>
    </Menu.Trigger>
  );
  return (
    <>
      <Menu.Root handle={detached ? handle : undefined} onOpenChange={onOpenChange}>
        {!detached && toggle}
        <Menu.Portal>
          <Menu.Positioner testID="menu-positioner">
            <Menu.Popup testID="menu">
              <Menu.Item onClick={onItemClick} style={highlightStyle} testID="item-1">
                <Text>Item 1</Text>
              </Menu.Item>
              <Menu.Item style={highlightStyle} testID="item-2">
                <Text>Item 2</Text>
              </Menu.Item>
              <Menu.Item style={highlightStyle} testID="item-3" disabled>
                <Text>Item 3</Text>
              </Menu.Item>
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger style={highlightStyle} testID="submenu-trigger">
                  <Text>Item 4</Text>
                </Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup>
                      <Menu.Item>
                        <Text>Item 4.1</Text>
                      </Menu.Item>
                      <Menu.Item>
                        <Text>Item 4.2</Text>
                      </Menu.Item>
                      <Menu.SubmenuRoot>
                        <Menu.SubmenuTrigger>
                          <Text>Item 4.3</Text>
                        </Menu.SubmenuTrigger>
                        <Menu.Portal>
                          <Menu.Positioner>
                            <Menu.Popup>
                              <Menu.Item>
                                <Text>Item 4.3.1</Text>
                              </Menu.Item>
                              <Menu.Item>
                                <Text>Item 4.3.2</Text>
                              </Menu.Item>
                            </Menu.Popup>
                          </Menu.Positioner>
                        </Menu.Portal>
                      </Menu.SubmenuRoot>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>
              <Menu.Item style={highlightStyle} testID="item-5">
                <Text>Item 5</Text>
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      {detached && toggle}
    </>
  );
}

type Projection = {
  tag: number;
  name: string;
  props: Record<string, unknown>;
  children: Projection[];
};
const projectedProps = [
  "testID",
  "role",
  "accessible",
  "focusable",
  "accessibilityState",
  "importantForAccessibility",
  "keyBindings",
  "menuBindings",
  "menuTrigger",
  "inputTag",
  "menuTabAnchor",
];

function project(host: Host): Projection {
  const props = Object.fromEntries(
    Object.entries(host.props ?? {}).filter(([key]) => projectedProps.includes(key)),
  );
  return {
    tag: host.tag,
    name: host.name,
    props,
    children: host.children
      .filter(({ name }) => name === "RCTView" || name === "RnbaseHardwareKeyScope")
      .map(project),
  };
}

function commands() {
  return fabric.dispatchCommand.mock.calls
    .filter(([, name]) => name === "focusMenuTarget" || name === "focus")
    .map(([node, name, args]) => ({ tag: node.tag, name, args }));
}

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.dispatchCommand.mockClear();
  fabric.reset();
});

async function checkOpening(
  mode: TriggerMode,
  key: "Enter" | "ArrowDown" | "ArrowUp",
  end: "item-1" | "item-5",
  activate = false,
) {
  const onOpenChange = jest.fn();
  const onItemClick = jest.fn();
  const trigger = React.createRef<React.ComponentRef<typeof View>>();
  await React.act(async () =>
    fabric.renderer.render(
      <View testID="surface">
        <PortalHost>
          <MenuContents
            detached={mode === "detached triggers"}
            onOpenChange={onOpenChange}
            onItemClick={onItemClick}
            trigger={trigger}
          />
        </PortalHost>
      </View>,
      surface,
      null,
      true,
    ),
  );
  const id = `${mode.split(" ")[0]}-${activate ? "item-" : ""}${key}`;
  const triggerTag = view("trigger").tag;
  await React.act(async () => trigger.current!.focus());
  const [startCommand] = commands();
  expect(startCommand).toEqual({
    tag: expect.any(Number),
    name: "focusMenuTarget",
    args: [triggerTag],
  });
  const before = project(view("surface"));
  const triggerScope = view("surface")
    .children.flatMap(function scopes(host): Host[] {
      return host.name === "RnbaseHardwareKeyScope" ? [host] : host.children.flatMap(scopes);
    })
    .find(({ tag }) => tag === startCommand!.tag)!;
  expect(triggerScope.props).toMatchObject({
    inputTag: triggerTag,
    menuTrigger: true,
    keyBindings: ["ArrowUp", "ArrowDown"],
  });
  const receipt: Receipt | undefined = capture
    ? undefined
    : exchange
      ? JSON.parse(readFileSync(join(exchange, `${id}-opening.json`), "utf8"))
      : JSON.parse(
          readFileSync(join(__dirname, "android-focus-scope", "menu-opening-focus.json"), "utf8"),
        )[id];
  if (receipt) {
    expect(receipt.setup.at(-1)).toMatchObject({
      type: "topFocus",
      tag: receipt.initialFocus,
    });
    expect(receipt.heldFocus).toBe(receipt.initialFocus);
  }
  await fabric.dispatch(surface, "trigger", "topFocus", {
    ...receipt?.setup.at(-1)?.payload,
    target: triggerTag,
  });
  fabric.dispatchCommand.mockClear();
  const press = {
    type: "topHardwareKey",
    tag: triggerScope.tag,
    payload: { key, focusedTag: triggerTag },
  };
  const click = { type: "topClick", tag: triggerTag, payload: {} };
  const down = key === "Enter" ? [] : [press];
  const up = key === "Enter" ? [click] : [];
  if (receipt) {
    expect(receipt.down).toMatchObject(
      key === "Enter"
        ? []
        : [
            {
              type: "topHardwareKey",
              tag: receipt.scope,
              payload: { key, focusedTag: receipt.initialFocus },
            },
          ],
    );
    expect(receipt.up).toMatchObject(
      key === "Enter" ? [{ type: "topClick", tag: receipt.initialFocus }] : [],
    );
  }
  expect(view("menu")).toBeUndefined();
  for (const [phase, events] of [
    ["down", receipt?.down ?? down],
    ["up", receipt?.up ?? up],
  ] as const) {
    for (const event of events) {
      await fabric.dispatchNode(
        event.type === "topClick" ? view("trigger") : triggerScope,
        event.type,
        event.type === "topClick"
          ? { ...event.payload, target: triggerTag }
          : { ...event.payload, target: triggerScope.tag, focusedTag: triggerTag },
      );
    }
    expect(Boolean(view("menu"))).toEqual(key !== "Enter" || phase === "up");
  }
  const positioner = view("menu-positioner");
  await fabric.dispatchNode(positioner, "topLayout", {
    layout: { x: 24, y: 88, width: 200, height: 240 },
  });
  await React.act(async () => {});
  expect(onOpenChange).toHaveBeenCalledTimes(1);
  const target = view(end);
  const props = (node: Host) => node.props as Record<string, unknown>;
  expect(props(view("menu")).role).toBe("menu");
  expect(rows.filter((item) => props(view(item)).borderBottomWidth === 2)).toEqual([end]);
  const focus = commands();
  expect(focus.filter(({ args }) => args[0] === target.tag)).toHaveLength(1);
  expect(focus.at(-1)?.args).toEqual([target.tag]);
  const plan = {
    key,
    rows: rows.map((item) => view(item).tag),
    target: target.tag,
    before,
    after: project(view("surface")),
    startCommand,
    focus,
  };
  if (receipt) {
    const recordedTarget = receipt.rows[rows.indexOf(end)];
    expect(receipt.focused).toBe(recordedTarget);
    expect(receipt.withoutFocusCommand).toBe(receipt.initialFocus);
    expect(receipt.keyboardFocusables).toEqual(receipt.rows.filter((_, index) => index !== 2));
    const [blur, focused] = receipt.focus;
    expect(blur).toMatchObject({ type: "topBlur", tag: receipt.initialFocus });
    expect(focused).toMatchObject({ type: "topFocus", tag: recordedTarget });
    await fabric.dispatch(surface, "trigger", blur!.type, {
      ...blur!.payload,
      target: triggerTag,
    });
    await fabric.dispatch(surface, end, focused!.type, {
      ...focused!.payload,
      target: target.tag,
    });
    expect(rows.filter((item) => props(view(item)).borderBottomWidth === 2)).toEqual([end]);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    if (activate) {
      expect(receipt.itemDown).toEqual([]);
      expect(receipt.itemUp).toEqual([{ type: "topClick", tag: recordedTarget, payload: {} }]);
      expect(onItemClick).not.toHaveBeenCalled();
      await fabric.dispatchNode(target, "topClick", receipt.itemUp![0]!.payload);
      expect(onItemClick).toHaveBeenCalledTimes(1);
      expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true, false]);
      const details = onOpenChange.mock.lastCall![1];
      expect(details.reason).toBe("item-press");
      expect(details.event).toBe(onItemClick.mock.calls[0]![0].nativeEvent);
      expect(details.event.target).toBe(target.tag);
      expect(view("menu")).toBeUndefined();
    }
  }
  if (exchange) {
    const planFile = join(exchange, `${id}-plan.json`);
    if (capture) writeFileSync(planFile, JSON.stringify(plan));
    else expect(JSON.stringify(plan)).toBe(readFileSync(planFile, "utf8"));
  }
}

describe("<Menu.Root />", () => {
  describe.each(triggerModes)("when using $name", ({ name }) => {
    describe("focus management", () => {
      it("focuses the first item after the menu is opened by keyboard", () =>
        checkOpening(name, "Enter", "item-1"));
      it("focuses the first item when down arrow key opens the menu", () =>
        checkOpening(name, "ArrowDown", "item-1"));
      it("focuses the last item when up arrow key opens the menu", () =>
        checkOpening(name, "ArrowUp", "item-5"));
    });
    describe("keyboard navigation", () => {
      it("closes after the focused item receives Enter", () =>
        checkOpening(name, "Enter", "item-1", true));
    });
  });
});
