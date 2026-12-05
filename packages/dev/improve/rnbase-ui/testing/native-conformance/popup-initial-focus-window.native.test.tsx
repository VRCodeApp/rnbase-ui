import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

jest.setTimeout(180_000);

const fabric = createPopupWindowHarness({ getBoundingClientRect: () => [24, 48, 144, 48] });
const { Text, TextInput, View } = require("react-native") as typeof import("react-native");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { Drawer } = require("@rnbase-ui/react/drawer") as typeof import("@rnbase-ui/react/drawer");
const { Popover } =
  require("@rnbase-ui/react/popover") as typeof import("@rnbase-ui/react/popover");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const families = ["dialog-modal", "dialog-non-modal", "popover"] as const;
const originals = [
  ["default", 78, "focuses the first focusable element by default"],
  ["ref", 87, "focuses the element of a ref"],
  ["element", 98, "focuses the right element when a function returns an element"],
  ["true", 98, "focuses the right element when a function returns true"],
  ["null", 98, "focuses the right element when a function returns null"],
  ["false", 131, "does not move focus when `false`"],
  [
    "undefined",
    144,
    "passes the interaction type to a function, and does nothing when it returns undefined",
  ],
  ["close", 194, "is not called again when the popup closes"],
] as const;
const controls = [
  ["eligibility", "skips noneditable and hidden hosts before the wrapped stock editor"],
  ["button-first", "focuses the registered Button rendered as a stock View before the editor"],
  ["view-ref", "focuses the explicit stock View ref"],
  ["nested-owner", "leaves stock editors alone when a nested popup owns dismissal"],
  ["later-focus", "preserves native focus that reached the other editor during the opening frames"],
  ["close-pending", "cancels the deferred stock-editor command when the popup closes"],
  ["touch-default", "does not move input focus to a stock editor on a touch opening"],
  ["trigger-escape", "lets the focused trigger cancel Escape before normal popup dismissal"],
] as const;
const sharedCases = families.flatMap((family) => {
  const file = family === "popover" ? "popover/popup/PopoverPopup" : "dialog/popup/DialogPopup";
  const invocation =
    family === "popover"
      ? "<Popover.Popup />"
      : `<Dialog.Popup /> › ${family === "dialog-modal" ? "modal" : "non-modal"}`;
  return [
    ...originals.map(([variant, line, title]) => ({
      id: `${family}-${variant}`,
      family,
      variant,
      line,
      title: `src/${file}.test.tsx › ${invocation} › prop: initialFocus › ${title}`,
    })),
    ...controls.map(([variant, title]) => ({
      id: `${family}-${variant}`,
      family,
      variant,
      line: null,
      title: `${invocation} › ${title}`,
    })),
  ];
});
const drawerCases = [
  {
    id: "drawer-default",
    family: "drawer",
    variant: "default",
    line: 97,
    title:
      "src/drawer/popup/DrawerPopup.test.tsx › <Drawer.Popup /> › defaults initial focus to the popup element",
  },
  ...(
    [
      ["prior-editor", "focuses the popup itself when the preceding editor held focus"],
      ["inline", "focuses an inline popup without a PortalHost"],
      ["touch", "leaves the nested editor unfocused after touch activation"],
      ["keyboard", "preserves trigger focus after stock Enter activation"],
      ["imperative", "keeps the preceding editor focused on Drawer.Handle.open"],
      ["sibling", "keeps focus in a sibling popup that owns dismissal before the opening frame"],
    ] as const
  ).map(([suffix, title]) => ({
    id: `drawer-default-${suffix}`,
    family: "drawer" as const,
    variant: "default" as const,
    line: null,
    title: `<Drawer.Popup /> › ${title}`,
  })),
  {
    id: "drawer-false",
    family: "drawer",
    variant: "false",
    line: 124,
    title:
      "src/drawer/popup/DrawerPopup.test.tsx › <Drawer.Popup /> › leaves focus on the trigger when initial focus is disabled",
  },
  {
    id: "drawer-ref",
    family: "drawer",
    variant: "ref",
    line: null,
    title: "<Drawer.Popup /> › moves focus to the explicit editor when initial focus is enabled",
  },
] as const;
const triggerOriginals = [
  { family: "dialog-non-modal", part: "Dialog", stock: 35, custom: 59 },
  { family: "popover", part: "Popover", stock: 48, custom: 71 },
] as const;
const triggerCases = triggerOriginals.flatMap(({ family, part, ...lines }) => {
  const file = `src/${part.toLowerCase()}/trigger/${part}Trigger.test.tsx`;
  return (["stock", "custom"] as const).flatMap((host) =>
    [true, false].map((disabled) => ({
      family,
      variant: "trigger-traversal" as const,
      custom: host === "custom",
      disabled,
      id: `${family}-trigger-${host}-${disabled ? "disabled" : "enabled"}`,
      line: disabled ? lines[host] : null,
      title: disabled
        ? `${file} › <${part}.Trigger /> › prop: disabled › ${host === "custom" ? "custom element" : "disables the " + part.toLowerCase()}`
        : `<${part}.Trigger /> › ${host} enabled trigger takes Tab and opens`,
    })),
  );
});
const cases = [...sharedCases, ...drawerCases, ...triggerCases];
type Scenario = (typeof cases)[number];
type TriggerKeyDown = NonNullable<React.ComponentProps<typeof Dialog.Trigger>["onKeyDown"]>;
type InitialFocus = React.ComponentProps<typeof Dialog.Popup>["initialFocus"];
type Interaction = Parameters<Extract<InitialFocus, (...args: never[]) => unknown>>[0];

function Fixture({
  scenario,
  callback,
  onTriggerKeyDown,
  onOuterOpenChange,
  onNestedOpenChange,
  drawerHandle,
  siblingHandle,
}: {
  scenario: Scenario;
  callback: (type: Interaction) => void;
  onTriggerKeyDown: TriggerKeyDown;
  onOuterOpenChange: (open: boolean, details: { reason: string }) => void;
  onNestedOpenChange: (open: boolean, details: { reason: string }) => void;
  drawerHandle?: ReturnType<typeof Drawer.createHandle>;
  siblingHandle?: ReturnType<typeof Dialog.createHandle>;
}) {
  const { family, variant } = scenario;
  const firstRef = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const second = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const view = React.useRef<React.ComponentRef<typeof View>>(null);
  let initialFocus: InitialFocus;
  switch (variant) {
    case "false":
    case "trigger-escape":
      initialFocus = false;
      break;
    case "ref":
      initialFocus = second;
      break;
    case "view-ref":
      initialFocus = view;
      break;
    case "element":
    case "close":
    case "true":
    case "null":
    case "undefined":
      initialFocus = (type) => {
        callback(type);
        if (variant === "true") return true;
        if (variant === "null") return null;
        if (variant === "undefined" && type !== "keyboard") return undefined;
        return second.current;
      };
      break;
  }
  const triggerProps =
    scenario.variant === "trigger-traversal"
      ? {
          disabled: scenario.disabled,
          ...(scenario.custom ? { render: <View />, nativeButton: false } : {}),
        }
      : {};
  const first = <TextInput testID="inside-1" ref={firstRef} showSoftInputOnFocus={false} />;
  const content = (
    <>
      {variant === "nested-owner" && (
        <Dialog.Root modal={false} defaultOpen onOpenChange={onNestedOpenChange}>
          <Dialog.Portal>
            <Dialog.Popup testID="nested-popup" initialFocus={false} finalFocus={firstRef}>
              <TextInput testID="nested-editor" showSoftInputOnFocus={false} />
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      )}
      {variant === "eligibility" && (
        <>
          <TextInput testID="disabled" editable={false} />
          <View testID="hidden-parent" style={{ display: "none" }}>
            <TextInput testID="hidden" />
          </View>
        </>
      )}
      {variant === "button-first" && (
        <Button testID="button" render={<View />}>
          <Text>Inside</Text>
        </Button>
      )}
      {variant === "view-ref" && <View testID="explicit-view" ref={view} focusable />}
      {variant === "eligibility" ? <View testID="wrapper">{first}</View> : first}
      <TextInput testID="inside-2" ref={second} showSoftInputOnFocus={false} />
    </>
  );
  const Host = scenario.id === "drawer-default-inline" ? React.Fragment : PortalHost;
  return (
    <View testID="surface">
      <Host>
        {!(family === "drawer" && variant !== "default") && (
          <TextInput testID="outside-before" showSoftInputOnFocus={false} />
        )}
        {family === "popover" ? (
          <Popover.Root onOpenChange={onOuterOpenChange}>
            <Popover.Trigger testID="trigger" onKeyDown={onTriggerKeyDown} {...triggerProps}>
              <Text>Open</Text>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup testID="popup" initialFocus={initialFocus}>
                  {content}
                  <Popover.Close testID="close">
                    <Text>Close</Text>
                  </Popover.Close>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        ) : family === "drawer" ? (
          <Drawer.Root modal={false} handle={drawerHandle} onOpenChange={onOuterOpenChange}>
            <Drawer.Trigger id="drawer-trigger" handle={drawerHandle} testID="trigger">
              <Text>Open</Text>
            </Drawer.Trigger>
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup testID="popup" initialFocus={initialFocus}>
                  {variant !== "default" && <Text>Drawer</Text>}
                  {variant !== "false" && (
                    <TextInput testID="inside-2" ref={second} showSoftInputOnFocus={false} />
                  )}
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.Root>
        ) : (
          <Dialog.Root modal={family === "dialog-modal"} onOpenChange={onOuterOpenChange}>
            <Dialog.Trigger testID="trigger" onKeyDown={onTriggerKeyDown} {...triggerProps}>
              <Text>Open</Text>
            </Dialog.Trigger>
            <Dialog.Portal>
              {family === "dialog-modal" && <Dialog.Backdrop />}
              <Dialog.Popup testID="popup" initialFocus={initialFocus}>
                {content}
                <Dialog.Close testID="close">
                  <Text>Close</Text>
                </Dialog.Close>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        )}
        {siblingHandle && (
          <Dialog.Root modal={false} handle={siblingHandle}>
            <Dialog.Portal>
              <Dialog.Popup testID="sibling-popup" initialFocus={false}>
                <TextInput testID="sibling-editor" showSoftInputOnFocus={false} />
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        )}
        {family !== "drawer" && <TextInput testID="outside-target" showSoftInputOnFocus={false} />}
      </Host>
    </View>
  );
}

const exchange = process.env.RNBASE_POPUP_INITIAL_FOCUS_EXCHANGE;
const filter = new RegExp(process.env.RNBASE_POPUP_INITIAL_FOCUS_FILTER ?? ".");
const selected = cases.filter(({ id }) => filter.test(id));
const surface = 1;
const find = (id: string) => fabric.find(surface, id);

type NativeRecord = {
  tag: number;
  type: string;
  payload: { key?: string; pointerType?: string; timeStamp?: number };
};
type Frame = {
  beforeCommands: number;
  before: number;
  focus: number;
  focusClass: string | null;
  genericKeys: boolean;
  imperativeFocus?: boolean;
  imperativeEvents?: boolean;
  focusIdentity?: number;
  keyInput?: { action: number; keyCode: number; source: number };
  windowFocused?: boolean;
  targetEnabled?: boolean;
  targetShown?: boolean;
  hit?: number;
  events: NativeRecord[];
  touchMode: boolean;
  closeShown: boolean;
  closeFocusable?: boolean;
  visibleTags: number[];
  rejectedCommands: unknown[];
};

function write(name: string, value: unknown) {
  const file = join(exchange!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

async function read(name: string, timeout: number): Promise<Frame> {
  const file = join(exchange!, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(file) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return JSON.parse(readFileSync(file, "utf8"));
}

let finish: (() => void) | undefined;

beforeAll(() => {
  if (exchange) write("scenarios", { ids: selected.map(({ id }) => id) });
});
afterEach(async () => {
  if (!exchange) return;
  finish?.();
  finish = undefined;
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  jest.restoreAllMocks();
});

(exchange ? test : test.skip).each(selected)("$title", async (scenario) => {
  const { id, family, variant } = scenario;
  const drawerHandle = id === "drawer-default-imperative" ? Drawer.createHandle() : undefined;
  const siblingHandle = id === "drawer-default-sibling" ? Dialog.createHandle() : undefined;
  const callback = jest.fn<void, [Interaction]>();
  const triggerEscape = jest.fn<void, Parameters<TriggerKeyDown>>();
  const outerOpenChange = jest.fn<void, [boolean, { reason: string }]>();
  const nestedOpenChange = jest.fn<void, [boolean, { reason: string }]>();
  if (variant === "trigger-escape") {
    triggerEscape.mockImplementationOnce((event) => event.preventDefault());
  }
  function onTriggerKeyDown(event: Parameters<TriggerKeyDown>[0]) {
    if (("key" in event && event.key === "Escape") || event.nativeEvent.key === "Escape")
      triggerEscape(event);
  }
  const pending = new Map<number, FrameRequestCallback>();
  let frameId = 0;
  let frameTime = performance.now();
  jest.spyOn(globalThis, "requestAnimationFrame").mockImplementation((run) => {
    pending.set(++frameId, run);
    return frameId;
  });
  jest.spyOn(globalThis, "cancelAnimationFrame").mockImplementation((handle) => {
    if (handle != null) pending.delete(handle);
  });
  async function nextFrame() {
    const callbacks = [...pending.values()];
    pending.clear();
    frameTime += 16;
    await React.act(async () => {
      for (const run of callbacks) run(frameTime);
    });
  }

  write(id + "-plan", { initialFocusReplay: true, tracePopupFocus: family === "drawer" });
  await React.act(async () =>
    fabric.renderer.render(
      <Fixture
        scenario={scenario}
        callback={callback}
        onTriggerKeyDown={onTriggerKeyDown}
        onOuterOpenChange={outerOpenChange}
        onNestedOpenChange={nestedOpenChange}
        drawerHandle={drawerHandle}
        siblingHandle={siblingHandle}
      />,
      surface,
      null,
      true,
    ),
  );

  let index = 0;
  let nodes = new Map<number, PopupWindowNode>();
  const trace: Awaited<ReturnType<typeof packet>>[] = [];
  finish = () => {
    write(`${id}-${index}-send`, { action: "done" });
    write(id + "-summary", { ...scenario, trace });
  };
  async function packet(label: string, action?: string, target?: string, key?: string) {
    const prefix = `${id}-${index++}`;
    const previous = nodes;
    nodes = new Map();
    const tree = projectPopupWindow(find("surface")!, nodes);
    const commands = takePopupFocusCommands(fabric);
    write(prefix + "-send", {
      tree,
      commands,
      action,
      target: target && find(target)?.tag,
      key,
      closeTag: find(family === "drawer" ? "popup" : "close")?.tag,
      observeTags: [
        "disabled",
        "hidden",
        "wrapper",
        "inside-1",
        "inside-2",
        "nested-popup",
        "nested-editor",
        "sibling-popup",
        "sibling-editor",
      ].flatMap((name) => {
        const node = find(name);
        return node ? [node.tag] : [];
      }),
    });
    const frame = await read(prefix + "-receive", index === 1 ? 150_000 : 45_000);
    await fabric.dispatchBatch(
      frame.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag) ?? previous.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    const name = (tag: number) =>
      nodes.get(tag)?.props?.testID ?? previous.get(tag)?.props?.testID ?? tag;
    const result = {
      label,
      action,
      target,
      key,
      beforeCommands: name(frame.beforeCommands),
      before: name(frame.before),
      focus: name(frame.focus),
      focusClass: frame.focusClass,
      genericKeys: frame.genericKeys,
      ...(family === "drawer" && {
        imperativeFocus: frame.imperativeFocus,
        imperativeEvents: frame.imperativeEvents,
        focusIdentity: frame.focusIdentity,
        windowFocused: frame.windowFocused,
        keyInput: frame.keyInput,
      }),
      popup: Boolean(find("popup")),
      closeShown: frame.closeShown,
      ...(family === "drawer" && { closeFocusable: frame.closeFocusable }),
      touchMode: frame.touchMode,
      ...((variant === "trigger-traversal" || family === "drawer") && target === "trigger"
        ? { targetEnabled: frame.targetEnabled, targetShown: frame.targetShown, hit: frame.hit }
        : {}),
      visible: frame.visibleTags.map(name),
      calls: callback.mock.calls.map(([type]) => type),
      commands: commands.map(({ tag, name: command, args }) => ({
        command,
        target: name(tag),
        destination: typeof args[0] === "number" ? name(args[0]) : name(tag),
      })),
      rejectedCommands: frame.rejectedCommands,
      events: frame.events.map(({ tag, type, payload }) => ({
        target: name(tag),
        type,
        key: payload.key,
        pointerType: payload.pointerType,
        timeStamp: payload.timeStamp,
      })),
    };
    return result;
  }

  async function record(...args: Parameters<typeof packet>) {
    const result = await packet(...args);
    trace.push(result);
    return result;
  }

  async function settle(label: string, count = 4) {
    const frames = [];
    for (let step = 1; step <= count; step++) {
      await nextFrame();
      frames.push(await record(`${label} frame ${step}`));
    }
    return frames;
  }

  if (scenario.variant === "trigger-traversal") {
    const { disabled } = scenario;
    const trigger = find("trigger")!;
    await record("mounted");
    const before = await record("focus preceding editor", "focus", "outside-before");
    expect(before.focus).toBe("outside-before");

    if (disabled) {
      const down = await record("mouse down", "mouse-down", "trigger");
      const up = await record("mouse up", "mouse-up", "trigger");
      expect(down.targetShown).toBe(true);
      expect(down.events).toContainEqual(
        expect.objectContaining({ type: "topPointerDown", pointerType: "mouse" }),
      );
      expect(up.events).toContainEqual(
        expect.objectContaining({ type: "topPointerUp", pointerType: "mouse" }),
      );
      const closed = (await settle("after disabled press")).at(-1)!;
      expect(closed.popup).toBe(false);
      expect(outerOpenChange).not.toHaveBeenCalled();
      // Set the origin after the pointer interaction switches the Window to touch mode.
      const origin = await record("keyboard origin", "focus", "outside-before");
      expect(origin.focus).toBe("outside-before");
    }

    await record("Tab down", "key-down", undefined, "Tab");
    const tab = await record("Tab up", "key-up");
    expect(tab.focus).toBe(disabled ? "outside-target" : "trigger");
    expect(tab.popup).toBe(false);
    expect(trigger.props?.accessibilityState?.disabled).toBe(disabled);
    if (disabled) {
      await record("reverse Tab down", "key-down", undefined, "Shift+Tab");
      const reverse = await record("reverse Tab up", "key-up");
      expect(reverse.focus).toBe("outside-before");
      expect(trace.find(({ label }) => label === "mouse down")?.targetEnabled).toBe(false);
    } else {
      const down = await record("enabled mouse down", "mouse-down", "trigger");
      expect(down).toMatchObject({ targetEnabled: true, targetShown: true, hit: trigger.tag });
      await record("enabled mouse up", "mouse-up", "trigger");
      const opened = (await settle("after enabled press")).at(-1)!;
      expect(opened.popup).toBe(true);
      expect(outerOpenChange.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
        [true, "trigger-press"],
      ]);
    }
    expect(trace.flatMap(({ rejectedCommands }) => rejectedCommands)).toEqual([]);
    return;
  }
  if (family === "drawer" && variant === "default") {
    const initial = await record("mounted before opening");
    let origin = initial;
    if (id === "drawer-default-prior-editor" || drawerHandle || siblingHandle) {
      origin = await record("focus the preceding editor", "focus", "outside-before");
      expect(origin).toMatchObject({ focus: "outside-before", focusClass: "ReactEditText" });
    }
    if (drawerHandle) {
      await React.act(async () => drawerHandle.open("drawer-trigger"));
      expect(drawerHandle.isOpen).toBe(true);
    } else if (id === "drawer-default-touch") {
      await record("stock touch down", "touch-down", "trigger");
      const release = await record("stock touch up", "touch-up", "trigger");
      expect(release.events).toContainEqual(
        expect.objectContaining({ target: "trigger", type: "topClick", pointerType: "touch" }),
      );
      origin = release;
    } else if (id === "drawer-default-keyboard") {
      origin = await record("focus the trigger for Enter", "focus-from-touch", "trigger");
      expect(origin.focus).toBe("trigger");
      const down = await record("stock Enter down", "key-down", undefined, "Enter");
      const up = await record("stock Enter up", "key-up");
      expect(down.keyInput).toMatchObject({ action: 0, keyCode: 66, source: 257 });
      expect(up.keyInput).toMatchObject({ action: 1, keyCode: 66, source: 257 });
      expect(up.events).toContainEqual(
        expect.objectContaining({ target: "trigger", type: "topClick" }),
      );
      expect(down.events.some(({ type }) => type === "topKeyDown")).toBe(down.genericKeys);
      expect(up.popup).toBe(true);
    } else {
      const clicked = await record("stock programmatic trigger click", "view-click", "trigger");
      expect(clicked.events).toContainEqual(
        expect.objectContaining({ target: "trigger", type: "topClick" }),
      );
      expect(clicked.events.map(({ type }) => type)).not.toContain("topPointerDown");
      expect(clicked).toMatchObject({ popup: true, focus: origin.focus });
    }
    const mounted = await record("opening commit before animation frames");
    expect(mounted).toMatchObject({ closeShown: true, closeFocusable: false });
    expect(mounted.visible).toContain("inside-2");
    if (siblingHandle) {
      await React.act(async () => siblingHandle.open(null));
      origin = await record(
        "focus the sibling editor before Drawer focus",
        "focus",
        "sibling-editor",
      );
      expect(origin).toMatchObject({ focus: "sibling-editor", focusClass: "ReactEditText" });
    }
    const opening = await settle("opening");
    const settled = opening.at(-1)!;
    expect(settled).toMatchObject({ windowFocused: true, popup: true });
    expect(opening.map(({ focus }) => focus)).not.toContain("inside-2");
    expect(outerOpenChange.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
      [true, drawerHandle ? "imperative-action" : "trigger-press"],
    ]);
    expect(trace.flatMap(({ rejectedCommands }) => rejectedCommands)).toEqual([]);
    const requests = opening
      .flatMap(({ commands }) => commands)
      .filter(({ destination }) => destination === "popup");
    if (["drawer-default", "drawer-default-prior-editor", "drawer-default-inline"].includes(id)) {
      expect(settled).toMatchObject({ focus: "popup", focusClass: "ReactViewGroup" });
      expect(settled.focusIdentity).not.toBe(0);
      expect(opening.slice(1).map(({ focusIdentity }) => focusIdentity)).toEqual(
        Array(3).fill(settled.focusIdentity),
      );
      expect(requests).toEqual([
        expect.objectContaining({ command: "focusScriptedPopup", destination: "popup" }),
      ]);
      const editor = await record("move focus to the stock Drawer editor", "focus", "inside-2");
      expect(editor).toMatchObject({
        focus: "inside-2",
        focusClass: "ReactEditText",
        closeFocusable: false,
      });
    } else {
      expect(settled.focus).toBe(origin.focus);
      expect(settled.focusIdentity).toBe(origin.focusIdentity);
      if (id !== "drawer-default-keyboard") expect(requests).toEqual([]);
    }
    return;
  }
  const input = variant === "touch-default" ? "touch" : "mouse";
  await record("initial commit");
  const down = await record(`${input} press`, `${input}-down`, "trigger");
  const up = await record(`${input} release`, `${input}-up`, "trigger");
  const mounted = await record("opening commit before animation frames");
  const opening = await settle(
    "opening",
    ["later-focus", "close-pending"].includes(variant) ? 1 : 4,
  );
  let later;
  if (variant === "later-focus") {
    later = await record("other editor receives native focus", "focus", "inside-2");
    opening.push(...(await settle("after other editor", 3)));
  }
  let closed;
  let keyboard;
  let touch;
  async function escape(label: string) {
    await record(`${label} Escape down`, "key-down", undefined, "Escape");
    await record(`${label} Escape up`, "key-up");
    return (await settle(`${label} after Escape`)).at(-1)!;
  }
  if (variant === "close" || variant === "close-pending") {
    await record("close mouse press", "mouse-down", "close");
    await record("close mouse release", "mouse-up", "close");
    closed = (await settle("after close")).at(-1)!;
  }
  if (variant === "undefined") {
    closed = await escape("mouse");
    const enterDown = await record("Enter down", "key-down", undefined, "Enter");
    const enterUp = await record("Enter up", "key-up");
    const keyboardMount = await record("keyboard opening commit");
    const keyOpen = (await settle("keyboard opening")).at(-1)!;
    const keyClosed = await escape("keyboard");
    keyboard = { enterDown, enterUp, keyboardMount, keyOpen, keyClosed };
    const touchDown = await record("touch press", "touch-down", "trigger");
    const touchUp = await record("touch release", "touch-up", "trigger");
    const touchMount = await record("touch opening commit");
    const touchOpen = (await settle("touch opening")).at(-1)!;
    touch = { touchDown, touchUp, touchMount, touchOpen };
  }
  if (variant === "trigger-escape") {
    const canceled = await escape("canceled");
    expect(canceled.focus).toBe("trigger");
    expect(canceled.popup).toBe(true);
    expect(triggerEscape).toHaveBeenCalledTimes(1);
    closed = await escape("accepted");
    expect(triggerEscape).toHaveBeenCalledTimes(2);
  }
  if (variant === "nested-owner") {
    const nestedFocus = await record("focus nested editor", "focus", "nested-editor");
    expect(nestedFocus.focus).toBe("nested-editor");
    const nestedClosed = await escape("nested editor");
    expect(nestedClosed.visible).not.toContain("nested-editor");
    expect(nestedOpenChange.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
      [false, "escape-key"],
    ]);
    expect(outerOpenChange).not.toHaveBeenCalledWith(
      false,
      expect.objectContaining({
        reason: "escape-key",
      }),
    );
    if (family !== "popover") {
      expect(nestedClosed.popup).toBe(true);
      expect(nestedClosed.focus).toBe("inside-1");
    }
  }

  expect(down.events).toContainEqual(
    expect.objectContaining({
      target: "trigger",
      type: "topPointerDown",
      pointerType: input,
    }),
  );
  expect(down.popup).toBe(false);
  expect(up.events).toContainEqual(
    expect.objectContaining({
      target: "trigger",
      type: "topClick",
      pointerType: input,
    }),
  );
  expect(up.popup).toBe(true);
  expect(mounted.closeShown).toBe(true);
  expect(mounted.calls).toEqual([]);
  const settled = opening.at(-1)!;
  if (["default", "true", "null", "eligibility"].includes(variant)) {
    expect(opening.slice(0, 2).map(({ focus }) => focus)).toEqual([mounted.focus, mounted.focus]);
    expect(opening[2]?.events).toContainEqual(
      expect.objectContaining({ target: "inside-1", type: "topFocus" }),
    );
    expect(settled.focus).toBe("inside-1");
    expect(settled.focusClass).toBe("ReactEditText");
  }
  if (variant === "eligibility") {
    expect(mounted.visible).toEqual(["disabled", "wrapper", "inside-1", "inside-2"]);
  }
  if (["ref", "element", "close"].includes(variant)) {
    expect(opening[0]?.focus).toBe("inside-2");
    expect(settled.focus).toBe("inside-2");
    expect(settled.focusClass).toBe("ReactEditText");
  }
  if (variant === "false" || variant === "undefined" || variant === "trigger-escape") {
    expect(settled.focus).toBe("trigger");
    expect(opening.flatMap(({ commands }) => commands)).toEqual([]);
  }
  if (family === "drawer") {
    const trigger = find("trigger")!;
    expect(down).toMatchObject({ hit: trigger.tag, targetShown: true, targetEnabled: true });
    expect(up).toMatchObject({ hit: trigger.tag, targetShown: true, targetEnabled: true });
    expect(mounted.focus).toBe("trigger");
    expect(outerOpenChange.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
      [true, "trigger-press"],
    ]);
    if (variant === "false") {
      expect(find("popup")?.props).toMatchObject({ role: "dialog" });
      expect(up.focusIdentity).toBe(mounted.focusIdentity);
      expect(opening.map(({ focus }) => focus)).toEqual(Array(4).fill("trigger"));
      expect(
        [mounted, ...opening].map(({ focusIdentity, windowFocused }) => ({
          focusIdentity,
          windowFocused,
        })),
      ).toEqual(Array(5).fill({ focusIdentity: up.focusIdentity, windowFocused: true }));
    }
  }
  if (variant === "button-first") expect(settled.focus).toBe("button");
  if (variant === "view-ref") expect(settled.focus).toBe("explicit-view");
  if (variant === "nested-owner") {
    expect(settled.visible).toEqual(expect.arrayContaining(["nested-popup", "nested-editor"]));
    expect(opening.flatMap(({ commands }) => commands)).toEqual([]);
    expect(settled.focus).toBe(mounted.focus);
  }
  if (variant === "later-focus") {
    expect(later?.focus).toBe("inside-2");
    expect(settled.focus).toBe("inside-2");
    expect(opening.flatMap(({ commands }) => commands)).toEqual([]);
  }
  if (closed) {
    expect(closed.closeShown).toBe(false);
    expect(closed.popup).toBe(false);
    expect(closed.focus).toBe("trigger");
  }
  if (variant === "close-pending") {
    expect(
      trace.flatMap(({ commands }) => commands.map(({ destination }) => destination)),
    ).not.toContain("inside-1");
  }
  if (variant === "touch-default") {
    expect(["inside-1", "inside-2"]).not.toContain(settled.focus);
    expect(
      opening.flatMap(({ commands }) => commands.map(({ destination }) => destination)),
    ).not.toContain("inside-1");
  }
  if (keyboard && touch) {
    const enterEvents = [keyboard.enterDown, keyboard.enterUp].map(({ events }) =>
      events.filter(({ key }) => key === "Enter").map(({ target, type }) => ({ target, type })),
    );
    expect(enterEvents).toEqual(
      keyboard.enterDown.genericKeys
        ? [[{ target: "trigger", type: "topKeyDown" }], [{ target: "trigger", type: "topKeyUp" }]]
        : [[], []],
    );
    expect(keyboard.enterDown.popup).toBe(false);
    expect(keyboard.enterUp.events.filter(({ type }) => type === "topClick")).toEqual([
      expect.objectContaining({ target: "trigger" }),
    ]);
    expect(keyboard.enterUp.popup).toBe(true);
    expect(keyboard.keyboardMount.closeShown).toBe(true);
    expect(keyboard.keyOpen.focus).toBe("inside-2");
    expect(keyboard.keyClosed.closeShown).toBe(false);
    expect(keyboard.keyClosed.popup).toBe(false);
    expect(touch.touchDown.events).toContainEqual(
      expect.objectContaining({
        target: "trigger",
        type: "topPointerDown",
        pointerType: "touch",
      }),
    );
    expect(touch.touchMount.closeShown).toBe(true);
    expect(["inside-1", "inside-2"]).not.toContain(touch.touchOpen.focus);
    for (const openingType of ["mouse", "keyboard"]) {
      const escapeEvents = trace.flatMap(({ label, events }) =>
        label.startsWith(`${openingType} Escape `) ? events : [],
      );
      expect(escapeEvents).toContainEqual(expect.objectContaining({ key: "Escape" }));
    }
  }
  expect(trace.flatMap(({ rejectedCommands }) => rejectedCommands)).toEqual([]);
  expect(callback.mock.calls.map(([type]) => type)).toEqual(
    variant === "undefined"
      ? ["mouse", "keyboard", "touch"]
      : ["element", "true", "null", "close"].includes(variant)
        ? ["mouse"]
        : [],
  );
});
