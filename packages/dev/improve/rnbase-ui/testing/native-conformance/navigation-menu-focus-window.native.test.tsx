import * as React from "react";
import type { NavigationMenu as NavigationMenuTypes } from "@rnbase-ui/react/navigation-menu";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.setTimeout(180_000);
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
  const attributes = {
    RnbaseDisabledFocusRegistration: { targetTag: "number", targetDisabled: "boolean" },
    RnbaseHardwareKeyScope: {
      inputTag: "number",
      buttonActivation: "boolean",
      keyBindings: "Array",
      menuBindings: "Array",
      menuTrigger: "boolean",
      navigationMenuTabBindings: "Array",
      navigationMenuTrigger: "boolean",
      popupViewFocus: "boolean",
    },
  };
  const managers = Object.fromEntries(
    Object.entries(attributes).map(([name, props]) => [
      name,
      registry.get(name, () => ({
        uiViewClassName: name,
        directEventTypes: { topHardwareKey: { registrationName: "onHardwareKey" } },
        validAttributes: Object.fromEntries(Object.keys(props).map((key) => [key, true])),
      })),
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

let anchor: [number, number, number, number] = [0, 48, 240, 48];
const defaultFlags = process.env.RNBASE_NAVIGATION_DEFAULT_FLAGS === "1";
const fabric = createFabricHarness({
  viewFocus: !defaultFlags,
  imperativeEvents: !defaultFlags,
  getBoundingClientRect: ({ props }) =>
    props?.testID?.startsWith("trigger") ? anchor : [0, 144, 240, 96],
});
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { View, Pressable, findNodeHandle, NativeModules } =
  require("react-native") as typeof import("react-native");
const primaryReleases = new Set<string>();
Object.defineProperty(NativeModules, "RnbaseMouseModifiers", {
  configurable: true,
  value: {
    isPrimaryResponderClick: (...identity: number[]) => primaryReleases.has(identity.join(":")),
  },
});
const { NavigationMenu } =
  require("@rnbase-ui/react/navigation-menu") as typeof import("@rnbase-ui/react/navigation-menu");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { DirectionProvider } =
  require("@rnbase-ui/react/direction-provider") as typeof import("@rnbase-ui/react/direction-provider");

const cases = [
  "list-29",
  "control-page-stop",
  "list-77",
  "root-1492",
  "root-1520",
  "root-1545",
  "root-1567",
  "root-1725",
  "control-switch-real-leave",
  "root-2031",
  "root-2184",
  "root-2367",
  "root-2411",
  "root-2436",
  "root-2504",
  "root-2534",
  "root-3295",
  "root-3329",
  "root-4216",
  "root-4234",
  "root-4265",
  "trigger-167",
  "trigger-200-ArrowDown",
  "trigger-200-Enter",
  "trigger-200-Space",
  "control-ltr",
  "control-geometric",
  "control-no-outside-dismiss",
  "control-finger-open",
  "control-keyboard-escape",
  "control-keyboard-switch",
  "control-opening-veto",
  "control-tab-veto",
  "control-tab-retained-panels",
];
type Id = (typeof cases)[number];
type PublicHost = React.ComponentRef<typeof View>;
const isMouseSwitch = (id: Id) => id === "root-1725" || id === "control-switch-real-leave";

function observations() {
  return {
    refs: new Map<string, PublicHost>(),
    values: jest.fn<void, [unknown, NavigationMenuTypes.Root.ChangeEventDetails]>(),
    nestedValues: jest.fn<void, [unknown, NavigationMenuTypes.Root.ChangeEventDetails]>(),
    complete: jest.fn<void, [boolean]>(),
    parentKey: jest.fn<void, [string]>(),
    triggerKey: jest.fn<void, [string]>(),
    outside: jest.fn(),
    actions: React.createRef<NavigationMenuTypes.Root.Actions>(),
  };
}
type Observations = ReturnType<typeof observations>;

function hostProps(calls: Observations, testID: string) {
  return {
    testID,
    ref: (view: unknown) => {
      if (view) calls.refs.set(testID, view as PublicHost);
      else calls.refs.delete(testID);
    },
  };
}

function Inline({ calls, level, deep }: { calls: Observations; level: number; deep: boolean }) {
  return (
    <NavigationMenu.Root defaultValue="first">
      <NavigationMenu.List>
        {["first", "second"].map((value, index) => (
          <NavigationMenu.Item key={value} value={value}>
            <NavigationMenu.Trigger {...hostProps(calls, "level" + level + "-trigger-" + index)}>
              Nested trigger {index + 1}
            </NavigationMenu.Trigger>
            <NavigationMenu.Content testID={"level" + level + "-content-" + index}>
              <NavigationMenu.Link
                href="#nested"
                {...hostProps(calls, "level" + level + "-link-" + index)}
              >
                Nested link {index + 1}
              </NavigationMenu.Link>
              {index === 0 && level === 2 && deep && (
                <Inline calls={calls} level={3} deep={false} />
              )}
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        ))}
      </NavigationMenu.List>
      <NavigationMenu.Viewport />
    </NavigationMenu.Root>
  );
}

const topLevelTabs = new Set([
  "root-2367",
  "root-2411",
  "root-2504",
  "root-2534",
  "control-tab-retained-panels",
]);
const inlineTabs = new Set(["root-4216", "root-4234", "root-4265"]);
const retainedTabs = "control-tab-retained-panels";

const nestedBoundaryItems = [
  { value: "1", label: "Engineering Leads", links: ["releases"] },
  { value: "2", label: "Startups", links: ["quick-start", "menu", "last-link"] },
];
const nestedFlowItems = [
  { value: "developers", label: "Developers", links: ["get-started", "composition"] },
  { value: "design-systems", label: "Design Systems", links: ["styling", "accessibility"] },
  { value: "engineering-leads", label: "Engineering Leads", links: ["releases"] },
];

function InlineTabs({ calls, boundary }: { calls: Observations; boundary: boolean }) {
  return (
    <NavigationMenu.Root
      defaultValue={boundary ? "2" : "developers"}
      orientation={boundary ? "horizontal" : "vertical"}
      onValueChange={calls.nestedValues}
    >
      <NavigationMenu.List>
        {(boundary ? nestedBoundaryItems : nestedFlowItems).map(({ value, label, links }) => (
          <NavigationMenu.Item key={value} value={value}>
            <NavigationMenu.Trigger {...hostProps(calls, "nested-trigger-" + value)}>
              {label}
            </NavigationMenu.Trigger>
            <NavigationMenu.Content testID={"nested-popup-" + value}>
              {links.map((link) => (
                <NavigationMenu.Link
                  key={link}
                  href={"#" + link}
                  {...hostProps(calls, "nested-" + link)}
                >
                  {link}
                </NavigationMenu.Link>
              ))}
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        ))}
      </NavigationMenu.List>
      <NavigationMenu.Viewport />
    </NavigationMenu.Root>
  );
}

function Fixture({ id, calls, showFirst }: { id: Id; calls: Observations; showFirst: boolean }) {
  const mouseSwitch = isMouseSwitch(id);
  const removal = id === "list-77" || id === "control-geometric";
  const vertical = id === "list-29" || id === "trigger-167" || id === "control-ltr";
  const arbitraryAction = id === "root-2436" || id === "control-tab-veto";
  const single = vertical || id.startsWith("trigger-") || id === "root-2031" || arbitraryAction;
  const nested = id === "root-3295" || id === "root-3329";
  const holdExit = id === "root-2184";
  const items = removal
    ? showFirst
      ? ["first", "middle", "last"]
      : ["middle", "last"]
    : single
      ? ["1"]
      : ["1", "2"];
  const outsideBefore =
    ["root-1492", "root-1520", "root-1545", "root-1567", "root-2031"].includes(id) ||
    topLevelTabs.has(id);
  const outsideAfter =
    (outsideBefore && id !== "root-2367" && id !== "root-2534") ||
    holdExit ||
    arbitraryAction ||
    id === "control-no-outside-dismiss" ||
    id === "control-switch-real-leave";
  // Keep the hover-open timer from racing the mounted mouse-down/up exchange.
  const hoverDelay = id === "root-1545" || mouseSwitch ? undefined : 5000;
  return (
    <PortalHost testID="surface">
      <DirectionProvider direction={id === "trigger-167" ? "rtl" : "ltr"}>
        <View onKeyDown={(event) => calls.parentKey(event.nativeEvent.key)} collapsable={false}>
          {outsideBefore && <Button {...hostProps(calls, "before")}>Before</Button>}
          <NavigationMenu.Root
            orientation={vertical ? "vertical" : "horizontal"}
            defaultValue={holdExit ? "1" : undefined}
            delay={hoverDelay}
            actionsRef={holdExit ? calls.actions : undefined}
            onOpenChangeComplete={calls.complete}
            onValueChange={(value, details) => {
              calls.values(value, details);
              if (holdExit && value === null) details.preventUnmountOnClose();
              if (id === "control-opening-veto" || (id === "control-tab-veto" && value === null)) {
                details.cancel();
              }
            }}
          >
            <NavigationMenu.List
              testID={
                removal || mouseSwitch || id === "control-keyboard-switch"
                  ? "horizontal-list"
                  : "list"
              }
            >
              {items.map((value) => (
                <NavigationMenu.Item key={value} value={mouseSwitch ? "item-" + value : value}>
                  <NavigationMenu.Trigger
                    {...hostProps(calls, "trigger-" + value)}
                    disabled={id === "root-2031"}
                    onKeyDown={
                      id === "control-page-stop"
                        ? (event) => {
                            calls.triggerKey(event.nativeEvent.key);
                            event.stopPropagation();
                          }
                        : undefined
                    }
                  >
                    Item {value}
                  </NavigationMenu.Trigger>
                  {!removal && id !== "list-29" && (
                    <NavigationMenu.Content
                      testID={"content-" + value}
                      keepMounted={id === retainedTabs || undefined}
                    >
                      {arbitraryAction ? (
                        <Pressable {...hostProps(calls, "action")} onPress={() => {}} />
                      ) : inlineTabs.has(id) && value === "1" ? (
                        <InlineTabs calls={calls} boundary={id === "root-4216"} />
                      ) : (
                        <>
                          <NavigationMenu.Link
                            href={mouseSwitch ? "#link-" + (2 * Number(value) - 1) : "#one"}
                            {...hostProps(calls, "link-" + value + "-1")}
                          >
                            Link one
                          </NavigationMenu.Link>
                          {nested && value === "1" ? (
                            <Inline calls={calls} level={2} deep={id === "root-3329"} />
                          ) : (
                            <NavigationMenu.Link
                              href={mouseSwitch ? "#link-" + 2 * Number(value) : "#two"}
                              {...hostProps(calls, "link-" + value + "-2")}
                            >
                              Link two
                            </NavigationMenu.Link>
                          )}
                        </>
                      )}
                    </NavigationMenu.Content>
                  )}
                </NavigationMenu.Item>
              ))}
            </NavigationMenu.List>
            {!removal && id !== "list-29" && (
              <NavigationMenu.Portal>
                <NavigationMenu.Positioner testID="positioner">
                  <NavigationMenu.Popup testID="popup">
                    <NavigationMenu.Viewport />
                  </NavigationMenu.Popup>
                </NavigationMenu.Positioner>
              </NavigationMenu.Portal>
            )}
          </NavigationMenu.Root>
          {outsideAfter && (
            <Button {...hostProps(calls, "outside")} onClick={calls.outside}>
              Outside
            </Button>
          )}
        </View>
      </DirectionProvider>
    </PortalHost>
  );
}

const exchange = process.env.RNBASE_NAVIGATION_FOCUS_EXCHANGE!;
const mutation = process.env.RNBASE_NAVIGATION_FOCUS_MUTATION;
const stockKeys = defaultFlags || process.env.RNBASE_NAVIGATION_STOCK_KEYS === "1";
const selected = cases.filter((id) =>
  new RegExp(process.env.RNBASE_NAVIGATION_FOCUS_FILTER ?? ".").test(id),
);
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
type Node = NonNullable<ReturnType<typeof find>>;
type ProjectedNode = {
  tag: number;
  name: string;
  props: Record<string, unknown>;
  children: ProjectedNode[];
};
type NativeEvent = {
  tag: number;
  type: string;
  primaryResponderClick?: boolean;
  payload: {
    key?: string;
    pointerType?: string;
    targetSurface?: number;
    target?: number;
    identifier?: number;
    timestamp?: number;
  };
};
type AccessibilityReading = {
  identity: number;
  bounds: [number, number, number, number];
  focused: boolean;
  enabled: boolean;
  shown: boolean;
  visibleToUser: boolean;
  expand: boolean;
  collapse: boolean;
};
type Frame = {
  focus: number;
  focusIdentity?: number;
  genericKeys?: boolean;
  imperativeFocus?: boolean;
  imperativeEvents?: boolean;
  pointerEvents?: boolean;
  before: number;
  beforeCommands: number;
  targetEnabled?: boolean;
  targetFocusable?: boolean;
  rejectedCommands: { tag: number; name: string; error: string }[];
  triggerBounds?: [number, number, number, number];
  closeShown: boolean;
  visibleTags: number[];
  focusAncestors: number[];
  events: NativeEvent[];
  accessibility?: Record<number, AccessibilityReading>;
  hit: number;
  keyInput?: {
    action: number;
    keyCode: number;
    source: number;
    downTime: number;
    metaState: number;
    canceled: boolean;
  };
  observedHosts?: Record<number, { identity: number; attached: boolean; shown: boolean }>;
  mouseInput: {
    action: string;
    x: number;
    y: number;
    deviceId: number;
    pointerId: number;
    source: number;
    downTime: number;
    buttons: number;
  }[];
};

const hosts = new Set(["RCTView", "RnbaseHardwareKeyScope", "RnbaseDisabledFocusRegistration"]);
const properties = new Set([
  "testID",
  "nativeID",
  "focusable",
  "accessible",
  "accessibilityRole",
  "role",
  "accessibilityState",
  "importantForAccessibility",
  "display",
  "pointerEvents",
  "targetTag",
  "targetDisabled",
  "inputTag",
  "buttonActivation",
  "keyBindings",
  "menuBindings",
  "menuTrigger",
  "navigationMenuTabBindings",
  "navigationMenuTrigger",
  "popupViewFocus",
  "onClick",
  "onPointerDown",
  "onPointerDownCapture",
  "onPointerUp",
  "onPointerUpCapture",
  "onPointerEnter",
  "onPointerLeave",
  "onPointerMove",
]);
const focusCommands = new Set([
  "focus",
  "blur",
  "focusTarget",
  "focusMenuTarget",
  "focusPopupView",
]);

function write(name: string, value: unknown) {
  const file = join(exchange, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}
async function settle(ms = 20) {
  await React.act(async () => new Promise((resolve) => setTimeout(resolve, ms)));
}
const wallClock = Date.now;
async function read(name: string, timeout: number, manualClock: boolean): Promise<Frame> {
  const file = join(exchange, name + ".json");
  const deadline = wallClock() + timeout;
  while (!existsSync(file) && wallClock() < deadline) {
    if (manualClock) await wait(10);
    else await settle(10);
  }
  if (!existsSync(file)) throw new Error("Android did not respond to " + name);
  return JSON.parse(readFileSync(file, "utf8"));
}

beforeAll(() => write("scenarios", { ids: selected }));
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  anchor = [0, 48, 240, 48];
});

test.each(selected)("%s", async (id) => {
  const calls = observations();
  const mouseSwitch = isMouseSwitch(id);
  const activationKey =
    id === "trigger-200-Enter" ? "Enter" : id === "trigger-200-Space" ? " " : null;
  const traceActivation =
    id.startsWith("trigger-") || id === "control-opening-veto" || id === "root-2031";
  const triggers = ["trigger-1", "trigger-2"] as const;
  const panelTriggers: [content: string, trigger: string][] =
    mouseSwitch || topLevelTabs.has(id) || inlineTabs.has(id)
      ? [
          ["content-1", "trigger-1"],
          ["content-2", "trigger-2"],
        ]
      : [];
  if (inlineTabs.has(id)) {
    const items = id === "root-4216" ? nestedBoundaryItems : nestedFlowItems;
    for (const { value } of items) {
      panelTriggers.push(["nested-popup-" + value, "nested-trigger-" + value]);
    }
  }
  let step = 0;
  let nodes = new Map<number, Node>();
  const trace: unknown[] = [];
  const results: Record<string, { passed: boolean; detail?: string }> = {};
  const check = (name: string, assertion: () => void) => {
    try {
      assertion();
      results[name] = { passed: true };
    } catch (error) {
      results[name] = { passed: false, detail: String(error) };
    }
  };
  const render = (showFirst = true) =>
    React.act(async () =>
      fabric.renderer.render(
        <Fixture id={id} calls={calls} showFirst={showFirst} />,
        surface,
        null,
        true,
      ),
    );
  async function packet(action?: string, testID?: string, key?: string) {
    const timeout = step === 0 ? 150_000 : 40_000;
    const prefix = id + "-" + step++;
    const previous = nodes;
    nodes = new Map();
    const showInactive =
      mutation === "show-retained-panel" &&
      id === retainedTabs &&
      find("trigger-2")?.props?.accessibilityState?.expanded === true;
    function project(node: Node): ProjectedNode {
      nodes.set(node.tag, node);
      return {
        tag: node.tag,
        name: node.name,
        props: Object.fromEntries(
          Object.entries(node.props ?? {}).filter(
            ([prop]) =>
              properties.has(prop) &&
              !(showInactive && prop === "display" && node.props?.testID === "content-1") &&
              !(mutation === "drop-tab-binding" && prop === "navigationMenuTabBindings"),
          ),
        ),
        children: node.children.filter((child) => hosts.has(child.name)).map(project),
      };
    }
    const tree = project(find("surface")!);
    const popup = traceActivation ? find("popup")?.tag : undefined;
    const link = traceActivation ? find("link-1-1")?.tag : undefined;
    const panels = panelTriggers.map(([content, trigger]) => ({
      content,
      tag: find(content)?.tag,
      expanded: find(trigger)?.props?.accessibilityState?.expanded === true,
    }));
    const commands = fabric.dispatchCommand.mock.calls
      .filter(([, command]) => focusCommands.has(command))
      .map(([node, name, args]) => ({ tag: node.tag, name, args }));
    fabric.dispatchCommand.mockClear();
    write(prefix + "-send", {
      tree,
      commands:
        id === "control-geometric" && step > 2
          ? []
          : commands.filter(
              ({ name }) => !(mutation === "drop-mouse-focus" && name === "focusPopupView"),
            ),
      action,
      target: testID ? find(testID)?.tag : undefined,
      key,
      trigger: find("trigger-1")?.tag,
      closeTag: find("content-1")?.tag,
      observeTags: panels.flatMap(({ tag }) => (tag == null ? [] : [tag])),
      observeHosts: traceActivation ? [popup, link].filter((tag) => tag != null) : undefined,
      observeAccessibility: mouseSwitch ? triggers.map((trigger) => find(trigger)!.tag) : undefined,
    });
    const frame = await read(prefix + "-receive", timeout, mouseSwitch);
    anchor = frame.triggerBounds ?? anchor;
    primaryReleases.clear();
    for (const event of frame.events) {
      if (!event.primaryResponderClick) continue;
      const { targetSurface, target, identifier, timestamp } = event.payload;
      primaryReleases.add([targetSurface, target, identifier, timestamp].join(":"));
    }
    await fabric.dispatchBatch(
      frame.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag) ?? previous.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    if (mouseSwitch) await React.act(async () => {});
    else await settle();
    const name = (tag: number) =>
      nodes.get(tag)?.props?.testID ?? previous.get(tag)?.props?.testID ?? tag;
    const result = {
      action,
      testID,
      key,
      flags: {
        keys: frame.genericKeys,
        focus: frame.imperativeFocus,
        events: frame.imperativeEvents,
        pointer: frame.pointerEvents,
      },
      focus: name(frame.focus),
      focusTag: frame.focus,
      before: name(frame.before),
      beforeCommands: name(frame.beforeCommands),
      targetEnabled: frame.targetEnabled,
      targetFocusable: frame.targetFocusable,
      contentShown: frame.closeShown,
      panels: panels.map(({ content, tag, expanded }) => ({
        content,
        tag,
        expanded,
        shown: tag != null && frame.visibleTags.includes(tag),
      })),
      focusAncestors: frame.focusAncestors.map(name),
      mouseInput: frame.mouseInput,
      ...(traceActivation && {
        genericKeys: frame.genericKeys,
        keyInput: frame.keyInput,
        focusIdentity: frame.focusIdentity,
        popup: popup == null ? undefined : { tag: popup, ...frame.observedHosts?.[popup] },
        link: link == null ? undefined : { tag: link, ...frame.observedHosts?.[link] },
      }),
      ...(mouseSwitch && {
        hit: name(frame.hit),
        keyInput: frame.keyInput,
        accessibility: Object.fromEntries(
          triggers.map((trigger) => [trigger, frame.accessibility?.[find(trigger)!.tag]]),
        ),
        jsTime: Date.now(),
      }),
      events: frame.events.map(({ tag, type, payload, primaryResponderClick }) => ({
        target: name(tag),
        type,
        payload,
        primaryResponderClick,
      })),
      commands: commands.map(({ tag, name: command, args }) => ({
        target: name(tag),
        command,
        destination: typeof args[0] === "number" ? name(args[0]) : name(tag),
      })),
      rejected: frame.rejectedCommands,
      expanded: find("trigger-1")?.props?.accessibilityState?.expanded,
      values: calls.values.mock.calls.map(([value, details]) => [value, details.reason]),
      nestedValues: calls.nestedValues.mock.calls.map(([value, details]) => [
        value,
        details.reason,
      ]),
    };
    trace.push(result);
    return result;
  }
  const expectFocus = (
    label: string,
    frame: { focus: unknown; focusTag: number },
    expected: string,
  ) =>
    check(label, () => {
      const ref = calls.refs.get(expected);
      expect(ref).toBeDefined();
      expect(frame.focus).toBe(expected);
      expect(frame.focusTag).toBe(findNodeHandle(ref!));
    });
  async function focus(testID: string) {
    await React.act(async () => calls.refs.get(testID)!.focus());
    return packet();
  }
  async function key(value: string) {
    const down = await packet("key-down", undefined, value);
    const up = await packet("key-up", undefined, value);
    return { down, up, after: await packet() };
  }
  async function stockActivation(value: "Enter" | " ", before: Awaited<ReturnType<typeof packet>>) {
    const label = value === " " ? "Space" : value;
    const { down, up, after } = await key(value);
    check(label + "-window-key-pair", () => {
      expect(before.genericKeys).toBe(!stockKeys);
      expect(down.keyInput).toMatchObject({
        action: 0,
        keyCode: value === " " ? 62 : 66,
        source: 257,
        metaState: 0,
        canceled: false,
        downTime: expect.any(Number),
      });
      expect(up.keyInput).toEqual({ ...down.keyInput, action: 1 });
    });
    check(label + "-stock-click-on-release", () => {
      const activationEvents = (frame: typeof down) =>
        frame.events.filter(({ type }) => ["topKeyDown", "topKeyUp", "topClick"].includes(type));
      const keyEvent = (type: string) => ({
        target: "trigger-1",
        type,
        payload: expect.objectContaining({ key: value, code: label, target: before.focusTag }),
      });
      expect(activationEvents(down)).toEqual(stockKeys ? [] : [keyEvent("topKeyDown")]);
      expect(activationEvents(up)).toEqual([
        ...(stockKeys ? [] : [keyEvent("topKeyUp")]),
        expect.objectContaining({ target: "trigger-1", type: "topClick" }),
      ]);
      expect(activationEvents(after)).toEqual([]);
    });
    check(label + "-one-request-after-key-down", () => {
      expect(before.expanded).toBe(false);
      expect(down.expanded).toBe(false);
      expect(down.contentShown).toBe(false);
      expect(down.values).toEqual(before.values);
      expect(up.values).toEqual([...before.values, ["1", "trigger-press"]]);
      expect(after.values).toEqual(up.values);
    });
    for (const [phase, frame] of [
      ["down", down],
      ["up", up],
      ["settled", after],
    ] as const) {
      expectFocus(label + "-trigger-focused-" + phase, frame, "trigger-1");
      check(label + "-same-native-trigger-" + phase, () => {
        expect(before.focusIdentity).toEqual(expect.any(Number));
        expect(before.focusIdentity).not.toBe(0);
        expect(frame.focusIdentity).toBe(before.focusIdentity);
      });
    }
    return after;
  }
  async function tab(backward: boolean) {
    if (!backward) return key("Tab");
    await packet("shift-down");
    const down = await packet("shift-tab-down", undefined, "Shift+Tab");
    const up = await packet("shift-tab-up", undefined, "Shift+Tab");
    await packet("shift-up");
    return { down, up, after: await packet() };
  }
  async function click(testID: string) {
    const down = await packet("mouse-down", testID);
    const up = await packet("mouse-up", testID);
    check("mouse-identity-and-position-" + testID, () => {
      const [hover, press] = down.mouseInput;
      const [release] = up.mouseInput;
      expect(hover).toMatchObject({ action: "ACTION_HOVER_MOVE", buttons: 0 });
      expect(press).toMatchObject({ ...hover, action: "ACTION_DOWN", buttons: 1 });
      expect(release).toEqual({ ...hover, action: "ACTION_UP" });
      if (defaultFlags) {
        expect(down.events).toContainEqual(
          expect.objectContaining({ target: testID, type: "topTouchStart" }),
        );
        expect(up.events).toContainEqual(
          expect.objectContaining({
            target: testID,
            type: "topTouchEnd",
            primaryResponderClick: true,
          }),
        );
        return;
      }
      for (const [frame, type, input] of [
        [down, "topPointerDown", press],
        [up, "topPointerUp", release],
      ] as const) {
        expect(frame.events).toContainEqual(
          expect.objectContaining({
            type,
            target: testID,
            payload: expect.objectContaining({
              pointerType: "mouse",
              pointerId: input!.pointerId,
              buttons: input!.buttons,
              screenX: input!.x,
              screenY: input!.y,
            }),
          }),
        );
      }
      expect(up.events).not.toContainEqual(
        expect.objectContaining({ target: testID, type: "topPointerLeave" }),
      );
    });
    return { down, up, after: await packet() };
  }
  const expanded = (item = "1") => find("trigger-" + item)?.props?.accessibilityState?.expanded;
  function expectTriggerStates(
    label: string,
    frame: Awaited<ReturnType<typeof packet>>,
    opened: (typeof triggers)[number] | null,
  ) {
    check(label, () => {
      for (const [index, trigger] of triggers.entries()) {
        expect(frame.accessibility?.[trigger]).toMatchObject({
          identity: initial.accessibility?.[trigger]?.identity,
          focused: frame.focus === trigger,
          enabled: true,
          shown: true,
          expand: opened !== trigger,
          collapse: opened === trigger,
        });
        expect(expanded(String(index + 1))).toBe(opened === trigger);
      }
    });
  }
  const open = (label: string, visible: boolean) =>
    check(label, () => {
      expect(expanded()).toBe(visible);
      expect(Boolean(find("content-1") && find("content-1")?.props?.opacity !== 0)).toBe(visible);
    });
  function expectPanels(
    label: string,
    frame: Awaited<ReturnType<typeof packet>>,
    expected: string[],
  ) {
    check(label, () => {
      expect(frame.panels.filter(({ shown }) => shown).map(({ content }) => content)).toEqual(
        expected,
      );
      expect(frame.panels.filter(({ expanded }) => expanded).map(({ content }) => content)).toEqual(
        expected,
      );
      if (id !== retainedTabs) {
        expect(frame.panels.filter(({ tag }) => tag != null).map(({ content }) => content)).toEqual(
          expected,
        );
      }
    });
  }
  let tabNumber = 0;
  async function tabTo(
    destination: string,
    panels: string[],
    backward = false,
    previousPanels = panels,
  ) {
    const label = "tab-" + ++tabNumber;
    const { down, up, after } = await tab(backward);
    expectFocus(label + "-down", down, destination);
    expectFocus(label + "-up", up, destination);
    expectFocus(label + "-settled", after, destination);
    expectPanels(label + "-before-commit", down, previousPanels);
    expectPanels(label + "-after-commit", after, panels);
    check(label + "-uses-window-focus", () => {
      expect([...down.commands, ...up.commands, ...after.commands]).toEqual([]);
    });
  }

  write(id + "-plan", {
    navigationReplay: true,
    tracePopupClick: true,
    tracePopupPressRoute: id === "control-finger-open",
    reportFeatureFlags: true,
    tracePopupFocus: mouseSwitch || traceActivation,
    reverseNavigationList: id === "control-geometric",
    omitMouseHover: mutation === "omit-hover",
    hoverPointerId: mutation === "other-hover-pointer" ? 1 : 0,
  });
  let initial: Awaited<ReturnType<typeof packet>>;
  try {
    if (mouseSwitch)
      jest.useFakeTimers({ now: 0, doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
    await render();
    initial = await packet();
    check("android-feature-flags", () =>
      expect(initial.flags).toEqual({
        keys: !stockKeys,
        focus: !defaultFlags,
        events: !defaultFlags,
        pointer: !defaultFlags,
      }),
    );

    if (topLevelTabs.has(id)) {
      const panel = ["content-1"];
      expectFocus("initial-focus", await focus("trigger-1"), "trigger-1");
      await packet("view-click", "trigger-1");
      const first = await packet();
      expectFocus("opening-keeps-trigger", first, "trigger-1");
      expectPanels("first-panel-open", first, panel);
      await tabTo("link-1-1", panel);
      if (id === "root-2534") {
        await tabTo("trigger-1", panel, true);
        await tabTo("before", [], true, panel);
      } else {
        await tabTo("link-1-2", panel);
        await tabTo("trigger-2", panel);
        if (id === "root-2411") {
          await tabTo("outside", [], false, panel);
        } else if (id === "root-2504") {
          await tabTo("link-1-2", panel, true);
        } else {
          const secondPanel = ["content-2"];
          await packet("view-click", "trigger-2");
          const second = await packet();
          expectFocus("switch-keeps-second-trigger", second, "trigger-2");
          expectPanels("second-panel-open", second, secondPanel);
          if (id === retainedTabs) {
            check("retained-first-panel-hidden", () => {
              expect(second.panels[0]).toMatchObject({ tag: expect.any(Number), shown: false });
            });
          }
          await tabTo("link-2-1", secondPanel);
          await tabTo("link-2-2", secondPanel);
          await tabTo("link-2-1", secondPanel, true);
          await tabTo("trigger-2", secondPanel, true);
          await tabTo("trigger-1", secondPanel, true);
          if (id === retainedTabs) {
            await packet("view-click", "outside");
            const afterOutside = await packet();
            expectPanels("outside-activation-closes", afterOutside, []);
            check("outside-activated-once", () => expect(calls.outside).toHaveBeenCalledTimes(1));
          }
        }
      }
      check("only-expected-top-level-changes", () => {
        const expected: [string | null, string][] = [["1", "trigger-press"]];
        if (id === "root-2367" || id === retainedTabs) expected.push(["2", "trigger-press"]);
        if (id === "root-2411" || id === "root-2534") expected.push([null, "focus-out"]);
        if (id === retainedTabs) expected.push([null, "outside-press"]);
        expect(calls.values.mock.calls.map(([value, details]) => [value, details.reason])).toEqual(
          expected,
        );
      });
    } else if (inlineTabs.has(id)) {
      const panel = [
        "content-1",
        id === "root-4216" ? "nested-popup-2" : "nested-popup-developers",
      ];
      const clicked = await click("trigger-1");
      expectFocus("opening-keeps-trigger", clicked.after, "trigger-1");
      expectPanels("inline-panel-open", clicked.after, panel);
      if (id === "root-4216") {
        expectFocus(
          "nested-last-link-focused",
          await focus("nested-last-link"),
          "nested-last-link",
        );
        await tabTo("trigger-2", panel);
      } else {
        const developers = "nested-trigger-developers";
        if (id === "root-4234") {
          expectFocus("developers-focused", await focus(developers), developers);
          await tabTo("nested-get-started", panel);
          await tabTo(developers, panel, true);
        } else {
          await tabTo(developers, panel);
        }
        await tabTo("nested-get-started", panel);
        await tabTo("nested-composition", panel);
        await tabTo("nested-trigger-design-systems", panel);
        if (id === "root-4234") await tabTo("nested-trigger-engineering-leads", panel);
        else await tabTo("nested-composition", panel, true);
      }
      check("tab-does-not-change-nested-value", () => {
        expect(calls.nestedValues).not.toHaveBeenCalled();
        expect(calls.values.mock.calls.map(([value]) => value)).toEqual(["1"]);
      });
    } else if (id === "list-29") {
      expectFocus("initial-focus", await focus("trigger-1"), "trigger-1");
      calls.parentKey.mockClear();
      await key("ArrowUp");
      await key("ArrowDown");
      check("list-axis-contained", () => expect(calls.parentKey).not.toHaveBeenCalled());
      for (const pageKey of ["PageDown", "PageUp"]) {
        calls.parentKey.mockClear();
        const page = await key(pageKey);
        check(pageKey + "-bubbles", () => {
          for (const [frame, type] of [
            [page.down, "topKeyDown"],
            [page.up, "topKeyUp"],
          ] as const) {
            const phases = frame.events.filter((event) => event.type === type);
            expect(phases).toHaveLength(1);
            expect(phases[0]).toMatchObject({ target: "trigger-1" });
            if (stockKeys) expect(phases[0].payload.key).toBe(pageKey);
          }
          expect(calls.parentKey).toHaveBeenCalledTimes(1);
          expect(calls.values).not.toHaveBeenCalled();
        });
        expectFocus(pageKey + "-keeps-focus", page.after, "trigger-1");
      }
    } else if (id === "control-page-stop") {
      expectFocus("initial-focus", await focus("trigger-1"), "trigger-1");
      await key("PageDown");
      check("trigger-can-stop-page-down", () => {
        expect(calls.triggerKey).toHaveBeenCalledTimes(1);
        expect(calls.parentKey).not.toHaveBeenCalled();
      });
    } else if (id === "list-77" || id === "control-geometric") {
      const first = await focus("trigger-first");
      expectFocus("initial-focus", first, "trigger-first");
      const right = await key("ArrowRight");
      if (id === "control-geometric") {
        expectFocus("focus-stays-without-command", right.after, "trigger-first");
        check("command-targeted-middle", () =>
          expect([...right.up.commands, ...right.after.commands]).toContainEqual(
            expect.objectContaining({ destination: "trigger-middle" }),
          ),
        );
      } else {
        expectFocus("first-to-middle", right.after, "trigger-middle");
        expectFocus("middle-to-last", (await key("ArrowRight")).after, "trigger-last");
        const middle = calls.refs.get("trigger-middle");
        await render(false);
        expectFocus("removal-preserves-last", await packet(), "trigger-last");
        expectFocus("last-to-original-middle", (await key("ArrowLeft")).after, "trigger-middle");
        check("middle-ref-survives-removal", () =>
          expect(calls.refs.get("trigger-middle")).toBe(middle),
        );
      }
    } else if (activationKey != null) {
      const before = await focus("trigger-1");
      expectFocus("initial-focus", before, "trigger-1");
      check("starts-closed", () => {
        expect(before.values).toEqual([]);
        expect(before.popup?.shown).not.toBe(true);
      });
      const opened = await stockActivation(activationKey, before);
      await new Promise<void>((done) => requestAnimationFrame(() => done()));
      const settled = await packet();
      check("same-popup-and-visible-link", () => {
        expect(opened.contentShown).toBe(true);
        expect(opened.expanded).toBe(true);
        expect(opened.popup).toMatchObject({
          tag: find("popup")?.tag,
          identity: expect.any(Number),
          attached: true,
          shown: true,
        });
        expect(opened.link).toMatchObject({
          tag: find("link-1-1")?.tag,
          identity: expect.any(Number),
          attached: true,
          shown: true,
        });
        expect(settled.popup).toEqual(opened.popup);
        expect(settled.link).toEqual(opened.link);
        expect(settled.values).toEqual([["1", "trigger-press"]]);
      });
      expectFocus("trigger-keeps-focus-after-popup-settles", settled, "trigger-1");
    } else if (id.startsWith("trigger-") || id === "control-ltr") {
      expectFocus("initial-focus", await focus("trigger-1"), "trigger-1");
      const rtl = id === "trigger-167";
      const suffix = id.split("-").at(-1);
      if (rtl || id === "control-ltr") {
        await key(rtl ? "ArrowRight" : "ArrowLeft");
        open("wrong-direction-stays-closed", false);
      }
      const openingKey = rtl ? "ArrowLeft" : id === "control-ltr" ? "ArrowRight" : suffix!;
      const entered = await key(openingKey);
      open("opens-panel", true);
      check("native-panel-shown", () => expect(entered.after.contentShown).toBe(true));
      if (id.startsWith("trigger-")) {
        await new Promise<void>((done) => requestAnimationFrame(() => done()));
        const settled = await packet();
        check("original-link-is-visible", () => {
          expect(settled.link).toMatchObject({
            tag: find("link-1-1")?.tag,
            attached: true,
            shown: true,
          });
          expect(settled.link).toEqual(entered.after.link);
        });
        expectFocus("next-frame-preserves-trigger-focus", settled, "trigger-1");
      }
      check("opening-reaches-stock-window", () =>
        expect([...entered.down.events, ...entered.up.events]).toContainEqual(
          expect.objectContaining({ target: "trigger-1", type: "topKeyDown" }),
        ),
      );
      expectFocus("trigger-keeps-focus", entered.after, "trigger-1");
      check("opens-once", () =>
        expect(calls.values.mock.calls.map(([value]) => value)).toEqual(["1"]),
      );
    } else if (id === "root-2031") {
      const disabled = await focus("trigger-1");
      expectFocus("disabled-ref-is-focusable", disabled, "trigger-1");
      const attempted = await key("ArrowDown");
      check("disabled-trigger-receives-window-arrow", () => {
        expect(attempted.down.keyInput).toMatchObject({ action: 0, keyCode: 20, source: 257 });
        expect(attempted.up.keyInput).toMatchObject({ action: 1, keyCode: 20, source: 257 });
        expect(attempted.down.before).toBe("trigger-1");
        if (!stockKeys)
          expect(attempted.down.events).toContainEqual(
            expect.objectContaining({ target: "trigger-1", type: "topKeyDown" }),
          );
      });
      open("disabled-arrow-does-not-open", false);
      expectFocus("disabled-ref-before-enter", await focus("trigger-1"), "trigger-1");
      await key("Enter");
      open("disabled-enter-does-not-open", false);
      check("disabled-emits-no-value", () => expect(calls.values).not.toHaveBeenCalled());
    } else if (id === "root-1545") {
      expectFocus("initial-outside-focus", await focus("before"), "before");
      await packet("hover", "trigger-1");
      await settle(75);
      await packet();
      open("hover-opens", true);
      await packet("hover", "outside");
      await settle(75);
      const outside = await packet();
      open("hover-leave-closes", false);
      expectFocus("hover-keeps-outside-focus", outside, "before");
      check("hover-open-and-close-once", () =>
        expect(calls.values.mock.calls.map(([value]) => value)).toEqual(["1", null]),
      );
    } else if (id === "root-2184") {
      expectFocus("initial-trigger-focus", await focus("trigger-1"), "trigger-1");
      await React.act(async () => calls.actions.current?.close());
      await packet();
      check("close-retains-popup", () => {
        expect(expanded()).toBe(false);
        expect(find("popup")).toBeDefined();
      });
      const outside = await click("outside");
      check("real-trigger-blur-and-outside-activation-during-exit", () => {
        expect(outside.down.events).toContainEqual(
          expect.objectContaining({ target: "trigger-1", type: "topBlur" }),
        );
        expect(outside.after.focus).toBe(-1);
        expect(calls.outside).toHaveBeenCalledTimes(1);
        expect(calls.values.mock.calls.map(([value, details]) => [value, details.reason])).toEqual([
          [null, "imperative-action"],
        ]);
      });
      check("outside-press-preserves-retention", () => {
        expect(find("popup")).toBeDefined();
        expect(calls.complete).not.toHaveBeenCalledWith(false);
      });
      await React.act(async () => calls.actions.current?.unmount());
      await packet();
      check("manual-unmount-completes-once", () => {
        expect(find("popup")).toBeUndefined();
        expect(calls.complete.mock.calls.filter(([value]) => !value)).toEqual([[false]]);
      });
    } else if (id === "control-finger-open") {
      await packet("touch-down", "trigger-1");
      const release = await packet("touch-up", "trigger-1");
      const opened = await packet();
      open("finger-opens-panel", true);
      check("finger-keeps-input-focus-empty", () => {
        expect(release.events).toContainEqual(
          expect.objectContaining({
            type: "topTouchEnd",
            target: "trigger-1",
            primaryResponderClick: false,
          }),
        );
        expect(opened.focus).toBe(-1);
        expect(opened.values).toEqual([["1", "trigger-press"]]);
      });
    } else if (id === "control-no-outside-dismiss") {
      const outside = await click("outside");
      check("stock-button-leaves-input-focus-empty", () => expect(outside.after.focus).toBe(-1));
      check("closed-menu-emits-no-dismissal", () => {
        expect(calls.outside).toHaveBeenCalledTimes(1);
        expect(calls.values).not.toHaveBeenCalled();
      });
    } else if (id === "control-opening-veto") {
      await click("trigger-1");
      open("vetoed-click-stays-closed", false);
      check("one-vetoed-open", () =>
        expect(calls.values.mock.calls.map(([value, details]) => [value, details.reason])).toEqual([
          ["1", "trigger-press"],
        ]),
      );
      const before = await focus("trigger-1");
      const enter = await stockActivation("Enter", before);
      const space = await stockActivation(" ", enter);
      check("vetoed-keys-keep-popup-closed", () => {
        for (const frame of [enter, space]) {
          expect(frame.expanded).toBe(false);
          expect(frame.contentShown).toBe(false);
          expect(frame.popup?.shown).not.toBe(true);
        }
        expect(space.values).toEqual(Array.from({ length: 3 }, () => ["1", "trigger-press"]));
      });
    } else if (mouseSwitch) {
      expectTriggerStates("closed-native-accessibility", initial, null);
      const firstRef = calls.refs.get("trigger-1");
      const secondRef = calls.refs.get("trigger-2");
      const clicked = await click("trigger-1");
      check("stock-primary-click-hits-first-trigger", () => {
        expect(clicked.down.hit).toBe("trigger-1");
        expect(clicked.up.hit).toBe("trigger-1");
        expect(clicked.up.events).toContainEqual(
          expect.objectContaining({
            target: "trigger-1",
            type: "topClick",
            payload: expect.objectContaining({ pointerType: "mouse", button: 0 }),
          }),
        );
        const first = clicked.after.accessibility!["trigger-1"]!.bounds;
        const second = clicked.after.accessibility!["trigger-2"]!.bounds;
        expect(first[0] + first[2]).toBeLessThanOrEqual(second[0]);
        expect(clicked.up.mouseInput[0]).toMatchObject({
          x: first[0] + first[2] / 2,
          y: first[1] + first[3] / 2,
        });
      });
      check("mouse-opens-first-once", () =>
        expect(clicked.after.values).toEqual([["item-1", "trigger-press"]]),
      );
      expectTriggerStates("first-open-native-accessibility", clicked.after, "trigger-1");
      check("first-panel-is-shown", () => {
        expect(clicked.after.panels).toContainEqual(
          expect.objectContaining({ content: "content-1", shown: true }),
        );
      });
      if (id === "control-switch-real-leave") {
        const departed = await packet("hover", "outside");
        check("distinct-real-departure", () => {
          expect(departed.hit).toBe("outside");
          expect(departed.mouseInput[0].y).not.toBe(clicked.up.mouseInput[0].y);
          expect(departed.events).toContainEqual(
            expect.objectContaining({ type: "topPointerLeave", target: "trigger-1" }),
          );
        });
        await React.act(async () => jest.advanceTimersByTimeAsync(49));
        expectTriggerStates("leave-before-close-deadline", await packet(), "trigger-1");
        await React.act(async () => jest.advanceTimersByTimeAsync(1));
        const closed = await packet();
        expectTriggerStates("leave-at-close-deadline", closed, null);
        check("real-leave-closes-once", () => {
          expect(closed.values).toEqual([
            ["item-1", "trigger-press"],
            [null, "trigger-hover"],
          ]);
        });
      } else {
        if (mutation === "omit-hover" || mutation === "other-hover-pointer") {
          await React.act(async () => jest.advanceTimersByTimeAsync(50));
          await packet();
        }
        expectFocus("explicit-first-trigger-focus", await focus("trigger-1"), "trigger-1");
        const right = await key("ArrowRight");
        expectFocus("right-focuses-second-trigger", right.after, "trigger-2");
        expectTriggerStates("right-preserves-first-expanded", right.after, "trigger-1");
        check("right-does-not-change-value", () => {
          expect(right.down.keyInput).toMatchObject({ action: 0, keyCode: 22, source: 257 });
          expect(right.up.keyInput).toMatchObject({ action: 1, keyCode: 22, source: 257 });
          if (!stockKeys) {
            expect(right.down.events).toContainEqual(
              expect.objectContaining({ target: "trigger-1", type: "topKeyDown" }),
            );
          }
          expect(right.after.values).toEqual([["item-1", "trigger-press"]]);
        });
        const down = await key("ArrowDown");
        expectFocus("down-press-keeps-second-trigger-focus", down.down, "trigger-2");
        expectFocus("down-release-keeps-second-trigger-focus", down.up, "trigger-2");
        expectFocus("down-keeps-second-trigger-focus", down.after, "trigger-2");
        expectTriggerStates("down-expands-only-second", down.after, "trigger-2");
        check("down-dispatches-one-key-pair-to-second-trigger", () => {
          expect(down.down.keyInput).toMatchObject({ action: 0, keyCode: 20, source: 257 });
          expect(down.up.keyInput).toMatchObject({ action: 1, keyCode: 20, source: 257 });
          expect(down.down.events.filter(({ type }) => type === "topKeyDown")).toEqual([
            expect.objectContaining({ target: "trigger-2" }),
          ]);
          expect(down.up.events.filter(({ type }) => type === "topKeyUp")).toEqual([
            expect.objectContaining({ target: "trigger-2" }),
          ]);
        });
        check("down-switches-once", () => {
          expect(down.after.values).toEqual([
            ["item-1", "trigger-press"],
            ["item-2", "list-navigation"],
          ]);
          expect(down.after.panels).toContainEqual(
            expect.objectContaining({ content: "content-2", shown: true }),
          );
          expect(calls.refs.get("trigger-1")).toBe(firstRef);
          expect(calls.refs.get("trigger-2")).toBe(secondRef);
        });
      }
    } else {
      const keyboardOpening = [
        "control-keyboard-escape",
        "control-keyboard-switch",
        "control-tab-veto",
      ].includes(id);
      if (keyboardOpening || id === "root-1567" || id === "root-2436") {
        expectFocus("initial-trigger-focus", await focus("trigger-1"), "trigger-1");
      }
      const firstTrigger = calls.refs.get("trigger-1");
      const clicked = keyboardOpening ? await key("Enter") : await click("trigger-1");
      open("click-opens", true);
      check("stock-click-on-trigger", () =>
        expect(clicked.up.events).toContainEqual(
          expect.objectContaining({
            target: "trigger-1",
            type: defaultFlags && !keyboardOpening ? "topTouchEnd" : "topClick",
          }),
        ),
      );
      if (id === "root-1492" || id === "control-keyboard-escape") {
        check("popup-has-original-link", () => expect(find("link-1-1")).toBeDefined());
        if (find("link-1-1")) {
          expectFocus("link-holds-focus", await focus("link-1-1"), "link-1-1");
          const closed = (await key("Escape")).after;
          expectFocus("escape-restores-trigger", closed, "trigger-1");
          check("escape-unmounts-original-content", () => {
            expect(find("content-1")).toBeUndefined();
            expect(calls.refs.get("trigger-1")).toBe(firstTrigger);
            expect(closed.values).toEqual([
              ["1", "trigger-press"],
              [null, "escape-key"],
            ]);
          });
          open("escape-closes", false);
        }
      } else if (id === "root-1520") {
        expectFocus("click-keeps-trigger-focus", clicked.after, "trigger-1");
        const outside = await click("outside");
        check("outside-click-leaves-input-focus-empty", () => expect(outside.after.focus).toBe(-1));
        open("outside-click-closes", false);
        check("outside-activated-once", () => expect(calls.outside).toHaveBeenCalledTimes(1));
        check("outside-press-closes-once", () =>
          expect(
            calls.values.mock.calls.map(([value, details]) => [value, details.reason]),
          ).toEqual([
            ["1", "trigger-press"],
            [null, "outside-press"],
          ]),
        );
      } else if (id === "control-tab-veto") {
        expectFocus("tab-enters-action", (await key("Tab")).after, "action");
        expectFocus("shift-tab-returns-to-trigger", (await key("Shift+Tab")).after, "trigger-1");
        expectFocus("tab-reenters-action", (await key("Tab")).after, "action");
        expectFocus("veto-preserves-tab-destination", (await key("Tab")).after, "outside");
        open("veto-preserves-open-panel", true);
        check("one-vetoed-focus-out", () =>
          expect(
            calls.values.mock.calls.map(([value, details]) => [value, details.reason]),
          ).toEqual([
            ["1", "trigger-press"],
            [null, "focus-out"],
          ]),
        );
      } else if (id === "root-1567" || id === "root-2436") {
        const order =
          id === "root-1567"
            ? ["link-1-1", "link-1-2", "trigger-2", "outside"]
            : ["action", "outside"];
        for (const [index, destination] of order.entries()) {
          expectFocus("tab-" + (index + 1), (await key("Tab")).after, destination);
          if (index < order.length - 1) open("inside-tab-keeps-open-" + (index + 1), true);
        }
        open("tab-out-closes", false);
        check("tab-out-unmounts-panel", () => {
          expect(find(id === "root-2436" ? "popup" : "content-1")).toBeUndefined();
          expect(calls.refs.get("trigger-1")).toBe(firstTrigger);
        });
        check("focus-out-closes-once", () =>
          expect(
            calls.values.mock.calls.map(([value, details]) => [value, details.reason]),
          ).toEqual([
            ["1", "trigger-press"],
            [null, "focus-out"],
          ]),
        );
      } else if (id === "control-keyboard-switch") {
        check("first-opens-once", () =>
          expect(calls.values.mock.calls.map(([value]) => value)).toEqual(["1"]),
        );
        expectFocus("right-focuses-second-trigger", (await key("ArrowRight")).after, "trigger-2");
        check("right-does-not-open-second", () =>
          expect(calls.values.mock.calls.filter(([value]) => value === "2")).toHaveLength(0),
        );
        await key("ArrowDown");
        check("second-opens-once", () => {
          expect(calls.values.mock.calls.filter(([value]) => value === "2")).toHaveLength(1);
          expect(expanded("2")).toBe(true);
          expect(find("content-2")).toBeDefined();
        });
      } else {
        for (const level of id === "root-3329" ? [2, 3] : [2]) {
          const source = level === 2 ? "link-1-1" : "level2-link-0";
          expectFocus("level-" + level + "-source-focus", await focus(source), source);
          const first = "level" + level + "-trigger-0";
          const second = "level" + level + "-trigger-1";
          for (const [index, [arrow, destination]] of [
            ["ArrowDown", first],
            ["ArrowDown", second],
            ["ArrowUp", first],
            ["ArrowUp", source],
          ].entries()) {
            expectFocus(
              "level-" + level + "-arrow-" + (index + 1),
              (await key(arrow)).after,
              destination,
            );
          }
        }
        check("navigation-keeps-ancestor-open", () => expect(expanded()).toBe(true));
      }
    }
  } finally {
    if (mouseSwitch) jest.useRealTimers();
    write(id + "-" + step + "-send", { action: "done" });
    write(id + "-result", { results, trace });
  }

  expect(
    Object.fromEntries(Object.entries(results).filter(([, result]) => !result.passed)),
  ).toEqual({});
});
