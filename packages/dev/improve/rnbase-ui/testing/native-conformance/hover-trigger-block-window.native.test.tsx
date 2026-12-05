import * as React from "react";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

type Point = readonly [number, number];
type Bounds = [number, number, number, number];
type NativeEvent = { tag: number; type: string; payload: Record<string, unknown> };
type Sample = {
  hit: number;
  hitAncestors: number[];
  bounds: Record<number, Bounds>;
  focus: number;
  input?: {
    point: Point;
    action: number;
    buttons: number;
    source: number;
    tool: number;
    pointerId: number;
    downTime: number;
  };
  events: NativeEvent[];
};
type Mode = "probe" | "owners" | "skim" | "late-skim" | "late-return" | "submenu" | "menubar";
type Change = {
  owner: string;
  open: boolean;
  reason: string;
  time: number;
  trigger?: number | null;
};
type Callback = (entry: Change) => void;

let bounds: Sample["bounds"] = {};
const fabric = createPopupWindowHarness({
  getBoundingClientRect: ({ tag }) => bounds[tag] ?? [0, 0, 0, 0],
});
const { View, findNodeHandle } = require("react-native") as typeof import("react-native");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { Menubar } =
  require("@rnbase-ui/react/menubar") as typeof import("@rnbase-ui/react/menubar");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
type MenuChange = NonNullable<React.ComponentProps<typeof Menu.Root>["onOpenChange"]>;
type ProbeStore = {
  update(values: object): void;
  useState(key: "open"): boolean;
  select(key: "anchorElement"): React.ComponentRef<typeof View> | null;
};
type Polygon = (() => unknown) & { __options: { blockPointerEvents: boolean } };
const { safePolygon } = jest.requireActual<{
  safePolygon: (options: { blockPointerEvents: boolean }) => Polygon;
}>(
  "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/safePolygon.native.js",
);
const { FloatingRootStore } = jest.requireActual<{
  FloatingRootStore: new (options: object) => ProbeStore;
}>(
  "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/floating-root/FloatingRootStore.js",
);
const { useHoverTriggerInteraction } = jest.requireActual<{
  useHoverTriggerInteraction: (
    store: ProbeStore,
    options: object,
  ) => Pick<
    React.ComponentProps<typeof View>,
    "onPointerEnter" | "onPointerLeave" | "onPointerMove"
  >;
}>(
  "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/useHoverTriggerInteraction.native.js",
);

const xy = (left: number, top: number, width: number, height: number) =>
  ({ position: "absolute", left, top, width, height }) as const;
const collisionAvoidance = { side: "none", align: "none" } as const;
const baseShape = { width: 140, height: 120 };
const modes: Mode[] = ["probe", "owners", "skim", "late-skim", "late-return", "submenu", "menubar"];
const exchange = process.env.RNBASE_HOVER_TRIGGER_BLOCK_EXCHANGE!;
const yoga = process.env.RNBASE_HOVER_TRIGGER_BLOCK_YOGA!;
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const expanded = (id: string) => find(id)?.props?.accessibilityState?.expanded === true;
const wait = setTimeout;
const wallTime = Date.now;
function write(name: string, data: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(data));
  renameSync(path + ".tmp", path);
}
async function read<T>(name: string): Promise<T> {
  const path = join(exchange, name + ".json");
  const deadline = wallTime() + 60_000;
  while (!existsSync(path)) {
    if (wallTime() >= deadline) throw new Error("Waiting for Android " + path);
    await new Promise<void>((resolve) => wait(resolve, 10));
  }
  return JSON.parse(readFileSync(path, "utf8")) as T;
}
const keys = [
  "display",
  "position",
  "flexDirection",
  "flexWrap",
  "alignItems",
  "left",
  "top",
  "right",
  "bottom",
  "width",
  "height",
  "flex",
  "flexShrink",
] as const;
type Projection = ReturnType<typeof projectPopupWindow>;
function layout(tree: Projection) {
  const rows: string[] = [];
  function add(node: Projection, parent: number) {
    const styles = keys.flatMap((key) => {
      const value = node.props[key];
      if (value == null) return [];
      if (typeof value !== "number" && typeof value !== "string") {
        throw new Error("Unsupported Yoga value for " + key);
      }
      return [[key, value]];
    });
    rows.push([node.tag, parent, styles.length, ...styles.flat()].join(" "));
    for (const child of node.children) add(child, node.tag);
  }
  add(tree, 0);
  const result = execFileSync(yoga, {
    encoding: "utf8",
    input: ["380 600 " + rows.length, ...rows].join("\n"),
  });
  return Object.fromEntries(
    result
      .trim()
      .split("\n")
      .map((row) => {
        const [tag, ...frame] = row.split(" ").map(Number);
        return [tag, frame];
      }),
  );
}

function Popup({
  id,
  child,
  side = "bottom",
}: {
  id: string;
  child?: React.ReactNode;
  side?: "bottom" | "right";
}) {
  return (
    <Menu.Portal>
      <Menu.Positioner
        style={side === "bottom" ? baseShape : { width: 110, height: 80 }}
        side={side}
        align="start"
        sideOffset={20}
        disableAnchorTracking
        collisionAvoidance={collisionAvoidance}
        testID={id + "-positioner"}
      >
        <Menu.Popup
          finalFocus={false}
          testID={id + "-popup"}
          style={side === "bottom" ? baseShape : { width: 110, height: 80 }}
        >
          {child ?? <Menu.Item testID={id + "-item"} style={{ height: 40 }} />}
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  );
}

function Probe({
  block,
  report,
  observe,
}: {
  block: boolean;
  report: Callback;
  observe: (polygon: Polygon, anchor: number | null) => void;
}) {
  const trigger = React.useRef<React.ComponentRef<typeof View>>(null);
  const [store] = React.useState(() => {
    const root = new FloatingRootStore({
      open: false,
      anchorElement: null,
      positionerElement: null,
      onOpenChange(open: boolean, details: { reason: string }) {
        root.update({ open });
        report({ owner: "probe", open, reason: details.reason, time: time });
      },
    });
    return root;
  });
  const handleClose = React.useMemo(() => {
    const polygon = safePolygon({ blockPointerEvents: block });
    return Object.assign(jest.fn(polygon), { __options: polygon.__options });
  }, [block]);
  const props = useHoverTriggerInteraction(store, {
    triggerElementRef: trigger,
    handleClose,
    delay: { close: 80 },
  });
  const open = store.useState("open");
  const attachTrigger = React.useCallback(
    (node: React.ComponentRef<typeof View> | null) => {
      trigger.current = node;
      store.update({ anchorElement: node });
    },
    [store],
  );
  const attachPopup = React.useCallback(
    (node: React.ComponentRef<typeof View> | null) => {
      store.update({ positionerElement: node });
    },
    [store],
  );
  React.useLayoutEffect(() => {
    observe(handleClose, findNodeHandle(store.select("anchorElement")) ?? null);
  });
  return (
    <>
      <View {...props} ref={attachTrigger} testID="probe" style={xy(40, 55, 100, 40)} />
      {open && <View ref={attachPopup} testID="probe-popup" style={xy(40, 115, 140, 120)} />}
    </>
  );
}

function Scene({
  mode,
  block,
  report,
  click,
  observe,
}: {
  mode: Mode;
  block: boolean;
  report: Callback;
  click: (target: number | undefined) => void;
  observe: (polygon: Polygon, anchor: number | null) => void;
}) {
  const changes =
    (owner: string): MenuChange =>
    (open, details) => {
      report({
        owner,
        open,
        reason: details.reason,
        time,
        trigger: findNodeHandle(details.trigger as React.ComponentRef<typeof View> | undefined),
      });
    };
  function trigger(id: string, left: number, delay: number) {
    return (
      <Menu.Trigger
        id={id}
        testID={id}
        openOnHover={mode !== "menubar" || undefined}
        delay={delay}
        closeDelay={80}
        aria-label={id}
        style={xy(left, 55, 100, 40)}
      />
    );
  }
  return (
    <View testID="surface">
      <PortalHost style={{ flex: 1 }}>
        <View testID="outside" onPointerMove={() => {}} style={xy(0, 0, 380, 600)} />
        <View
          testID="independent"
          style={xy(320, 320, 60, 40)}
          onClick={(event) => click(event.nativeEvent.target)}
          onPointerMove={() => {}}
        />
        {mode === "probe" ? (
          <Probe {...{ block, report, observe }} />
        ) : mode === "menubar" ? (
          <Menubar modal={false} style={{ width: 380, height: 100 }}>
            <Menu.Root onOpenChange={changes("bar-a")}>
              {trigger("bar-a", 40, 0)}
              <Popup id="bar-a" />
            </Menu.Root>
            <Menu.Root onOpenChange={changes("bar-b")}>
              {trigger("bar-b", 190, 0)}
              <Popup id="bar-b" />
            </Menu.Root>
          </Menubar>
        ) : (
          <Menu.Root modal={false} onOpenChange={changes("menu")}>
            {trigger("a", 40, 20)}
            {mode !== "submenu" && trigger("b", 190, mode === "skim" ? 20 : 110)}
            <Popup
              id="menu"
              child={
                mode === "submenu" && (
                  <>
                    <Menu.SubmenuRoot onOpenChange={changes("sub")}>
                      <Menu.SubmenuTrigger
                        testID="sub"
                        delay={0}
                        closeDelay={80}
                        style={{ height: 40 }}
                      />
                      <Popup id="sub" side="right" />
                    </Menu.SubmenuRoot>
                    <Menu.Item testID="sibling" style={{ height: 40 }} />
                  </>
                )
              }
            />
          </Menu.Root>
        )}
      </PortalHost>
    </View>
  );
}

let time = 0;
const records: Record<string, unknown> = {};
beforeAll(() => write("scenarios", { ids: modes }));
afterAll(() => write("recording", records));

test.each(modes)(
  "%s traces the packed hover owner through stock Window input",
  async (mode) => {
    jest.useFakeTimers();
    time = 0;
    bounds = {};
    const steps: unknown[] = [];
    const changes: Change[] = [];
    const clicks: (number | undefined)[] = [];
    const probes: { polygon: Polygon; anchor: number | null }[] = [];
    const record = { steps, changes, clicks, options: [] as unknown[] };
    records[mode] = record;
    let step = 0;
    const report: Callback = (entry) => changes.push(entry);
    const click = (target: number | undefined) => clicks.push(target);
    const observe = (polygon: Polygon, anchor: number | null) => probes.push({ polygon, anchor });
    const install = (block: boolean) =>
      React.act(async () =>
        fabric.renderer.render(
          <Scene {...{ mode, block, report, click, observe }} />,
          surface,
          null,
          true,
        ),
      );
    async function tick(ms: number) {
      time += ms;
      await React.act(async () => jest.advanceTimersByTimeAsync(ms));
    }
    async function packet(
      label: string,
      action: { name: "settle" | "hover" | "down" | "up"; point?: Point } = { name: "settle" },
    ) {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(find("surface")!, nodes, [
        ...keys,
        "onLayout",
        "onPointerOver",
        "onPointerOut",
      ]);
      const prefix = mode + "-" + step++;
      write(prefix + "-send", {
        action,
        tree,
        frames: layout(tree),
        commands: takePopupFocusCommands(fabric),
      });
      const sample = await read<Sample>(prefix + "-receive");
      bounds = sample.bounds;
      for (const event of sample.events) {
        const node = nodes.get(event.tag);
        if (node) await fabric.dispatchNode(node, event.type, event.payload);
      }
      await tick(0);
      const owner = sample.hit === -1 ? undefined : nodes.get(sample.hit)?.props?.testID;
      const events = sample.events.map((event) => ({
        ...event,
        owner: nodes.get(event.tag)?.props?.testID,
      }));
      const geometry = Object.fromEntries(
        [...nodes].flatMap(([tag, node]) =>
          node.props?.testID
            ? [
                [
                  node.props.testID,
                  {
                    bounds: bounds[tag],
                    pointerEvents:
                      (node.props as { pointerEvents?: string }).pointerEvents ?? "auto",
                  },
                ],
              ]
            : [],
        ),
      );
      steps.push({
        label,
        time,
        owner,
        hit: sample.hit,
        hitAncestors: sample.hitAncestors.map((tag) => ({
          tag,
          name: nodes.get(tag)?.name,
          owner: nodes.get(tag)?.props?.testID,
        })),
        input: sample.input,
        events,
        geometry,
        focused: nodes.get(sample.focus)?.props?.testID,
        expanded: ["a", "b", "sub", "bar-a", "bar-b"].filter(expanded),
        changes: changes.slice(),
        clicks: clicks.slice(),
      });
      return { sample, owner, events };
    }
    function point(id: string): Point {
      const box = bounds[find(id)?.tag ?? -1];
      if (!box || !box[2] || !box[3]) throw new Error("Missing measured target " + id);
      return [box[0] + Math.floor(box[2] / 2), box[1] + Math.floor(box[3] / 2)];
    }
    async function hover(label: string, id: string, expected = id) {
      const location = point(id);
      const { owner, events, sample } = await packet(label, { name: "hover", point: location });
      expect(owner).toBe(expected);
      expect(sample.input).toMatchObject({
        point: location,
        source: 8194,
        tool: 3,
        pointerId: 0,
        action: 7,
        buttons: 0,
      });
      expect(events).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "topPointerMove",
            owner: expected,
            payload: expect.objectContaining({
              pointerId: 0,
              pointerType: "mouse",
              clientX: location[0],
              clientY: location[1],
            }),
          }),
        ]),
      );
    }
    async function settle() {
      await packet("mount popup and emit measured layout");
      await packet("apply measured positioning");
      await packet("verify settled native bounds");
    }
    async function press(id: string) {
      const location = point(id);
      const down = await packet("press " + id, { name: "down", point: location });
      const up = await packet("release " + id, { name: "up", point: location });
      expect([down.owner, up.owner]).toEqual([id, id]);
      expect(down.sample.input).toMatchObject({
        source: 8194,
        tool: 3,
        pointerId: 0,
        action: 0,
        buttons: 1,
      });
      expect(up.sample.input).toMatchObject({
        source: 8194,
        tool: 3,
        pointerId: 0,
        action: 1,
        buttons: 0,
        downTime: down.sample.input!.downTime,
      });
      expect(up.events).toEqual(
        expect.arrayContaining([expect.objectContaining({ type: "topClick", owner: id })]),
      );
      return up.sample.hit;
    }
    async function hoverOpen(id: string) {
      await hover("enter " + id, id);
      await tick(20);
      expect(expanded(id)).toBe(true);
      await settle();
    }

    try {
      await install(false);
      await packet("mount scene");
      if (mode === "probe") {
        await hover("open with block false", "probe");
        expect(changes.map(({ open }) => open)).toEqual([true]);
        await settle();
        const initial = probes.at(-1)!;
        expect(initial.anchor).toBe(find("probe")!.tag);
        expect(initial.polygon.__options.blockPointerEvents).toBe(false);
        record.options.push({ block: false, anchor: initial.anchor });
        for (const block of [true, false]) {
          await install(block);
          await packet("change block to " + block + " on the same mounted hook");
          expect(find("probe-popup")).toBeDefined();
          const { anchor, polygon } = probes.at(-1)!;
          expect(anchor).toBe(find("probe")!.tag);
          expect(polygon.__options.blockPointerEvents).toBe(block);
          record.options.push({ block, anchor });
          await hover("leave through the unblocked outside while block is " + block, "independent");
          expect(await press("independent")).toBe(clicks.at(-1));
          if (block) await hover("return to the probe and cancel close", "probe");
        }
        expect(probes.every(({ polygon }) => jest.mocked(polygon).mock.calls.length === 0)).toBe(
          true,
        );
        expect(clicks).toHaveLength(2);
        await tick(79);
        expect(find("probe-popup")).toBeDefined();
        await tick(1);
        expect(find("probe-popup")).toBeUndefined();
        expect(changes.map(({ open, time }) => [open, time])).toEqual([
          [true, 0],
          [false, 80],
        ]);
        expect(probes.every(({ polygon }) => jest.mocked(polygon).mock.calls.length === 0)).toBe(
          true,
        );
      } else if (mode === "owners") {
        await hoverOpen("a");
        await hover("enter inactive owner b", "b");
        expect(expanded("a")).toBe(true);
        expect(expanded("b")).toBe(false);
        await tick(80);
        expect(expanded("a")).toBe(true);
        expect(expanded("b")).toBe(false);
        await tick(30);
        expect(expanded("b")).toBe(true);
        expect(expanded("a")).toBe(false);
        await settle();
        await hover("reverse to inactive owner a", "a");
        await tick(20);
        expect(expanded("a")).toBe(true);
        await settle();
        expect(await press("independent")).toBe(clicks[0]);
        expect(clicks).toHaveLength(1);
        expect(changes.map(({ open, reason }) => [open, reason])).toEqual([
          [true, "trigger-hover"],
          [true, "trigger-hover"],
          [true, "trigger-hover"],
          [false, "outside-press"],
        ]);
      } else if (mode === "skim" || mode === "late-skim") {
        await hoverOpen("a");
        await hover("enter inactive owner b", "b");
        await tick(mode === "skim" ? 10 : 90);
        expect(expanded("a")).toBe(true);
        expect(expanded("b")).toBe(false);
        await hover("leave b before it can take over", "independent");
        if (mode === "skim") {
          await tick(69);
          expect(expanded("a")).toBe(true);
        }
        await tick(1);
        await packet("original owner's close deadline");
        expect(expanded("a")).toBe(false);
        expect(changes.map(({ open, reason }) => [open, reason])).toEqual([
          [true, "trigger-hover"],
          [false, "trigger-hover"],
        ]);
      } else if (mode === "late-return") {
        await hoverOpen("a");
        await hover("enter delayed candidate b", "b");
        await tick(90);
        expect(expanded("a")).toBe(true);
        await hover("return to a after its old deadline", "a");
        await tick(120);
        await packet("reentry cancels the pending close");
        expect(expanded("a")).toBe(true);
        expect(expanded("b")).toBe(false);
        expect(changes.map(({ open }) => open)).toEqual([true]);
        expect(await press("independent")).toBe(clicks[0]);
        expect(changes.map(({ open, reason }) => [open, reason])).toEqual([
          [true, "trigger-hover"],
          [false, "outside-press"],
        ]);
      } else if (mode === "submenu") {
        await hoverOpen("a");
        await hover("open child on hover", "sub");
        expect(expanded("sub")).toBe(true);
        await settle();
        const sibling = find("sibling")!.props as { pointerEvents?: string };
        expect(sibling.pointerEvents).toBe("none");
        const excluded = await packet("excluded sibling receives no stock move", {
          name: "hover",
          point: point("sibling"),
        });
        expect(excluded.sample.hit).not.toBe(find("sibling")!.tag);
        expect(excluded.events.some(({ owner }) => owner === "sibling")).toBe(false);
        await hover("independent outside host stays reachable during the scope", "independent");
        await hover("land on the child item", "sub-item");
        await packet("landed scope releases the sibling");
        expect((find("sibling")!.props as { pointerEvents?: string }).pointerEvents).not.toBe(
          "none",
        );
        await hover("restored sibling accepts stock pointer", "sibling");
        expect(await press("independent")).toBe(clicks[0]);
        expect(clicks).toHaveLength(1);
      } else {
        expect(await press("bar-a")).not.toBe(-1);
        expect(expanded("bar-a")).toBe(true);
        await settle();
        await hover("cross to inactive Menubar owner", "bar-b");
        expect(expanded("bar-a")).toBe(false);
        expect(expanded("bar-b")).toBe(true);
        await settle();
        await hover("reverse Menubar owner", "bar-a");
        expect(expanded("bar-b")).toBe(false);
        expect(expanded("bar-a")).toBe(true);
        expect(await press("independent")).toBe(clicks[0]);
        expect(clicks).toHaveLength(1);
      }
    } finally {
      write(mode + "-" + step + "-send", { action: { name: "done" } });
      await React.act(async () => fabric.renderer.stopSurface(surface));
      jest.useRealTimers();
    }
  },
  150_000,
);
