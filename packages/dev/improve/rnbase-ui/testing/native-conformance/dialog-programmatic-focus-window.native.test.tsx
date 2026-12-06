import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

const genericKeys = process.env.RNBASE_DIALOG_PROGRAMMATIC_GENERIC_KEYS === "true";
const fabric = createPopupWindowHarness({
  viewFocus: false,
  imperativeEvents: genericKeys,
  getBoundingClientRect: () => [0, 0, 240, 48],
});
const { AccessibilityInfo, findNodeHandle, View } =
  require("react-native") as typeof import("react-native");
const { holdFrames } =
  require("#floating-focus-replay-fixture") as typeof import("#floating-focus-replay-fixture");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { Popover } =
  require("@rnbase-ui/react/popover") as typeof import("@rnbase-ui/react/popover");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const sourceCases = [
  { id: "367-select", name: "select", source: "select" },
  { id: "367-menu", name: "keepMounted menu", source: "menu" },
  {
    id: "367-select-retained",
    name: "select (keepMounted dialog)",
    source: "select",
    retainDialog: true,
  },
  {
    id: "367-menu-unfocused",
    name: "keepMounted menu that pressing did not focus",
    source: "menu",
    unfocused: true,
  },
] as const;

type Case = {
  id: string;
  title: string;
  source: "select" | "menu" | "popover" | "opener" | "detached";
  retainDialog?: boolean;
  unfocused?: boolean;
  neutral?: boolean;
  suppressReturn?: boolean;
};

const cases: Case[] = [
  ...sourceCases.map((scene) => ({
    ...scene,
    title: `<Dialog.Popup /> › return focus when opened from a popup item › returns focus to the ${scene.name} trigger`,
  })),
  {
    id: "2066",
    title:
      "<Dialog.Root /> › returns focus to the menu trigger when a detached dialog trigger unmounts",
    source: "detached",
  },
  {
    id: "2066-neutral",
    title: "returns from a detached dialog trigger when an unrelated button is first",
    source: "detached",
    neutral: true,
  },
  {
    id: "399",
    title:
      "<Dialog.Popup /> › does not return focus to the trigger of a popover that opened by default",
    source: "popover",
  },
  {
    id: "399-neutral",
    title: "distinguishes a neutral Android fallback after blurring the default Popover opener",
    source: "popover",
    neutral: true,
  },
  {
    id: "select-neutral",
    title: "restores the Select trigger when the Window can choose an unrelated control",
    source: "select",
    neutral: true,
  },
  {
    id: "menu-neutral",
    title: "restores the unfocused Menu trigger when the Window can choose an unrelated control",
    source: "menu",
    unfocused: true,
    neutral: true,
  },
  {
    id: "real-opener",
    title: "returns focus to a real opener instead of the Android fallback",
    source: "opener",
    neutral: true,
  },
  {
    id: "real-opener-no-return",
    title: "leaves the neutral Android fallback when the real opener opts out of return focus",
    source: "opener",
    neutral: true,
    suppressReturn: true,
  },
];

type Change = (owner: "source" | "dialog", open: boolean, reason: string) => void;

function DetachedMenuDialog({ change, neutral }: { change: Change; neutral?: boolean }) {
  const [handle] = React.useState(() => Dialog.createHandle());
  return (
    <>
      {neutral && <Button testID="neutral">Unrelated</Button>}
      <Menu.Root onOpenChange={(open, details) => change("source", open, details.reason)}>
        <Menu.Trigger testID="source-trigger">Open menu</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup testID="source-popup">
              <Menu.Item testID="custom" render={<Dialog.Trigger handle={handle} />} nativeButton>
                Open dialog
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <Dialog.Root
        handle={handle}
        onOpenChange={(open, details) => change("dialog", open, details.reason)}
      >
        <Dialog.Portal>
          <Dialog.Popup testID="dialog">Dialog content</Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

function App({
  scene,
  change,
  setProgrammaticOpen,
}: {
  scene: Case;
  change: Change;
  setProgrammaticOpen: (open: () => void) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [hasOpened, setHasOpened] = React.useState(false);
  const openDialog = () => {
    setHasOpened(true);
    setOpen(true);
  };
  setProgrammaticOpen(openDialog);
  const sourceChange = (next: boolean, details: { reason: string }) =>
    change("source", next, details.reason);
  return (
    <>
      {scene.neutral && (scene.source !== "select" || hasOpened) && (
        <Button testID="neutral">Unrelated</Button>
      )}
      {scene.source === "select" ? (
        <Select.Root onOpenChange={sourceChange}>
          <Select.Trigger testID="source-trigger">Select</Select.Trigger>
          <Select.Portal>
            <Select.Positioner testID="source-positioner">
              <Select.Popup testID="source-popup">
                <Select.Item value="custom" testID="custom" onPress={openDialog}>
                  Custom
                </Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      ) : scene.source === "menu" ? (
        <Menu.Root onOpenChange={sourceChange}>
          <Menu.Trigger testID="source-trigger">Menu</Menu.Trigger>
          <Menu.Portal keepMounted>
            <Menu.Positioner testID="source-positioner">
              <Menu.Popup testID="source-popup">
                <Menu.Item testID="custom" onPress={openDialog}>
                  Custom
                </Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      ) : scene.source === "popover" ? (
        <Popover.Root defaultOpen onOpenChange={sourceChange}>
          <Popover.Trigger testID="source-trigger">Tip</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner testID="source-positioner">
              <Popover.Popup testID="source-popup">
                <Popover.Close testID="got-it">Got it</Popover.Close>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      ) : (
        <Button testID="source-trigger" onPress={openDialog}>
          Open
        </Button>
      )}
      <Dialog.Root
        open={open}
        onOpenChange={(next, details) => {
          change("dialog", next, details.reason);
          setOpen(next);
        }}
      >
        <Dialog.Portal keepMounted={scene.retainDialog}>
          <Dialog.Popup testID="dialog" finalFocus={scene.suppressReturn ? false : undefined}>
            <Dialog.Close testID="close">Close</Dialog.Close>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

type NativeFrame = {
  focus: number;
  before: number;
  beforeCommands: number;
  focusTimeline: [stage: string, from: number, to: number][];
  focusAncestors: number[];
  visibleTags: number[];
  hit: number;
  events: { tag: number; type: string; payload: { key?: string; focusedTag?: number } }[];
  rejectedCommands: unknown[];
  keyInput?: { action: number; keyCode: number; source: number; downTime: number };
  observedHosts?: Record<number, { identity: number; attached: boolean; shown: boolean }>;
  windowFocused: boolean;
  genericKeys: boolean;
  imperativeFocus: boolean;
};
type FrameTrace = NativeFrame & {
  label: string;
  tags: Record<string, number | null>;
  commands: ReturnType<typeof takePopupFocusCommands>;
  accessibilityFocus: (number | null)[];
  callbacks: Parameters<Change>[];
};

const exchange = process.env.RNBASE_DIALOG_PROGRAMMATIC_FOCUS_EXCHANGE;
const filter = new RegExp(process.env.RNBASE_DIALOG_PROGRAMMATIC_FOCUS_FILTER ?? ".");
const selected = cases.filter(({ id }) => filter.test(id));
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const observed = [
  "source-trigger",
  "source-popup",
  "custom",
  "got-it",
  "dialog",
  "close",
  "neutral",
];

function write(name: string, value: unknown) {
  const file = join(exchange!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

async function read(name: string): Promise<NativeFrame> {
  const file = join(exchange!, name + ".json");
  const deadline = Date.now() + 60_000;
  while (!existsSync(file) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return JSON.parse(readFileSync(file, "utf8"));
}

beforeAll(() => {
  if (exchange) write("scenarios", { ids: selected.map(({ id }) => id) });
});

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

(exchange ? test : test.skip).each(selected)(
  "$title",
  async (scene) => {
    const frames = holdFrames();
    const accessibility = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    const callbacks: Parameters<Change>[] = [];
    const trace: FrameTrace[] = [];
    let openDialog: (() => void) | undefined;
    let index = 0;
    let observedTransition = 0;
    const detached = scene.source === "detached";
    const trackedHosts = new Set<number>();
    let nodes = new Map<number, PopupWindowNode>();

    async function packet(
      label: string,
      action?: string,
      target?: string,
      key?: string,
    ): Promise<FrameTrace> {
      const previous = nodes;
      nodes = new Map();
      const tree = projectPopupWindow(find("surface")!, nodes);
      const commands = takePopupFocusCommands(fabric);
      const tags = Object.fromEntries(observed.map((part) => [part, find(part)?.tag ?? null]));
      const name = `${scene.id}-${index++}`;
      if (detached) Object.values(tags).forEach((tag) => tag != null && trackedHosts.add(tag));
      write(`${name}-send`, {
        observeHosts: detached ? [...trackedHosts] : undefined,
        tree,
        commands,
        action,
        key,
        target: target && tags[target],
        observeTags: Object.values(tags).filter((tag) => tag != null),
      });
      const result = await read(`${name}-receive`);
      await fabric.dispatchBatch(
        result.events.flatMap(({ tag, type, payload }) => {
          const node = nodes.get(tag) ?? previous.get(tag);
          return node ? [{ node, type, payload }] : [];
        }),
      );
      const accessibilityFocus = accessibility.mock.calls
        .splice(0)
        .flatMap(([host, event]) => (event === "focus" ? [findNodeHandle(host) ?? null] : []));
      const state = {
        label,
        ...result,
        tags,
        commands,
        accessibilityFocus,
        callbacks: [...callbacks],
      };
      trace.push(state);
      expect(state).toMatchObject({
        windowFocused: true,
        genericKeys,
        imperativeFocus: false,
        rejectedCommands: [],
      });
      return state;
    }

    async function settle(label: string) {
      let frame = await packet(label);
      for (let i = 1; i <= 4; i++) {
        await frames.next();
        frame = await packet(`${label} frame ${i}`);
      }
      return frame;
    }

    async function click(target: string) {
      const down = await packet(`${target} mouse down`, "mouse-down", target);
      const up = await packet(`${target} mouse up`, "mouse-up", target);
      expect(down.hit).toBe(down.tags[target]);
      expect(up.hit).toBe(up.tags[target]);
      return [down, up];
    }

    function scopedFocus(frames: FrameTrace[], tag: number) {
      return frames.some(
        ({ commands, focusTimeline }) =>
          commands.some(({ name, args }) => name === "focusPopupView" && args[0] === tag) &&
          focusTimeline.some(([stage, , to]) => stage === "commands" && to === tag),
      );
    }

    write(`${scene.id}-plan`, { tracePopupFocus: true, initialFocusReplay: true });
    try {
      await React.act(async () =>
        fabric.renderer.render(
          <View testID="surface" collapsable={false}>
            <PortalHost>
              {detached ? (
                <DetachedMenuDialog
                  change={(...args) => callbacks.push(args)}
                  neutral={scene.neutral}
                />
              ) : (
                <App
                  scene={scene}
                  change={(...args) => callbacks.push(args)}
                  setProgrammaticOpen={(open) => {
                    openDialog = open;
                  }}
                />
              )}
            </PortalHost>
          </View>,
          surface,
          null,
          true,
        ),
      );
      const initial = await settle("initial");
      const trigger = initial.tags["source-trigger"]!;
      if (detached) {
        await click("source-trigger");
        const menu = await settle("Menu open");
        const popup = menu.tags["source-popup"]!;
        const item = menu.tags.custom!;
        await click("custom");
        const opened = await settle("detached Dialog open");
        const dialog = opened.tags.dialog!;
        const down = await packet("Escape down", "key-down", undefined, "Escape");
        const up = await packet("Escape up", "key-up");
        const closed = await settle("Dialog closed");
        expect(menu.focus).toBe(popup);
        expect(menu.visibleTags).toEqual(expect.arrayContaining([popup, item]));
        expect(opened.visibleTags).toContain(dialog);
        expect(opened.tags.custom).toBeNull();
        expect(opened.tags["source-popup"]).toBeNull();
        expect(opened.observedHosts?.[item]).toMatchObject({ attached: false, shown: false });
        expect(opened.observedHosts?.[popup]).toMatchObject({ attached: false, shown: false });
        expect(down.keyInput).toMatchObject({ action: 0, keyCode: 111, source: 257 });
        expect(up.keyInput).toMatchObject({
          action: 1,
          keyCode: 111,
          downTime: down.keyInput?.downTime,
        });
        expect(opened.focus).toBe(dialog);
        expect(up.events).toContainEqual(
          expect.objectContaining({
            type: "topHardwareKey",
            payload: expect.objectContaining({ key: "Escape", focusedTag: dialog }),
          }),
        );
        expect(closed.tags.dialog).toBeNull();
        expect(closed.observedHosts?.[dialog]).toMatchObject({ attached: false, shown: false });
        expect(closed.focus).toBe(trigger);
        expect(closed.observedHosts?.[trigger]).toMatchObject({
          identity: initial.observedHosts?.[trigger]?.identity,
          attached: true,
          shown: true,
        });
        if (scene.neutral) {
          const moves = trace
            .slice(trace.indexOf(up))
            .flatMap(({ focusTimeline }) => focusTimeline);
          expect(moves).toContainEqual(["mount", -1, initial.tags.neutral]);
          expect(moves).toContainEqual(["commands", initial.tags.neutral, trigger]);
        }
        expect(callbacks).toEqual([
          ["source", true, "trigger-press"],
          ["source", false, "item-press"],
          ["dialog", true, "trigger-press"],
          ["dialog", false, "escape-key"],
        ]);
        return;
      }
      if (scene.source === "popover") {
        expect(initial.visibleTags).toContain(initial.tags["got-it"]);
        await packet("focus Popover Close", "focus-from-touch", "got-it");
        await click("got-it");
        const popoverClosed = await settle("default Popover closed");
        expect(popoverClosed.tags["source-popup"]).toBeNull();
        const blurred = await packet(
          "blur native focus before opening Dialog",
          "clear-window-focus",
        );
        expect(blurred.focusTimeline).toContainEqual(["action", blurred.before, -1]);
        expect(blurred.focus).toBe(-1);
        observedTransition = trace.length;
        await React.act(async () => {
          openDialog?.();
        });
      } else if (scene.source === "opener") {
        expect(
          (await packet("focus real opener", "focus-from-touch", "source-trigger")).focus,
        ).toBe(trigger);
        const openedFrom = await packet("real opener click", "view-click", "source-trigger");
        expect(openedFrom.focus).toBe(trigger);
      } else {
        if (scene.unfocused && initial.focus !== -1) {
          await packet("blur the source before its unfocused press", "clear-window-focus");
        } else if (!scene.unfocused) {
          expect(
            (await packet("focus source trigger", "focus-from-touch", "source-trigger")).focus,
          ).toBe(trigger);
        }
        const press = await click("source-trigger");
        if (scene.unfocused) {
          const focusedTags = press.flatMap(({ focus, focusTimeline, events }) => [
            focus,
            ...focusTimeline.map(([, , to]) => to),
            ...events.filter(({ type }) => type === "topFocus").map(({ tag }) => tag),
          ]);
          expect(focusedTags).not.toContain(trigger);
        }
        const sourceOpen = await settle("source open");
        expect(sourceOpen.visibleTags).toContain(sourceOpen.tags.custom);
        await click("custom");
      }

      const opened = await settle("Dialog open");
      expect(opened.visibleTags).toContain(opened.tags.dialog);
      if (scene.source === "menu" || scene.source === "select") {
        if (scene.source === "menu") expect(opened.tags["source-popup"]).not.toBeNull();
        expect(opened.visibleTags).not.toContain(opened.tags["source-popup"]);
      }
      const down = await packet("Escape down", "key-down", undefined, "Escape");
      const up = await packet("Escape up", "key-up");
      const closing = trace.length;
      const closed = await settle("Dialog closed");
      expect(down.keyInput).toMatchObject({ action: 0, keyCode: 111, source: 257 });
      expect(up.keyInput).toMatchObject({
        action: 1,
        keyCode: 111,
        downTime: down.keyInput?.downTime,
      });
      const close = opened.tags.close!;
      expect(down.before).toBe(close);
      expect(opened.focus).toBe(close);
      expect(scopedFocus(trace.slice(0, trace.indexOf(down)), close)).toBe(true);
      expect(
        [...down.events, ...up.events].filter(({ type }) => type === "topHardwareKey"),
      ).toMatchObject([{ payload: { key: "Escape", focusedTag: close } }]);
      expect(callbacks.filter(([owner]) => owner === "dialog")).toEqual([
        ["dialog", false, "escape-key"],
      ]);
      expect(closed.tags.dialog !== null).toBe(Boolean(scene.retainDialog));
      expect(closed.visibleTags).not.toContain(closed.tags.dialog);
      const afterEscape = trace.slice(closing);
      if (scene.source === "popover") {
        const fromOpen = trace.slice(observedTransition);
        // The Popover trigger can remount when the portal tree changes.
        const triggers = new Set(trace.map(({ tags }) => tags["source-trigger"]));
        const requested = fromOpen.flatMap(({ commands, accessibilityFocus }) => [
          ...commands.map(({ tag, args }) => args[0] ?? tag),
          ...accessibilityFocus,
        ]);
        for (const tag of triggers) {
          if (tag != null) expect(requested).not.toContain(tag);
        }
        const fallback = scene.neutral ? closed.tags.neutral : closed.tags["source-trigger"];
        expect(closed.focus).toBe(fallback);
        expect(afterEscape.flatMap(({ focusTimeline }) => focusTimeline)).toContainEqual([
          "mount",
          -1,
          fallback,
        ]);
      } else if (scene.suppressReturn) {
        expect(closed.focus).toBe(closed.tags.neutral);
        expect(scopedFocus(afterEscape, trigger)).toBe(false);
      } else {
        expect(closed.focus).toBe(trigger);
        if (scene.neutral) expect(scopedFocus(afterEscape, trigger)).toBe(true);
      }
    } finally {
      write(`${scene.id}-${index}-send`, { action: "done" });
      write(`${scene.id}-trace`, { title: scene.title, trace });
    }
  },
  180_000,
);
