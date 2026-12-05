import * as React from "react";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  type PopupWindowNode,
} from "#popup-window-fabric";

jest.setTimeout(240_000);

const ids = ["3379", "3558", "3622", "3792", "3845"] as const;
type Case = (typeof ids)[number];
type Box = [number, number, number, number];
type Size = [number, number];
type Frame = {
  local: Box;
  window: Box;
  size: Size;
  visible: Box | null;
  shown: boolean;
  identity: number;
};
type Reply = {
  window: Size;
  frames: Record<number, Frame>;
  events: { type: string; tag: number; payload: object }[];
};

let currentFrames: Reply["frames"] = {};
let measurements: { tag: number; receive: (...box: Box) => void }[] = [];
const noBox: Box = [0, 0, 0, 0];
const fabric = createPopupWindowHarness({
  getBoundingClientRect: ({ tag }) => currentFrames[tag]?.window ?? noBox,
  measureInWindow(node, receive) {
    if (node.props?.testID === "positioner") measurements.push({ tag: node.tag, receive });
    else receive(...(currentFrames[node.tag]?.window ?? noBox));
  },
});

const { DeviceEventEmitter, Dimensions, View, useWindowDimensions } =
  require("react-native") as typeof import("react-native");
const { NavigationMenu } =
  require("@rnbase-ui/react/navigation-menu") as typeof import("@rnbase-ui/react/navigation-menu");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const wide: Size = [520, 760];
const narrow: Size = [360, 700];
const offset = 9;
const styles = [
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

function Leaf({ id, width, height }: { id: string; width: number; height: number }) {
  return <View testID={id} collapsable={false} style={{ width, height }} />;
}

function Nested({ kind, hideActive }: { kind: Case; hideActive: boolean }) {
  const [inserted, setInserted] = React.useState(false);
  return (
    <>
      <Leaf id="header" width={272} height={38} />
      <NavigationMenu.Root defaultValue="first">
        <NavigationMenu.List style={{ flexDirection: "row", width: 272, height: 36 }}>
          {["first", "second"].map((value) => (
            <NavigationMenu.Item key={value} value={value}>
              <NavigationMenu.Trigger
                testID={`nested-${value}`}
                aria-label={value}
                style={{ width: 102, height: 36 }}
              />
              <NavigationMenu.Content
                testID={`panel-${value}`}
                keepMounted
                style={value === "first" && hideActive ? { display: "none" } : undefined}
              >
                {value === "first" && kind === "3379" && (
                  <Button
                    testID="update"
                    aria-label="Insert content"
                    onClick={() => setInserted(true)}
                    style={{ width: 128, height: 31 }}
                  />
                )}
                <Leaf
                  id={`body-${value}`}
                  width={value === "first" ? 197 : 238}
                  height={value === "first" ? 113 : 177}
                />
                {value === "first" && inserted && (
                  <Leaf id="inserted-leaf" width={236} height={57} />
                )}
              </NavigationMenu.Content>
            </NavigationMenu.Item>
          ))}
        </NavigationMenu.List>
        <NavigationMenu.Viewport testID="nested-viewport" />
      </NavigationMenu.Root>
    </>
  );
}

function Reflow() {
  const { width } = useWindowDimensions();
  return (
    <View
      testID="wrap"
      collapsable={false}
      style={{
        width: width - 100,
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "flex-start",
      }}
    >
      <Leaf id="wrap-first" width={145} height={41} />
      <Leaf id="wrap-second" width={145} height={67} />
    </View>
  );
}

function Example({
  kind,
  hideActive,
  instant,
  layout,
}: {
  kind: Case;
  hideActive: boolean;
  instant: (value: boolean) => void;
  layout: (owner: string, width: number, height: number) => void;
}) {
  return (
    <View testID="surface" collapsable={false} style={{ flex: 1 }}>
      <PortalHost>
        <NavigationMenu.Root>
          <NavigationMenu.List
            style={{ position: "absolute", left: 16, top: 540, flexDirection: "row" }}
          >
            {(kind === "3845" ? ["first", "second"] : ["first"]).map((value) => (
              <NavigationMenu.Item key={value} value={value}>
                <NavigationMenu.Trigger
                  testID={`outer-${value}`}
                  aria-label={value}
                  style={{ width: 96, height: 37 }}
                />
                <NavigationMenu.Content testID={`outer-panel-${value}`} keepMounted>
                  {kind === "3845" ? (
                    <Leaf
                      id={`top-body-${value}`}
                      width={value === "first" ? 219 : 168}
                      height={value === "first" ? 91 : 146}
                    />
                  ) : kind === "3792" ? (
                    <Reflow />
                  ) : (
                    <Nested kind={kind} hideActive={hideActive} />
                  )}
                </NavigationMenu.Content>
              </NavigationMenu.Item>
            ))}
          </NavigationMenu.List>
          <NavigationMenu.Portal>
            <NavigationMenu.Positioner
              testID="positioner"
              side="top"
              align="start"
              sideOffset={offset}
              disableAnchorTracking
              style={(state) => {
                instant(state.instant);
                return {};
              }}
              onLayout={({ nativeEvent }) =>
                layout("positioner", nativeEvent.layout.width, nativeEvent.layout.height)
              }
            >
              <NavigationMenu.Popup
                testID="popup"
                onLayout={({ nativeEvent }) =>
                  layout("popup", nativeEvent.layout.width, nativeEvent.layout.height)
                }
              >
                <NavigationMenu.Viewport testID="outer-viewport" />
              </NavigationMenu.Popup>
            </NavigationMenu.Positioner>
          </NavigationMenu.Portal>
        </NavigationMenu.Root>
      </PortalHost>
    </View>
  );
}

const exchange = process.env.RNBASE_NAVIGATION_SIZING_EXCHANGE!;
const yoga = process.env.RNBASE_NAVIGATION_YOGA_BIN!;
const variants = [
  ...ids.map((kind) => ({ kind, id: kind, observer: "both" as const })),
  { kind: "3558", id: "3558-measure-only", observer: "measure-only" },
  { kind: "3558", id: "3558-neither", observer: "neither" },
  { kind: "3622", id: "3622-neither", observer: "neither" },
] as const;
const cases = variants.filter(({ id }) =>
  new RegExp(process.env.RNBASE_NAVIGATION_SIZING_FILTER || ".").test(id),
);
const surface = 1;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function write(filename: string, data: unknown) {
  const path = join(exchange, filename);
  writeFileSync(path + ".tmp", JSON.stringify(data));
  renameSync(path + ".tmp", path);
}

async function read<T>(filename: string, timeout: number): Promise<T> {
  const path = join(exchange, filename);
  const limit = Date.now() + timeout;
  while (!existsSync(path) && Date.now() < limit) await sleep(8);
  if (!existsSync(path)) throw new Error(`Android did not reply to ${filename}`);
  return JSON.parse(readFileSync(path, "utf-8")) as T;
}

function deriveLayout(tree: ReturnType<typeof projectPopupWindow>, size: Size) {
  const rows: string[] = [];
  function add(node: typeof tree, parent: number) {
    const values = styles.flatMap((key) => {
      const value = node.props[key];
      if (value == null) return [];
      if (typeof value !== "string" && typeof value !== "number") {
        throw new Error(`Unsupported Yoga value for ${key}`);
      }
      return [[key, value]];
    });
    rows.push([node.tag, parent, values.length, ...values.flat()].join(" "));
    for (const child of node.children) add(child, node.tag);
  }
  add(tree, 0);
  const result = execFileSync(yoga, {
    input: [size.join(" ") + " " + rows.length, ...rows].join("\n"),
    encoding: "utf8",
  });
  return Object.fromEntries(
    result
      .trim()
      .split("\n")
      .map((line) => {
        const [tag, ...box] = line.split(" ").map(Number);
        return [tag, box];
      }),
  );
}

function emitDimensions([width, height]: Size) {
  const metrics = { ...Dimensions.get("window"), width, height };
  DeviceEventEmitter.emit("didUpdateDimensions", { window: metrics, screen: metrics });
}

type Sample = {
  window: Size;
  instant: boolean;
  hosts: Record<string, Frame>;
  expanded: Record<string, boolean>;
  delivered: [string, number, number][];
  measurements: { box: Box; delivered: boolean }[];
  events: string[];
};

function verifyPopup(
  sample: Sample,
  activeTrigger: string,
  expectedHeight: number,
  expectedWidth: number,
  expectedBottom = sample.hosts[activeTrigger].window[1] - offset,
) {
  const { popup, positioner } = sample.hosts;
  for (const host of [popup, positioner]) {
    expect(host.shown).toBe(true);
    expect(host.size).toEqual([expectedWidth, expectedHeight]);
    expect(host.window).toEqual(positioner.window);
    expect(host.visible).toEqual(host.window);
  }
  const [left, top, , height] = popup.window;
  expect(left).toBe(sample.hosts[activeTrigger].window[0]);
  expect(top + height).toBe(expectedBottom);
}

function verifyVisible(sample: Sample, id: string, dimensions: Size) {
  const { popup } = sample.hosts;
  const child = sample.hosts[id];
  expect(child.shown).toBe(true);
  expect(child.size).toEqual(dimensions);
  expect(child.visible).toEqual(child.window);
  expect(child.window[0]).toBeGreaterThanOrEqual(popup.window[0]);
  expect(child.window[1]).toBeGreaterThanOrEqual(popup.window[1]);
  expect(child.window[0] + child.window[2]).toBeLessThanOrEqual(popup.window[0] + popup.window[2]);
  expect(child.window[1] + child.window[3]).toBeLessThanOrEqual(popup.window[1] + popup.window[3]);
}

function verifyHidden(sample: Sample, id: string) {
  const child = sample.hosts[id];
  expect(child.shown).toBe(false);
  expect(child.size).toEqual([0, 0]);
  expect(child.visible).toBeNull();
}

const byId = ([, node]: [number, PopupWindowNode]) => node.props?.testID;
const latest = (samples: Sample[]) => samples.at(-1)!;

beforeAll(() => write("scenarios.json", { ids: cases.map(({ id }) => id) }));

it.each(cases)(
  "Root $id derives updated popup and child bounds from mounted content",
  async ({ id, kind, observer }) => {
    fabric.reset();
    currentFrames = {};
    measurements = [];
    let window = wide;
    let showInstant = false;
    let packet = 0;
    const delivered: Sample["delivered"] = [];
    const captures: Record<string, Sample[]> = {};
    const install = (hideActive = false) =>
      fabric.renderer.render(
        <Example
          kind={kind}
          hideActive={hideActive}
          instant={(value) => {
            showInstant = value;
          }}
          layout={(owner, width, height) => delivered.push([owner, width, height])}
        />,
        surface,
        null,
        false,
      );

    async function renderPacket({
      click,
      resize,
      tested = false,
    }: { click?: string; resize?: Size; tested?: boolean } = {}): Promise<Sample> {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(fabric.find(surface, "surface")!, nodes, [
        ...styles,
        "onLayout",
      ]);
      const command = `${id}-${packet++}`;
      const windowForMount = resize ?? window;
      write(command + "-send.json", {
        tree,
        frames: deriveLayout(tree, windowForMount),
        window: windowForMount,
        click: click ? fabric.find(surface, click)!.tag : undefined,
      });
      const result = await read<Reply>(command + "-result.json", packet === 1 ? 180_000 : 30_000);
      const previousFrames = currentFrames;
      currentFrames = result.frames;
      const priorMeasure = measurements.splice(0);
      const measured: Sample["measurements"] = [];

      await React.act(async () => {
        for (const { tag, receive } of priorMeasure) {
          const box = result.frames[tag]?.window ?? noBox;
          const send = !(tested && observer === "neither");
          measured.push({ box, delivered: send });
          if (send) receive(...box);
        }
        if (resize) {
          window = result.window;
          emitDimensions(result.window);
        }
      });

      const events = result.events.flatMap((event) => {
        const node = nodes.get(event.tag);
        return node ? [{ node, ...event }] : [];
      });
      for (const [tag, node] of nodes) {
        const [x, y, width, height] = result.frames[tag].local;
        const previous = previousFrames[tag]?.local;
        if (
          node.props?.onLayout &&
          !previous?.every((value, i) => value === result.frames[tag].local[i])
        ) {
          if (node.props.testID === "positioner" && tested && observer !== "both") continue;
          events.push({
            node,
            tag,
            type: "topLayout",
            payload: { layout: { x, y, width, height } },
          });
        }
      }
      if (events.length) await fabric.dispatchBatch(events);

      return {
        window: result.window,
        instant: showInstant,
        hosts: Object.fromEntries(
          [...nodes.entries()]
            .filter(byId)
            .map(([tag, node]) => [node.props!.testID, result.frames[tag]]),
        ),
        expanded: Object.fromEntries(
          [...nodes.entries()].filter(byId).flatMap(([, node]) => {
            const expanded = node.props?.accessibilityState?.expanded;
            return typeof expanded === "boolean" ? [[node.props!.testID, expanded]] : [];
          }),
        ),
        delivered: delivered.splice(0),
        measurements: measured,
        events: result.events.map((event) => event.type),
      };
    }

    async function phase(name: string, input: Parameters<typeof renderPacket>[0] = {}) {
      const samples = [await renderPacket(input)];
      for (let index = 0; index < 4; index++)
        samples.push(await renderPacket({ tested: input.tested }));
      captures[name] = samples;
      return samples;
    }

    try {
      await React.act(async () => {
        emitDimensions(wide);
        install();
      });
      await renderPacket();
      const opened = await phase("open", { click: "outer-first" });
      expect(opened[0].events).toContain("topClick");
      const before = latest(opened);
      if (kind === "3845") {
        verifyPopup(before, "outer-first", 91, 219);
        verifyVisible(before, "top-body-first", [219, 91]);
        verifyHidden(before, "top-body-second");
        const switched = await phase("switch", { click: "outer-second", tested: true });
        expect(switched[0].events).toContain("topClick");
        expect(switched[1].hosts.popup.size).toEqual([168, 146]);
        verifyVisible(switched[1], "top-body-second", [168, 146]);
        verifyHidden(switched[1], "top-body-first");
        const after = latest(switched);
        verifyPopup(after, "outer-second", 146, 168);
        expect(switched[1].expanded).toMatchObject({ "outer-first": false, "outer-second": true });
        expect(after.hosts["outer-panel-first"].identity).toBe(
          before.hosts["outer-panel-first"].identity,
        );
        expect(after.hosts["outer-panel-second"].identity).toBe(
          before.hosts["outer-panel-second"].identity,
        );
        return;
      }
      if (kind === "3792") {
        verifyPopup(before, "outer-first", 67, 420);
        verifyVisible(before, "wrap-first", [145, 41]);
        verifyVisible(before, "wrap-second", [145, 67]);
        expect(before.hosts["wrap-first"].window[1]).toBe(before.hosts["wrap-second"].window[1]);
        const resized = await phase("narrow", { resize: narrow, tested: true });
        for (const sample of resized) {
          expect(sample.expanded["outer-first"]).toBe(true);
          expect(sample.hosts.popup.identity).toBe(before.hosts.popup.identity);
        }
        const after = latest(resized);
        expect(after.window).toEqual(narrow);
        verifyPopup(after, "outer-first", 108, 260);
        verifyVisible(after, "wrap-first", [145, 41]);
        verifyVisible(after, "wrap-second", [145, 67]);
        expect(after.hosts["wrap-second"].window[1]).toBe(after.hosts["wrap-first"].window[1] + 41);
        expect(resized[0].instant).toBe(true);
        await React.act(() => sleep(115));
        captures["window-settled"] = [await renderPacket()];
        expect(captures["window-settled"][0].instant).toBe(false);
        const restored = latest(await phase("wide", { resize: wide }));
        verifyPopup(restored, "outer-first", 67, 420);
        expect(restored.hosts["wrap-second"].window[1]).toBe(
          restored.hosts["wrap-first"].window[1],
        );
        expect(restored.hosts["wrap-second"].identity).toBe(before.hosts["wrap-second"].identity);
        return;
      }

      const actionHeight = kind === "3379" ? 31 : 0;
      const chrome = 38 + 36 + actionHeight;
      verifyPopup(before, "outer-first", chrome + 113, 272);
      verifyVisible(before, "body-first", [197, 113]);
      verifyHidden(before, "body-second");

      if (kind === "3622") await React.act(async () => install(true));
      const click = kind === "3558" ? "nested-second" : kind === "3379" ? "update" : undefined;
      const changed = await phase("update", { click, tested: true });
      if (click) expect(changed[0].events).toContain("topClick");
      const after = latest(changed);
      expect(after.hosts["panel-first"].identity).toBe(before.hosts["panel-first"].identity);

      if (kind === "3379") {
        expect(after.expanded["nested-first"]).toBe(true);
        verifyPopup(after, "outer-first", chrome + 113 + 57, 272);
        verifyVisible(after, "body-first", [197, 113]);
        verifyVisible(after, "inserted-leaf", [236, 57]);
        verifyHidden(after, "body-second");
        expect(after.hosts["inserted-leaf"].window[1]).toBe(
          after.hosts["body-first"].window[1] + 113,
        );
        expect(after.hosts["body-first"].identity).toBe(before.hosts["body-first"].identity);
      } else if (kind === "3558") {
        expect(after.expanded).toMatchObject({ "nested-first": false, "nested-second": true });
        const oldTop = before.hosts.popup.window[1];
        const newHeight = chrome + 177;
        verifyPopup(
          after,
          "outer-first",
          newHeight,
          272,
          observer === "neither" ? oldTop + newHeight : undefined,
        );
        verifyHidden(after, "body-first");
        verifyVisible(after, "body-second", [238, 177]);
        expect(after.hosts["panel-second"].identity).toBe(before.hosts["panel-second"].identity);
        expect(changed.flatMap((sample) => sample.measurements)).toContainEqual({
          box: [after.hosts.popup.window[0], oldTop, 272, newHeight],
          delivered: observer !== "neither",
        });
        if (observer !== "both") {
          expect(changed.flatMap((sample) => sample.delivered).map(([host]) => host)).not.toContain(
            "positioner",
          );
        }
      } else {
        expect(after.expanded["nested-first"]).toBe(true);
        verifyPopup(
          after,
          "outer-first",
          chrome,
          272,
          observer === "neither" ? before.hosts.popup.window[1] + chrome : undefined,
        );
        verifyHidden(after, "body-first");
        verifyVisible(after, "header", [272, 38]);
        expect(changed.flatMap((sample) => sample.measurements)).toEqual([]);
        if (observer === "neither") {
          expect(changed.flatMap((sample) => sample.delivered).map(([host]) => host)).not.toContain(
            "positioner",
          );
        }
        await React.act(async () => install(false));
        const restored = latest(await phase("show-again"));
        verifyPopup(restored, "outer-first", chrome + 113, 272);
        verifyVisible(restored, "body-first", [197, 113]);
        expect(restored.hosts["body-first"].identity).toBe(before.hosts["body-first"].identity);
      }
    } finally {
      write(`${id}-observations.json`, captures);
      write(`${id}-${packet}-send.json`, { done: true });
      await React.act(async () => fabric.renderer.stopSurface(surface));
    }
  },
);
