import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import declarations from "#menu-dialog-window-cases";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

jest.setTimeout(180_000);

const defaultFlags = process.env.RNBASE_MENU_DIALOG_DEFAULT_FLAGS === "true";
const viewFocus = !defaultFlags && process.env.RNBASE_MENU_DIALOG_STOCK_FOCUS !== "false";
const fabric = createPopupWindowHarness({
  viewFocus,
  imperativeEvents: !defaultFlags,
  getBoundingClientRect: ({ props }) =>
    props?.testID === "menu-trigger" ? [0, 48, 240, 48] : [0, 96, 240, 48],
});
const { Pressable, Text, View } = require("react-native") as typeof import("react-native");
const { Button: PublicButton } =
  require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { AlertDialog } =
  require("@rnbase-ui/react/alert-dialog") as typeof import("@rnbase-ui/react/alert-dialog");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const cases = declarations.flatMap(({ line, title }) =>
  ["contained", "detached"].map((mode) => ({
    line,
    id: `${line}-${mode}`,
    title: `<Menu.Root /> › when using ${mode} triggers › nested popups › ${title}`,
  })),
);
type Scenario = (typeof cases)[number];
const recoveryVariants = [
  "raw",
  "button",
  "caller",
  "focus-veto",
  "close-veto",
  "disabled",
  "disabled-only",
  "empty",
  "empty-default-true",
  "empty-default-callback",
  "empty-default-null",
  "empty-focusable",
  "empty-nonmodal",
  "empty-no-focus",
  "empty-consumer",
] as const;
type Recovery = (typeof recoveryVariants)[number];
const usesPopupFallback = (recovery: Recovery) =>
  recovery === "empty" || recovery.startsWith("empty-default-") || recovery === "disabled-only";
const recoveryCases: (Scenario & { recovery: Recovery })[] = cases
  .filter(({ line }) => line === 1506)
  .flatMap((scenario) =>
    recoveryVariants.map((recovery) => ({
      ...scenario,
      recovery,
      id: `${scenario.id}-recovery-${recovery}`,
      title: `Menu-opened Dialog native ${recovery} control (${scenario.id.split("-")[1]} row)`,
    })),
  );
type Button = React.ComponentRef<typeof Pressable>;
type Input = { action?: string; target?: string; key?: string };
type Event = {
  type: string;
  tag: number;
  payload: { key?: string; shiftKey?: boolean; pointerType?: string };
};
type Frame = {
  hit: number;
  focus: number;
  before: number;
  beforeCommands: number;
  focusAncestors: number[];
  visibleTags: number[];
  touchMode: boolean;
  genericKeys: boolean;
  imperativeFocus: boolean;
  imperativeEvents: boolean;
  targetFocusable?: boolean;
  targetShown?: boolean;
  observedHosts?: Record<string, { identity: number; attached: boolean }>;
  events: Event[];
};
type Change = (owner: string, open: boolean, reason: string) => void;

function Fixture({
  line,
  button,
  publicButton,
  change,
  recovery,
}: {
  line: Scenario["line"];
  button: React.Ref<Button>;
  publicButton: React.Ref<React.ComponentRef<typeof PublicButton>>;
  change: Change;
  recovery?: Recovery;
}) {
  const callerTarget = React.useRef<React.ComponentRef<typeof PublicButton>>(null);
  const suppressFocus =
    recovery === "focus-veto" || recovery === "close-veto" || recovery === "empty-no-focus";
  const empty = recovery?.startsWith("empty") || recovery === "disabled-only";
  const customPopup = recovery === "empty-focusable" || recovery === "empty-consumer";
  const alert = line === 1575;
  const Overlay = alert ? AlertDialog : Dialog;
  const trigger = alert ? (
    <AlertDialog.Trigger />
  ) : line === 1506 ? (
    <Dialog.Trigger />
  ) : (
    <Dialog.Trigger render={<View />} nativeButton={false} />
  );
  return (
    <View testID="surface">
      <PortalHost>
        <View testID="outside" onPointerEnter={() => {}} />
        <Menu.Root
          onOpenChange={(open, details) => {
            change("menu", open, details.reason);
            if (recovery === "close-veto" && !open && details.reason === "focus-out") {
              details.cancel();
            }
          }}
        >
          <Menu.Trigger testID="menu-trigger">Open Menu</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup testID="menu-popup">
                <Menu.Item testID="item-1">Item 1</Menu.Item>
                <Overlay.Root
                  {...(recovery === "empty-nonmodal" && { modal: false })}
                  onOpenChange={(open, details) => change("dialog", open, details.reason)}
                >
                  <Menu.Item
                    testID="dialog-trigger"
                    render={trigger}
                    nativeButton={line !== 1638}
                    closeOnClick={false}
                  >
                    {alert ? "Open Alert Dialog" : "Open Dialog"}
                  </Menu.Item>
                  <Overlay.Portal>
                    {alert && <AlertDialog.Backdrop testID="alert-dialog-backdrop" />}
                    <Overlay.Popup
                      testID="dialog-popup"
                      {...(suppressFocus && { initialFocus: false })}
                      {...(recovery === "empty-default-true" && { initialFocus: true })}
                      {...(recovery === "empty-default-callback" && { initialFocus: () => true })}
                      {...(recovery === "empty-default-null" && { initialFocus: () => null })}
                      {...(recovery === "caller" && { initialFocus: callerTarget })}
                      {...(customPopup && {
                        render: (props: object) => (
                          <View
                            {...(props as React.ComponentProps<typeof View>)}
                            focusable={recovery === "empty-focusable"}
                          />
                        ),
                      })}
                    >
                      {(recovery === "disabled" || recovery === "disabled-only") && (
                        <Pressable testID="disabled-button" disabled accessibilityRole="button">
                          <Text>Disabled Button</Text>
                        </Pressable>
                      )}
                      {empty ? (
                        <Text>Empty Dialog</Text>
                      ) : recovery === "button" ? (
                        <PublicButton ref={publicButton} testID="dialog-button">
                          Dialog Button
                        </PublicButton>
                      ) : line === 1506 ? (
                        <Pressable
                          ref={button}
                          testID="dialog-button"
                          accessibilityRole="button"
                          onPress={() => {}}
                        >
                          <Text>Dialog Button</Text>
                        </Pressable>
                      ) : (
                        <Overlay.Close testID="dialog-close">Close</Overlay.Close>
                      )}
                      {recovery === "caller" && (
                        <PublicButton ref={callerTarget} testID="caller-target">
                          Caller focus
                        </PublicButton>
                      )}
                    </Overlay.Popup>
                  </Overlay.Portal>
                </Overlay.Root>
                <Menu.Item testID="item-2">Item 2</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </PortalHost>
    </View>
  );
}

const exchange = process.env.RNBASE_MENU_DIALOG_EXCHANGE;
const filter = new RegExp(process.env.RNBASE_MENU_DIALOG_FILTER ?? ".");
const recoveryMode = process.env.RNBASE_MENU_DIALOG_RECOVERY;
const selected: (Scenario & { recovery?: Recovery })[] = (
  recoveryMode === "empty-probe"
    ? recoveryCases.filter(({ recovery }) => recovery === "empty")
    : recoveryMode === "all"
      ? [...cases, ...recoveryCases]
      : recoveryMode === "true"
        ? recoveryCases
        : cases
).filter(({ id }) => filter.test(id));
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const idle = (ms = 30) => React.act(async () => new Promise((resolve) => setTimeout(resolve, ms)));

function write(name: string, value: unknown) {
  const file = join(exchange!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

async function read(name: string, timeout: number): Promise<Frame> {
  const file = join(exchange!, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(file) && Date.now() < deadline) await idle(10);
  return JSON.parse(readFileSync(file, "utf8"));
}

beforeAll(() => {
  if (exchange) write("scenarios", { ids: selected.map(({ id }) => id) });
});

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

(exchange ? test : test.skip).each(selected)("$title", async ({ id, line, title, recovery }) => {
  const callbacks: Parameters<Change>[] = [];
  const button = React.createRef<Button>();
  const publicButton = React.createRef<React.ComponentRef<typeof PublicButton>>();
  const pending = new Map<number, FrameRequestCallback>();
  let frameID = 0;
  let step = 0;
  let previous = new Map<number, PopupWindowNode>();
  const trace: unknown[] = [];
  write(id + "-plan", {
    packets: recovery ? undefined : line === 1506 ? 14 : line === 1575 ? 11 : 10,
    reportFeatureFlags: true,
  });
  await React.act(async () =>
    fabric.renderer.render(
      <Fixture
        line={line}
        button={button}
        publicButton={publicButton}
        change={(...args) => callbacks.push(args)}
        recovery={recovery}
      />,
      surface,
      null,
      true,
    ),
  );

  async function packet(label: string, { action, target, key }: Input = {}) {
    const prefix = id + "-" + step++;
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface")!, nodes);
    const commands = takePopupFocusCommands(fabric);
    const destination = target ? find(target)?.tag : undefined;
    const observeTags = ["menu-popup", "dialog-popup"].flatMap((name) => find(name)?.tag ?? []);
    const trigger = find("dialog-trigger");
    const observeHosts = recovery && trigger ? [...observeTags, trigger.tag] : undefined;
    write(prefix + "-send", {
      tree,
      commands,
      action,
      key,
      target: destination,
      observeTags,
      observeHosts,
    });
    const frame = await read(prefix + "-receive", step === 1 ? 150_000 : 45_000);
    expect(frame.genericKeys).toBe(!defaultFlags);
    expect(frame.imperativeFocus).toBe(viewFocus);
    expect(frame.imperativeEvents).toBe(!defaultFlags);
    await fabric.dispatchBatch(
      frame.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag) ?? previous.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    await idle();
    const name = (tag: number) =>
      nodes.get(tag)?.props?.testID ?? previous.get(tag)?.props?.testID ?? tag;
    const modalScope = [...nodes.values()].find(
      (node) =>
        (node.props as { dialogKeyboardMode?: string } | undefined)?.dialogKeyboardMode === "modal",
    );
    const result = {
      label,
      target,
      hit: name(frame.hit),
      beforeCommands: name(frame.beforeCommands),
      before: name(frame.before),
      focus: name(frame.focus),
      focusHost: frame.observedHosts?.[frame.focus],
      observedHosts: Object.fromEntries(
        Object.entries(frame.observedHosts ?? {}).map(([tag, host]) => [name(Number(tag)), host]),
      ),
      focusAncestors: frame.focusAncestors.map(name),
      modalScope: modalScope?.tag,
      targetFocusable: frame.targetFocusable,
      targetShown: frame.targetShown,
      visible: frame.visibleTags.map(name),
      touchMode: frame.touchMode,
      flags: {
        genericKeys: frame.genericKeys,
        imperativeFocus: frame.imperativeFocus,
        imperativeEvents: frame.imperativeEvents,
      },
      commands: commands.map(({ tag, name: command, args }) => ({
        command,
        target: name(tag),
        destination: typeof args[0] === "number" ? name(args[0]) : name(tag),
        ...(command === "focusDialogTarget" && { fallback: args[1] }),
      })),
      events: frame.events.map(({ tag, type, payload: { key, shiftKey, pointerType } }) => ({
        target: name(tag),
        type,
        key,
        shiftKey,
        pointerType,
      })),
      callbacks: callbacks.slice(),
    };
    trace.push(result);
    previous = nodes;
    return result;
  }

  await packet("initial");
  const menuDown = await packet("menu press", { action: "mouse-down", target: "menu-trigger" });
  const menuUp = await packet("menu release", { action: "mouse-up", target: "menu-trigger" });
  await packet("menu open");
  const enter = await packet("enter dialog trigger", {
    action: "mouse-hover",
    target: "dialog-trigger",
  });
  if (line === 1638) {
    jest.spyOn(globalThis, "requestAnimationFrame").mockImplementation((callback) => {
      pending.set(++frameID, callback);
      return frameID;
    });
    jest.spyOn(globalThis, "cancelAnimationFrame").mockImplementation((frame) => {
      if (frame != null) pending.delete(frame);
    });
  }
  const dialogDown =
    line === 1638
      ? undefined
      : await packet("dialog press", {
          action: "mouse-down",
          target: "dialog-trigger",
        });
  const dialogClick = await packet("dialog click", {
    action: line === 1638 ? "view-click" : "mouse-up",
    target: "dialog-trigger",
  });
  const opened = await packet("dialog open");
  if (recovery) {
    try {
      const fallback = usesPopupFallback(recovery);
      const empty = recovery.startsWith("empty") || recovery === "disabled-only";
      const opens = [
        ["menu", true, "trigger-press"],
        ["dialog", true, "trigger-press"],
      ];
      if (
        recovery === "empty-nonmodal" ||
        recovery === "empty-no-focus" ||
        recovery === "empty-consumer"
      ) {
        const inspected = await packet("inspect opted-out popup", { target: "dialog-popup" });
        expect(inspected.visible).toEqual(["menu-popup", "dialog-popup"]);
        expect(inspected.targetFocusable).toBe(false);
        expect(inspected.focus).toBe("dialog-trigger");
        expect(opened.commands).not.toContainEqual(
          expect.objectContaining({ command: "focusDialogTarget" }),
        );
        if (recovery === "empty-no-focus") expect(opened.commands).toEqual([]);
        expect(callbacks).toEqual(opens);
        return;
      }
      const callerFocus =
        recovery === "focus-veto"
          ? await packet("caller focuses stock View through Android", {
              action: "focus-from-touch",
              target: "dialog-button",
            })
          : undefined;
      await React.act(async () => {
        if (recovery === "raw" || recovery === "focus-veto") button.current?.focus();
        if (recovery === "button") publicButton.current?.focus();
      });
      const inspectedHost =
        recovery === "disabled" ? "disabled-button" : empty ? "dialog-popup" : "dialog-button";
      const refFocus = await packet(
        recovery === "button"
          ? "public Button ref"
          : recovery === "raw" || recovery === "focus-veto"
            ? "stock Pressable ref"
            : "inspect native host",
        { target: inspectedHost },
      );
      await packet("Shift down", { action: "shift-down" });
      const keyDown = await packet("Shift+Tab down", { action: "shift-tab-down" });
      await packet("Shift+Tab up", { action: "shift-tab-up" });
      await packet("Shift up", { action: "shift-up" });
      const forward = fallback
        ? await packet("Tab down", { action: "key-down", key: "Tab" })
        : undefined;
      if (forward) await packet("Tab up", { action: "key-up" });
      const settled = await packet("settled");
      if (recovery === "disabled" || empty) {
        expect(refFocus.targetShown).toBe(true);
      }
      if (recovery !== "disabled") {
        expect(refFocus.targetFocusable).toBe(true);
      }
      expect(settled.visible).toEqual(["menu-popup", "dialog-popup"]);
      if (recovery === "close-veto") {
        expect(opened.focus).toBe("dialog-trigger");
        expect(refFocus.commands).toEqual([]);
        expect(keyDown.before).toBe("dialog-trigger");
        expect(callbacks).toEqual([...opens, ["menu", false, "focus-out"]]);
      } else {
        const initial =
          recovery === "caller" ? "caller-target" : empty ? "dialog-popup" : "dialog-button";
        const move = callerFocus ?? opened;
        expect(move.focus).toBe(initial);
        expect(move.focusAncestors).toContain("dialog-popup");
        expect(move.focusAncestors).not.toContain("menu-popup");
        expect(move.events).toContainEqual(
          expect.objectContaining({ target: initial, type: "topFocus" }),
        );
        expect(keyDown.before).toBe(initial);
        expect(keyDown.events).not.toContainEqual(
          expect.objectContaining({ type: "topHardwareKey", key: "Tab" }),
        );
        expect(keyDown.focus).not.toBe("dialog-trigger");
        expect(keyDown.focusAncestors).toContain(opened.modalScope);
        expect(callbacks).toEqual(opens);
        if (fallback) {
          expect(opened.commands).toEqual([
            {
              command: "focusDialogTarget",
              target: opened.modalScope,
              destination: "dialog-popup",
              fallback: true,
            },
          ]);
          expect(opened.focusHost).toMatchObject({ attached: true, identity: expect.any(Number) });
          expect(refFocus.focusHost).toEqual(opened.focusHost);
          expect(forward?.focusAncestors).toContain(opened.modalScope);
          expect(forward?.events).not.toContainEqual(
            expect.objectContaining({ type: "topHardwareKey", key: "Tab" }),
          );
          expect(settled.focusAncestors).toContain(opened.modalScope);
          await packet("Escape down", { action: "key-down", key: "Escape" });
          await packet("Escape up", { action: "key-up" });
          const returned = await packet("Dialog closes and restores Menu item");
          expect(returned.visible).toEqual(["menu-popup"]);
          expect(returned.focus).toBe("dialog-trigger");
          expect(returned.focusHost).toEqual(opened.observedHosts["dialog-trigger"]);
          expect(returned.callbacks).toEqual([...opens, ["dialog", false, "escape-key"]]);
        }
        if (recovery === "empty-focusable") {
          expect(opened.commands).toContainEqual(
            expect.objectContaining({ command: "focusPopupView", destination: "dialog-popup" }),
          );
          expect(opened.commands).not.toContainEqual(
            expect.objectContaining({ command: "focusDialogTarget" }),
          );
        }
        if (recovery === "caller") expect(keyDown.focus).toBe("dialog-button");
        if (recovery === "focus-veto") {
          expect(opened.focus).toBe("dialog-trigger");
          expect(opened.commands).toEqual([]);
        }
      }
      if (!viewFocus) {
        expect(refFocus.commands).toEqual([]);
        expect(refFocus.beforeCommands).toBe(refFocus.focus);
        expect(refFocus.events).not.toContainEqual(expect.objectContaining({ type: "topFocus" }));
      }
    } finally {
      write(id + "-" + step + "-send", { action: "done" });
      write(id + "-summary", { title, recovery, trace });
    }
    return;
  }
  const pendingBeforeLeave = pending.size;
  let before: Awaited<ReturnType<typeof packet>>;
  let input: Awaited<ReturnType<typeof packet>>;
  let finished: Awaited<ReturnType<typeof packet>>;
  if (line === 1506) {
    await React.act(async () => button.current?.focus());
    before = await packet("stock button ref focus");
    await packet("Shift down", { action: "shift-down" });
    input = await packet("Shift+Tab down", { action: "shift-tab-down" });
    finished = await packet("Shift+Tab up", { action: "shift-tab-up" });
    await packet("Shift up", { action: "shift-up" });
  } else {
    before = opened;
    input = await packet("leave dialog trigger", { action: "mouse-hover", target: "outside" });
    if (line === 1638) {
      await React.act(async () => {
        const callbacks = [...pending.values()];
        pending.clear();
        for (const callback of callbacks) callback(performance.now());
      });
    }
    finished = await packet("after leave commands");
  }
  const settled = await packet("settled");
  write(id + "-summary", { title, line, pendingBeforeLeave, trace });

  for (const [down, up, target] of [
    [menuDown, menuUp, "menu-trigger"],
    [dialogDown, dialogClick, "dialog-trigger"],
  ] as const) {
    if (down) {
      expect(down.hit).toBe(target);
      expect(down.events).toContainEqual(
        expect.objectContaining({ target, type: "topPointerDown", pointerType: "mouse" }),
      );
      expect(up.hit).toBe(target);
    }
    expect(up.events.filter(({ type }) => type === "topClick").map(({ target }) => target)).toEqual(
      [target],
    );
  }
  expect(enter.hit).toBe("dialog-trigger");
  expect(enter.events).toContainEqual(
    expect.objectContaining({
      target: "dialog-trigger",
      type: "topPointerEnter",
      pointerType: "mouse",
    }),
  );
  expect(settled.visible).toEqual(["menu-popup", "dialog-popup"]);
  const opens = [
    ["menu", true, "trigger-press"],
    ["dialog", true, "trigger-press"],
  ];
  expect(menuDown.callbacks).toEqual(opens.slice(0, 1));
  expect((dialogDown ?? enter).callbacks).toEqual(opens.slice(0, 1));
  expect(dialogClick.callbacks).toEqual(opens);
  expect(callbacks).toEqual(opens);
  if (line === 1506) {
    expect(before.commands).toEqual(
      viewFocus
        ? [{ command: "focus", target: "dialog-button", destination: "dialog-button" }]
        : [],
    );
    expect(before.focus).toBe("dialog-button");
    expect(before.focusAncestors).toContain("dialog-popup");
    const move = before.beforeCommands === "dialog-button" ? opened : before;
    if (move === opened) {
      expect(opened.commands).toContainEqual(
        expect.objectContaining({ command: "focusPopupView", destination: "dialog-button" }),
      );
    }
    expect(move.beforeCommands).not.toBe("dialog-button");
    expect(move.events).toContainEqual(
      expect.objectContaining({ target: "dialog-button", type: "topFocus" }),
    );
    expect(input.before).toBe("dialog-button");
    expect(input.focus).not.toBe("dialog-button");
    expect(finished.focus).toBe(input.focus);
    expect(settled.focusAncestors).toContain(opened.modalScope);
    for (const [events, target, type] of [
      [input.events, "dialog-button", "topKeyDown"],
      [finished.events, input.focus, "topKeyUp"],
    ] as const) {
      expect(events.filter((event) => event.type === type && event.key === "Tab")).toEqual(
        defaultFlags ? [] : [expect.objectContaining({ target, type, key: "Tab", shiftKey: true })],
      );
    }
  } else {
    expect(input.hit).toBe("outside");
    expect(input.events).toContainEqual(
      expect.objectContaining({
        target: "dialog-trigger",
        type: "topPointerLeave",
        pointerType: "mouse",
      }),
    );
    expect(input.events).toContainEqual(
      expect.objectContaining({ target: "outside", type: "topPointerEnter", pointerType: "mouse" }),
    );
    if (line === 1575) {
      expect(before.focus).toBe("dialog-close");
      expect(before.focusAncestors).toContain("dialog-popup");
      expect(input.focus).toBe(before.focus);
      expect(finished.focus).toBe(before.focus);
      expect([...input.events, ...finished.events, ...settled.events]).not.toContainEqual(
        expect.objectContaining({ target: "dialog-close", type: "topBlur" }),
      );
    } else {
      expect(pendingBeforeLeave).toBeGreaterThan(0);
      expect(input.focusAncestors).toContain("menu-popup");
      expect(finished.events).toContainEqual(
        expect.objectContaining({ target: "dialog-close", type: "topFocus" }),
      );
    }
    expect(settled.focus).toBe("dialog-close");
    expect(settled.focusAncestors).toContain("dialog-popup");
    expect(settled.focusAncestors).not.toContain("menu-popup");
  }
});
