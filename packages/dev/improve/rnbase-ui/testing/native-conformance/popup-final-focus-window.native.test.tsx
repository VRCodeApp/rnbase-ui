import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
} from "#popup-window-fabric";

jest.setTimeout(180_000);

const fabric = createPopupWindowHarness({
  getBoundingClientRect: ({ props }) =>
    props?.testID === "trigger" ? [24, 48, 144, 48] : [24, 112, 180, 48],
});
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
  | "outside-press-false"
  | "click-veto"
  | "close-veto"
  | "keep-open"
  | "hover"
  | "hover-default"
  | "hover-disabled"
  | "hover-submenu-disabled"
  | "nested-false"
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
  ...(
    [
      ["outside-press-false", "keeps focus on the editor that dismisses a non-modal Menu"],
      ["click-veto", "keeps an item focused when its click vetoes closure"],
      ["close-veto", "keeps an item focused when the Menu root vetoes closure"],
      ["keep-open", "keeps an item focused when closeOnClick is false"],
      ["hover", "focuses an item hovered with no mouse button down"],
      [
        "hover-default",
        "<Menu.Root /> › prop: highlightItemOnHover › highlights an item on mouse move by default",
      ],
      [
        "hover-disabled",
        "<Menu.Root /> › prop: highlightItemOnHover › does not highlight items from mouse movement when disabled",
      ],
      [
        "hover-submenu-disabled",
        "<Menu.Root /> › prop: highlightItemOnHover › does not highlight submenu triggers from mouse enter when disabled",
      ],
      ["nested-false", "closes both Menus without assigning focus to an outside editor"],
    ] as const
  ).map(([option, title]) => ({ id: "menu-" + option, family: "menu" as const, option, title })),
];

function staysOpen(option: Option) {
  return ["click-veto", "close-veto", "keep-open", "hover"].includes(option);
}

function HoverMenu({
  option,
  onHighlight,
}: {
  option: Option;
  onHighlight: (
    targetMatched: boolean,
    reason: string,
    label: string | undefined,
    event: unknown,
  ) => void;
}) {
  const target = React.useRef<React.ComponentRef<typeof Menu.Item>>(null);
  const highlightStyle = ({ highlighted }: { highlighted: boolean }) => ({
    opacity: highlighted ? 0.75 : 1,
  });
  return (
    <View testID="surface">
      <PortalHost>
        <Menu.Root
          open
          {...(option !== "hover-default" && { highlightItemOnHover: false })}
          onItemHighlighted={(item, details) =>
            onHighlight(
              item != null && item === target.current,
              details.reason,
              details.label,
              details.event,
            )
          }
        >
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup testID="popup">
                {option === "hover-submenu-disabled" ? (
                  <Menu.SubmenuRoot>
                    <Menu.SubmenuTrigger ref={target} testID="hover-target" style={highlightStyle}>
                      Submenu
                    </Menu.SubmenuTrigger>
                    <Menu.Portal>
                      <Menu.Positioner>
                        <Menu.Popup>
                          <Menu.Item>Nested item</Menu.Item>
                        </Menu.Popup>
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.SubmenuRoot>
                ) : (
                  <>
                    <Menu.Item testID="start">Item 1</Menu.Item>
                    <Menu.Item testID="hover-target" ref={target} style={highlightStyle}>
                      Item 2
                    </Menu.Item>
                    <Menu.Item testID="last">Item 3</Menu.Item>
                  </>
                )}
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </PortalHost>
    </View>
  );
}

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
      : option === "false" ||
          option === "outside-press-false" ||
          option === "nested-false" ||
          staysOpen(option)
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
    const item = (
      <Menu.Item
        testID="close"
        closeOnClick={option !== "keep-open"}
        onClick={(event) => {
          if (option === "click-veto") event.preventBaseUIHandler();
        }}
      >
        {close}
      </Menu.Item>
    );
    content = (
      <Menu.Root
        modal={option !== "outside-press-false"}
        onOpenChange={(next, details) => {
          if (!next && option === "close-veto") details.cancel();
        }}
      >
        <Menu.Trigger testID="trigger">{open}</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup testID="popup" finalFocus={finalFocus}>
              {option === "hover" && <Menu.Item testID="start">Start</Menu.Item>}
              {option === "nested-false" ? (
                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger testID="submenu-trigger" delay={0} closeDelay={1000}>
                    Submenu
                  </Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner>
                      <Menu.Popup finalFocus={false}>{item}</Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
              ) : (
                item
              )}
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
  hit: number;
  focus: number;
  before: number;
  beforeCommands: number;
  touchMode: boolean;
  closeAttached: boolean;
  closeShown: boolean;
  windowFocused: boolean;
  focusClass: string | null;
  genericKeys: boolean;
  focusTimeline: [phase: string, from: number, to: number][];
  events: Record[];
};
function contains(node: Node, tag: number | undefined): boolean {
  return node.tag === tag || node.children.some((child) => contains(child, tag));
}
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
  const nested = option === "nested-false";
  const hoverMenu = option.startsWith("hover-");
  const highlights = jest.fn();
  write(id + "-plan", {
    packets: hoverMenu ? 5 : 1 + rounds * 7 + (nested ? 3 : 0),
    tracePopupFocus: true,
  });
  fabric.dispatchCommand.mockClear();
  await React.act(async () =>
    fabric.renderer.render(
      hoverMenu ? (
        <HoverMenu option={option} onHighlight={highlights} />
      ) : (
        <Fixture scenario={scenario} callback={callback} />
      ),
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
    const tree = projectPopupWindow(find("surface")!, nodes);
    const commands = takePopupFocusCommands(fabric);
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
      hit: name(frame.hit),
      beforeCommands: name(frame.beforeCommands),
      before: name(frame.before),
      focus: name(frame.focus),
      touchMode: frame.touchMode,
      closeAttached: frame.closeAttached,
      closeShown: frame.closeShown,
      windowFocused: frame.windowFocused,
      focusClass: frame.focusClass,
      genericKeys: frame.genericKeys,
      focusTimeline: frame.focusTimeline.map(([phase, from, to]) => [phase, name(from), name(to)]),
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

  if (hoverMenu) {
    await packet();
    const opened = await packet();
    highlights.mockClear();
    const move = await packet("hover", "hover-target");
    await packet();
    const settled = await packet();
    const opacity = (find("hover-target")?.props as { opacity?: number } | null)?.opacity;
    expect([0.75, 1]).toContain(opacity);
    expect(move.hit).toBe("hover-target");
    const active = opacity === 0.75;
    write(id + "-summary", {
      trace,
      opened,
      settled,
      active,
      highlights: highlights.mock.calls.map(([matched, reason, label, event]) => ({
        matched,
        reason,
        label,
        event: event?.pointerType,
      })),
    });
    if (process.env.RNBASE_POPUP_FINAL_FOCUS_POINTER_EVENTS === "false") {
      expect(
        move.events.some(
          (event) => event.type === "topPointerEnter" || event.type === "topPointerMove",
        ),
      ).toBe(false);
      expect(settled.focus).toBe(opened.focus);
      expect(settled.focus).not.toBe("hover-target");
      expect(active).toBe(false);
      expect(highlights).not.toHaveBeenCalled();
      return;
    }
    expect(move.events).toContainEqual(
      expect.objectContaining({
        target: "hover-target",
        type: "topPointerEnter",
        pointerType: "mouse",
      }),
    );
    if (option === "hover-default") {
      expect(move.events).toContainEqual(
        expect.objectContaining({
          target: "hover-target",
          type: "topPointerMove",
          pointerType: "mouse",
        }),
      );
      expect(settled.focus).toBe("hover-target");
      expect(active).toBe(true);
      expect(highlights).toHaveBeenLastCalledWith(
        true,
        "pointer",
        "Item 2",
        expect.objectContaining({ pointerType: "mouse" }),
      );
    } else {
      expect(settled.focus).not.toBe("hover-target");
      if (option === "hover-submenu-disabled") expect(active).toBe(false);
      expect(highlights).not.toHaveBeenCalledWith(
        true,
        "pointer",
        expect.anything(),
        expect.anything(),
      );
    }
    return;
  }

  const outcomes = [];
  await packet();
  for (let round = 0; round < rounds; round++) {
    await packet("mouse-down", "trigger");
    await packet("mouse-up", "trigger");
    if (nested) {
      await packet();
      await packet("hover", "submenu-trigger");
      await packet();
    }
    const opened = await packet();
    const closeTag = find("close")?.tag;
    const wasExpanded = find("trigger")?.props?.accessibilityState?.expanded === true;
    const wasSubmenuExpanded =
      find("submenu-trigger")?.props?.accessibilityState?.expanded === true;
    const keyboard = round === 1;
    const target =
      option === "outside-press"
        ? "outside-target"
        : option === "outside-press-false"
          ? "outside-before"
          : "close";
    const down = await packet(
      keyboard ? "escape-down" : option === "hover" ? "hover" : "mouse-down",
      keyboard ? undefined : target,
    );
    const up = await packet(
      keyboard ? "escape-up" : option === "hover" ? undefined : "mouse-up",
      keyboard ? undefined : target,
    );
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
      target,
      closeTag,
      wasExpanded,
      wasSubmenuExpanded,
      down,
      up,
      final,
      settled,
      inaccessible,
      retained: Boolean(close),
      menuRetained: Boolean(find("popup")),
    });
  }
  write(id + "-summary", { title: scenario.title, outcomes, calls: callback.mock.calls, trace });

  for (const [round, result] of outcomes.entries()) {
    expect(result.closeTag).toBeDefined();
    expect(result.wasExpanded).toBe(true);
    expect(result.opened.closeShown).toBe(true);
    expect(result.settled.windowFocused).toBe(true);
    if (nested) {
      expect(result.wasSubmenuExpanded).toBe(true);
      expect(result.menuRetained).toBe(false);
    }
    if (staysOpen(option)) {
      expect(result.inaccessible).toBe(false);
      expect(result.settled.closeShown).toBe(true);
      expect(result.settled.closeAttached).toBe(true);
      expect(result.settled.focusClass).toBe("ReactViewGroup");
      if (option === "hover") {
        expect(result.opened.focus).toBe("popup");
        expect(result.down.events).toContainEqual(
          expect.objectContaining({
            target: "close",
            type: "topPointerEnter",
            pointerType: "mouse",
          }),
        );
        expect(result.up.commands).toEqual([
          expect.objectContaining({ name: "focusMenuTarget", destination: "close" }),
        ]);
        expect(result.settled.focus).toBe("close");
      } else {
        expect(result.settled.focus).toBe("close");
        expect(result.up.events).toContainEqual(
          expect.objectContaining({ target: "close", type: "topClick", pointerType: "mouse" }),
        );
        if (option === "keep-open") {
          expect(result.up.before).toBe("close");
        } else {
          expect(result.up.focus).toBe(-1);
        }
      }
      continue;
    }
    expect(result.inaccessible).toBe(true);
    expect(result.settled.closeShown).toBe(false);
    expect(result.settled.closeAttached).toBe(family === "select");
    if (option === "outside-ref" || option === "outside-default") {
      expect(result.opened.focus).toBe("outside-before");
    }
    if (round === 0) {
      expect(result.down.events).toContainEqual(
        expect.objectContaining({
          target: result.target,
          type: "topPointerDown",
          pointerType: "mouse",
        }),
      );
    } else {
      expect([...result.down.events, ...result.up.events]).toContainEqual(
        expect.objectContaining({ key: "Escape" }),
      );
    }
    const returnCommands = [...result.final.commands, ...result.settled.commands];
    if (["false", "undefined", "callback-false", "nested-false"].includes(option)) {
      expect(returnCommands).toEqual([]);
      if (family === "select") {
        expect(result.settled.focus).not.toBe("trigger");
        expect(result.settled.focus).not.toBe("outside-target");
      } else {
        expect(result.settled.focus).toBe(-1);
        expect(result.settled.focusClass).toBeNull();
      }
      if (family === "menu" && (option === "false" || nested)) {
        const openedFocus = nested ? "submenu-trigger" : "popup";
        expect(result.opened.focus).toBe(openedFocus);
        expect(result.down.focus).toBe(-1);
        expect(result.down.focusTimeline).toEqual([["action", openedFocus, -1]]);
        expect(result.up.commands).toEqual([]);
        expect(result.up.focus).toBe(-1);
        expect(result.up.focusTimeline).toEqual([]);
        expect(result.final.focusTimeline).toEqual([]);
      }
    } else if (option === "outside-press" || option === "outside-press-false") {
      expect(result.settled.focus).toBe(result.target);
      expect(result.settled.focusClass).toBe("ReactEditText");
      expect(returnCommands.map(({ destination }) => destination)).not.toContain("trigger");
      if (option === "outside-press-false") {
        expect(result.up.before).toBe(-1);
        expect(result.up.focusTimeline).toEqual([["action", -1, "outside-before"]]);
      }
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
