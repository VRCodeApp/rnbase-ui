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
type StockEvent = { type: string; tag: number; payload: Record<string, unknown> };
type Reading = {
  bounds: Record<number, Rect>;
  identities: Record<number, { shown: boolean }>;
  hit: number;
  hitAncestors: number[];
  input?: {
    action: number;
    downTime: number;
    eventTime: number;
    source: number;
    tool: number;
    buttons: number;
  };
  events: StockEvent[];
};
type Action =
  | { name: "settle" }
  | { name: "hover" | "down" | "move" | "up"; point: Point; elapsed?: number; touch?: boolean };
type Delivery = {
  type: string;
  tag: number;
  dialogBefore: boolean;
  dialogAfter: boolean;
  menuBefore: boolean;
  menuAfter: boolean;
};
type WindowStep = {
  label: string;
  action: Action;
  receipt: Reading;
  tags: Record<string, number>;
  commands: ReturnType<typeof takePopupFocusCommands>;
  delivered: Delivery[];
  beforeCompatibility?: {
    dialog: Rect;
    backdrop: Rect;
    menuItemAttached: boolean;
    menuItemShown: boolean | null;
    dialogShown: boolean;
    clickTargetAttached: boolean;
  };
  menu: boolean;
  dialog: boolean;
};
type Change = { open: boolean; reason: string; event: unknown };
type Scenario = {
  id: string;
  title: string;
  elapsed: number;
  keepMounted: boolean;
  opensDialog: boolean;
};
const scenarios: Scenario[] = [
  {
    id: "3423",
    title: "keeps the dialog open after a press-drag-release activation",
    elapsed: 200,
    keepMounted: true,
    opensDialog: true,
  },
  {
    id: "early",
    title: "leaves the menu open when the same item receives the release at 199 ms",
    elapsed: 199,
    keepMounted: true,
    opensDialog: true,
  },
  {
    id: "ordinary",
    title: "activates the ordinary menu once through the same mounted pointer path",
    elapsed: 200,
    keepMounted: true,
    opensDialog: false,
  },
  {
    id: "unmounted",
    title: "preserves the window click path captured before the item unmounts",
    elapsed: 200,
    keepMounted: false,
    opensDialog: true,
  },
];

const cutoff = 200;
const exchange = process.env.RNBASE_MENU_HELD_DIALOG_EXCHANGE!;
let bounds: Reading["bounds"] = {};
const fabric = createPopupWindowHarness({
  getBoundingClientRect: (node) => bounds[node.tag] ?? [0, 0, 0, 0],
});
const { View, findNodeHandle } = require("react-native") as typeof import("react-native");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
type OnItem = NonNullable<React.ComponentProps<typeof Menu.Item>["onClick"]>;
type OnMenu = NonNullable<React.ComponentProps<typeof Menu.Root>["onOpenChange"]>;
type OnDialog = NonNullable<React.ComponentProps<typeof Dialog.Root>["onOpenChange"]>;
type Capture = NonNullable<React.ComponentProps<typeof View>["onClickCapture"]>;

function Fixture({
  scenario,
  onMenu,
  onDialog,
  onItem,
  onCapture,
}: {
  scenario: Scenario;
  onMenu: OnMenu;
  onDialog: OnDialog;
  onItem: OnItem;
  onCapture: Capture;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <View
      testID="surface"
      onClickCapture={onCapture}
      onPointerDownCapture={onCapture}
      onPointerUpCapture={onCapture}
    >
      <PortalHost testID="host">
        <Menu.Root onOpenChange={onMenu}>
          <Menu.Trigger
            testID="menu-trigger"
            style={{ position: "absolute", left: 64, top: 84, width: 144, height: 42 }}
          >
            Open menu
          </Menu.Trigger>
          <Menu.Portal keepMounted={scenario.keepMounted}>
            <Menu.Positioner testID="menu-positioner" style={{ width: 144, height: 36 }}>
              <Menu.Popup testID="menu-popup" style={{ height: 36 }}>
                <Menu.Item
                  testID="menu-action"
                  style={{ height: 36 }}
                  onClick={(event) => {
                    onItem(event);
                    if (scenario.opensDialog) setOpen(true);
                  }}
                >
                  Open dialog
                </Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
        <Dialog.Root
          open={open}
          onOpenChange={(nextOpen, details) => {
            onDialog(nextOpen, details);
            setOpen(nextOpen);
          }}
        >
          <Dialog.Portal>
            <Dialog.Backdrop testID="dialog-backdrop" />
            <Dialog.Popup
              testID="dialog-popup"
              style={{ position: "absolute", left: 110, top: 260, width: 160, height: 96 }}
            >
              Dialog
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </PortalHost>
    </View>
  );
}

const surface = 1;
const find = (name: string) => fabric.find(surface, name);
const menuOpen = () => find("menu-trigger")?.props?.accessibilityState?.expanded === true;
const dialogMounted = () => !!find("dialog-popup");
const id = (scene: string) => `menu-held-dialog-${scene}`;
function center(name: string): Point {
  const [x, y, width, height] = bounds[find(name)!.tag];
  expect(width).toBeGreaterThan(0);
  expect(height).toBeGreaterThan(0);
  return [x + width / 2, y + height / 2];
}

function write(name: string, value: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read(name: string): Promise<Reading> {
  const file = join(exchange, name + ".json");
  for (let attempt = 0; attempt < 12_000; attempt += 1) {
    if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
    await wait(10);
  }
  throw new Error(`Android did not send ${name}`);
}

function omitRoleResources(tree: ReturnType<typeof projectPopupWindow>) {
  delete tree.props.role;
  delete tree.props.accessibilityRole;
  tree.children.forEach(omitRoleResources);
}

beforeAll(async () => {
  write("scenarios", { ids: scenarios.map((scenario) => id(scenario.id)) });
  await read("android-ready");
}, 150_000);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  bounds = {};
  jest.useRealTimers();
});

describe("<Menu.Root /> › opening a dialog from an item", () => {
  for (const scenario of scenarios) {
    it(
      scenario.title,
      async () => {
        jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
        const menuChanges: Change[] = [];
        const dialogChanges: Change[] = [];
        const item: {
          target: number | undefined;
          currentTarget: number | undefined;
          event: unknown;
        }[] = [];
        const captured: {
          type: string | undefined;
          target: number | undefined;
          dialog: boolean;
          event: unknown;
        }[] = [];
        const onMenu: OnMenu = (open, { reason, event }) => {
          menuChanges.push({ open, reason, event });
        };
        const onDialog: OnDialog = (open, { reason, event }) => {
          dialogChanges.push({ open, reason, event });
        };
        const onItem: OnItem = (event) => {
          item.push({
            target: findNodeHandle(event.target as never),
            currentTarget: findNodeHandle(event.currentTarget as never),
            event: event.nativeEvent,
          });
        };
        const onCapture: Capture = (event) => {
          captured.push({
            type: event.type,
            target: findNodeHandle(event.target as never),
            dialog: dialogMounted(),
            event: event.nativeEvent,
          });
        };
        let step = 0;
        const trace: unknown[] = [];

        async function request(label: string, action: Action): Promise<WindowStep> {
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
          omitRoleResources(tree);
          const prefix = `${id(scenario.id)}-${step++}`;
          const commands = takePopupFocusCommands(fabric);
          write(prefix + "-send", { action, tree, commands });
          const receipt = await read(prefix + "-receive");
          bounds = receipt.bounds;
          const tags = Object.fromEntries(
            [...nodes].flatMap(([tag, host]) =>
              host.props?.testID ? [[host.props.testID, tag]] : [],
            ),
          );
          const delivered: Delivery[] = [];
          let beforeCompatibility: WindowStep["beforeCompatibility"];
          for (const { tag, type, payload } of receipt.events) {
            const node = nodes.get(tag);
            if (!node) continue;
            const dialogBefore = dialogMounted();
            const menuBefore = menuOpen();
            if (
              label === "held up and compatibility click" &&
              type === "topClick" &&
              dialogBefore &&
              !beforeCompatibility
            ) {
              // Mount the new Dialog in the window before handing Fabric the click already emitted by RN.
              const mounted = await request("mount before compatibility delivery", {
                name: "settle",
              });
              beforeCompatibility = {
                dialog: mounted.receipt.bounds[mounted.tags["dialog-popup"]],
                backdrop: mounted.receipt.bounds[mounted.tags["dialog-backdrop"]],
                menuItemAttached: !!mounted.receipt.bounds[tags["menu-action"]],
                menuItemShown: mounted.receipt.identities[tags["menu-action"]]?.shown ?? null,
                dialogShown: mounted.receipt.identities[mounted.tags["dialog-popup"]].shown,
                clickTargetAttached: !!mounted.receipt.bounds[tag],
              };
            }
            await fabric.dispatchNode(node, type, payload);
            delivered.push({
              type,
              tag,
              dialogBefore,
              dialogAfter: dialogMounted(),
              menuBefore,
              menuAfter: menuOpen(),
            });
          }
          const result = {
            label,
            action,
            receipt,
            tags,
            commands,
            delivered,
            beforeCompatibility,
            menu: menuOpen(),
            dialog: dialogMounted(),
          };
          trace.push(result);
          return result;
        }

        try {
          await React.act(async () =>
            fabric.renderer.render(
              <Fixture {...{ scenario, onMenu, onDialog, onItem, onCapture }} />,
              surface,
              null,
              true,
            ),
          );
          await request("closed measurement", { name: "settle" });
          const origin = center("menu-trigger");
          await request("initial hover", { name: "hover", point: origin });
          const trigger = find("menu-trigger")!.tag;
          const down = await request("held down", { name: "down", point: origin });
          await request("first menu layout", { name: "settle" });
          await React.act(async () => jest.advanceTimersByTime(160));
          await request("positioned menu", { name: "settle" });
          const destination = center("menu-action");
          const itemTag = find("menu-action")!.tag;
          const move = await request("held move", {
            name: "move",
            point: destination,
            elapsed: 160,
          });
          await React.act(async () => jest.advanceTimersByTime(scenario.elapsed - 160));
          const up = await request("held up and compatibility click", {
            name: "up",
            point: destination,
            elapsed: scenario.elapsed,
          });
          await React.act(async () => jest.advanceTimersByTime(32));
          const settled = await request("after held release", { name: "settle" });

          const releases = up.receipt.events;
          const release = releases.find(
            (event) => event.type === "topPointerUp" && event.tag === itemTag,
          )!;
          const compat = releases.find(
            (event) => event.type === "topClick" && event.payload.pointerType === "mouse",
          )!;
          const touchEnd = releases.find((event) => event.type === "topTouchEnd")!;
          const common = up.receipt.hitAncestors.find((ancestor) =>
            down.receipt.hitAncestors.includes(ancestor),
          );
          const shouldActivate = scenario.elapsed >= cutoff;
          expect(down.receipt.hit).toBe(trigger);
          expect(down.menu).toBe(true);
          expect(move.receipt.hit).toBe(itemTag);
          expect(up.receipt.hit).toBe(itemTag);
          expect([
            down.receipt.input!.action,
            move.receipt.input!.action,
            up.receipt.input!.action,
          ]).toEqual([0, 2, 1]);
          expect([
            down.receipt.input!.buttons,
            move.receipt.input!.buttons,
            up.receipt.input!.buttons,
          ]).toEqual([1, 1, 0]);
          for (const packet of [down, move, up])
            expect(packet.receipt.input).toMatchObject({
              source: 8194,
              tool: 3,
              downTime: down.receipt.input!.downTime,
            });
          expect(up.receipt.input!.eventTime - down.receipt.input!.eventTime).toBe(
            scenario.elapsed,
          );
          expect(move.receipt.events).toContainEqual({
            type: "topPointerMove",
            tag: itemTag,
            payload: expect.objectContaining({
              pointerType: "mouse",
              button: -1,
              buttons: 1,
              pointerId: release.payload.pointerId,
            }),
          });
          expect(touchEnd.tag).toBe(trigger);
          expect(release.payload).toMatchObject({
            target: itemTag,
            pointerType: "mouse",
            button: 0,
            buttons: 0,
          });
          expect(compat.tag).toBe(common);
          expect(compat.tag).not.toBe(trigger);
          expect(compat.tag).not.toBe(itemTag);
          expect(compat.payload).toMatchObject({
            target: common,
            pointerId: release.payload.pointerId,
            button: 0,
            buttons: 0,
            timeStamp: release.payload.timeStamp,
          });
          expect(releases.indexOf(touchEnd)).toBeLessThan(releases.indexOf(release));
          expect(releases.indexOf(release)).toBeLessThan(releases.indexOf(compat));
          expect(item).toHaveLength(Number(shouldActivate));
          expect(menuChanges.map(({ open, reason }) => [open, reason])).toEqual([
            [true, "trigger-press"],
            ...(shouldActivate ? [[false, "item-press"]] : []),
          ]);
          expect(settled.menu).toBe(!shouldActivate);
          if (shouldActivate) {
            expect(item[0]).toMatchObject({ target: itemTag, currentTarget: itemTag });
            expect(item[0].event).toBe(menuChanges[1].event);
            expect(item[0].event).toBe(
              captured.find(({ type, target }) => type === "pointerup" && target === itemTag)
                ?.event,
            );
            expect(settled.tags["menu-action"]).toBe(scenario.keepMounted ? itemTag : undefined);
          }
          if (shouldActivate && scenario.opensDialog) {
            expect(up.delivered).toContainEqual({
              type: release.type,
              tag: itemTag,
              dialogBefore: false,
              dialogAfter: true,
              menuBefore: true,
              menuAfter: false,
            });
            expect(up.delivered).toContainEqual({
              type: compat.type,
              tag: common,
              dialogBefore: true,
              dialogAfter: true,
              menuBefore: false,
              menuAfter: false,
            });
            expect(dialogChanges).toEqual([]);
            expect(up.beforeCompatibility).toEqual({
              dialog: [110, 260, 160, 96],
              backdrop: [0, 0, 380, 600],
              menuItemAttached: scenario.keepMounted,
              menuItemShown: scenario.keepMounted ? false : null,
              dialogShown: true,
              clickTargetAttached: true,
            });
            const backdrop = find("dialog-backdrop")!.tag;
            expect(settled.receipt.bounds[find("dialog-popup")!.tag]).toEqual([110, 260, 160, 96]);

            const outside = await request("independent outside down", {
              name: "down",
              point: destination,
            });
            expect(outside.receipt.input!.downTime).toBeGreaterThan(up.receipt.input!.downTime);
            expect(outside.receipt.hitAncestors).toContain(backdrop);
            expect(outside.dialog).toBe(true);
            const outsideUp = await request("independent outside up", {
              name: "up",
              point: destination,
            });
            expect(outsideUp.receipt.hit).toBe(outside.receipt.hit);
            expect(outsideUp.receipt.input!.downTime).toBe(outside.receipt.input!.downTime);
            expect(dialogChanges.map(({ open, reason }) => [open, reason])).toEqual([
              [false, "outside-press"],
            ]);
            expect(dialogChanges[0].event).toEqual(
              outsideUp.receipt.events.find(
                ({ type, tag }) => type === "topTouchEnd" && tag === backdrop,
              )?.payload,
            );
            expect(dialogMounted()).toBe(false);
            const closed = await request("after outside dismissal", { name: "settle" });
            expect(closed.dialog).toBe(false);
            expect(dialogChanges).toHaveLength(1);
            if (scenario.id === "3423") {
              const fingerDown = await request("independent finger down on trigger", {
                name: "down",
                point: origin,
                touch: true,
              });
              const fingerUp = await request("independent finger up on trigger", {
                name: "up",
                point: origin,
                touch: true,
              });
              expect(fingerDown.receipt.hit).toBe(trigger);
              expect(fingerUp.receipt.hit).toBe(trigger);
              expect(fingerUp.receipt.input).toMatchObject({ source: 4098, tool: 1 });
              expect(menuChanges.map(({ open, reason }) => [open, reason])).toEqual([
                [true, "trigger-press"],
                [false, "item-press"],
                [true, "trigger-press"],
              ]);
              expect(fingerUp.menu).toBe(true);
              expect(item).toHaveLength(1);
            }
          } else {
            expect(settled.dialog).toBe(false);
            expect(dialogChanges).toEqual([]);
          }
        } finally {
          write(`${id(scenario.id)}-${step}-send`, { action: { name: "done" } });
          write(`${id(scenario.id)}-summary`, {
            title: scenario.title,
            trace,
            menuChanges,
            dialogChanges,
            item,
            captured,
          });
        }
      },
      150_000,
    );
  }
});
