import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { performance as wallClock } from "node:perf_hooks";
import { setTimeout as wait } from "node:timers/promises";
import type { PopupTabContent } from "#popover-button-tab-fixture";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

const fabric = createPopupWindowHarness({
  getBoundingClientRect: () => [24, 48, 144, 48],
  viewFocus: false,
});
const { NativeModules, Text, TextInput, View } =
  require("react-native") as typeof import("react-native");
let mousePress: { identity: number[]; route: number } | undefined;
let mouseRelease: readonly number[] | undefined;
Object.defineProperty(NativeModules, "RnbaseMouseModifiers", {
  configurable: true,
  value: {
    consumeReleaseModifiers: () => -1,
    ...(process.env.RNBASE_POPOVER_CLICK_LEGACY !== "1" && {
      getPrimaryPressRoute: (...identity: number[]) =>
        mousePress &&
        identity.length === mousePress.identity.length &&
        identity.every((value, index) => value === mousePress?.identity[index])
          ? mousePress.route
          : 0,
      isPrimaryResponderClick: (...identity: number[]) =>
        mouseRelease !== undefined &&
        identity.length === mouseRelease.length &&
        identity.every((value, index) => value === mouseRelease?.[index]),
    }),
  },
});
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const { Popover } =
  require("@rnbase-ui/react/popover") as typeof import("@rnbase-ui/react/popover");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { PopoverButtonTabFixture } =
  require("#popover-button-tab-fixture") as typeof import("#popover-button-tab-fixture");

const arrangements = ["contained", "detached", "multiple"] as const;
const originals = [1029, 1058, 1093, 1114, 1162, 1187, 1238, 1287, 1351, 1378, 1458, 1484] as const;
const roundTripTitle =
  "FloatingFocusManager › JSDOM-only coverage: combobox, focus return, hover and tabIndex scenarios › standard tabbing back and forth of a non-modal floating element";
const customTriggerTitle =
  "<Popover.Trigger /> › should toggle closed with Enter or Space when rendering a <div>";
const dynamicTitle =
  "FloatingFocusManager › JSDOM-only coverage: combobox, focus return, hover and tabIndex scenarios › floating element with managed tabIndex is downgraded once content becomes tabbable";
const cases = [
  ...originals.flatMap((line) =>
    arrangements.map((arrangement) => ({ line, arrangement, control: "" })),
  ),
  ...["siblings", "veto-parent", "veto-child", "close-return"].map(
    (control) =>
      ({
        line: control === "veto-parent" ? 1187 : control === "veto-child" ? 1238 : 1378,
        arrangement: "contained",
        control,
      }) as const,
  ),
  ...["152-press", "152-hover-delay", "152-close-veto", "152-finger-close", "152-final-focus"].map(
    (control) => ({ line: 152, arrangement: "contained", control }) as const,
  ),
  ...[
    "460-forward",
    "460-backward",
    "474-eligible",
    "474-excluded",
    "474-inline",
    "474-rerender",
  ].map(
    (control) =>
      ({ line: control.startsWith("460") ? 460 : 474, arrangement: "contained", control }) as const,
  ),
  ...["", "488-opt-out", "488-veto", "488-button"].map(
    (control) => ({ line: 488, arrangement: "contained", control }) as const,
  ),
  { line: 3138, arrangement: "contained", control: "" } as const,
  { line: 3018, arrangement: "contained", control: "" } as const,
].map((entry) => {
  const id = entry.control || `${entry.line}-${entry.arrangement}`;
  return {
    ...entry,
    id,
    title:
      entry.line === 488
        ? entry.control || customTriggerTitle
        : entry.line === 3018
          ? dynamicTitle
          : entry.line === 3138
            ? roundTripTitle
            : id,
  };
});
type Scenario = (typeof cases)[number];

function Editor({ id }: { id: string }) {
  return <TextInput testID={id} showSoftInputOnFocus={false} />;
}

function Fixture({
  scenario,
  onChange,
  content,
  triggerTabIndex,
}: {
  scenario: Scenario;
  onChange: (record: string) => void;
  content?: PopupTabContent;
  triggerTabIndex?: -1 | 0;
}) {
  const handle = React.useMemo(() => Popover.createHandle(), []);
  const { arrangement, line, control } = scenario;
  if (line === 152) {
    return (
      <View testID="surface" collapsable={false}>
        <PortalHost>
          <Popover.Root
            onOpenChange={(open, details) => {
              onChange(`popover:${open}:${details.reason}`);
              if (!open && control === "152-close-veto") details.cancel();
            }}
          >
            <Popover.Trigger testID="trigger" openOnHover delay={300}>
              Open
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup
                  testID="popup"
                  finalFocus={
                    control === "152-final-focus"
                      ? (type) => {
                          onChange(`final:${type}`);
                          return false;
                        }
                      : undefined
                  }
                >
                  <Popover.Close testID="close">Close</Popover.Close>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </PortalHost>
      </View>
    );
  }
  if (line === 460 || line === 474) {
    const Host = control === "474-inline" ? React.Fragment : PortalHost;
    return (
      <View testID="surface" collapsable={false}>
        <Host>
          <Button testID="before">Before</Button>
          <Popover.Root
            onOpenChange={(open, details) => onChange(`popover:${open}:${details.reason}`)}
          >
            <Popover.Trigger
              testID="trigger"
              openOnHover
              delay={0}
              tabIndex={
                triggerTabIndex ??
                (line === 474 ? (control === "474-eligible" ? 0 : -1) : undefined)
              }
            >
              Toggle
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup testID="popup">
                  <Button testID="inner">Inside</Button>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
          <Button testID="following">After</Button>
        </Host>
      </View>
    );
  }
  if (line === 488) {
    return (
      <View testID="surface" collapsable={false}>
        <PortalHost>
          <Popover.Root
            onOpenChange={(open, details) => {
              onChange(`popover:${open}:${details.reason}`);
              if (open && control === "488-veto") details.cancel();
            }}
          >
            <Popover.Trigger
              testID="trigger"
              render={control === "488-button" ? undefined : <View />}
              nativeButton={control === "488-button"}
            >
              <Text>Toggle</Text>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup
                  testID="popup"
                  initialFocus={control === "488-opt-out" ? false : undefined}
                >
                  <Text>Content</Text>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
          <Button testID="following">Other button</Button>
        </PortalHost>
      </View>
    );
  }
  if (line === 3138 || line === 3018) {
    return (
      <View testID="surface" collapsable={false}>
        <PopoverButtonTabFixture
          content={content}
          onOpenChange={(open, details) => onChange(`popover:${open}:${details.reason}`)}
        />
      </View>
    );
  }
  const nested = line === 1187 || line === 1238;
  const contentFirst = line === 1458 || line === 1484;
  const retained = line === 1029 || line === 1058;
  const hoverFocus = line === 1093 || line === 1114;
  const hoverProps = hoverFocus
    ? { openOnHover: true, delay: 0, ...(line === 1114 && { closeDelay: 0 }) }
    : {};
  const hasFollowing = [1058, 1162, 1187, 1351, 1378, 1458].includes(line);
  const triggers = (
    <>
      <Popover.Trigger
        testID="trigger"
        handle={arrangement !== "contained" ? handle : undefined}
        {...hoverProps}
      >
        Toggle
      </Popover.Trigger>
      {hasFollowing && <Editor id="following" />}
      {arrangement === "multiple" && (
        <Popover.Trigger testID="trigger-2" handle={handle}>
          Toggle another
        </Popover.Trigger>
      )}
    </>
  );
  return (
    <View testID="surface" collapsable={false}>
      <PortalHost>
        {!nested && line !== 1093 && <Editor id="before" />}
        {arrangement !== "contained" && !contentFirst && triggers}
        <Popover.Root
          defaultOpen={!retained && !hoverFocus}
          handle={arrangement !== "contained" ? handle : undefined}
          onOpenChange={(open, details) => {
            onChange(`popover:${open}:${details.reason}`);
            if (!open && control === "veto-parent") details.cancel();
          }}
        >
          {arrangement === "contained" && !contentFirst && triggers}
          <Popover.Portal keepMounted={nested || retained}>
            <Popover.Positioner>
              <Popover.Popup testID="popup">
                {line === 1029 || line === 1093 ? (
                  <Popover.Close testID="close">Close</Popover.Close>
                ) : line === 1114 ? null : line === 1058 ? (
                  <Button testID="inside">Inside</Button>
                ) : nested ? (
                  <Combobox.Root
                    items={["a", "b"]}
                    onOpenChange={(open, details) => {
                      onChange(`combo:${open}:${details.reason}`);
                      if (!open && control === "veto-child") details.cancel();
                    }}
                  >
                    <Combobox.Input testID="editor" showSoftInputOnFocus={false} />
                    <Combobox.Portal>
                      <Combobox.Positioner>
                        <Combobox.Popup testID="combo-popup">
                          <Combobox.List testID="list">
                            <Combobox.Item value="a" testID="a">
                              a
                            </Combobox.Item>
                            <Combobox.Item value="b" testID="b">
                              b
                            </Combobox.Item>
                          </Combobox.List>
                        </Combobox.Popup>
                      </Combobox.Positioner>
                    </Combobox.Portal>
                  </Combobox.Root>
                ) : (
                  <Editor id="editor" />
                )}
                {control === "siblings" && <Button testID="sibling">Sibling</Button>}
                {control === "close-return" && <Popover.Close testID="close">Close</Popover.Close>}
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
          {arrangement === "contained" && contentFirst && triggers}
        </Popover.Root>
        {arrangement !== "contained" && contentFirst && triggers}
        {!nested && line !== 1058 && line !== 1093 && <Editor id="trailing" />}
      </PortalHost>
    </View>
  );
}

const exchange = process.env.RNBASE_POPOVER_TAB_EXCHANGE;
const filter = new RegExp(process.env.RNBASE_POPOVER_TAB_FILTER ?? ".");
const selected = cases.filter(({ id }) => filter.test(id));
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const observed = [
  "popup",
  "combo-popup",
  "list",
  "a",
  "b",
  "trigger",
  "editor",
  "inner",
  "close",
  "inside",
  "following",
];

function write(name: string, value: unknown) {
  const file = join(exchange!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

type Result = {
  observedHosts?: Record<number, { identity: number }>;
  focus: number;
  hit: number;
  pointerEvents?: boolean;
  genericKeys: boolean;
  focusClass: string | null;
  focusIdentity?: number;
  targetFocusable?: boolean;
  visibleTags: number[];
  rejectedCommands: unknown[];
  events: {
    tag: number;
    type: string;
    primaryPressRoute?: number;
    primaryResponderClick?: boolean;
    payload: {
      key?: string;
      targetSurface?: number;
      target?: number;
      identifier?: number;
      timestamp?: number;
    };
  }[];
};

type Checkpoint = {
  triggerIdentity?: number;
  label: string;
  focus: string | number;
  hit: string | number;
  pointerEvents?: boolean;
  genericKeys: boolean;
  focusClass: string | null;
  focusIdentity?: number;
  targetFocusable?: boolean;
  open: boolean;
  combo: boolean;
  items: string[];
  activeItem: unknown;
  triggerHidden: boolean;
  popupHost: number | null;
  shown: (string | number)[];
  changes: string[];
  rejected: unknown[];
  events: [string | number, string, string | undefined][];
};

async function read(name: string): Promise<Result> {
  const file = join(exchange!, name + ".json");
  const deadline = wallClock.now() + 160_000;
  while (!existsSync(file) && wallClock.now() < deadline) {
    await wait(10);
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
  async (scenario) => {
    const { id, line, control } = scenario;
    if (line === 152) {
      jest.useFakeTimers({
        doNotFake: [
          "nextTick",
          "setImmediate",
          "queueMicrotask",
          "requestAnimationFrame",
          "cancelAnimationFrame",
        ],
      });
    }
    const focusChanges: string[] = [];
    const frames = new Map<number, FrameRequestCallback>();
    let frame = 0;
    let index = 0;
    let nodes = new Map<number, PopupWindowNode>();
    const trace: Checkpoint[] = [];
    jest.spyOn(globalThis, "requestAnimationFrame").mockImplementation((run) => {
      frames.set(++frame, run);
      return frame;
    });
    jest.spyOn(globalThis, "cancelAnimationFrame").mockImplementation((id) => {
      if (id != null) frames.delete(id);
    });

    async function packet(label: string, action?: string, target?: string, key?: string) {
      const name = (tag: number) =>
        nodes.get(tag)?.props?.testID ?? previous.get(tag)?.props?.testID ?? tag;
      const file = `${id}-${index++}`;
      const previous = nodes;
      nodes = new Map();
      const tree = projectPopupWindow(find("surface")!, nodes, [
        "comboboxTabBindings",
        "skipKeyboardTab",
        "accessibilityLabel",
        "aria-activedescendant",
      ]);
      const commands = takePopupFocusCommands(fabric);
      write(file + "-send", {
        tree,
        commands,
        action,
        key,
        target: target && find(target)?.tag,
        ...((line === 152 || line === 1029) && { observeHosts: [find("trigger")!.tag] }),
        observeTags: observed.flatMap((part) => find(part)?.tag ?? []),
      });
      const result = await read(file + "-receive");
      const start = result.events.find((event) => event.type === "topTouchStart");
      mousePress = start?.primaryPressRoute
        ? {
            route: start.primaryPressRoute,
            identity: [
              start.payload.targetSurface!,
              start.payload.target!,
              start.payload.identifier!,
              start.payload.timestamp!,
            ],
          }
        : undefined;
      const end = result.events.find(
        (event) => event.type === "topTouchEnd" && event.primaryResponderClick,
      )?.payload;
      mouseRelease = end
        ? [end.targetSurface!, end.target!, end.identifier!, end.timestamp!]
        : undefined;
      await fabric.dispatchBatch(
        result.events.flatMap(({ tag, type, payload }) => {
          const node = nodes.get(tag) ?? previous.get(tag);
          return node ? [{ node, type, payload }] : [];
        }),
      );
      const editorProps = find("editor")?.props as Record<string, unknown> | undefined;
      const trigger = find("trigger")?.props as Record<string, unknown> | undefined;
      const checkpoint: Checkpoint = {
        label,
        ...((line === 152 || line === 1029) && {
          triggerIdentity: result.observedHosts![find("trigger")!.tag]!.identity,
        }),
        focus: name(result.focus),
        hit: name(result.hit),
        pointerEvents: result.pointerEvents,
        genericKeys: result.genericKeys,
        focusClass: result.focusClass,
        focusIdentity: result.focusIdentity,
        targetFocusable: result.targetFocusable,
        open: find("trigger")?.props?.accessibilityState?.expanded === true,
        combo: Boolean(find("list")),
        items: result.visibleTags.map(name).filter((part) => part === "a" || part === "b"),
        activeItem: editorProps?.["aria-activedescendant"] ?? null,
        triggerHidden: trigger?.importantForAccessibility === "no-hide-descendants",
        popupHost: find("popup")?.tag ?? null,
        shown: result.visibleTags.map(name),
        changes: [...focusChanges],
        rejected: result.rejectedCommands,
        events: result.events.map(({ tag, type, payload }) => [name(tag), type, payload.key]),
      };
      trace.push(checkpoint);
      return checkpoint;
    }

    async function settle(label: string, target?: string) {
      let checkpoint = await packet(label, undefined, target);
      for (let tick = 1; tick <= 4; tick++) {
        const callbacks = [...frames.values()];
        frames.clear();
        await React.act(async () => callbacks.forEach((run) => run(performance.now())));
        checkpoint = await packet(`${label} frame ${tick}`, undefined, target);
      }
      return checkpoint;
    }

    async function press(key: string, label = key) {
      const down = await packet(label + " down", "key-down", undefined, key);
      const up = await packet(label + " up", "key-up");
      return { down, up, settled: await settle(label) };
    }

    const traceMouse = [152, 1029, 1058, 3138].includes(line) || control === "close-return";
    write(id + "-plan", {
      initialFocusReplay: true,
      tracePopupClick: traceMouse,
      tracePopupPressRoute: traceMouse,
      tracePopupFocus:
        line === 1093 ||
        line === 1114 ||
        line === 1029 ||
        line === 1058 ||
        line === 152 ||
        line === 460 ||
        line === 474 ||
        line === 488,
    });
    try {
      async function renderFixture(content?: PopupTabContent, triggerTabIndex?: -1 | 0) {
        await React.act(async () =>
          fabric.renderer.render(
            <Fixture
              scenario={scenario}
              onChange={(record) => focusChanges.push(record)}
              content={content}
              triggerTabIndex={triggerTabIndex}
            />,
            surface,
            null,
            true,
          ),
        );
      }
      await renderFixture(line === 3018 ? "empty" : undefined);
      if (line === 1093 || line === 1114) {
        const origin = line === 1093 ? "trigger" : "trailing";
        await settle("initially closed");
        const focused = await packet("focus original host", "focus", origin);
        expect(focused).toMatchObject({ focus: origin, open: false });
        expect(focused.focusIdentity).toBeGreaterThan(0);
        const pointer = process.env.RNBASE_POPOVER_TAB_POINTER_EVENTS !== "false";
        const hover = await packet("hover trigger", "mouse-hover", "trigger");
        expect(hover).toMatchObject({ hit: "trigger", pointerEvents: pointer });
        expect(
          hover.events.some(([id, type]) => id === "trigger" && type === "topPointerEnter"),
        ).toBe(pointer);
        const opened = await settle("hover open");
        const openChanges = pointer ? ["popover:true:trigger-hover"] : [];
        expect(opened).toMatchObject({
          open: pointer,
          focus: origin,
          focusIdentity: focused.focusIdentity,
          changes: openChanges,
        });
        expect(opened.shown.includes("popup")).toBe(pointer);
        if (line === 1093) {
          expect(opened.shown.includes("close")).toBe(pointer);
        } else {
          const moved = await packet("hover first editor", "mouse-hover", "before");
          expect(moved.hit).toBe("before");
          expect(
            moved.events.some(([id, type]) => id === "trigger" && type === "topPointerLeave"),
          ).toBe(pointer);
          const closed = await settle("hover close");
          expect(closed).toMatchObject({
            open: false,
            focus: "trailing",
            focusIdentity: focused.focusIdentity,
            popupHost: null,
            changes: pointer ? [...openChanges, "popover:false:trigger-hover"] : [],
          });
        }
        const events = trace.flatMap((step) => step.events);
        expect(events.some(([id, type]) => id === origin && type === "topBlur")).toBe(false);
        return;
      }
      if (line === 1029 || line === 1058) {
        const child = line === 1029 ? "close" : "inside";
        const mounted = await settle("mounted");
        expect(mounted.open).toBe(false);
        expect(mounted.shown).not.toContain("popup");
        const popup = find("popup")!.tag;
        const target = find(child)!.tag;
        async function click(part: string) {
          const down = await packet(part + " press", "mouse-down", part);
          const up = await packet(part + " release", "mouse-up", part);
          expect(down.hit).toBe(part);
          expect(up.hit).toBe(part);
          return settle(part + " settled", part);
        }
        const opened = await click("trigger");
        expect(opened).toMatchObject({ open: true, popupHost: popup });
        expect(opened.shown).toEqual(expect.arrayContaining(["popup", child]));
        if (line === 1029) {
          const closed = await click("close");
          expect(closed).toMatchObject({ open: false, focus: "trigger", popupHost: popup });
          expect(closed.shown).not.toContain("popup");
          expect(mounted.triggerIdentity).toBeGreaterThan(0);
          expect(closed.focusIdentity).toBe(mounted.triggerIdentity);
          expect(closed.changes).toEqual([
            "popover:true:trigger-press",
            "popover:false:close-press",
          ]);
        } else {
          expect(opened.focus).toBe("inside");
          const closed = (await press("Tab")).settled;
          expect(closed).toMatchObject({ open: false, focus: "following", popupHost: popup });
          expect(find("inside")?.tag).toBe(target);
          expect(closed.shown).not.toContain("popup");
          expect(closed.shown).not.toContain("inside");
          const reopened = await click("trigger");
          expect(reopened).toMatchObject({ open: true, focus: "inside", popupHost: popup });
          expect(find("inside")?.tag).toBe(target);
          expect(opened.focusIdentity).toBeGreaterThan(0);
          expect(reopened.focusIdentity).toBe(opened.focusIdentity);
          expect(reopened.shown).toContain("inside");
          expect(reopened.changes).toEqual([
            "popover:true:trigger-press",
            "popover:false:focus-out",
            "popover:true:trigger-press",
          ]);
        }
        return;
      }
      if (line === 152) {
        const pointer = process.env.RNBASE_POPOVER_TAB_POINTER_EVENTS !== "false";
        const trigger = find("trigger")!.tag;
        const mounted = await settle("mounted");
        expect(mounted.triggerIdentity).toBeTruthy();
        const hover = await packet("hover trigger", "mouse-hover", "trigger");
        expect(hover).toMatchObject({
          hit: "trigger",
          pointerEvents: pointer,
          open: false,
          changes: [],
        });
        expect(
          hover.events.some(([id, type]) => id === "trigger" && type === "topPointerEnter"),
        ).toBe(pointer);
        async function advance(ms: number) {
          await React.act(async () => jest.advanceTimersByTimeAsync(ms));
          return settle(`after ${ms} ms`);
        }
        if (control === "152-hover-delay") {
          expect(await advance(299)).toMatchObject({ open: false, popupHost: null, changes: [] });
          const delayed = await advance(1);
          expect(delayed).toMatchObject({
            open: pointer,
            changes: pointer ? ["popover:true:trigger-hover"] : [],
          });
          expect(delayed.shown.includes("close")).toBe(pointer);
          return;
        }
        expect(await advance(100)).toMatchObject({ open: false, popupHost: null, changes: [] });
        async function click(target: string, tool = "mouse") {
          for (const action of [tool + "-down", tool + "-up"]) {
            expect((await packet(`${target} ${action}`, action, target)).hit).toBe(target);
          }
          return settle(`${target} click`);
        }
        const opened = await click("trigger");
        expect(opened).toMatchObject({ open: true, changes: ["popover:true:trigger-press"] });
        expect(opened.shown).toContain("close");
        const held = await advance(1000);
        expect(held).toMatchObject({
          open: true,
          popupHost: opened.popupHost,
          changes: opened.changes,
        });
        const closed = await click("close", control === "152-finger-close" ? "touch" : "mouse");
        expect(find("trigger")!.tag).toBe(trigger);
        expect(closed.changes).toEqual([
          "popover:true:trigger-press",
          "popover:false:close-press",
          ...(control === "152-final-focus" ? ["final:mouse"] : []),
        ]);
        if (control === "152-close-veto") {
          expect(closed).toMatchObject({ open: true, popupHost: opened.popupHost });
        } else if (control === "152-finger-close" || control === "152-final-focus") {
          expect(closed).toMatchObject({ open: false, popupHost: null });
          expect(closed.focus).not.toBe("trigger");
        } else {
          expect(closed).toMatchObject({ open: false, popupHost: null, focus: "trigger" });
          expect(closed.focusIdentity).toBe(mounted.triggerIdentity);
        }
        return;
      }
      if (line === 460 || line === 474) {
        await settle("mounted");
        const hovered = await packet("hover trigger", "mouse-hover", "trigger");
        expect(hovered.hit).toBe("trigger");
        const opened = await settle("hover open");
        const pointerEvents = process.env.RNBASE_POPOVER_TAB_POINTER_EVENTS !== "false";
        expect(hovered.pointerEvents).toBe(pointerEvents);
        const entered = hovered.events.some(
          ([id, event]) => id === "trigger" && event === "topPointerEnter",
        );
        expect(entered).toBe(pointerEvents);
        const state = {
          open: pointerEvents,
          changes: pointerEvents ? ["popover:true:trigger-hover"] : [],
        };
        expect(opened).toMatchObject(state);
        expect(opened.shown.includes("inner")).toBe(pointerEvents);
        const from = line === 460 ? "trigger" : "before";
        const start = await packet("focus starting button", "focus", from);
        expect(start).toMatchObject({ ...state, focus: from });
        const backward = control === "460-backward";
        // Without PortalHost, the fallback places the open popup between the trigger and After.
        const next = control === "474-inline" && pointerEvents ? "inner" : "following";
        const destination = backward ? "before" : control === "474-eligible" ? "trigger" : next;
        const moved = await press(backward ? "Shift+Tab" : "Tab");
        expect(moved.settled).toMatchObject({
          ...state,
          focus: destination,
          popupHost: opened.popupHost,
        });
        expect(moved.settled.shown.includes("inner")).toBe(pointerEvents);
        if (control === "474-excluded" || control === "474-inline" || control === "474-rerender") {
          expect((await press("Shift+Tab")).settled).toMatchObject({ ...state, focus: "before" });
          const excluded = await packet(
            "programmatic focus on excluded trigger",
            "focus",
            "trigger",
          );
          expect(excluded).toMatchObject({ ...state, focus: "trigger" });
          expect((await press("Tab")).settled).toMatchObject({ ...state, focus: next });
          if (control === "474-rerender") {
            await renderFixture(undefined, 0);
            await settle("tabIndex zero");
            const enabled = (await press("Shift+Tab")).settled;
            expect(enabled).toMatchObject({
              ...state,
              focus: "trigger",
              focusIdentity: excluded.focusIdentity,
            });
            await renderFixture(undefined, -1);
            await settle("tabIndex minus one");
            expect((await press("Tab")).settled).toMatchObject({ ...state, focus: "following" });
            expect((await press("Shift+Tab")).settled).toMatchObject({ ...state, focus: "before" });
          }
        }

        return;
      }
      if (line === 488) {
        const trigger = find("trigger")!.tag;
        const start = await packet("focus custom trigger", "focus", "trigger");
        expect(start.focus).toBe("trigger");
        const requests: string[] = [];
        const triggerFocus = { focus: "trigger", focusIdentity: start.focusIdentity };
        expect(start.focusIdentity).toBeTruthy();
        if (control === "488-veto" || control === "488-opt-out") {
          const veto = control === "488-veto";
          for (const key of ["Enter", " "]) {
            requests.push("popover:true:trigger-press");
            expect((await press(key)).settled).toMatchObject({
              ...triggerFocus,
              open: !veto,
              changes: requests,
            });
            if (!veto) {
              requests.push("popover:false:trigger-press");
              expect((await press(key)).settled).toMatchObject({
                ...triggerFocus,
                open: false,
                changes: requests,
              });
            }
          }
          return;
        }
        for (const [openKey, closeKey] of [
          ["Enter", "Enter"],
          ["Enter", " "],
          [" ", " "],
        ]) {
          const opened = (await press(openKey, "open")).settled;
          const returned = (await press("Shift+Tab", "return to trigger")).settled;
          const closed = (await press(closeKey, "close")).settled;
          requests.push("popover:true:trigger-press");
          expect(opened).toMatchObject({ focus: "popup", open: true, changes: requests });
          expect(opened.shown).toContain("popup");
          expect(returned).toMatchObject({
            ...triggerFocus,
            open: true,
            popupHost: opened.popupHost,
            changes: requests,
          });
          requests.push("popover:false:trigger-press");
          expect(closed).toMatchObject({ ...triggerFocus, open: false, changes: requests });
          expect(closed.shown).not.toContain("popup");
        }
        expect(find("trigger")!.tag).toBe(trigger);
        expect(trace.flatMap((step) => step.rejected)).toEqual([]);
        return;
      }
      if (line === 3018) {
        const initial = await settle("initial empty");
        await packet("focus reference", "focus", "trigger");
        const observations = [];
        for (const [label, content, destination] of [
          ["empty", "empty", "popup"],
          ["inserted", "enabled", "inner"],
          ["disabled", "disabled", "popup"],
          ["enabled again", "enabled", "inner"],
          ["removed", "empty", "popup"],
        ] as const) {
          if (label !== "empty") await renderFixture(content);
          const beforeTab = await settle(label, "popup");
          const inner = find("inner");
          const disabled = inner?.props?.accessibilityState?.disabled === true;
          const forward = await press("Tab", label + " Tab");
          const reverse = await press("Shift+Tab", label + " Shift+Tab");
          observations.push({ content, destination, beforeTab, forward, reverse, disabled });
        }
        const fallback = await press("Tab", "revisit empty popup");
        await renderFixture("enabled");
        const addedWhileFocused = await settle("button inserted during fallback focus", "popup");
        const fromFallback = await press("Tab", "Tab from previously empty popup");
        const afterHandoff = await packet("popup after focus handoff", undefined, "popup");
        const state = { open: true, popupHost: initial.popupHost, changes: [] };
        expect(initial).toMatchObject(state);
        expect(initial.popupHost).not.toBeNull();
        for (const {
          content,
          destination,
          beforeTab,
          forward,
          reverse,
          disabled,
        } of observations) {
          expect(beforeTab).toMatchObject({ ...state, focus: "trigger", targetFocusable: false });
          expect(beforeTab.shown.includes("inner")).toBe(content !== "empty");
          expect(disabled).toBe(content === "disabled");
          for (const phase of Object.values(forward)) {
            expect(phase).toMatchObject({ ...state, focus: destination });
          }
          for (const phase of Object.values(reverse)) {
            expect(phase).toMatchObject({ ...state, focus: "trigger" });
          }
        }
        expect(fallback.settled).toMatchObject({ ...state, focus: "popup" });
        expect(addedWhileFocused).toMatchObject({
          ...state,
          focus: "popup",
          targetFocusable: true,
        });
        for (const phase of Object.values(fromFallback)) {
          expect(phase).toMatchObject({ ...state, focus: "inner" });
        }
        expect(afterHandoff).toMatchObject({ ...state, focus: "inner", targetFocusable: false });
        expect(trace.flatMap((step) => step.rejected)).toEqual([]);
        return;
      }
      if (line === 3138) {
        const closed = await settle("initially closed");
        await packet("trigger mouse press", "mouse-down", "trigger");
        await packet("trigger mouse release", "mouse-up", "trigger");
        const opened = await settle("opened");
        const reverse = await press("Shift+Tab");
        const forward = await press("Tab");
        expect(closed).toMatchObject({ open: false, popupHost: null });
        const changes = ["popover:true:trigger-press"];
        expect(opened).toMatchObject({ focus: "inner", open: true, changes });
        expect(opened.popupHost).not.toBeNull();
        for (const phase of Object.values(reverse)) {
          expect(phase).toMatchObject({
            focus: "trigger",
            open: true,
            popupHost: opened.popupHost,
            changes,
          });
        }
        for (const phase of Object.values(forward)) {
          expect(phase).toMatchObject({
            focus: "inner",
            open: true,
            popupHost: opened.popupHost,
            changes,
          });
        }
        return;
      }
      const initial = await settle("initial");
      const nested = line === 1187 || line === 1238;
      if ([1162, 1287, 1351, 1458, 1484].includes(line)) {
        const focused = await packet("original explicit focus", "focus", "editor");
        expect(focused).toMatchObject({ focus: "editor", open: true });
      }
      if (nested) {
        await packet("editor mouse press", "mouse-down", "editor");
        await packet("editor mouse release", "mouse-up", "editor");
        const expanded = await settle("expanded");
        expect(expanded).toMatchObject({
          focus: "editor",
          open: true,
          combo: true,
          items: ["a", "b"],
          activeItem: null,
          triggerHidden: false,
        });
      }
      if (control === "close-return") {
        await packet("close mouse press", "mouse-down", "close");
        await packet("close mouse release", "mouse-up", "close");
      }
      const roundTripRequired = [1287, 1378, 1484].includes(line);
      const reverse = line === 1238 || roundTripRequired;
      const firstPress =
        control === "close-return"
          ? null
          : await press(control === "siblings" ? "Tab" : reverse ? "Shift+Tab" : "Tab");
      const first = firstPress?.settled ?? (await settle("closed"));
      const roundTrip = !control && roundTripRequired ? await press("Tab") : null;
      const siblingReturn = control === "siblings" ? await press("Shift+Tab") : null;

      expect(initial).toMatchObject({
        focus: "editor",
        focusClass: "ReactEditText",
        open: true,
        combo: false,
      });
      const focus =
        control === "siblings"
          ? "sibling"
          : reverse || control === "close-return"
            ? "trigger"
            : "following";
      const state = {
        focus,
        open: control === "close-return" ? false : reverse || control === "veto-parent",
        combo: control === "veto-child",
        items: control === "veto-child" ? ["a", "b"] : [],
        activeItem: null,
      };
      expect(first).toMatchObject(state);
      if (firstPress) {
        expect(firstPress.down.focus).toBe(focus);
        expect(firstPress.up.focus).toBe(focus);
      }
      if (nested && !control && line === 1187) {
        expect(first.popupHost).toBe(initial.popupHost);
        expect(first.shown).not.toContain("popup");
      }
      if ([1162, 1351, 1458].includes(line)) expect(first.popupHost).toBeNull();
      if (state.open) expect(first.popupHost).toBe(initial.popupHost);
      if (line === 1484) expect(first.shown).toContain("popup");
      for (const returning of [roundTrip, siblingReturn]) {
        if (!returning) continue;
        const state = { focus: "editor", open: true, popupHost: initial.popupHost, changes: [] };
        expect(returning.down).toMatchObject(state);
        expect(returning.up).toMatchObject(state);
        expect(returning.settled).toMatchObject(state);
      }
      if (control === "veto-parent" || control === "veto-child")
        expect(first.changes.filter((call) => call.endsWith(":focus-out"))).toContain(
          control === "veto-parent" ? "popover:false:focus-out" : "combo:false:focus-out",
        );
      expect(trace.flatMap((step) => step.rejected)).toEqual([]);
      const keyDowns = trace.flatMap((step) =>
        step.events.filter((event) => event[1] === "topKeyDown"),
      );
      const tabPresses = trace.filter(
        (step) => step.label === "Tab down" || step.label === "Shift+Tab down",
      );
      expect(keyDowns.map((event) => event[2])).toEqual(
        initial.genericKeys ? tabPresses.map(() => "Tab") : [],
      );
    } finally {
      write(`${id}-${index}-send`, { action: "done" });
      write(id + "-summary", trace);
      if (line === 152) jest.useRealTimers();
    }
  },
  180_000,
);
