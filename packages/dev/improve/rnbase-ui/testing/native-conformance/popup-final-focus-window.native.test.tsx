import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.setTimeout(180_000);

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Components/TextInput/TextInput");
jest.unmock("react-native/Libraries/Components/ScrollView/ScrollView");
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
  const props = {
    inputTag: "number",
    buttonActivation: "boolean",
    keyBindings: "Array",
    menuBindings: "Array",
    menuTrigger: "boolean",
    dialogKeyboardMode: "String",
    menuTabAnchor: "Map",
    popoverFocusTag: "number",
    popupViewFocus: "boolean",
    popoverTabBindings: "Array",
    retainedExitTabAnchor: "number",
    popupTabBindings: "Array",
  };
  const Scope = registry.get(scope, () => ({
    uiViewClassName: scope,
    directEventTypes: { topHardwareKey: { registrationName: "onHardwareKey" } },
    validAttributes: Object.fromEntries(Object.keys(props).map((key) => [key, true])),
  }));
  return new Proxy(native, {
    get(target, key, receiver) {
      if (key === "UIManager")
        return {
          ...native.UIManager,
          hasViewManagerConfig: (name: string) =>
            name === scope || native.UIManager.hasViewManagerConfig(name),
          getViewManagerConfig: (name: string) =>
            name === scope ? { NativeProps: props } : native.UIManager.getViewManagerConfig(name),
        };
      if (key === "requireNativeComponent")
        return (name: string) => (name === scope ? Scope : native.requireNativeComponent(name));
      return Reflect.get(target, key, receiver);
    },
  });
});

const fabric = createFabricHarness({
  viewFocus: true,
  imperativeEvents: true,
  getBoundingClientRect: ({ props }) =>
    props?.testID === "trigger" ? [24, 48, 144, 48] : [24, 112, 180, 48],
});
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { Text, TextInput, View } = require("react-native") as typeof import("react-native");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { Popover } =
  require("@rnbase-ui/react/popover") as typeof import("@rnbase-ui/react/popover");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

type Family = "dialog-modal" | "dialog-non-modal" | "popover" | "menu" | "select";
type Option =
  | "default"
  | "ref"
  | "element"
  | "true"
  | "null"
  | "false"
  | "type"
  | "outside-ref"
  | "outside-default"
  | "outside-press"
  | "undefined"
  | "callback-false";
type Scenario = { id: string; family: Family; option: Option; title: string };
const invocations = [
  ["dialog-modal", "dialog/popup/DialogPopup", "<Dialog.Popup /> › modal"],
  ["dialog-non-modal", "dialog/popup/DialogPopup", "<Dialog.Popup /> › non-modal"],
  ["popover", "popover/popup/PopoverPopup", "<Popover.Popup />"],
  ["menu", "menu/popup/MenuPopup", "<Menu.Popup />"],
  ["select", "select/popup/SelectPopup", "<Select.Popup />"],
] as const;
const rows = [
  ["default", "focuses the trigger by default"],
  ["ref", "focuses the element of a ref"],
  ["element", "focuses the right element when a function returns an element"],
  ["true", "focuses the right element when a function returns true"],
  ["null", "focuses the right element when a function returns null"],
  ["false", "does not move focus when `false`"],
  ["type", "passes the close type to a function"],
] as const;
const cases: Scenario[] = [
  ...invocations.flatMap(([family, file, fixtureTitle]) =>
    rows.map(([option, title]) => ({
      id: family + "-" + option,
      family,
      option,
      title: `src/${file}.test.tsx › ${fixtureTitle} › prop: finalFocus › ${title}`,
    })),
  ),
  ...(
    [
      ["outside-ref", "respects finalFocus when initialFocus points outside the popup"],
      [
        "outside-default",
        "moves final focus to trigger if initialFocus points outside the popup and finalFocus is not specified",
      ],
    ] as const
  ).map(([option, title]) => ({
    id: "dialog-modal-" + option,
    family: "dialog-modal" as const,
    option,
    title: `src/dialog/popup/DialogPopup.test.tsx › <Dialog.Popup /> › prop: finalFocus › ${title}`,
  })),
  {
    id: "popover-undefined",
    family: "popover",
    option: "undefined",
    title: "does not restore focus when the callback returns undefined",
  },
  {
    id: "dialog-callback-false",
    family: "dialog-modal",
    option: "callback-false",
    title: "does not restore focus when the callback returns false",
  },
  {
    id: "popover-outside-press",
    family: "popover",
    option: "outside-press",
    title: "keeps focus on the outside editor used to dismiss the popover",
  },
];

type FinalFocus = React.ComponentProps<typeof Dialog.Popup>["finalFocus"];
type Interaction = Parameters<Extract<FinalFocus, (...args: never[]) => unknown>>[0];
const hidden = { showSoftInputOnFocus: false };
function Fixture({
  scenario,
  callback,
}: {
  scenario: Scenario;
  callback: (type: Interaction) => void;
}) {
  const { family, option } = scenario;
  const before = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const outside = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const finalFocus: FinalFocus =
    option === "ref" || option === "outside-ref"
      ? outside
      : option === "false"
        ? false
        : option === "default" || option === "outside-default" || option === "outside-press"
          ? undefined
          : (type) => {
              callback(type);
              switch (option) {
                case "element":
                  return outside.current;
                case "type":
                  return type === "keyboard" ? outside.current : true;
                case "null":
                  return null;
                case "undefined":
                  return undefined;
                case "callback-false":
                  return false;
                default:
                  return true;
              }
            };

  const initialFocus =
    option === "outside-ref" || option === "outside-default" ? before : undefined;
  const open = <Text>Open</Text>;
  const close = <Text>Close</Text>;
  let content: React.ReactNode;
  if (family === "menu") {
    content = (
      <Menu.Root>
        <Menu.Trigger testID="trigger">{open}</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup testID="popup" finalFocus={finalFocus}>
              <Menu.Item testID="close">{close}</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    );
  } else if (family === "select") {
    content = (
      <Select.Root>
        <Select.Trigger testID="trigger">{open}</Select.Trigger>
        <Select.Portal keepMounted>
          <Select.Positioner>
            <Select.Popup testID="popup" finalFocus={finalFocus}>
              <Select.Item testID="close" value="close">
                {close}
              </Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    );
  } else if (family === "popover") {
    content = (
      <Popover.Root>
        <Popover.Trigger testID="trigger">{open}</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner>
            <Popover.Popup testID="popup" finalFocus={finalFocus}>
              <Popover.Close testID="close">{close}</Popover.Close>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    );
  } else {
    content = (
      <Dialog.Root modal={family === "dialog-modal"}>
        <Dialog.Trigger testID="trigger">{open}</Dialog.Trigger>
        <Dialog.Portal>
          {family === "dialog-modal" && <Dialog.Backdrop />}
          <Dialog.Popup testID="popup" initialFocus={initialFocus} finalFocus={finalFocus}>
            <Dialog.Close testID="close">{close}</Dialog.Close>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }
  return (
    <View testID="surface">
      <PortalHost>
        <TextInput ref={before} testID="outside-before" {...hidden} />
        {content}
        <TextInput ref={outside} testID="outside-target" {...hidden} />
      </PortalHost>
    </View>
  );
}

const exchange = process.env.RNBASE_POPUP_FINAL_FOCUS_EXCHANGE;
const filter = new RegExp(process.env.RNBASE_POPUP_FINAL_FOCUS_FILTER ?? ".");
const selected = cases.filter(({ id }) => filter.test(id));
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
type Node = NonNullable<ReturnType<typeof find>>;
type Record = { tag: number; type: string; payload: { key?: string; pointerType?: string } };
type Frame = {
  focus: number;
  before: number;
  beforeCommands: number;
  touchMode: boolean;
  closeAttached: boolean;
  closeShown: boolean;
  events: Record[];
};
type Projection = {
  tag: number;
  name: string;
  props: { [key: string]: unknown };
  children: Projection[];
};
const projectedProps = [
  "testID",
  "accessible",
  "focusable",
  "role",
  "accessibilityRole",
  "accessibilityState",
  "importantForAccessibility",
  "display",
  "editable",
  "text",
  "showSoftInputOnFocus",
  "pointerEvents",
  "inputTag",
  "buttonActivation",
  "keyBindings",
  "menuBindings",
  "menuTrigger",
  "dialogKeyboardMode",
  "menuTabAnchor",
  "popoverFocusTag",
  "popupViewFocus",
  "popoverTabBindings",
  "retainedExitTabAnchor",
  "popupTabBindings",
  "onClick",
  "onPointerDown",
  "onPointerDownCapture",
  "onPointerUp",
  "onPointerUpCapture",
  "onPointerEnter",
  "onPointerLeave",
] as const;
const hosts = new Set([
  "RCTView",
  "AndroidTextInput",
  "RnbaseHardwareKeyScope",
  "RCTScrollView",
  "RCTScrollContentView",
]);
function contains(node: Node, tag: number | undefined): boolean {
  return node.tag === tag || node.children.some((child) => contains(child, tag));
}
const focusCommands = new Set([
  "focus",
  "blur",
  "focusDialogTarget",
  "focusMenuTarget",
  "focusPopoverTarget",
  "focusPopupView",
]);

function write(name: string, value: unknown) {
  const file = join(exchange!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}
async function waitFrame(ms = 30) {
  await React.act(async () => new Promise((resolve) => setTimeout(resolve, ms)));
}
async function read(name: string, timeout: number): Promise<Frame> {
  const file = join(exchange!, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(file) && Date.now() < deadline) {
    await waitFrame(10);
  }
  return JSON.parse(readFileSync(file, "utf8"));
}

beforeAll(() => {
  if (exchange) write("scenarios", { ids: selected.map(({ id }) => id) });
});
afterEach(async () => {
  if (!exchange) return;
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

(exchange ? test : test.skip).each(selected)("$title", async (scenario) => {
  const { id, option, family } = scenario;
  const callback = jest.fn<void, [Interaction]>();
  const rounds = option === "type" ? 2 : 1;
  write(id + "-plan", { packets: 1 + rounds * 7 });
  fabric.dispatchCommand.mockClear();
  await React.act(async () =>
    fabric.renderer.render(
      <Fixture scenario={scenario} callback={callback} />,
      surface,
      null,
      true,
    ),
  );
  let step = 0;
  let nodes = new Map<number, Node>();
  const trace: unknown[] = [];
  async function packet(action?: string, targetId?: string) {
    const timeout = step === 0 ? 150_000 : 45_000;
    const prefix = id + "-" + step++;
    const previous = nodes;
    nodes = new Map();
    function project(node: Node): Projection {
      nodes.set(node.tag, node);
      const props = (node.props ?? {}) as { [key: string]: unknown };
      return {
        tag: node.tag,
        name: node.name,
        props: Object.fromEntries(
          projectedProps.flatMap((key) => (props[key] === undefined ? [] : [[key, props[key]]])),
        ),
        children: node.children.filter((child) => hosts.has(child.name)).map(project),
      };
    }
    const tree = project(find("surface")!);
    const commands = fabric.dispatchCommand.mock.calls
      .filter(([, command]) => focusCommands.has(command))
      .map(([node, name, args]) => ({ tag: node.tag, name, args }));
    fabric.dispatchCommand.mockClear();
    const target = targetId === undefined ? undefined : find(targetId)?.tag;
    write(prefix + "-send", { tree, commands, action, target, closeTag: find("close")?.tag });
    const frame = await read(prefix + "-receive", timeout);
    await fabric.dispatchBatch(
      frame.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag) ?? previous.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    await waitFrame();
    const name = (tag: number) =>
      nodes.get(tag)?.props?.testID ?? previous.get(tag)?.props?.testID ?? tag;
    const result = {
      beforeCommands: name(frame.beforeCommands),
      before: name(frame.before),
      focus: name(frame.focus),
      touchMode: frame.touchMode,
      closeAttached: frame.closeAttached,
      closeShown: frame.closeShown,
      commands: commands.map(({ tag, ...command }) => ({
        ...command,
        target: name(tag),
        destination:
          command.args.length > 0 && typeof command.args[0] === "number"
            ? name(command.args[0])
            : name(tag),
      })),
      events: frame.events.map(({ tag, type, payload }) => ({
        target: name(tag),
        type,
        key: payload.key,
        pointerType: payload.pointerType,
      })),
    };
    trace.push({ action, targetId, ...result });
    return result;
  }

  const outcomes = [];
  await packet();
  for (let round = 0; round < rounds; round++) {
    await packet("mouse-down", "trigger");
    await packet("mouse-up", "trigger");
    const opened = await packet();
    const closeTag = find("close")?.tag;
    const wasExpanded = find("trigger")?.props?.accessibilityState?.expanded === true;
    const keyboard = round === 1;
    const target = option === "outside-press" ? "outside-target" : "close";
    const down = await packet(
      keyboard ? "escape-down" : "mouse-down",
      keyboard ? undefined : target,
    );
    const up = await packet(keyboard ? "escape-up" : "mouse-up", keyboard ? undefined : target);
    const final = await packet();
    const settled = await packet();
    const close = find("close");
    const inaccessible =
      [...nodes.values()].some((node) => {
        const props = node.props as { importantForAccessibility?: string; display?: string } | null;
        return (
          (props?.importantForAccessibility === "no-hide-descendants" ||
            props?.display === "none") &&
          contains(node, close?.tag)
        );
      }) || close === undefined;
    outcomes.push({
      opened,
      closeTag,
      wasExpanded,
      down,
      up,
      final,
      settled,
      inaccessible,
      retained: Boolean(close),
    });
  }
  write(id + "-summary", { title: scenario.title, outcomes, calls: callback.mock.calls, trace });

  for (const [round, result] of outcomes.entries()) {
    expect(result.closeTag).toBeDefined();
    expect(result.wasExpanded).toBe(true);
    expect(result.inaccessible).toBe(true);
    expect(result.opened.closeShown).toBe(true);
    expect(result.settled.closeShown).toBe(false);
    expect(result.settled.closeAttached).toBe(family === "select");
    if (option === "outside-ref" || option === "outside-default") {
      expect(result.opened.focus).toBe("outside-before");
    }
    if (round === 0) {
      const target = option === "outside-press" ? "outside-target" : "close";
      expect(result.down.events).toContainEqual(
        expect.objectContaining({ target, type: "topPointerDown", pointerType: "mouse" }),
      );
    } else {
      expect([...result.down.events, ...result.up.events]).toContainEqual(
        expect.objectContaining({ key: "Escape" }),
      );
    }
    const returnCommands = [...result.final.commands, ...result.settled.commands];
    if (["false", "undefined", "callback-false"].includes(option)) {
      expect(result.settled.focus).not.toBe("trigger");
      expect(result.settled.focus).not.toBe("outside-target");
      expect(returnCommands).toEqual([]);
    } else if (option === "outside-press") {
      expect(result.settled.focus).toBe("outside-target");
      expect(returnCommands.map(({ destination }) => destination)).not.toContain("trigger");
    } else {
      const destination =
        ["ref", "element", "outside-ref"].includes(option) || round === 1
          ? "outside-target"
          : "trigger";
      expect(result.settled.focus).toBe(destination);
      expect(returnCommands).toEqual(
        expect.arrayContaining([expect.objectContaining({ destination })]),
      );
    }
    expect(result.retained).toBe(family === "select");
  }
  const expected =
    option === "type"
      ? [["mouse"], ["keyboard"]]
      : ["element", "true", "null", "undefined", "callback-false"].includes(option)
        ? [["mouse"]]
        : [];
  expect(callback.mock.calls).toEqual(expected);
});
