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

const fabric = createPopupWindowHarness({});
const { Text, View } = require("react-native") as typeof import("react-native");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const { Form } = require("@rnbase-ui/react/form") as typeof import("@rnbase-ui/react/form");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const exchange = process.env.RNBASE_COMBOBOX_READ_ONLY_EXCHANGE!;
const generic = process.env.RNBASE_COMBOBOX_READ_ONLY_GENERIC_KEYS !== "false";
const legacy = process.env.RNBASE_COMBOBOX_READ_ONLY_LEGACY === "1";
const scenarios = [
  { id: "5547", title: "should browse the items with the arrow keys when readOnly" },
  { id: "5692", title: "should report arrow-key highlights as keyboard-driven when readOnly" },
  { id: "5725", title: "should not commit a value with Enter on a highlighted item when readOnly" },
  { id: "5653", title: "blocks Form submit from a highlighted read-only editor" },
  { id: "enabled", title: "edits and commits a keyboard selection in the stock enabled editor" },
  {
    id: "unlock",
    title: "restores stock editing on the same focused host after removing readOnly",
  },
  {
    id: "legacy",
    title: "preserves the stock non-editable editor without the read-only capability",
  },
] as const;
const filter = new RegExp(process.env.RNBASE_COMBOBOX_READ_ONLY_FILTER ?? ".");
const selected = scenarios.filter(
  ({ id }) => filter.test(id) && (legacy ? id === "legacy" || id === "enabled" : id !== "legacy"),
);

type Frame = {
  beforeInput: number;
  focus: number;
  focusIdentity?: number;
  genericKeys: boolean;
  hit: number;
  listVisible: boolean;
  text: string;
  selection: [number, number];
  inputKey?: { keyCode: number; action: number; source: number; metaState: number };
  nodes: {
    tag: number;
    focused: boolean;
    focusable: boolean;
    editable: boolean;
    viewClass: string;
  }[];
  events: {
    tag: number;
    type: string;
    payload: { key?: string; focusedTag?: number; target?: number };
  }[];
};

type Callback = {
  name: "input" | "value" | "open" | "highlight" | "submit";
  value?: string | boolean | null;
  reason?: string;
};
const keyCodes = { a: 29, ArrowDown: 20, ArrowLeft: 21, Enter: 66 } as const;
type Key = keyof typeof keyCodes;
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const tag = (id: string) => find(id)?.tag;
const values = ["a", "b"];

function write(name: string, output: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(output));
  renameSync(path + ".tmp", path);
}

async function read(name: string): Promise<Frame> {
  const path = join(exchange, name + ".json");
  const deadline = Date.now() + 120_000;
  while (!existsSync(path) && Date.now() < deadline) await wait(10);
  return JSON.parse(readFileSync(path, "utf8"));
}

beforeAll(() => write("scenarios", { ids: selected.map(({ id }) => "read-only-" + id) }));
beforeEach(() =>
  jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] }),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  jest.useRealTimers();
});

it.each(selected)(
  "$title",
  async ({ id }) => {
    const name = "read-only-" + id;
    const readOnly = id !== "enabled";
    const calls: Callback[] = [];
    const trace: unknown[] = [];
    let frames = 0;

    async function packet(
      label: string,
      action = "",
      options: { target?: number; key?: Key } = {},
    ) {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(find("surface")!, nodes, [
        "textInputMode",
        "readOnlyText",
        "comboboxActiveOption",
      ]);
      const commands = takePopupFocusCommands(fabric, ["setTextAndSelection"]);
      const editor = find("editor")!;
      const prefix = name + "-" + frames++;
      write(prefix + "-send", {
        tree,
        commands,
        action,
        input: editor.tag,
        list: tag("list"),
        inspect: [editor.tag],
        traceInputKey: true,
        coalesceTextChanges: true,
        ...options,
      });
      const result = await read(prefix + "-receive");
      await fabric.dispatchBatch(
        result.events.flatMap(({ tag: eventTag, type, payload }) => {
          const node = nodes.get(eventTag);
          return node ? [{ node, type, payload }] : [];
        }),
      );
      const view = {
        result,
        highlighted: values.filter((value) => find(value)?.props?.borderBottomWidth === 2),
        selected: values.filter((value) => find(value)?.props?.borderTopWidth === 2),
        calls: calls.slice(),
      };
      trace.push({ label, action, options, commands, ...view });
      await React.act(async () => jest.advanceTimersByTime(17));
      return view;
    }

    async function settle(label: string) {
      await packet(label);
      await packet(label);
      return packet(label);
    }

    async function click(id: string) {
      const target = tag(id);
      expect(target).toBeDefined();
      const down = await packet(id + " mouse down", "mouse-down", { target });
      const up = await packet(id + " mouse up", "mouse-up", { target });
      return { ...(await settle(id + " settled")), hits: [down.result.hit, up.result.hit] };
    }

    async function press(key: Key) {
      const down = await packet(key + " down", "key-down", { key });
      const up = await packet(key + " up", "key-up");
      const settled = await settle(key + " settled");
      return { down: down.result, up: up.result, ...settled };
    }

    const popup = (locked: boolean) => (
      <Combobox.Root<string>
        readOnly={locked}
        onOpenChange={(open, { reason }) => calls.push({ name: "open", value: open, reason })}
        onInputValueChange={(value, { reason }) => calls.push({ name: "input", value, reason })}
        onValueChange={(value, { reason }) => calls.push({ name: "value", value, reason })}
        onItemHighlighted={(value, { reason }) => calls.push({ name: "highlight", value, reason })}
      >
        <Combobox.Input testID="editor" showSoftInputOnFocus={false} />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List testID="list">
                {values.map((value) => (
                  <Combobox.Item
                    key={value}
                    value={value}
                    testID={value}
                    style={({ highlighted, selected }) => ({
                      borderBottomWidth: highlighted ? 2 : 0,
                      borderTopWidth: selected ? 2 : 0,
                    })}
                  >
                    <Text>{value}</Text>
                  </Combobox.Item>
                ))}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    );

    async function render(locked: boolean) {
      await React.act(async () =>
        fabric.renderer.render(
          <View testID="surface">
            <PortalHost>
              {id === "5653" ? (
                <Form onSubmit={() => calls.push({ name: "submit" })}>
                  {popup(locked)}
                  <Button type="submit" testID="submit">
                    <Text>Submit</Text>
                  </Button>
                </Form>
              ) : (
                popup(locked)
              )}
            </PortalHost>
          </View>,
          surface,
          null,
          true,
        ),
      );
    }

    try {
      await render(readOnly);
      const nativeEditor = tag("editor")!;
      const editorProps = find("editor")!.props as import("react-native").TextInputProps;
      expect(editorProps.editable).toBe(readOnly ? false : undefined);
      const initial = await settle("closed editor");
      const opened = await click("editor");
      const first = await press(id === "enabled" ? "a" : "ArrowDown");
      const caret = id === "enabled" ? await press("ArrowLeft") : null;
      const browsing = id === "5547" || id === "legacy";
      const second = browsing || id === "enabled" ? await press("ArrowDown") : null;
      const committed =
        id === "5725" || id === "5653" || id === "enabled" ? await press("Enter") : null;
      const typed = browsing ? await press("a") : null;
      expect(initial.result.genericKeys).toBe(generic);
      expect(initial.result.listVisible).toBe(false);
      if (id === "legacy") {
        expect(opened.hits).not.toContain(nativeEditor);
        expect(opened.result.focus).not.toBe(nativeEditor);
        expect(opened.result.listVisible).toBe(false);
        expect(second!.highlighted).toEqual([]);
        expect(first.down.events).not.toEqual(
          expect.arrayContaining([
            expect.objectContaining({ tag: nativeEditor, type: "topKeyDown" }),
          ]),
        );
        expect(typed!.result.text).toBe("");
        expect(calls).toEqual([]);
        return;
      }
      expect(opened.hits).toEqual([nativeEditor, nativeEditor]);
      expect(opened.result.listVisible).toBe(true);
      expect(opened.calls.filter(({ name }) => name === "open")).toEqual([
        { name: "open", value: true, reason: "input-press" },
      ]);
      expect(opened.result.nodes).toContainEqual(
        expect.objectContaining({
          tag: nativeEditor,
          viewClass: "ReactEditText",
          focused: true,
          editable: !readOnly,
        }),
      );
      expect(opened.result.focus).toBe(nativeEditor);
      expect(opened.result.focusIdentity).toBeDefined();
      expect(opened.highlighted).toEqual([]);

      function expectKey(step: NonNullable<typeof committed>, key: Key) {
        for (const [action, phase] of [step.down, step.up].entries()) {
          expect(phase.inputKey).toMatchObject({
            action,
            source: 257,
            keyCode: keyCodes[key],
            metaState: 0,
          });
          expect(phase.beforeInput).toBe(nativeEditor);
        }
        const events = [...step.down.events, ...step.up.events];
        if (key === "ArrowDown" || (readOnly && key === "Enter")) {
          expect(events.filter(({ type }) => type === "topHardwareKey")).toEqual([
            expect.objectContaining({
              payload: expect.objectContaining({ key, focusedTag: nativeEditor }),
            }),
          ]);
        } else if (generic) {
          for (const type of ["topKeyDown", "topKeyUp"]) {
            expect(events).toContainEqual(
              expect.objectContaining({
                tag: nativeEditor,
                type,
                payload: expect.objectContaining({ key, target: nativeEditor }),
              }),
            );
          }
        }
      }

      if (id === "enabled") {
        expectKey(first, "a");
        expect(first.result.text).toBe("a");
        expect(first.result.selection).toEqual([1, 1]);
        expect(first.calls).toContainEqual({ name: "input", value: "a", reason: "input-change" });
        expectKey(caret!, "ArrowLeft");
        expect(caret!.result.selection).toEqual([0, 0]);
        expect(caret!.result.focusIdentity).toBe(opened.result.focusIdentity);
        expectKey(second!, "ArrowDown");
        expect(second!.highlighted).toEqual(["a"]);
        expectKey(committed!, "Enter");
        expect(committed!.calls.filter(({ name }) => name === "value")).toEqual([
          { name: "value", value: "a", reason: "item-press" },
        ]);
        return;
      }

      expectKey(first, "ArrowDown");
      expect(first.highlighted).toEqual(["a"]);
      expect(first.result.focus).toBe(nativeEditor);
      expect(first.result.focusIdentity).toBe(opened.result.focusIdentity);
      if (id === "5692") {
        expect(first.calls.filter(({ name }) => name === "highlight")).toEqual([
          { name: "highlight", value: "a", reason: "keyboard" },
        ]);
      }
      if (id === "5547") {
        expectKey(second!, "ArrowDown");
        expect(second!.highlighted).toEqual(["b"]);
        expect(second!.result.focusIdentity).toBe(opened.result.focusIdentity);
        expectKey(typed!, "a");
        expect(typed!.result.text).toBe("");
        expect(typed!.highlighted).toEqual(["b"]);
        expect(typed!.calls.filter(({ name }) => name === "input" || name === "value")).toEqual([]);
      }
      if (committed) {
        expectKey(committed, "Enter");
        expect([...committed.down.events, ...committed.up.events]).not.toEqual(
          expect.arrayContaining([expect.objectContaining({ type: "topSubmitEditing" })]),
        );
        expect(committed.result.focusIdentity).toBe(opened.result.focusIdentity);
        expect(committed.result.listVisible).toBe(true);
        expect(committed.result.text).toBe("");
        expect(committed.highlighted).toEqual(["a"]);
        expect(committed.selected).toEqual([]);
        expect(
          committed.calls.filter(({ name }) => ["input", "value", "submit"].includes(name)),
        ).toEqual([]);
      }
      if (id === "5653") {
        const submitted = await click("submit");
        expect(submitted.hits).toEqual([tag("submit"), tag("submit")]);
        expect(calls.filter(({ name }) => name === "submit")).toHaveLength(1);
      }
      if (id === "unlock") {
        await render(false);
        const unlocked = await settle("unlocked editor");
        expect(tag("editor")).toBe(nativeEditor);
        expect(unlocked.result.focusIdentity).toBe(opened.result.focusIdentity);
        expect(unlocked.result.nodes).toContainEqual(
          expect.objectContaining({ tag: nativeEditor, focused: true, editable: true }),
        );
        const edited = await press("a");
        expectKey(edited, "a");
        expect(edited.result.text).toBe("a");
        expect(edited.result.selection).toEqual([1, 1]);
        expect(edited.calls).toContainEqual({ name: "input", value: "a", reason: "input-change" });
      }
    } finally {
      write(name + "-" + frames + "-send", { action: "done" });
      write(name + "-trace", trace);
    }
  },
  240_000,
);
