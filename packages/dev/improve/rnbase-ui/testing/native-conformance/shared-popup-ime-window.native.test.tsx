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

const fabric = createPopupWindowHarness({ getBoundingClientRect: () => [24, 48, 144, 48] });
const { TextInput, View } = require("react-native") as typeof import("react-native");
const { registerSharedHelper } = require("#shared-upstream") as typeof import("#shared-upstream");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { AlertDialog } =
  require("@rnbase-ui/react/alert-dialog") as typeof import("@rnbase-ui/react/alert-dialog");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { Popover } =
  require("@rnbase-ui/react/popover") as typeof import("@rnbase-ui/react/popover");
const { PreviewCard } =
  require("@rnbase-ui/react/preview-card") as typeof import("@rnbase-ui/react/preview-card");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");
const { Tooltip } =
  require("@rnbase-ui/react/tooltip") as typeof import("@rnbase-ui/react/tooltip");

const families = { AlertDialog, Combobox, Dialog, Menu, Popover, PreviewCard, Select, Tooltip };
const exchange = process.env.RNBASE_SHARED_POPUP_IME_EXCHANGE!;
const genericKeys = process.env.RNBASE_SHARED_POPUP_IME_GENERIC_KEYS === "true";
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const title = "preserves the popup for an IME Escape identified by isComposing";

type Fixture = {
  alwaysMounted?: "only-after-open";
  combobox?: boolean;
  triggerMouseAction: "click" | "hover";
  createComponent(props: {
    root: {
      defaultOpen: true;
      onOpenChange(open: boolean, details: { reason: string }): void;
    };
    trigger: { testID: string; delay?: number };
    portal?: { keepMounted: true };
    popup: { testID: string };
  }): React.ReactElement;
};
type Action = "focus" | "compose" | "finish" | "down" | "up" | "settle";
type Editor = { identity: number; tag: number; focused: boolean; text: string; mark: number[] };
type Event = { tag: number; type: string; payload: Record<string, unknown> };
type Frame = {
  focus: number;
  editor: Editor;
  windowFocused: boolean;
  popupShown: boolean;
  genericKeys: boolean;
  inputAction: { accepted?: boolean; downTime?: number; device?: number };
  windowStages: { stage: string; action: string; mark: number[]; focusBefore: number }[];
  events: Event[];
};

function write(name: string, value: unknown) {
  const file = join(exchange, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

async function read(name: string): Promise<Frame> {
  const file = join(exchange, name + ".json");
  const deadline = Date.now() + 100_000;
  while (!existsSync(file) && Date.now() < deadline) await wait(10);
  return JSON.parse(readFileSync(file, "utf8"));
}

beforeAll(() => write("ime-scenarios", { ids: Object.keys(families) }));
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  jest.useRealTimers();
});

const deliveredEscapes = (frame: Frame) =>
  frame.events.filter(
    ({ type, payload }) =>
      (type === "topKeyDown" || type === "topHardwareKey") && payload.key === "Escape",
  );

async function replay(config: Fixture, family: string) {
  jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] });
  const changes: [boolean, string][] = [];
  const frames: { action: Action; frame: Frame; popup: number | null; changes: typeof changes }[] =
    [];
  let step = 0;
  let popupTag: number | undefined;

  async function send(action: Action) {
    const packet = `${family}-${step++}`;
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface")!, nodes);
    write(packet + "-send", {
      action,
      tree,
      commands: takePopupFocusCommands(fabric),
      editor: find(config.combobox ? "trigger" : "editor")?.tag,
      popup: popupTag,
    });
    const frame = await read(packet + "-receive");
    await fabric.dispatchBatch(
      frame.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    frames.push({ action, frame, popup: find("popup")?.tag ?? null, changes: changes.slice() });
    expect(frame.genericKeys).toBe(genericKeys);
    return frame;
  }

  try {
    await React.act(async () =>
      fabric.renderer.render(
        <View testID="surface">
          <PortalHost>
            {config.createComponent({
              root: {
                defaultOpen: true,
                onOpenChange: (open, details) => changes.push([open, details.reason]),
              },
              trigger: {
                testID: "trigger",
                ...(config.triggerMouseAction === "hover" && { delay: 0 }),
              },
              ...(config.alwaysMounted && { portal: { keepMounted: true } }),
              popup: { testID: "popup" },
            })}
          </PortalHost>
        </View>,
        surface,
        null,
        true,
      ),
    );
    popupTag = find("popup")?.tag;
    expect(popupTag).toEqual(expect.any(Number));
    const { editor } = await send("focus");
    const marked = await send("compose");
    expect(marked.inputAction.accepted).toBe(true);
    expect(marked.editor).toMatchObject({
      identity: editor.identity,
      focused: true,
      mark: [0, 1],
      text: "あ",
    });

    const down = await send("down");
    const up = await send("up");
    expect(up.inputAction).toEqual(down.inputAction);
    for (const [frame, action] of [
      [down, "ACTION_DOWN"],
      [up, "ACTION_UP"],
    ] as const) {
      expect(frame.windowStages[0]).toMatchObject({
        stage: "pre-ime",
        action,
        focusBefore: editor.tag,
        mark: [0, 1],
      });
      expect(frame).toMatchObject({ popupShown: true, windowFocused: true, focus: editor.tag });
      expect(frame.editor).toMatchObject({ identity: editor.identity, mark: [0, 1], text: "あ" });
      expect(deliveredEscapes(frame)).toEqual([]);
    }
    expect(find("popup")?.tag).toBe(popupTag);
    expect(changes).toEqual([]);

    const finished = await send("finish");
    expect(finished.inputAction.accepted).toBe(true);
    expect(finished.editor).toMatchObject({
      identity: editor.identity,
      focused: true,
      mark: [-1, -1],
      text: "あ",
    });
    const freshDown = await send("down");
    expect(freshDown.inputAction.downTime!).toBeGreaterThan(down.inputAction.downTime!);
    expect(deliveredEscapes(freshDown)).toEqual([]);
    expect(changes).toEqual([]);
    const freshUp = await send("up");
    expect(freshUp.inputAction).toEqual(freshDown.inputAction);
    expect(deliveredEscapes(freshUp)).toEqual([
      expect.objectContaining({
        type: "topHardwareKey",
        payload: expect.objectContaining({ key: "Escape", focusedTag: editor.tag }),
      }),
    ]);
    expect(changes).toEqual([[false, "escape-key"]]);
    if (config.alwaysMounted) expect(find("popup")?.tag).toBe(popupTag);
    else expect(find("popup")).toBeUndefined();
    await React.act(async () => jest.advanceTimersByTimeAsync(50));
    const closed = await send("settle");
    expect(closed.popupShown).toBe(false);
  } finally {
    write(`${family}-${step}-send`, { action: "done" });
    write(family + "-summary", { title, popupTag, changes, frames });
  }
}

for (const [family, components] of Object.entries(families)) {
  const folder = family.replace(/(\p{Ll})(\p{Lu})/gu, "$1-$2").toLowerCase();
  const Popup: React.ComponentType<React.PropsWithChildren> = components.Popup;
  function PopupWithEditor({ children, ...props }: React.PropsWithChildren) {
    return (
      <Popup {...props}>
        {children}
        <TextInput testID="editor" showSoftInputOnFocus={false} />
      </Popup>
    );
  }
  registerSharedHelper(
    `src/${folder}/root/${family}Root.test.tsx`,
    "popupConformanceTests",
    {
      [family]: family === "Combobox" ? components : { ...components, Popup: PopupWithEditor },
      measuredRef() {},
    },
    {
      nativeOnly: true,
      nativeFile: "shared-popup-ime.native.test.tsx",
      registerNative(config: Fixture) {
        describe("Popup conformance › IME dismissal", () =>
          test(title, () => replay(config, family)));
      },
    },
  );
}
