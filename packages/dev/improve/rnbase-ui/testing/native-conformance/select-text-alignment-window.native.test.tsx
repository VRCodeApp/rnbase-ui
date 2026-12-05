import * as React from "react";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

type Rect = [x: number, y: number, width: number, height: number];
type Point = [x: number, y: number];
type NativeEvent = { tag: number; type: string; payload: Record<string, unknown> };
type TextMetric = { size: [number, number]; text: string; class: string; identity: number };
type Frame = {
  bounds: Record<number, Rect>;
  textMetrics: Record<number, TextMetric>;
  focus: number;
  hitAncestors: number[];
  events: NativeEvent[];
};
type Direction = "ltr" | "rtl";
type Fault = "origin-edge" | "padding";
type Trial = {
  line: number;
  name: string;
  direction: Direction;
  fault?: Fault;
};

let bounds: Frame["bounds"] = {};
let fault: Fault | undefined;
let side: string | undefined;
const pending = new Map<number, ((...rect: Rect) => void)[]>();
const layouts = new Map<number, NativeEvent>();
const offsetInput = (node: PopupWindowNode, [x, y, w, h]: Rect): Rect => {
  if (fault === "origin-edge" && node.props?.testID === "value") return [x + 7, y, w, h];
  if (fault === "padding" && node.props?.testID === "text-selected") return [x - 24, y, w, h];
  return [x, y, w, h];
};
const fabric = createPopupWindowHarness({
  getBoundingClientRect: (node) => offsetInput(node, bounds[node.tag] ?? [0, 0, 0, 0]),
  measureInWindow(node, report) {
    if (bounds[node.tag]) {
      report(...offsetInput(node, bounds[node.tag]));
    } else {
      const callbacks = pending.get(node.tag) ?? [];
      callbacks.push(report);
      pending.set(node.tag, callbacks);
    }
  },
});
const { DeviceEventEmitter, Text, View } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { DirectionProvider } =
  require("@rnbase-ui/react/direction-provider") as typeof import("@rnbase-ui/react/direction-provider");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");

const prefix = "select-popup-alignment-";
const filter = new RegExp(process.env.RNBASE_SELECT_TEXT_ALIGNMENT_FILTER ?? ".");
const trials: Trial[] = [
  { line: 274, name: "274", direction: "ltr" },
  { line: 336, name: "336", direction: "ltr" },
  { line: 410, name: "410", direction: "rtl" },
  { line: 472, name: "472", direction: "rtl" },
  { line: 528, name: "528", direction: "ltr" },
  { line: 749, name: "749", direction: "rtl" },
  { line: 274, name: "274-origin-fault", direction: "ltr", fault: "origin-edge" },
  { line: 336, name: "336-padding-fault", direction: "ltr", fault: "padding" },
];
const chosen = trials.filter(({ name }) => filter.test(name));
const exchange = process.env.RNBASE_SELECT_TEXT_ALIGNMENT_EXCHANGE!;
const yoga = process.env.RNBASE_SELECT_TEXT_ALIGNMENT_YOGA!;
const viewport = { width: 400, height: 720, scale: 1, fontScale: 1 };
const surface = 1;
const find = (name: string) => fabric.find(surface, name);
const textHosts = ["RCTText", "Text", "Paragraph"];
const styleKeys = [
  "display",
  "position",
  "direction",
  "flexDirection",
  "justifyContent",
  "alignItems",
  "alignSelf",
  "width",
  "minWidth",
  "height",
  "maxHeight",
  "left",
  "right",
  "top",
  "bottom",
  "flex",
  "flexGrow",
  "flexShrink",
  "columnGap",
  "borderWidth",
  "padding",
  "paddingStart",
  "paddingEnd",
  "paddingLeft",
  "paddingRight",
  "paddingTop",
  "paddingBottom",
  "paddingVertical",
  "paddingHorizontal",
] as const;
type Projection = ReturnType<typeof projectPopupWindow> & { text?: string };

function textOf(node: PopupWindowNode): string {
  const text = (node.props as { text?: string } | undefined)?.text;
  return text ?? node.children.map(textOf).join("");
}

function frames(
  tree: Projection,
  nodes: Map<number, PopupWindowNode>,
  metrics: Frame["textMetrics"],
) {
  const rows: string[] = [];
  function add(node: Projection, parent: number) {
    const props = node.props;
    const styles = styleKeys.flatMap((key) => {
      const value = props[key];
      if (value == null) return [];
      if (typeof value !== "number" && typeof value !== "string")
        throw new Error("Unsupported Yoga value " + key + " " + JSON.stringify(value));
      return [key + " " + value];
    });
    if (textHosts.includes(node.name)) {
      node.text = textOf(nodes.get(node.tag)!);
      const measured = metrics[node.tag];
      if (measured?.text === node.text) {
        if (props.width == null) styles.push("width " + measured.size[0]);
        if (props.height == null) styles.push("height " + measured.size[1]);
        styles.push("boxSizing content-box");
      }
    }
    rows.push([node.tag, parent, styles.length, ...styles].join(" "));
    node.children.forEach((child) => add(child, node.tag));
  }
  add(tree, 0);
  const input = [`${viewport.width} ${viewport.height} ${rows.length}`, ...rows].join("\n");
  return Object.fromEntries(
    execFileSync(yoga, { encoding: "utf8", input })
      .trim()
      .split("\n")
      .map((row) => {
        const [tag, ...rect] = row.split(" ").map(Number);
        return [tag, rect];
      }),
  );
}

const long = "With longer label";
const latin = [
  ["selected", "with-longer-label", long],
  ["other", "other", "Other option"],
];
const arabic = [
  ["first", "first", "الخيار الأول"],
  ["selected", "selected", "الخيار المحدد"],
  ["third", "third", "الخيار الثالث"],
];
const fruit = [
  ["first", "apple", "Apple"],
  ["selected", "banana", "Banana"],
];
const font = { fontSize: 14, lineHeight: 16, includeFontPadding: false };

function Fixture({
  trial,
  report,
}: {
  trial: Trial;
  report: (open: boolean, reason: string) => void;
}) {
  const { direction, line } = trial;
  const rtl = direction === "rtl";
  const reopen = line === 528;
  const docs = line === 749;
  const missing = line === 472;
  const padded = line === 336;
  const [open, setOpen] = React.useState(false);
  const choices = docs ? arabic : reopen ? fruit : latin;
  const defaultValue = missing || reopen ? undefined : docs ? "selected" : "with-longer-label";
  const placeholder = missing ? "اختر لهجة" : reopen ? "Select produce" : undefined;
  const width = padded || reopen ? 220 : 180;
  const triggerStyle = {
    position: "absolute" as const,
    top: 96,
    left: missing ? 220 : docs ? 180 : 100,
    width: reopen ? 176 : 160,
    height: 40,
    // Line 410 reuses the retained iPhone fixture's physical right-aligned trigger.
    direction: line === 410 ? ("ltr" as const) : direction,
    flexDirection: "row" as const,
    justifyContent: rtl ? ("flex-end" as const) : ("flex-start" as const),
    alignItems: "center" as const,
    paddingStart: rtl ? 28 : reopen ? 14 : 12,
    paddingEnd: rtl ? 12 : 28,
  };
  const labelFont = docs ? { ...font, fontSize: 16, lineHeight: 24 } : font;
  const rows = (aligned: boolean) =>
    choices.map(([name, value, label]) => (
      <Select.Item
        key={value}
        value={value}
        testID={`item-${name}`}
        style={
          docs
            ? {
                direction,
                flexDirection: "row",
                alignItems: "center",
                columnGap: 8,
                paddingVertical: 8,
                paddingStart: aligned ? 48 : 16,
                paddingEnd: 10,
              }
            : reopen
              ? {
                  alignItems: "flex-start",
                  paddingTop: 8,
                  paddingBottom: 8,
                  paddingLeft: 10,
                  paddingRight: 16,
                }
              : { alignItems: "flex-start", direction }
        }
      >
        {docs && (
          <Select.ItemIndicator
            keepMounted
            style={{ width: 12, height: 16 }}
            testID={`indicator-${name}`}
          >
            ✓
          </Select.ItemIndicator>
        )}
        {missing ? (
          <Text style={font} testID={`plain-${name}`}>
            {label}
          </Text>
        ) : (
          <Select.ItemText
            testID={`text-${name}`}
            render={<Text numberOfLines={1} />}
            style={
              reopen
                ? font
                : docs
                  ? { ...labelFont, flexGrow: 1 }
                  : {
                      ...font,
                      direction,
                      paddingStart: rtl ? 8 : 24,
                      paddingEnd: rtl ? 24 : 8,
                    }
            }
          >
            {label}
          </Select.ItemText>
        )}
      </Select.Item>
    ));
  const popup = (aligned: boolean) => (
    <Select.Popup
      testID="popup"
      style={({ side }) => ({
        width: docs ? (side === "none" ? 176 : 160) : width,
        direction,
        ...(padded && { borderWidth: 4, paddingStart: 20, paddingEnd: 12 }),
      })}
    >
      {reopen ? (
        <Select.List testID="list" style={{ paddingVertical: 4 }}>
          <Select.Group>
            <Select.GroupLabel
              render={<Text />}
              style={{
                paddingTop: 8,
                paddingBottom: 4,
                paddingLeft: 30,
                paddingRight: 16,
                fontSize: 11,
                lineHeight: 16,
              }}
            >
              Fruits
            </Select.GroupLabel>
            {rows(aligned)}
          </Select.Group>
        </Select.List>
      ) : docs ? (
        <Select.List testID="list" style={{ direction, paddingVertical: 4 }}>
          {rows(aligned)}
        </Select.List>
      ) : (
        rows(aligned)
      )}
    </Select.Popup>
  );
  return (
    <View testID="surface">
      <DirectionProvider direction={direction}>
        <PortalHost>
          <Select.Root
            open={docs ? open : reopen ? undefined : true}
            defaultValue={defaultValue}
            onOpenChange={(next, { reason }) => {
              report(next, reason);
              if (docs) setOpen(next);
            }}
          >
            <Select.Trigger testID="trigger" style={triggerStyle}>
              <Select.Value
                testID="value"
                render={<Text numberOfLines={1} />}
                placeholder={placeholder}
                style={labelFont}
              >
                {docs
                  ? (value) => choices.find(([, option]) => option === value)?.[2] ?? "اختر"
                  : defaultValue
                    ? long
                    : undefined}
              </Select.Value>
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner
                testID="positioner"
                sideOffset={docs ? 8 : 0}
                render={
                  docs
                    ? (props, state) => <View {...props}>{popup(state.side === "none")}</View>
                    : undefined
                }
                style={(state) => {
                  side = state.side;
                  return {};
                }}
              >
                {docs ? null : popup(false)}
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </PortalHost>
      </DirectionProvider>
    </View>
  );
}

type Action = { name: "settle" | "escape" | "done" } | { name: "down" | "up"; point: Point };
function write(name: string, data: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(data));
  renameSync(path + ".tmp", path);
}
async function read(name: string): Promise<Frame> {
  const path = join(exchange, name + ".json");
  const deadline = Date.now() + 120_000;
  while (!existsSync(path) && Date.now() < deadline) await wait(10);
  if (!existsSync(path)) throw new Error("Missing Android frame " + name);
  return JSON.parse(readFileSync(path, "utf8")) as Frame;
}
const dimensions = () =>
  DeviceEventEmitter.emit("didUpdateDimensions", { window: viewport, screen: viewport });

jest.setTimeout(300_000);
beforeAll(() => {
  if (exchange) write("scenarios", { ids: chosen.map(({ name }) => prefix + name) });
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  bounds = {};
  pending.clear();
  layouts.clear();
  jest.useRealTimers();
});

(exchange ? it : it.skip).each(chosen)(
  "$name measures the pinned Select.Popup alignment",
  async (trial) => {
    fault = trial.fault;
    side = undefined;
    jest.useFakeTimers({ doNotFake: ["Date"] });
    const id = prefix + trial.name;
    const changes: { open: boolean; reason: string }[] = [];
    const samples: unknown[] = [];
    let step = 0;
    let metrics: Frame["textMetrics"] = {};
    let previous = new Map<number, PopupWindowNode>();
    let lastFrame: Frame;
    async function packet(action: Action = { name: "settle" }) {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(
        find("surface")!,
        nodes,
        [
          ...styleKeys,
          "onLayout",
          "fontSize",
          "lineHeight",
          "includeFontPadding",
          "numberOfLines",
          "scrollEnabled",
          "scrollsChildToFocus",
        ],
        textHosts,
      ) as Projection;
      const commands = takePopupFocusCommands(fabric, ["scrollTo"]);
      const key = `${id}-${step++}`;
      write(key + "-send", { action, tree, commands, frames: frames(tree, nodes, metrics) });
      const frame = await read(key + "-receive");
      lastFrame = frame;
      const fresh = Object.entries(frame.textMetrics).every(([tag, metric]) => {
        const before = metrics[Number(tag)];
        return (
          before?.text === metric.text && before.size.every((value, i) => value === metric.size[i])
        );
      });
      metrics = frame.textMetrics;
      for (const event of frame.events)
        if (event.type === "topLayout") layouts.set(event.tag, event);
      if (fresh) {
        bounds = frame.bounds;
        await React.act(async () => {
          for (const [tag, callbacks] of pending) {
            const node = nodes.get(tag);
            const rect: Rect = node && bounds[tag] ? offsetInput(node, bounds[tag]) : [0, 0, 0, 0];
            callbacks.forEach((receive) => receive(...rect));
          }
          pending.clear();
        });
      }
      const events = [
        ...(fresh ? layouts.values() : []),
        ...frame.events.filter(({ type }) => type !== "topLayout"),
      ];
      if (fresh) layouts.clear();
      await fabric.dispatchBatch(
        events.flatMap(({ tag, type, payload }) => {
          const node = nodes.get(tag) ?? previous.get(tag);
          return node ? [{ node, type, payload }] : [];
        }),
      );
      previous = nodes;
      return frame;
    }

    async function settle() {
      for (let attempt = 0; attempt < 8; attempt++) {
        await React.act(async () => jest.advanceTimersByTimeAsync(17));
        await packet();
      }
    }

    function mounted(name: string) {
      const node = find(name);
      if (!node) throw new Error("Missing committed host " + name);
      const rect = lastFrame.bounds[node.tag];
      if (!rect) throw new Error("Missing mounted View " + name);
      return { tag: node.tag, rect, text: lastFrame.textMetrics[node.tag] };
    }

    async function click(name: string, owner = name) {
      const {
        rect: [x, y, w, h],
      } = mounted(name);
      const target = mounted(owner).tag;
      const point: Point = [x + w / 2, y + h / 2];
      const down = await packet({ name: "down", point });
      await packet({ name: "up", point });
      expect(down.hitAncestors).toContain(target);
      expect(down.events).toEqual(
        expect.arrayContaining([expect.objectContaining({ type: "topPointerDown" })]),
      );
      await settle();
    }
    const expanded = () => find("trigger")?.props?.accessibilityState?.expanded;
    const right = ([x, , w]: Rect) => x + w;
    const center = ([, y, , h]: Rect) => y + h / 2;

    function check(phase: string, option = "selected") {
      const anchor = mounted("trigger");
      const value = mounted("value");
      const positioner = mounted("positioner");
      const popup = mounted("popup");
      const item = mounted("item-" + option);
      const selected = trial.line === 472 ? undefined : mounted("text-" + option);
      const hostText = selected ?? mounted("plain-" + option);
      const delta =
        trial.line === 472
          ? right(positioner.rect) - right(anchor.rect)
          : trial.line === 528
            ? center(hostText.rect) - center(value.rect)
            : trial.direction === "rtl"
              ? right(hostText.rect) - right(value.rect)
              : hostText.rect[0] - value.rect[0];
      samples.push({
        phase,
        side,
        focus: lastFrame.focus,
        anchor,
        value,
        item,
        hostText,
        positioner,
        popup,
        delta,
      });
      expect(expanded()).toBe(true);
      expect(value.text?.class).toBe("ReactTextView");
      expect(hostText.text?.class).toBe("ReactTextView");
      expect(
        new Set([anchor.tag, value.tag, item.tag, hostText.tag, popup.tag, positioner.tag]).size,
      ).toBe(6);
      expect(side).toBe("none");
      if (trial.line === 472) {
        expect(find("text-selected")).toBeFalsy();
        expect(find("item-selected")?.props?.accessibilityState?.selected).not.toBe(true);
      }
      if (trial.line === 336) {
        expect(item.rect[0] - popup.rect[0]).toBe(24);
      }
      if (trial.line === 410 || trial.line === 749) {
        expect(Math.abs(value.rect[2] - hostText.rect[2])).toBeGreaterThan(2);
      }
      if (trial.line === 749) expect(right(item.rect) - right(hostText.rect)).toBe(68);
      if (fault) expect(delta).toBe(fault === "origin-edge" ? 7 : 24);
      else expect(Math.abs(delta)).toBeLessThan(1);
      return value.tag;
    }

    try {
      dimensions();
      await React.act(async () =>
        fabric.renderer.render(
          <Fixture trial={trial} report={(open, reason) => changes.push({ open, reason })} />,
          surface,
          null,
          true,
        ),
      );
      await settle();
      if (trial.line === 528 || trial.line === 749) {
        expect(expanded()).toBe(false);
        await click("trigger");
      }
      if (trial.line === 528) {
        const value = check("first-open", "first");
        const escaped = await packet({ name: "escape" });
        expect(escaped.events).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              type: "topHardwareKey",
              payload: expect.objectContaining({ key: "Escape" }),
            }),
          ]),
        );
        await settle();
        expect(expanded()).toBe(false);
        await click("trigger");
        expect(check("after-escape", "first")).toBe(value);
        await click("text-selected", "item-selected");
        expect(expanded()).toBe(false);
        await click("trigger");
        expect(check("after-selection")).toBe(value);
        expect(mounted("text-selected").text?.text).toBe("Banana");
        expect(mounted("value").text?.text).toBe("banana");
        expect(find("item-selected")?.props?.accessibilityState?.selected).toBe(true);
        expect(changes.map(({ open }) => open)).toEqual([true, false, true, false, true]);
      } else {
        check("first-open");
        if (trial.line === 749) expect(changes.map(({ open }) => open)).toEqual([true]);
      }
    } finally {
      write(`${id}-${step}-send`, { action: { name: "done" } });
      write(id + "-summary", { trial, samples, changes });
    }
  },
);
