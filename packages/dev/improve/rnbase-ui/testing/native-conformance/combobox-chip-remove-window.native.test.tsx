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
type Frame = {
  bounds: Record<number, [number, number, number, number]>;
  hit: number;
  focus: number;
  popupVisible: boolean;
  listVisible: boolean;
  nodes: { tag: number; identity: number; selected: boolean; shown: boolean; viewClass: string }[];
  tapInput?: { point: Point; source: number; tool: number; action: number; downTime: number };
  events: {
    tag: number;
    type: string;
    projectedInitialText?: boolean;
    payload: Record<string, unknown>;
  }[];
};

let bounds: Frame["bounds"] = {};
const fabric = createPopupWindowHarness({
  viewFocus: true,
  getBoundingClientRect: ({ tag }) => bounds[tag] ?? [0, 0, 0, 0],
});
const { Pressable, View, findNodeHandle } =
  require("react-native") as typeof import("react-native");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const exchange = process.env.RNBASE_COMBOBOX_CHIP_REMOVE_EXCHANGE!;
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const scenes = [
  { id: "235", editor: "inside", action: "remove" },
  { id: "202", editor: "outside", action: "remove" },
  { id: "181", editor: "standalone", action: "remove" },
  { id: "veto", editor: "inside", action: "veto" },
  { id: "outside", editor: "inside", action: "outside" },
] as const;
type Scene = (typeof scenes)[number];
const filter = new RegExp(process.env.RNBASE_COMBOBOX_CHIP_REMOVE_FILTER ?? ".");
const cases = scenes
  .flatMap((scene) =>
    ["touch", "mouse"].map((source) => ({ ...scene, source, name: `${scene.id}-${source}` })),
  )
  .filter(({ name }) => filter.test(name));

type Calls = ReturnType<typeof collectCalls>;

function collectCalls() {
  return {
    open: [] as { open: boolean; reason: string; event: unknown }[],
    value: [] as { value: string[]; reason: string; canceled: boolean; event: unknown }[],
    remove: [] as unknown[],
    inputFocus: [] as unknown[],
    inputBlur: [] as unknown[],
  };
}

function Fixture({
  scene,
  calls,
  editorRef,
}: {
  scene: Scene;
  calls: Calls;
  editorRef: React.RefObject<React.ComponentRef<typeof Combobox.Input> | null>;
}) {
  const editor = (
    <Combobox.Input
      ref={editorRef}
      testID="input"
      showSoftInputOnFocus={false}
      onFocus={(event) => calls.inputFocus.push(event.nativeEvent)}
      onBlur={(event) => calls.inputBlur.push(event.nativeEvent)}
    />
  );
  const removeChip = (item: string) => (
    <Combobox.Chip key={item} testID={`chip-${item}`}>
      {item}
      <Combobox.ChipRemove
        testID={`remove-${item}`}
        onClick={(event) => calls.remove.push(event.nativeEvent)}
      />
    </Combobox.Chip>
  );
  const option = (item: string) => (
    <Combobox.Item key={item} value={item} testID={`option-${item}`}>
      {item}
    </Combobox.Item>
  );
  const trigger = <Combobox.Trigger testID="trigger">Open</Combobox.Trigger>;
  return (
    <View testID="surface">
      <PortalHost>
        <Combobox.Root<string, true>
          items={scene.editor === "standalone" ? undefined : ["apple", "banana"]}
          multiple
          defaultValue={["apple"]}
          onOpenChange={(open, { reason, event }) => calls.open.push({ open, reason, event })}
          onValueChange={(value, details) => {
            if (scene.action === "veto" && details.reason === "chip-remove-press") details.cancel();
            calls.value.push({
              value,
              reason: details.reason,
              canceled: details.isCanceled,
              event: details.event,
            });
          }}
        >
          {scene.editor !== "inside" && editor}
          {scene.editor === "outside" && trigger}
          <Combobox.Chips testID="chips">
            {scene.editor === "inside" ? (
              <Combobox.Value>{(values: string[]) => values.map(removeChip)}</Combobox.Value>
            ) : (
              removeChip("apple")
            )}
          </Combobox.Chips>
          {scene.editor === "inside" && trigger}
          {scene.editor !== "standalone" && (
            <Combobox.Portal>
              <Combobox.Positioner>
                <Combobox.Popup testID="popup">
                  {scene.editor === "inside" && editor}
                  <Combobox.List testID="list">
                    {scene.editor === "inside" ? option : [option("apple"), option("banana")]}
                  </Combobox.List>
                </Combobox.Popup>
              </Combobox.Positioner>
            </Combobox.Portal>
          )}
        </Combobox.Root>
        {scene.action === "outside" && <Pressable testID="outside" onPress={() => {}} />}
      </PortalHost>
    </View>
  );
}

function write(name: string, data: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(data));
  renameSync(path + ".tmp", path);
}

async function read(name: string): Promise<Frame> {
  const path = join(exchange, name + ".json");
  const deadline = Date.now() + 120_000;
  while (!existsSync(path) && Date.now() < deadline) await wait(10);
  if (!existsSync(path)) throw new Error(`Android did not send ${name}`);
  return JSON.parse(readFileSync(path, "utf8"));
}

async function settle() {
  await React.act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
}

beforeAll(() =>
  write("scenarios", {
    ids: cases.map(({ name }) => name),
    pointerEvents: process.env.RNBASE_COMBOBOX_CHIP_REMOVE_POINTER_EVENTS !== "0",
  }),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  bounds = {};
});

it.each(cases)(
  "$name",
  async (scene) => {
    const { name, source } = scene;
    const trace: unknown[] = [];
    const calls = collectCalls();
    const editorRef = React.createRef<React.ComponentRef<typeof Combobox.Input>>();
    const parts = [
      "input",
      "popup",
      "list",
      "option-apple",
      "option-banana",
      "chip-apple",
      "remove-apple",
      "trigger",
      "outside",
    ];
    const watched = new Set<number>();
    let step = 0;

    async function packet(
      label: string,
      options: { action?: string; point?: Point; target?: number; mouse?: boolean } = {},
    ) {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(find("surface")!, nodes);
      const tags = Object.fromEntries(
        parts.flatMap((part) => {
          const host = find(part);
          return host ? [[part, host.tag]] : [];
        }),
      );
      Object.values(tags).forEach((tag) => watched.add(tag));
      const prefix = `${name}-${step++}`;
      const commands = takePopupFocusCommands(fabric, ["setTextAndSelection"]);
      write(prefix + "-send", {
        tree,
        commands,
        ...options,
        input: tags.input,
        popup: tags.popup,
        list: tags.list,
        inspect: [...watched],
        traceMouse: true,
        traceChipRemove: true,
        absoluteDismissControls: [...nodes].flatMap(([tag, node]) => {
          const props = node.props as Record<string, unknown> | undefined;
          return props?.position === "absolute" && props.width === 1 && props.height === 1
            ? [tag]
            : [];
        }),
      });
      const frame = await read(prefix + "-receive");
      bounds = frame.bounds;
      await fabric.dispatchBatch(
        frame.events.flatMap(({ tag, type, payload, projectedInitialText }) => {
          const node = nodes.get(tag);
          return node && !projectedInitialText ? [{ node, type, payload }] : [];
        }),
      );
      await settle();
      const result = {
        label,
        tags,
        frame,
        commands,
        calls: Object.fromEntries(Object.entries(calls).map(([key, value]) => [key, [...value]])),
      };
      trace.push(result);
      return result;
    }

    async function tap(part: string, device = source) {
      const tag = find(part)!.tag;
      const [x, y, width, height] = bounds[tag];
      expect(width).toBeGreaterThan(0);
      expect(height).toBeGreaterThan(0);
      const point: Point = [x + width / 2, y + height / 2];
      if (device === "mouse") await packet(`${part} hover`, { action: "mouse-hover", target: tag });
      const down = await packet(`${part} down`, {
        action: "tap-down",
        point,
        mouse: device === "mouse",
      });
      const up = await packet(`${part} up`, { action: "tap-up", point, mouse: device === "mouse" });
      for (const [action, phase] of [down, up].entries()) {
        expect(phase.frame.hit).toBe(tag);
        expect(phase.frame.tapInput).toMatchObject({
          point,
          action,
          source: device === "mouse" ? 8194 : 4098,
          tool: device === "mouse" ? 3 : 1,
          downTime: down.frame.tapInput!.downTime,
        });
        expect(phase.frame.events).toContainEqual(
          expect.objectContaining({ tag, type: action === 0 ? "topTouchStart" : "topTouchEnd" }),
        );
      }
      return { down, up, after: await packet(`${part} settled`) };
    }

    const node = (frame: Frame, tag: number) => frame.nodes.find((entry) => entry.tag === tag);
    const values = () =>
      calls.value.map(({ value, reason, canceled }) => [value, reason, canceled]);
    const opens = () => calls.open.map(({ open, reason }) => [open, reason]);

    try {
      await React.act(async () =>
        fabric.renderer.render(
          <Fixture scene={scene} calls={calls} editorRef={editorRef} />,
          surface,
          null,
          true,
        ),
      );
      let before = await packet("initial");
      if (scene.editor !== "standalone") {
        await tap("trigger", "mouse");
        before = await packet("open before chip interaction");
        expect(before.frame.focus).toBe(before.tags.input);
        expect(before.frame.popupVisible && before.frame.listVisible).toBe(true);
        expect(node(before.frame, before.tags["option-apple"])).toMatchObject({
          selected: true,
          shown: true,
        });
        expect(opens()).toEqual([[true, "trigger-press"]]);
      }
      const inputRef = editorRef.current;
      const removeTag = before.tags["remove-apple"];
      const chipTag = before.tags["chip-apple"];
      if (scene.action === "outside") {
        const { after } = await tap("outside");
        expect(opens()).toEqual([
          [true, "trigger-press"],
          [false, "outside-press"],
        ]);
        expect(after.frame.popupVisible).toBe(false);
        expect(values()).toEqual([]);
        expect(calls.remove).toHaveLength(0);
        expect(node(after.frame, removeTag)).toBeDefined();
        return;
      }

      const { down, up, after } = await tap("remove-apple");
      const veto = scene.action === "veto";
      expect(down.calls.value).toEqual([]);
      expect(calls.remove).toHaveLength(1);
      expect(values()).toEqual([[[], "chip-remove-press", veto]]);
      const release = up.frame.events.find(
        ({ type, tag }) => type === "topTouchEnd" && tag === removeTag,
      );
      expect(release).toBeDefined();
      expect(calls.value[0].event).toEqual(release?.payload);
      expect(calls.value[0].event).toBe(calls.remove[0]);
      expect(editorRef.current).toBe(inputRef);
      expect(findNodeHandle(inputRef)).toBe(before.tags.input);
      expect(after.frame.focus).toBe(before.tags.input);
      expect(node(after.frame, before.tags.input)).toMatchObject({
        identity: node(before.frame, before.tags.input)!.identity,
        viewClass: "ReactEditText",
      });
      if (scene.editor === "standalone") {
        expect(opens()).toEqual([]);
        expect(after.frame.popupVisible).toBe(false);
        return;
      }
      expect(opens()).toEqual([[true, "trigger-press"]]);
      for (const { frame } of [down, up, after]) {
        expect(frame.focus).toBe(before.tags.input);
        expect(frame.popupVisible && frame.listVisible).toBe(true);
        expect(node(frame, before.tags.popup)?.identity).toBe(
          node(before.frame, before.tags.popup)!.identity,
        );
      }
      expect(calls.inputBlur).toHaveLength(0);
      expect(node(after.frame, before.tags["option-apple"])).toMatchObject({
        selected: veto,
        shown: true,
        identity: node(before.frame, before.tags["option-apple"])!.identity,
      });
      if (scene.editor === "inside" && !veto) {
        expect(find("remove-apple")).toBeUndefined();
        expect(node(after.frame, removeTag)).toBeUndefined();
        expect(node(after.frame, chipTag)).toBeUndefined();
        const selected = await tap("option-apple");
        expect(values()).toEqual([
          [[], "chip-remove-press", false],
          [["apple"], "item-press", false],
        ]);
        expect(node(selected.after.frame, before.tags["option-apple"])?.selected).toBe(true);
        expect(find("remove-apple")?.tag).not.toBe(removeTag);
      } else {
        expect(node(after.frame, removeTag)?.identity).toBe(
          node(before.frame, removeTag)!.identity,
        );
      }
    } finally {
      write(`${name}-${step}-send`, { action: "done" });
      write(`${name}-trace`, trace);
    }
  },
  300_000,
);
