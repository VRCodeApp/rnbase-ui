import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

jest.setTimeout(180_000);

const fabric = createPopupWindowHarness({ getBoundingClientRect: () => [0, 0, 120, 48] });
const { View } = require("react-native") as typeof import("react-native");
const { Tooltip } =
  require("@rnbase-ui/react/tooltip") as typeof import("@rnbase-ui/react/tooltip");
const { PreviewCard } =
  require("@rnbase-ui/react/preview-card") as typeof import("@rnbase-ui/react/preview-card");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const exchange = process.env.RNBASE_HOVER_POPUP_ESCAPE_EXCHANGE;
const surface = 1;
const find = (id: string) => fabric.find(surface, id);

const originals = [
  {
    family: "tooltip",
    title: "<Tooltip.Root /> › close requests › reports the active trigger for an Escape close",
  },
  {
    family: "preview-card",
    title: "<PreviewCard.Root /> › close requests › reports the active trigger for an Escape close",
  },
] as const;
const trials = originals.flatMap(({ family, title }) => [
  { id: family + "-default", title, family, variant: "default" },
  {
    id: family + "-retained-cancel",
    title: family + " cancels delayed hover after Escape retains the popup",
    family,
    variant: "retained-cancel",
  },
  {
    id: family + "-retained-reopen",
    title: family + " reopens the same popup after Escape and a full hover delay",
    family,
    variant: "retained-reopen",
  },
  {
    id: family + "-hover",
    title: family + " closes from its hovered and Tab-focused trigger",
    family,
    variant: "hover",
  },
  {
    id: family + "-veto",
    title: family + " preserves the hovered popup when its focused trigger vetoes Escape",
    family,
    variant: "veto",
  },
  {
    id: family + "-another-host",
    title: family + " does not use Escape from a separate PortalHost",
    family,
    variant: "another-host",
  },
]);

type Frame = {
  focus: number;
  focusClass: string | null;
  genericKeys: boolean;
  hit: number;
  visibleTags: number[];
  events: { tag: number; type: string; payload: { key?: string; pointerType?: string } }[];
  rejectedCommands: unknown[];
};

function write(name: string, value: unknown) {
  const path = join(exchange!, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read(name: string): Promise<Frame> {
  const path = join(exchange!, name + ".json");
  const deadline = Date.now() + 120_000;
  while (!existsSync(path) && Date.now() < deadline) {
    await wait(10);
  }
  return JSON.parse(readFileSync(path, "utf8"));
}

beforeAll(() => {
  if (exchange) write("scenarios", { ids: trials.map(({ id }) => id) });
});

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  jest.useRealTimers();
});

(exchange ? test : test.skip).each(trials)("$title", async ({ id, title, family, variant }) => {
  const Popup = family === "tooltip" ? Tooltip : PreviewCard;
  const retained = variant === "retained-cancel" || variant === "retained-reopen";
  if (retained) {
    jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] });
  }
  const actions = React.createRef<{ close(): void; unmount(): void }>();
  const trigger = React.createRef<React.ComponentRef<typeof Tooltip.Trigger>>();
  const changes: { open: boolean; reason: string; activeTrigger: boolean }[] = [];
  const changed = (
    open: boolean,
    details: { reason: string; trigger?: unknown; preventUnmountOnClose(): void },
  ) => {
    if (retained && !open) details.preventUnmountOnClose();
    changes.push({
      open,
      reason: details.reason,
      activeTrigger: details.trigger === trigger.current,
    });
  };
  const triggerKeys: string[] = [];
  const defaultOpen = retained || variant === "default" || variant === "another-host";
  write(id + "-plan", { initialFocusReplay: true });
  await React.act(async () => {
    fabric.renderer.render(
      <View testID="scene">
        <PortalHost>
          {!defaultOpen && <View testID="before" focusable />}
          <Popup.Root defaultOpen={defaultOpen} actionsRef={actions} onOpenChange={changed}>
            <Popup.Trigger
              {...(family === "preview-card" ? { href: "#" } : {})}
              delay={retained ? 100 : 0}
              testID="trigger"
              ref={trigger}
              onKeyDown={(event) => {
                const key = event.nativeEvent.key;
                triggerKeys.push(key);
                if (variant === "veto" && key === "Escape") event.preventDefault();
              }}
            >
              Trigger
            </Popup.Trigger>
            <Popup.Portal>
              <Popup.Positioner>
                <Popup.Popup
                  testID="popup"
                  style={retained ? ({ open }) => ({ opacity: open ? 1 : 0 }) : undefined}
                >
                  Content
                </Popup.Popup>
              </Popup.Positioner>
            </Popup.Portal>
          </Popup.Root>
        </PortalHost>
        {variant === "another-host" && (
          <PortalHost>
            <View testID="outside" focusable />
          </PortalHost>
        )}
      </View>,
      surface,
      null,
      true,
    );
  });

  const trace: { action?: string; target?: string; key?: string; frame: Frame }[] = [];
  let sequence = 0;
  let observedPopupTag: number | undefined;
  async function dispatch(action?: string, target?: string, key?: string) {
    const packet = `${id}-${sequence++}`;
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("scene")!, nodes);
    write(packet + "-send", {
      tree,
      commands: takePopupFocusCommands(fabric),
      action,
      target: target && find(target)!.tag,
      key,
      observeTags: observedPopupTag == null ? [] : [observedPopupTag],
    });
    const frame = await read(packet + "-receive");
    trace.push({ action, target, key, frame });
    await fabric.dispatchBatch(
      frame.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    return frame;
  }

  try {
    expect(trigger.current).not.toBeNull();
    const triggerTag = find("trigger")!.tag;
    let expectedFocus = -1;
    if (!defaultOpen) {
      const preceding = await dispatch("focus", "before");
      expect(preceding.focus).toBe(find("before")!.tag);
      expect(find("popup")).toBeUndefined();
      const hover = await dispatch("hover", "trigger");
      expect(hover.hit).toBe(triggerTag);
      expect(hover.events).toContainEqual(
        expect.objectContaining({
          tag: triggerTag,
          type: "topPointerEnter",
          payload: expect.objectContaining({ pointerType: "mouse" }),
        }),
      );
      expect(changes).toEqual([{ open: true, reason: "trigger-hover", activeTrigger: true }]);
      await dispatch("key-down", undefined, "Tab");
      const entered = await dispatch("key-up");
      expect(entered.focus).toBe(triggerTag);
      expect(entered.focusClass).toBe("ReactViewGroup");
      expectedFocus = triggerTag;
    } else if (variant === "another-host") {
      expectedFocus = find("outside")!.tag;
      expect((await dispatch("focus", "outside")).focus).toBe(expectedFocus);
    }

    const popupTag = find("popup")!.tag;
    observedPopupTag = popupTag;
    const open = await dispatch();
    expect(open.visibleTags).toContain(popupTag);
    if (retained) expect(find("popup")?.props?.opacity).toBe(1);
    expect(open.focus).toBe(expectedFocus);
    const beforeEscape = changes.slice();
    if (defaultOpen) expect(beforeEscape).toEqual([]);

    await dispatch("key-down", undefined, "Escape");
    const release = await dispatch("key-up");
    const after = await dispatch();
    expect(after.focus).toBe(expectedFocus);
    expect(trace.flatMap(({ frame }) => frame.rejectedCommands)).toEqual([]);
    if (variant === "veto" || variant === "another-host") {
      expect(changes).toEqual(beforeEscape);
      expect(after.visibleTags).toContain(popupTag);
      if (variant === "veto")
        expect(triggerKeys.filter((key) => key === "Escape")).toEqual(["Escape"]);
    } else {
      expect(changes).toEqual([
        ...beforeEscape,
        { open: false, reason: "escape-key", activeTrigger: true },
      ]);
      if (retained) {
        expect(release.events.filter(({ payload }) => payload.key === "Escape")).toEqual([
          expect.objectContaining({ type: "topKeyDown" }),
        ]);
        expect(find("popup")?.tag).toBe(popupTag);
        expect(find("popup")?.props?.opacity).toBe(0);
        const hover = await dispatch("hover", "trigger");
        expect(hover.hit).toBe(triggerTag);
        expect(hover.events).toContainEqual(
          expect.objectContaining({
            type: "topPointerEnter",
            tag: triggerTag,
            payload: expect.objectContaining({ pointerType: "mouse" }),
          }),
        );
        await React.act(async () => jest.advanceTimersByTimeAsync(99));
        expect(changes).toHaveLength(1);
        expect(find("popup")?.props?.opacity).toBe(0);
        if (variant === "retained-cancel") await React.act(async () => actions.current!.close());
        await React.act(async () => jest.advanceTimersByTimeAsync(1));
        const reopened = variant === "retained-reopen";
        const expected = [{ open: false, reason: "escape-key", activeTrigger: true }];
        if (reopened) expected.push({ open: true, reason: "trigger-hover", activeTrigger: true });
        expect(changes).toEqual(expected);
        expect(find("popup")?.props?.opacity).toBe(reopened ? 1 : 0);
        await React.act(async () => jest.advanceTimersByTimeAsync(100));
        expect(changes).toEqual(expected);
        expect(find("popup")?.tag).toBe(popupTag);
        expect(find("popup")?.props?.opacity).toBe(reopened ? 1 : 0);
      } else {
        expect(after.visibleTags).not.toContain(popupTag);
        expect(find("popup")).toBeUndefined();
      }
    }
  } finally {
    write(id + "-summary", { id, title, variant, changes, triggerKeys, trace });
    write(`${id}-${sequence}-send`, { action: "done" });
  }
});
