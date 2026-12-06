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

jest.setTimeout(300_000);

const stockFlags = process.env.RNBASE_TOAST_FOCUS_STOCK_FLAGS === "1";
const fabric = createPopupWindowHarness({ viewFocus: !stockFlags, imperativeEvents: !stockFlags });
const { View } = require("react-native") as typeof import("react-native");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Toast } = require("@rnbase-ui/react/toast") as typeof import("@rnbase-ui/react/toast");
const exchange = process.env.RNBASE_TOAST_FOCUS_EXCHANGE!;
const surface = 1;
const find = (id: string) => {
  const node = fabric.find(surface, id);
  if (!node) throw new Error(`Missing Fabric host ${id}`);
  return node;
};

type Key = "F6" | "Enter" | "Tab" | "Shift+Tab" | "Escape";
type RootState = "initial" | "hidden" | "remounted";
type NativeEvent = { tag: number; type: string; payload: Record<string, unknown> };
type ToastHostProps = NonNullable<PopupWindowNode["props"]> & {
  focusable?: boolean;
  pointerEvents?: string | null;
};
const toastProps = (node: PopupWindowNode): ToastHostProps | null | undefined => node.props;
type Android = {
  before: number;
  beforeCommands: number;
  focus: number;
  events: NativeEvent[];
  ancestors: number[];
  hit?: number;
  point?: [number, number];
  contact?: { source: number; buttons: number; pointer: number; time: number };
  delegated: [code: number, action: number, target: number][];
  genericKeys: boolean;
  imperativeFocus: boolean;
  imperativeEvents: boolean;
  hosts?: Record<number, { identity: number; focusable: boolean; shown: boolean } | null>;
  focusChanges?: [from: number, to: number][];
};
const route = ["root-0", "close-0", "action-0", "root-1", "close-1", "action-1"];
const transactionIds = ["oldest", "middle", "newest", "added", "first", "replacement"] as const;
type ToastId = (typeof transactionIds)[number];
type TransactionCase =
  | "viewport-1734"
  | "viewport-1975"
  | "viewport-2017"
  | "viewport-2063"
  | "close-control";
type Case =
  | TransactionCase
  | "viewport-1643"
  | "viewport-1643-tail"
  | "viewport-1643-between"
  | "viewport-1705"
  | "viewport-1780"
  | "viewport-1813"
  | "viewport-162"
  | "viewport-180"
  | "viewport-199"
  | "viewport-219"
  | "viewport-246"
  | "viewport-268"
  | "viewport-314"
  | "viewport-314-fallback"
  | "viewport-350"
  | "viewport-550-f6"
  | "viewport-550-tab"
  | "viewport-mouse-veto"
  | "viewport-mouse-empty"
  | "viewport-mouse-unrelated"
  | "viewport-mouse-repeat"
  | "viewport-mouse-finger"
  | "viewport-mouse-programmatic"
  | "reverse"
  | "veto"
  | "root-326"
  | "root-648"
  | "root-715"
  | "root-737"
  | "viewport-461-entry"
  | "viewport-461-direct"
  | "viewport-461-veto"
  | "viewport-641"
  | "viewport-641-outside"
  | "viewport-666"
  | "viewport-666-hovered-release";
const cases: Case[] = [];

function write(name: string, data: unknown) {
  const file = join(exchange, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(data));
  renameSync(file + ".tmp", file);
}

async function read(name: string, timeout = 45_000) {
  const file = join(exchange, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(file) && Date.now() < deadline) await wait(10);
  return JSON.parse(readFileSync(file, "utf8")) as Android;
}

beforeAll(async () => {
  write("scenarios", { ids: cases });
  await read("android-ready", 240_000);
});

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.dispatchCommand.mockClear();
});

function windowCase(
  id: Case,
  title: string,
  check: (scene: Awaited<ReturnType<typeof mount>>) => Promise<void>,
) {
  if (
    process.env.RNBASE_TOAST_FOCUS_FILTER &&
    !new RegExp(process.env.RNBASE_TOAST_FOCUS_FILTER).test(id)
  )
    return;
  cases.push(id);
  it(title, async () => {
    const scene = await mount(id);
    try {
      await check(scene);
    } finally {
      scene.finish();
    }
  });
}

async function mount(id: Case) {
  const indexKeys = id === "root-648";
  const portaled = id === "root-737";
  const closeOnFocus = id.startsWith("viewport-314");
  const providerCallback = id === "viewport-268" || closeOnFocus;
  const pageReturn = id.startsWith("viewport-550-");
  const pageButton = providerCallback || pageReturn;
  const multipleProviders = pageButton || id.startsWith("viewport-461-");
  const remount = id === "root-326";
  const transaction = /^(viewport-(1734|1975|2017|2063)|close-control)$/.test(id);
  const heldTraversal = id.startsWith("viewport-1643");
  const expandedReplay = /^viewport-(641|666)/.test(id);
  const mouseViewport = /^viewport-(162|180|199|219|246|350|mouse-)/.test(id);
  const unrelatedMouse = /^viewport-mouse-(empty|unrelated|finger|programmatic)$/.test(id);
  const heldToastIds =
    id === "viewport-1643-between" ? ["oldest", "middle", "newest"] : ["oldest", "newest"];
  const replacement = id === "viewport-1813";
  const namedToasts = transaction || heldTraversal || replacement;
  const primary = Toast.createToastManager();
  const secondary = Toast.createToastManager();
  const portalKeys: [string, string][] = [];
  const actionEscapes: number[] = [];
  const closed: number[] = [];
  const vetoes: number[] = [];
  const callbackTargets: number[] = [];
  const closedToasts: ToastId[] = [];
  const replacementOrder: [string, boolean][] = [];
  const exits = new Map<string, () => void>();
  const observedTags = new Set<number>();
  let vetoAction = false;
  let additions = 0;
  let ordinaryClicks = 0;
  let setRootState: React.Dispatch<React.SetStateAction<RootState>>;
  function Fixture() {
    const { add, toasts } = Toast.useToastManager();
    const rootRef = React.useRef<React.ComponentRef<typeof Toast.Root>>(null);
    const [root, setRoot] = React.useState<RootState>("initial");
    setRootState = setRoot;
    const visibleToasts = root === "hidden" ? [] : toasts;
    const origin = (
      <Button
        testID={heldTraversal ? "add" : "origin"}
        onClick={() => {
          const number = ++additions;
          add({
            id: (heldTraversal ? heldToastIds[number - 1] : undefined) ?? String(number),
            title: `Saved ${number}`,
            description: "description",
            actionProps: { children: "Action" },
            onClose: () => closed.push(number),
          });
        }}
      >
        Add
      </Button>
    );
    return (
      <>
        {heldTraversal && <Button testID="origin">Origin</Button>}
        {(indexKeys || (multipleProviders && !pageButton)) && origin}
        {!mouseViewport && !pageButton && <Button testID="before">Before</Button>}
        {replacement && <Button testID="origin">Origin</Button>}
        <Toast.Viewport
          testID="viewport"
          render={id === "viewport-461-direct" ? <View focusable /> : undefined}
          style={({ expanded }) => ({ borderTopWidth: expanded ? 2 : 0 })}
          onFocus={
            providerCallback
              ? (event) => {
                  const target = Number(event.nativeEvent.target);
                  if (!closeOnFocus && event.target !== event.currentTarget) return;
                  callbackTargets.push(target);
                  if (closeOnFocus) primary.close();
                  else rootRef.current?.focus();
                }
              : undefined
          }
          onKeyDown={(event) => {
            const native = event.nativeEvent as unknown as Record<string, unknown>;
            if (id === "viewport-350") {
              vetoes.push(Number(native.target));
              event.preventDefault();
              return;
            }
            if (
              native.rnbaseToastKey &&
              (((id === "veto" || id === "viewport-mouse-veto") &&
                native.key === "Tab" &&
                native.shiftKey) ||
                (id === "viewport-461-veto" && native.key === "F6"))
            ) {
              vetoes.push(Number(native.target));
              event.preventDefault();
            }
          }}
        >
          {visibleToasts.map((toast, index) => (
            <Toast.Root
              key={indexKeys ? index : toast.id}
              ref={id === "viewport-268" && index === 0 ? rootRef : undefined}
              testID={namedToasts ? toast.id : `root-${index}`}
              nativeID={`toast-${toast.id}`}
              toast={toast}
              onExit={
                transaction || heldTraversal
                  ? (complete) => {
                      exits.set(toast.id, complete);
                    }
                  : indexKeys
                    ? () => {}
                    : undefined
              }
              style={({ transitionStatus, limited, swiping }) => ({
                borderLeftWidth: transitionStatus === "ending" ? 2 : 0,
                ...(transaction && { borderRightWidth: limited ? 2 : 0 }),
                borderBottomWidth: swiping ? 2 : 0,
              })}
            >
              {expandedReplay ? (
                <View testID="toast-body" collapsable={false}>
                  <Toast.Title />
                </View>
              ) : (
                <Toast.Title>
                  {root === "remounted" ? "This title is much longer than before" : undefined}
                </Toast.Title>
              )}
              {portaled ? (
                <>
                  <Toast.Action
                    testID="action-0"
                    onKeyDown={(event) => {
                      const key = event.nativeEvent as unknown as { key: string; target: number };
                      if (key.key === "Escape") {
                        actionEscapes.push(key.target);
                        if (vetoAction) event.preventDefault();
                      }
                    }}
                  />
                  <Toast.Portal testID="portal">
                    <Button
                      testID="portaled"
                      onKeyDown={(event) => portalKeys.push(["down", event.nativeEvent.key])}
                      onKeyUp={(event) => portalKeys.push(["up", event.nativeEvent.key])}
                    >
                      Portaled
                    </Button>
                  </Toast.Portal>
                </>
              ) : heldTraversal ? (
                <>
                  <Toast.Description />
                  <Toast.Close testID={`dismiss-${toast.id}`} accessibilityLabel="Close" />
                  <Toast.Action testID={`action-${toast.id}`} />
                </>
              ) : transaction ? (
                (id === "viewport-1734" || id === "close-control") && (
                  <Toast.Close testID={`dismiss-${toast.id}`} accessibilityLabel="Close" />
                )
              ) : (
                !replacement &&
                !indexKeys &&
                !remount && (
                  <>
                    <Toast.Description />
                    <Toast.Close testID={`close-${index}`} accessibilityLabel="Close" />
                    <Toast.Action testID={`action-${index}`} />
                  </>
                )
              )}
            </Toast.Root>
          ))}
        </Toast.Viewport>
        {!mouseViewport && !pageButton && <Button testID="after">After</Button>}
        {!indexKeys && !multipleProviders && !replacement && origin}
        {unrelatedMouse && (
          <Button testID="other" onClick={() => ordinaryClicks++}>
            Other
          </Button>
        )}
      </>
    );
  }

  function OtherViewport() {
    const { toasts } = Toast.useToastManager();
    return (
      <Toast.Viewport
        testID="other-viewport"
        style={({ expanded }) => ({ borderTopWidth: expanded ? 2 : 0 })}
      >
        {toasts.map((toast) => (
          <Toast.Root key={toast.id} toast={toast} testID="other-root">
            <Toast.Title />
          </Toast.Root>
        ))}
      </Toast.Viewport>
    );
  }

  await React.act(async () =>
    fabric.renderer.render(
      <View testID="surface">
        <PortalHost>
          {id === "viewport-314-fallback" && <Button testID="fallback">Fallback</Button>}
          {providerCallback && <Button testID="origin">Origin</Button>}
          {id === "viewport-268" && <Button testID="other">Other</Button>}
          <Toast.Provider
            timeout={0}
            limit={id === "viewport-1975" ? 2 : undefined}
            toastManager={primary}
          >
            <Fixture />
          </Toast.Provider>
          {multipleProviders && (
            <Toast.Provider timeout={0} toastManager={secondary}>
              <OtherViewport />
            </Toast.Provider>
          )}
          {pageReturn && <Button testID="origin">Page</Button>}
        </PortalHost>
      </View>,
      surface,
      null,
      true,
    ),
  );

  let step = 0;
  const evidence: unknown[] = [];
  const applied: ReturnType<typeof takePopupFocusCommands> = [];
  const focusChanges: NonNullable<Android["focusChanges"]> = [];
  async function packet(action: string, extra: { key?: Key; target?: number } = {}) {
    const prefix = `${id}-${step++}`;
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface"), nodes);
    const toasts = namedToasts
      ? transactionIds.flatMap((toast) => {
          const node = fabric.find(surface, toast);
          if (!node) return [];
          observedTags.add(node.tag);
          const props = toastProps(node);
          expect(props?.nativeID).toBe(`toast-${toast}`);
          return [
            {
              toast,
              tag: node.tag,
              ending: props?.borderLeftWidth === 2,
              limited: props?.borderRightWidth === 2,
              focusable: props?.focusable === true,
              pointerEvents: props?.pointerEvents,
            },
          ];
        })
      : undefined;
    if (namedToasts && extra.target) observedTags.add(extra.target);
    if (heldTraversal || replacement) {
      for (const name of [
        "before",
        "after",
        "add",
        "viewport",
        "dismiss-oldest",
        "dismiss-middle",
        "dismiss-newest",
        "action-oldest",
        "action-middle",
        "action-newest",
      ]) {
        const node = fabric.find(surface, name);
        if (node) observedTags.add(node.tag);
      }
    }
    if (id === "viewport-1705" || id === "viewport-1780") {
      for (const name of ["origin", "root-0", "root-1"]) {
        const node = fabric.find(surface, name);
        if (node) observedTags.add(node.tag);
      }
    }
    if (pageButton) {
      for (const name of ["origin", "viewport", "root-0", "other-viewport", "other-root"]) {
        const node = fabric.find(surface, name);
        if (node) observedTags.add(node.tag);
      }
    }
    if (id === "close-control") {
      const close = fabric.find(surface, "dismiss-middle");
      if (close) observedTags.add(close.tag);
    }
    if (expandedReplay || id === "root-715" || mouseViewport) {
      for (const name of [
        "viewport",
        "root-0",
        "toast-body",
        "close-0",
        "action-0",
        "origin",
        "after",
        "root-1",
        "close-1",
        "action-1",
        "other",
      ]) {
        const node = fabric.find(surface, name);
        if (node) observedTags.add(node.tag);
      }
    }
    const commands = takePopupFocusCommands(fabric);
    applied.push(...commands);
    write(prefix + "-send", { action, ...extra, commands, tree, observe: [...observedTags] });
    let reply!: Android;
    await React.act(async () => {
      reply = await read(prefix + "-receive");
    });
    await fabric.dispatchBatch(
      reply.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    focusChanges.push(...(reply.focusChanges ?? []));
    evidence.push({
      action,
      ...extra,
      commands,
      toasts,
      reply,
      expanded: find("viewport").props?.borderTopWidth === 2,
      swiping: fabric.find(surface, "root-0")?.props?.borderBottomWidth === 2,
    });
    return reply;
  }

  const tag = (name: string) => find(name).tag;
  const expanded = (provider = "viewport") => find(provider).props?.borderTopWidth === 2;
  const settle = async () => {
    await packet("settle");
    return packet("settle");
  };
  async function focus(name: string) {
    const ready = await packet("focus", { target: tag(name) });
    expect(ready.focus).toBe(tag(name));
    return ready;
  }
  async function press(
    key: Key,
    from: string | null,
    to: string | readonly string[] | null,
    scoped: boolean | "either" = false,
    hold = false,
  ) {
    const start = applied.length;
    const source = from == null ? -1 : tag(from);
    const down = await packet("down", { key });
    if (hold) {
      const repeated = await packet("repeat");
      expect(repeated.focus).toBe(source);
      expect(repeated.events.filter(({ payload }) => payload.rnbaseToastKey)).toEqual([]);
      expect(repeated.delegated).toEqual([]);
    }
    const up = await packet("up");
    const settled = await settle();
    const toastEvents = [...down.events, ...up.events].filter(
      ({ type, payload }) => type === "topKeyDown" && payload.rnbaseToastKey,
    );
    evidence.push({ key, from, to, source, destination: settled.focus, expanded: expanded() });
    expect(down.before).toBe(source);
    const destinations = to == null ? [-1] : typeof to === "string" ? [tag(to)] : to.map(tag);
    expect(destinations).toContain(settled.focus);
    if (scoped === true || (scoped === "either" && toastEvents.length > 0)) {
      expect(down.focus).toBe(source);
      expect(up.focus).toBe(source);
      expect(toastEvents).toEqual([
        expect.objectContaining({
          tag: from == null ? expect.any(Number) : source,
          payload: expect.objectContaining({
            target: from == null ? expect.any(Number) : source,
            key: key === "Shift+Tab" ? "Tab" : key,
            shiftKey: key === "Shift+Tab",
          }),
        }),
      ]);
      if (from == null) expect(toastEvents[0].tag).toBe(toastEvents[0].payload.target);
    } else {
      expect(toastEvents).toEqual([]);
      if (key === "Tab" || key === "Shift+Tab") {
        expect([down.focus, up.focus]).toEqual([settled.focus, settled.focus]);
      }
    }
    return { down, up, settled, commands: applied.slice(start) };
  }

  async function clickByMouse(name: "origin" | "other") {
    const target = tag(name);
    const counts = [additions, ordinaryClicks];
    const down = await packet("mouse-down", { target });
    expect([additions, ordinaryClicks]).toEqual(counts);
    const up = await packet("mouse-up", { target });
    const settled = await settle();
    expect([down.hit, up.hit]).toEqual([target, target]);
    expect(down.point).toBeDefined();
    expect(up.point).toEqual(down.point);
    expect(down.contact).toMatchObject({ source: 0x2002, buttons: 1 });
    expect(up.contact).toMatchObject({ source: 0x2002, buttons: 0 });
    expect(up.contact?.pointer).toBe(down.contact?.pointer);
    expect([additions, ordinaryClicks]).toEqual(
      name === "origin" ? [counts[0] + 1, counts[1]] : [counts[0], counts[1] + 1],
    );
    expect(settled.hosts?.[target]?.identity).toBe(down.hosts?.[target]?.identity);
    return settled;
  }

  return {
    tag,
    press,
    closed,
    vetoes,
    callbackTargets,
    portalKeys,
    actionEscapes,
    closedToasts,
    replacementOrder,
    focusChanges,
    setActionVeto(value: boolean) {
      vetoAction = value;
    },
    expanded,
    focus,
    packet,
    settle,
    swiping: () => find("root-0").props?.borderBottomWidth === 2,
    async addReplacingToast() {
      await React.act(async () => {
        primary.add({
          id: "first",
          title: "first",
          onClose() {
            replacementOrder.push(["onClose", Boolean(fabric.find(surface, "replacement"))]);
            primary.add({ id: "replacement", title: "replacement" });
            replacementOrder.push(["after add", Boolean(fabric.find(surface, "replacement"))]);
          },
        });
      });
      return settle();
    },
    async seedToasts() {
      for (const toast of transactionIds.slice(0, 3)) {
        await React.act(async () => {
          primary.add({
            id: toast,
            title: toast,
            onClose() {
              closedToasts.push(toast);
              if (toast === "middle" && id === "viewport-2017") primary.close("oldest");
              if (toast === "middle" && id === "viewport-2063")
                primary.add({ id: "added", title: "added" });
            },
          });
        });
      }
      await settle();
    },
    async clickAdd() {
      const origin = tag("origin");
      const click = await packet("click", { target: origin });
      const clicks = click.events.filter(({ type }) => type === "topClick");
      expect(clicks.map(({ tag }) => tag)).toEqual([origin]);
      expect(click.focus).toBe(origin);
    },
    async closeAll() {
      await React.act(async () => primary.close());
      return settle();
    },
    async closeRetainedPair() {
      await React.act(async () => {
        primary.close("middle");
        primary.close("newest");
      });
      return settle();
    },
    async completeExit(toast: ToastId) {
      const complete = exits.get(toast);
      expect(complete).toBeDefined();
      await React.act(async () => complete!());
      return settle();
    },
    async changeRoot(state: Exclude<RootState, "initial">) {
      await React.act(async () => setRootState(state));
      await settle();
    },
    async addSecond() {
      await React.act(async () => {
        secondary.add({ id: "other", title: "Other" });
      });
      await settle();
      expect(find("other-root")).toBeDefined();
    },
    async addBoth() {
      await React.act(async () => {
        primary.add({ title: "First" });
        secondary.add({ title: "Second" });
      });
      await settle();
    },
    async add() {
      if (!additions) {
        await focus(heldTraversal ? "add" : "origin");
      }
      const count = additions;
      const addButton = heldTraversal ? "add" : "origin";
      await press("Enter", addButton, addButton);
      expect(additions).toBe(count + 1);
    },
    clickByMouse,
    async addByMouse() {
      return clickByMouse("origin");
    },
    async addProgrammatically() {
      await React.act(async () => primary.add({ title: "Programmatically added" }));
      await settle();
    },
    enter: async () => {
      await press("F6", "origin", "viewport", true);
      expect(expanded()).toBe(true);
      await press("Tab", "viewport", "root-0", true);
    },
    finish() {
      write(`${id}-${step}-send`, { action: "done" });
      write(`${id}-summary`, {
        id,
        evidence,
        closed,
        closedToasts,
        replacementOrder,
        vetoes,
        callbackTargets,
        portalKeys,
        actionEscapes,
      });
    },
  };
}

async function checkCloseTransaction(
  scene: Awaited<ReturnType<typeof mount>>,
  id: TransactionCase,
) {
  const batch = id === "viewport-1734";
  const control = id === "close-control";
  const limited = id === "viewport-1975";
  const adds = id === "viewport-2063";
  const source = batch ? "newest" : "middle";
  const destination = batch || adds || control ? "oldest" : "newest";
  const closing: ToastId[] = batch
    ? ["middle", "newest"]
    : id === "viewport-2017"
      ? ["middle", "oldest"]
      : ["middle"];

  await scene.focus("origin");
  await scene.seedToasts();
  const entry = await scene.press("F6", "origin", "viewport", true);
  const oldest = scene.tag("oldest");
  if (limited) {
    expect(find("oldest").props?.borderRightWidth).toBe(2);
    expect(entry.settled.hosts?.[oldest]).toEqual(
      expect.objectContaining({ focusable: false, shown: false }),
    );
  }

  let initial = batch
    ? (await scene.press("Tab", "viewport", source, true)).settled
    : await scene.focus(source);
  let trigger: string = source;
  if (control) {
    trigger = "dismiss-middle";
    initial = (await scene.press("Tab", source, trigger)).settled;
  }
  const triggerTag = scene.tag(trigger);
  expect(initial.focus).toBe(triggerTag);
  const target = scene.tag(destination);
  const identity = initial.hosts?.[target]?.identity;
  expect(identity).toBeDefined();
  expect(initial.hosts?.[target]).toEqual({ identity, focusable: true, shown: true });
  const tags = closing.map(scene.tag);
  const transitionStart = scene.focusChanges.length;

  let retained: Android;
  if (batch) {
    retained = await scene.closeRetainedPair();
  } else {
    const input = await scene.press(control ? "Enter" : "Escape", trigger, destination);
    if (control) {
      expect(input.up.events.filter(({ type }) => type === "topClick")).toEqual([
        expect.objectContaining({ tag: triggerTag }),
      ]);
    }
    retained = input.settled;
  }
  expect(retained.focus).toBe(target);
  expect(scene.closedToasts).toEqual(closing);
  expect(scene.expanded()).toBe(true);
  for (const [index, toast] of closing.entries()) {
    expect(scene.tag(toast)).toBe(tags[index]);
    expect(toastProps(find(toast))).toEqual(
      expect.objectContaining({ borderLeftWidth: 2, focusable: false, pointerEvents: "none" }),
    );
    expect(retained.hosts?.[tags[index]!]).toEqual(
      expect.objectContaining({ identity: initial.hosts?.[tags[index]!]?.identity, shown: true }),
    );
  }
  if (limited) {
    expect(scene.tag("oldest")).toBe(oldest);
    expect(find("oldest").props?.borderRightWidth).toBe(0);
    expect(retained.hosts?.[oldest]).toEqual({
      identity: initial.hosts?.[oldest]?.identity,
      focusable: true,
      shown: true,
    });
  }
  if (adds) {
    expect(initial.hosts?.[scene.tag("added")]).toBeUndefined();
    expect(retained.hosts?.[scene.tag("added")]?.focusable).toBe(true);
    expect(find("added").props?.borderLeftWidth).toBe(0);
  }

  function expectFocus(reply: Android) {
    expect(reply.focus).toBe(target);
    expect(reply.hosts?.[target]).toEqual({ identity, focusable: true, shown: true });
    expect(reply.focusChanges).toEqual([]);
  }
  for (let frame = 0; frame < 3; frame++) {
    expectFocus(await scene.packet("frame"));
  }
  for (const [index, toast] of closing.entries()) {
    const ended = await scene.completeExit(toast);
    expect(fabric.find(surface, toast)).toBeUndefined();
    expect(ended.hosts?.[tags[index]!]).toBeNull();
    expectFocus(ended);
  }
  expectFocus(await scene.packet("frame"));
  if (!control) {
    expect(scene.focusChanges.slice(transitionStart)).toEqual([[triggerTag, target]]);
  }
  expect(scene.tag(destination)).toBe(target);
  expect(scene.closedToasts).toEqual(closing);
}

async function checkHeldTraversal(scene: Awaited<ReturnType<typeof mount>>, holdOldest = false) {
  await scene.add();
  await scene.add();
  const exiting = holdOldest ? "oldest" : "newest";
  const survivor = holdOldest ? "newest" : "oldest";
  const origin = scene.tag("origin");
  const survivorTag = scene.tag(survivor);
  const exitingTag = scene.tag(exiting);
  const beforeClose = await scene.focus("origin");
  const originIdentity = beforeClose.hosts?.[origin]?.identity;
  const survivorIdentity = beforeClose.hosts?.[survivorTag]?.identity;
  const exitingIdentity = beforeClose.hosts?.[exitingTag]?.identity;
  expect([originIdentity, survivorIdentity, exitingIdentity]).toEqual([
    expect.any(Number),
    expect.any(Number),
    expect.any(Number),
  ]);
  expect(new Set([originIdentity, survivorIdentity, exitingIdentity]).size).toBe(3);
  const closeButton = scene.tag(`dismiss-${exiting}`);
  const click = await scene.packet("click", { target: closeButton });
  expect(click.focus).toBe(origin);
  expect(click.events.filter(({ type }) => type === "topClick")).toEqual([
    expect.objectContaining({ tag: closeButton }),
  ]);

  function expectHeld(reading: Android, focused: string) {
    const current = scene.tag(focused);
    expect(reading.focus).toBe(current);
    expect(scene.tag(exiting)).toBe(exitingTag);
    expect(reading.hosts?.[exitingTag]).toEqual(
      expect.objectContaining({ identity: exitingIdentity, shown: true }),
    );
    expect(reading.hosts?.[survivorTag]).toEqual({
      identity: survivorIdentity,
      shown: true,
      focusable: true,
    });
    expect(reading.hosts?.[origin]?.identity).toBe(originIdentity);
  }

  expectHeld(await scene.settle(), "origin");
  expect(toastProps(find(exiting))).toEqual(
    expect.objectContaining({ borderLeftWidth: 2, focusable: false, pointerEvents: "none" }),
  );
  expect(scene.closed).toEqual([holdOldest ? 1 : 2]);

  await scene.press("F6", "origin", "viewport", true);
  const first = await scene.press("Tab", "viewport", survivor, true);
  expectHeld(first.settled, survivor);
  expectHeld(await scene.packet("frame"), survivor);
  await scene.press("Shift+Tab", survivor, "origin", true);

  await scene.press("F6", "origin", "viewport", true);
  await scene.press("Tab", "viewport", survivor, true);
  const close = `dismiss-${survivor}`;
  const action = `action-${survivor}`;
  await scene.press("Tab", survivor, close);
  const last = await scene.press("Tab", close, action);
  expectHeld(last.settled, action);
  await scene.press("Shift+Tab", action, close);
  await scene.press("Tab", close, action);
  expectHeld((await scene.press("Tab", action, "origin", true)).settled, "origin");

  const final = await scene.completeExit(exiting);
  expect(fabric.find(surface, exiting)).toBeUndefined();
  expect(final.hosts?.[exitingTag]).toBeNull();
  expect(final.hosts?.[survivorTag]?.identity).toBe(survivorIdentity);
  expect(final.hosts?.[origin]?.identity).toBe(originIdentity);
  expect(final.focus).toBe(origin);
  await scene.press("Tab", "origin", "before");
  expect(
    (await scene.press("Shift+Tab", "before", "origin")).settled.hosts?.[origin]?.identity,
  ).toBe(originIdentity);
}

async function hoverToast(
  scene: Awaited<ReturnType<typeof mount>>,
  name: "toast-body" | "after",
  boundary: "topPointerEnter" | "topPointerLeave",
) {
  const target = scene.tag(name);
  const frame = await scene.packet("hover", { target });
  const mouse = { pointerType: "mouse", buttons: 0 };
  expect(frame.hit).toBe(target);
  expect(frame.events).toContainEqual(
    expect.objectContaining({
      tag: target,
      type: "topPointerMove",
      payload: expect.objectContaining(mouse),
    }),
  );
  expect(frame.events).toContainEqual(
    expect.objectContaining({
      tag: scene.tag("viewport"),
      type: boundary,
      payload: expect.objectContaining(mouse),
    }),
  );
  return { frame, expanded: scene.expanded() };
}

async function checkSwipeExpansion(
  scene: Awaited<ReturnType<typeof mount>>,
  leaveDuringSwipe: boolean,
) {
  await scene.addByMouse();
  const target = scene.tag("toast-body");
  const down = await scene.packet("touch-down", { target });
  const moved = await scene.packet("touch-move", { target });
  expect(down.hit).toBe(target);
  expect(down.point).toBeDefined();
  expect(moved.point).toEqual([down.point![0], down.point![1] + 20]);
  expect(scene.swiping()).toBe(true);
  expect(scene.expanded()).toBe(true);
  await hoverToast(scene, "toast-body", "topPointerEnter");
  const leftWhileHeld = leaveDuringSwipe
    ? await hoverToast(scene, "after", "topPointerLeave")
    : undefined;
  expect(scene.swiping()).toBe(true);
  const released = await scene.packet("touch-up", { target });
  await scene.settle();
  const expandedAfterRelease = scene.expanded();
  expect(scene.swiping()).toBe(false);
  expect(scene.closed).toEqual([]);
  expect(released.events).toContainEqual(
    expect.objectContaining({
      tag: scene.tag("viewport"),
      type: "topPointerLeave",
      payload: expect.objectContaining({ pointerType: "touch", buttons: 0 }),
    }),
  );
  if (leftWhileHeld) {
    expect(leftWhileHeld.expanded).toBe(true);
    expect(expandedAfterRelease).toBe(false);
  } else {
    await scene.packet("hover", { target });
    const leftFinally = await hoverToast(scene, "after", "topPointerLeave");
    expect(expandedAfterRelease).toBe(true);
    expect(leftFinally.expanded).toBe(false);
  }
}

describe("<Toast.Viewport />", () => {
  async function enterFromMouse(
    scene: Awaited<ReturnType<typeof mount>>,
    additions = 1,
    hold = false,
  ) {
    let origin: string | null = null;
    for (let index = 0; index < additions; index++) {
      const added = await scene.addByMouse();
      const root = scene.tag("root-0");
      expect(added.hosts?.[root]).toMatchObject({ shown: true, focusable: true });
      expect([-1, scene.tag("origin")]).toContain(added.focus);
      origin = added.focus === -1 ? null : "origin";
    }
    await scene.press("F6", origin, "viewport", true, hold);
  }

  windowCase("viewport-162", "gets focused when F6 is pressed", enterFromMouse);
  windowCase(
    "viewport-268",
    "keeps focus where the viewport moves it on F6 and returns it to the F6 origin",
    async (scene) => {
      await scene.addProgrammatically();
      await scene.addSecond();
      const origin = scene.tag("origin");
      const start = await scene.focus("origin");
      const identity = start.hosts?.[origin]?.identity;
      expect(identity).toBeDefined();
      const viewport = scene.tag("viewport");
      const toast = scene.tag("root-0");
      await scene.press("F6", "origin", "root-0", true);
      expect(scene.callbackTargets).toEqual([viewport]);
      expect(scene.focusChanges).toContainEqual([viewport, toast]);
      expect(scene.expanded("other-viewport")).toBe(false);
      const returned = await scene.press("Shift+Tab", "root-0", "origin", true);
      expect(returned.settled.hosts?.[origin]?.identity).toBe(identity);
    },
  );
  for (const [id, title] of [
    [
      "viewport-314",
      "returns focus to the F6 origin when focusing the viewport closes the last toast",
    ],
    [
      "viewport-314-fallback",
      "returns past an earlier page button when viewport focus closes the last toast",
    ],
  ] as const)
    windowCase(id, title, async (scene) => {
      await scene.addProgrammatically();
      await scene.addSecond();
      const origin = scene.tag("origin");
      const start = await scene.focus("origin");
      const identity = start.hosts?.[origin]?.identity;
      expect(identity).toBeDefined();
      const viewport = scene.tag("viewport");
      const other = scene.tag("other-root");
      const returned = await scene.press("F6", "origin", "origin", true);
      expect(scene.callbackTargets).toEqual([viewport]);
      expect(scene.focusChanges).toContainEqual([origin, viewport]);
      expect(scene.focusChanges.at(-1)?.[1]).toBe(origin);
      expect(returned.settled.hosts?.[origin]?.identity).toBe(identity);
      expect(fabric.find(surface, "root-0")).toBeUndefined();
      expect(scene.tag("other-root")).toBe(other);
      expect(scene.expanded("other-viewport")).toBe(false);
    });
  windowCase(
    "viewport-350",
    "does not restore focus on an F6 press prevented by the consumer",
    async (scene) => {
      await enterFromMouse(scene);
      const viewport = scene.tag("viewport");
      const vetoed = await scene.press("F6", "viewport", "viewport", true);
      expect(scene.vetoes).toEqual([viewport]);
      expect(vetoed.commands).toEqual([]);
      expect(scene.expanded()).toBe(true);
    },
  );
  for (const [id, key, name] of [
    ["viewport-550-f6", "F6", "F6"],
    ["viewport-550-tab", "Shift+Tab", "shift+Tab"],
  ] as const) {
    windowCase(
      id,
      "returns focus to the page on " + name + " after F6 with two providers",
      async (scene) => {
        await scene.addBoth();
        const origin = scene.tag("origin");
        const start = await scene.focus("origin");
        const identity = start.hosts?.[origin]?.identity;
        expect(identity).toBeDefined();
        const entered = await scene.press("F6", "origin", ["viewport", "other-viewport"], true);
        const first = entered.settled.focus === scene.tag("viewport");
        expect([scene.expanded(), scene.expanded("other-viewport")]).toEqual([first, !first]);
        const returned = await scene.press(
          key,
          first ? "viewport" : "other-viewport",
          "origin",
          true,
        );
        expect(returned.settled.hosts?.[origin]?.identity).toBe(identity);
        expect(scene.expanded()).toBe(false);
        expect(scene.expanded("other-viewport")).toBe(false);
      },
    );
  }
  windowCase(
    "viewport-180",
    "focuses first toast upon tab after viewport is focused",
    async (scene) => {
      await enterFromMouse(scene);
      await scene.press("Tab", "viewport", "root-0", true);
    },
  );

  windowCase(
    "viewport-641",
    "keeps expanded on mouseleave when focus-visible is inside",
    async (scene) => {
      const initial = await scene.addByMouse();
      expect(initial.focus).toBe(-1);
      expect([initial.imperativeFocus, initial.imperativeEvents]).toEqual([
        !stockFlags,
        !stockFlags,
      ]);
      const entered = await scene.press("F6", null, "viewport", true);
      const tabbed = await scene.press("Tab", "viewport", "root-0", true);
      const root = scene.tag("root-0");
      const rootEntered = await hoverToast(scene, "toast-body", "topPointerEnter");
      const rootLeft = await hoverToast(scene, "after", "topPointerLeave");
      await scene.press("Tab", "root-0", "close-0");
      const actionVisit = await scene.press("Tab", "close-0", "action-0");
      const action = scene.tag("action-0");
      const actionEntered = await hoverToast(scene, "toast-body", "topPointerEnter");
      const actionLeft = await hoverToast(scene, "after", "topPointerLeave");
      const outside = await scene.focus("after");
      await scene.settle();
      const expandedAfterBlur = scene.expanded();
      expect([rootEntered.frame.focus, rootLeft.frame.focus]).toEqual([root, root]);
      expect([actionEntered.frame.focus, actionLeft.frame.focus]).toEqual([action, action]);
      const rootIdentity = tabbed.settled.hosts?.[root]?.identity;
      const actionIdentity = actionVisit.settled.hosts?.[action]?.identity;
      expect([rootIdentity, actionIdentity]).toEqual([expect.any(Number), expect.any(Number)]);
      expect(rootLeft.frame.hosts?.[root]?.identity).toBe(rootIdentity);
      expect(actionLeft.frame.hosts?.[action]?.identity).toBe(actionIdentity);
      expect(outside.events).toContainEqual(
        expect.objectContaining({ tag: action, type: "topBlur" }),
      );
      expect(entered.settled.focus).toBe(scene.tag("viewport"));
      expect([
        rootEntered.expanded,
        rootLeft.expanded,
        actionEntered.expanded,
        actionLeft.expanded,
      ]).toEqual([true, true, true, true]);
      expect(expandedAfterBlur).toBe(false);
    },
  );

  windowCase(
    "viewport-641-outside",
    "collapses on mouseleave while focus remains outside",
    async (scene) => {
      const initial = await scene.addByMouse();
      const entered = await hoverToast(scene, "toast-body", "topPointerEnter");
      const left = await hoverToast(scene, "after", "topPointerLeave");
      expect([initial.focus, entered.frame.focus, left.frame.focus]).toEqual(Array(3).fill(-1));
      expect([entered.expanded, left.expanded]).toEqual([true, false]);
    },
  );

  windowCase(
    "viewport-666",
    "keeps expanded during an active touch swipe even if mouseleave fires",
    (scene) => checkSwipeExpansion(scene, true),
  );
  windowCase(
    "viewport-666-hovered-release",
    "keeps mouse hover expanded when a concurrent short touch swipe ends",
    (scene) => checkSwipeExpansion(scene, false),
  );

  describe("focus management", () => {
    windowCase(
      "viewport-1643",
      "skips toasts animating out when tabbing into the viewport",
      (scene) => checkHeldTraversal(scene),
    );
    windowCase(
      "viewport-1705",
      "returns focus to the trigger when every toast is closed",
      async (scene) => {
        const origin = scene.tag("origin");
        const initial = await scene.focus("origin");
        const originalHost = initial.hosts?.[origin];
        expect(originalHost).toMatchObject({ shown: true, focusable: true });
        await scene.clickAdd();
        await scene.enter();
        const root = scene.tag("root-0");
        const entered = await scene.settle();
        expect(entered.focus).toBe(root);
        const ended = await scene.closeAll();
        expect(ended.focus).toBe(origin);
        expect(ended.hosts?.[origin]).toEqual(originalHost);
        expect(scene.closed).toEqual([1]);
        expect(ended.hosts?.[root]).toBeNull();
      },
    );
    windowCase(
      "viewport-1780",
      "leaves focus alone when it is outside the viewport",
      async (scene) => {
        const origin = scene.tag("origin");
        const initial = await scene.focus("origin");
        const originalHost = initial.hosts?.[origin];
        expect(originalHost).toMatchObject({ shown: true, focusable: true });
        const changes = scene.focusChanges.length;
        await scene.clickAdd();
        await scene.clickAdd();
        const roots = [scene.tag("root-0"), scene.tag("root-1")];
        const added = await scene.settle();
        expect(added.focus).toBe(origin);
        for (const root of roots) expect(added.hosts?.[root]?.shown).toBe(true);
        const ended = await scene.closeAll();
        expect(ended.focus).toBe(origin);
        expect(ended.hosts?.[origin]).toEqual(originalHost);
        expect(scene.focusChanges.slice(changes)).toEqual([]);
        expect([...scene.closed].sort()).toEqual([1, 2]);
        for (const root of roots) expect(ended.hosts?.[root]).toBeNull();
      },
    );
    windowCase(
      "viewport-1734",
      "moves focus past toasts animating out when one is closed",
      (scene) => checkCloseTransaction(scene, "viewport-1734"),
    );
  });

  describe("real browser input", () => {
    windowCase(
      "viewport-1813",
      "returns focus to the origin when onClose adds an unmounted replacement toast",
      async (scene) => {
        const origin = scene.tag("origin");
        const start = await scene.focus("origin");
        const originIdentity = start.hosts?.[origin]?.identity;
        const added = await scene.addReplacingToast();
        const first = scene.tag("first");
        const firstIdentity = added.hosts?.[first]?.identity;
        expect(originIdentity).toBeDefined();
        expect(firstIdentity).toBeDefined();
        expect(fabric.find(surface, "replacement")).toBeUndefined();
        await scene.press("F6", "origin", "viewport", true);
        const visited = await scene.press("Tab", "viewport", "first", true);
        expect(visited.settled.hosts?.[first]?.identity).toBe(firstIdentity);

        const startClose = scene.focusChanges.length;
        const escape = await scene.press("Escape", "first", "origin");
        expect([escape.down.focus, escape.up.focus]).toEqual([first, first]);
        expect(scene.replacementOrder).toEqual([
          ["onClose", false],
          ["after add", false],
        ]);
        const replacement = scene.tag("replacement");
        expect(replacement).not.toBe(first);
        const replacementIdentity = escape.settled.hosts?.[replacement]?.identity;
        expect(replacementIdentity).toBeDefined();
        expect(replacementIdentity).not.toBe(firstIdentity);
        for (let frame = 0; frame < 4; frame++) {
          const reading = await scene.packet("frame");
          expect(reading.focus).toBe(origin);
          expect(reading.hosts?.[origin]?.identity).toBe(originIdentity);
          expect(reading.hosts?.[replacement]?.identity).toBe(replacementIdentity);
        }
        const final = await scene.settle();
        expect(fabric.find(surface, "first")).toBeUndefined();
        expect(final.hosts?.[first]).toBeNull();
        expect(scene.focusChanges.slice(startClose).map(([, to]) => to)).not.toContain(replacement);
        await scene.press("Shift+Tab", "origin", "before");
        await scene.press("Tab", "before", "origin");
        await scene.press("F6", "origin", "viewport", true);
        const requested = await scene.press("Tab", "viewport", "replacement", true);
        expect(requested.settled.hosts?.[replacement]?.identity).toBe(replacementIdentity);
        await scene.press("F6", "replacement", "origin", true);
      },
    );
    windowCase(
      "viewport-1975",
      "moves focus to a visible toast when the next one was limited",
      (scene) => checkCloseTransaction(scene, "viewport-1975"),
    );
    windowCase(
      "viewport-2017",
      "moves focus to a toast that stays open when onClose closes another",
      (scene) => checkCloseTransaction(scene, "viewport-2017"),
    );
    windowCase(
      "viewport-2063",
      "moves focus to the next toast when the closed toast adds one in onClose",
      (scene) => checkCloseTransaction(scene, "viewport-2063"),
    );
  });

  windowCase(
    "viewport-199",
    "returns focus to previous element when pressing shift+Tab on first toast",
    async (scene) => {
      await enterFromMouse(scene);
      await scene.press("Tab", "viewport", "root-0", true);
      await scene.press("Shift+Tab", "root-0", "origin", true);
      expect(scene.expanded()).toBe(false);
    },
  );

  windowCase(
    "viewport-219",
    "returns focus to previous element when pressing shift+Tab on last toast",
    async (scene) => {
      await enterFromMouse(scene, 2);
      await scene.press("Tab", "viewport", "root-0", true);
      for (let i = 1; i < route.length; i++) {
        await scene.press("Tab", route[i - 1]!, route[i]!);
      }
      await scene.press("Tab", "action-1", "origin", "either");
      expect(scene.expanded()).toBe(false);
    },
  );

  windowCase(
    "viewport-246",
    "returns focus to previous element when F6 is pressed from inside the viewport",
    async (scene) => {
      await enterFromMouse(scene);
      await scene.press("Tab", "viewport", "root-0", true);
      await scene.press("F6", "root-0", "origin", true);
    },
  );

  windowCase(
    "viewport-mouse-veto",
    "keeps focus inside when a mouse-origin return is vetoed",
    async (scene) => {
      await enterFromMouse(scene);
      await scene.press("Tab", "viewport", "root-0", true);
      const vetoed = await scene.press("Shift+Tab", "root-0", "root-0", true);
      expect(vetoed.commands).toEqual([]);
      expect(scene.vetoes).toEqual([scene.tag("root-0")]);
      expect(scene.expanded()).toBe(true);
    },
  );

  windowCase(
    "viewport-mouse-repeat",
    "routes a held F6 once after the Add mouse click",
    async (scene) => {
      await enterFromMouse(scene, 1, true);
      await scene.press("Tab", "viewport", "root-0", true);
      await scene.press("F6", "root-0", "origin", true, true);
    },
  );

  windowCase(
    "viewport-mouse-empty",
    "leaves F6 unclaimed after an unrelated click with no toasts",
    async (scene) => {
      const clicked = await scene.clickByMouse("other");
      expect(clicked.focus).toBe(-1);
      const ignored = await scene.press("F6", null, null);
      expect(ignored.commands).toEqual([]);
      expect(scene.expanded()).toBe(false);
      expect(fabric.find(surface, "root-0")).toBeUndefined();
    },
  );

  windowCase(
    "viewport-mouse-unrelated",
    "does not use a later unrelated click as a Toast origin",
    async (scene) => {
      await scene.addByMouse();
      const clicked = await scene.clickByMouse("other");
      expect(clicked.focus).toBe(-1);
      await scene.press("F6", null, "viewport", true);
      await scene.press("Tab", "viewport", "root-0", true);
      await scene.press("F6", "root-0", null, true);
    },
  );

  windowCase(
    "viewport-mouse-finger",
    "clears a pending Toast mouse origin on a later finger contact",
    async (scene) => {
      await scene.addByMouse();
      const target = scene.tag("other");
      const down = await scene.packet("touch-down", { target });
      const up = await scene.packet("touch-up", { target });
      expect([down.hit, up.hit]).toEqual([target, target]);
      expect(down.contact).toMatchObject({ source: 0x1002, buttons: 0 });
      await scene.press("F6", null, "viewport", true);
      await scene.press("Tab", "viewport", "root-0", true);
      await scene.press("F6", "root-0", null, true);
    },
  );

  windowCase(
    "viewport-mouse-programmatic",
    "does not attribute a later programmatic toast to an unrelated click",
    async (scene) => {
      await scene.clickByMouse("other");
      await scene.addProgrammatically();
      await scene.press("F6", null, "viewport", true);
      await scene.press("Tab", "viewport", "root-0", true);
      await scene.press("F6", "root-0", null, true);
    },
  );

  windowCase(
    "viewport-461-entry",
    "handles F6 in the focused viewport with an F6 origin before other providers",
    async (scene) => {
      await scene.add();
      await scene.addSecond();
      await scene.press("F6", "origin", "viewport", true);
      expect(scene.expanded()).toBe(true);
      expect(scene.expanded("other-viewport")).toBe(false);
      const returned = await scene.press("F6", "viewport", "origin", true);
      expect([...returned.down.delegated, ...returned.up.delegated]).toEqual([]);
      expect(returned.commands).toEqual([
        expect.objectContaining({
          name: "applyToastShortcut",
          args: [scene.tag("viewport"), "F6", false],
        }),
      ]);
      expect(scene.expanded()).toBe(false);
      expect(scene.expanded("other-viewport")).toBe(false);
    },
  );

  windowCase(
    "viewport-461-direct",
    "handles F6 in the focused viewport without an F6 origin before other providers",
    async (scene) => {
      await scene.addSecond();
      await scene.add();
      await scene.focus("viewport");
      const delegated = await scene.press("F6", "viewport", "viewport");
      expect([...delegated.down.delegated, ...delegated.up.delegated]).toEqual([
        [136, 0, scene.tag("viewport")],
        [136, 1, scene.tag("viewport")],
      ]);
      expect(delegated.commands).toEqual([]);
      expect(scene.expanded()).toBe(true);
      expect(scene.expanded("other-viewport")).toBe(false);
      await scene.focus("origin");
      await scene.press("F6", "origin", "other-viewport", true);
      expect(scene.expanded()).toBe(false);
      expect(scene.expanded("other-viewport")).toBe(true);
    },
  );
});

describe("native Toast window focus", () => {
  windowCase(
    "viewport-1643-tail",
    "skips the held oldest toast after the last visible action",
    (scene) => checkHeldTraversal(scene, true),
  );

  windowCase(
    "viewport-1643-between",
    "skips a held toast between two visible roots in both directions",
    async (scene) => {
      await scene.add();
      await scene.add();
      await scene.add();
      const origin = scene.tag("origin");
      const middle = scene.tag("middle");
      const first = scene.tag("newest");
      const last = scene.tag("oldest");
      const initial = await scene.focus("origin");
      for (const tag of [middle, first, last]) {
        expect(initial.hosts?.[tag]).toEqual({
          identity: expect.any(Number),
          shown: true,
          focusable: true,
        });
      }
      const clicked = await scene.packet("click", { target: scene.tag("dismiss-middle") });
      expect(clicked.focus).toBe(origin);
      await scene.settle();
      expect(scene.closed).toEqual([2]);
      expect(toastProps(find("middle"))?.borderLeftWidth).toBe(2);
      await scene.press("F6", "origin", "viewport", true);
      await scene.press("Tab", "viewport", "newest", true);
      await scene.press("Tab", "newest", "dismiss-newest");
      await scene.press("Tab", "dismiss-newest", "action-newest");
      const forward = await scene.press("Tab", "action-newest", "oldest", true);
      const backward = await scene.press("Shift+Tab", "oldest", "action-newest", true);
      for (const reading of [forward.settled, backward.settled]) {
        expect(reading.hosts?.[middle]).toMatchObject({
          identity: initial.hosts?.[middle]?.identity,
          shown: true,
        });
        expect(reading.hosts?.[first]).toEqual(initial.hosts?.[first]);
        expect(reading.hosts?.[last]).toEqual(initial.hosts?.[last]);
      }
      const final = await scene.completeExit("middle");
      expect(final.hosts?.[middle]).toBeNull();
      expect(final.focus).toBe(scene.tag("action-newest"));
      await scene.press("F6", "action-newest", "origin", true);
    },
  );
  windowCase(
    "close-control",
    "hands focus to the next toast after stock Enter activates Close",
    (scene) => checkCloseTransaction(scene, "close-control"),
  );

  windowCase(
    "reverse",
    "traverses every Close and Action in reverse and returns to the captured origin",
    async (scene) => {
      await scene.add();
      await scene.add();
      await scene.enter();
      for (let i = 1; i < route.length; i++) {
        await scene.press("Tab", route[i - 1]!, route[i]!);
      }
      for (let i = route.length - 1; i > 0; i--) {
        await scene.press("Shift+Tab", route[i]!, route[i - 1]!);
      }
      await scene.press("Shift+Tab", "root-0", "origin", true);
      expect(scene.expanded()).toBe(false);
    },
  );

  windowCase(
    "veto",
    "keeps the focused toast when the consumer vetoes the restore shortcut",
    async (scene) => {
      await scene.add();
      await scene.enter();
      await scene.press("Shift+Tab", "root-0", "root-0", true);
      expect(scene.vetoes).toEqual([scene.tag("root-0")]);
      expect(scene.expanded()).toBe(true);
    },
  );

  windowCase(
    "viewport-461-veto",
    "keeps the visited provider focused when F6 return is vetoed",
    async (scene) => {
      await scene.add();
      await scene.addSecond();
      await scene.press("F6", "origin", "viewport", true);
      const vetoed = await scene.press("F6", "viewport", "viewport", true);
      expect(vetoed.commands).toEqual([]);
      expect([...vetoed.down.delegated, ...vetoed.up.delegated]).toEqual([]);
      expect(scene.vetoes).toEqual([scene.tag("viewport")]);
      expect(scene.expanded()).toBe(true);
      expect(scene.expanded("other-viewport")).toBe(false);
    },
  );
});

describe("<Toast.Root />", () => {
  windowCase(
    "root-326",
    "focuses the newly mounted host of an active toast after F6 and Tab",
    async (scene) => {
      await scene.add();
      const original = scene.tag("root-0");
      expect(find("root-0").props?.nativeID).toBe("toast-1");
      await scene.enter();
      await scene.press("F6", "root-0", "origin", true);

      await scene.changeRoot("hidden");
      expect(fabric.find(surface, "root-0")).toBeUndefined();
      await scene.press("F6", "origin", "viewport", true);
      await scene.press("Tab", "viewport", "origin", true);

      await scene.changeRoot("remounted");
      expect(scene.tag("root-0")).not.toBe(original);
      expect(find("root-0").props?.nativeID).toBe("toast-1");
      await scene.enter();
      await scene.press("F6", "root-0", "origin", true);
    },
  );

  windowCase(
    "root-648",
    "moves focus to the next toast when closing in an index-keyed list",
    async (scene) => {
      await scene.add();
      const front = scene.tag("root-0");
      await scene.add();
      const next = scene.tag("root-1");
      await scene.add();
      expect(scene.tag("root-0")).toBe(front);
      expect(scene.tag("root-1")).toBe(next);
      expect(find("root-0").props?.nativeID).toBe("toast-3");
      expect(find("root-1").props?.nativeID).toBe("toast-2");
      await scene.enter();
      await scene.press("Escape", "root-0", "root-1");
      expect(scene.closed).toEqual([3]);
      expect(scene.tag("root-0")).toBe(front);
      expect(scene.tag("root-1")).toBe(next);
      expect(find("root-0").props?.borderLeftWidth).toBe(2);
      expect(find("root-1").props?.borderLeftWidth).toBe(0);
      expect(scene.expanded()).toBe(true);
    },
  );

  windowCase("root-715", "closes when pressing escape", async (scene) => {
    await scene.focus("origin");
    const added = await scene.addByMouse();
    const root = scene.tag("root-0");
    expect(added.hosts?.[root]).toMatchObject({ shown: true, focusable: true });
    expect(added.focus).toBe(-1);
    await scene.press("F6", null, "viewport", true);
    await scene.press("Tab", "viewport", "root-0", true);
    expect(scene.closed).toEqual([]);
    const down = await scene.packet("down", { key: "Escape" });
    expect(down.before).toBe(root);
    const up = await scene.packet("up");
    const settled = await scene.settle();
    const releases = up.events.filter(({ type }) => type === "topHardwareKey");
    expect(releases.map(({ payload }) => [payload.key, payload.focusedTag])).toEqual([
      ["Escape", root],
    ]);
    expect(scene.closed).toEqual([1]);
    expect(fabric.find(surface, "root-0")).toBeUndefined();
    expect(settled.hosts?.[root]).toBeNull();
  });

  windowCase("root-737", "ignores Escape when focus is in portaled content", async (scene) => {
    await scene.add();
    const portaled = scene.tag("portaled");
    const focused = await scene.focus("portaled");
    expect(focused.ancestors).toContain(scene.tag("portal"));
    expect(focused.ancestors).not.toContain(scene.tag("root-0"));
    expect(focused.ancestors).not.toContain(scene.tag("viewport"));
    const escape = await scene.press("Escape", "portaled", "portaled");
    expect([escape.down.focus, escape.up.focus]).toEqual([portaled, portaled]);
    expect([...escape.down.delegated, ...escape.up.delegated]).toEqual([
      [111, 0, portaled],
      [111, 1, portaled],
    ]);
    expect(escape.commands).toEqual([]);
    expect(scene.closed).toEqual([]);
    expect(scene.tag("portaled")).toBe(portaled);
    expect(scene.portalKeys).toEqual(
      escape.down.genericKeys
        ? [
            ["down", "Escape"],
            ["up", "Escape"],
          ]
        : [],
    );

    await scene.focus("origin");
    await scene.enter();
    await scene.press("Tab", "root-0", "action-0");
    const action = scene.tag("action-0");
    scene.setActionVeto(true);
    const vetoed = await scene.press("Escape", "action-0", "action-0");
    expect(vetoed.commands).toEqual([]);
    expect(scene.actionEscapes).toEqual([action]);
    expect(scene.closed).toEqual([]);
    scene.setActionVeto(false);
    await scene.press("Escape", "action-0", "origin");
    expect(scene.actionEscapes).toEqual([action, action]);
    expect(scene.closed).toEqual([1]);
  });
});
