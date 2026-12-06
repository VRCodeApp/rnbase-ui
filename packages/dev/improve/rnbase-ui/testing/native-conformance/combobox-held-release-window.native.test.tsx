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

const exchange = process.env.RNBASE_COMBOBOX_HELD_RELEASE_EXCHANGE!;
const surface = 1;
type Point = [number, number];
type Reading = {
  bounds: Record<number, [number, number, number, number]>;
  identities: Record<number, { selected: boolean; focused: boolean }>;
  focus: number;
  editorIdentity?: number;
  editorText?: string;
  hit: number;
  input?: {
    point: Point;
    action: number;
    buttons: number;
    source: number;
    tool: number;
    downTime: number;
    heldBefore: boolean;
  };
  events: { tag: number; type: string; payload: Record<string, unknown> }[];
};
type Action =
  | { name: "settle" }
  | { name: "hover" | "down" | "move" | "up"; point: Point }
  | { name: "commit-text"; editor: number; text: string };
type Mode = "drag" | "click" | "bare";
const { cases, dragCases } = require("#combobox-held-release-cases") as {
  cases: { mode: Mode; title: string }[];
  dragCases: { line: number; title: string; inside: boolean; hover: boolean }[];
};
type Callback =
  | { name: "open"; open: boolean; reason: string; event: unknown }
  | { name: "highlight"; value: string | null; reason: string }
  | { name: "value"; value: string | string[] | null; reason: string; event: unknown }
  | {
      name: "input";
      value: string;
      reason: string;
      isItemPress: boolean;
      isCanceled: boolean;
      event: unknown;
    };

let bounds: Reading["bounds"] = {};
const fabric = createPopupWindowHarness({
  getBoundingClientRect: (node) => bounds[node.tag] ?? [0, 0, 0, 0],
});
const { View, Text } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const find = (testID: string) => fabric.find(surface, testID);
function tag(testID: string) {
  const host = find(testID);
  if (!host) throw new Error(`Missing committed host ${testID}`);
  return host.tag;
}

const values = ["apple", "apricot", "banana"];
function Fixture({
  mode,
  report,
  observe,
}: {
  mode: Mode;
  report: (event: Callback) => void;
  observe: (phase: "release" | "click", event: unknown) => void;
}) {
  return (
    <View testID="surface">
      <PortalHost>
        <Combobox.Root<string, true>
          multiple
          defaultOpen={mode !== "drag"}
          onOpenChange={(open, { reason, event }) => report({ name: "open", open, reason, event })}
          onItemHighlighted={(value, { reason }) =>
            report({ name: "highlight", value: value ?? null, reason })
          }
          onValueChange={(value, { reason, event }) =>
            report({ name: "value", value, reason, event })
          }
          onInputValueChange={(value, details) => {
            if (mode === "click" ? details.reason === "input-clear" : details.isItemPress)
              details.cancel();
            report({
              name: "input",
              value,
              reason: details.reason,
              isItemPress: !!details.isItemPress,
              isCanceled: details.isCanceled,
              event: details.event,
            });
          }}
        >
          <Combobox.Trigger testID="trigger">Open</Combobox.Trigger>
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup testID="popup">
                <Combobox.Input testID="editor" showSoftInputOnFocus={false} />
                <Combobox.List testID="scroller" style={{ height: 104, padding: 0 }}>
                  {values.map((value, index) => (
                    <Combobox.Item
                      key={value}
                      testID={`row-${index}`}
                      value={value}
                      style={({ highlighted }) => ({
                        height: 32,
                        borderBottomWidth: highlighted ? 2 : 0,
                      })}
                      onPointerUp={(event) => observe("release", event.nativeEvent)}
                      onClick={(event) => observe("click", event.nativeEvent)}
                    >
                      <Text>{value}</Text>
                    </Combobox.Item>
                  ))}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      </PortalHost>
    </View>
  );
}

function write(name: string, value: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read(name: string): Promise<Reading> {
  const file = join(exchange, name + ".json");
  const deadline = Date.now() + 135_000;
  while (!existsSync(file) && Date.now() < deadline) await wait(10);
  return JSON.parse(readFileSync(file, "utf8"));
}

function projectGeometry(tree: ReturnType<typeof projectPopupWindow>) {
  // The JVM receives RN classes without the AAR's accessibility strings.
  delete tree.props.accessibilityRole;
  delete tree.props.role;
  tree.children.forEach(projectGeometry);
}

beforeAll(async () => {
  write("scenarios", {
    ids: [
      ...cases.map(({ mode }) => `combobox-7793-${mode}`),
      ...dragCases.map(({ line }) => `combobox-trigger-${line}`),
    ],
  });
  await read("android-ready");
}, 145_000);
beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] });
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  bounds = {};
  jest.useRealTimers();
});

function center(testID: string): Point {
  const [x, y, width, height] = bounds[tag(testID)]!;
  expect(width).toBeGreaterThan(0);
  expect(height).toBeGreaterThan(0);
  return [x + width / 2, y + height / 2];
}

function phase(reading: Reading, event: string, masks: number, target: number) {
  expect(reading.hit).toBe(target);
  expect(reading.events).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        type: event,
        tag: target,
        payload: expect.objectContaining({ target, pointerType: "mouse", buttons: masks }),
      }),
    ]),
  );
}

function createExchange(id: string) {
  const trace: unknown[] = [];
  const callbacks: Callback[] = [];
  const observed: { phase: "release" | "click"; event: unknown }[] = [];
  let step = 0;
  let lastNodes = new Map<number, PopupWindowNode>();

  async function request(action: Action, label: string) {
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface")!, nodes, [
      "height",
      "width",
      "position",
      "top",
      "left",
      "right",
      "bottom",
    ]);
    projectGeometry(tree);
    const prefix = `${id}-${step++}`;
    const commands = takePopupFocusCommands(fabric, ["setTextAndSelection"]);
    write(prefix + "-send", { action, tree, commands });
    const reading = await read(prefix + "-receive");
    bounds = reading.bounds;
    for (const { tag: target, type, payload } of reading.events) {
      const node = nodes.get(target) ?? lastNodes.get(target);
      if (node) await fabric.dispatchNode(node, type, payload);
    }
    lastNodes = nodes;
    trace.push({
      label,
      action,
      commands,
      reading,
      callbacks: [...callbacks],
      observed: [...observed],
      optionHighlighted: find("row-0")?.props?.borderBottomWidth === 2,
      optionSelected: find("row-0")?.props?.accessibilityState?.selected === true,
    });
    return reading;
  }

  async function settle(label: string) {
    let result = await request({ name: "settle" }, label);
    for (let frame = 0; frame < 3; frame++) {
      await React.act(async () => jest.advanceTimersByTime(17));
      result = await request({ name: "settle" }, `${label} frame ${frame}`);
    }
    return result;
  }

  function finish() {
    write(`${id}-${step}-send`, { action: { name: "done" } });
    write(`${id}-observations`, trace);
  }
  return { callbacks, observed, request, settle, finish };
}

it.each(cases)(
  "$title",
  async ({ mode }) => {
    const id = `combobox-7793-${mode}`;
    const { callbacks, observed, request, settle, finish } = createExchange(id);
    try {
      await React.act(async () =>
        fabric.renderer.render(
          <Fixture
            mode={mode}
            report={(event) => callbacks.push(event)}
            observe={(phase, event) => observed.push({ phase, event })}
          />,
          surface,
          null,
          true,
        ),
      );
      await settle("mount public Combobox");
      let triggerPress: Reading | undefined;
      if (mode === "drag") {
        const point = center("trigger");
        await request({ name: "hover", point }, "hover trigger");
        triggerPress = await request({ name: "down", point }, "press trigger and hold");
        phase(triggerPress, "topPointerDown", 1, tag("trigger"));
        expect(triggerPress.input).toMatchObject({
          point,
          action: 0,
          buttons: 1,
          source: 8194,
          tool: 3,
          heldBefore: false,
        });
        expect(callbacks).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ name: "open", open: true, reason: "trigger-press" }),
          ]),
        );
      }
      let opened = await settle("popup initial focus");
      const editor = tag("editor");
      if (mode !== "drag") {
        const point = center("editor");
        await request({ name: "hover", point }, "hover the pre-open editor");
        const down = await request({ name: "down", point }, "press the pre-open editor");
        const up = await request({ name: "up", point }, "finish the editor click");
        phase(down, "topPointerDown", 1, editor);
        phase(up, "topPointerUp", 0, editor);
        opened = await settle("editor focused after completed click");
      }
      expect(opened.focus).toBe(editor);
      const editorIdentity = opened.editorIdentity;
      expect(editorIdentity).toBeDefined();
      await request({ name: "commit-text", editor, text: "app" }, "type app in stock editor");
      const filtered = await settle("filter committed");
      expect(filtered).toMatchObject({ focus: editor, editorIdentity, editorText: "app" });

      const apple = tag("row-0");
      const applePoint = center("row-0");
      const move = await request(
        { name: mode === "drag" ? "move" : "hover", point: applePoint },
        "move over apple",
      );
      phase(move, "topPointerMove", mode === "drag" ? 1 : 0, apple);
      if (triggerPress)
        expect(move.input).toMatchObject({
          point: applePoint,
          action: 2,
          buttons: 1,
          heldBefore: true,
          downTime: triggerPress.input!.downTime,
        });
      expect(find("row-0")?.props?.borderBottomWidth).toBe(2);
      expect(callbacks).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ name: "highlight", value: "apple", reason: "pointer" }),
        ]),
      );
      expect(move).toMatchObject({ focus: editor, editorIdentity, editorText: "app" });
      expect(callbacks.filter(({ name }) => name === "value")).toEqual([]);
      expect(find("row-0")?.props?.accessibilityState?.selected).toBeFalsy();
      callbacks.length = 0;

      const directPress =
        mode === "click"
          ? await request({ name: "down", point: applePoint }, "press apple directly")
          : undefined;
      if (directPress) phase(directPress, "topPointerDown", 1, apple);
      const release = await request({ name: "up", point: applePoint }, "release at apple");
      const final = await settle("settle after release");
      expect(release.hit).toBe(apple);
      expect(release.input).toMatchObject({
        point: applePoint,
        action: 1,
        buttons: 0,
        heldBefore: mode !== "bare",
      });
      const press = triggerPress ?? directPress;
      if (press) expect(release.input?.downTime).toBe(press.input?.downTime);
      expect(final).toMatchObject({ focus: editor, editorIdentity, editorText: "app" });
      if (mode === "bare") {
        expect(
          release.events.filter(({ type }) => type === "topPointerUp" || type === "topClick"),
        ).toEqual([]);
        expect(callbacks.filter(({ name }) => name === "value" || name === "input")).toEqual([]);
        expect(find("row-0")?.props?.accessibilityState?.selected).toBeFalsy();
      } else {
        phase(release, "topPointerUp", 0, apple);
        expect(find("row-0")?.props?.accessibilityState?.selected).toBe(true);
        expect(find("row-0")?.props?.borderBottomWidth).toBe(2);
        expect(final.identities[apple]?.selected).toBe(true);
        const changes = callbacks.filter(
          (callback) => callback.name === "value" || callback.name === "input",
        );
        expect(changes).toHaveLength(2);
        expect(changes).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ name: "value", value: ["apple"], reason: "item-press" }),
            expect.objectContaining({
              name: "input",
              value: "",
              reason: "input-clear",
              isItemPress: true,
              isCanceled: true,
            }),
          ]),
        );
        const source = observed.find(
          ({ phase }) => phase === (mode === "drag" ? "release" : "click"),
        )?.event;
        expect(source).toBeDefined();
        for (const change of changes) expect(change.event === source).toBe(true);
      }
    } finally {
      finish();
    }
  },
  170_000,
);

function TriggerDrag({ inside, report }: { inside: boolean; report: (change: Callback) => void }) {
  const input = <Combobox.Input testID="editor" showSoftInputOnFocus={false} />;
  return (
    <View testID="surface">
      <PortalHost>
        <Combobox.Root<string>
          onOpenChange={(open, { reason, event }) => report({ name: "open", open, reason, event })}
          onItemHighlighted={(value, { reason }) =>
            report({ name: "highlight", value: value ?? null, reason })
          }
          onValueChange={(value, { reason, event }) =>
            report({ name: "value", value, reason, event })
          }
          onInputValueChange={(value, details) =>
            report({
              name: "input",
              value,
              reason: details.reason,
              event: details.event,
              isItemPress: !!details.isItemPress,
              isCanceled: details.isCanceled,
            })
          }
        >
          {!inside && input}
          <Combobox.Trigger testID="trigger">Open</Combobox.Trigger>
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup testID="popup">
                {inside && input}
                <Combobox.List testID="scroller" style={{ height: 104 }}>
                  {["alpha", "beta"].map((value) => (
                    <Combobox.Item
                      key={value}
                      value={value}
                      testID={value}
                      style={({ highlighted }) => ({
                        height: 32,
                        borderBottomWidth: highlighted ? 2 : 0,
                      })}
                    >
                      <Text>{value === "alpha" ? "Alpha" : "Beta"}</Text>
                    </Combobox.Item>
                  ))}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      </PortalHost>
    </View>
  );
}

it.each(dragCases)(
  "$title",
  async ({ line, inside, hover }) => {
    const { callbacks, request, settle, finish } = createExchange(`combobox-trigger-${line}`);
    try {
      await React.act(async () =>
        fabric.renderer.render(
          <TriggerDrag inside={inside} report={(change) => callbacks.push(change)} />,
          surface,
          null,
          true,
        ),
      );
      await settle("closed");
      const trigger = tag("trigger");
      const start = center("trigger");
      await request({ name: "hover", point: start }, "hover trigger");
      const down = await request({ name: "down", point: start }, "hold trigger");
      phase(down, "topPointerDown", 1, trigger);
      const opened = await settle("popup mounted");
      const editor = tag("editor");
      expect(opened.focus).toBe(editor);
      const beta = tag("beta");
      const point = center("beta");
      if (hover) {
        const moved = await request({ name: "move", point }, "drag to Beta");
        phase(moved, "topPointerMove", 1, beta);
        expect(moved.input?.downTime).toBe(down.input?.downTime);
        expect(find("beta")?.props?.borderBottomWidth).toBe(2);
        expect(callbacks).toContainEqual({ name: "highlight", value: "beta", reason: "pointer" });
      } else {
        expect(find("beta")?.props?.borderBottomWidth).toBe(0);
      }
      expect(callbacks.filter(({ name }) => name === "value")).toEqual([]);
      const up = await request({ name: "up", point }, "release at Beta");
      phase(up, "topPointerUp", 0, beta);
      expect(up.input).toMatchObject({ heldBefore: true, downTime: down.input?.downTime });
      const final = await settle("after release");
      const valueChanges = callbacks.filter(({ name }) => name === "value");
      if (hover) {
        const release = up.events.find(({ type }) => type === "topPointerUp")!.payload;
        expect(valueChanges).toEqual([
          { name: "value", value: "beta", reason: "item-press", event: release },
        ]);
        expect(callbacks.filter(({ name }) => name === "open")).toEqual([
          expect.objectContaining({ open: true, reason: "trigger-press" }),
          expect.objectContaining({ open: false, reason: "item-press", event: release }),
        ]);
        expect(find("trigger")?.props?.accessibilityState?.expanded).toBe(false);
        const ordered = callbacks
          .filter(({ name }) => name !== "highlight")
          .map(({ name, reason }) => [name, reason]);
        expect(ordered).toEqual(
          inside
            ? [
                ["open", "trigger-press"],
                ["input", "none"],
                ["value", "item-press"],
                ["open", "item-press"],
              ]
            : [
                ["open", "trigger-press"],
                ["value", "item-press"],
                ["input", "item-press"],
                ["open", "item-press"],
              ],
        );
        if (!inside)
          expect(final).toMatchObject({
            focus: editor,
            editorIdentity: opened.editorIdentity,
            editorText: "beta",
          });
      } else {
        expect(valueChanges).toEqual([]);
        expect(
          callbacks.some((change) => change.name === "highlight" && change.value === "beta"),
        ).toBe(false);
      }
    } finally {
      finish();
    }
  },
  170_000,
);
