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

type Point = [number, number];
type Rect = [number, number, number, number];
type StockEvent = { tag: number; type: string; payload: Record<string, unknown> };
type Motion = { name: "down" | "move" | "up" | "cancel"; point: Point; elapsed: number };
type Reading = {
  bounds: Record<number, Rect>;
  hit: number;
  hitPath: number[];
  input?: { downTime: number; eventTime: number };
  events: StockEvent[];
};

const originals = [
  {
    id: "41",
    title: "closes nested submenus when releasing the context menu pointer over an item",
    start: [110, 80],
    nested: "open",
    release: "deep-action",
    moved: true,
  },
  {
    id: "101",
    title: "does not activate a submenu trigger when releasing the context menu pointer over it",
    start: [120, 90],
    nested: "closed",
    release: "submenu-trigger",
  },
  {
    id: "151",
    title: "ignores mouseup directly under the cursor when the context menu spawns there",
    start: [112, 82],
    shift: [0, 0],
  },
  {
    id: "187",
    title: "ignores mouseup directly under the cursor when alignOffset is negative",
    start: [118, 88],
    align: -5,
    shift: [0, 0],
  },
  {
    id: "223",
    title: "allows mouseup after leaving the initial cursor point",
    start: [120, 90],
    moved: true,
  },
] satisfies Scenario[];

type Scenario = {
  id: string;
  title: string;
  start: Point;
  align?: number;
  nested?: "open" | "closed";
  moved?: boolean;
  release?: string;
  elapsed?: number;
  shift?: Point;
  returnToStart?: boolean;
  cancel?: boolean;
  child?: boolean;
  followWithBareContact?: boolean;
};

const controls: Scenario[] = [
  {
    id: "edge-1",
    title: "keeps the opening point within one point on both axes",
    start: [120, 90],
    shift: [1, 1],
  },
  {
    id: "return",
    title: "ignores a release that returns to the opening point",
    start: [120, 90],
    shift: [12, 12],
    returnToStart: true,
  },
  {
    id: "bare",
    title: "does not activate an item when the release hits bare popup space",
    start: [120, 90],
    release: "root-popup",
    followWithBareContact: true,
  },
  {
    id: "child",
    title: "activates the current item when its opaque child receives the release",
    start: [120, 90],
    child: true,
    release: "child",
    moved: true,
  },
  {
    id: "outside-499",
    title: "keeps the popup open on a backdrop release at 499 ms",
    start: [120, 90],
    release: "outside",
    elapsed: 499,
    followWithBareContact: true,
  },
  {
    id: "outside-500",
    title: "cancels opening on the same backdrop release at 500 ms",
    start: [120, 90],
    release: "outside",
    elapsed: 500,
  },
  {
    id: "cancel",
    title: "does not activate the item when the moved secondary contact cancels",
    start: [120, 90],
    cancel: true,
    followWithBareContact: true,
  },
];

const exchange = process.env.RNBASE_CONTEXT_MENU_POINTER_EXCHANGE!;
const macPolicy = process.env.RNBASE_CONTEXT_MENU_MAC_POLICY === "1";
const surface = 1;
let bounds: Reading["bounds"] = {};
const fabric = createPopupWindowHarness({
  getBoundingClientRect: (node) => bounds[node.tag] ?? [0, 0, 0, 0],
});
const { Platform, View, findNodeHandle } = require("react-native") as typeof import("react-native");
const { platform } =
  require("@rnbase-ui/utils/platform") as typeof import("@rnbase-ui/utils/platform");
const { ContextMenu } =
  require("@rnbase-ui/react/context-menu") as typeof import("@rnbase-ui/react/context-menu");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
type Change = NonNullable<React.ComponentProps<typeof ContextMenu.Root>["onOpenChange"]>;
type ItemClick = NonNullable<React.ComponentProps<typeof ContextMenu.Item>["onClick"]>;
type ItemUp = NonNullable<React.ComponentProps<typeof ContextMenu.Item>["onPointerUp"]>;
type Capture = NonNullable<import("react-native").ViewProps["onPointerUpCapture"]>;

function Fixture({
  scenario,
  rootChange,
  submenuChange,
  click,
  itemUp,
  capture,
}: {
  scenario: Scenario;
  rootChange: Change;
  submenuChange: Change;
  click: ItemClick;
  itemUp: ItemUp;
  capture: Capture;
}) {
  return (
    <View testID="surface" onPointerDownCapture={capture} onPointerUpCapture={capture}>
      <PortalHost>
        <View
          testID="outside"
          collapsable={false}
          style={{ position: "absolute", left: 48, top: 360, width: 240, height: 50 }}
        />
        <ContextMenu.Root onOpenChange={rootChange}>
          <ContextMenu.Trigger
            testID="pointer-trigger"
            style={{ position: "absolute", left: 80, top: 50, width: 200, height: 100 }}
          >
            Surface
          </ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner
              testID="root-positioner"
              alignOffset={scenario.nested ? undefined : (scenario.align ?? 0)}
              style={{ width: 120, height: 64 }}
            >
              <ContextMenu.Popup testID="root-popup" style={{ height: 64 }}>
                {scenario.nested ? (
                  <ContextMenu.SubmenuRoot
                    defaultOpen={scenario.nested === "open"}
                    onOpenChange={submenuChange}
                  >
                    <ContextMenu.SubmenuTrigger
                      testID="submenu-trigger"
                      delay={scenario.nested === "open" ? 1 : undefined}
                      openOnHover={scenario.nested === "closed" ? false : undefined}
                      style={{ height: 28 }}
                    >
                      More options
                    </ContextMenu.SubmenuTrigger>
                    <ContextMenu.Portal>
                      <ContextMenu.Positioner
                        testID="submenu-positioner"
                        style={{ width: 96, height: 36 }}
                      >
                        <ContextMenu.Popup testID="submenu-popup" style={{ height: 36 }}>
                          <ContextMenu.Item
                            testID="deep-action"
                            onClick={click}
                            onPointerUp={itemUp}
                            style={{ height: 30 }}
                          >
                            Deep action
                          </ContextMenu.Item>
                        </ContextMenu.Popup>
                      </ContextMenu.Positioner>
                    </ContextMenu.Portal>
                  </ContextMenu.SubmenuRoot>
                ) : (
                  <ContextMenu.Item
                    testID="action"
                    onClick={click}
                    onPointerUp={itemUp}
                    style={{ height: 32 }}
                  >
                    {scenario.child ? <View testID="child" collapsable={false} /> : "Action"}
                  </ContextMenu.Item>
                )}
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>
      </PortalHost>
    </View>
  );
}

function write(name: string, value: unknown) {
  const path = join(exchange, `${name}.json`);
  writeFileSync(`${path}.tmp`, JSON.stringify(value));
  renameSync(`${path}.tmp`, path);
}

async function read(name: string): Promise<Reading> {
  const path = join(exchange, `${name}.json`);
  for (let attempt = 0; attempt < 12_000; attempt += 1) {
    if (existsSync(path)) return JSON.parse(readFileSync(path, "utf8"));
    await wait(10);
  }
  throw new Error(`Android did not send ${name}`);
}

function find(id: string) {
  return fabric.find(surface, id);
}

function frame(id: string) {
  const rect = bounds[find(id)!.tag];
  expect(rect).toBeDefined();
  return rect;
}

function center(id: string): Point {
  const [x, y, width, height] = frame(id);
  return [x + width / 2, y + height / 2];
}

type Tree = ReturnType<typeof projectPopupWindow>;
function omitUnstagedRoleResources(tree: Tree) {
  delete tree.props.accessibilityRole;
  delete tree.props.role;
  tree.children.forEach(omitUnstagedRoleResources);
}

beforeAll(async () => {
  expect(Platform.OS).toBe("android");
  expect(platform.os.mac).toBeFalsy();
  write("scenarios", { ids: [...originals, ...controls].map(({ id }) => id) });
  await read("android-ready");
}, 150_000);

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  bounds = {};
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe("<ContextMenu.Root />", () => {
  describe("interactions", () => {
    for (const scenario of [...originals, ...controls] as Scenario[]) {
      it(
        scenario.title,
        async () => {
          if (macPolicy) jest.replaceProperty(platform.os, "mac", true);
          jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
          const rootChange = jest.fn<ReturnType<Change>, Parameters<Change>>();
          const submenuChange = jest.fn<ReturnType<Change>, Parameters<Change>>();
          const clickOwners: Array<number | undefined> = [];
          const upOwners: Array<[number | undefined, number | undefined]> = [];
          const click = jest.fn<ReturnType<ItemClick>, Parameters<ItemClick>>((event) => {
            clickOwners.push(findNodeHandle(event.currentTarget as never));
          });
          const itemUp = jest.fn<ReturnType<ItemUp>, Parameters<ItemUp>>((event) => {
            upOwners.push([
              findNodeHandle(event.target as never),
              findNodeHandle(event.currentTarget as never),
            ]);
          });
          const captured: object[] = [];
          const capture: Capture = (event) => {
            captured.push(event.nativeEvent);
          };
          const trace: unknown[] = [];
          let step = 0;
          const beganAt = Date.now();
          let contactOffset = 0;

          async function request(action: Motion | { name: "settle" }) {
            const nodes = new Map<number, PopupWindowNode>();
            const tree = projectPopupWindow(find("surface")!, nodes, [
              "position",
              "width",
              "height",
              "top",
              "left",
              "right",
              "bottom",
              "zIndex",
            ]);
            omitUnstagedRoleResources(tree);
            const prefix = `${scenario.id}-${step++}`;
            write(`${prefix}-send`, { action, tree, commands: takePopupFocusCommands(fabric) });
            const receipt = await read(`${prefix}-receive`);
            bounds = receipt.bounds;
            const labels = Object.fromEntries(
              [...nodes].flatMap(([tag, node]) =>
                node.props?.testID ? [[tag, node.props.testID]] : [],
              ),
            );
            trace.push({ action, receipt, labels });
            for (const { tag, type, payload } of receipt.events) {
              const node = nodes.get(tag);
              if (node) await fabric.dispatchNode(node, type, payload);
            }
            return { ...receipt, nodes };
          }

          async function motion(name: Motion["name"], point: Point, elapsed: number) {
            await React.act(async () =>
              jest.advanceTimersByTime(contactOffset + elapsed - (Date.now() - beganAt)),
            );
            return request({ name, point, elapsed });
          }

          try {
            await React.act(async () =>
              fabric.renderer.render(
                <Fixture {...{ scenario, rootChange, submenuChange, click, itemUp, capture }} />,
                surface,
                null,
                true,
              ),
            );
            await request({ name: "settle" });
            expect(frame("pointer-trigger")).toEqual([80, 50, 200, 100]);
            const origin = find("pointer-trigger")!.tag;
            const down = await motion("down", scenario.start, 0);
            expect(down.hit).toBe(origin);
            expect(down.input).toMatchObject({ action: 0, source: 8194, tool: 3, buttons: 2 });
            const opening = down.events.find(
              ({ tag, type }) => tag === origin && type === "topPointerDown",
            )?.payload;
            expect(opening).toMatchObject({
              pointerType: "mouse",
              button: 2,
              buttons: 2,
              clientX: scenario.start[0],
              clientY: scenario.start[1],
            });
            expect(rootChange.mock.calls).toHaveLength(1);
            expect(rootChange.mock.calls[0]).toMatchObject([true, { reason: "trigger-press" }]);
            expect(rootChange.mock.calls[0][1].event).toBe(captured[0]);
            expect(captured[0]).toEqual(opening);

            await request({ name: "settle" });
            await React.act(async () => jest.advanceTimersByTime(32));
            await request({ name: "settle" });
            const [x, y] = scenario.start;
            const expectedRoot = [
              x + (scenario.nested ? 2 : (scenario.align ?? 0)),
              y - 5,
              120,
              64,
            ];
            expect(frame("root-positioner")).toEqual(expectedRoot);
            expect(frame("root-popup")).toEqual(expectedRoot);

            const releaseId = scenario.release ?? "action";
            const itemId = scenario.nested ? "deep-action" : "action";
            if (scenario.nested === "open") {
              const submenuPoint = center("submenu-trigger");
              const hover = await motion("move", submenuPoint, 40);
              expect(hover.hit).toBe(find("submenu-trigger")!.tag);
              await React.act(async () => jest.advanceTimersByTime(32));
              await request({ name: "settle" });
              const [anchorX, anchorY, anchorWidth] = frame("submenu-trigger");
              expect(frame("submenu-positioner")).toEqual([anchorX + anchorWidth, anchorY, 96, 36]);
              expect(frame("submenu-popup")).toEqual(frame("submenu-positioner"));
            }

            let point: Point = [x + 4, y + 4];
            if (releaseId === "outside" || releaseId === "deep-action") point = center(releaseId);
            if (releaseId === "root-popup") point = [x + 4, y + 45];
            if (scenario.shift) point = [x + scenario.shift[0], y + scenario.shift[1]];
            const elapsed = scenario.elapsed ?? 100;
            if (point[0] !== x || point[1] !== y) {
              const move = await motion("move", point, 80);
              expect(move.input).toMatchObject({
                action: 2,
                source: 8194,
                tool: 3,
                buttons: 2,
                downTime: down.input!.downTime,
              });
              expect(move.events).toContainEqual({
                tag: move.hit,
                type: "topPointerMove",
                payload: expect.objectContaining({ pointerId: opening?.pointerId, buttons: 2 }),
              });
            }
            if (scenario.returnToStart) {
              point = scenario.start;
              await motion("move", point, 90);
            }
            const releaseTag = find(releaseId)!.tag;
            const itemTag = find(itemId)?.tag;
            const release = await motion(scenario.cancel ? "cancel" : "up", point, elapsed);
            expect(release.input).toMatchObject({
              action: scenario.cancel ? 3 : 1,
              source: 8194,
              tool: 3,
              buttons: 0,
              downTime: down.input!.downTime,
            });
            expect(release.input!.eventTime - down.input!.eventTime).toBe(elapsed);
            if (releaseId === "outside") {
              expect(release.hit).not.toBe(releaseTag);
              expect(release.nodes.get(release.hit)?.props).toMatchObject({
                accessible: false,
                importantForAccessibility: "no-hide-descendants",
              });
            } else if (releaseId === "root-popup") {
              expect(release.hitPath).toContain(releaseTag);
              expect(release.hitPath).not.toContain(itemTag);
            } else {
              expect(release.hit).toBe(releaseTag);
            }
            const stockUp = release.events.find(
              ({ tag, type }) => tag === release.hit && type === "topPointerUp",
            )?.payload;
            const releaseEvent = scenario.cancel ? undefined : captured.at(-1);
            if (scenario.cancel) expect(stockUp).toBeUndefined();
            else
              expect(stockUp).toMatchObject({
                target: release.hit,
                pointerId: opening?.pointerId,
                pointerType: "mouse",
                button: 2,
                buttons: 0,
                clientX: point[0],
                clientY: point[1],
              });
            const activate = Boolean(macPolicy && scenario.moved);
            if (["action", "child", "deep-action"].includes(releaseId) && !scenario.cancel) {
              expect(itemUp).toHaveBeenCalledTimes(1);
              expect(releaseEvent).toEqual(stockUp);
              expect(itemUp.mock.calls[0][0].nativeEvent).toBe(releaseEvent);
              expect(upOwners).toEqual([[releaseTag, itemTag]]);
            }

            if (scenario.followWithBareContact) {
              const barePoint: Point = [x + 4, y + 45];
              const itemPoint: Point = [x + 8, y + 8];
              const popupTag = find("root-popup")!.tag;
              contactOffset = elapsed + 100;
              const secondDown = await motion("down", barePoint, 0);
              expect(secondDown.hitPath).toContain(popupTag);
              expect(secondDown.hitPath).not.toContain(itemTag);
              expect(secondDown.events).toContainEqual({
                tag: secondDown.hit,
                type: "topPointerDown",
                payload: expect.objectContaining({ pointerId: opening?.pointerId, button: 2 }),
              });
              await motion("move", itemPoint, 80);
              const secondUp = await motion("up", itemPoint, 100);
              expect(secondUp.hit).toBe(itemTag);
              expect(secondUp.input!.downTime).toBe(secondDown.input!.downTime);
              expect(secondUp.input!.downTime).toBeGreaterThan(down.input!.downTime);
              expect(upOwners.at(-1)).toEqual([itemTag, itemTag]);
            }

            await React.act(async () => jest.advanceTimersByTime(501));
            await request({ name: "settle" });
            const closes = activate || scenario.id === "outside-500";
            expect(click).toHaveBeenCalledTimes(Number(activate));
            if (activate) {
              expect(click.mock.calls[0][0].nativeEvent).toBe(releaseEvent);
              expect(clickOwners).toEqual([itemTag]);
            }
            expect(rootChange.mock.calls).toHaveLength(closes ? 2 : 1);
            expect(Boolean(find("root-popup"))).toBe(!closes);
            if (closes) {
              expect(rootChange.mock.lastCall).toMatchObject([
                false,
                { reason: activate ? "item-press" : "cancel-open" },
              ]);
              expect(rootChange.mock.lastCall?.[1].event).toBe(releaseEvent);
            }
            if (scenario.nested === "open") {
              expect(Boolean(find("submenu-popup"))).toBe(!activate);
              if (activate) {
                expect(submenuChange.mock.lastCall).toMatchObject([
                  false,
                  { reason: "item-press" },
                ]);
                expect(submenuChange.mock.lastCall?.[1].event).toBe(releaseEvent);
              }
            } else {
              expect(submenuChange).not.toHaveBeenCalled();
              expect(find("submenu-popup")).toBeUndefined();
            }
          } finally {
            write(`${scenario.id}-${step}-send`, { action: { name: "done" } });
            write(`${scenario.id}-summary`, {
              title: scenario.title,
              macPolicy,
              trace,
              root: rootChange.mock.calls.map(([open, { reason, event }]) => ({
                open,
                reason,
                event,
              })),
              submenu: submenuChange.mock.calls.map(([open, { reason, event }]) => ({
                open,
                reason,
                event,
              })),
              itemClicks: click.mock.calls.map(([event]) => event.nativeEvent),
              itemUps: itemUp.mock.calls.map(([event]) => event.nativeEvent),
              clickOwners,
              upOwners,
              mounted: {
                root: Boolean(find("root-popup")),
                submenu: Boolean(find("submenu-popup")),
              },
            });
          }
        },
        150_000,
      );
    }
  });
});
