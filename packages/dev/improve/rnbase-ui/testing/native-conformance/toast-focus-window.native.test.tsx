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
type NativeEvent = { tag: number; type: string; payload: Record<string, unknown> };
type Android = { before: number; focus: number; events: NativeEvent[] };
const route = ["root-0", "close-0", "action-0", "root-1", "close-1", "action-1"];
type Case = "viewport-199" | "viewport-219" | "reverse" | "veto" | "root-648";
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
  const closed: number[] = [];
  const vetoes: number[] = [];
  let additions = 0;
  function Fixture() {
    const { add, toasts } = Toast.useToastManager();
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
        {indexKeys && origin}
        <Button testID="before">Before</Button>
        <Toast.Viewport
          testID="viewport"
          style={({ expanded }) => ({ borderTopWidth: expanded ? 2 : 0 })}
          onKeyDown={(event) => {
            const native = event.nativeEvent as unknown as Record<string, unknown>;
            if (id === "veto" && native.rnbaseToastKey && native.key === "Tab" && native.shiftKey) {
              vetoes.push(Number(native.target));
              event.preventDefault();
            }
          }}
        >
          {toasts.map((toast, index) => (
            <Toast.Root
              key={indexKeys ? index : toast.id}
              testID={`root-${index}`}
              nativeID={`toast-${toast.id}`}
              toast={toast}
              onExit={indexKeys ? () => {} : undefined}
              style={({ transitionStatus }) => ({
                borderLeftWidth: transitionStatus === "ending" ? 2 : 0,
              })}
            >
              <Toast.Title />
              {!indexKeys && (
                <>
                  <Toast.Description />
                  <Toast.Close testID={`close-${index}`} accessibilityLabel="Close" />
                  <Toast.Action testID={`action-${index}`} />
                </>
              )}
            </Toast.Root>
          ))}
        </Toast.Viewport>
        <Button testID="after">After</Button>
        {!indexKeys && origin}
      </>
    );
  }

  await React.act(async () =>
    fabric.renderer.render(
      <View testID="surface">
        <PortalHost>
          <Toast.Provider timeout={0}>
            <Fixture />
          </Toast.Provider>
        </PortalHost>
      </View>,
      surface,
      null,
      true,
    ),
  );

  let step = 0;
  const evidence: unknown[] = [];
  async function packet(action: string, extra: { key?: Key; target?: number } = {}) {
    const prefix = `${id}-${step++}`;
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface"), nodes);
    const commands = takePopupFocusCommands(fabric);
    write(prefix + "-send", { action, ...extra, commands, tree });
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
    evidence.push({ action, ...extra, commands, reply });
    return reply;
  }

  const tag = (name: string) => find(name).tag;
  const expanded = () => find("viewport").props?.borderTopWidth === 2;
  const settle = async () => {
    await packet("settle");
    return packet("settle");
  };
  async function press(key: Key, from: string, to: string, scoped = false) {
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
  }

  return {
    tag,
    press,
    closed,
    vetoes,
    expanded,
    async add() {
      if (!additions) {
        const ready = await packet("focus", { target: tag("origin") });
        expect(ready.focus).toBe(tag("origin"));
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
      write(`${id}-summary`, { id, evidence, closed, vetoes });
    },
  };
}

describe("<Toast.Viewport />", () => {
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
});

describe("native Toast window focus", () => {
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
});

describe("<Toast.Root />", () => {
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
});
