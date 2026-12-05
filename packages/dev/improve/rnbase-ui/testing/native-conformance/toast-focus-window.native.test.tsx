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

const fabric = createPopupWindowHarness({});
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
  delegated: [code: number, action: number, target: number][];
  genericKeys: boolean;
  hosts?: Record<number, { identity: number; focusable: boolean; shown: boolean } | null>;
  focusChanges?: [from: number, to: number][];
};
const route = ["root-0", "close-0", "action-0", "root-1", "close-1", "action-1"];
const transactionIds = ["oldest", "middle", "newest", "added"] as const;
type ToastId = (typeof transactionIds)[number];
type TransactionCase =
  | "viewport-1734"
  | "viewport-1975"
  | "viewport-2017"
  | "viewport-2063"
  | "close-control";
type Case =
  | TransactionCase
  | "viewport-199"
  | "viewport-219"
  | "reverse"
  | "veto"
  | "root-326"
  | "root-648"
  | "root-737"
  | "viewport-461-entry"
  | "viewport-461-direct"
  | "viewport-461-veto";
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
  const multipleProviders = id.startsWith("viewport-461-");
  const remount = id === "root-326";
  const transaction = /^(viewport-(1734|1975|2017|2063)|close-control)$/.test(id);
  const primary = Toast.createToastManager();
  const secondary = Toast.createToastManager();
  const portalKeys: [string, string][] = [];
  const actionEscapes: number[] = [];
  const closed: number[] = [];
  const vetoes: number[] = [];
  const closedToasts: ToastId[] = [];
  const exits = new Map<string, () => void>();
  const observedTags = new Set<number>();
  let vetoAction = false;
  let additions = 0;
  let setRootState: React.Dispatch<React.SetStateAction<RootState>>;
  function Fixture() {
    const { add, toasts } = Toast.useToastManager();
    const [root, setRoot] = React.useState<RootState>("initial");
    setRootState = setRoot;
    const visibleToasts = root === "hidden" ? [] : toasts;
    const origin = (
      <Button
        testID="origin"
        onClick={() => {
          const number = ++additions;
          add({
            id: String(number),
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
        {(indexKeys || multipleProviders) && origin}
        <Button testID="before">Before</Button>
        <Toast.Viewport
          testID="viewport"
          render={id === "viewport-461-direct" ? <View focusable /> : undefined}
          style={({ expanded }) => ({ borderTopWidth: expanded ? 2 : 0 })}
          onKeyDown={(event) => {
            const native = event.nativeEvent as unknown as Record<string, unknown>;
            if (
              native.rnbaseToastKey &&
              ((id === "veto" && native.key === "Tab" && native.shiftKey) ||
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
              testID={transaction ? toast.id : `root-${index}`}
              nativeID={`toast-${toast.id}`}
              toast={toast}
              onExit={
                transaction
                  ? (complete) => {
                      exits.set(toast.id, complete);
                    }
                  : indexKeys
                    ? () => {}
                    : undefined
              }
              style={({ transitionStatus, limited }) => ({
                borderLeftWidth: transitionStatus === "ending" ? 2 : 0,
                ...(transaction && { borderRightWidth: limited ? 2 : 0 }),
              })}
            >
              <Toast.Title>
                {root === "remounted" ? "This title is much longer than before" : undefined}
              </Toast.Title>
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
              ) : transaction ? (
                (id === "viewport-1734" || id === "close-control") && (
                  <Toast.Close testID={`dismiss-${toast.id}`} accessibilityLabel="Close" />
                )
              ) : (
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
        <Button testID="after">After</Button>
        {!indexKeys && !multipleProviders && origin}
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
    const toasts = transaction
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
    if (transaction && extra.target) observedTags.add(extra.target);
    if (id === "close-control") {
      const close = fabric.find(surface, "dismiss-middle");
      if (close) observedTags.add(close.tag);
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
    evidence.push({ action, ...extra, commands, toasts, reply });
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
  async function press(key: Key, from: string, to: string, scoped = false) {
    const start = applied.length;
    const source = tag(from);
    const down = await packet("down", { key });
    const up = await packet("up");
    const settled = await settle();
    const toastEvents = [...down.events, ...up.events].filter(
      ({ type, payload }) => type === "topKeyDown" && payload.rnbaseToastKey,
    );
    evidence.push({ key, from, to, source, destination: settled.focus, expanded: expanded() });
    expect(down.before).toBe(source);
    expect(settled.focus).toBe(tag(to));
    if (scoped) {
      expect(down.focus).toBe(source);
      expect(up.focus).toBe(source);
      expect(toastEvents).toEqual([
        expect.objectContaining({
          tag: source,
          payload: expect.objectContaining({
            target: source,
            key: key === "Shift+Tab" ? "Tab" : key,
            shiftKey: key === "Shift+Tab",
          }),
        }),
      ]);
    } else {
      expect(toastEvents).toEqual([]);
      if (key === "Tab" || key === "Shift+Tab") {
        expect([down.focus, up.focus]).toEqual([tag(to), tag(to)]);
      }
    }
    return { down, up, settled, commands: applied.slice(start) };
  }

  return {
    tag,
    press,
    closed,
    vetoes,
    portalKeys,
    actionEscapes,
    closedToasts,
    focusChanges,
    setActionVeto(value: boolean) {
      vetoAction = value;
    },
    expanded,
    focus,
    packet,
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
    async add() {
      if (!additions) {
        await focus("origin");
      }
      const count = additions;
      await press("Enter", "origin", "origin");
      expect(additions).toBe(count + 1);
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
        vetoes,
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

describe("<Toast.Viewport />", () => {
  describe("focus management", () => {
    windowCase(
      "viewport-1734",
      "moves focus past toasts animating out when one is closed",
      (scene) => checkCloseTransaction(scene, "viewport-1734"),
    );
  });

  describe("real browser input", () => {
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
      await scene.add();
      await scene.enter();
      await scene.press("Shift+Tab", "root-0", "origin", true);
      expect(scene.expanded()).toBe(false);
    },
  );

  windowCase(
    "viewport-219",
    "returns focus to previous element when pressing shift+Tab on last toast",
    async (scene) => {
      await scene.add();
      await scene.add();
      await scene.enter();
      for (let i = 1; i < route.length; i++) {
        await scene.press("Tab", route[i - 1]!, route[i]!);
      }
      await scene.press("Tab", "action-1", "origin", true);
      expect(scene.expanded()).toBe(false);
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
