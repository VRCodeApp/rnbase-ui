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

type Rect = [number, number, number, number];
type MeasuredView = { bounds: Rect; visible: Rect | null; identity: number };
type Frame = {
  bounds: Record<number, MeasuredView>;
  density: number;
  events: unknown[];
};

const frameBounds: Rect = [0, 0, 400, 720];
const referenceBounds: Rect = [40, 100, 120, 32];
const positionerBounds: Rect = [40, 132, 80, 24];
const mountedBounds = new Map<number, Rect>();
const fabric = createPopupWindowHarness({
  getBoundingClientRect: (node) => mountedBounds.get(node.tag) ?? [0, 0, 0, 0],
});
const { View } = require("react-native") as typeof import("react-native");
const { ClientPointConsumer, createClientPointStore } =
  require("#private-client-point-fixture") as typeof import("#private-client-point-fixture");

const exchange = process.env.RNBASE_CLIENT_POINT_OWNERSHIP_EXCHANGE!;
const scenarios = [
  "reinstalled",
  "fallback-only",
  "foreign-while-disabled",
  "foreign-while-enabled",
] as const;
const surface = 1;
const find = (name: string) => fabric.find(surface, name);

function write(name: string, value: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read<T>(name: string) {
  const path = join(exchange, name + ".json");
  const deadline = Date.now() + 180_000;
  while (!existsSync(path) && Date.now() < deadline) await wait(10);
  if (!existsSync(path)) throw new Error(`No Android response for ${name}`);
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function geometry(reference: PointReference | null) {
  const rect = reference?.getBoundingClientRect();
  return rect ? [rect.x, rect.y, rect.width, rect.height] : null;
}

jest.setTimeout(300_000);
beforeAll(async () => {
  write("scenarios", { ids: scenarios });
  await read("android-ready");
});

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  mountedBounds.clear();
  fabric.reset();
});

it.each(scenarios)(
  "%s preserves exact anchor ownership without pointer input",
  async (scenario) => {
    const reference = React.createRef<React.ComponentRef<typeof View>>();
    const positioner = React.createRef<React.ComponentRef<typeof View>>();
    const trace: object[] = [];
    let step = 0;

    function render(store?: ClientPointStore, enabled = true) {
      return React.act(async () => {
        fabric.renderer.render(
          <View testID="scene">
            <View testID="reference" ref={reference} collapsable={false} />
            <View testID="positioner" ref={positioner} collapsable={false} />
            {store && <ClientPointConsumer store={store} enabled={enabled} />}
          </View>,
          surface,
          null,
          true,
        );
      });
    }

    async function measure() {
      const name = `${scenario}-${step++}`;
      const nodes = new Map<number, PopupWindowNode>();
      const projection = projectPopupWindow(find("scene")!, nodes);
      const tree = {
        ...projection,
        rect: frameBounds,
        children: projection.children.map((child) => ({
          ...child,
          rect: child.props.testID === "reference" ? referenceBounds : positionerBounds,
        })),
      };
      const referenceTag = find("reference")!.tag;
      const positionerTag = find("positioner")!.tag;
      write(name + "-send", { tree, measure: [referenceTag, positionerTag] });
      const receipt = await read<Frame>(name + "-receive");
      for (const [tag, node] of Object.entries(receipt.bounds)) {
        mountedBounds.set(Number(tag), node.bounds);
      }
      expect(receipt.density).toBe(1);
      expect(receipt.events).toEqual([]);
      expect(receipt.bounds[referenceTag].visible).toEqual(referenceBounds);
      expect(receipt.bounds[positionerTag].visible).toEqual(positionerBounds);
      return { referenceTag, positionerTag, ...receipt };
    }

    try {
      await render();
      const before = await measure();
      const host = reference.current as PointReference;
      const popup = positioner.current as PointReference;
      expect(geometry(host)).toEqual(referenceBounds);
      expect(geometry(popup)).toEqual(positionerBounds);

      const store = createClientPointStore(host, popup);
      const inherited = { getBoundingClientRect: () => host.getBoundingClientRect() };
      const foreign = { getBoundingClientRect: () => host.getBoundingClientRect() };
      const identity = (value: PointReference | null) => {
        if (value === null) return null;
        if (value === inherited) return "inherited";
        if (value === host) return "host";
        if (value === foreign) return "foreign";
        return "unexpected";
      };
      function observe(checkpoint: string, frame?: Awaited<ReturnType<typeof measure>>) {
        const override = store.state.anchorOverride;
        const selected = store.select("anchor");
        trace.push({
          checkpoint,
          override: identity(override),
          selected: identity(selected),
          geometry: geometry(selected),
          frame,
        });
        write(scenario + "-trace", trace);
        return override;
      }

      store.set("anchorOverride", inherited);
      expect(observe("virtual installed before hook", before)).toBe(inherited);
      await render(store);
      expect(observe("enabled before any pointer event")).toBe(inherited);

      if (scenario === "foreign-while-enabled") {
        store.set("anchorOverride", foreign);
      }
      await render(store, false);
      const disabled = observe("hook disabled");
      if (scenario === "reinstalled" || scenario === "foreign-while-disabled") {
        store.set("anchorOverride", scenario === "reinstalled" ? inherited : foreign);
      }
      expect(observe("disabled anchor before unmount")).toBe(
        scenario === "fallback-only" ? disabled : scenario === "reinstalled" ? inherited : foreign,
      );

      await render();
      const after = await measure();
      const unmounted = observe("hook unmounted while observer and hosts survive", after);
      expect(after).toEqual(before);
      expect(reference.current).toBe(host);
      expect(positioner.current).toBe(popup);
      expect(store.select("anchorElement")).toBe(host);
      expect(store.select("positionerElement")).toBe(popup);
      expect(geometry(store.select("anchor"))).toEqual(referenceBounds);
      expect({
        disabled: identity(disabled),
        unmounted: identity(unmounted),
      }).toEqual({
        disabled: scenario === "foreign-while-enabled" ? "foreign" : "host",
        unmounted: scenario.startsWith("foreign") ? "foreign" : null,
      });
    } finally {
      write(`${scenario}-${step}-send`, { done: true });
    }
  },
);
