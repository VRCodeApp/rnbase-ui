import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  type PopupWindowNode,
} from "#popup-window-fabric";

jest.setTimeout(240_000);

const fabric = createPopupWindowHarness({ getBoundingClientRect: () => [0, 0, 240, 48] });
const { Text, View } = require("react-native") as typeof import("react-native");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const fruits = ["Apple", "Apricot", "Banana", "Grape", "Orange"];
const exchange = process.env.RNBASE_COMBOBOX_DIALOG_EXCHANGE!;
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const tag = (id: string) => {
  const node = find(id);
  if (!node) throw new Error(`Missing Fabric host ${id}`);
  return node.tag;
};
const text = (node: PopupWindowNode): string =>
  String(node.props?.text ?? "") + node.children.map(text).join("");

type Callback = { name: string; value?: unknown; reason?: string; target?: unknown };
type NativeRecord = { type: string; tag: number; payload: Record<string, unknown> };
type Frame = {
  focus: number;
  before: number;
  focusClass?: string;
  text?: string;
  activeIdTag?: number;
  events: NativeRecord[];
  key?: [code: number, action: number, target: number];
};
type Key = "a" | "p" | "ArrowDown" | "Enter";
const keyCodes = { a: 29, p: 44, ArrowDown: 20, Enter: 66 } as const;
const scenarios = [
  {
    id: "11744",
    multiple: true,
    title: "clears input after filtering, removes filter and highlight",
  },
  { id: "11766", multiple: true, title: "still filters after selecting an item" },
  { id: "11794", multiple: true, title: "retains highlight on selected item when not filtering" },
  {
    id: "11819",
    closed: true,
    title: "closes the dialog after selecting an item and updates the trigger value",
  },
  { id: "11844", closed: true, title: "clears the filter input when re-opening after a selection" },
  { id: "11873", title: "restores highlight when the input regains focus" },
  {
    id: "no-highlight",
    title: "keeps the highlight absent when focus returns without a remembered option",
  },
  { id: "done-close", title: "clears a remembered highlight across a Done close and reopen" },
] as const;
type Scenario = (typeof scenarios)[number];
const filter = new RegExp(process.env.RNBASE_COMBOBOX_DIALOG_FILTER ?? ".");
const selected = scenarios.filter(({ id }) => filter.test(id));

function Fixture({ scenario, report }: { scenario: Scenario; report: (notice: Callback) => void }) {
  const multiple = "multiple" in scenario;
  const [open, setOpen] = React.useState(!("closed" in scenario));
  const editor = (
    <Combobox.Input
      testID="editor"
      accessibilityLabel="Fruit"
      placeholder="e.g. Apple"
      showSoftInputOnFocus={false}
      onFocus={(event) => report({ name: "focus", target: event.nativeEvent.target })}
      onBlur={(event) => report({ name: "blur", target: event.nativeEvent.target })}
    />
  );
  const list = (
    <Combobox.List testID="list">
      {(value: string) => (
        <Combobox.Item
          key={value}
          value={value}
          testID={value}
          style={({ highlighted }) => ({ borderBottomWidth: highlighted ? 2 : 0 })}
          onClick={(event) => report({ name: "item", value, target: event.nativeEvent.target })}
        >
          <Text>{value}</Text>
        </Combobox.Item>
      )}
    </Combobox.List>
  );
  return (
    <View testID="surface">
      <PortalHost>
        <Combobox.Root
          inline
          items={fruits}
          multiple={multiple}
          {...(!multiple && {
            open,
            onOpenChange(next: boolean, details: { reason: string }) {
              report({ name: "combobox-open", value: next, reason: details.reason });
              setOpen(next);
            },
          })}
          onValueChange={(value, details) =>
            report({ name: "value", value, reason: details.reason })
          }
          onItemHighlighted={(value, details) =>
            report({ name: "highlight", value, reason: details.reason })
          }
        >
          <Dialog.Root
            open={open}
            onOpenChange={(next, details) => {
              report({ name: "dialog-open", value: next, reason: details.reason });
              setOpen(next);
            }}
          >
            <Dialog.Trigger testID="trigger">
              {multiple ? (
                <Text>Trigger</Text>
              ) : (
                <Combobox.Value>
                  {(value: string | null) => (
                    <Text testID="value">{value ?? "Select a fruit"}</Text>
                  )}
                </Combobox.Value>
              )}
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Popup testID="dialog" aria-label="Fruit chooser">
                {multiple ? (
                  <Combobox.Chips>
                    {editor}
                    {list}
                  </Combobox.Chips>
                ) : (
                  <>
                    {editor}
                    {list}
                    <Dialog.Close testID="done">
                      <Text>Done</Text>
                    </Dialog.Close>
                  </>
                )}
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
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

async function read(name: string, timeout = 45_000): Promise<Frame> {
  const path = join(exchange, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(path) && Date.now() < deadline) await wait(10);
  return JSON.parse(readFileSync(path, "utf8")) as Frame;
}

beforeAll(async () => {
  write("scenarios", { ids: selected.map(({ id }) => id) });
  await read("android-ready", 180_000);
});

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

function activeId() {
  const handle = find("editor")?.handle as
    | { stateNode: { canonical: { currentProps: React.AriaAttributes } } }
    | undefined;
  return handle?.stateNode.canonical.currentProps["aria-activedescendant"];
}

it.each(selected)("$id $title", async (scenario) => {
  const { id } = scenario;
  const callbacks: Callback[] = [];
  const evidence: unknown[] = [];
  let step = 0;
  async function packet(action: string, fields: { target?: number; key?: Key } = {}) {
    const prefix = `${id}-${step++}`;
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface")!, nodes, [
      "onSelectionChange",
      "submitBehavior",
    ]);
    const commands = fabric.dispatchCommand.mock.calls
      .filter(([, name]) =>
        ["focus", "blur", "setTextAndSelection", "focusDialogTarget", "focusPopupView"].includes(
          name,
        ),
      )
      .map(([node, name, args]) => ({ tag: node.tag, name, args }));
    fabric.dispatchCommand.mockClear();
    write(prefix + "-send", {
      action,
      ...fields,
      commands,
      tree,
      editor: find("editor")?.tag,
      activeId: activeId(),
    });
    let frame!: Frame;
    await React.act(async () => {
      frame = await read(prefix + "-receive");
    });
    await fabric.dispatchBatch(
      frame.events.flatMap(({ type, tag: target, payload }) => {
        const node = nodes.get(target);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    evidence.push({
      action,
      ...fields,
      commands,
      frame,
      activeId: activeId(),
      highlighted: fruits.filter((name) => find(name)?.props?.borderBottomWidth === 2),
      callbacks: callbacks.slice(),
    });
    return frame;
  }
  async function stockFocus(name: string) {
    const frame = await packet("focus", { target: tag(name) });
    expect(frame.focus).toBe(tag(name));
    expect(frame.focusClass).toBe(name === "editor" ? "ReactEditText" : "ReactViewGroup");
    return packet("settle");
  }
  async function press(key: Key) {
    const editor = tag("editor");
    const down = await packet("down", { key });
    const up = await packet("up");
    expect(down.key).toEqual([keyCodes[key], 0, editor]);
    expect(up.key).toEqual([keyCodes[key], 1, editor]);
    const frame = await packet("settle");
    expect(frame.focus).toBe(editor);
    expect(frame.focusClass).toBe("ReactEditText");
    return frame;
  }
  async function click(name: string) {
    const target = tag(name);
    await packet("mouse-down", { target });
    await packet("mouse-up", { target });
    return packet("settle");
  }
  async function filterAp() {
    await stockFocus("editor");
    await press("a");
    const frame = await press("p");
    expect(frame.text).toBe("ap");
    expect(find("Banana")).toBeUndefined();
    expect(find("Apple")).toBeDefined();
    expect(find("Apricot")).toBeDefined();
  }
  function expectHighlight(frame: Frame, value: string | null, marker = true) {
    if (value === null) {
      expect(activeId()).toBeUndefined();
      expect(fruits.every((fruit) => find(fruit)?.props?.borderBottomWidth !== 2)).toBe(true);
      return;
    }
    const item = find(value)!;
    expect(activeId()).toBe(item.props?.nativeID);
    expect(frame.activeIdTag).toBe(item.tag);
    if (marker) expect(item.props?.borderBottomWidth).toBe(2);
  }
  function selection() {
    return callbacks.filter(({ name }) => name === "value");
  }
  function openChanges() {
    return callbacks.filter(({ name }) => name.endsWith("-open"));
  }

  try {
    await React.act(async () =>
      fabric.renderer.render(
        <Fixture scenario={scenario} report={(notice) => callbacks.push(notice)} />,
        surface,
        null,
        true,
      ),
    );
    await packet("settle");
    if ("closed" in scenario) {
      await stockFocus("trigger");
      await click("trigger");
      expect(find("dialog")).toBeDefined();
    }
    if (id === "11873" || id === "no-highlight" || id === "done-close") {
      const editor = tag("editor");
      await stockFocus("editor");
      if (id !== "no-highlight") {
        expectHighlight(await press("ArrowDown"), "Apple");
      }
      callbacks.length = 0;
      const done = await stockFocus("done");
      expectHighlight(done, null);
      expect(callbacks).toContainEqual({ name: "blur", target: editor });
      expect(find("dialog")).toBeDefined();
      if (id === "done-close") {
        await click("done");
        expect(find("dialog")).toBeUndefined();
        await click("trigger");
        expect(tag("editor")).not.toBe(editor);
        expectHighlight(await stockFocus("editor"), null);
        expectHighlight(await press("Enter"), null);
        expect(openChanges()).toEqual([
          { name: "dialog-open", value: false, reason: "close-press" },
          { name: "dialog-open", value: true, reason: "trigger-press" },
        ]);
      } else {
        const regained = await stockFocus("editor");
        expect(regained.focus).toBe(editor);
        expectHighlight(regained, id === "11873" ? "Apple" : null);
        expect(openChanges()).toEqual([]);
        const highlights = callbacks.filter(({ name }) => name === "highlight");
        expect(highlights.map(({ value }) => value)).toEqual(
          id === "11873" ? [undefined, "Apple"] : [],
        );
        expect(callbacks).toContainEqual({ name: "focus", target: editor });
      }
      expect(selection()).toEqual([]);
    } else if (id === "11794") {
      await stockFocus("editor");
      expectHighlight(await press("ArrowDown"), "Apple");
      expectHighlight(await press("Enter"), "Apple", false);
    } else {
      await filterAp();
      const previousEditor = tag("editor");
      const afterSelection = await click("Apple");
      const multiple = "multiple" in scenario;
      expect(selection()).toEqual([
        { name: "value", value: multiple ? ["Apple"] : "Apple", reason: "item-press" },
      ]);
      if (multiple) {
        expect(afterSelection.text).toBe("");
        expect(find("Banana")).toBeDefined();
        expectHighlight(afterSelection, "Apple", false);
        if (id === "11766") await filterAp();
      } else {
        expect(find("dialog")).toBeUndefined();
        expect(text(find("value")!)).toBe("Apple");
        expect(openChanges()).toEqual([
          { name: "dialog-open", value: true, reason: "trigger-press" },
          { name: "combobox-open", value: false, reason: "item-press" },
        ]);
        if (id === "11844") {
          const reopened = await click("trigger");
          expect(find("dialog")).toBeDefined();
          expect(reopened.text).toBe("");
          expect(find("Banana")).toBeDefined();
          expect(tag("editor")).not.toBe(previousEditor);
        }
      }
    }
  } finally {
    write(`${id}-${step}-send`, { action: "done" });
    write(`${id}-summary`, { id, title: scenario.title, evidence, callbacks });
  }
});
