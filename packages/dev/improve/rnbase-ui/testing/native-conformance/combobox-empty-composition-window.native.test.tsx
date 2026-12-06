import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

jest.setTimeout(330_000);

const fabric = createPopupWindowHarness({
  getBoundingClientRect: ({ props }) => [0, props?.testID === "input" ? 0 : 100, 240, 48],
});
const { Text, View } = require("react-native") as typeof import("react-native");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const exchange = process.env.RNBASE_EMPTY_COMPOSITION_EXCHANGE!;
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const { compositionCases: cases } = require("#combobox-editor-window-cases") as {
  compositionCases: [string, string][];
};

type Frame = {
  focus: number;
  beforeInput: number;
  text: string;
  composingSpan: [number, number];
  listVisible: boolean;
  genericKeys: boolean;
  observed?: { tag: number; nativeID: string; visible: boolean; accessibilityLabel: string };
  events: Array<{
    tag: number;
    type: string;
    projectedInitialText?: boolean;
    payload: Record<string, unknown>;
  }>;
};

function write(name: string, value: unknown) {
  const file = join(exchange, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

async function settle(ms = 30) {
  await React.act(async () => new Promise((resolve) => setTimeout(resolve, ms)));
}

async function read(name: string, timeout: number): Promise<Frame> {
  const file = join(exchange, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(file) && Date.now() < deadline) await settle(10);
  if (!existsSync(file)) throw new Error(`Android did not respond to ${name}`);
  return JSON.parse(readFileSync(file, "utf8"));
}

beforeAll(() => write("scenarios", { ids: cases.map(([id]) => id) }));
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

test.each(cases)("%s %s", async (id) => {
  const staysOpen = id === "combobox-input-1009";
  const nonempty = id === "nonempty-control";
  const autoHighlight = id === "combobox-root-9734";
  const candidate = id === "combobox-root-353" || id === "combobox-root-314";
  const expectedOption = candidate ? "a" : autoHighlight ? "cherry" : "apple";
  const input = jest.fn();
  const open = jest.fn();
  const highlight = jest.fn();
  const value = jest.fn();
  const editorChange = jest.fn();
  const editorKey = jest.fn();
  await React.act(async () =>
    fabric.renderer.render(
      <View testID="surface">
        <PortalHost>
          <Combobox.Root
            defaultOpen={!autoHighlight && !candidate}
            defaultInputValue={candidate ? " " : autoHighlight ? undefined : "x"}
            autoHighlight={autoHighlight}
            openOnInputClick={staysOpen || candidate ? undefined : false}
            filter={autoHighlight || candidate ? undefined : null}
            items={
              candidate
                ? ["a", "b", "c"]
                : autoHighlight
                  ? ["apple", "banana", "cherry"]
                  : ["apple"]
            }
            onInputValueChange={input}
            onOpenChange={open}
            onItemHighlighted={highlight}
            onValueChange={value}
          >
            <Combobox.Input
              testID="input"
              onChange={(event) => editorChange(event.nativeEvent)}
              onKeyDown={(event) => editorKey(event)}
            />
            <Combobox.Portal>
              <Combobox.Positioner>
                <Combobox.Popup>
                  <Combobox.List testID="list">
                    {(item: string) => (
                      <Combobox.Item
                        key={item}
                        value={item}
                        testID={item}
                        render={(props, state) => (
                          <View
                            {...props}
                            accessibilityLabel={state.highlighted ? `Highlighted ${item}` : item}
                          />
                        )}
                      >
                        <Text>{item}</Text>
                      </Combobox.Item>
                    )}
                  </Combobox.List>
                </Combobox.Popup>
              </Combobox.Positioner>
            </Combobox.Portal>
          </Combobox.Root>
        </PortalHost>
      </View>,
      surface,
      null,
      true,
    ),
  );
  await settle();

  const editorTag = find("input")!.tag;
  let index = 0;
  const trace: unknown[] = [];

  async function packet(action = "", options: { text?: string; key?: string } = {}) {
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface")!, nodes, [
      "accessibilityLabel",
      "comboboxArrowBindings",
      "submitBehavior",
      "textInputMode",
    ]);
    const prefix = `${id}-${index++}`;
    write(prefix + "-send", {
      action,
      ...options,
      tree,
      commands: takePopupFocusCommands(fabric, ["setTextAndSelection"]),
      coalesceTextChanges: true,
      traceComposition: true,
      freshKeyClock: candidate,
      traceInputKey: candidate,
      target: editorTag,
      input: editorTag,
      list: find("list")?.tag,
      observe: find(expectedOption)?.tag,
    });
    const frame = await read(prefix + "-receive", index === 1 ? 300_000 : 45_000);
    const events = frame.events.filter((event) => !event.projectedInitialText);
    const changes = events.filter((event) => event.type === "topChange" && event.tag === editorTag);
    editorChange.mockClear();
    editorKey.mockClear();
    await fabric.dispatchBatch(
      events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    await settle();
    const calls = (mock: jest.Mock) =>
      mock.mock.calls.map(([value, details]) => ({
        value: value ?? null,
        reason: details.reason,
        fromEdit: editorChange.mock.calls.some(([event]) => details.event === event),
      }));
    const editor = find("input")!;
    const handle = editor.handle as {
      stateNode: { canonical: { currentProps: React.AriaAttributes } };
    };
    const result = {
      action,
      ...options,
      frame,
      editorTag: editor.tag,
      query: editor.props?.text,
      list: Boolean(find("list")),
      active: handle.stateNode.canonical.currentProps["aria-activedescendant"],
      editorOption: find(expectedOption)?.props?.nativeID,
      input: calls(input),
      open: calls(open),
      highlight: calls(highlight),
      value: calls(value),
      editorChanges: editorChange.mock.calls.map(([event]) => event),
      keys: editorKey.mock.calls.map(([event]) => ({
        key: event.nativeEvent.key,
        composing: event.nativeEvent.isComposing === true,
        prevented: event.defaultPrevented === true,
      })),
      changes: changes.map(({ payload }) => payload),
    };
    trace.push(result);
    return result;
  }

  const focused = await packet("focus");
  if (candidate) {
    await packet("key-down", { key: "ArrowDown" });
    await packet("key-up", { key: "ArrowDown" });
    const initial = await packet();
    const region = await packet("compose-region");
    const key = id === "combobox-root-353" ? "ArrowDown" : "Enter";
    const held = await packet("key-down", { key });
    const finish = await packet("finish-composition");
    const release = await packet("key-up", { key });
    await packet("key-down", { key: "ArrowDown" });
    await packet("key-up", { key: "ArrowDown" });
    const unmarked = await packet();
    const optionB = find("b")?.props?.nativeID;
    await packet("key-down", { key: "Enter" });
    await packet("key-up", { key: "Enter" });
    const selected = await packet();
    write(`${id}-${index}-send`, { action: "done" });
    write(`${id}-trace`, trace);
    expect(initial.frame.listVisible).toBe(true);
    expect(initial.active).toBe(initial.editorOption);
    expect(initial.active).toEqual(expect.any(String));
    expect(region.frame.composingSpan).toEqual([0, 1]);
    for (const sample of [held, finish, release]) {
      expect(sample.frame.observed).toMatchObject({
        nativeID: initial.active,
        accessibilityLabel: "Highlighted a",
        visible: true,
      });
      expect(sample.list).toBe(true);
      expect(sample.active).toBe(initial.active);
      expect(sample.frame.focus).toBe(editorTag);
      expect(sample.value).toEqual([]);
    }
    expect(finish.frame.composingSpan).toEqual([-1, -1]);
    expect(held.frame.events).toMatchObject([
      { type: "topHardwareKey", payload: { focusedTag: editorTag, key, isComposing: true } },
    ]);
    expect(held.keys).toEqual([{ key, composing: true, prevented: false }]);
    expect(release.frame.events).toEqual([]);
    expect(unmarked.active).toBe(optionB);
    expect(unmarked.active).toEqual(expect.any(String));
    expect(selected.list).toBe(false);
    expect(selected.value).toMatchObject([{ value: "b", reason: "item-press" }]);
    return;
  }
  if (autoHighlight) {
    const composing = await packet("compose-text", { text: "ch" });
    const finish = await packet("finish-composition");
    const settled = await packet();
    write(`${id}-${index}-send`, { action: "done" });
    write(`${id}-trace`, trace);

    expect(focused).toMatchObject({
      frame: { focus: editorTag, text: "", listVisible: false, composingSpan: [-1, -1] },
      list: false,
      open: [],
      input: [],
      highlight: [],
    });
    expect(composing.frame.composingSpan).toEqual([0, 2]);
    expect(composing.changes).toHaveLength(1);
    expect(composing.input).toEqual([{ value: "ch", reason: "input-change", fromEdit: true }]);
    expect(composing.open).toEqual([{ value: true, reason: "input-change", fromEdit: true }]);
    for (const sample of [finish, settled]) {
      expect(sample.frame).toMatchObject({
        focus: editorTag,
        text: "ch",
        composingSpan: [-1, -1],
        listVisible: true,
      });
      expect(sample.active).toBe(sample.editorOption);
      expect(sample.active).toEqual(expect.any(String));
      expect(sample.frame.observed).toMatchObject({
        nativeID: sample.active,
        visible: true,
        accessibilityLabel: "Highlighted cherry",
      });
      expect(sample.highlight).toMatchObject([{ value: "cherry", reason: "none" }]);
      expect(sample.changes).toEqual([]);
      expect(sample.value).toEqual([]);
    }
    expect(find("apple")).toBeUndefined();
    expect(find("banana")).toBeUndefined();
    return;
  }
  const arrowDown = staysOpen ? await packet("key-down", { key: "ArrowDown" }) : undefined;
  const arrowUp = staysOpen ? await packet("key-up", { key: "ArrowDown" }) : undefined;
  const region = await packet("compose-region");
  const first = await packet("compose-text", { text: nonempty ? "にほ" : "" });
  const next = nonempty
    ? await packet("compose-text", { text: "日本" })
    : await packet("compose-text", { text: "" });
  const finish = await packet("finish-composition");
  const repeatFinish = await packet("finish-composition");
  const settled = await packet();
  write(`${id}-${index}-send`, { action: "done" });
  write(`${id}-trace`, trace);

  expect(focused).toMatchObject({
    query: "x",
    list: true,
    frame: { focus: editorTag, text: "x", listVisible: true, composingSpan: [-1, -1] },
    input: [],
    open: [],
    value: [],
  });
  expect(region).toMatchObject({
    query: "x",
    frame: { focus: editorTag, beforeInput: editorTag, text: "x", composingSpan: [0, 1] },
    changes: [],
    input: [],
    open: [],
    value: [],
  });
  if (staysOpen) {
    // The registered arrow binding owns this key in both Android key configurations.
    expect(arrowDown!.frame.events).toMatchObject([
      { type: "topHardwareKey", payload: { key: "ArrowDown", focusedTag: editorTag } },
    ]);
    expect(arrowUp!.frame.events).toEqual([]);
    expect(region.highlight).toEqual([{ value: "apple", reason: "keyboard", fromEdit: false }]);
    expect(region.active).toBe(region.editorOption);
    expect(region.active).toBeTruthy();
    expect(region.frame.observed).toMatchObject({
      nativeID: region.active,
      accessibilityLabel: "Highlighted apple",
      visible: true,
    });
  }

  for (const sample of [first, next, finish, repeatFinish, settled]) {
    expect(sample.editorTag).toBe(editorTag);
    expect(sample.frame.focus).toBe(editorTag);
    expect(sample.frame.beforeInput).toBe(editorTag);
    expect(sample.editorChanges).toEqual(sample.changes);
  }
  expect(first.changes).toHaveLength(1);
  expect(first.frame.events.map(({ type }) => type)).toEqual(["topChange"]);
  expect(first.changes[0]).toMatchObject({
    text: nonempty ? "にほ" : "",
    target: editorTag,
    eventCount: expect.any(Number),
  });
  for (const payload of [...first.changes, ...next.changes]) {
    expect(Object.keys(payload).sort()).toEqual([
      "eventCount",
      "selection",
      "target",
      "text",
      "timeStamp",
    ]);
  }
  if (nonempty) {
    expect(first).toMatchObject({
      query: "にほ",
      frame: { text: "にほ", composingSpan: [0, 2], listVisible: true },
      input: [{ value: "にほ", reason: "input-change", fromEdit: true }],
      value: [],
    });
    expect(next).toMatchObject({
      query: "日本",
      frame: { text: "日本", composingSpan: [0, 2], listVisible: true },
      input: [
        { value: "にほ", reason: "input-change" },
        { value: "日本", reason: "input-change", fromEdit: true },
      ],
      value: [],
    });
    expect(next.changes).toHaveLength(1);
  } else {
    expect(first).toMatchObject({
      query: "",
      list: staysOpen,
      frame: { text: "", composingSpan: [-1, -1] },
    });
    expect(first.active).toBeUndefined();
    expect(next.changes).toEqual([]);
    expect(next.frame.events).toEqual([]);
    expect(first.input).toEqual([
      { value: "", reason: "input-change", fromEdit: true },
      { value: "", reason: "input-clear", fromEdit: true },
    ]);
    expect(first.value).toEqual([{ value: null, reason: "input-clear", fromEdit: true }]);
    if (staysOpen) {
      expect(first.highlight).toEqual([
        ...region.highlight.map((call) => ({ ...call, fromEdit: false })),
        { value: null, reason: "none", fromEdit: true },
      ]);
      expect(next.frame.observed).toMatchObject({ accessibilityLabel: "apple", visible: true });
    } else {
      expect(first.highlight).toEqual([]);
    }
  }
  expect(next.open).toEqual(
    staysOpen || nonempty ? [] : [{ value: false, reason: "input-clear", fromEdit: false }],
  );
  if (!staysOpen && !nonempty) {
    expect(first.open).toEqual([{ value: false, reason: "input-clear", fromEdit: true }]);
  }
  for (const sample of [next, finish, repeatFinish, settled]) {
    expect(sample.query).toBe(nonempty ? "日本" : "");
    expect(sample.frame.text).toBe(sample.query);
    expect(sample.list).toBe(staysOpen || nonempty);
    expect(sample.frame.listVisible).toBe(sample.list);
    expect(sample.active).toBeUndefined();
  }
  for (const sample of [finish, repeatFinish, settled]) {
    expect(sample.frame.composingSpan).toEqual([-1, -1]);
    expect(sample.frame.events).toEqual([]);
    expect(sample.changes).toEqual([]);
    for (const kind of ["input", "open", "highlight", "value"] as const) {
      expect(sample[kind]).toEqual(next[kind].map((call) => ({ ...call, fromEdit: false })));
    }
  }
  if (!nonempty) {
    for (const kind of ["input", "open", "highlight", "value"] as const) {
      expect(next[kind]).toEqual(first[kind].map((call) => ({ ...call, fromEdit: false })));
    }
  }
});
