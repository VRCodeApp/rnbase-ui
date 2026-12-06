import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";
import type { Host, OnChange } from "#popup-focus-dismiss-fixture";

const stock = process.env.RNBASE_POPUP_REFERENCE_FOCUS_OUT_DEFAULT_FLAGS !== "false";
const fabric = createPopupWindowHarness({ viewFocus: !stock, imperativeEvents: !stock });
const { View } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { mergeProps } =
  require("@rnbase-ui/react/merge-props") as typeof import("@rnbase-ui/react/merge-props");
const { Popover } =
  require("@rnbase-ui/react/popover") as typeof import("@rnbase-ui/react/popover");
const { FloatingFocusManager, useFloatingRootStore, privateNative, holdFrames } =
  require("#floating-focus-replay-fixture") as typeof import("#floating-focus-replay-fixture");

const { useClick } = privateNative<Pick<typeof import("#popup-focus-dismiss-fixture"), "useClick">>(
  "utils/popups/interactions/useClick.native.js",
);
const { useDismiss } = privateNative<
  Pick<typeof import("#popup-focus-dismiss-fixture"), "useDismiss">
>("utils/popups/interactions/useDismiss.native.js");
const { FloatingPortal } = require("#private-floating-portal");
const portalCases = [
  { id: "1993", title: "focuses inside element, tabbing out focuses last document element" },
  { id: "2217", title: "shift+tab" },
  { id: "no-neighbor", title: "closes once when forward Tab exhausts the outside order" },
  {
    id: "no-neighbor-keep",
    title: "returns to the only trigger when focus-out closing is disabled",
  },
  { id: "veto-portal-exit", title: "delivers outside focus once when the caller cancels closure" },
] as const;
const nonmodalCases = [
  {
    id: "1048",
    title: "clicking a nested click trigger does not suppress the next focus-out close",
  },
  { id: "1534", title: "supports keepMounted behavior" },
  { id: "veto-escape", title: "lets a focused child cancel Escape before dismissal" },
] as const;

const scenarios = [
  {
    id: "open",
    title: "focus leaving the reference closes the floating element while it is open",
  },
  {
    id: "already-closed",
    title:
      "focus leaving the reference does not close again a floating element that already closed",
  },
  { id: "inside-first", title: "observes popup focus before the reference leaves" },
  { id: "veto", title: "keeps the popup open when the reference focus-out is canceled" },
] as const;
type Scene = (typeof scenarios)[number]["id"];

function KeptMounted({
  id,
  change,
  focused,
}: {
  id: Scene;
  change: OnChange;
  focused: (id: string, event: object) => void;
}) {
  const [open, setOpen] = React.useState(true);
  const store = useFloatingRootStore({
    open,
    onOpenChange(next, details) {
      if (id === "veto") details.cancel();
      change(next, details);
      if (!details.isCanceled) setOpen(next);
    },
  });
  // These are the same root store fields written by the upstream test's ref setters.
  const popup = React.useCallback(
    (node: Host | null) => store.update({ positionerElement: node }),
    [store],
  );
  const reference = React.useCallback(
    (node: Host | null) => store.update({ anchorElement: node }),
    [store],
  );
  return (
    <>
      <FloatingFocusManager store={store} modal={false} initialFocus={false} closeOnFocusOut>
        <View ref={popup} testID="floating" nativeID={String(open)} collapsable={false}>
          {id === "inside-first" && (
            <View
              testID="inside"
              focusable
              onFocus={({ nativeEvent }) => focused("inside", nativeEvent)}
            />
          )}
        </View>
      </FloatingFocusManager>
      <View testID="close" focusable onClick={() => setOpen(false)} />
      <View
        ref={reference}
        testID="reference"
        focusable
        onFocus={({ nativeEvent }) => focused("reference", nativeEvent)}
      />
      <View testID="last" focusable onFocus={({ nativeEvent }) => focused("last", nativeEvent)} />
    </>
  );
}

type NativeEvent = { tag: number; type: string; payload: { target?: number; key?: string } };
type NativePacket = {
  before: number;
  focus: number;
  focusClass: string;
  genericKeys: boolean;
  windowFocused: boolean;
  touchMode: boolean;
  visibleTags: number[];
  focusTimeline: [phase: string, from: number, to: number][];
  events: NativeEvent[];
  rejectedCommands: unknown[];
};

const exchange = process.env.RNBASE_POPUP_REFERENCE_FOCUS_OUT_EXCHANGE;
const surface = 1;
const find = (id: string) => fabric.find(surface, id)!;

function write(name: string, value: unknown) {
  const file = join(exchange!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

async function read(name: string): Promise<NativePacket> {
  const file = join(exchange!, name + ".json");
  const deadline = Date.now() + 60_000;
  while (!existsSync(file) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return JSON.parse(readFileSync(file, "utf8"));
}

async function exchangePacket(
  name: string,
  action?: string,
  target?: string,
  key?: string,
  observeTags?: number[],
) {
  const nodes = new Map<number, PopupWindowNode>();
  const tree = projectPopupWindow(find("surface"), nodes);
  const commands = takePopupFocusCommands(fabric, ["focusMenuTabTarget"]);
  write(name + "-send", {
    tree,
    action,
    key,
    target: target && find(target).tag,
    commands,
    observeTags,
  });
  const result = await read(name + "-receive");
  await fabric.dispatchBatch(
    result.events.flatMap(({ tag, type, payload }) => {
      const node = nodes.get(tag);
      return node ? [{ node, type, payload }] : [];
    }),
  );
  expect(result.rejectedCommands).toEqual([]);
  return { result, commands };
}

beforeAll(() => {
  if (exchange)
    write("scenarios", {
      ids: [...scenarios, ...nonmodalCases, ...portalCases].map(({ id }) => id),
    });
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

describe("FloatingFocusManager › prop: closeOnFocusOut", () => {
  (exchange ? test : test.skip).each(scenarios)(
    "$title",
    async ({ id }) => {
      const changed = jest.fn<ReturnType<OnChange>, Parameters<OnChange>>();
      const delivered: { id: string; event: object }[] = [];
      const focusCommands: ReturnType<typeof takePopupFocusCommands> = [];
      const trace: unknown[] = [];
      let index = 0;
      let tabEvent: object | undefined;

      async function packet(action?: string, target?: string, key?: string) {
        const { result, commands } = await exchangePacket(id + "-" + index++, action, target, key, [
          find("floating").tag,
        ]);
        focusCommands.push(...commands);
        trace.push({
          action: action ?? "commit",
          result,
          commands,
          open: find("floating").props?.nativeID === "true",
          delivered: delivered.map(({ id: host }) => host),
          changes: changed.mock.calls.map(([open, details]) => ({
            open,
            reason: details.reason,
            canceled: details.isCanceled,
            destinationEvent: details.event === tabEvent && tabEvent !== undefined,
          })),
        });
        return result;
      }

      write(id + "-plan", {
        tracePopupFocus: true,
        navigationReplay: true,
      });
      try {
        await React.act(async () =>
          fabric.renderer.render(
            <View testID="surface" collapsable={false}>
              <PortalHost>
                <KeptMounted
                  id={id}
                  change={changed}
                  focused={(host, event) => {
                    delivered.push({ id: host, event });
                    if (host === "last") tabEvent = event;
                  }}
                />
              </PortalHost>
            </View>,
            surface,
            null,
            true,
          ),
        );
        const popup = find("floating").tag;
        const reference = find("reference").tag;
        const last = find("last").tag;
        expect(find("floating").props?.nativeID).toBe("true");
        if (id === "already-closed") {
          await packet("view-click", "close");
          expect(find("floating").props?.nativeID).toBe("false");
          const closed = await packet();
          if (!stock) expect(closed.focus).toBe(reference);
        } else if (id === "inside-first") {
          expect((await packet("focus-from-touch", "inside")).focus).toBe(find("inside").tag);
        }

        const from = await packet("focus-from-touch", "reference");
        expect(from.focus).toBe(reference);
        expect(delivered.map(({ id: host }) => host)).toEqual(
          id === "inside-first" ? ["inside", "reference"] : ["reference"],
        );
        expect(changed).toHaveBeenCalledTimes(0);
        expect(find("floating").props?.nativeID).toBe(String(id !== "already-closed"));

        const down = await packet("key-down", undefined, "Tab");
        const changesAtDestination = changed.mock.calls.slice();
        const eventAtDestination = tabEvent;
        const up = await packet("key-up");
        const settled = await packet();
        expect(down).toMatchObject({
          before: reference,
          focus: last,
          focusClass: "ReactViewGroup",
          genericKeys: !stock,
          windowFocused: true,
          touchMode: false,
        });
        expect(down.focusTimeline).toContainEqual(["action", reference, last]);
        expect(down.events).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ tag: reference, type: "topBlur" }),
            expect.objectContaining({ tag: last, type: "topFocus" }),
          ]),
        );
        expect(down.events.some(({ type }) => type === "topKeyDown")).toBe(!stock);
        expect(delivered.map(({ id: host }) => host)).toEqual(
          id === "inside-first" ? ["inside", "reference", "last"] : ["reference", "last"],
        );
        expect(focusCommands).toEqual(
          id === "already-closed" && !stock ? [{ tag: reference, name: "focus", args: [] }] : [],
        );
        expect(eventAtDestination).toBeDefined();
        expect(changesAtDestination).toHaveLength(id === "already-closed" ? 0 : 1);
        if (id !== "already-closed") {
          const [open, details] = changesAtDestination[0]!;
          expect([open, details.reason, details.isCanceled]).toEqual([
            false,
            "focus-out",
            id === "veto",
          ]);
          expect(details.event).toBe(eventAtDestination);
        }

        expect(up.focus).toBe(last);
        expect(settled.focus).toBe(last);
        expect(settled.visibleTags).toContain(popup);
        expect(find("floating").tag).toBe(popup);
        expect(find("floating").props?.nativeID).toBe(String(id === "veto"));
        expect(changed).toHaveBeenCalledTimes(changesAtDestination.length);
        expect(takePopupFocusCommands(fabric)).toEqual([]);
      } finally {
        write(id + "-trace", trace);
        write(id + "-" + index + "-send", { action: "done" });
      }
    },
    240_000,
  );
});

function NonmodalPopup({
  kept,
  change,
  vetoEscape,
}: {
  kept: boolean;
  change: OnChange;
  vetoEscape: boolean;
}) {
  const canceledOnce = React.useRef(false);
  const [open, setOpen] = React.useState(false);
  const store = useFloatingRootStore({
    open,
    onOpenChange(next, details) {
      change(next, details);
      if (!details.isCanceled) setOpen(next);
    },
  });
  const click = useClick(store);
  const dismiss = useDismiss(store, { enabled: kept });
  const reference = React.useCallback(
    (host: Host | null) => store.update({ anchorElement: host }),
    [store],
  );
  const popup = React.useCallback(
    (host: Host | null) => store.update({ positionerElement: host }),
    [store],
  );
  return (
    <View testID="state" nativeID={String(open)} collapsable={false}>
      <Button
        ref={reference}
        testID="reference"
        {...(kept
          ? mergeProps<typeof Button>(click.reference, dismiss.reference)
          : { onClick: () => setOpen(true) })}
      >
        Open
      </Button>
      {(kept || open) && (
        <FloatingFocusManager store={store} modal={false} disabled={kept && !open}>
          <View ref={popup} testID="floating" collapsable={false} {...dismiss.floating}>
            {kept ? (
              <Button
                testID="child"
                onKeyDown={
                  vetoEscape
                    ? (event) => {
                        if (!canceledOnce.current && event.nativeEvent.key === "Escape") {
                          canceledOnce.current = true;
                          event.preventDefault();
                        }
                      }
                    : undefined
                }
              >
                Child
              </Button>
            ) : (
              // The upstream trigger is marked but never opens a second popup.
              <Popover.Root open={false}>
                <Popover.Trigger testID="nested-trigger">Nested</Popover.Trigger>
              </Popover.Root>
            )}
          </View>
        </FloatingFocusManager>
      )}
      <Button testID="last">After</Button>
    </View>
  );
}

async function verifyNonmodal({ id }: (typeof nonmodalCases)[number]) {
  const kept = id !== "1048";
  const frames = holdFrames();
  const changes: [boolean, string][] = [];
  const trace: object[] = [];
  let index = 0;
  const open = () => find("state")?.props?.nativeID === "true";
  const child = () => find(kept ? "child" : "nested-trigger")?.tag;
  async function packet(action?: string, target?: string, key?: string) {
    const { result, commands } = await exchangePacket(id + "-" + index++, action, target, key);
    trace.push({
      action: action ?? "commit",
      target,
      key,
      commands,
      result,
      open: open(),
      changes: [...changes],
    });
    expect(result.windowFocused).toBe(true);
    return result;
  }
  async function press(key: string) {
    const down = await packet("key-down", undefined, key);
    const up = await packet("key-up", undefined, key);
    return { down, up };
  }
  async function mouseClick(target: string) {
    const tag = find(target).tag;
    const down = await packet("mouse-down", target);
    const up = await packet("mouse-up", target);
    expect(down.events).toContainEqual(expect.objectContaining({ tag, type: "topPointerDown" }));
    expect(up.events).toContainEqual(expect.objectContaining({ tag, type: "topClick" }));
  }
  async function settle() {
    await packet();
    await frames.next();
    return packet();
  }
  write(id + "-plan", { initialFocusReplay: true, tracePopupFocus: true });
  try {
    await React.act(async () =>
      fabric.renderer.render(
        <View testID="surface" collapsable={false}>
          <PortalHost>
            <NonmodalPopup
              kept={kept}
              vetoEscape={id === "veto-escape"}
              change={(next, details) => changes.push([next, details.reason])}
            />
          </PortalHost>
        </View>,
        surface,
        null,
        true,
      ),
    );
    const reference = find("reference").tag;
    const last = find("last").tag;
    expect(open()).toBe(false);
    if (kept) {
      const original = child();
      expect((await settle()).focus).not.toBe(find("floating").tag);
      await packet("view-click", "reference");
      expect(open()).toBe(true);
      expect((await settle()).focus).toBe(original);
      expect(child()).toBe(original);
    } else {
      await mouseClick("reference");
      await settle();
      expect(open()).toBe(true);
      await mouseClick("nested-trigger");
      await settle();
      expect(open()).toBe(true);
      expect(changes).toEqual([]);
    }
    const tab = await press("Tab");
    expect(tab.down.focus).toBe(last);
    expect(tab.up.focus).toBe(last);
    const after = await settle();
    expect(after.focus).toBe(last);
    expect(open()).toBe(false);
    expect(changes.filter(([next]) => !next)).toEqual([[false, "focus-out"]]);
    if (kept) {
      const original = child();
      expect((await press("Shift+Tab")).up.focus).toBe(original);
      await packet("view-click", "reference");
      expect((await settle()).focus).toBe(original);
      if (id === "veto-escape") {
        await press("Escape");
        expect((await settle()).focus).toBe(original);
        expect(open()).toBe(true);
        expect(changes.filter(([, reason]) => reason === "escape-key")).toEqual([]);
      }
      await press("Escape");
      expect((await settle()).focus).toBe(reference);
      expect(open()).toBe(false);
      expect(child()).toBe(original);
      expect(changes.map(([, reason]) => reason)).toEqual([
        "trigger-press",
        "focus-out",
        "trigger-press",
        "escape-key",
      ]);
    } else {
      expect(find("floating")).toBeUndefined();
    }
  } finally {
    write(id + "-trace", trace);
    write(id + "-" + index + "-send", { action: "done" });
  }
}
describe("FloatingFocusManager › JSDOM-only coverage", () => {
  (exchange ? test : test.skip)(
    "prop: modal › " + nonmodalCases[0].title,
    () => verifyNonmodal(nonmodalCases[0]),
    120_000,
  );
  (exchange ? test : test.skip)(
    "prop: disabled › " + nonmodalCases[1].title,
    () => verifyNonmodal(nonmodalCases[1]),
    120_000,
  );
  (exchange ? test : test.skip)(
    nonmodalCases[2].title,
    () => verifyNonmodal(nonmodalCases[2]),
    120_000,
  );
});

function PrivatePortalPopup({
  id,
  change,
}: {
  id: (typeof portalCases)[number]["id"];
  change: OnChange;
}) {
  const hasNeighbors = !id.startsWith("no-neighbor");
  const [open, setOpen] = React.useState(false);
  const store = useFloatingRootStore({
    open,
    onOpenChange(next, details) {
      if (id === "veto-portal-exit") details.cancel();
      change(next, details);
      if (!details.isCanceled) setOpen(next);
    },
  });
  const reference = React.useCallback(
    (host: Host | null) => store.update({ anchorElement: host }),
    [store],
  );
  const popup = React.useCallback(
    (host: Host | null) => store.update({ positionerElement: host }),
    [store],
  );
  return (
    <>
      {hasNeighbors && <View testID="first" tabIndex={0} />}
      <Button testID="reference" ref={reference} onClick={() => setOpen(true)}>
        Open
      </Button>
      <FloatingPortal>
        {open && (
          <FloatingFocusManager
            store={store}
            modal={false}
            closeOnFocusOut={id === "no-neighbor-keep" ? false : undefined}
          >
            <View testID="floating" ref={popup} collapsable={false}>
              <View testID="inside" tabIndex={0} />
            </View>
          </FloatingFocusManager>
        )}
      </FloatingPortal>
      {hasNeighbors && <View testID="last" tabIndex={0} />}
    </>
  );
}

describe("FloatingFocusManager › JSDOM-only coverage › non-modal + FloatingPortal", () => {
  (exchange ? test : test.skip).each(portalCases)(
    "$title",
    async ({ id }) => {
      let index = 0;
      const trace: object[] = [];
      const changes: [boolean, string][] = [];
      const frames = holdFrames();
      async function packet(action?: string, target?: string, key?: string) {
        const { result, commands } = await exchangePacket(id + "-" + index++, action, target, key);
        trace.push({
          action: action ?? "commit",
          target,
          key,
          commands,
          result,
          changes: [...changes],
        });
        expect(result.windowFocused).toBe(true);
        return result;
      }
      async function tab(backward: boolean) {
        const key = backward ? "Shift+Tab" : "Tab";
        await packet("key-down", undefined, key);
        await packet("key-up", undefined, key);
        await frames.next();
        return packet();
      }
      write(id + "-plan", { initialFocusReplay: true, tracePopupFocus: true });
      try {
        await React.act(async () =>
          fabric.renderer.render(
            <View testID="surface" collapsable={false}>
              <PortalHost>
                <PrivatePortalPopup
                  id={id}
                  change={(next, details) => changes.push([next, details.reason])}
                />
              </PortalHost>
            </View>,
            surface,
            null,
            true,
          ),
        );
        const trigger = find("reference").tag;
        const down = await packet("mouse-down", "reference");
        const release = await packet("mouse-up", "reference");
        expect(down.events).toContainEqual(
          expect.objectContaining({ tag: trigger, type: "topPointerDown" }),
        );
        expect(release.events).toContainEqual(
          expect.objectContaining({ tag: trigger, type: "topClick" }),
        );
        await packet();
        await frames.next();
        expect((await packet()).focus).toBe(find("inside").tag);
        if (id === "2217") {
          expect((await tab(true)).focus).toBe(trigger);
          expect(find("floating")).toBeDefined();
          expect(changes).toEqual([]);
        }
        const outside = id.startsWith("no-neighbor")
          ? trigger
          : find(id === "2217" ? "first" : "last").tag;
        await tab(id === "2217");
        await frames.next();
        expect((await packet()).focus).toBe(outside);
        if (id === "no-neighbor-keep" || id === "veto-portal-exit") {
          expect(find("floating")).toBeDefined();
        } else {
          expect(find("floating")).toBeUndefined();
        }
        expect(changes).toEqual(id === "no-neighbor-keep" ? [] : [[false, "focus-out"]]);
      } finally {
        write(id + "-trace", trace);
        write(id + "-" + index + "-send", { action: "done" });
      }
    },
    120_000,
  );
});
