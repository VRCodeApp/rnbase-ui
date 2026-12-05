import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

const exchange = process.env.RNBASE_DETACHED_ACTIVE_EXCHANGE;
const genericKeys = process.env.RNBASE_DETACHED_ACTIVE_GENERIC_KEYS === "1";
type Rect = [number, number, number, number];
const anchorBounds = new Map<string, Rect>();
const fabric = createPopupWindowHarness({
  viewFocus: genericKeys,
  imperativeEvents: genericKeys,
  getBoundingClientRect: (node) => {
    const id = node.props?.testID;
    return (
      (id && anchorBounds.get(id)) || (id === "positioner" ? [0, 0, 120, 48] : [0, 0, 400, 720])
    );
  },
});
const { findNodeHandle, Pressable, Text, View } =
  require("react-native") as typeof import("react-native");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { DirectionProvider } =
  require("@rnbase-ui/react/direction-provider") as typeof import("@rnbase-ui/react/direction-provider");
const { AlertDialog } =
  require("@rnbase-ui/react/alert-dialog") as typeof import("@rnbase-ui/react/alert-dialog");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { Popover } =
  require("@rnbase-ui/react/popover") as typeof import("@rnbase-ui/react/popover");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { holdFrames } =
  require("#floating-focus-replay-fixture") as typeof import("#floating-focus-replay-fixture");

type Family = "AlertDialog" | "Dialog" | "Popover";
type Input = "mouse" | "touch" | "keyboard";
type Scenario = {
  id: string;
  input: Input;
  family?: Family;
  detached?: boolean;
  publicButton?: boolean;
  outside?: boolean;
};
const cases: Scenario[] = [];
for (const family of ["AlertDialog", "Dialog", "Popover"] as const) {
  for (const detached of [false, true]) {
    for (const input of ["mouse", "touch", "keyboard"] as const) {
      cases.push({
        id: `${family}-${detached ? "detached" : "contained"}-${input}`,
        family,
        detached,
        input,
      });
    }
  }
}
for (const detached of [false, true]) {
  for (const input of ["mouse", "touch"] as const) {
    cases.push({
      id: `Popover-${detached ? "detached" : "contained"}-outside-${input}`,
      family: "Popover",
      detached,
      input,
      outside: true,
    });
  }
}
for (const input of ["mouse", "touch", "keyboard"] as const) {
  cases.push({ id: `stock-button-${input}`, input });
  cases.push({ id: `public-button-${input}`, input, publicButton: true });
}
const filter = new RegExp(process.env.RNBASE_DETACHED_ACTIVE_FILTER ?? ".");
const selected = cases.filter(({ id }) => filter.test(id));
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const labels = ["trigger-1", "trigger-2", "opener-1", "opener-2", "close", "popup", "positioner"];
type Change = [open: boolean, reason: string, trigger: number | null];
type RenderState = [open: boolean, triggerId: string | null];
type Changed = (open: boolean, detail: { reason: string; trigger?: unknown }) => void;
type PopupParts<Handle> = {
  Root: React.ComponentType<{
    handle?: Handle;
    open: boolean;
    triggerId: string | null;
    onOpenChange: Changed;
    children: (info: { payload: number | undefined }) => React.ReactNode;
  }>;
  Trigger: React.ComponentType<{
    handle?: Handle;
    id: string;
    testID: string;
    payload: number;
    children: React.ReactNode;
  }>;
  Portal: React.ComponentType<{ children: React.ReactNode }>;
  Popup: React.ComponentType<{ testID: string; children: React.ReactNode }>;
  Close: React.ComponentType<{ testID: string; children: React.ReactNode }>;
};
type Frame = {
  focus: number;
  focusClass: string | null;
  focusIdentity: number;
  focusTimeline: [stage: string, from: number, to: number][];
  windowFocused: boolean;
  genericKeys: boolean;
  imperativeFocus: boolean;
  imperativeEvents: boolean;
  hit: number;
  closeShown: boolean;
  touchMode: boolean;
  observedHosts: Record<number, { identity: number; nativeClass: string; attached: boolean }>;
  accessibility: Record<number, { expandedTag: boolean | null; bounds: Rect }>;
  events: { tag: number; type: string; payload: Record<string, unknown> }[];
  rejectedCommands: unknown[];
};

function renderPopupFamily<Handle>(
  { Root, Trigger, Portal, Popup, Close }: PopupParts<Handle>,
  handle: Handle | undefined,
  open: boolean,
  triggerId: string | null,
  onOpenChange: Changed,
  position: boolean,
) {
  const triggers = [1, 2].map((number) => (
    <Trigger
      key={number}
      handle={handle}
      id={`trigger-${number}`}
      testID={`trigger-${number}`}
      payload={number}
    >
      <Text>Trigger {number}</Text>
    </Trigger>
  ));
  return (
    <>
      {handle && triggers}
      <Root handle={handle} open={open} triggerId={triggerId} onOpenChange={onOpenChange}>
        {({ payload }) => {
          const popup = (
            <Popup testID="popup">
              <Text testID="content">{String(payload)}</Text>
              <Close testID="close">
                <Text>Close popup</Text>
              </Close>
            </Popup>
          );
          return (
            <>
              {!handle && triggers}
              <Text testID="root-payload">
                {payload === undefined ? "No payload" : String(payload)}
              </Text>
              <Portal>
                {position ? (
                  <Popover.Positioner testID="positioner" side="bottom" align="start">
                    {popup}
                  </Popover.Positioner>
                ) : (
                  popup
                )}
              </Portal>
            </>
          );
        }}
      </Root>
    </>
  );
}

function App({
  scene,
  presses,
  change,
  renderState,
}: {
  scene: Scenario;
  presses: string[];
  change: Change[];
  renderState: RenderState[];
}) {
  const [open, setOpen] = React.useState(false);
  const [triggerId, setTriggerId] = React.useState<string | null>(null);
  const [handles] = React.useState(() => ({
    AlertDialog:
      scene.detached && scene.family === "AlertDialog"
        ? AlertDialog.createHandle<number>()
        : undefined,
    Dialog: scene.detached && scene.family === "Dialog" ? Dialog.createHandle<number>() : undefined,
    Popover:
      scene.detached && scene.family === "Popover" ? Popover.createHandle<number>() : undefined,
  }));
  const Control = scene.publicButton ? Button : Pressable;
  const control = (id: string, label: string, update: () => void) => (
    <Control
      testID={id}
      accessibilityRole="button"
      focusable
      onPress={() => {
        presses.push(id);
        update();
      }}
    >
      <Text>{label}</Text>
    </Control>
  );
  React.useLayoutEffect(() => {
    renderState.push([open, triggerId]);
  }, [open, triggerId, renderState]);
  const controls = (
    <>
      {control("opener-1", "Open Trigger 1", () => {
        setOpen(true);
        setTriggerId("trigger-1");
      })}
      {control("opener-2", "Open Trigger 2", () => {
        if (!scene.outside) {
          setOpen(true);
          setTriggerId("trigger-2");
        }
      })}
      {control("external-close", "Close externally", () => setOpen(false))}
    </>
  );
  if (!scene.family) {
    return <View testID="surface">{controls}</View>;
  }
  const onOpenChange: Changed = (next, details) => {
    const tag = details.trigger
      ? (findNodeHandle(details.trigger as React.ComponentRef<typeof View>) ?? null)
      : null;
    const nextId = ["trigger-1", "trigger-2"].find((id) => find(id)?.tag === tag) ?? null;
    change.push([next, details.reason, tag]);
    setTriggerId(nextId);
    setOpen(next);
  };
  const popup =
    scene.family === "Popover"
      ? renderPopupFamily(Popover, handles.Popover, open, triggerId, onOpenChange, true)
      : scene.family === "Dialog"
        ? renderPopupFamily(Dialog, handles.Dialog, open, triggerId, onOpenChange, false)
        : renderPopupFamily(AlertDialog, handles.AlertDialog, open, triggerId, onOpenChange, false);
  return (
    <View testID="surface">
      <DirectionProvider direction="ltr">
        <PortalHost>
          {popup}
          {controls}
        </PortalHost>
      </DirectionProvider>
    </View>
  );
}

function write(name: string, value: unknown) {
  const file = join(exchange!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

async function read(name: string, timeout: number): Promise<Frame> {
  const file = join(exchange!, name + ".json");
  const limit = Date.now() + timeout;
  while (!existsSync(file) && Date.now() < limit) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return JSON.parse(readFileSync(file, "utf8"));
}

function text(node: PopupWindowNode | undefined): string | undefined {
  return node?.children.map((child) => child.props?.text ?? text(child) ?? "").join("");
}

jest.setTimeout(240_000);
beforeAll(() => {
  if (exchange) write("scenarios", { ids: selected.map(({ id }) => id) });
});

(exchange ? test : test.skip).each(selected)("$id", async (scene) => {
  const globals = globalThis as typeof globalThis & { BASE_UI_ANIMATIONS_DISABLED?: boolean };
  const originalAnimations = globals.BASE_UI_ANIMATIONS_DISABLED;
  globals.BASE_UI_ANIMATIONS_DISABLED = true;
  const frames = holdFrames();
  const presses: string[] = [];
  const change: Change[] = [];
  const renderState: RenderState[] = [];
  let index = 0;
  let nodes = new Map<number, PopupWindowNode>();
  const trace: (Frame & {
    label: string;
    tags: Record<string, number | null>;
  })[] = [];
  write(scene.id + "-plan", { initialFocusReplay: true, tracePopupFocus: true });

  async function packet(label: string, action?: string, target?: string, key?: string) {
    const prefix = scene.id + "-" + index++;
    const previous = nodes;
    nodes = new Map();
    const tree = projectPopupWindow(find("surface")!, nodes);
    const tags = Object.fromEntries(labels.map((id) => [id, find(id)?.tag ?? null]));
    const commands = takePopupFocusCommands(fabric);
    write(prefix + "-send", {
      tree,
      commands,
      action,
      target: target ? find(target)?.tag : undefined,
      key,
      closeTag: tags.close,
      observeHosts: Object.values(tags).filter((tag) => tag != null),
      observeAccessibility: [tags["trigger-1"], tags["trigger-2"]].filter((tag) => tag != null),
    });
    const frame = await read(prefix + "-receive", index === 1 ? 190_000 : 45_000);
    for (const id of ["trigger-1", "trigger-2"]) {
      const tag = tags[id];
      const bounds = tag == null ? undefined : frame.accessibility[tag]?.bounds;
      if (bounds) anchorBounds.set(id, bounds);
    }
    await fabric.dispatchBatch(
      frame.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag) ?? previous.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    const entry = {
      label,
      action,
      target,
      tags,
      commands,
      ...frame,
      rootPayload: text(find("root-payload")),
      content: text(find("content")),
      popup: find("popup")?.tag ?? null,
      positioner: find("positioner")?.tag ?? null,
      positionerStyle: Object.fromEntries(
        Object.entries(find("positioner")?.props ?? {}).filter(([prop]) =>
          ["left", "top", "transform"].includes(prop),
        ),
      ),
      expanded: [find("trigger-1"), find("trigger-2")].map(
        (trigger) => trigger?.props?.accessibilityState?.expanded,
      ),
      requests: change.slice(),
      presses: presses.slice(),
      state: renderState.at(-1),
    };
    trace.push(entry);
    expect(frame.windowFocused).toBe(true);
    expect(frame.genericKeys).toBe(genericKeys);
    expect(frame.rejectedCommands).toEqual([]);
    return entry;
  }

  async function settle(label: string, count = 5) {
    let frame = await packet(label + " commit");
    for (let step = 1; step <= count; step++) {
      await frames.next();
      frame = await packet(`${label} frame ${step}`);
    }
    return frame;
  }

  async function press(target: string) {
    if (scene.input === "keyboard") {
      let focused = trace.at(-1)!;
      for (let step = 0; step < 7 && focused.focus !== find(target)!.tag; step++) {
        await packet("Tab down for " + target, "key-down", undefined, "Tab");
        focused = await packet("Tab up for " + target, "key-up");
      }
      expect(focused.focus).toBe(find(target)!.tag);
      await packet("Enter down on " + target, "key-down", undefined, "Enter");
      await packet("Enter up on " + target, "key-up");
      return;
    }
    if (scene.input === "mouse") {
      await packet("hover " + target, "mouse-hover", target);
    }
    const down = await packet("down on " + target, scene.input + "-down", target);
    const up = await packet("up on " + target, scene.input + "-up", target);
    if (scene.input === "mouse") {
      expect([down.hit, up.hit]).toEqual([down.tags[target], down.tags[target]]);
    }
    for (const [frame, type] of [
      [down, "topPointerDown"],
      [up, "topPointerUp"],
      [up, "topClick"],
    ] as const) {
      expect(frame.events).toContainEqual(
        expect.objectContaining({
          tag: frame.tags[target],
          type,
          payload: expect.objectContaining({ pointerType: scene.input, button: 0 }),
        }),
      );
    }
    if (target !== "close") {
      expect(down.focus).not.toBe(down.tags[target]);
      expect(up.focus).not.toBe(up.tags[target]);
    }
  }

  try {
    await React.act(async () =>
      fabric.renderer.render(
        <App scene={scene} presses={presses} change={change} renderState={renderState} />,
        surface,
        null,
        true,
      ),
    );
    const before = await packet("closed");
    expect(before.focus).toBe(-1);
    let first: Awaited<ReturnType<typeof settle>> | undefined;
    if (scene.input !== "keyboard") {
      await press("opener-1");
      first = await settle("open 1");
      expect(first.presses).toEqual(["opener-1"]);
      if (scene.family) {
        expect([first.content, first.rootPayload, first.expanded]).toEqual([
          "1",
          "1",
          [true, false],
        ]);
        expect(first.closeShown).toBe(true);
      }
    }
    await press("opener-2");
    const second = await settle("open 2");
    expect(second.presses).toEqual(
      scene.input === "keyboard" ? ["opener-2"] : ["opener-1", "opener-2"],
    );
    if (scene.family) {
      if (scene.outside) {
        expect(second.popup).toBeNull();
        expect(second.expanded).toEqual([false, false]);
        expect(second.requests).toEqual([[false, "outside-press", first!.tags["trigger-1"]]]);
        return;
      }
      expect([second.content, second.rootPayload, second.expanded]).toEqual([
        "2",
        "2",
        [false, true],
      ]);
      expect(second.closeShown).toBe(true);
      expect(second.requests).toEqual([]);
      if (first) {
        expect(second.popup).toBe(first.popup);
        expect(second.positioner).toBe(first.positioner);
        expect(second.observedHosts[second.popup!]?.identity).toBe(
          first.observedHosts[first.popup!]?.identity,
        );
      }
      await press("close");
      const closed = await settle("closed");
      expect(closed.popup).toBeNull();
      expect(closed.expanded).toEqual([false, false]);
      expect(closed.state).toEqual([false, "trigger-2"]);
      expect(closed.requests).toEqual([[false, "close-press", second.tags["trigger-2"]]]);
      if (scene.input === "keyboard") {
        expect(closed.focus).toBe(second.tags["opener-2"]);
        expect(closed.focusIdentity).toBe(second.observedHosts[closed.focus]?.identity);
      }
    } else {
      expect(second.focus).toBe(scene.input === "keyboard" ? second.tags["opener-2"] : -1);
    }
  } finally {
    write(`${scene.id}-${index}-send`, { action: "done" });
    write(scene.id + "-summary", { scene, trace, presses, change, renderState });
    await React.act(async () => fabric.renderer.stopSurface(surface));
    fabric.reset();
    anchorBounds.clear();
    jest.restoreAllMocks();
    globals.BASE_UI_ANIMATIONS_DISABLED = originalAnimations;
  }
});
