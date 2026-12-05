import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import type { KeyDownEvent } from "react-native";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

const exchange = process.env.RNBASE_PRIVATE_DISMISS_EXCHANGE!;
const generic = process.env.RNBASE_PRIVATE_DISMISS_GENERIC === "1";
const baseline = process.env.RNBASE_PRIVATE_DISMISS_BASELINE === "1";
const surface = 1;
const fabric = createPopupWindowHarness({ getBoundingClientRect: () => [0, 0, 240, 48] });
const { View, TextInput } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { FloatingPortal } = require("#private-floating-portal");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const {
  useFloatingRootStore,
  useClick,
  useDismiss,
  FloatingFocusManager,
  PopupTree,
  PopupTreeNode,
  usePopupNodeId,
} = require("#popup-focus-dismiss-fixture") as typeof import("#popup-focus-dismiss-fixture");

const { mergeProps } =
  require("@rnbase-ui/react/merge-props") as typeof import("@rnbase-ui/react/merge-props");
const windowCases = [
  ["1046", "closes only the most recently opened layer"],
  ["1065", "closes the layers below when the layers above bubble"],
  ["1080", "handles the Escape again once the layer above closed"],
  ["window-siblings", "bubbles to an earlier independent sibling in the same host"],
  ["window-foreign", "leaves an independent layer in another host open"],
] as const;
const isWindowCase = (id: string) => windowCases.some(([line]) => line === id);
const treeCases = [
  ["938", "when true"],
  ["956", "when false"],
  ["979", "mixed"],
  ["tree-veto", "keeps both inline layers open when the child vetoes Escape"],
] as const;
const isTreeCase = (id: string) => treeCases.some(([line]) => line === id);
const cases = [
  ...treeCases,
  ...windowCases,
  ["649", "does not dismiss with escape key"],
  ["inline-91", "dismisses an inline tooltip after an unhandled Escape"],
  ["inline-98", "prevents the delivered inline Escape on accepted dismissal"],
  ["inline-112", "keeps the delivered inline Escape available when dismissal is vetoed"],
  ["91", "dismisses with escape key"],
  ["98", "calls preventDefault on escape key dismiss"],
  ["112", "does not call preventDefault on escape key if close is canceled"],
  ["sibling", "leaves focused sibling keys with their original owner"],
  ["ime", "leaves a composing sibling editor and its Escape alone"],
  ["canceled", "leaves canceled and stale releases alone and accepts a new press"],
  ["layer", "gives each press to one hosted layer and preserves a canceled close"],
  ["separate-host", "hands the next press back to an older layer in a separate PortalHost"],
  ["disabled", "leaves native Escape alone until the mounted layer enables it"],
  ["inside", "dismisses through a focused private popup's own keyboard scope"],
] as const;
type Change = { owner: string; reason: string; canceled: boolean; key?: string };
type Key = { key: string; prevented: boolean };
type Event = { tag: number; type: string; payload: { key?: string; rnbaseWindowEscape?: number } };
type Frame = {
  focus: number;
  decorFocus: number;
  windowFocused: boolean;
  focusIdentity: number;
  popupShown: boolean;
  genericKeys: boolean;
  inputAction: { flags?: number; hit?: number };
  downstream: [key: number, action: number, focus: number][];
  windowStages: {
    handled: boolean;
    stage: string;
    flags: number;
    focusBefore: number;
    focusAfter: number;
    source: number;
  }[];
  editor: { mark?: number[]; text?: string; identity?: number };
  events: Event[];
};

function write(name: string, value: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read<T>(name: string): Promise<T> {
  const path = join(exchange, name + ".json");
  const deadline = Date.now() + 120_000;
  while (!existsSync(path) && Date.now() < deadline) await wait(10);
  if (!existsSync(path)) throw new Error("No Android reply for " + name);
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

const find = (id: string) => fabric.find(surface, id);
const tag = (id: string) => find(id)?.tag;
const style = { width: 200, height: 44 };
const keyFlags = (event: KeyDownEvent): Key => ({
  key: event.nativeEvent.key,
  prevented: event.defaultPrevented === true,
});

jest.setTimeout(360_000);
beforeAll(() =>
  write("ime-scenarios", { ids: cases.map(([id]) => id), waitForWindow: true, traceDismiss: true }),
);
beforeEach(() =>
  jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] }),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  jest.useRealTimers();
});

describe("useDismiss", () => {
  const scenarios = cases.map(([id, title]) => ({
    id,
    title,
    suite: isWindowCase(id)
      ? "prop: bubbles › prop: bubbles.escapeKey › when Escape reaches the document"
      : id === "649"
        ? "options set to false"
        : isTreeCase(id)
          ? "prop: bubbles › prop: bubbles.escapeKey"
          : "default options",
  }));
  it.each(scenarios)("$suite › $id › $title", async ({ id }) => {
    await read(id + "-ready");
    let step = 0;
    const hasNeighbor = id === "layer" || id === "separate-host";
    const inline = id === "649" || id.startsWith("inline-");
    let veto = id === "inline-112" || id === "112" || hasNeighbor || id === "tree-veto";
    let update!: (next: boolean) => void;
    let enableEscape!: () => void;
    const changes: Change[] = [];
    const captured: KeyDownEvent[] = [];
    const ancestor: Key[] = [];
    const trace: unknown[] = [];

    function Layer({ name }: { name: string }) {
      const [open, setOpen] = React.useState(true);
      const [escapeKey, setEscapeKey] = React.useState(id !== "disabled" && id !== "649");
      if (name === "popup") {
        update = setOpen;
        enableEscape = () => setEscapeKey(true);
      }
      const store = useFloatingRootStore({
        open,
        onOpenChange(next, details) {
          if (veto && name === "popup") details.cancel();
          changes.push({
            owner: name,
            reason: details.reason,
            canceled: details.isCanceled,
            key: Reflect.get(details.event, "key"),
          });
          if (!details.isCanceled) setOpen(next);
        },
      });
      const interaction = useDismiss(store, inline && id !== "649" ? undefined : { escapeKey });
      const anchor = React.useCallback(
        (node: React.ComponentRef<typeof View> | null) => store.update({ anchorElement: node }),
        [store],
      );
      const positioner = React.useCallback(
        (node: React.ComponentRef<typeof View> | null) => store.update({ positionerElement: node }),
        [store],
      );
      if (inline) {
        return (
          <>
            <Button {...interaction.reference} ref={anchor} style={style} data-testid="reference" />
            {open && (
              <View
                {...interaction.floating}
                ref={positioner}
                testID={name}
                role="tooltip"
                style={style}
              >
                {id !== "inline-112" && (
                  <TextInput testID="editor" style={style} showSoftInputOnFocus={false} />
                )}
              </View>
            )}
          </>
        );
      }
      return (
        <>
          <View {...interaction.reference} testID={name + "-reference"} style={style} />
          {open && (
            <FloatingPortal store={store}>
              <View
                {...interaction.floating}
                ref={positioner}
                style={style}
                testID={name}
                focusable={id === "inside"}
              />
            </FloatingPortal>
          )}
        </>
      );
    }

    function TreeDialog({ name, children }: { name: string; children?: React.ReactNode }) {
      const nodeId = usePopupNodeId();
      const [open, setOpen] = React.useState(true);
      const store = useFloatingRootStore({
        nodeId,
        open,
        onOpenChange(next, details) {
          if (veto && name === "inner") details.cancel();
          changes.push({
            owner: name,
            reason: details.reason,
            canceled: details.isCanceled,
            key: Reflect.get(details.event, "key"),
          });
          if (!details.isCanceled) setOpen(next);
        },
      });
      const { reference, floating } = useDismiss(store, {
        bubbles:
          id === "938" || id === "tree-veto"
            ? true
            : { escapeKey: name === "popup" && id === "979" },
      });
      const anchor = React.useCallback(
        (node: React.ComponentRef<typeof View> | null) => store.update({ anchorElement: node }),
        [store],
      );
      const positioner = React.useCallback(
        (node: React.ComponentRef<typeof View> | null) => store.update({ positionerElement: node }),
        [store],
      );
      return (
        <PopupTreeNode id={nodeId}>
          <Button {...reference} ref={anchor} style={style} data-testid={name + "-reference"} />
          {open && (
            <FloatingFocusManager store={store}>
              <View {...floating} ref={positioner} testID={name} style={style}>
                {children}
              </View>
            </FloatingFocusManager>
          )}
        </PopupTreeNode>
      );
    }

    const independent = id === "1080" || id === "window-siblings" || id === "window-foreign";
    const bubbleWindow = id === "1065" || id === "window-siblings" || id === "window-foreign";
    function WindowLayer({ name, children }: { name: string; children?: React.ReactNode }) {
      const outer = name === "popup";
      const [open, setOpen] = React.useState(outer);
      const store = useFloatingRootStore({
        open,
        onOpenChange(next, details) {
          changes.push({
            owner: name,
            reason: details.reason,
            canceled: details.isCanceled,
            key: Reflect.get(details.event, "key"),
          });
          if (!details.isCanceled) setOpen(next);
        },
      });
      const click = useClick(store);
      const dismiss = useDismiss(
        store,
        outer && independent
          ? { outsidePress: false }
          : !outer && bubbleWindow
            ? { bubbles: { escapeKey: true } }
            : undefined,
      );
      const anchor = React.useCallback(
        (node: React.ComponentRef<typeof View> | null) => store.update({ anchorElement: node }),
        [store],
      );
      const positioner = React.useCallback(
        (node: React.ComponentRef<typeof View> | null) => store.update({ positionerElement: node }),
        [store],
      );
      return (
        <>
          <Button
            {...mergeProps<typeof Button>(click.reference, dismiss.reference)}
            ref={anchor}
            style={style}
            data-testid={name + "-trigger"}
          />
          {open && (
            <View {...dismiss.floating} ref={positioner} style={style} testID={name}>
              {children}
            </View>
          )}
        </>
      );
    }

    type Action =
      | "mouse-down"
      | "mouse-up"
      | "settle"
      | "focus-none"
      | "focus-host"
      | "compose"
      | "finish"
      | "down"
      | "up";
    async function phase(action: Action, options = {}) {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(find("surface")!, nodes);
      const name = id + "-" + step++;
      write(name + "-send", {
        action,
        tree,
        commands: takePopupFocusCommands(fabric, ["setTextAndSelection"]),
        popup: tag("popup"),
        editor: tag("editor"),
        ...options,
      });
      const frame = await read<Frame>(name + "-receive");
      await fabric.dispatchBatch(
        frame.events.flatMap(({ type, tag, payload }) => {
          const node = nodes.get(tag);
          return node ? [{ node, type, payload }] : [];
        }),
      );
      trace.push({
        action,
        options,
        frame,
        changes: [...changes],
        synthetic: captured.map(keyFlags),
        ancestor: [...ancestor],
        popup: Boolean(find("popup")),
        neighbor: Boolean(find("neighbor")),
      });
      expect(frame.windowFocused).toBe(true);
      expect(frame.genericKeys).toBe(generic);
      return frame;
    }

    async function press(options?: {
      code?: number;
      shift?: boolean;
      canceled?: boolean;
      consume?: boolean;
    }) {
      const { canceled, ...downOptions } = options ?? {};
      const down = await phase("down", downOptions);
      const up = await phase("up", { canceled, consume: downOptions.consume });
      return { down, up };
    }

    function expectDownstream(
      { down, up }: Awaited<ReturnType<typeof press>>,
      focus = -1,
      code = 111,
    ) {
      expect(down.downstream).toContainEqual([code, 0, focus]);
      expect(up.downstream).toContainEqual([code, 1, focus]);
    }

    function expectUnfocused(frame: Frame) {
      expect(frame.focus).toBe(-1);
      expect(frame.decorFocus).toBe(-1);
    }

    const expectClose = (canceled: boolean, owner = "popup") =>
      expect(changes.at(-1)).toEqual({ owner, reason: "escape-key", canceled, key: "Escape" });

    try {
      if (isWindowCase(id)) {
        const inner = <WindowLayer name="inner" />;
        const outerPopup = <WindowLayer name="popup">{!independent && inner}</WindowLayer>;
        await React.act(async () => {
          fabric.renderer.render(
            <View testID="surface">
              <PortalHost>
                {outerPopup}
                {independent && id !== "window-foreign" && inner}
              </PortalHost>
              {id === "window-foreign" && <PortalHost>{inner}</PortalHost>}
            </View>,
            surface,
            null,
            true,
          );
        });
        const closesBoth = bubbleWindow && id !== "window-foreign";
        const outer = tag("popup");
        expect(outer).toBeDefined();
        expect(tag("inner")).toBeUndefined();
        const owners = () => changes.filter((c) => c.reason === "escape-key").map((c) => c.owner);
        const sessions = id === "1080" ? 2 : 1;
        for (let session = 0; session < sessions; session++) {
          const target = tag("inner-trigger");
          expect(target).toBeDefined();
          for (const action of ["mouse-down", "mouse-up"] as const) {
            expect((await phase(action, { target })).inputAction.hit).toBe(target);
          }
          expect(
            changes
              .filter((change) => change.reason === "trigger-press")
              .map((change) => change.owner),
          ).toEqual(Array(session + 1).fill("inner"));
          const floating = tag("inner");
          expect(floating).toBeDefined();
          expect((await phase("settle", { popup: floating })).popupShown).toBe(true);
          expectUnfocused(await phase("focus-none"));
          const down = await phase("down");
          expect(tag("inner")).toBe(floating);
          expect(tag("popup")).toBe(outer);
          const up = await phase("up");
          expectDownstream({ down, up });
          expect(tag("inner")).toBeUndefined();
          expect((await phase("settle", { popup: floating })).popupShown).toBe(false);
          if (!closesBoth) {
            expect(tag("popup")).toBe(outer);
            expect((await phase("settle")).popupShown).toBe(true);
          }
        }
        if (!closesBoth) expectDownstream(await press());
        expect(tag("popup")).toBeUndefined();
        expect((await phase("settle", { popup: outer })).popupShown).toBe(false);
        expect(owners()).toEqual(id === "1080" ? ["inner", "inner", "popup"] : ["inner", "popup"]);
        return;
      }
      if (isTreeCase(id)) {
        await React.act(async () => {
          fabric.renderer.render(
            <View testID="surface">
              <PortalHost>
                <PopupTree>
                  <TreeDialog name="popup">
                    <TreeDialog name="inner">
                      <Button data-testid="inside" style={style}>
                        Test button
                      </Button>
                    </TreeDialog>
                  </TreeDialog>
                </PopupTree>
              </PortalHost>
            </View>,
            surface,
            null,
            true,
          );
        });
        await React.act(async () => {
          jest.advanceTimersByTime(32);
        });
        const outer = tag("popup");
        const inner = tag("inner");
        expect(outer).toBeDefined();
        expect(inner).toBeDefined();
        expect((await phase("settle")).popupShown).toBe(true);
        expect((await phase("settle", { popup: inner })).popupShown).toBe(true);
        const close = (owner: string, canceled = false) => ({
          owner,
          reason: "escape-key",
          canceled,
          key: "Escape",
        });
        if (id === "tree-veto") {
          expectDownstream(await press());
          expect(changes).toEqual([close("inner", true)]);
          expect(tag("inner")).toBe(inner);
          expect(tag("popup")).toBe(outer);
          expect((await phase("settle", { popup: inner })).popupShown).toBe(true);
          veto = false;
        }
        expectDownstream(await press());
        expect(tag("inner")).toBeUndefined();
        expect((await phase("settle", { popup: inner })).popupShown).toBe(false);
        if (id === "956" || id === "979") {
          expect(changes).toEqual([close("inner")]);
          expect(tag("popup")).toBe(outer);
          expect((await phase("settle")).popupShown).toBe(true);
          expectDownstream(await press());
        }
        const accepted = [close("inner"), close("popup")];
        expect(changes).toEqual(
          id === "tree-veto" ? [close("inner", true), ...accepted] : accepted,
        );
        expect(tag("popup")).toBeUndefined();
        expect((await phase("settle", { popup: outer })).popupShown).toBe(false);
        return;
      }
      await React.act(async () =>
        fabric.renderer.render(
          <View
            testID="surface"
            onKeyDownCapture={(event) => {
              event.persist();
              captured.push(event);
            }}
            onKeyDown={(event) => ancestor.push(keyFlags(event))}
          >
            {id === "separate-host" && (
              <PortalHost>
                <Layer name="neighbor" />
              </PortalHost>
            )}
            <PortalHost>
              {id === "layer" && <Layer name="neighbor" />}
              <Layer name="popup" />
              {id === "sibling" && <View testID="underlay" style={style} focusable />}
            </PortalHost>
            <View testID="sibling" style={style} focusable />
            {id === "ime" && (
              <TextInput testID="editor" style={style} showSoftInputOnFocus={false} />
            )}
          </View>,
          surface,
          null,
          true,
        ),
      );
      const start = await phase("focus-none");
      expectUnfocused(start);
      expect(start.popupShown).toBe(true);

      if (id === "sibling" || id === "ime") {
        if (id === "ime") {
          const target = tag("editor")!;
          expect((await phase("focus-host", { target })).decorFocus).toBe(target);
          const marked = await phase("compose");
          expect(marked.editor).toMatchObject({ mark: [0, 1], text: "あ" });
          const { up } = await press();
          expect(up.editor).toMatchObject({
            mark: [0, 1],
            text: "あ",
            identity: marked.editor.identity,
          });
          await phase("finish");
        } else {
          for (const name of ["underlay", "sibling"]) {
            const target = tag(name)!;
            const focused = await phase("focus-host", { target });
            expect(focused.decorFocus).toBe(target);
            expectDownstream(await press({ code: 29 }), target, 29);
            const key = await press();
            expectDownstream(key, target);
            expect(key.up.focusIdentity).toBe(focused.focusIdentity);
          }
          await phase("focus-none");
          await phase("down");
          const target = tag("sibling")!;
          await phase("focus-host", { target });
          const released = await phase("up");
          expect(released.decorFocus).toBe(target);
          expect(released.downstream).toContainEqual([111, 1, target]);
          if (generic) expect(ancestor).toContainEqual({ key: "Escape", prevented: false });
        }
        expect((await phase("settle")).popupShown).toBe(true);
        expect(changes).toEqual([]);
        return;
      }

      if (id === "inside") {
        const target = tag("popup")!;
        expect((await phase("focus-host", { target })).decorFocus).toBe(target);
        const { up } = await press();
        expect((await phase("settle")).popupShown).toBe(false);
        expect(changes).toHaveLength(1);
        expectClose(false);
        expect(up.events).toContainEqual({
          tag: expect.any(Number),
          type: "topHardwareKey",
          payload: expect.objectContaining({ key: "Escape" }),
        });
        return;
      }

      if (id === "canceled") {
        const canceled = await press({ canceled: true });
        expectDownstream(canceled);
        expect(canceled.up.inputAction.flags! & 32).toBe(32);
        expectDownstream(await press({ shift: true }));
        expectDownstream(await press({ consume: true }));
        expect(changes).toEqual([]);
        await phase("down");
        await React.act(async () => update(false));
        await phase("settle");
        await React.act(async () => update(true));
        await phase("settle");
        await phase("up");
        expect(changes).toEqual([]);
      }

      if (id === "649" || id === "disabled") {
        const original = tag("popup");
        const down = await phase("down");
        expectUnfocused(down);
        expect(down.popupShown).toBe(true);
        expect(tag("popup")).toBe(original);
        expect(changes).toEqual([]);
        const up = await phase("up");
        expectDownstream({ down, up });
        expect((await phase("settle", { popup: original })).popupShown).toBe(true);
        expect(changes).toEqual([]);
        expect(captured).toEqual([]);
        await React.act(async () => enableEscape());
        expect((await phase("settle")).popupShown).toBe(true);
      }
      const down = await phase("down");
      if (inline) {
        expect(changes).toEqual([]);
        expect(captured).toEqual([]);
        expect(down.popupShown).toBe(true);
        expect(tag("popup")).toBeDefined();
      }
      const key = { down, up: await phase("up") };
      expectDownstream(key);
      expectUnfocused(key.down);
      expectUnfocused(key.up);
      expect(key.down.events).toEqual([]);
      const settled = await phase("settle");
      if (baseline) {
        expect(settled.popupShown).toBe(true);
        expect(changes).toEqual([]);
        expect(captured).toEqual([]);
        return;
      }
      expect(changes).toHaveLength(1);
      expectClose(veto);
      expect(key.up.events).toEqual([
        {
          tag: expect.any(Number),
          type: "topKeyDown",
          payload: expect.objectContaining({
            key: "Escape",
            rnbaseWindowEscape: expect.any(Number),
          }),
        },
      ]);
      expect(settled.popupShown).toBe(veto);
      expect(captured.map(keyFlags)).toEqual([{ key: "Escape", prevented: !veto }]);
      expect(ancestor).toEqual([]);

      if (id === "112" || id === "inline-112" || hasNeighbor) {
        veto = false;
        expectDownstream(await press());
        expect((await phase("settle")).popupShown).toBe(false);
        expect(changes).toHaveLength(2);
        expectClose(false);
      }
      if (hasNeighbor) {
        expect(find("neighbor")).toBeDefined();
        await press();
        await phase("settle");
        expect(changes).toHaveLength(3);
        expectClose(false, "neighbor");
        expect(find("neighbor")).toBeUndefined();
      } else {
        await React.act(async () => update(true));
        expect((await phase("settle")).popupShown).toBe(true);
        expectDownstream(await press());
        expect((await phase("settle")).popupShown).toBe(false);
        expectClose(false);
      }
    } finally {
      write(id + "-trace", trace);
      write(id + "-" + step + "-send", { action: "done" });
    }
  });
});
