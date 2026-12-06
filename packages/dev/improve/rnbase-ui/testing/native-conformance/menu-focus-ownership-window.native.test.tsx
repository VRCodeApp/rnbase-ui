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

const generic = process.env.RNBASE_MENU_FOCUS_STOCK_FLAGS === "false";
const pointerEvents = process.env.RNBASE_MENU_FOCUS_POINTER_EVENTS !== "false";
const viewFocus = generic && process.env.RNBASE_MENU_FOCUS_VIEW_FOCUS !== "false";
const fabric = createPopupWindowHarness({
  getBoundingClientRect: () => [24, 48, 144, 48],
  viewFocus,
  imperativeEvents: generic,
});
const { Pressable, Text, TextInput, View } =
  require("react-native") as typeof import("react-native");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { Popover } =
  require("@rnbase-ui/react/popover") as typeof import("@rnbase-ui/react/popover");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
type Change = NonNullable<React.ComponentProps<typeof Menu.Root>["onOpenChange"]>;

const exchange = process.env.RNBASE_MENU_FOCUS_OWNERSHIP_EXCHANGE;
const surface = 1;
const node = (id: string) => fabric.find(surface, id);
const triggerControl = "trigger-release-veto";
type Scenario =
  | "boundary-veto"
  | "boundary-list"
  | "boundary-horizontal"
  | "boundary-first"
  | "boundary-last"
  | "boundary-button"
  | "trigger-modal"
  | "trigger-nonmodal"
  | typeof triggerControl
  | "hidden-trigger"
  | "hidden-trigger-live"
  | "autofocus"
  | "no-autofocus"
  | "ignored"
  | "canceled"
  | "backward"
  | "forward"
  | "modified"
  | "nested-switch"
  | "nested-escape";
const {
  selected,
}: {
  selected: { id: Scenario; suite: string; title: string }[];
} = require("#menu-focus-window-cases");

function NestedMenu({ onParentChange }: { onParentChange: () => void }) {
  const [handle] = React.useState(() => Menu.createHandle<number>());
  return (
    <Popover.Root defaultOpen onOpenChange={onParentChange}>
      <Popover.Trigger testID="parent-trigger">Popover</Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner>
          <Popover.Popup testID="parent-popup">
            <Menu.Trigger handle={handle} id="menu-trigger-1" testID="trigger" payload={1}>
              Menu 1
            </Menu.Trigger>
            <Menu.Trigger handle={handle} id="menu-trigger-2" testID="second" payload={2}>
              Menu 2
            </Menu.Trigger>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
      <Menu.Root handle={handle}>
        {({ payload }) => (
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup testID="popup">
                <Menu.Item testID={`item-${payload}`}>{`Item ${payload}`}</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        )}
      </Menu.Root>
    </Popover.Root>
  );
}

function DialogWithMenu({ live, onMenuChange }: { live: boolean; onMenuChange: Change }) {
  const [showTemplate, setShowTemplate] = React.useState(true);
  const trigger = <Dialog.Trigger testID="create">Create</Dialog.Trigger>;
  return (
    <Dialog.Root>
      {live ? (
        <View accessibilityLiveRegion="polite" testID="live">
          {trigger}
        </View>
      ) : (
        trigger
      )}
      <Dialog.Portal>
        <Dialog.Popup testID="dialog">
          <View testID="step" style={showTemplate ? undefined : { display: "none" }}>
            <Menu.Root onOpenChange={onMenuChange}>
              <Menu.Trigger testID="trigger">Template</Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup testID="popup">
                    <Menu.Item testID="item" onClick={() => setShowTemplate(false)}>
                      Blank
                    </Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </View>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Parts({
  prefix = "",
  other = false,
  rename,
  hidden = false,
  onPointerUp,
}: {
  prefix?: string;
  other?: boolean;
  rename?: () => void;
  hidden?: boolean;
  onPointerUp?: React.ComponentProps<typeof Menu.Trigger>["onPointerUp"];
}) {
  return (
    <>
      <Menu.Trigger
        testID={prefix + "trigger"}
        style={hidden ? { display: "none" } : undefined}
        onPointerUp={onPointerUp}
      >
        <Text>{other ? "Other" : rename ? "Actions" : "Toggle"}</Text>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner>
          <Menu.Popup testID={prefix + "popup"}>
            <Menu.Item testID={prefix + "item"} onClick={rename}>
              <Text>{rename ? "Rename" : "Item"}</Text>
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </>
  );
}

function RenameFixture({
  autofocus,
  onChange,
  onOther,
  onRename,
  onComplete,
}: {
  autofocus: boolean;
  onChange: Change;
  onOther: Change;
  onRename: () => void;
  onComplete: (open: boolean) => void;
}) {
  const [renaming, setRenaming] = React.useState(false);
  const pending = React.useRef(false);
  return (
    <>
      <Menu.Root onOpenChange={onOther}>
        <Parts prefix="other-" other />
      </Menu.Root>
      {renaming && (
        <TextInput
          testID="name"
          accessibilityLabel="Name"
          autoFocus={autofocus}
          showSoftInputOnFocus={false}
        />
      )}
      <Menu.Root
        onOpenChange={onChange}
        onOpenChangeComplete={(open) => {
          onComplete(open);
          if (!open && pending.current) {
            pending.current = false;
            setRenaming(true);
          }
        }}
      >
        <Parts
          hidden={renaming}
          rename={() => {
            pending.current = true;
            onRename();
          }}
        />
      </Menu.Root>
    </>
  );
}

function KeyFixture({ id, onChange }: { id: Scenario; onChange: Change }) {
  const [open, setOpen] = React.useState(false);
  if (id === "trigger-modal" || id === "trigger-nonmodal" || id === triggerControl) {
    return (
      <>
        <Pressable testID="before" accessibilityRole="button" focusable>
          <Text>Before</Text>
        </Pressable>
        <Menu.Root modal={id === "trigger-modal"} onOpenChange={onChange}>
          <Parts
            onPointerUp={id === triggerControl ? (event) => event.preventDefault() : undefined}
          />
        </Menu.Root>
      </>
    );
  }
  return (
    <>
      <Menu.Root
        modal={id === "canceled" || id === "modified" || id === "backward"}
        open={id === "ignored" ? open : undefined}
        defaultOpen={id === "canceled" || id === "modified" || id === "backward"}
        onOpenChange={(next, details) => {
          if (id === "canceled" && !next) details.cancel();
          if (id === "ignored" && details.reason !== "focus-out") setOpen(next);
          onChange(next, details);
        }}
      >
        <Parts />
      </Menu.Root>
      {id === "forward" && <TextInput testID="next" showSoftInputOnFocus={false} />}
    </>
  );
}

type NativeEvent = {
  tag: number;
  type: string;
  payload: {
    key?: string;
    shiftKey?: boolean;
    ctrlKey?: boolean;
    pointerType?: string;
    focusedTag?: number;
    menuTabTarget?: number;
  };
};
type Frame = {
  beforeCommands: number;
  before: number;
  focus: number;
  focusClass: string;
  focusIdentity: number;
  focusAccepted?: boolean;
  pointerEvents: boolean;
  mouseInput: {
    action: string;
    source: number;
    buttons: number;
    x: number;
    y: number;
    downTime: number;
  }[];
  accessibility?: Record<
    string,
    {
      identity: number;
      focused: boolean;
      expand: boolean;
      collapse: boolean;
      expandedTag: boolean | null;
    }
  >;
  observedHosts?: Record<
    string,
    {
      identity: number;
      attached: boolean;
      shown: boolean;
      accessibilityHiddenBy?: number;
      liveRegion?: number;
    }
  >;
  hit: number;
  visibleTags: number[];
  genericKeys: boolean;
  imperativeFocus: boolean;
  imperativeEvents: boolean;
  windowFocused: boolean;
  focusTimeline: [string, number, number][];
  events: NativeEvent[];
  keyInput?: {
    action: number;
    keyCode: number;
    source: number;
    metaState: number;
    downTime: number;
    canceled: boolean;
  };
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
  write("scenarios", { ids: selected.map(({ id }) => id) });
});
afterEach(async () => {
  finish?.();
  finish = undefined;
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  jest.restoreAllMocks();
});

async function replay(id: Scenario) {
  const log = (open: boolean, details: Parameters<Change>[1]) => [
    open,
    details.reason,
    details.isCanceled,
  ];
  const change = jest.fn(log);
  const other = jest.fn(log);
  const rename = jest.fn();
  const complete = jest.fn();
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
  const boundary = id.startsWith("boundary-");
  const Items = id === "boundary-list" ? Menu.List : React.Fragment;
  const customDown = jest.fn();
  const highlights = new Map<string, boolean>();
  const focusRefs = new Map<string, { focus(): void }>();
  const bind = (id: string) => (host: { focus(): void } | null) => {
    if (host) focusRefs.set(id, host);
    else focusRefs.delete(id);
  };
  const hidesTrigger = id === "hidden-trigger" || id === "hidden-trigger-live";
  const renameCase = id === "autofocus" || id === "no-autofocus";
  const nested = id === "nested-switch" || id === "nested-escape";
  const parentChange = jest.fn();
  const triggerCase = id === "trigger-modal" || id === "trigger-nonmodal" || id === triggerControl;
  write(id + "-plan", { menuFocusOwnershipReplay: true, tracePopupFocus: true });
  await React.act(async () =>
    fabric.renderer.render(
      <View testID="surface">
        <PortalHost>
          {boundary ? (
            <Menu.Root
              onOpenChange={change}
              orientation={id === "boundary-horizontal" ? "horizontal" : "vertical"}
            >
              <Menu.Trigger testID="trigger" ref={bind("trigger")}>
                Open
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup testID="popup">
                    <Pressable
                      testID="custom"
                      ref={bind("custom")}
                      accessibilityRole={id === "boundary-button" ? "button" : "link"}
                      focusable
                      onKeyDown={(event) => {
                        customDown(event.nativeEvent.key);
                        if (id === "boundary-veto") event.stopPropagation();
                      }}
                    >
                      <Text>{id === "boundary-button" ? "Custom" : "Profile"}</Text>
                    </Pressable>
                    <Items>
                      {["One", "Two", "Three"].map((title) => (
                        <Menu.Item
                          testID={title}
                          ref={bind(title)}
                          key={title}
                          className={(state) => {
                            highlights.set(title, state.highlighted);
                            return undefined;
                          }}
                        >
                          {title}
                        </Menu.Item>
                      ))}
                    </Items>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          ) : hidesTrigger ? (
            <DialogWithMenu live={id === "hidden-trigger-live"} onMenuChange={change} />
          ) : nested ? (
            <NestedMenu onParentChange={parentChange} />
          ) : renameCase ? (
            <RenameFixture
              autofocus={id === "autofocus"}
              onChange={change}
              onOther={other}
              onRename={rename}
              onComplete={complete}
            />
          ) : (
            <KeyFixture id={id} onChange={change} />
          )}
        </PortalHost>
      </View>,
      surface,
      null,
      true,
    ),
  );

  let index = 0;
  const names = new Map<number, string>();
  let nodes = new Map<number, PopupWindowNode>();
  const trace: Awaited<ReturnType<typeof packet>>[] = [];
  finish = () => {
    write(id + "-" + index + "-send", { action: "done" });
    write(id + "-summary", { id, generic, viewFocus, pointerEvents, trace });
  };
  async function packet(
    label: string,
    input: {
      action?: string;
      target?: string;
      key?: string;
      extraModifiers?: number;
      canceled?: boolean;
    } = {},
  ) {
    const prefix = id + "-" + index++;
    const previous = nodes;
    nodes = new Map();
    const tree = projectPopupWindow(node("surface")!, nodes, [
      "autoFocus",
      "accessibilityLiveRegion",
    ]);
    for (const [tag, view] of nodes) {
      if (typeof view.props?.testID === "string") names.set(tag, view.props.testID);
    }
    const name = (tag: number) => names.get(tag) ?? tag;
    const { target, ...parameters } = input;
    const commands = takePopupFocusCommands(fabric, ["focusMenuTabTarget"]);
    const triggerTag = node("trigger")?.tag;
    const secondTag = nested ? node("second")?.tag : undefined;
    write(prefix + "-send", {
      tree,
      commands,
      ...parameters,
      target: target && node(target)?.tag,
      observeTags: [...names.keys()],
      ...(!renameCase &&
        triggerTag != null && {
          observeAccessibility: secondTag == null ? [triggerTag] : [triggerTag, secondTag],
        }),
      ...((triggerCase || hidesTrigger || boundary) && { observeHosts: [...names.keys()] }),
      ...(hidesTrigger && { observeHostLiveRegion: true }),
    });
    const frame = await read(prefix + "-receive", index === 1 ? 150_000 : 45_000);
    await fabric.dispatchBatch(
      frame.events.flatMap(({ tag, type, payload }) => {
        const view = nodes.get(tag) ?? previous.get(tag);
        return view ? [{ node: view, type, payload }] : [];
      }),
    );
    return {
      label,
      input,
      ...frame,
      owner: name(frame.focus),
      beforeCommands: name(frame.beforeCommands),
      before: name(frame.before),
      hit: name(frame.hit),
      visible: frame.visibleTags.map(name),
      focusTimeline: frame.focusTimeline.map(([phase, from, to]) => [phase, name(from), name(to)]),
      events: frame.events.map(({ tag, type, payload }) => ({
        target: name(tag),
        type,
        payload,
      })),
      commands: commands.map(({ tag, name: command, args }) => ({
        target: name(tag),
        command,
        args,
      })),
      expanded: node("trigger")?.props?.accessibilityState?.expanded,
      triggerAccessibility: triggerTag == null ? undefined : frame.accessibility?.[triggerTag],
      secondAccessibility: secondTag == null ? undefined : frame.accessibility?.[secondTag],
      hosts: Object.fromEntries(
        Object.entries(frame.observedHosts ?? {}).map(([tag, host]) => [name(Number(tag)), host]),
      ),
      popup: Boolean(node("popup")),
      ...(boundary && {
        highlighted: [...highlights].filter(([, active]) => active).map(([title]) => title),
      }),
      callbacks: change.mock.results.map(({ value }) => value),
      otherCallbacks: other.mock.results.map(({ value }) => value),
      completion: complete.mock.calls.map(([open]) => open),
      renames: rename.mock.calls.length,
    };
  }

  async function record(...args: Parameters<typeof packet>) {
    const frame = await packet(...args);
    trace.push(frame);
    expect(frame.windowFocused).toBe(true);
    expect(frame.genericKeys).toBe(generic);
    expect(frame.imperativeFocus).toBe(viewFocus);
    expect(frame.imperativeEvents).toBe(generic);
    expect(frame.pointerEvents).toBe(pointerEvents);
    expect(frame.rejectedCommands).toEqual([]);
    return frame;
  }
  async function settle(label: string) {
    for (let count = 1; count <= 4; count++) {
      const callbacks = [...pending.values()];
      pending.clear();
      frameTime += 16;
      await React.act(async () => {
        for (const run of callbacks) run(frameTime);
      });
      await record(label + " frame " + count);
    }
    return trace.at(-1)!;
  }
  async function click(target: string) {
    const down = await record(target + " primary press", { action: "mouse-down", target });
    const held = id === triggerControl ? await settle("Held opening") : undefined;
    const up = await record(target + " primary release", { action: "mouse-up", target });
    expect(down.hit).toBe(target);
    expect(up.hit).toBe(target);
    const release = pointerEvents ? "topClick" : "topTouchEnd";
    expect(up.events).toContainEqual(expect.objectContaining({ target, type: release }));
    return { down, up, held };
  }
  async function key(
    keyName: string,
    options: { extraModifiers?: number; canceled?: boolean } = {},
  ) {
    const down = await record(keyName + " down", {
      action: "key-down",
      key: keyName,
      extraModifiers: options.extraModifiers,
    });
    const up = await record(keyName + " up", { action: "key-up", canceled: options.canceled });
    expect(down.keyInput).toMatchObject({ action: 0, source: 257, canceled: false });
    expect(up.keyInput).toMatchObject({
      action: 1,
      source: 257,
      downTime: down.keyInput?.downTime,
      keyCode: down.keyInput?.keyCode,
      metaState: down.keyInput?.metaState,
      canceled: options.canceled ?? false,
    });
    return { down, up, settled: await settle(keyName) };
  }

  const initial = await record("initial commit");
  if (boundary) {
    const openLast = id === "boundary-last" || id === "boundary-list";
    const arrow = id === "boundary-horizontal" ? "ArrowLeft" : openLast ? "ArrowUp" : "ArrowDown";
    const first = arrow === "ArrowDown" ? "One" : "Three";
    async function focus(target: string) {
      if (viewFocus) await React.act(async () => focusRefs.get(target)!.focus());
      const frame = await record(
        "Focus " + target,
        viewFocus ? {} : { action: "focus-from-touch", target },
      );
      if (!viewFocus) expect(frame.focusAccepted).toBe(true);
      expect(frame.owner).toBe(target);
      expect(frame.focusIdentity).toBe(frame.hosts[target]!.identity);
      return settle(target + " focused");
    }
    if (id === "boundary-button") {
      await click("trigger");
      await settle("Menu opened");
      await focus("One");
      expect((await key("ArrowDown")).settled.owner).toBe("Two");
    } else {
      await focus("trigger");
      const opened = await key(openLast ? "ArrowUp" : "Enter");
      expect(opened.settled.highlighted).toEqual([id === "boundary-horizontal" ? "One" : first]);
    }
    const custom = await focus("custom");
    expect(custom.owner).toBe("custom");
    if (id !== "boundary-button") {
      expect(custom.highlighted).toEqual([id === "boundary-horizontal" ? "One" : first]);
    }
    const entry = await key(arrow);
    expect(entry.down.before).toBe("custom");
    expect(customDown.mock.calls).toEqual([[arrow]]);
    if (id === "boundary-veto") {
      expect(entry.settled.owner).toBe("custom");
      expect(entry.settled.focusIdentity).toBe(custom.focusIdentity);
      expect(entry.settled.highlighted).toEqual([first]);
      return;
    }
    expect(entry.settled.owner).toBe(first);
    expect(entry.settled.focusIdentity).toBe(custom.hosts[first]!.identity);
    if (id !== "boundary-button") {
      const next = await key(arrow);
      expect(next.settled.owner).toBe("Two");
      expect(next.settled.focusIdentity).toBe(custom.hosts.Two!.identity);
    }
    return;
  }
  if (hidesTrigger) {
    await click("create");
    const dialog = await settle("Dialog opened");
    await click("trigger");
    const menu = await settle("Menu opened");
    await click("item");
    const closed = await settle("Menu closed and Template hidden");
    expect(dialog.visible).toEqual(expect.arrayContaining(["dialog", "trigger"]));
    expect(menu.visible).toContain("item");
    expect(closed.callbacks).toEqual([
      [true, "trigger-press", false],
      [false, "item-press", false],
    ]);
    expect(closed.popup).toBe(false);
    expect(closed.hosts.item).toMatchObject({ attached: false, shown: false });
    expect(closed.hosts.trigger).toMatchObject({ attached: true, shown: false });
    expect(closed.hosts.dialog).toMatchObject({
      identity: dialog.hosts.dialog.identity,
      shown: true,
    });
    expect(closed.owner).not.toBe("create");
    if (id === "hidden-trigger-live") {
      expect(initial.hosts.live).toMatchObject({ liveRegion: 1, shown: true });
      expect(initial.hosts.live?.accessibilityHiddenBy).toBeUndefined();
      expect(closed.hosts.live).toMatchObject({ liveRegion: 1, shown: true });
    }
    return;
  }
  if (nested) {
    const before = await settle("Parent open");
    const closed = { expandedTag: false, expand: true, collapse: false };
    const opened = { expandedTag: true, expand: false, collapse: true };
    const parent = node("parent-popup")!.tag;
    await click("trigger");
    const first = await settle("First trigger opened");
    expect(first.visible).toContain("item-1");
    await click("second");
    const switched = await settle("Second trigger opened");
    expect(switched.visible).toEqual(expect.arrayContaining(["parent-popup", "item-2"]));
    expect(switched.visible).not.toContain("item-1");
    expect(node("parent-popup")!.tag).toBe(parent);
    expect(parentChange).not.toHaveBeenCalled();
    if (id === "nested-switch") {
      expect(before.triggerAccessibility).toMatchObject(closed);
      expect(before.secondAccessibility).toMatchObject(closed);
      expect(first.triggerAccessibility).toMatchObject(opened);
      expect(first.secondAccessibility).toMatchObject(closed);
      expect(switched.triggerAccessibility).toMatchObject({
        ...closed,
        identity: before.triggerAccessibility!.identity,
      });
      expect(switched.secondAccessibility).toMatchObject({
        ...opened,
        identity: before.secondAccessibility!.identity,
      });
    } else {
      expect(switched.owner).toBe("popup");
      const menuClosed = (await key("Escape")).settled;
      expect(menuClosed.owner).toBe("second");
      expect(menuClosed.focusIdentity).toBe(before.secondAccessibility!.identity);
      expect(menuClosed.popup).toBe(false);
      expect(menuClosed.visible).toContain("parent-popup");
      expect(parentChange).not.toHaveBeenCalled();
      const parentClosed = (await key("Escape")).settled;
      expect(parentClosed.owner).toBe("parent-trigger");
      expect(parentClosed.visible).not.toContain("parent-popup");
      expect(parentChange).toHaveBeenCalledTimes(1);
      expect(parentChange).toHaveBeenCalledWith(
        false,
        expect.objectContaining({ reason: "escape-key" }),
      );
    }
    return;
  }
  if (triggerCase) {
    const { down, up, held } = await click("trigger");
    const opened = await settle("Menu opening");
    const requested = await record("Request focus on the open trigger", {
      action: "focus",
      target: "trigger",
    });
    const trigger = await settle("Open trigger");
    const shifted = await key("Shift+Tab");
    expect(initial.triggerAccessibility).toMatchObject({
      expandedTag: false,
      expand: true,
      collapse: false,
    });
    expect(down.mouseInput).toEqual([
      expect.objectContaining({ action: "ACTION_DOWN", source: 8194, buttons: 1 }),
    ]);
    expect(up.mouseInput).toEqual([
      expect.objectContaining({ action: "ACTION_UP", source: 8194, buttons: 0 }),
    ]);
    expect(up.mouseInput[0]).toMatchObject({
      x: down.mouseInput[0].x,
      y: down.mouseInput[0].y,
      downTime: down.mouseInput[0].downTime,
    });
    expect(down.events.some(({ type }) => type === "topPointerDown")).toBe(pointerEvents);
    expect(up.events.some(({ type }) => type === "topPointerUp")).toBe(pointerEvents);
    expect(up.events.some(({ type }) => type === "topClick")).toBe(pointerEvents);
    expect(down.callbacks).toEqual(pointerEvents ? [[true, "trigger-press", false]] : []);
    const openingOwner = id === triggerControl || !pointerEvents ? "item" : "popup";
    if (held) {
      expect(held.owner).toBe("item");
      expect(held.focusIdentity).toBe(opened.focusIdentity);
    }
    expect(opened.owner).toBe(openingOwner);
    expect(opened.focusIdentity).toBe(opened.hosts[openingOwner]?.identity);
    expect(opened.callbacks).toEqual([[true, "trigger-press", false]]);
    expect(opened.triggerAccessibility).toMatchObject({
      expandedTag: true,
      expand: false,
      collapse: true,
    });
    expect(requested.focusAccepted).toBe(true);
    expect(trigger).toMatchObject({
      owner: "trigger",
      expanded: true,
      popup: true,
      callbacks: [[true, "trigger-press", false]],
      triggerAccessibility: { expandedTag: true, focused: true, expand: false, collapse: true },
    });
    expect(trigger.focusIdentity).toBe(initial.triggerAccessibility?.identity);
    expect(trigger.hosts.popup?.identity).toBe(opened.hosts.popup?.identity);
    expect(shifted.down.keyInput).toMatchObject({ keyCode: 61, metaState: 1 });
    expect(shifted.down.before).toBe("trigger");
    expect(shifted.down.owner).toBe("before");
    expect(shifted.up.focusIdentity).toBe(initial.hosts.before?.identity);
    expect(shifted.settled).toMatchObject({
      owner: "before",
      expanded: false,
      popup: false,
      callbacks: [
        [true, "trigger-press", false],
        [false, "focus-out", false],
      ],
      triggerAccessibility: { expandedTag: false, expand: true, collapse: false },
    });
    expect(shifted.settled.focusIdentity).toBe(initial.hosts.before?.identity);
    expect(shifted.settled.hosts.popup?.attached ?? false).toBe(false);
    return;
  }
  if (renameCase) {
    await click("other-trigger");
    const openedOther = await settle("Other opening");
    expect(openedOther.visible).toContain("other-item");
    const otherClosed = (await key("Escape")).settled;
    expect(otherClosed.visible).not.toContain("other-item");
    expect(otherClosed.owner).toBe("other-trigger");
    await click("trigger");
    const opened = await settle("Actions opening");
    expect(opened.visible).toContain("item");
    expect(opened.visible).not.toContain("name");
    await click("item");
    const closed = await settle("Rename close and editor mount");
    expect(closed.renames).toBe(1);
    expect(closed.callbacks).toEqual([
      [true, "trigger-press", false],
      [false, "item-press", false],
    ]);
    expect(closed.otherCallbacks).toEqual([
      [true, "trigger-press", false],
      [false, "escape-key", false],
    ]);
    expect(closed.completion).toEqual([true, false]);
    expect(closed.visible).toContain("name");
    expect(closed.visible).not.toContain("trigger");
    expect(closed.visible).not.toContain("item");
    expect(closed.popup).toBe(false);
    const mounted = trace.find(({ visible }) => visible.includes("name"))!;
    const editorMount = mounted.focusTimeline.some(
      ([phase, , to]) => phase === "mount" && to === "name",
    );
    if (id === "autofocus") {
      expect(editorMount).toBe(true);
      expect(mounted.beforeCommands).toBe("name");
      expect(mounted.events).toContainEqual(
        expect.objectContaining({ type: "topFocus", target: "name" }),
      );
      expect(closed.owner).toBe("name");
      expect(closed.focusClass).toBe("ReactEditText");
      expect(closed.focusIdentity).toBe(mounted.focusIdentity);
    } else {
      expect(editorMount).toBe(false);
      expect(closed.owner).not.toBe("name");
    }
    return;
  }

  if (id === "ignored" || id === "forward") await click("trigger");
  const opened = await settle("Menu opening");
  const tabStart =
    id === "forward" && opened.owner === "popup" ? (await key("ArrowDown")).settled : opened;
  expect(tabStart.owner).toBe(id === "forward" ? "item" : "popup");
  expect(opened.expanded).toBe(true);
  expect(opened.triggerAccessibility).toMatchObject({
    expandedTag: true,
    expand: false,
    collapse: true,
  });
  const keyName = id === "forward" ? "Tab" : "Shift+Tab";
  // Ctrl+Shift+Tab is outside Menu's hardware navigation scope.
  const shifted = await key(
    keyName,
    id === "modified" ? { extraModifiers: 4096, canceled: true } : { canceled: id === "backward" },
  );
  expect(shifted.down.before).toBe(tabStart.owner);
  const requests = (frame: typeof opened) =>
    frame.callbacks.filter(([, reason]) => reason === "focus-out");
  const bridgeTabs = (frame: typeof opened) =>
    frame.events.filter(({ type, payload }) => type === "topHardwareKey" && payload.key === "Tab");
  if (id === "modified") {
    expect(bridgeTabs(shifted.down)).toEqual([]);
    expect(bridgeTabs(shifted.up)).toEqual([]);
    expect(requests(shifted.settled)).toEqual([]);
    expect(shifted.settled.focusIdentity).toBe(opened.focusIdentity);
    expect(shifted.settled.expanded).toBe(true);
    const normal = await key("Shift+Tab");
    expect(requests(normal.settled)).toEqual([[false, "focus-out", false]]);
    expect(normal.settled.owner).toBe("trigger");
    expect(normal.settled.popup).toBe(false);
    return;
  }
  expect(shifted.down.keyInput).toMatchObject({ keyCode: 61, metaState: id === "forward" ? 0 : 1 });
  expect(bridgeTabs(shifted.down)).toEqual([
    expect.objectContaining({
      payload: expect.objectContaining({
        focusedTag:
          id === "forward" ? trace.find((frame) => frame.owner === "item")?.focus : opened.focus,
        menuTabTarget: expect.any(Number),
        shiftKey: id !== "forward",
      }),
    }),
  ]);
  expect(bridgeTabs(shifted.up)).toEqual([]);
  const close = [false, "focus-out", id === "canceled"];
  expect(requests(shifted.down)).toEqual([close]);
  expect(requests(shifted.up)).toEqual([close]);
  expect(requests(shifted.settled)).toEqual([close]);
  if (id === "canceled") {
    expect(shifted.settled.focusIdentity).toBe(opened.focusIdentity);
    expect(shifted.settled.expanded).toBe(true);
    expect(shifted.settled.triggerAccessibility).toMatchObject({
      expandedTag: true,
      collapse: true,
    });
    expect(shifted.settled.popup).toBe(true);
  } else if (id === "ignored") {
    expect(shifted.settled.owner).toBe("trigger");
    expect(shifted.settled.expanded).toBe(true);
    expect(shifted.settled.triggerAccessibility).toMatchObject({
      expandedTag: true,
      focused: true,
      collapse: true,
    });
    const navigated = (await key("ArrowDown")).settled;
    expect(navigated.owner).toBe("item");
    const escaped = (await key("Escape")).settled;
    expect(escaped.popup).toBe(false);
    expect(escaped.expanded).toBe(false);
    expect(escaped.owner).toBe("trigger");
    expect(escaped.focusIdentity).toBe(shifted.settled.focusIdentity);
    expect(escaped.callbacks).toEqual([
      [true, "trigger-press", false],
      close,
      [false, "escape-key", false],
    ]);
  } else {
    expect(shifted.settled.owner).toBe(id === "forward" ? "next" : "trigger");
    expect(shifted.settled.popup).toBe(false);
    expect(shifted.settled.expanded).toBe(false);
  }
}

for (const { id, suite, title } of selected) {
  const [family, section] = suite.split(" › ");
  describe(family!, () => {
    const register = () => {
      test(title, () => replay(id));
    };
    if (section) describe(section, register);
    else register();
  });
}
