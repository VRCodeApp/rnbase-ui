import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { NativeSyntheticEvent } from "react-native";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  type PopupWindowNode,
} from "#popup-window-fabric";

jest.setTimeout(360_000);

const fabric = createPopupWindowHarness({ getBoundingClientRect: () => [0, 0, 240, 48] });
const { TextInput, View } = require("react-native") as typeof import("react-native");
const { NumberField } =
  require("@rnbase-ui/react/number-field") as typeof import("@rnbase-ui/react/number-field");

const exchange = process.env.RNBASE_NUMBER_FIELD_CARET_EXCHANGE;
const genericKeys = process.env.RNBASE_NUMBER_FIELD_CARET_GENERIC_KEYS === "true";
const filter = new RegExp(process.env.RNBASE_NUMBER_FIELD_CARET_FILTER ?? ".");
const scenarios = (
  [
    "increment-133",
    "increment-carry",
    "scrub-128",
    "scrub-without-consumer",
    "root-3014",
    "stock-navigation",
    "root-3027",
    "root-3039",
    "stock-editor",
    "bounded-editor",
    "root-352",
    "root-352-ascii",
  ] as const
).filter((scenario) => filter.test(scenario));
type Range = [number, number];
const keys = {
  Home: { code: 122, caret: 0, editorHandles: true },
  End: { code: 123, caret: 1, editorHandles: true },
  PageUp: { code: 92, caret: 0, editorHandles: true },
  PageDown: { code: 93, caret: 1, editorHandles: true },
  Insert: { code: 124, caret: 1, editorHandles: false },
  F5: { code: 135, caret: 1, editorHandles: false },
};
type Key = keyof typeof keys;
const endpoints = ["Home", "End"] as const;
const unhandled = ["PageUp", "PageDown", "Insert", "F5"] as const;
const keyCommands = new Set(["focus", "blur", "setTextAndSelection"]);
const realSetTimeout = setTimeout;
type Event = { tag: number; type: string; payload: Record<string, unknown> };
type Frame = {
  before: number;
  focus: number;
  editorClass: string;
  text: string;
  selection: Range;
  composing: Range;
  activityKeys: [action: number, code: number, source: number, handled: boolean][];
  events: Event[];
};

function write(name: string, value: unknown) {
  const file = join(exchange!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

async function read(name: string, timeout: number): Promise<Frame> {
  const file = join(exchange!, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(file) && Date.now() < deadline) {
    await React.act(async () => new Promise((resolve) => realSetTimeout(resolve, 10)));
  }
  if (!existsSync(file)) throw new Error(`Android did not respond to ${name}`);
  return JSON.parse(readFileSync(file, "utf8"));
}

const surface = 1;
const find = (id: string) => fabric.find(surface, id)!;

beforeAll(() => {
  if (exchange) write("scenarios", { ids: scenarios });
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

(exchange ? test : test.skip).each(scenarios)("%s through the Android window", async (scenario) => {
  const increment = scenario.startsWith("increment");
  const scrub = scenario.startsWith("scrub");
  const stock = scenario === "stock-editor" || scenario === "stock-navigation";
  const navigation = scenario === "root-3014" || scenario === "stock-navigation";
  const bounded = scenario === "bounded-editor";
  const composing = scenario.startsWith("root-352");
  const initialValue = scenario === "increment-carry" ? 99 : increment || scrub ? 100 : 5;
  const selectOnFocus = scenario === "scrub-128";
  const editor = React.createRef<React.ComponentRef<typeof TextInput>>();
  const changes: [number | null, string][] = [];
  const commits: [number | null, string][] = [];
  const consumerKeys: [string, string, string, boolean][] = [];
  const consumerFocus = jest.fn(() => {
    if (selectOnFocus) editor.current!.setSelection(0, 3);
  });
  function observeKey(phase: string) {
    return (event: NativeSyntheticEvent<{ key: string; code: string }>) => {
      const { key, code } = event.nativeEvent;
      consumerKeys.push([phase, key, code, event.isDefaultPrevented()]);
    };
  }
  const editorProps = {
    ref: editor,
    testID: "input",
    onFocus: consumerFocus,
    onKeyDown: observeKey("down"),
    onKeyUp: observeKey("up"),
    onKeyPress(event: NativeSyntheticEvent<{ key: string }>) {
      consumerKeys.push(["press", event.nativeEvent.key, "", event.isDefaultPrevented()]);
    },
  };

  let step = 0;
  let nodes = new Map<number, PopupWindowNode>();
  const trace: unknown[] = [];
  const failures: string[] = [];
  function check(assertion: () => void) {
    try {
      assertion();
    } catch (error) {
      failures.push(String(error));
    }
  }
  async function packet(
    action: string,
    options: { target?: string; selection?: Range; key?: Key; code?: number; text?: string } = {},
  ) {
    const prefix = scenario + "-" + step++;
    const previous = nodes;
    nodes = new Map();
    const tree = projectPopupWindow(find("surface"), nodes, ["keyboardType", "onSelectionChange"]);
    const commands = fabric.dispatchCommand.mock.calls
      .filter(([node, name]) => nodes.has(node.tag) && keyCommands.has(name))
      .map(([node, name, args]) => ({ tag: node.tag, name, args }));
    fabric.dispatchCommand.mockClear();
    const input = find("input").tag;
    write(prefix + "-send", {
      tree,
      commands,
      action,
      input,
      target: options.target ? find(options.target).tag : undefined,
      selection: options.selection,
      text: options.text,
      code: options.key ? keys[options.key].code : options.code,
    });
    const frame = await read(prefix + "-receive", step === 1 ? 300_000 : 45_000);
    const keyOffset = consumerKeys.length;
    await fabric.dispatchBatch(
      frame.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag) ?? previous.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    const label = (tag: number) => nodes.get(tag)?.props?.testID ?? tag;
    const result = {
      action,
      ...options,
      before: label(frame.before),
      focus: label(frame.focus),
      editorClass: frame.editorClass,
      text: frame.text,
      selection: frame.selection,
      composing: frame.composing,
      activityKeys: frame.activityKeys,
      consumerKeys: consumerKeys.slice(keyOffset),
      events: frame.events.map(({ tag, type, payload }) => ({
        target: label(tag),
        type,
        text: payload.text,
        key: payload.key,
        code: payload.code,
        pointer: payload.pointerType,
        button: payload.button,
        focusedTarget:
          typeof payload.focusedTag === "number" ? label(payload.focusedTag) : undefined,
      })),
      commands: commands.map(({ tag, ...command }) => ({ target: label(tag), ...command })),
      changes: changes.slice(),
      commits: commits.slice(),
    };
    trace.push(result);
    return result;
  }

  async function key(name: Key) {
    const { code, caret, editorHandles } = keys[name];
    const down = await packet("key-down", { key: name });
    const up = await packet("key-up", { key: name });
    const settled = await packet("");
    check(() => {
      expect(settled).toMatchObject({
        focus: "input",
        editorClass: "ReactEditText",
        text: "5",
        selection: [caret, caret],
      });
      for (const [phase, action, frame] of [
        ["down", 0, down],
        ["up", 1, up],
      ] as const) {
        expect(frame.focus).toBe("input");
        expect(frame.events.filter(({ type }) => type === "topHardwareKey")).toEqual([]);
        expect(frame.consumerKeys).toEqual(
          genericKeys ? [[phase, "Unidentified", "Unidentified", false]] : [],
        );
        expect(frame.activityKeys).toEqual([[action, code, 257, action === 0 && editorHandles]]);
      }
    });
  }

  try {
    await React.act(async () =>
      fabric.renderer.render(
        <View testID="surface">
          <View testID="outside" focusable />
          {stock ? (
            <TextInput
              {...editorProps}
              defaultValue={navigation ? undefined : String(initialValue)}
            />
          ) : (
            <NumberField.Root
              defaultValue={composing || navigation ? undefined : initialValue}
              min={bounded ? 0 : undefined}
              max={bounded ? 9 : undefined}
              onValueChange={(value, details) => changes.push([value, details.reason])}
              onValueCommitted={(value, details) => commits.push([value, details.reason])}
            >
              {increment && <NumberField.Increment testID="increment" />}
              <NumberField.Input {...editorProps} />
              {scrub && <NumberField.ScrubArea testID="scrub" />}
            </NumberField.Root>
          )}
        </View>,
        surface,
        null,
        true,
      ),
    );

    if (increment || scrub) {
      const target = increment ? "increment" : "scrub";
      const before = await packet("focus", { target: "outside", selection: [1, 1] });
      // The process exchange can pause between phases of this short press.
      jest.useFakeTimers({ doNotFake: ["Date", "performance", "queueMicrotask", "setImmediate"] });
      const down = await packet("mouse-down", { target });
      const firstFocus = await packet("");
      const afterPress = await packet("");
      const expectedText = String(initialValue + (increment ? 1 : 0));
      const end = expectedText.length;
      const selection = selectOnFocus ? [0, end] : [end, end];
      await packet("mouse-up");
      const afterRelease = await packet("");
      check(() => {
        expect(before).toMatchObject({
          focus: "outside",
          selection: [1, 1],
          editorClass: "ReactEditText",
        });
        expect(down.events).toContainEqual(
          expect.objectContaining({
            type: "topPointerDown",
            target,
            pointer: "mouse",
            button: 0,
          }),
        );
        expect(firstFocus).toMatchObject({
          focus: "input",
          text: expectedText,
          selection: [end, end],
        });
        expect(afterPress).toMatchObject({ focus: "input", text: expectedText, selection });
        expect(afterRelease).toMatchObject({ focus: "input", text: expectedText, selection });
        expect(consumerFocus).toHaveBeenCalledTimes(1);
        if (increment) {
          expect(afterPress.changes).toEqual([[initialValue + 1, "increment-press"]]);
          expect(afterPress.commits).toEqual([]);
          expect(afterRelease.commits).toEqual(afterPress.changes);
        }
      });
    } else if (navigation) {
      await packet("focus", { target: "input" });
      await packet("ime", { text: "123" });
      expect(await packet("")).toMatchObject({ text: "123", focus: "input", selection: [3, 3] });
      // The same sequence also runs on a plain React Native TextInput. A request for
      // the native editor again after Tab matches the original event target for Enter.
      for (const [keyName, code, handlesDown] of [
        ["Backspace", 67, true],
        ["Delete", 112, false],
        ["ArrowLeft", 21, true],
        ["ArrowRight", 22, true],
        ["Tab", 61, false],
        ["Enter", 66, true],
      ] as const) {
        if (keyName === "Delete") await packet("select", { selection: [0, 0] });
        if (keyName === "ArrowLeft") await packet("select", { selection: [1, 1] });
        if (keyName === "Enter") await packet("focus", { target: "input" });
        const down = await packet("key-down", { code });
        const up = await packet("key-up", { code });
        const settled = await packet("");
        check(() => {
          const exits = keyName === "Tab" || keyName === "Enter";
          const nativeKey = keyName === "Delete" ? "Unidentified" : keyName;
          expect(down.before).toBe("input");
          expect(down.activityKeys).toEqual([[0, code, 257, handlesDown]]);
          expect(up.activityKeys).toEqual([[1, code, 257, false]]);
          expect([...down.events, ...up.events].map(({ type }) => type)).not.toContain(
            "topHardwareKey",
          );
          expect(down.consumerKeys).toEqual(
            genericKeys ? [["down", nativeKey, nativeKey, false]] : [],
          );
          expect(up.consumerKeys).toEqual(
            genericKeys && !exits ? [["up", nativeKey, nativeKey, false]] : [],
          );
          expect(settled).toMatchObject({
            focus: exits ? "outside" : "input",
            text: "12",
            selection: keyName === "Backspace" ? [2, 2] : [0, 0],
          });
        });
      }
      if (!stock) {
        expect(changes).toEqual([
          [123, "input-change"],
          [12, "input-change"],
        ]);
        expect(commits).toEqual([[12, "input-blur"]]);
      }
    } else if (composing) {
      await packet("focus", { target: "input" });
      for (const text of ["n", "ni"]) {
        const marked = await packet("compose", { text });
        check(() => {
          expect(marked).toMatchObject({
            focus: "input",
            text,
            composing: [0, text.length],
            changes: [],
            commits: [],
          });
          expect(marked.events).toContainEqual(
            expect.objectContaining({ type: "topChange", text }),
          );
        });
      }
      const finished = await packet("finish-composition");
      const replacement = scenario === "root-352" ? "一" : "1";
      const replaced = await packet("replace-text", { text: replacement });
      const blurred = await packet("focus", { target: "outside" });
      check(() => {
        expect(finished).toMatchObject({ composing: [-1, -1], changes: [], commits: [] });
        expect(finished.events.map((event) => event.type)).not.toContain("topChange");
        expect(replaced).toMatchObject({ text: replacement, composing: [-1, -1], focus: "input" });
        expect(replaced.events.filter((event) => event.type === "topChange")).toEqual([
          expect.objectContaining({ target: "input", text: replacement }),
        ]);
        expect(replaced.changes.map(([value]) => value)).toEqual([1]);
        expect(replaced.commits).toEqual([]);
        expect(blurred.focus).toBe("outside");
        expect(blurred.changes.map(([value]) => value)).toEqual([1]);
        expect(blurred.commits.map(([value]) => value)).toEqual([1]);
      });
    } else {
      await packet("focus", { target: "input", selection: [1, 1] });
      if (bounded) {
        for (const [name, value] of [
          ["Home", 0],
          ["End", 9],
        ] as const) {
          const down = await packet("key-down", { key: name });
          await packet("key-up", { key: name });
          const settled = await packet("");
          check(() => {
            expect(down.events).toContainEqual(
              expect.objectContaining({
                type: "topHardwareKey",
                key: name,
                focusedTarget: "input",
              }),
            );
            expect(settled).toMatchObject({ focus: "input", text: String(value) });
          });
        }
        check(() => {
          expect(changes).toEqual([
            [0, "keyboard"],
            [9, "keyboard"],
          ]);
          expect(commits).toEqual(changes);
        });
      } else {
        if (scenario !== "root-3039") {
          for (const name of endpoints) await key(name);
        }
        if (scenario !== "root-3027") {
          for (const name of unhandled) await key(name);
        }
        check(() => {
          expect(changes).toEqual([]);
          expect(commits).toEqual([]);
        });
      }
    }
  } finally {
    if (increment || scrub) jest.useRealTimers();
    write(scenario + "-" + step + "-send", { action: "done" });
    write(scenario + "-trace", { scenario, genericKeys, trace, failures });
  }
  expect(failures).toEqual([]);
});
