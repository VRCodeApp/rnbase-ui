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
const pointerEvents = process.env.RNBASE_DETACHED_ACTIVE_POINTER_EVENTS !== "0";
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
const { findNodeHandle, NativeModules, Pressable, Text, View } =
  require("react-native") as typeof import("react-native");
let mousePress: Frame["events"][number] | undefined;
let mouseRelease: Frame["events"][number] | undefined;
function sameContact(event: Frame["events"][number] | undefined, identity: number[]) {
  if (!event) return false;
  const { targetSurface, target, identifier, timestamp } = event.payload;
  return [targetSurface, target, identifier, timestamp].every(
    (value, index) => value === identity[index],
  );
}
if (!pointerEvents) {
  Object.defineProperty(NativeModules, "RnbaseMouseModifiers", {
    configurable: true,
    value: {
      consumeReleaseModifiers: () => -1,
      getPrimaryPressRoute: (...identity: number[]) =>
        sameContact(mousePress, identity) ? (mousePress?.primaryPressRoute ?? 0) : 0,
      isPrimaryResponderClick: (...identity: number[]) =>
        sameContact(mouseRelease, identity) && mouseRelease?.primaryResponderClick === true,
    },
  });
}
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
const selected = require("#detached-active-window-cases") as Scenario[];
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const labels = [
  "trigger-1",
  "trigger-2",
  "opener-1",
  "opener-2",
  "close",
  "popup",
  "positioner",
  "parent-popup",
  "parent-close",
  "other-trigger",
  "other-popup",
  "external",
];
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
  pointerEvents: boolean;
  genericKeys: boolean;
  imperativeFocus: boolean;
  imperativeEvents: boolean;
  hit: number;
  closeShown: boolean;
  touchMode: boolean;
  observedHosts: Record<number, { identity: number; nativeClass: string; attached: boolean }>;
  accessibility: Record<number, { expandedTag: boolean | null; bounds: Rect }>;
  events: {
    tag: number;
    type: string;
    payload: Record<string, unknown>;
    primaryPressRoute?: number;
    primaryResponderClick?: boolean;
  }[];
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

function ProgrammaticPopover({ id }: { id: string }) {
  const explicitTrigger = id === "programmatic-510";
  const [open, setOpen] = React.useState(false);
  const [triggerId, setTriggerId] = React.useState<string | null>(null);
  const first = React.useRef<React.ComponentRef<typeof Popover.Trigger>>(null);
  const second = React.useRef<React.ComponentRef<typeof Popover.Trigger>>(null);
  const external = (
    <Pressable
      testID="external"
      accessibilityRole="button"
      focusable={!explicitTrigger}
      onPress={() => {
        if (explicitTrigger) setTriggerId("trigger-2");
        setOpen(true);
      }}
    >
      <Text>Open externally</Text>
    </Pressable>
  );
  return (
    <View testID="surface">
      <PortalHost>
        {!explicitTrigger && external}
        <Popover.Root
          open={open}
          {...(explicitTrigger && { triggerId })}
          onOpenChange={(next, details) => {
            if (explicitTrigger) {
              setTriggerId(
                details.trigger === first.current
                  ? "trigger-1"
                  : details.trigger === second.current
                    ? "trigger-2"
                    : null,
              );
            }
            setOpen(next);
          }}
        >
          <Popover.Trigger ref={first} testID="trigger-1" id="trigger-1" payload={1}>
            Trigger 1
          </Popover.Trigger>
          <Popover.Trigger ref={second} testID="trigger-2" id="trigger-2" payload={2}>
            Trigger 2
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner testID="positioner">
              <Popover.Popup
                testID="popup"
                initialFocus={id === "programmatic-no-initial" ? false : undefined}
                finalFocus={id === "programmatic-no-return" ? false : undefined}
              >
                <Text testID="content">Content</Text>
                {explicitTrigger && <Popover.Close testID="close">Close</Popover.Close>}
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
        {explicitTrigger ? (
          external
        ) : (
          <Popover.Root>
            <Popover.Trigger testID="other-trigger">Other popover</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup testID="other-popup">Other content</Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        )}
      </PortalHost>
    </View>
  );
}

function RemovedTriggerPopover({ id }: { id: string }) {
  const [open, setOpen] = React.useState(false);
  const [showTrigger, setShowTrigger] = React.useState(true);
  return (
    <View testID="surface">
      <PortalHost>
        <Pressable testID="external" accessibilityRole="button">
          <Text>Focus fallback</Text>
        </Pressable>
        {id === "removed-trigger-second" && (
          <Pressable testID="opener-2" accessibilityRole="button">
            <Text>Second fallback</Text>
          </Pressable>
        )}
        <Popover.Root
          open={open}
          onOpenChange={(next) => {
            if (next) setShowTrigger(false);
            setOpen(next);
          }}
        >
          {showTrigger && (
            <Popover.Trigger testID="trigger-1" onPointerDown={(event) => event.preventDefault()}>
              Disappearing trigger
            </Popover.Trigger>
          )}
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup
                testID="popup"
                finalFocus={id === "removed-trigger-opt-out" ? false : undefined}
              >
                <Text testID="content">Content</Text>
                <Popover.Close testID="close">Close</Popover.Close>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </PortalHost>
    </View>
  );
}

function NestedProgrammaticPopover({ id }: { id: string }) {
  const [childOpen, setChildOpen] = React.useState(false);
  return (
    <View testID="surface">
      <PortalHost>
        <Popover.Root>
          <Popover.Trigger testID="trigger-1">Parent trigger</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup testID="parent-popup">
                <Pressable
                  testID="external"
                  accessibilityRole="button"
                  focusable={id !== "nested-opener-nonfocusable"}
                  onPress={() => {
                    if (id === "nested-opener-deferred") {
                      requestAnimationFrame(() => requestAnimationFrame(() => setChildOpen(true)));
                    } else {
                      setChildOpen(true);
                    }
                  }}
                >
                  <Text>Open child programmatically</Text>
                </Pressable>
                <Popover.Root
                  open={childOpen}
                  triggerId="child-reference"
                  onOpenChange={setChildOpen}
                >
                  <Popover.Trigger testID="trigger-2" id="child-reference">
                    Child reference
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Positioner>
                      <Popover.Popup testID="popup">
                        <Popover.Close testID="close">Close child</Popover.Close>
                      </Popover.Popup>
                    </Popover.Positioner>
                  </Popover.Portal>
                </Popover.Root>
                <Popover.Close testID="parent-close">Close parent</Popover.Close>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </PortalHost>
    </View>
  );
}

function InactiveTriggerDialog({
  nested,
  onDialog,
  onInactiveKey,
  onPopover,
}: {
  nested: boolean;
  onInactiveKey: NonNullable<React.ComponentProps<typeof Dialog.Trigger>["onKeyDown"]>;
  onDialog: NonNullable<React.ComponentProps<typeof Dialog.Root>["onOpenChange"]>;
  onPopover: NonNullable<React.ComponentProps<typeof Popover.Root>["onOpenChange"]>;
}) {
  const [handle] = React.useState(() => Dialog.createHandle());
  const triggers = (
    <>
      <Dialog.Trigger testID="trigger-1" handle={handle}>
        Trigger 1
      </Dialog.Trigger>
      <Dialog.Trigger testID="trigger-2" handle={handle} onKeyDown={onInactiveKey}>
        Trigger 2
      </Dialog.Trigger>
    </>
  );
  const dialog = (
    <>
      {!nested && triggers}
      <Dialog.Root handle={handle} modal={false} onOpenChange={onDialog}>
        {nested && triggers}
        <Dialog.Portal>
          <Dialog.Popup testID="popup">Dialog Content</Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
  return (
    <View testID="surface">
      <PortalHost>
        {nested ? (
          <Popover.Root defaultOpen onOpenChange={onPopover}>
            <Popover.Trigger>Popover trigger</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup testID="parent-popup">{dialog}</Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        ) : (
          dialog
        )}
      </PortalHost>
    </View>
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
    commands: ReturnType<typeof takePopupFocusCommands>;
    tags: Record<string, number | null>;
  })[] = [];
  write(scene.id + "-plan", {
    initialFocusReplay: true,
    tracePopupFocus: true,
    tracePopupClick: !pointerEvents,
    tracePopupPressRoute: !pointerEvents,
  });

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
    mousePress = frame.events.find((event) => event.type === "topTouchStart");
    mouseRelease = frame.events.find((event) => event.type === "topTouchEnd");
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
    expect(frame.pointerEvents).toBe(pointerEvents);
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

  async function press(target: string, input = scene.input) {
    if (input === "keyboard") {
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
    if (input === "mouse") {
      await packet("hover " + target, "mouse-hover", target);
    }
    const down = await packet("down on " + target, input + "-down", target);
    const up = await packet("up on " + target, input + "-up", target);
    if (input === "mouse") {
      expect([down.hit, up.hit]).toEqual([down.tags[target], down.tags[target]]);
    }
    if (!pointerEvents) {
      expect(down.events.find((event) => event.type === "topTouchStart")).toMatchObject({
        tag: down.tags[target],
        primaryPressRoute: input === "mouse" ? 1 : 0,
      });
      expect(up.events.find((event) => event.type === "topTouchEnd")).toMatchObject({
        tag: up.tags[target],
        primaryResponderClick: input === "mouse",
      });
      expect(up.events.some((event) => event.type === "topPointerUp")).toBe(false);
      return;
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
          payload: expect.objectContaining({ pointerType: input, button: 0 }),
        }),
      );
    }
    if (target === "opener-1" || target === "opener-2") {
      expect(down.focus).not.toBe(down.tags[target]);
      expect(up.focus).not.toBe(up.tags[target]);
    }
  }

  try {
    if (scene.id.startsWith("removed-trigger-")) {
      await React.act(async () =>
        fabric.renderer.render(<RemovedTriggerPopover id={scene.id} />, surface, null, true),
      );
      const initial = await settle("initial");
      const second = scene.id === "removed-trigger-second";
      const fallback = initial.tags[second ? "opener-2" : "external"]!;
      await press("external");
      const clicked = await settle("fallback after primary mouse click");
      if (scene.id !== "removed-trigger-ordinary") {
        const focused = await packet("Tab to the fallback", "key-down", undefined, "Tab");
        await packet("release Tab", "key-up");
        expect(focused.focus).toBe(initial.tags.external);
        if (second) {
          const next = await packet("Tab to the second fallback", "key-down", undefined, "Tab");
          await packet("release Tab", "key-up");
          expect(next.focus).toBe(fallback);
        }
        if (scene.id === "removed-trigger-blurred" || scene.id === "removed-trigger-recent-blur") {
          const blurred = await packet("clear focus before opening", "clear-window-focus");
          expect(blurred.focus).toBe(-1);
          const neutral =
            scene.id === "removed-trigger-recent-blur"
              ? await packet("advance Android time before the next JS frame", "delay")
              : await settle("neutral before opening");
          expect(neutral.focus).toBe(-1);
        }
      }
      await press("trigger-1", scene.id === "removed-trigger-finger" ? "touch" : "mouse");
      const opened = await settle("popup open without its trigger");
      expect(opened.tags["trigger-1"]).toBeNull();
      expect(opened.content).toBe("Content");
      await press("close");
      const closed = await settle("return after the trigger unmounts");
      expect(closed.popup).toBeNull();
      expect(clicked.focus).toBe(-1);
      if (!second && scene.id !== "removed-trigger-focused") {
        expect(closed.focus).toBe(-1);
        return;
      }
      expect(closed.focus).toBe(fallback);
      expect(closed.focusIdentity).toBe(initial.observedHosts[fallback].identity);
      return;
    }
    if (scene.id.startsWith("nested-opener-")) {
      await React.act(async () =>
        fabric.renderer.render(<NestedProgrammaticPopover id={scene.id} />, surface, null, true),
      );
      const initial = await settle("initial");
      await press("trigger-1");
      const parent = await settle("parent open");
      const parentTag = parent.tags["parent-popup"]!;
      expect(parentTag).toEqual(expect.any(Number));
      const opener = parent.tags.external!;
      if (scene.input === "keyboard") {
        const focused = await packet("focus the child opener", "focus-from-touch", "external");
        expect(focused.focus).toBe(opener);
      }
      await press("external", scene.id === "nested-opener-finger" ? "touch" : scene.input);
      const child = await settle("child open");
      expect(child.popup).toEqual(expect.any(Number));
      expect(child.expanded).toEqual([true, true]);
      await press("close");
      const childClosed = await settle("child closed");
      expect(childClosed.popup).toBeNull();
      expect(childClosed.tags["parent-popup"]).toBe(parentTag);
      await press("parent-close");
      const parentClosed = await settle("parent closed");
      expect(parentClosed.tags["parent-popup"]).toBeNull();
      expect(parentClosed.focus).toBe(initial.tags["trigger-1"]);
      expect(parentClosed.focusIdentity).toBe(initial.observedHosts[parentClosed.focus].identity);
      const remembersOpener = scene.id === "nested-opener-mouse" || scene.input === "keyboard";
      const expected = remembersOpener ? opener : parent.tags["trigger-2"]!;
      expect(childClosed.focus).toBe(expected);
      expect(childClosed.focusIdentity).toBe(parent.observedHosts[expected].identity);
      return;
    }
    if (scene.id.startsWith("programmatic-")) {
      const explicitTrigger = scene.id === "programmatic-510";
      const remembered = scene.id === "programmatic-second" ? "trigger-2" : "trigger-1";
      await React.act(async () =>
        fabric.renderer.render(<ProgrammaticPopover id={scene.id} />, surface, null, true),
      );
      const initial = await settle("initial");
      await press(remembered);
      const opened = await settle("open from remembered trigger");
      expect(opened.popup).toEqual(expect.any(Number));
      expect(opened.expanded).toEqual([remembered === "trigger-1", remembered === "trigger-2"]);
      await press(explicitTrigger ? "close" : remembered);
      const closed = await settle("first close");
      expect(closed.popup).toBeNull();
      if (scene.id !== "programmatic-no-return") {
        expect(closed.focus).toBe(explicitTrigger || pointerEvents ? initial.tags[remembered] : -1);
      }
      let beforeExternal = closed;
      if (!explicitTrigger) {
        await press("other-trigger");
        expect((await settle("independent open")).tags["other-popup"]).toEqual(expect.any(Number));
        await press("other-trigger");
        const otherClosed = await settle("independent close");
        expect(otherClosed.tags["other-popup"]).toBeNull();
        expect(otherClosed.focus).toBe(pointerEvents ? initial.tags["other-trigger"] : -1);
        beforeExternal = otherClosed;
      }
      const blurred =
        beforeExternal.focus === -1
          ? beforeExternal
          : await packet("clear current focus", "clear-window-focus");
      expect(blurred.focus).toBe(-1);
      if (explicitTrigger) {
        await press("external");
      } else {
        await packet(
          "stock View click without a pointer or focus change",
          "view-click",
          "external",
        );
      }
      const reopened = await settle("external open");
      expect(reopened.popup).toEqual(expect.any(Number));
      expect(reopened.content).toBe("Content");
      if (explicitTrigger) {
        expect(reopened.expanded).toEqual([false, true]);
        await press("close");
      } else {
        if (scene.id === "programmatic-no-initial") {
          expect(reopened.focus).toBe(-1);
          return;
        }
        expect(reopened.focus).toBe(reopened.popup);
        await packet("Escape down in popup", "key-down", undefined, "Escape");
        await packet("Escape up", "key-up");
      }
      const returned = await settle("return to triggering View");
      const target = initial.tags[explicitTrigger ? "trigger-2" : remembered]!;
      expect(returned.popup).toBeNull();
      if (scene.id === "programmatic-no-return") {
        // After removal, the pointer profile selects the first View and the responder profile stays neutral.
        expect(returned.focus).toBe(pointerEvents ? initial.tags.external : -1);
        expect(
          trace
            .filter((row) => row.label.startsWith("return to triggering View"))
            .flatMap((row) => row.commands),
        ).not.toContainEqual(expect.objectContaining({ name: "focusPopupView" }));
        return;
      }
      expect(returned.focus).toBe(target);
      expect(returned.focusIdentity).toBe(initial.observedHosts[target].identity);
      return;
    }
    if (scene.id.startsWith("inactive-")) {
      const nested = scene.id !== "inactive-detached";
      const requests: [boolean, string][] = [];
      const onPopover = jest.fn();
      let veto = scene.id === "inactive-veto";
      let preventKey = veto;
      await React.act(async () =>
        fabric.renderer.render(
          <InactiveTriggerDialog
            nested={nested}
            onInactiveKey={(event) => {
              if (preventKey) event.preventDefault();
            }}
            onPopover={onPopover}
            onDialog={(open, details) => {
              requests.push([open, details.reason]);
              if (!open && veto) details.cancel();
            }}
          />,
          surface,
          null,
          true,
        ),
      );
      const initial = await settle("before opening");
      const inactive = initial.tags["trigger-2"]!;
      expect(initial.expanded).toEqual([false, false]);
      if (scene.id === "inactive-parent") {
        const focus = await packet(
          "focus trigger with its Dialog closed",
          "focus-from-touch",
          "trigger-2",
        );
        expect(focus.focus).toBe(inactive);
        await packet("Escape down in parent", "key-down", undefined, "Escape");
        await packet("Escape up", "key-up");
        const closed = await settle("parent closed");
        expect(closed.tags["parent-popup"]).toBeNull();
        expect(onPopover).toHaveBeenCalledTimes(1);
        expect(onPopover).toHaveBeenCalledWith(
          false,
          expect.objectContaining({ reason: "escape-key" }),
        );
        expect(requests).toEqual([]);
        return;
      }
      for (let cycle = 0; cycle < (scene.id === "inactive-in-popover" ? 3 : 1); cycle++) {
        requests.length = 0;
        await press("trigger-1");
        const opened = await settle("dialog open");
        expect(opened.popup).toEqual(expect.any(Number));
        expect(opened.expanded).toEqual([true, false]);
        expect(requests).toEqual([[true, "trigger-press"]]);
        const focus = await packet("focus inactive trigger", "focus-from-touch", "trigger-2");
        expect(focus.focus).toBe(inactive);
        expect(focus.focusIdentity).toBe(initial.observedHosts[inactive].identity);
        const beforeEscape = await settle("inactive trigger focused");
        expect(beforeEscape.popup).toBe(opened.popup);
        expect(beforeEscape.focus).toBe(inactive);
        async function escape() {
          const down = await packet(
            "Escape down at inactive trigger",
            "key-down",
            undefined,
            "Escape",
          );
          const up = await packet("Escape up", "key-up");
          const deliveries = [...down.events, ...up.events].filter(
            ({ type }) => type === "topKeyDown",
          );
          expect(deliveries).toMatchObject([{ tag: inactive, payload: { key: "Escape" } }]);
          return settle("after Escape");
        }
        if (preventKey) {
          expect((await escape()).popup).toBe(opened.popup);
          expect(requests).toEqual([[true, "trigger-press"]]);
          preventKey = false;
        }
        if (veto) {
          const held = await escape();
          expect(held.popup).toBe(opened.popup);
          expect(held.focus).toBe(inactive);
          expect(requests).toEqual([
            [true, "trigger-press"],
            [false, "escape-key"],
          ]);
          veto = false;
        }
        const before = requests.length;
        const closed = await escape();
        expect(closed.popup).toBeNull();
        expect(requests.slice(before)).toEqual([[false, "escape-key"]]);
        expect(closed.tags["trigger-2"]).toBe(inactive);
        if (nested) {
          const parent = initial.tags["parent-popup"]!;
          expect(closed.tags["parent-popup"]).toBe(parent);
          expect(closed.observedHosts[parent].identity).toBe(
            initial.observedHosts[parent].identity,
          );
          expect(onPopover).not.toHaveBeenCalled();
        }
      }
      return;
    }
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
