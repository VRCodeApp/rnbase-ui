import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  type PopupWindowNode,
} from "#popup-window-fabric";

const fabric = createPopupWindowHarness({ getBoundingClientRect: () => [0, 0, 240, 48] });
const { View, Text } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const exchange = process.env.RNBASE_POPUP_IME_REOPEN_EXCHANGE!;
const surface = 1;
const find = (id: string) => fabric.find(surface, id);

const cases = ["before-down", "between-phases", "after-up", "reopen-while-held", "detached-editor"];
const filter = new RegExp(process.env.RNBASE_POPUP_IME_REOPEN_FILTER ?? ".");
const selectedCases = cases.filter((name) => filter.test(name));
const marked = [0, 1];
const unmarked = [-1, -1];
type Event = { tag: number; type: string; payload: Record<string, unknown> };
type EditorState = {
  identity?: number;
  tag?: number;
  attached?: boolean;
  focused?: boolean;
  mark?: number[];
  text?: string;
};
type Stage = {
  stage: "pre-ime" | "post-ime";
  action: "ACTION_DOWN" | "ACTION_UP";
  mark: number[];
  handled: boolean;
  focusBefore: number;
  focusAfter: number;
  downTime: number;
  device: number;
  flags: number;
};
type Reading = {
  focus: number;
  editor: EditorState;
  originalEditor: EditorState;
  before: EditorState;
  windowStages: Stage[];
  inputAction: { accepted?: boolean; downTime?: number; device?: number };
  events: Event[];
};

function write(name: string, value: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read(name: string): Promise<Reading> {
  const path = join(exchange, name + ".json");
  const deadline = Date.now() + 90_000;
  while (!existsSync(path) && Date.now() < deadline) await wait(10);
  return JSON.parse(readFileSync(path, "utf8"));
}

beforeAll(() => write("ime-scenarios", { ids: selectedCases }));

type Action = "focus" | "compose" | "finish" | "down" | "up" | "settle";

test.each(selectedCases)(
  "mounted Combobox IME Escape — %s",
  async (id) => {
    jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] });
    const popupEditor = id === "detached-editor";
    const changes: { open: boolean; reason: string; event: unknown }[] = [];
    const values: string[] = [];
    const trace: unknown[] = [];
    let step = 0;
    let setOpen!: React.Dispatch<React.SetStateAction<boolean>>;
    function Fixture() {
      const [open, updateOpen] = React.useState(true);
      const [draft, setDraft] = React.useState("");
      setOpen = updateOpen;
      return (
        <View testID="surface">
          <PortalHost>
            <Combobox.Root
              items={["あ", "い"]}
              open={open}
              inputValue={popupEditor ? undefined : draft}
              onOpenChange={(next, details) => {
                changes.push({ open: next, reason: details.reason, event: details.event });
                updateOpen(next);
              }}
              onInputValueChange={(value, details) => {
                values.push(value);
                // An application may retain a draft after closing its suggestions.
                if (!popupEditor && details.reason !== "input-clear") setDraft(value);
              }}
            >
              {popupEditor ? (
                <Combobox.Trigger>Open</Combobox.Trigger>
              ) : (
                <Combobox.Input testID="editor" showSoftInputOnFocus={false} />
              )}
              <Combobox.Portal>
                <Combobox.Positioner>
                  <Combobox.Popup testID="popup">
                    {popupEditor && <Combobox.Input testID="editor" showSoftInputOnFocus={false} />}
                    <Combobox.List>
                      {(item: string) => (
                        <Combobox.Item key={item} value={item}>
                          <Text>{item}</Text>
                        </Combobox.Item>
                      )}
                    </Combobox.List>
                  </Combobox.Popup>
                </Combobox.Positioner>
              </Combobox.Portal>
            </Combobox.Root>
          </PortalHost>
        </View>
      );
    }

    async function request(action: Action) {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(find("surface")!, nodes);
      const commands = fabric.dispatchCommand.mock.calls
        .filter(([, name]) =>
          ["focus", "blur", "setTextAndSelection", "focusPopupView"].includes(name),
        )
        .map(([node, name, args]) => ({ tag: node.tag, name, args }));
      fabric.dispatchCommand.mockClear();
      const packet = `${id}-${step++}`;
      write(packet + "-send", { action, editor: find("editor")?.tag, tree, commands });
      const reading = await read(packet + "-receive");
      await fabric.dispatchBatch(
        reading.events.flatMap(({ tag, type, payload }) => {
          const node = nodes.get(tag);
          return node ? [{ node, type, payload }] : [];
        }),
      );
      trace.push({
        action,
        commands,
        reading,
        popup: Boolean(find("popup")),
        changes: [...changes],
        values: [...values],
      });
      return reading;
    }

    async function settle() {
      let reading!: Reading;
      for (let frame = 0; frame < 3; frame++) {
        await React.act(async () => {
          jest.advanceTimersByTime(20);
        });
        reading = await request("settle");
      }
      return reading;
    }

    async function toggle(open: boolean) {
      await React.act(async () => setOpen(open));
      const reading = await settle();
      expect(Boolean(find("popup"))).toBe(open);
      expect(changes).toEqual([]);
      return reading;
    }

    function editorStillMarked(reading: Reading, original: EditorState) {
      expect(reading.editor).toMatchObject({
        identity: original.identity,
        tag: original.tag,
        attached: true,
        focused: true,
        text: "あ",
        mark: marked,
      });
      expect(reading.focus).toBe(original.tag);
    }

    async function finish(previouslyAttached: boolean) {
      const reading = await request("finish");
      expect(reading.inputAction.accepted).toBe(true);
      expect(reading.originalEditor).toMatchObject({
        attached: previouslyAttached,
        mark: unmarked,
        text: "あ",
      });
      expect(
        reading.events.every(({ type }) => !/^top(?:Change|Key|Composition|EndEditing)/.test(type)),
      ).toBe(true);
      return reading;
    }

    async function phase(action: "down" | "up", mark: number[]) {
      const input = find("editor")!;
      const reading = await request(action);
      expect(reading.windowStages[0]).toMatchObject({
        stage: "pre-ime",
        action: action === "down" ? "ACTION_DOWN" : "ACTION_UP",
        flags: 0,
        downTime: reading.inputAction.downTime,
        focusBefore: input.tag,
        mark,
      });
      expect(reading.focus).toBe(input.tag);
      return reading;
    }

    function bridgeEvents(reading: Reading) {
      return reading.events.filter(
        ({ type }) => type === "topHardwareKey" || type === "topKeyDown",
      );
    }

    async function independentEscape(previousTime?: number) {
      const down = await phase("down", unmarked);
      if (previousTime !== undefined)
        expect(down.inputAction.downTime!).toBeGreaterThan(previousTime);
      expect(bridgeEvents(down)).toEqual([]);
      expect(changes).toEqual([]);
      expect(find("popup")).toBeTruthy();
      const up = await phase("up", unmarked);
      expect(up.inputAction).toEqual(down.inputAction);
      expect(bridgeEvents(up)).toEqual([
        expect.objectContaining({
          type: "topHardwareKey",
          payload: expect.objectContaining({ key: "Escape", focusedTag: up.focus }),
        }),
      ]);
      const [key] = bridgeEvents(up);
      expect(key.payload).not.toHaveProperty("isComposing");
      expect(key.payload).not.toHaveProperty("keyCode");
      expect(changes).toEqual([
        { open: false, reason: "escape-key", event: expect.objectContaining({ key: "Escape" }) },
      ]);
      await settle();
      expect(find("popup")).toBeUndefined();
    }

    try {
      await React.act(async () => fabric.renderer.render(<Fixture />, surface, null, true));
      await settle();
      const focus = await request("focus");
      expect(focus.focus).toBe(find("editor")?.tag);
      const start = await request("compose");
      expect(values.at(-1)).toBe("あ");
      expect(start.events).toContainEqual(
        expect.objectContaining({
          type: "topChange",
          payload: expect.objectContaining({ text: "あ" }),
        }),
      );
      expect(start.inputAction.accepted).toBe(true);
      editorStillMarked(start, start.editor);

      let down: Reading | undefined;
      if (id === "reopen-while-held") {
        down = await phase("down", marked);
        expect(bridgeEvents(down)).toEqual([]);
      }

      const closed = await toggle(false);
      if (popupEditor) {
        expect(closed.editor).toEqual({});
        expect(closed.originalEditor.attached).toBe(false);
        await finish(false);
        const reopened = await toggle(true);
        expect(reopened.editor.identity).not.toBe(start.editor.identity);
        expect(reopened.editor.mark).toEqual(unmarked);
        await request("focus");
        await independentEscape();
        return;
      }

      editorStillMarked(closed, start.editor);
      editorStillMarked(await toggle(true), start.editor);
      if (id === "before-down") {
        await finish(true);
        // The Window receives an ordinary Escape with no previously observed key phase.
        await independentEscape();
        return;
      }

      if (!down) down = await phase("down", marked);
      expect(bridgeEvents(down)).toEqual([]);
      expect(changes).toEqual([]);
      if (id !== "after-up") await finish(true);
      const up = await phase("up", id === "after-up" ? marked : unmarked);
      expect(up.inputAction).toEqual(down.inputAction);
      expect(bridgeEvents(up)).toEqual([]);
      expect(changes).toEqual([]);
      expect(find("popup")).toBeTruthy();
      if (id === "after-up") await finish(true);
      await independentEscape(down.inputAction.downTime);
    } finally {
      write(`${id}-${step}-send`, { action: "done" });
      write(`${id}-trace`, trace);
      await React.act(async () => fabric.renderer.stopSurface(surface));
      fabric.reset();
      jest.useRealTimers();
    }
  },
  200_000,
);
