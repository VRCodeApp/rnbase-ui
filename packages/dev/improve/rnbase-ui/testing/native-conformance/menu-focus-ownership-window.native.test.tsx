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
const viewFocus = generic && process.env.RNBASE_MENU_FOCUS_VIEW_FOCUS !== "false";
const fabric = createPopupWindowHarness({
  getBoundingClientRect: () => [24, 48, 144, 48],
  viewFocus,
  imperativeEvents: generic,
});
const { Text, TextInput, View } = require("react-native") as typeof import("react-native");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
type Change = NonNullable<React.ComponentProps<typeof Menu.Root>["onOpenChange"]>;

const exchange = process.env.RNBASE_MENU_FOCUS_OWNERSHIP_EXCHANGE;
const surface = 1;
const node = (id: string) => fabric.find(surface, id);
const popupCases = [
  [
    "autofocus",
    "keeps focus on an input that autofocuses when the trigger is hidden as the menu closes",
  ],
  ["no-autofocus", "does not focus the newly mounted editor without autofocus"],
] as const;
const rootCases = [
  ["ignored", "returns focus on Escape after a controlled root ignores a Shift+Tab close"],
  ["canceled", "keeps focus in the menu when a Shift+Tab close is canceled"],
  ["backward", "moves focus back to the trigger after an accepted Shift+Tab close"],
  ["forward", "moves focus to the next stock editor after an accepted Tab close"],
  ["modified", "leaves the popup focused when a modified Tab is outside the Menu key binding"],
] as const;
type Scenario = (typeof popupCases | typeof rootCases)[number][0];
const pattern = new RegExp(process.env.RNBASE_MENU_FOCUS_OWNERSHIP_FILTER ?? ".");
const popupTrials = popupCases.filter(([id]) => pattern.test(id));
const rootTrials = rootCases.filter(([id]) => pattern.test(id));

function Parts({
  prefix = "",
  other = false,
  rename,
  hidden = false,
}: {
  prefix?: string;
  other?: boolean;
  rename?: () => void;
  hidden?: boolean;
}) {
  return (
    <>
      <Menu.Trigger testID={prefix + "trigger"} style={hidden ? { display: "none" } : undefined}>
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
  write("scenarios", { ids: [...popupTrials, ...rootTrials].map(([id]) => id) });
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
  const renameCase = id === "autofocus" || id === "no-autofocus";
  write(id + "-plan", { menuFocusOwnershipReplay: true, tracePopupFocus: true });
  await React.act(async () =>
    fabric.renderer.render(
      <View testID="surface">
        <PortalHost>
          {renameCase ? (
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
    write(id + "-summary", { id, generic, viewFocus, trace });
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
    const tree = projectPopupWindow(node("surface")!, nodes, ["autoFocus"]);
    for (const [tag, view] of nodes) {
      if (typeof view.props?.testID === "string") names.set(tag, view.props.testID);
    }
    const name = (tag: number) => names.get(tag) ?? tag;
    const { target, ...parameters } = input;
    const commands = takePopupFocusCommands(fabric, ["focusMenuTabTarget"]);
    write(prefix + "-send", {
      tree,
      commands,
      ...parameters,
      target: target && node(target)?.tag,
      observeTags: [...names.keys()],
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
      popup: Boolean(node("popup")),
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
    const up = await record(target + " primary release", { action: "mouse-up", target });
    expect(down.hit).toBe(target);
    expect(up.hit).toBe(target);
    expect(up.events).toContainEqual(expect.objectContaining({ target, type: "topClick" }));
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

  await record("initial commit");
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
  expect(opened.expanded).toBe(true);
  const keyName = id === "forward" ? "Tab" : "Shift+Tab";
  // Ctrl+Shift+Tab is outside Menu's hardware navigation scope.
  const shifted = await key(
    keyName,
    id === "modified" ? { extraModifiers: 4096, canceled: true } : { canceled: id === "backward" },
  );
  expect(opened.owner).toBe(id === "forward" ? "item" : "popup");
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
        focusedTag: opened.focus,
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
    expect(shifted.settled.popup).toBe(true);
  } else if (id === "ignored") {
    expect(shifted.settled.owner).toBe("trigger");
    expect(shifted.settled.expanded).toBe(true);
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

if (popupTrials.length) {
  describe("<Menu.Popup />", () => {
    for (const [id, title] of popupTrials) test(title, () => replay(id));
  });
}
if (rootTrials.length) {
  describe("<Menu.Root />", () => {
    for (const [id, title] of rootTrials) test(title, () => replay(id));
  });
}
