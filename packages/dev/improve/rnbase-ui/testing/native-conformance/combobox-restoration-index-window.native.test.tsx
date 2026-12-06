import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import type { ComboboxRestorationProbe as StoreProbe } from "#combobox-restoration-probe";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

const pointerEvents = process.env.RNBASE_COMBOBOX_RESTORATION_POINTER_EVENTS !== "false";
const imperativeFocus = process.env.RNBASE_COMBOBOX_RESTORATION_IMPERATIVE_FOCUS !== "false";
const fabric = createPopupWindowHarness({
  viewFocus: imperativeFocus,
  imperativeEvents: imperativeFocus,
  getBoundingClientRect: (node) => [0, node.props?.testID === "input" ? 48 : 0, 240, 48],
});
const { View, Text, Pressable } = require("react-native") as typeof import("react-native");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { ClearActiveIndexButton, ComboboxOpenChangeProbe, ComboboxRestorationProbe } =
  require("#combobox-restoration-probe") as typeof import("#combobox-restoration-probe");

const exchange = process.env.RNBASE_COMBOBOX_RESTORATION_EXCHANGE!;
const genericKeys = process.env.RNBASE_COMBOBOX_RESTORATION_GENERIC_KEYS !== "false";
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const externalSelectionLines = [3738, 3784, 3840];
const lower = ["apple", "banana", "cherry"];
const queryItems = ["apple", "banana", "blueberry", "cherry"];
const capital = ["Apple", "Banana"];
const initialMultipleValues: Partial<Record<number, string[]>> = {
  3319: ["banana", "cherry"],
  3338: ["banana", "cherry"],
  3537: ["apple"],
  3603: ["banana"],
};
const { restorationLines: selected } = require("#combobox-editor-window-cases") as {
  restorationLines: number[];
};
type Store = Parameters<NonNullable<React.ComponentProps<typeof StoreProbe>["report"]>>[0];
type Detail = { reason: string; index?: number };
type Receipt = {
  beforeInput: number;
  inputKey?: { source: number; keyCode: number; action: number };
  hit: number;
  focus: number;
  text?: string;
  selection: [number, number];
  genericKeys: boolean;
  listVisible: boolean;
  popupVisible: boolean;
  observed?: { tag: number; nativeID: string; focused: boolean };
  events: {
    tag: number;
    type: string;
    projectedInitialText?: boolean;
    primaryPressRoute?: number;
    payload: Record<string, unknown>;
  }[];
};

function Item({ value }: { value: string }) {
  return (
    <Combobox.Item
      testID={value}
      value={value}
      style={({ highlighted }) => ({ borderTopWidth: highlighted ? 2 : 0 })}
    >
      <Text>{value}</Text>
    </Combobox.Item>
  );
}

function Options({
  keepMounted = false,
  inside = true,
  children,
  header,
}: {
  keepMounted?: boolean;
  inside?: boolean;
  children?: React.ReactNode;
  header?: React.ReactNode;
}) {
  return (
    <Combobox.Portal keepMounted={keepMounted}>
      <Combobox.Positioner>
        <Combobox.Popup testID="popup">
          {inside && <Combobox.Input testID="input" />}
          {header}
          <Combobox.List testID="list">
            {children ?? ((item: string) => <Item key={item} value={item} />)}
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Positioner>
    </Combobox.Portal>
  );
}

function ExternalSelection({
  line,
  report,
  stateChange,
}: {
  line: number;
  report: (store: Store) => void;
  stateChange: (open: boolean, detail: Detail) => void;
}) {
  const [value, setValue] = React.useState(() => lower.slice(0, line === 3784 ? 1 : 2));
  return (
    <Combobox.Root
      multiple
      items={line === 3840 ? undefined : lower}
      value={value}
      onValueChange={setValue}
      onOpenChange={stateChange}
    >
      <Combobox.Input testID="input" />
      <ComboboxRestorationProbe report={report} />
      <Button testID="external" onClick={() => setValue(line === 3784 ? ["cherry"] : [])}>
        <Text>{line === 3784 ? "Set external" : "Clear"}</Text>
      </Button>
      <Options inside={false}>
        {line === 3840 ? lower.map((item) => <Item key={item} value={item} />) : undefined}
      </Options>
    </Combobox.Root>
  );
}

function Fixture({
  line,
  interactionOpenChange,
  report,
  stateChange,
  valueChange,
  inputChange,
  highlight,
}: {
  line: number;
  interactionOpenChange: () => void;
  report: (store: Store) => void;
  stateChange: (open: boolean, detail: Detail) => void;
  valueChange: (value: string | string[] | null, detail: Detail) => void;
  inputChange: (value: string, detail: Detail) => void;
  highlight: (value: string | undefined, detail: Detail) => void;
}) {
  const [query, setQuery] = React.useState("");
  const [includeSelected, setIncludeSelected] = React.useState(true);
  const callbacks = {
    onValueChange: valueChange,
    onInputValueChange: inputChange,
    onItemHighlighted: highlight,
  };
  const opening = (
    <Combobox.Trigger testID="trigger">
      <Text>Open</Text>
    </Combobox.Trigger>
  );
  const probe = <ComboboxRestorationProbe report={report} />;
  const [inlineValue, setInlineValue] = React.useState<string | null>("banana");
  const [renderCount, rerender] = React.useReducer((n: number) => n + 1, 0);
  if (line === 11031) {
    return (
      <Combobox.Root onOpenChange={stateChange}>
        <Combobox.Input testID="input" />
        <ComboboxOpenChangeProbe listener={interactionOpenChange} />
        <Options inside={false}>
          <Item value="apple" />
          <Item value="apricot" />
        </Options>
      </Combobox.Root>
    );
  }
  if (externalSelectionLines.includes(line)) {
    return <ExternalSelection line={line} report={report} stateChange={stateChange} />;
  }
  if (line === 1876) {
    return (
      <Combobox.Root inline open items={lower} value={inlineValue} onValueChange={setInlineValue}>
        <Combobox.Input testID="input" />
        <Button testID="change-value" onClick={() => setInlineValue("cherry")}>
          <Text>Change value</Text>
        </Button>
        {probe}
        <Combobox.List testID="list">
          {(item: string) => <Item key={item} value={item} />}
        </Combobox.List>
      </Combobox.Root>
    );
  }
  if (line === 2055) {
    return (
      <Combobox.Root
        defaultOpen
        items={[...queryItems]}
        defaultValue="banana"
        inputValue="b"
        {...callbacks}
      >
        {probe}
        <Options
          header={
            <>
              <ClearActiveIndexButton />
              <Pressable
                testID="rerender"
                accessibilityValue={{ now: renderCount }}
                onPress={rerender}
              >
                <Text>Rerender</Text>
              </Pressable>
            </>
          }
        />
      </Combobox.Root>
    );
  }
  if (line === 7668) {
    return (
      <Combobox.Root
        multiple
        {...callbacks}
        onOpenChange={stateChange}
        onInputValueChange={(value, details) => {
          if (details.isItemPress) details.cancel();
          inputChange(value, details);
        }}
      >
        {opening}
        {probe}
        <Options>
          {["apple", "apricot", "banana"].map((value) => (
            <Item key={value} value={value} />
          ))}
        </Options>
      </Combobox.Root>
    );
  }
  if (line >= 3124) {
    return (
      <Combobox.Root
        items={lower}
        multiple
        defaultValue={initialMultipleValues[line] ?? ["apple", "banana"]}
        onOpenChange={stateChange}
        {...callbacks}
      >
        {opening}
        {probe}
        <Options />
      </Combobox.Root>
    );
  }
  if (line === 2440) {
    return (
      <Combobox.Root
        items={["apple", "banana"]}
        open={false}
        autoHighlight
        onOpenChange={stateChange}
        {...callbacks}
      >
        <Combobox.Input testID="input" />
        {probe}
        <Options keepMounted inside={false} />
      </Combobox.Root>
    );
  }
  if (line === 2738) {
    const visible = query ? ["apple"] : includeSelected ? lower : ["apple", "cherry"];
    return (
      <Combobox.Root
        inputValue={query}
        defaultValue="banana"
        defaultOpen
        autoHighlight
        onOpenChange={stateChange}
        {...callbacks}
        onInputValueChange={(value, detail) => {
          setQuery(value);
          inputChange(value, detail);
        }}
      >
        {probe}
        <Options
          header={
            <Pressable testID="remove-selected" onPress={() => setIncludeSelected(false)}>
              <Text>Remove selected item</Text>
            </Pressable>
          }
        >
          {visible.map((value) => (
            <Item key={value} value={value} />
          ))}
        </Options>
      </Combobox.Root>
    );
  }
  if (line === 963) {
    return (
      <Combobox.Root
        items={capital}
        defaultValue="Banana"
        {...callbacks}
        onOpenChange={(open, detail) => {
          if (!open) detail.preventUnmountOnClose();
          stateChange(open, detail);
        }}
      >
        {opening}
        {probe}
        <Options />
      </Combobox.Root>
    );
  }
  return (
    <Combobox.Root defaultOpen onOpenChange={stateChange} {...callbacks}>
      {opening}
      {probe}
      <Options
        header={
          <Combobox.Portal>
            <View focusable testID="portalled-control" role="button" onKeyDown={() => {}} />
          </Combobox.Portal>
        }
      >
        <Item value="Apple" />
      </Options>
    </Combobox.Root>
  );
}

function write(file: string, payload: unknown) {
  const name = join(exchange, file + ".json");
  writeFileSync(name + ".tmp", JSON.stringify(payload));
  renameSync(name + ".tmp", name);
}

async function read(file: string): Promise<Receipt> {
  const name = join(exchange, file + ".json");
  const deadline = Date.now() + 150_000;
  while (!existsSync(name) && Date.now() < deadline) await wait(10);
  if (!existsSync(name)) throw new Error(`No Android receipt for ${file}`);
  return JSON.parse(readFileSync(name, "utf8")) as Receipt;
}

function hostProps(name: string) {
  return (
    find(name)?.handle as
      | { stateNode: { canonical: { currentProps: Record<string, unknown> } } }
      | undefined
  )?.stateNode.canonical.currentProps;
}

function renderOrder(node: PopupWindowNode | undefined): string[] {
  if (!node) return [];
  const id = node.props?.testID;
  return typeof id === "string" && [...queryItems, ...capital, "apricot"].includes(id)
    ? [id]
    : node.children.flatMap(renderOrder);
}

jest.setTimeout(300_000);
beforeAll(() =>
  write("scenarios", {
    ids: selected.map((line) => `root-${line}`),
    pointerEvents,
    imperativeFocus,
    observeMousePress: selected.some(
      (line) => externalSelectionLines.includes(line) || line === 11031,
    ),
  }),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

test.each(selected)(
  "ComboboxRoot %d observes the live indexes and stock Android input",
  async (line) => {
    let frameIndex = 0;
    const scenario = `root-${line}`;
    const trace: object[] = [];
    const storeCommits: Store[] = [];
    const interactionOpenChange = jest.fn();
    const stateChange = jest.fn<void, [boolean, Detail]>();
    const valueChange = jest.fn<void, [string | string[] | null, Detail]>();
    const inputChange = jest.fn<void, [string, Detail]>();
    const highlight = jest.fn<void, [string | undefined, Detail]>();
    const calls = <Value,>(fn: jest.Mock<void, [Value, Detail]>) =>
      fn.mock.calls.map(([value, detail]) => ({
        value: value ?? null,
        reason: detail.reason,
        index: detail.index,
      }));

    async function packet(
      action = "",
      fields: {
        target?: number;
        key?: string;
        text?: string;
        label?: string;
        caret?: number;
        selectionEnd?: number;
      } = {},
    ) {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(find("surface")!, nodes, [
        "comboboxArrowBindings",
        "textInputMode",
      ]);
      const name = `${scenario}-${frameIndex++}`;
      const options = renderOrder(find("list"));
      const active = hostProps("input")?.["aria-activedescendant"];
      const observe =
        typeof active === "string"
          ? options.find((id) => find(id)?.props?.nativeID === active)
          : undefined;
      const observedTag = observe ? find(observe)?.tag : undefined;
      write(name + "-send", {
        tree,
        action,
        ...fields,
        commands: takePopupFocusCommands(fabric, ["setTextAndSelection"]),
        input: find("input")?.tag,
        list: find("list")?.tag,
        popup: find("popup")?.tag,
        observe: observedTag,
        coalesceTextChanges: true,
        traceInputKey: [1221, 3319, 3338, 3840, 7668, 11031].includes(line),
      });
      const receipt = await read(name + "-receive");
      await fabric.dispatchBatch(
        receipt.events.flatMap(({ tag, type, payload, projectedInitialText }) => {
          const node = nodes.get(tag);
          return node && !projectedInitialText ? [{ node, type, payload }] : [];
        }),
      );
      await React.act(async () => wait(15));
      trace.push({
        action,
        fields,
        receipt,
        query: find("input")?.props?.text,
        inputTag: find("input")?.tag,
        popupTag: find("popup")?.tag,
        store: storeCommits.at(-1),
        order: renderOrder(find("list")),
        options: renderOrder(find("list")).map((id) => ({
          value: id,
          tag: find(id)?.tag,
          nativeID: find(id)?.props?.nativeID,
        })),
        active: hostProps("input")?.["aria-activedescendant"],
        exit: hostProps("popup")?.["data-ending-style"] === "",
        notices: {
          highlight: calls(highlight),
          input: calls(inputChange),
          open: calls(stateChange),
          interactionOpens: interactionOpenChange.mock.calls.length,
          value: calls(valueChange),
        },
      });
      write(scenario + "-trace", { trace, storeCommits });
      expect(receipt.genericKeys).toBe(genericKeys);
      if (observedTag)
        expect(receipt.observed).toMatchObject({ tag: observedTag, nativeID: active });
      return receipt;
    }

    async function click(name: string) {
      const target = find(name)!.tag;
      if (lower.includes(name)) {
        const hover = await packet("mouse-hover", { target, label: name });
        expect(hover.hit).toBe(target);
        expect(hover.events).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              tag: target,
              type: "topPointerMove",
              payload: expect.objectContaining({ pointerType: "mouse", buttons: 0 }),
            }),
          ]),
        );
      }
      const down = await packet("mouse-down", { target, label: name });
      const up = await packet("mouse-up", { target, label: name });
      expect(down.hit).toBe(target);
      expect(up.hit).toBe(target);
      expect(down.events).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            tag: target,
            type: pointerEvents ? "topPointerDown" : "topTouchStart",
            ...(pointerEvents && {
              payload: expect.objectContaining({ pointerType: "mouse", button: 0 }),
            }),
          }),
        ]),
      );
      if (externalSelectionLines.includes(line) || line === 11031) {
        expect(down.events.find((event) => event.type === "topTouchStart")?.primaryPressRoute).toBe(
          pointerEvents ? 2 : 1,
        );
      }
      return packet();
    }

    async function edit(action: "text" | "replace-text", text: string, expected: string) {
      const target = find("input")!.tag;
      const receipt = await packet(action, { target, text });
      expect(receipt.focus).toBe(target);
      expect(receipt.text).toBe(expected);
      expect(receipt.events.filter((event) => !event.projectedInitialText)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            tag: target,
            type: "topChange",
            payload: expect.objectContaining({ text: expected }),
          }),
        ]),
      );
    }

    const clear = () => edit("replace-text", "", "");

    async function type(text: string) {
      let expected = "";
      for (const character of text) {
        expected += character;
        await edit("text", character, expected);
      }
      await packet();
    }

    async function key(key: "ArrowDown" | "ArrowUp" | "Escape", targetId = "input") {
      const target = find(targetId)!.tag;
      const down = await packet("key-down", { target, key });
      const up = await packet("key-up", { target, key });
      expect(down.focus).toBe(target);
      if (targetId === "portalled-control") {
        for (const [action, phase] of [down, up].entries()) {
          expect(phase.beforeInput).toBe(target);
          expect(phase.inputKey).toMatchObject({ source: 257, keyCode: 20, action });
          const keys = phase.events.filter(({ type }) =>
            ["topKeyDown", "topKeyUp", "topHardwareKey"].includes(type),
          );
          expect(keys).toEqual(
            genericKeys
              ? [
                  expect.objectContaining({
                    tag: target,
                    type: action === 0 ? "topKeyDown" : "topKeyUp",
                    payload: expect.objectContaining({ key }),
                  }),
                ]
              : [],
          );
        }
      } else if (line === 3840 && key === "Escape") {
        expect(down.inputKey).toMatchObject({ source: 257, keyCode: 111, action: 0 });
        expect(up.inputKey).toMatchObject({ source: 257, keyCode: 111, action: 1 });
        expect(up.events.filter((event) => event.payload.key === "Escape")).toEqual([
          expect.objectContaining({
            tag: target,
            type: "topKeyDown",
            payload: expect.objectContaining({
              rnbaseComboboxEditorEscape: true,
              focusedTag: target,
            }),
          }),
        ]);
      } else {
        const phase = key === "Escape" ? up : down;
        const observed = phase.events.filter((event) => event.type === "topHardwareKey");
        expect(observed).toHaveLength(1);
        expect(observed[0]?.payload).toMatchObject({ key, focusedTag: target });
      }
      return packet();
    }

    function expectActive(value: string | null, index: number | null) {
      const nativeID = value ? find(value)?.props?.nativeID : undefined;
      if (value) expect(nativeID).toEqual(expect.any(String));
      expect(hostProps("input")?.["aria-activedescendant"]).toBe(nativeID);
      expect(
        renderOrder(find("list")).filter((item) => find(item)?.props?.borderTopWidth === 2),
      ).toEqual(value ? [value] : []);
      expect(storeCommits.at(-1)?.activeIndex).toBe(index);
    }

    function expectSelection(order: string[], items: string[]) {
      expect(renderOrder(find("list"))).toEqual(order);
      expect(
        order.filter(
          (item) => (find(item)?.props?.accessibilityState as { selected?: boolean })?.selected,
        ),
      ).toEqual(items);
    }

    function expectReopen() {
      expect(calls(stateChange)).toEqual([
        { value: true, reason: "trigger-press", index: undefined },
        { value: false, reason: "escape-key", index: undefined },
        { value: true, reason: "trigger-press", index: undefined },
      ]);
    }

    async function mount(key = 0) {
      await React.act(async () =>
        fabric.renderer.render(
          <View key={key} testID="surface">
            <PortalHost>
              <Fixture
                line={line}
                interactionOpenChange={interactionOpenChange}
                report={(store) => storeCommits.push(store)}
                stateChange={stateChange}
                valueChange={valueChange}
                inputChange={inputChange}
                highlight={highlight}
              />
            </PortalHost>
          </View>,
          surface,
          null,
          true,
        ),
      );
      await packet();
    }

    try {
      await mount();
      if (line === 11031) {
        const editor = find("input")!.tag;
        expect((await packet("focus", { target: editor })).focus).toBe(editor);
        expect(find("list")).toBeFalsy();
        for (const [letter, code, text] of [
          ["a", 29, "a"],
          ["p", 44, "ap"],
        ] as const) {
          const down = await packet("key-down", { target: editor, key: letter });
          const up = await packet("key-up", { target: editor, key: letter });
          expect(down.inputKey).toMatchObject({ source: 257, keyCode: code, action: 0 });
          expect(up.inputKey).toMatchObject({ source: 257, keyCode: code, action: 1 });
          expect(up.focus).toBe(editor);
          expect(up.text).toBe(text);
          expect([...down.events, ...up.events]).toContainEqual(
            expect.objectContaining({
              tag: editor,
              type: "topChange",
              payload: expect.objectContaining({ text }),
            }),
          );
          expect((await packet()).listVisible).toBe(true);
          expect(stateChange).toHaveBeenCalledTimes(1);
          expect(interactionOpenChange).toHaveBeenCalledTimes(1);
        }
        const list = find("list")!.tag;
        const clicked = await click("input");
        expect(clicked.focus).toBe(editor);
        expect(clicked.text).toBe("ap");
        expect(find("list")?.tag).toBe(list);
        expect(calls(stateChange)).toEqual([
          { value: true, reason: "input-change", index: undefined },
        ]);
        expect(interactionOpenChange).toHaveBeenCalledTimes(1);
        return;
      }
      if (externalSelectionLines.includes(line)) {
        const editor = find("input")!.tag;
        expect(find("list")).toBeFalsy();
        const opened = await click("input");
        expect(opened.listVisible).toBe(true);
        expect(opened.focus).toBe(editor);
        expect(storeCommits.at(-1)?.selectedIndex).toBe(0);
        expectSelection(lower, line === 3784 ? ["apple"] : ["apple", "banana"]);
        if (line === 3840) expect((await key("Escape")).listVisible).toBe(false);
        const updated = await click("external");
        const index = line === 3784 ? 2 : null;
        expect(storeCommits.at(-1)?.selectedIndex).toBe(index);
        expect(storeCommits.at(-1)?.selectedValue).toEqual(line === 3784 ? ["cherry"] : []);
        if (line !== 3738) {
          expect(updated.listVisible).toBe(false);
          expect((await click("input")).listVisible).toBe(true);
          expect(find("input")?.tag).toBe(editor);
          expect(storeCommits.at(-1)?.selectedIndex).toBe(index);
          expectSelection(lower, line === 3784 ? ["cherry"] : []);
          if (line === 3840) expect(find("banana")?.props?.borderTopWidth).toBe(0);
        }
        expect(stateChange.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
          [true, "input-press"],
          [false, line === 3840 ? "escape-key" : "outside-press"],
          ...(line === 3738 ? [] : [[true, "input-press"]]),
        ]);
        return;
      }
      if (line === 1876) {
        expectActive("banana", 1);
        const editor = find("input")!.tag;
        expect((await click("input")).focus).toBe(editor);
        const clicked = await click("change-value");
        expect(storeCommits.at(-1)?.selectedValue).toBe("cherry");
        // Android may keep focus in the editor on a primary mouse click.
        if (clicked.focus !== editor) expectActive(null, null);

        await mount(1);
        expectActive("banana", 1);
        const nextEditor = find("input")!.tag;
        const changeButton = find("change-value")!.tag;
        expect((await click("input")).focus).toBe(nextEditor);
        const tab = await packet("key-down", { target: nextEditor, key: "Tab" });
        await packet("key-up", { target: changeButton, key: "Tab" });
        expect(tab.focus).toBe(changeButton);
        expect(tab.events).toEqual(
          expect.arrayContaining([expect.objectContaining({ tag: nextEditor, type: "topBlur" })]),
        );
        expectActive(null, null);
        await click("change-value");
        expect(storeCommits.at(-1)?.selectedValue).toBe("cherry");
        expectActive(null, null);
        return;
      }
      if (line === 2055) {
        const editor = find("input")!.tag;
        const banana = find("banana")!.tag;
        await click("clear-highlight");
        expectActive(null, null);
        await click("input");
        const selection = await packet("select-text", {
          target: editor,
          caret: 0,
          selectionEnd: 1,
        });
        expect(selection.focus).toBe(editor);
        expect(selection.text).toBe("b");
        expect(selection.selection).toEqual([0, 1]);
        inputChange.mockClear();
        highlight.mockClear();
        await clear();
        const committed = await packet();
        expect(committed.focus).toBe(editor);
        expect(committed.text).toBe("b");
        expect(calls(inputChange)).toEqual([
          { value: "", reason: "input-change", index: undefined },
        ]);
        expectActive(null, null);
        const updated = await click("rerender");
        expect(updated.text).toBe("b");
        expect(hostProps("rerender")?.accessibilityValue).toEqual({ now: 1 });
        expect(find("banana")?.tag).toBe(banana);
        expectActive(null, null);
        expect(highlight).not.toHaveBeenCalled();
        return;
      }
      if (line === 3319 || line === 3338) {
        const trigger = find("trigger")!.tag;
        if (line === 3319) {
          const tab = await packet("key-down", { key: "Tab" });
          expect(tab.inputKey).toMatchObject({ source: 257, keyCode: 61, action: 0 });
          expect(tab.focus).toBe(trigger);
          await packet("key-up", { key: "Tab" });
          const arrow = await packet("key-down", { key: "ArrowDown" });
          expect(arrow.inputKey).toMatchObject({ source: 257, keyCode: 20, action: 0 });
          expect(arrow.beforeInput).toBe(trigger);
          await packet("key-up", { key: "ArrowDown" });
        } else {
          await click("trigger");
        }
        const opened = await packet();
        expect(opened.listVisible).toBe(true);
        expect(opened.focus).toBe(find("input")!.tag);
        expectSelection(lower, ["banana", "cherry"]);
        expectActive("banana", 1);
        if (line === 3338) {
          await key("ArrowDown");
          expectActive("cherry", 2);
          await key("ArrowUp");
          expectActive("banana", 1);
        }
        expect(calls(stateChange)).toEqual([
          {
            value: true,
            reason: line === 3319 ? "list-navigation" : "trigger-press",
            index: undefined,
          },
        ]);
        expect(valueChange).not.toHaveBeenCalled();
        return;
      }
      if (line >= 3124 || line === 963) await click("trigger");
      if (line === 7668) {
        const editor = find("input")!.tag;
        expect((await packet()).focus).toBe(editor);
        await type("app");
        await click("apple");
        const selected = await packet();
        expect(selected.text).toBe("app");
        expect(selected.listVisible).toBe(true);
        expect(find("apple")?.props?.accessibilityState).toMatchObject({ selected: true });
        expect(storeCommits.at(-1)?.selectedValue).toEqual(["apple"]);
        expect((await key("Escape")).listVisible).toBe(false);
        const reopened = await click("trigger");
        expect(reopened.listVisible).toBe(true);
        expect(reopened.focus).toBe(find("input")!.tag);
        expect(reopened.text).toBe("");
        expectSelection(["apple", "apricot", "banana"], ["apple"]);
        const clears = inputChange.mock.calls.filter(
          ([, details]) => details.reason === "input-clear",
        );
        expect(clears).toEqual([
          ["", expect.objectContaining({ isItemPress: true, isCanceled: true })],
          ["", expect.objectContaining({ isCanceled: false })],
        ]);
        expect(clears[1][1]).not.toHaveProperty("isItemPress", true);
        expectReopen();
        return;
      }
      if (line === 1221) {
        const control = find("portalled-control")!.tag;
        const focused = await packet("focus", { target: control });
        expect(focused.focus).toBe(control);
        await key("ArrowDown", "portalled-control");
        expect(highlight).not.toHaveBeenCalled();
        expectActive(null, null);
        const editor = find("input")!.tag;
        await packet("focus", { target: editor });
        await key("ArrowDown");
        expectActive("Apple", 0);
        expect(calls(highlight)).toEqual([{ value: "Apple", reason: "keyboard", index: 0 }]);
        return;
      }
      if (line === 2440 || line === 2738) await packet("focus", { target: find("input")!.tag });
      if (line === 2440) {
        await type("banana");
        expect(find("input")?.props?.text).toBe("banana");
        expect((await packet()).listVisible).toBe(false);
        expect(renderOrder(find("list"))).toEqual(["banana"]);
        expect(highlight).not.toHaveBeenCalled();
        expectActive(null, null);
        return;
      }
      if (line === 2738) {
        await type("a");
        expectActive("apple", 0);
        await click("remove-selected");
        highlight.mockClear();
        await packet("focus", { target: find("input")!.tag });
        await clear();
        await packet();
        expect(renderOrder(find("list"))).toEqual(["apple", "cherry"]);
        expectActive(null, null);
        expect(storeCommits.at(-1)?.selectedValue).toBe("banana");
        expect(highlight.mock.calls.some(([item]) => item === "banana")).toBe(false);
        return;
      }
      if (line === 963) {
        const popup = find("popup")!.tag;
        const editor = find("input")!.tag;
        if (find("input")?.props?.text) await clear();
        await type("banana");
        await key("Escape");
        expect(find("popup")?.tag).toBe(popup);
        expect(hostProps("popup")).toHaveProperty("data-ending-style", "");
        expect((await click("trigger")).listVisible).toBe(true);
        expect(find("popup")?.tag).toBe(popup);
        expect(find("input")?.tag).toBe(editor);
        expect(hostProps("popup")).not.toHaveProperty("data-ending-style");
        expect(find("input")?.props?.text).toBe("");
        expectSelection(capital, ["Banana"]);
        expectActive("Banana", 1);
        expect(storeCommits.at(-1)?.selectedIndex).toBe(1);
        expectReopen();
        return;
      }
      if (line === 3124) {
        expect(find("input")?.props?.text).toBe("");
        expectSelection(lower, ["apple", "banana"]);
        expectActive("apple", 0);
        expect(calls(highlight)).toContainEqual({ value: "apple", reason: "none", index: 0 });
        return;
      }
      if (line !== 3579) {
        const filtered = line === 3537 || line === 3626 ? "cherry" : "banana";
        await type(filtered);
        expect(renderOrder(find("list"))).toEqual([filtered]);
      }
      highlight.mockClear();
      if (line === 3501) {
        await clear();
        await packet();
        expect(calls(highlight)).toEqual([{ value: "apple", reason: "none", index: 0 }]);
        expectSelection(lower, ["apple", "banana"]);
        expectActive("apple", 0);
      } else if (line === 3626) {
        expect((await key("Escape")).listVisible).toBe(false);
        highlight.mockClear();
        expect((await click("trigger")).listVisible).toBe(true);
        expectSelection(lower, ["apple", "banana"]);
        expectActive("apple", 0);
        expect(calls(highlight)).toContainEqual({ value: "apple", reason: "none", index: 0 });
        expectReopen();
      } else {
        const target = line === 3537 ? "cherry" : "banana";
        const tag = find(target)?.tag;
        const result = await click(target);
        expect(result.listVisible).toBe(true);
        const selection = line === 3537 ? ["apple", "cherry"] : line === 3603 ? [] : ["apple"];
        expectSelection(lower, selection);
        expect(calls(valueChange)).toEqual([
          { value: selection, reason: "item-press", index: undefined },
        ]);
        expect(storeCommits.at(-1)?.selectedValue).toEqual(selection);
        if (line === 3537 || line === 3603) expect(find(target)?.tag).toBe(tag);
        if (line === 3537) {
          expectActive("cherry", 2);
          expect(calls(highlight)).toContainEqual({ value: "cherry", reason: "none", index: 2 });
        } else if (line === 3579) expectActive("banana", 1);
        else if (line === 3603) expectActive(null, null);
        else expectActive("apple", 0);
      }
      expect(find("input")?.props?.text).toBe("");
    } finally {
      write(`${scenario}-${frameIndex}-send`, { action: "done" });
    }
  },
);
