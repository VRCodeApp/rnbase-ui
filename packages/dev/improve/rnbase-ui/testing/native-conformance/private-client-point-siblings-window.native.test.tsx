import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import type { ClientPointStore, PointReference } from "#private-client-point-fixture";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  type PopupWindowNode,
} from "#popup-window-fabric";

type Point = [number, number];
type Rect = [number, number, number, number];
type Frame = {
  point?: Point;
  hit?: number;
  motion?: [number, number, number, number];
  density: number;
  bounds: Record<number, { bounds: Rect; visible: Rect | null; identity: number }>;
  events: { tag: number; type: string; payload: Record<string, unknown> }[];
};

const windowBounds: Rect = [0, 0, 400, 720];
const layout: Record<string, Rect> = {
  owner: [0, 0, 400, 520],
  "reference-a": [40, 80, 180, 50],
  "reference-b": [230, 80, 140, 50],
  "popup-a": [40, 145, 150, 40],
  "popup-b": [230, 145, 140, 40],
  outside: [40, 200, 240, 50],
  veto: [40, 270, 240, 40],
  nested: [40, 360, 180, 40],
  "nested-target": [40, 360, 180, 40],
  foreign: [0, 540, 400, 130],
  "foreign-target": [40, 560, 240, 60],
};
const mounted = new Map<number, Rect>();
const fabric = createPopupWindowHarness({
  getBoundingClientRect: (node) => mounted.get(node.tag) ?? windowBounds,
  measureInWindow: (node, callback) => callback(...(mounted.get(node.tag) ?? windowBounds)),
});
const { View } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { createClientPointStore, measureClientPointAnchor, useFixtureClientPoint } =
  require("#private-client-point-fixture") as typeof import("#private-client-point-fixture");

const exchange = process.env.RNBASE_CLIENT_POINT_SIBLINGS_EXCHANGE!;
const scenarios = ["line-169", "scope", "pause-and-resume", "coexistence"] as const;
const filter = new RegExp(process.env.RNBASE_CLIENT_POINT_SIBLINGS_FILTER ?? ".");
const selected = scenarios.filter((id) => filter.test(id));
const surface = 1;
const find = (id: string) => fabric.find(surface, id)!;

function put(name: string, contents: unknown) {
  const file = join(exchange, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(contents));
  renameSync(file + ".tmp", file);
}

async function read<T>(name: string) {
  const file = join(exchange, name + ".json");
  const end = Date.now() + 180_000;
  while (!existsSync(file) && Date.now() < end) await wait(10);
  if (!existsSync(file)) throw new Error(`Android did not report ${name}`);
  return JSON.parse(readFileSync(file, "utf8")) as T;
}

function project(node: ReturnType<typeof projectPopupWindow>, parent: Rect = windowBounds): object {
  const rect = layout[node.props.testID as string] ?? parent;
  return { ...node, rect, children: node.children.map((child) => project(child, rect)) };
}

function Branch({
  name,
  store,
  enabled,
}: {
  name: "a" | "b";
  store: ClientPointStore;
  enabled: boolean;
}) {
  const open = store.useState("open");
  const point = useFixtureClientPoint(store, { enabled });
  const setAnchor = React.useCallback(
    (view: React.ComponentRef<typeof View> | null) =>
      store.set("anchorElement", view as unknown as PointReference | null),
    [store],
  );
  const setPositioner = React.useCallback(
    (view: React.ComponentRef<typeof View> | null) =>
      store.set("positionerElement", view as unknown as PointReference | null),
    [store],
  );
  return (
    <>
      <View collapsable={false} testID={`reference-${name}`} ref={setAnchor} {...point.reference} />
      {open && <View collapsable={false} testID={`popup-${name}`} ref={setPositioner} />}
    </>
  );
}

jest.setTimeout(300_000);
beforeAll(async () => {
  put("scenarios", { ids: selected });
  await read("android-ready");
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  mounted.clear();
});

it.each(selected)("%s tracks only through the owning mounted PortalHost", async (id) => {
  const primary = createClientPointStore();
  const secondary = createClientPointStore();
  const trace: unknown[] = [];
  let step = 0;
  let previous = new Map<number, PopupWindowNode>();

  function render(enabled = true, show = true) {
    return React.act(async () =>
      fabric.renderer.render(
        <View testID="scene">
          <PortalHost testID="owner">
            {show && <Branch name="a" store={primary} enabled={enabled} />}
            {id === "coexistence" && <Branch name="b" store={secondary} enabled />}
            <View testID="outside" collapsable={false} />
            <View
              testID="veto"
              collapsable={false}
              onPointerMove={(event) => event.preventDefault()}
            />
            <PortalHost testID="nested">
              <View testID="nested-target" collapsable={false} />
            </PortalHost>
          </PortalHost>
          <PortalHost testID="foreign">
            <View testID="foreign-target" collapsable={false} />
          </PortalHost>
        </View>,
        surface,
        null,
        true,
      ),
    );
  }

  function setOpen(store: ClientPointStore, open: boolean) {
    return React.act(async () => store.set("open", open));
  }

  function anchor(store: ClientPointStore) {
    return new Promise<Rect | null>((resolve) =>
      measureClientPointAnchor(store.select("anchor"), (rect) =>
        resolve(rect ? [rect.x, rect.y, rect.width, rect.height] : null),
      ),
    );
  }

  async function move(
    target: string,
    point: Point,
    primaryPoint: Point | Rect | null,
    secondaryPoint?: Point,
  ) {
    const name = `${id}-${step++}`;
    const nodes = new Map<number, PopupWindowNode>();
    const tree = project(projectPopupWindow(find("scene"), nodes));
    put(name + "-send", { tree, point, measure: [...nodes.keys()] });
    const frame = await read<Frame>(name + "-receive");
    for (const [tag, info] of Object.entries(frame.bounds)) mounted.set(Number(tag), info.bounds);
    await fabric.dispatchBatch(
      frame.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag) ?? previous.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    previous = nodes;
    const a = await anchor(primary);
    const b = id === "coexistence" ? await anchor(secondary) : null;
    trace.push({
      target,
      point,
      a,
      b,
      aOpen: primary.select("open"),
      bOpen: secondary.select("open"),
      frame,
    });
    expect(frame.density).toBe(1);
    expect(frame.hit).toBe(find(target).tag);
    expect(frame.motion).toEqual([7, 8194, 3, 0]);
    expect(frame.events).toContainEqual(
      expect.objectContaining({
        tag: find(target).tag,
        type: "topPointerMove",
        payload: expect.objectContaining({
          pointerType: "mouse",
          pageX: point[0],
          pageY: point[1],
        }),
      }),
    );
    const expected = primaryPoint?.length === 2 ? [...primaryPoint, 0, 0] : primaryPoint;
    expect(a).toEqual(expected);
    if (secondaryPoint) expect(b).toEqual([...secondaryPoint, 0, 0]);
  }

  try {
    await render();
    await move("reference-a", [60, 95], [60, 95]);
    if (id === "line-169") {
      await move("reference-a", [150, 110], [150, 110]);
      await move("outside", [95, 230], [150, 110]);
      await setOpen(primary, true);
      await move("reference-a", [85, 100], [85, 100]);
      await move("outside", [48, 206], [48, 206]);
      await setOpen(primary, false);
      await move("outside", [110, 230], [48, 206]);
      await setOpen(primary, true);
      expect(await anchor(primary)).toEqual([48, 206, 0, 0]);
    } else if (id === "scope") {
      await setOpen(primary, true);
      await move("outside", [65, 220], [65, 220]);
      await move("foreign-target", [62, 574], [65, 220]);
      await move("nested-target", [60, 373], [65, 220]);
      await move("veto", [90, 283], [65, 220]);
      await render(false);
      await move("outside", [96, 225], layout["reference-a"]);
      expect(primary.state.anchorOverride).toBeNull();
      await render();
      await move("outside", [98, 224], layout["reference-a"]);
      await move("reference-a", [114, 105], [114, 105]);
      await move("outside", [102, 225], [102, 225]);
      const replacement = { getBoundingClientRect: () => ({ x: 17, y: 99, width: 0, height: 0 }) };
      await React.act(async () => primary.set("anchorOverride", replacement));
      await move("outside", [103, 226], [17, 99]);
      expect(primary.state.anchorOverride).toBe(replacement);
      await render(false);
      await move("outside", [120, 225], [17, 99]);
      await render(false, false);
      await move("outside", [140, 230], [17, 99]);
      expect(primary.state.anchorOverride).toBe(replacement);
    } else if (id === "pause-and-resume") {
      await setOpen(primary, true);
      await move("outside", [65, 220], [65, 220]);
      await move("popup-a", [60, 157], [65, 220]);
      await move("outside", [90, 230], [65, 220]);
      await move("reference-a", [111, 105], [111, 105]);
      await move("outside", [120, 228], [120, 228]);
    } else {
      await move("reference-b", [250, 100], [60, 95], [250, 100]);
      await setOpen(primary, true);
      await setOpen(secondary, true);
      await move("outside", [65, 220], [65, 220], [65, 220]);
      await move("popup-a", [60, 157], [65, 220], [60, 157]);
      await move("outside", [90, 230], [65, 220], [90, 230]);
      await render(false, false);
      await move("outside", [120, 228], null, [120, 228]);
      expect(primary.state.anchorOverride).toBeNull();
    }
  } finally {
    put(`${id}-${step}-send`, { done: true });
    put(id + "-trace", trace);
  }
});
