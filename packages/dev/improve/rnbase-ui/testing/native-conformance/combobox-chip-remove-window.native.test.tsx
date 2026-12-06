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
  inputKey?: { keyCode: number; action: number; source: number };
  tapInput?: { point: Point; source: number; tool: number; action: number; downTime: number };
  events: {
    tag: number;
    type: string;
    projectedInitialText?: boolean;
    primaryPressRoute?: number;
    payload: Record<string, unknown>;
  }[];
};

const imperativeFocus = process.env.RNBASE_COMBOBOX_CHIP_REMOVE_IMPERATIVE_FOCUS !== "false";
let bounds: Frame["bounds"] = {};
const fabric = createPopupWindowHarness({
  viewFocus: imperativeFocus,
  imperativeEvents: imperativeFocus,
  getBoundingClientRect: ({ tag }) => bounds[tag] ?? [0, 0, 0, 0],
});
const { NativeModules, Pressable, TextInput, View, findNodeHandle } =
  require("react-native") as typeof import("react-native");
const legacyMouse = process.env.RNBASE_COMBOBOX_CHIP_REMOVE_LEGACY_MOUSE === "1";
let mouseStart: Frame["events"][number] | undefined;
Object.defineProperty(NativeModules, "RnbaseMouseModifiers", {
  configurable: true,
  value: legacyMouse
    ? {}
    : {
        getPrimaryPressRoute(surface: number, target: number, pointer: number, time: number) {
          const payload = mouseStart?.payload;
          return payload?.targetSurface === surface &&
            payload.target === target &&
            payload.identifier === pointer &&
            payload.timestamp === time
            ? (mouseStart?.primaryPressRoute ?? 0)
            : 0;
        },
      },
});
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const exchange = process.env.RNBASE_COMBOBOX_CHIP_REMOVE_EXCHANGE!;
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const cases = require("#combobox-chip-remove-cases") as {
  name: string;
  id: string;
  editor: string;
  action: string;
  source: string;
}[];
type Scene = (typeof cases)[number];

type Calls = ReturnType<typeof collectCalls>;

function collectCalls() {
  return {
    open: [] as { open: boolean; reason: string; event: unknown }[],
    value: [] as { value: string[]; reason: string; canceled: boolean; event: unknown }[],
    remove: [] as unknown[],
    keys: [] as string[],
    initial: [] as (string | null)[],
    chipClicks: [] as { target: ReturnType<typeof findNodeHandle>; event: unknown }[],
    chipKeys: [] as { target: ReturnType<typeof findNodeHandle>; event: unknown }[],
    inputFocus: [] as unknown[],
    inputBlur: [] as unknown[],
  };
}

function Fixture({
  scene,
  calls,
  editorRef,
  removeRef,
}: {
  scene: Scene;
  calls: Calls;
  removeRef: React.RefObject<React.ComponentRef<typeof Combobox.ChipRemove> | null>;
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
    <Combobox.Chip
      key={item}
      testID={`chip-${item}`}
      onClick={
        scene.action === "propagation"
          ? (event) =>
              calls.chipClicks.push({
                target: findNodeHandle(event.currentTarget),
                event: event.nativeEvent,
              })
          : undefined
      }
      onKeyDown={
        scene.action === "propagation"
          ? (event) =>
              calls.chipKeys.push({
                target: findNodeHandle(event.currentTarget),
                event: event.nativeEvent,
              })
          : undefined
      }
    >
      {item}
      <Combobox.ChipRemove
        ref={scene.action === "propagation" ? removeRef : undefined}
        testID={`remove-${item}`}
        onClick={(event) => {
          calls.remove.push(event.nativeEvent);
          if (scene.id === "caller-stop") event.stopPropagation();
        }}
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
            if (scene.action === "propagation" && scene.id !== "stop") details.allowPropagation();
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
                <Combobox.Popup
                  testID="popup"
                  initialFocus={
                    scene.action === "opening-method"
                      ? (method) => {
                          calls.initial.push(method);
                          return false;
                        }
                      : undefined
                  }
                >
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

function RemovalKeyFixture({
  scene,
  calls,
  removeRef,
}: {
  scene: Scene;
  calls: Calls;
  removeRef: React.RefObject<React.ComponentRef<typeof Combobox.ChipRemove> | null>;
}) {
  const custom = scene.action === "custom";
  const readOnly = scene.id.startsWith("124") || (custom && scene.id === "readonly");
  const multipleChips = scene.id === "369";
  return (
    <View testID="surface">
      {scene.id === "124-selected" && <TextInput testID="outside" showSoftInputOnFocus={false} />}
      <Combobox.Root<string, true>
        multiple
        readOnly={readOnly}
        disabled={custom && scene.id === "disabled"}
        defaultValue={
          scene.id === "124" ? undefined : multipleChips ? ["apple", "banana"] : ["apple"]
        }
        onValueChange={(value, details) =>
          calls.value.push({
            value,
            reason: details.reason,
            canceled: details.isCanceled,
            event: details.event,
          })
        }
      >
        <Combobox.Chips testID="chips">
          <Combobox.Chip testID="chip-apple">
            apple
            <Combobox.ChipRemove
              ref={removeRef}
              {...(custom && { nativeButton: false, render: <View /> })}
              testID="remove-apple"
              onKeyDown={
                scene.id === "caller-veto"
                  ? (event) => {
                      calls.keys.push(event.nativeEvent.key);
                      event.preventBaseUIHandler();
                    }
                  : undefined
              }
            />
          </Combobox.Chip>
          {multipleChips && <Combobox.Chip>banana</Combobox.Chip>}
        </Combobox.Chips>
      </Combobox.Root>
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
    imperativeFocus,
    observeMousePress: true,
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
    const removeRef = React.createRef<React.ComponentRef<typeof Combobox.ChipRemove>>();
    const parts = [
      "input",
      "popup",
      "list",
      "option-apple",
      "option-banana",
      "chip-apple",
      "chips",
      "remove-apple",
      "trigger",
      "outside",
    ];
    const watched = new Set<number>();
    let step = 0;

    async function packet(
      label: string,
      options: {
        action?: string;
        point?: Point;
        target?: number;
        mouse?: boolean;
        key?: string;
      } = {},
    ) {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(
        find("surface")!,
        nodes,
        ["targetTag", "targetDisabled", "focusNonTabStop", "focusDisabledRadio"],
        ["RnbaseDisabledFocusRegistration"],
      );
      const tags = Object.fromEntries(
        parts.flatMap((part) => {
          const host = find(part);
          return host ? [[part, host.tag]] : [];
        }),
      );
      Object.values(tags).forEach((tag) => watched.add(tag));
      const prefix = `${name}-${step++}`;
      const commands = takePopupFocusCommands(fabric, [
        "setTextAndSelection",
        "focusTarget",
        "blurRadioTarget",
      ]);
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
        traceInputKey: ["keyboard", "propagation", "custom"].includes(scene.action),
        absoluteDismissControls: [...nodes].flatMap(([tag, node]) => {
          const props = node.props as Record<string, unknown> | undefined;
          return props?.position === "absolute" && props.width === 1 && props.height === 1
            ? [tag]
            : [];
        }),
      });
      const frame = await read(prefix + "-receive");
      bounds = frame.bounds;
      mouseStart = frame.events.find(({ type }) => type === "topTouchStart");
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

    async function tap(part: string, device = source, hitPart = part) {
      const tag = find(part)!.tag;
      const hit = find(hitPart)!.tag;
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
        expect(phase.frame.hit).toBe(hit);
        expect(phase.frame.tapInput).toMatchObject({
          point,
          action,
          source: device === "mouse" ? 8194 : 4098,
          tool: device === "mouse" ? 3 : 1,
          downTime: down.frame.tapInput!.downTime,
        });
        expect(phase.frame.events).toContainEqual(
          expect.objectContaining({
            tag: hit,
            type: action === 0 ? "topTouchStart" : "topTouchEnd",
          }),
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
          scene.action === "keyboard" || scene.action === "custom" ? (
            <RemovalKeyFixture scene={scene} calls={calls} removeRef={removeRef} />
          ) : (
            <Fixture scene={scene} calls={calls} editorRef={editorRef} removeRef={removeRef} />
          ),
          surface,
          null,
          true,
        ),
      );
      let before = await packet("initial");
      if (scene.action === "custom") {
        const removeTag = before.tags["remove-apple"];
        const remove = removeRef.current!;
        expect(findNodeHandle(remove)).toBe(removeTag);
        // The pinned test dispatches both events directly to the custom button.
        const click = { target: removeTag, detail: 1, button: 0, type: "click" };
        const key = { target: removeTag, key: "Enter", code: "Enter" };
        const target = find("remove-apple")!;
        await fabric.dispatchNode(target, "topClick", click);
        await packet("directed click");
        await fabric.dispatchNode(target, "topKeyDown", key);
        await packet("directed Enter");
        const editable = scene.id === "editable";
        expect(calls.value).toEqual(
          editable
            ? [click, key].map((event) => ({
                event,
                reason: "chip-remove-press",
                value: [],
                canceled: false,
              }))
            : [],
        );
        const contact = await tap(
          "remove-apple",
          "mouse",
          scene.id === "disabled" ? "chips" : "remove-apple",
        );
        await React.act(async () => remove.focus());
        const focused = await packet("focus custom remove through ref");
        const down = await packet("Enter down", { action: "key-down", key: "Enter" });
        const up = await packet("Enter up", { action: "key-up", key: "Enter" });
        expect(down.frame.inputKey).toMatchObject({ keyCode: 66, action: 0, source: 257 });
        expect(up.frame.inputKey).toMatchObject({ keyCode: 66, action: 1, source: 257 });
        if (scene.id === "readonly") expect(focused.frame.focus).toBe(removeTag);
        if (scene.id === "disabled") expect(focused.frame.focus).not.toBe(removeTag);
        if (editable) {
          const release = contact.up.frame.events.find(
            (e) => e.tag === removeTag && e.type === "topTouchEnd",
          );
          expect(release).toBeDefined();
          expect(calls.value[2].event).toEqual(release!.payload);
        } else expect(calls.value).toEqual([]);
        return;
      }
      if (scene.action === "keyboard") {
        const remove = removeRef.current!;
        const tag = before.tags["remove-apple"];
        expect(findNodeHandle(remove)).toBe(tag);
        const identity = node(before.frame, tag)!.identity;
        if (scene.id === "124-selected") {
          const outside = await packet("focus the other editor", {
            action: "focus",
            target: before.tags.outside,
          });
          expect(outside.frame.focus).toBe(before.tags.outside);
        }
        await React.act(async () => remove.focus());
        const focused = await packet("focus removal button through public ref");
        expect(focused.frame.focus).toBe(tag);
        if (scene.id === "369") {
          await packet("ArrowDown down", { action: "key-down", key: "ArrowDown" });
          const arrow = await packet("ArrowDown up", { action: "key-up", key: "ArrowDown" });
          expect(values()).toEqual([]);
          expect(arrow.frame.focus).toBe(tag);
        }
        const key = scene.id === "369" ? " " : "Enter";
        const keyCode = key === " " ? 62 : 66;
        const down = await packet("activation down", { action: "key-down", key });
        const up = await packet("activation up", { action: "key-up", key });
        expect(down.frame.inputKey).toMatchObject({ keyCode, action: 0, source: 257 });
        expect(up.frame.inputKey).toMatchObject({ keyCode, action: 1, source: 257 });
        expect(removeRef.current).toBe(remove);
        expect(node(up.frame, tag)?.identity).toBe(identity);
        expect(up.frame.focus).toBe(tag);
        if (scene.id === "editable" || scene.id === "369") {
          expect(values()).toEqual([
            [scene.id === "369" ? ["banana"] : [], "chip-remove-press", false],
          ]);
          expect(calls.value[0].event).toEqual(
            down.frame.events.find((event) => event.tag === tag && event.type === "topKeyDown")
              ?.payload,
          );
        } else {
          expect(values()).toEqual([]);
          if (scene.id === "caller-veto") expect(calls.keys).toEqual(["Enter"]);
        }
        return;
      }
      if (scene.action === "propagation") {
        const chipTag = before.tags["chip-apple"];
        const tag = before.tags["remove-apple"];
        const { up } = await tap("remove-apple");
        const release = up.frame.events.find(
          (event) => event.type === "topTouchEnd" && event.tag === tag,
        );
        expect(release).toBeDefined();
        const remove = removeRef.current!;
        await React.act(async () => remove.focus());
        const focused = await packet("focus removal button for Enter");
        expect(focused.frame.focus).toBe(tag);
        const down = await packet("Enter down", { action: "key-down", key: "Enter" });
        await packet("Enter up", { action: "key-up", key: "Enter" });
        const key = down.frame.events.find(
          (event) => event.type === "topKeyDown" && event.tag === tag,
        );
        expect(key).toBeDefined();
        expect(calls.remove).toEqual([release!.payload]);
        expect(calls.value.map(({ event }) => event)).toEqual([release!.payload, key!.payload]);
        expect(calls.chipKeys.map(({ target }) => target)).toEqual(
          scene.id === "stop" ? [] : [chipTag],
        );
        if (scene.id !== "stop") expect(calls.chipKeys[0].event).toBe(calls.value[1].event);
        expect(calls.chipClicks.map(({ target }) => target)).toEqual(
          scene.id === "allow" ? [chipTag] : [],
        );
        if (scene.id === "allow") expect(calls.chipClicks[0].event).toBe(calls.value[0].event);
        return;
      }
      if (scene.action === "opening-method") {
        const { after } = await tap("trigger");
        const pointerEvents = process.env.RNBASE_COMBOBOX_CHIP_REMOVE_POINTER_EVENTS !== "0";
        expect(calls.initial).toEqual([legacyMouse && !pointerEvents ? "touch" : source]);
        expect(after.frame.popupVisible && after.frame.listVisible).toBe(true);
        expect(opens()).toEqual([[true, "trigger-press"]]);
        return;
      }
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
