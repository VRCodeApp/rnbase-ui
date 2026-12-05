import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  type PopupWindowNode,
} from "#popup-window-fabric";

type Rect = [number, number, number, number];
type NativeEvent = { tag: number; type: string; payload: Record<string, unknown> };
type Reading = {
  focus: number;
  focusBefore: number;
  focusChanges: [number, number][];
  hit: number;
  heldTarget: number;
  bounds: Record<number, Rect>;
  identities: Record<number, { testID: string; focused: boolean; selected: boolean }>;
  events: NativeEvent[];
  editorText: string;
  optionFocusable?: boolean;
  targetFocusable?: boolean;
  targetClass?: string;
  input: { action?: string; x?: number; y?: number; downTime?: number };
};
let bounds: Reading["bounds"] = {};
const fabric = createPopupWindowHarness({
  getBoundingClientRect: (node) => bounds[node.tag] ?? [0, 0, 0, 0],
});
const { View, Text, TextInput } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const { replay } = require("#combobox-item-mouse-focus-observations")["251"] as {
  replay: {
    bounds: Record<Target | "row-0" | "popup" | "scroller", Rect>;
    packets: { action: Action; target?: Target; events: NativeEvent[] }[];
    tags: Record<"trigger" | "row-1" | "scroller" | "content", number>;
  };
};

const exchange = process.env.RNBASE_COMBOBOX_ITEM_MOUSE_FOCUS_EXCHANGE;
const poll = setTimeout;
const surface = 1;
const find = (id: string) => fabric.find(surface, id)!;
const editor = () => find("trigger");
const option = () => find("row-1");
const isOpen = () => editor().props?.accessibilityState?.expanded;
const selection = () => option()?.props?.accessibilityState?.selected;

function write(name: string, data: unknown) {
  const file = join(exchange!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(data));
  renameSync(file + ".tmp", file);
}

async function read(name: string): Promise<Reading> {
  const file = join(exchange!, name + ".json");
  const end = Date.now() + 60_000;
  while (!existsSync(file) && Date.now() < end) {
    await new Promise((resolve) => poll(resolve, 10));
  }
  return JSON.parse(readFileSync(file, "utf8"));
}

type Target = "trigger" | "row-1" | "after";
type Action = "settle" | "down" | "cancel" | "up";

describe("<Combobox.Item />", () => {
  it("prevents default on mousedown so pointer selection does not steal input focus", async () => {
    jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] });
    const activated: string[] = [];
    const selected: (string | null)[] = [];
    const downPrevented: boolean[] = [];
    let step = 0;
    const trace: unknown[] = [];
    let capture!: Reading;

    function snapshot() {
      return {
        open: isOpen(),
        editor: editor().props?.text,
        twoSelected: selection() ?? false,
        activated: [...activated],
        selected: [...selected],
        downPrevented: [...downPrevented],
      };
    }

    async function request(action: Action, id?: Target) {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(find("surface"), nodes, [
        "height",
        "onPointerCancel",
        "onPointerCancelCapture",
      ]);
      function removeRoleLabels(node: typeof tree) {
        // The Android classpath has the RN resource IDs but no string resources.
        delete node.props.role;
        delete node.props.accessibilityRole;
        node.children.forEach(removeRoleLabels);
      }
      removeRoleLabels(tree);
      const commands = fabric.dispatchCommand.mock.calls
        .filter(([, name]) => name === "focus" || name === "blur" || name === "setTextAndSelection")
        .map(([node, name, args]) => ({ tag: node.tag, name, args }));
      fabric.dispatchCommand.mockClear();
      const packet = `option-focus-${step++}`;
      write(packet + "-send", {
        action,
        target: id ? find(id).tag : undefined,
        editor: editor().tag,
        option: option()?.tag,
        tree,
        commands,
      });
      capture = await read(packet + "-receive");
      bounds = capture.bounds;
      const events = capture.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag);
        return node ? [{ node, type, payload }] : [];
      });
      await fabric.dispatchBatch(events);
      trace.push({ action, target: id, capture, commands, ...snapshot() });
      return capture;
    }

    async function frame() {
      await React.act(async () => {
        jest.advanceTimersByTime(17);
      });
    }

    async function settle(check?: (reading: Reading) => void) {
      await frame();
      const first = await request("settle");
      check?.(first);
      await frame();
      const reading = await request("settle");
      check?.(reading);
      return reading;
    }

    async function mouse(action: "down" | "cancel" | "up", target: Target) {
      const tag = find(target).tag;
      const reading = await request(action, target);
      expect(reading.hit).toBe(tag);
      return reading;
    }

    function noSelection() {
      expect(snapshot()).toMatchObject({
        open: true,
        editor: "",
        twoSelected: false,
        activated: [],
        selected: [],
      });
    }

    function focusStayedOnEditor(reading: Reading) {
      expect(reading.focusBefore).toBe(editor().tag);
      expect(reading.focus).toBe(editor().tag);
      expect(reading.focusChanges).toEqual([]);
      expect(reading.identities[editor().tag]).toMatchObject({ testID: "trigger", focused: true });
    }

    try {
      await React.act(async () =>
        fabric.renderer.render(
          <View testID="surface">
            <PortalHost>
              <Combobox.Root<string>
                defaultOpen
                onValueChange={(value) => selected.push(value)}
                onOpenChange={(open, details) => {
                  if (!open) details.preventUnmountOnClose();
                }}
              >
                <Combobox.Input testID="trigger" showSoftInputOnFocus={false} />
                <Combobox.Portal>
                  <Combobox.Positioner>
                    <Combobox.Popup testID="popup">
                      <Combobox.List testID="scroller" style={{ height: 100 }}>
                        <Combobox.Item testID="row-0" value="one" style={{ height: 35 }}>
                          <Text>one</Text>
                        </Combobox.Item>
                        <Combobox.Item
                          testID="row-1"
                          value="two"
                          style={{ height: 35 }}
                          onPointerDown={(event) => downPrevented.push(event.isDefaultPrevented())}
                          onClick={() => activated.push("two")}
                        >
                          <Text>two</Text>
                        </Combobox.Item>
                      </Combobox.List>
                    </Combobox.Popup>
                  </Combobox.Positioner>
                </Combobox.Portal>
              </Combobox.Root>
            </PortalHost>
            <TextInput testID="after" showSoftInputOnFocus={false} />
          </View>,
          surface,
          null,
          true,
        ),
      );

      if (!exchange) {
        const nodes = new Map([
          [replay.tags.trigger, editor()],
          [replay.tags["row-1"], option()],
          [replay.tags.scroller, find("scroller")],
          [replay.tags.content, find("scroller").children[0]],
        ]);
        bounds = Object.fromEntries(
          Object.entries(replay.bounds).map(([id, rect]) => [find(id).tag, rect]),
        );
        expect(option().props).toMatchObject({ focusable: false });
        for (const { action, target, events } of replay.packets) {
          await fabric.dispatchBatch(
            events.map(({ tag, type, payload }) => {
              const node = nodes.get(tag)!;
              const fields = { ...payload, target: node.tag };
              for (const field of ["touches", "changedTouches"]) {
                const touches = payload[field];
                if (Array.isArray(touches)) {
                  Object.assign(fields, {
                    [field]: touches.map((touch) => ({ ...touch, target: node.tag })),
                  });
                }
              }
              return { node, type, payload: fields };
            }),
          );
          await frame();
          if (target === "row-1" && action !== "up") noSelection();
        }
        expect(snapshot()).toMatchObject({
          editor: "two",
          twoSelected: true,
          activated: ["two"],
          selected: ["two"],
        });
        expect(
          fabric.dispatchCommand.mock.calls.some(
            ([host, name]) =>
              (host.tag === option().tag && name === "focus") ||
              (host.tag === editor().tag && name === "blur"),
          ),
        ).toBe(false);
        return;
      }

      await settle();
      await mouse("down", "trigger");
      await mouse("up", "trigger");
      expect((await settle()).focus).toBe(editor().tag);
      noSelection();

      const down = await mouse("down", "row-1");
      expect(down.targetClass).toBe("ReactViewGroup");
      expect(down.events).toContainEqual(
        expect.objectContaining({
          tag: option().tag,
          type: "topPointerDown",
          payload: expect.objectContaining({ pointerType: "mouse", button: 0, buttons: 1 }),
        }),
      );
      expect(down.heldTarget).toBe(option().tag);
      focusStayedOnEditor(down);
      await settle(focusStayedOnEditor);
      expect(capture.heldTarget).toBe(option().tag);
      expect(capture.editorText).toBe("");
      noSelection();

      const cancelled = await mouse("cancel", "row-1");
      expect(cancelled.input).toMatchObject({
        action: "ACTION_CANCEL",
        downTime: down.input.downTime,
      });
      expect(cancelled.events).toContainEqual(
        expect.objectContaining({
          tag: option().tag,
          type: "topPointerCancel",
          payload: expect.objectContaining({ pointerType: "mouse" }),
        }),
      );
      expect(cancelled.heldTarget).toBe(-1);
      focusStayedOnEditor(cancelled);
      expect(cancelled.events.map(({ type }) => type)).not.toContain("topClick");
      await settle(focusStayedOnEditor);
      noSelection();

      const retry = await mouse("down", "row-1");
      focusStayedOnEditor(retry);
      noSelection();
      await settle(focusStayedOnEditor);
      const up = await mouse("up", "row-1");
      expect(up.input).toMatchObject({ action: "ACTION_UP", downTime: retry.input.downTime });
      focusStayedOnEditor(up);
      expect(
        up.events.filter(({ type, tag }) => type === "topClick" && tag === option().tag),
      ).toHaveLength(1);
      await settle(focusStayedOnEditor);
      expect(capture.editorText).toBe("two");
      expect(capture.identities[option().tag]?.selected).toBe(true);
      expect(snapshot()).toMatchObject({
        open: false,
        editor: "two",
        twoSelected: true,
        activated: ["two"],
        selected: ["two"],
        downPrevented: [false, false],
      });

      const ordinaryDown = await mouse("down", "after");
      expect(ordinaryDown.targetClass).toBe("ReactEditText");
      expect(ordinaryDown.targetFocusable).toBe(true);
      focusStayedOnEditor(ordinaryDown);
      const ordinaryUp = await mouse("up", "after");
      expect(ordinaryUp.focusBefore).toBe(editor().tag);
      expect(ordinaryUp.focusChanges).toEqual([[editor().tag, find("after").tag]]);
      expect((await settle()).focus).toBe(find("after").tag);
    } finally {
      if (exchange) {
        write(`option-focus-${step}-send`, { action: "done" });
        write("option-focus-trace", trace);
      }
      await React.act(async () => fabric.renderer.stopSurface(surface));
      fabric.reset();
      fabric.dispatchCommand.mockClear();
      bounds = {};
      jest.useRealTimers();
    }
  }, 150_000);
});
