import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import type { GestureResponderEvent, TextInputProps } from "react-native";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

const fabric = createPopupWindowHarness({});
const { Pressable, Text, TextInput, View } =
  require("react-native") as typeof import("react-native");
const { Autocomplete } =
  require("@rnbase-ui/react/autocomplete") as typeof import("@rnbase-ui/react/autocomplete");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const exchange = process.env.RNBASE_AUTOCOMPLETE_HIGHLIGHT_EXCHANGE!;
const generic = process.env.RNBASE_AUTOCOMPLETE_HIGHLIGHT_GENERIC_KEYS !== "false";
const scenarios = [
  { id: "626", title: "keeps a keyboard highlight out of the read-only editor" },
  { id: "626-editable", title: "fills the editable editor using the same two ArrowDown presses" },
  { id: "910", title: "highlights only after the focused editor receives an arrow" },
  { id: "910-mouse", title: "highlights on the first arrow after a real editor click" },
  { id: "1244-true", title: "discards pending input-change highlighting after native blur" },
  { id: "1244-always", title: "highlights late results with always after native blur" },
  { id: "1218-focused", title: "applies pending input-change highlighting while focus stays" },
] as const;
const filter = new RegExp(process.env.RNBASE_AUTOCOMPLETE_HIGHLIGHT_FILTER ?? ".");
const selected = scenarios.filter(({ id }) => filter.test(id));
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const tag = (id: string) => find(id)?.tag;
const keyCodes = { ArrowDown: 20, ArrowUp: 19, Escape: 111, a: 29 } as const;
type Key = keyof typeof keyCodes;
type Frame = {
  beforeInput: number;
  focus: number;
  focusIdentity?: number;
  genericKeys: boolean;
  hit: number;
  text: string;
  listVisible: boolean;
  selection: [number, number];
  observed: { tag: number; focused: boolean; focusable: boolean; className: string };
  visible: number[];
  nodes: {
    tag: number;
    editable: boolean;
    focused: boolean;
    stateDescription: string | null;
  }[];
  inputKey?: { keyCode: number; action: number; source: number };
  events: {
    tag: number;
    type: string;
    payload: { key?: string; text?: string; target?: number; focusedTag?: number };
    projectedInitialText?: boolean;
  }[];
};

function write(name: string, value: unknown) {
  const file = join(exchange, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

async function read(name: string, timeout: number): Promise<Frame> {
  const file = join(exchange, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(file) && Date.now() < deadline) await wait(10);
  if (!existsSync(file)) throw new Error("Android did not publish " + name);
  return JSON.parse(readFileSync(file, "utf8"));
}

jest.setTimeout(300_000);
beforeAll(() => write("scenarios", { ids: selected.map(({ id }) => id) }));
beforeEach(() =>
  jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] }),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  jest.useRealTimers();
});

it.each(selected)("$id $title", async ({ id }) => {
  const early = id === "910" || id === "910-mouse";
  const asyncItems = id.startsWith("1244") || id === "1218-focused";
  const readOnly = id === "626";
  const itemIDs = asyncItems ? ["32"] : early ? ["apple", "banana"] : ["alpha", "beta"];
  const input = React.createRef<React.ComponentRef<typeof Autocomplete.Input>>();
  const calls: { name: string; value?: unknown; reason?: string; target?: number }[] = [];
  const trace: unknown[] = [];
  let index = 0;
  let editorProps: TextInputProps | undefined;

  const renderItem = (item: string) => (
    <Autocomplete.Item
      key={item}
      value={item}
      testID={item}
      style={({ highlighted }) => ({ borderBottomWidth: highlighted ? 2 : 0 })}
    >
      <Text>{item}</Text>
    </Autocomplete.Item>
  );
  const list = (
    <Autocomplete.List testID="list">
      {asyncItems || early ? renderItem : itemIDs.map(renderItem)}
    </Autocomplete.List>
  );

  async function render(items: string[] = []) {
    await React.act(async () =>
      fabric.renderer.render(
        <View testID="surface">
          <PortalHost>
            <Autocomplete.Root
              defaultValue=""
              mode={early || asyncItems ? "list" : "both"}
              readOnly={readOnly}
              inline={asyncItems}
              defaultOpen={asyncItems}
              autoHighlight={id === "1244-always" ? "always" : early || asyncItems}
              openOnInputClick={early}
              items={asyncItems ? items : early ? itemIDs : undefined}
              onOpenChange={(value, { reason }) => calls.push({ name: "open", value, reason })}
              onValueChange={(value, { reason }) => calls.push({ name: "value", value, reason })}
              onItemHighlighted={(value, { reason }) =>
                calls.push({ name: "highlight", value: value ?? null, reason })
              }
            >
              <Autocomplete.Input
                ref={input}
                testID="editor"
                nativeID="autocomplete-editor"
                showSoftInputOnFocus={false}
                onFocus={({ nativeEvent }) =>
                  calls.push({ name: "focus", target: nativeEvent.target })
                }
                onBlur={({ nativeEvent }) =>
                  calls.push({ name: "blur", target: nativeEvent.target })
                }
                render={
                  id === "910"
                    ? (props) => {
                        editorProps = props;
                        return <TextInput {...props} />;
                      }
                    : undefined
                }
              />
              {asyncItems ? (
                list
              ) : (
                <Autocomplete.Portal>
                  <Autocomplete.Positioner>
                    <Autocomplete.Popup>{list}</Autocomplete.Popup>
                  </Autocomplete.Positioner>
                </Autocomplete.Portal>
              )}
            </Autocomplete.Root>
          </PortalHost>
          <Pressable
            accessibilityRole="button"
            testID="outside"
            nativeID="blur-target"
            onPress={() => calls.push({ name: "outside" })}
          >
            <Text>Blur target</Text>
          </Pressable>
        </View>,
        surface,
        null,
        true,
      ),
    );
  }

  async function packet(
    label: string,
    action = "",
    options: { target?: number; key?: Key; text?: string } = {},
  ) {
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface")!, nodes, [
      "textInputMode",
      "readOnlyText",
      "comboboxActiveOption",
      "onKeyPress",
      "onSelectionChange",
    ]);
    const commands = takePopupFocusCommands(fabric, ["setTextAndSelection", "focusReadOnlyInput"]);
    const editor = tag("editor")!;
    const prefix = id + "-" + index++;
    const visible = itemIDs.flatMap((item) => tag(item) ?? []);
    write(prefix + "-send", {
      action,
      ...options,
      tree,
      commands,
      input: editor,
      list: tag("list"),
      inspect: [editor],
      observe: editor,
      observeVisible: visible,
      traceInputKey: true,
      coalesceTextChanges: true,
      absoluteDismissControls: [...nodes].flatMap(([tag, node]) => {
        const props = node.props as Record<string, unknown> | undefined;
        return props?.position === "absolute" && props.width === 1 && props.height === 1
          ? [tag]
          : [];
      }),
    });
    const native = await read(prefix + "-receive", index === 1 ? 150_000 : 45_000);
    await fabric.dispatchBatch(
      native.events.flatMap(({ tag: eventTag, type, payload, projectedInitialText }) => {
        const node = nodes.get(eventTag);
        return node && !projectedInitialText ? [{ node, type, payload }] : [];
      }),
    );
    await React.act(async () => jest.advanceTimersByTime(20));
    const props = find("editor")!.props as Record<string, unknown>;
    const scope = [...nodes.values()].find(
      (node) => (node.props as { inputTag?: number })?.inputTag === editor,
    );
    const scopeProps = scope?.props as { comboboxActiveOption?: string } | undefined;
    const frame = {
      native,
      editor,
      scope: scope?.tag,
      commands,
      value: props.text ?? "",
      active: scopeProps?.comboboxActiveOption ?? null,
      options: itemIDs.flatMap((item) => {
        const node = find(item);
        if (!node) return [];
        const props = node.props as Record<string, unknown>;
        return [
          { item, tag: node.tag, id: props.nativeID, highlighted: props.borderBottomWidth === 2 },
        ];
      }),
      calls: calls.slice(),
    };
    trace.push({ label, action, request: options, ...frame });
    return frame;
  }

  async function settle(label: string) {
    await packet(label);
    return packet(label);
  }

  async function key(value: Key, owner: number) {
    const down = await packet(value + " down", "key-down", { key: value });
    const up = await packet(value + " up", "key-up");
    for (const [action, frame] of [down, up].entries()) {
      expect(frame.native.beforeInput).toBe(owner);
      expect(frame.native.inputKey).toMatchObject({
        action,
        source: 257,
        keyCode: keyCodes[value],
      });
    }
    const events = [...down.native.events, ...up.native.events];
    if (owner === down.editor && value !== "a") {
      expect(down.scope).toEqual(expect.any(Number));
      expect(events.filter(({ type }) => type === "topHardwareKey")).toEqual([
        expect.objectContaining({
          tag: down.scope,
          payload: expect.objectContaining({ key: value, focusedTag: owner }),
        }),
      ]);
    } else {
      expect(events).not.toContainEqual(expect.objectContaining({ type: "topHardwareKey" }));
      if (generic) {
        for (const type of ["topKeyDown", "topKeyUp"]) {
          expect(events).toContainEqual(
            expect.objectContaining({
              tag: owner,
              type,
              payload: expect.objectContaining({ key: value, target: owner }),
            }),
          );
        }
      }
    }
    return settle(value + " settled");
  }

  async function click(target: number) {
    const down = await packet("mouse down", "mouse-down", { target });
    const up = await packet("mouse up", "mouse-up", { target });
    expect([down.native.hit, up.native.hit]).toEqual([target, target]);
    const frame = await packet("mouse settled");
    const settled = await packet("mouse settled");
    return {
      ...settled,
      clickEvents: [down, up, frame, settled].flatMap(({ native }) => native.events),
    };
  }

  function highlighted(frame: Awaited<ReturnType<typeof packet>>, expected: string | null) {
    const option = frame.options.find(({ item }) => item === expected);
    if (expected) {
      expect(option?.id).toEqual(expect.any(String));
      expect(frame.native.visible).toContain(option?.tag);
    }
    expect(frame.options.filter((item) => item.highlighted).map(({ item }) => item)).toEqual(
      expected === null ? [] : [expected],
    );
    expect(frame.active).toBe(expected);
    expect(
      frame.native.nodes.find(({ tag }) => tag === frame.editor)?.stateDescription ?? null,
    ).toBe(expected);
  }

  try {
    await render();
    const editor = tag("editor")!;
    const sibling = tag("outside")!;
    const initial = await settle("initial");
    expect(initial.native.genericKeys).toBe(generic);
    expect(initial.native.observed).toMatchObject({ tag: editor, className: "ReactEditText" });

    if (early) {
      const start = await packet("focus the sibling", "focus-from-touch", { target: sibling });
      expect(start.native.focus).toBe(sibling);
      if (id === "910") {
        // The first upstream fireEvent.click is deliberately independent of pointer focus.
        // Run its native handler equivalent before sending keys through the real Window.
        const onPressIn = editorProps?.onPressIn;
        expect(onPressIn).toEqual(expect.any(Function));
        await React.act(async () =>
          onPressIn?.({
            nativeEvent: { target: editor },
            target: input.current,
            currentTarget: input.current,
          } as unknown as GestureResponderEvent),
        );
        const isolated = await settle("isolated press without pointer focus");
        expect(isolated.native.focus).toBe(sibling);
        expect(isolated.native.listVisible).toBe(true);
        highlighted(isolated, null);
        for (let i = 0; i < 2; i++) {
          const unfocused = await key("ArrowDown", sibling);
          expect(unfocused.native.focus).toBe(sibling);
          highlighted(unfocused, null);
        }
        highlighted(await key("Escape", sibling), null);
      }
      const opened = await click(editor);
      expect(opened.native.focus).toBe(editor);
      expect(opened.native.listVisible).toBe(true);
      highlighted(opened, null);
      const navigated = await key(id === "910" ? "ArrowUp" : "ArrowDown", editor);
      expect(navigated.native.focus).toBe(editor);
      highlighted(navigated, id === "910" ? "banana" : "apple");
      return;
    }

    if (!asyncItems) {
      expect(
        (await packet("focus the sibling", "focus-from-touch", { target: sibling })).native.focus,
      ).toBe(sibling);
      await React.act(async () => input.current!.focus());
      const focused = await packet("focus through the public editor ref");
      expect(focused.commands).toContainEqual(
        expect.objectContaining({
          tag: readOnly ? focused.scope : editor,
          name: readOnly ? "focusReadOnlyInput" : "focus",
        }),
      );
      expect(focused.native.focus).toBe(editor);
      expect(focused.native.nodes).toContainEqual(
        expect.objectContaining({ tag: editor, editable: !readOnly, focused: true }),
      );
      expect(focused.native.events).toContainEqual(
        expect.objectContaining({ tag: editor, type: "topFocus" }),
      );
      expect(focused.native.listVisible).toBe(false);
      const first = await key("ArrowDown", editor);
      expect(first.native.listVisible).toBe(true);
      highlighted(first, null);
      const second = await key("ArrowDown", editor);
      expect(second.native.focusIdentity).toBe(focused.native.focusIdentity);
      expect(second.native.listVisible).toBe(true);
      highlighted(second, "alpha");
      expect(second.calls.filter(({ name }) => name === "highlight")).toEqual([
        { name: "highlight", value: "alpha", reason: "keyboard" },
      ]);
      expect(second.value).toBe(readOnly ? "" : "alpha");
      expect(second.native.text).toBe(readOnly ? "" : "alpha");
      expect(second.calls.filter(({ name }) => name === "value")).toEqual([]);
      if (readOnly) {
        const typed = await key("a", editor);
        expect(typed.native.focusIdentity).toBe(focused.native.focusIdentity);
        expect(typed.native.text).toBe("");
        expect(typed.value).toBe("");
        expect(typed.calls.filter(({ name }) => name === "value")).toEqual([]);
      }
      return;
    }

    const active = await click(editor);
    expect(active.native.focus).toBe(editor);
    expect(active.options).toEqual([]);
    for (const text of ["3", "2"]) {
      const edited = await packet("stock InputConnection commit " + text, "text", { text });
      expect(edited.native.events).toContainEqual(
        expect.objectContaining({
          tag: editor,
          type: "topChange",
          payload: expect.objectContaining({ text: text === "3" ? "3" : "32" }),
        }),
      );
    }
    const pending = await settle("query pending without results");
    expect(pending).toMatchObject({
      value: "32",
      options: [],
      native: { focus: editor, text: "32" },
    });
    if (id !== "1218-focused") {
      const pressed = await click(sibling);
      expect(pressed.calls.filter(({ name }) => name === "outside")).toEqual([{ name: "outside" }]);
      expect(pressed.native.focus).toBe(editor);
      expect(pressed.clickEvents).not.toContainEqual(
        expect.objectContaining({ tag: editor, type: "topBlur" }),
      );
      // Android's plain Pressable activates without transferring touch-mode focus.
      const blurred = await packet(
        "request stock focus on the pressed sibling",
        "focus-from-touch",
        {
          target: sibling,
        },
      );
      expect(blurred.native.focus).toBe(sibling);
      expect(blurred.native.focusIdentity).not.toBe(pending.native.focusIdentity);
      expect(blurred.native.events).toContainEqual(
        expect.objectContaining({ tag: editor, type: "topBlur" }),
      );
      expect(blurred.native.events).toContainEqual(
        expect.objectContaining({ tag: sibling, type: "topFocus" }),
      );
      expect(blurred.calls.filter(({ name }) => name === "blur")).toEqual([
        { name: "blur", target: editor },
      ]);
      expect(blurred.calls.filter(({ name }) => name === "outside")).toEqual([{ name: "outside" }]);
      expect(blurred.options).toEqual([]);
      expect(blurred.value).toBe("32");
    }
    await render(["32"]);
    const result = await settle("publish results after checking focus");
    expect(result.editor).toBe(editor);
    expect(result.native.focus).toBe(id === "1218-focused" ? editor : sibling);
    expect(result.native.listVisible).toBe(true);
    expect(result.native.visible).toEqual([tag("32")]);
    expect(result.value).toBe("32");
    expect(result.native.text).toBe("32");
    const hasHighlight = id !== "1244-true";
    highlighted(result, hasHighlight ? "32" : null);
    expect(result.calls.filter(({ name }) => name === "open")).toEqual([]);
    expect(result.calls.filter(({ name }) => name === "value")).toEqual([
      { name: "value", value: "3", reason: "input-change" },
      { name: "value", value: "32", reason: "input-change" },
    ]);
    expect(result.calls.filter(({ name }) => name === "highlight")).toEqual(
      hasHighlight ? [{ name: "highlight", value: "32", reason: "none" }] : [],
    );
  } finally {
    write(id + "-" + index + "-send", { action: "done" });
    write(id + "-trace", trace);
  }
});
