import * as React from "react";
import type { Menu as MenuTypes } from "@rnbase-ui/react/menu";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

type Rect = [number, number, number, number];
type Point = [number, number];
type Action = {
  name: "settle" | "down" | "up" | "pan" | "wheel" | "reset-scroll";
  point?: Point;
  touch?: boolean;
};
type NativeEvent = { tag: number; type: string; payload: Record<string, unknown> };
type Reading = {
  bounds: Record<number, Rect>;
  pageTag: number;
  pageClass: string;
  pageHeight: number;
  pageContentHeight: number;
  pageOffsetBefore: number;
  pageOffset: number;
  hitAncestors: number[];
  events: NativeEvent[];
  input?: {
    source: number;
    tool: number;
    action: number;
    downTime: number;
    verticalWheel?: number;
  };
};

const exchange = process.env.RNBASE_MENU_PAGE_SCROLL_EXCHANGE!;
const surface = 1;
const mouse = { source: 0x2002, tool: 3 };
const finger = { source: 0x1002, tool: 1 };
let bounds: Reading["bounds"] = {};
const fabric = createPopupWindowHarness({
  getBoundingClientRect: (node) => bounds[node.tag] ?? [0, 0, 0, 0],
});
const { ScrollView, View } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");

const scenarios = [
  {
    id: "menu-page-scroll-touch-contained",
    touch: true,
    modal: true,
    detached: false,
    locked: false,
  },
  {
    id: "menu-page-scroll-mouse-contained",
    touch: false,
    modal: true,
    detached: false,
    locked: false,
  },
  {
    id: "menu-page-scroll-touch-detached",
    touch: true,
    modal: true,
    detached: true,
    locked: false,
  },
  {
    id: "menu-page-scroll-mouse-detached",
    touch: false,
    modal: true,
    detached: true,
    locked: false,
  },
  { id: "menu-page-scroll-nonmodal", touch: false, modal: false, detached: false, locked: false },
  {
    id: "menu-page-scroll-disabled-control",
    touch: false,
    modal: false,
    detached: false,
    locked: true,
  },
];

function Fixture({
  scenario,
  onOpenChange,
  actionsRef,
}: {
  scenario: (typeof scenarios)[number];
  onOpenChange: NonNullable<React.ComponentProps<typeof Menu.Root>["onOpenChange"]>;
  actionsRef: React.RefObject<MenuTypes.Root.Actions | null>;
}) {
  const handle = React.useMemo(() => Menu.createHandle(), []);
  const trigger = (
    <Menu.Trigger testID="menu-page-trigger" handle={scenario.detached ? handle : undefined}>
      Toggle
    </Menu.Trigger>
  );
  return (
    <View testID="surface">
      <PortalHost>
        <ScrollView testID="page" scrollEnabled={!scenario.locked} scrollsChildToFocus={false}>
          <View>
            <Menu.Root
              actionsRef={actionsRef}
              modal={scenario.modal}
              handle={scenario.detached ? handle : undefined}
              onOpenChange={onOpenChange}
            >
              {!scenario.detached && trigger}
              <Menu.Portal>
                <Menu.Positioner testID="menu-page-positioner" style={{ width: 160 }}>
                  <Menu.Popup testID="menu-page-popup">
                    <Menu.Item>Item one</Menu.Item>
                    <Menu.Item>Item two</Menu.Item>
                    <Menu.Item disabled>Item three</Menu.Item>
                    <Menu.SubmenuRoot>
                      <Menu.SubmenuTrigger>Item four</Menu.SubmenuTrigger>
                      <Menu.Portal>
                        <Menu.Positioner>
                          <Menu.Popup>
                            <Menu.Item>Submenu item</Menu.Item>
                          </Menu.Popup>
                        </Menu.Positioner>
                      </Menu.Portal>
                    </Menu.SubmenuRoot>
                    <Menu.Item>Item five</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
            {scenario.detached && trigger}
            <View testID="menu-page-sibling" collapsable={false} />
          </View>
        </ScrollView>
      </PortalHost>
    </View>
  );
}

const find = (id: string) => fabric.find(surface, id);
const isOpen = () => find("menu-page-trigger")?.props?.accessibilityState?.expanded === true;

function write(name: string, value: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read(name: string, timeout = 120_000): Promise<Reading> {
  const file = join(exchange, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(file) && Date.now() < deadline) await wait(8);
  if (!existsSync(file)) throw new Error("Timed out waiting for " + file);
  return JSON.parse(readFileSync(file, "utf8"));
}

beforeAll(async () => {
  write("scenarios", { ids: scenarios.map(({ id }) => id) });
  await read("android-ready", 300_000);
}, 310_000);
beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] });
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  bounds = {};
  jest.useRealTimers();
});

it.each(scenarios)(
  "$id preserves the measured native scroll routes",
  async (scenario) => {
    const callbacks: { open: boolean; reason: string }[] = [];
    const traces: unknown[] = [];
    const actionsRef = React.createRef<MenuTypes.Root.Actions>();
    let step = 0;
    const id = scenario.id;
    const tag = (testID: string) => find(testID)!.tag;
    const center = (testID: string): Point => {
      const [left, top, width, height] = bounds[tag(testID)]!;
      return [left + width / 2, top + height / 2];
    };
    async function request(label: string, action: Action) {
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
        "scrollEnabled",
        "scrollsChildToFocus",
      ]);
      function removeRoles(node: typeof tree) {
        // The archive of stock React view classes lacks role string resources.
        delete node.props.role;
        delete node.props.accessibilityRole;
        node.children.forEach(removeRoles);
      }
      removeRoles(tree);
      const prefix = `${id}-${step++}`;
      const page = tag("page");
      write(prefix + "-send", { action, tree, page, commands: takePopupFocusCommands(fabric) });
      const reading = await read(prefix + "-receive");
      bounds = reading.bounds;
      const backdrop = [...nodes.values()].find(
        (node) =>
          reading.hitAncestors.includes(node.tag) &&
          (node.props as { accessible?: boolean } | null)?.accessible === false &&
          (node.props as { importantForAccessibility?: string } | null)
            ?.importantForAccessibility === "no-hide-descendants",
      );
      for (const { tag: target, type, payload } of reading.events) {
        const node = nodes.get(target);
        if (node) await fabric.dispatchNode(node, type, payload);
      }
      traces.push({
        label,
        action,
        reading,
        open: isOpen(),
        callbacks: callbacks.slice(),
        backdrop: backdrop?.tag,
        targets: {
          trigger: find("menu-page-trigger")?.tag,
          sibling: find("menu-page-sibling")?.tag,
          positioner: find("menu-page-positioner")?.tag,
          popup: find("menu-page-popup")?.tag,
        },
      });
      expect(reading.pageClass).toBe("ReactScrollView");
      expect(reading.pageTag).toBe(page);
      expect([reading.pageHeight, reading.pageContentHeight]).toEqual([600, 1440]);
      if (action.name === "wheel" || action.name === "pan") {
        expect(reading.pageOffsetBefore).toBe(0);
        expect(reading.input).toEqual(
          expect.objectContaining(
            action.name === "wheel"
              ? { ...mouse, action: 8, verticalWheel: -1 }
              : { ...finger, action: 0 },
          ),
        );
      }
      return { ...reading, backdrop: backdrop?.tag };
    }

    async function settle(label: string) {
      for (let i = 0; i < 3; i++) {
        await React.act(async () => jest.advanceTimersByTimeAsync(17));
        await request(label, { name: "settle" });
      }
    }

    async function tap(label: string, point: Point, touch: boolean) {
      const down = await request(label + " down", { name: "down", point, touch });
      const up = await request(label + " up", { name: "up", point, touch });
      expect(down.input).toEqual(
        expect.objectContaining({ ...(touch ? finger : mouse), action: 0 }),
      );
      expect(up.input).toEqual(
        expect.objectContaining({
          source: down.input!.source,
          downTime: down.input!.downTime,
          action: 1,
        }),
      );
      expect(down.events).toContainEqual(
        expect.objectContaining({
          type: "topPointerDown",
          tag: down.hitAncestors[0],
          payload: expect.objectContaining({ pointerType: touch ? "touch" : "mouse" }),
        }),
      );
      return down;
    }

    try {
      await React.act(async () =>
        fabric.renderer.render(
          <Fixture
            scenario={scenario}
            actionsRef={actionsRef}
            onOpenChange={(open, details) => callbacks.push({ open, reason: details.reason })}
          />,
          surface,
          null,
          true,
        ),
      );
      await settle("closed");
      const trigger = center("menu-page-trigger");
      const sibling = center("menu-page-sibling");
      const opening = await tap("open", trigger, scenario.touch);
      expect(opening.hitAncestors).toContain(tag("menu-page-trigger"));
      await settle("open");
      expect(isOpen()).toBe(true);
      expect(callbacks).toEqual([{ open: true, reason: "trigger-press" }]);
      expect(bounds[tag("menu-page-positioner")]?.[2]).toBe(160);
      expect(bounds[tag("menu-page-popup")]).toBeDefined();

      const triggerWheel = await request("wheel through cutout", { name: "wheel", point: trigger });
      expect(triggerWheel.hitAncestors).toContain(tag("menu-page-trigger"));
      await request("reset after cutout wheel", { name: "reset-scroll" });
      const cutoutPan = await request("pan through cutout", { name: "pan", point: trigger });
      expect(cutoutPan.hitAncestors).toContain(tag("menu-page-trigger"));
      await settle("after cutout pan");
      expect(isOpen()).toBe(true);
      await request("reset after cutout pan", { name: "reset-scroll" });

      const siblingWheel = await request("wheel outside", { name: "wheel", point: sibling });
      expect(isOpen()).toBe(true);
      await request("reset after outside wheel", { name: "reset-scroll" });
      const siblingPan = await request("pan outside", { name: "pan", point: sibling });
      await settle("after outside pan");
      expect(isOpen()).toBe(!scenario.modal);
      if (!scenario.modal) await React.act(async () => actionsRef.current!.close());
      await settle("dismissed");
      expect(isOpen()).toBe(false);
      expect(callbacks).toEqual([
        { open: true, reason: "trigger-press" },
        { open: false, reason: scenario.modal ? "outside-press" : "imperative-action" },
      ]);
      await request("reset after dismissal", { name: "reset-scroll" });
      const closedWheel = await request("wheel after dismissal", { name: "wheel", point: sibling });
      expect(closedWheel.hitAncestors).toContain(tag("menu-page-sibling"));
      await request("reset after closed wheel", { name: "reset-scroll" });
      const closedPan = await request("pan after dismissal", { name: "pan", point: sibling });
      expect(closedPan.hitAncestors).toContain(tag("menu-page-sibling"));

      for (const report of [siblingWheel, siblingPan]) {
        if (scenario.modal) expect(report.backdrop).toBeDefined();
        else expect(report.hitAncestors).toContain(tag("menu-page-sibling"));
      }
      for (const report of [triggerWheel, siblingWheel, closedWheel]) {
        if (scenario.locked) {
          expect(report.pageOffset).toBe(0);
        } else {
          expect(report.pageOffset).toBeGreaterThan(0);
          expect(report.events).toContainEqual(
            expect.objectContaining({ tag: report.pageTag, type: "topScroll" }),
          );
        }
      }
      for (const [report, blocked] of [
        [cutoutPan, scenario.locked],
        [siblingPan, scenario.modal || scenario.locked],
        [closedPan, scenario.locked],
      ] as const) {
        if (blocked) {
          expect(report.pageOffset).toBe(0);
        } else {
          expect(report.pageOffset).toBeGreaterThan(0);
          expect(report.events).toContainEqual(
            expect.objectContaining({ tag: report.pageTag, type: "topScrollBeginDrag" }),
          );
          expect(report.events).toContainEqual(expect.objectContaining({ type: "topTouchCancel" }));
        }
      }
    } finally {
      write(id + "-summary", { scenario, callbacks, traces });
      write(`${id}-${step}-send`, { action: { name: "done" } });
    }
  },
  360_000,
);
