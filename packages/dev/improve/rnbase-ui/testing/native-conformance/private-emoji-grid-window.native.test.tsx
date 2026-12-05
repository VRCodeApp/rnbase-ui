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
import type { DismissDetails, Host } from "#popup-focus-dismiss-fixture";

const directory = process.env.RNBASE_PRIVATE_EMOJI_GRID_EXCHANGE!;
const genericKeys = process.env.RNBASE_PRIVATE_EMOJI_GRID_GENERIC_KEYS === "1";
const fabric = createPopupWindowHarness({});
const { Text, TextInput, View } = require("react-native") as typeof import("react-native");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { FloatingFocusManager, privateNative, useFloatingRootStore, useDismiss } =
  require("#floating-focus-replay-fixture") as typeof import("#floating-focus-replay-fixture");

type Store = ReturnType<typeof useFloatingRootStore>;
type Editor = React.ComponentRef<typeof TextInput>;
type KeyEvent = Parameters<NonNullable<React.ComponentProps<typeof TextInput>["onKeyDown"]>>[0];
type ChangeEvent = Parameters<NonNullable<React.ComponentProps<typeof TextInput>["onChange"]>>[0];
type Arrow = "ArrowDown" | "ArrowRight" | "ArrowUp" | "ArrowLeft";
type ListKey = Arrow | "Enter";
type ItemProps = Pick<
  React.ComponentProps<typeof Button>,
  "onFocus" | "onPointerEnter" | "onPointerMove" | "onPointerLeave"
>;
type NavigateGrid = (
  event: KeyEvent,
  from: number,
  items: React.RefObject<(Host | null)[]>,
  orientation: string,
  loop: boolean,
  rtl: boolean,
  disabled: number[],
  min: number,
  max: number,
) => number | null;

const { FloatingPortal } = privateNative<{
  FloatingPortal: React.ComponentType<{ store: Store; children: React.ReactNode }>;
}>("utils/popups/portal/FloatingPortal.native.js");
const { useClick } = privateNative<{
  useClick: (store: Store) => { reference: React.ComponentProps<typeof Button> };
}>("utils/popups/interactions/useClick.native.js");
const { useListNavigation } = privateNative<{
  useListNavigation: (
    store: Store,
    options: {
      listRef: React.RefObject<(Host | null)[]>;
      activeIndex: number | null;
      onNavigate: ((index: number | null, event: KeyEvent) => void) | undefined;
      orientation: "horizontal";
      loopFocus: boolean;
      focusItemOnOpen: false;
      virtual: boolean;
      allowEscape: boolean;
      grid: NavigateGrid;
    },
  ) => {
    reference: {
      onChange: (event: ChangeEvent) => void;
      onKeyDown: (event: KeyEvent) => void;
      "aria-activedescendant"?: string;
    };
    floating: React.ComponentProps<typeof View>;
    item: ItemProps;
  };
}>("utils/popups/interactions/useListNavigation.native.js");
const { gridNavigation } = privateNative<{
  gridNavigation: (...args: [...Parameters<NavigateGrid>, columns: number]) => number | null;
}>("utils/popups/interactions/gridNavigation.js");
const { nativePopupItemMetadata } = privateNative<{
  nativePopupItemMetadata: WeakMap<Host, { disabled: boolean; id: string }>;
}>("utils/popups/interactions/nativePopupItemMetadata.native.js");
const { NativeHardwareInput } = privateNative<{
  NativeHardwareInput: React.ComponentType<{
    targetRef: React.RefObject<Editor | null>;
    keys: readonly ListKey[];
    onKeyDown: (event: KeyEvent) => void;
    children: React.ReactNode;
  }>;
}>("internals/NativeHardwareKeyScope.native.js");

const grid: NavigateGrid = (...args) => gridNavigation(...args, 3);
const keys = ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft", "Enter"] as const;
const emojis = [
  ["apple", "🍎"],
  ["orange", "🍊"],
  ["watermelon", "🍉"],
  ["strawberry", "🍓"],
  ["pear", "🍐"],
  ["banana", "🍌"],
  ["pineapple", "🍍"],
  ["cherry", "🍒"],
  ["peach", "🍑"],
] as const;
const byName = Object.fromEntries(emojis);
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const nativeKey = (event: KeyEvent) =>
  (event as KeyEvent & { key?: string }).key ?? event.nativeEvent.key;
const cases = [
  {
    id: "1310-appl",
    text: "appl",
    moves: [
      ["ArrowDown", 0],
      ["ArrowDown", 0],
    ],
  },
  {
    id: "1340-o",
    text: "o",
    moves: [
      ["ArrowDown", 1],
      ["ArrowDown", 1],
    ],
  },
  {
    id: "1340-fresh",
    text: "",
    moves: [
      ["ArrowDown", 0],
      ["ArrowDown", 3],
      ["ArrowRight", 4],
      ["ArrowUp", 7],
    ],
  },
  { id: "explicit-opt-out", text: "", moves: [] },
] satisfies { id: string; text: string; moves: [Arrow, number][] }[];

type Observations = {
  opened: { open: boolean; reason: string }[];
  edits: { text: string; target: number; eventCount: number }[];
  navigation: { index: number | null; key: string | undefined }[];
  editorFocus: number[];
};

function EmojiPicker({ calls, optOut }: { calls: Observations; optOut: boolean }) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [selected, setSelected] = React.useState<string | null>(null);
  const [activeIndex, setActiveIndex] = React.useState<number | null>(null);
  const editor = React.useRef<Editor>(null);
  const listRef = React.useRef<(Host | null)[]>([]);
  const store = useFloatingRootStore({
    open,
    onOpenChange(next: boolean, details: DismissDetails) {
      calls.opened.push({ open: next, reason: details.reason });
      setOpen(next);
    },
  });
  const reference = React.useCallback(
    (anchorElement: Host | null) => store.update({ anchorElement }),
    [store],
  );
  const floating = React.useCallback(
    (positionerElement: Host | null) => store.update({ positionerElement }),
    [store],
  );
  const click = useClick(store);
  const dismiss = useDismiss(store);
  const navigation = useListNavigation(store, {
    listRef,
    onNavigate: open
      ? (index, event) => {
          calls.navigation.push({ index, key: nativeKey(event) });
          setActiveIndex(index);
        }
      : undefined,
    activeIndex,
    orientation: "horizontal",
    loopFocus: true,
    focusItemOnOpen: false,
    virtual: true,
    allowEscape: true,
    grid,
  });
  const filtered = emojis.filter(([name]) =>
    name.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
  );

  React.useLayoutEffect(() => {
    listRef.current.length = filtered.length;
  }, [filtered.length]);
  React.useEffect(() => {
    if (!open) {
      setSearch("");
      setActiveIndex(null);
    }
  }, [open]);

  function selectActive() {
    const item = activeIndex == null ? undefined : filtered[activeIndex];
    if (item) {
      setSelected(item[1]);
      setOpen(false);
    }
  }

  function onKeyDown(event: KeyEvent) {
    if (nativeKey(event) === "Enter") selectActive();
    else navigation.reference.onKeyDown(event);
  }

  return (
    <View testID="surface">
      <PortalHost>
        <Button
          {...click.reference}
          ref={reference}
          testID="opener"
          accessibilityLabel="Choose emoji"
        >
          Choose emoji
        </Button>
        <View testID="selection" nativeID={selected ?? undefined} collapsable={false} />
        {open && (
          <FloatingPortal store={store}>
            <FloatingFocusManager
              store={store}
              modal={false}
              initialFocus={optOut ? false : undefined}
            >
              <View
                {...navigation.floating}
                {...dismiss.floating}
                ref={floating}
                testID="popup"
                collapsable={false}
              >
                <NativeHardwareInput targetRef={editor} keys={keys} onKeyDown={onKeyDown}>
                  <TextInput
                    ref={editor}
                    testID="editor"
                    nativeID="emoji-search"
                    placeholder="Search emoji"
                    value={search}
                    showSoftInputOnFocus={false}
                    {...navigation.reference}
                    onKeyDown={onKeyDown}
                    onFocus={({ nativeEvent }) => calls.editorFocus.push(nativeEvent.target)}
                    onChange={(event) => {
                      navigation.reference.onChange(event);
                      const { text, target, eventCount } = event.nativeEvent;
                      calls.edits.push({ text, target, eventCount });
                      setActiveIndex(null);
                      setSearch(text);
                    }}
                  />
                </NativeHardwareInput>
                {filtered.length === 0 ? (
                  <Text>No results.</Text>
                ) : (
                  <View testID="list" role="list" collapsable={false}>
                    {filtered.map(([name, emoji], index) => (
                      <Button
                        {...navigation.item}
                        key={name}
                        testID={name}
                        nativeID={name}
                        role="option"
                        accessibilityLabel={name}
                        disabled={name === "orange"}
                        accessibilityState={{ selected: selected === emoji }}
                        tabIndex={-1}
                        style={{ borderBottomWidth: activeIndex === index ? 2 : 0 }}
                        ref={(node) => {
                          if (!node) return undefined;
                          listRef.current[index] = node;
                          nativePopupItemMetadata.set(node, {
                            disabled: name === "orange",
                            id: name,
                          });
                          return () => {
                            if (listRef.current[index] === node) listRef.current[index] = null;
                            nativePopupItemMetadata.delete(node);
                          };
                        }}
                        onClick={selectActive}
                      >
                        {emoji}
                      </Button>
                    ))}
                  </View>
                )}
                <View testID="active-index" nativeID={String(activeIndex)} collapsable={false} />
              </View>
            </FloatingFocusManager>
          </FloatingPortal>
        )}
      </PortalHost>
    </View>
  );
}

type Frame = {
  beforeCommands: number;
  beforeInput: number;
  focus: number;
  focusIdentity?: number;
  focusClass?: string;
  genericKeys: boolean;
  hit: number;
  listVisible: boolean;
  popupVisible: boolean;
  observed?: { tag: number; className: string; focused: boolean; nativeID: string };
  editorConnection?: { accepted: boolean; selection: [number, number] };
  text?: string;
  selection?: [number, number];
  inputKey?: { action: number; keyCode: number; source: number; unicode: number };
  events: {
    tag: number;
    type: string;
    payload: Record<string, unknown>;
    projectedInitialText?: boolean;
  }[];
  nodes?: {
    tag: number;
    enabled: boolean;
    selected: boolean;
    focused: boolean;
    identity: number;
  }[];
};
const keyCodes: Record<string, number> = {
  a: 29,
  l: 40,
  o: 43,
  p: 44,
  ArrowUp: 19,
  ArrowDown: 20,
  ArrowRight: 22,
  Enter: 66,
};

function write(name: string, data: unknown) {
  const file = join(directory, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(data));
  renameSync(file + ".tmp", file);
}

async function read(name: string, timeout: number) {
  const file = join(directory, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(file) && Date.now() < deadline) await wait(10);
  if (!existsSync(file)) throw new Error("No Android frame for " + name);
  return JSON.parse(readFileSync(file, "utf8")) as Frame;
}

const selectedCases = cases.filter(({ id }) =>
  new RegExp(process.env.RNBASE_PRIVATE_EMOJI_GRID_FILTER ?? ".").test(id),
);

beforeAll(() => write("scenarios", { ids: selectedCases.map(({ id }) => id) }));
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

jest.setTimeout(240_000);
test.each(selectedCases)("mounted private EmojiPicker $id", async ({ id, text, moves }) => {
  let packet = 0;
  const trace: unknown[] = [];
  const calls: Observations = { opened: [], navigation: [], edits: [], editorFocus: [] };
  const optOut = id === "explicit-opt-out";
  await React.act(async () =>
    fabric.renderer.render(<EmojiPicker calls={calls} optOut={optOut} />, surface, null, true),
  );
  const opener = find("opener")!.tag;

  async function frame(label: string, action?: string, key?: string, probeInputConnection = false) {
    const file = id + "-" + packet++;
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface")!, nodes);
    const commands = takePopupFocusCommands(fabric, ["setTextAndSelection"]);
    const editor = find("editor")?.tag;
    const options = emojis.flatMap(([name]) => {
      const node = find(name);
      return node ? [{ name, tag: node.tag, active: node.props?.borderBottomWidth === 2 }] : [];
    });
    write(file + "-send", {
      tree,
      commands,
      action,
      key,
      target: opener,
      input: editor,
      observe: editor,
      probeInputConnection,
      popup: find("popup")?.tag,
      list: find("list")?.tag,
      traceInputKey: true,
      traceChipRemove: true,
      inspect: [editor, ...options.map(({ tag }) => tag)].filter((tag) => tag != null),
    });
    const native = await read(file + "-receive", packet === 1 ? 150_000 : 45_000);
    await fabric.dispatchBatch(
      native.events.flatMap(({ tag, type, payload, projectedInitialText }) => {
        const node = nodes.get(tag);
        return node && !projectedInitialText ? [{ node, type, payload }] : [];
      }),
    );
    await React.act(async () => wait(25));
    const active = find("active-index")?.props?.nativeID;
    const activeDescendant = (
      find("editor")?.handle as
        | { stateNode: { canonical: { currentProps: Record<string, unknown> } } }
        | undefined
    )?.stateNode.canonical.currentProps["aria-activedescendant"];
    const reading = { native, options, active, activeDescendant, commands };
    trace.push({ label, action, key, editor, ...reading, calls: structuredClone(calls) });
    return reading;
  }

  async function press(key: string) {
    const editor = find("editor")!.tag;
    const down = await frame(key + " down", "key-down", key);
    const up = await frame(key + " up", "key-up", key);
    for (const [index, phase] of [down, up].entries()) {
      expect(phase.native.inputKey).toMatchObject({
        action: index,
        source: 257,
        keyCode: keyCodes[key],
      });
    }
    const settled = await frame(key + " settled");
    if (keys.some((binding) => binding === key)) {
      const events = [down, up, settled].flatMap((phase) => phase.native.events);
      expect(events.filter(({ type }) => type === "topHardwareKey")).toEqual([
        expect.objectContaining({ payload: expect.objectContaining({ key, focusedTag: editor }) }),
      ]);
    } else {
      expect(down.native.inputKey?.unicode).toBe(key.charCodeAt(0));
    }
    return settled;
  }

  try {
    await frame("closed");
    expect(find("editor")).toBeUndefined();
    const down = await frame("opener mouse down", "mouse-down");
    const up = await frame("opener mouse up", "mouse-up");
    expect([down.native.hit, up.native.hit]).toEqual([opener, opener]);
    expect(up.native.events).toContainEqual(
      expect.objectContaining({ tag: opener, type: "topClick" }),
    );
    expect(calls.opened).toEqual([{ open: true, reason: "trigger-press" }]);
    expect(calls.navigation).toEqual([]);
    const editor = find("editor")!.tag;
    let opened = await frame("opening frame", undefined, undefined, true);
    for (let index = 0; index < 4 && opened.native.focus !== editor; index++) {
      opened = await frame("settle automatic focus", undefined, undefined, true);
    }
    if (optOut) {
      expect(opened.native.popupVisible).toBe(true);
      expect(opened.native.focus).not.toBe(editor);
      expect(opened.native.editorConnection?.accepted).toBe(false);
      expect(calls.editorFocus).toEqual([]);
      return;
    }
    const identity = opened.native.focusIdentity;
    expect(opened.native.genericKeys).toBe(genericKeys);
    expect(opened.native.observed).toMatchObject({
      tag: editor,
      className: "ReactEditText",
      focused: true,
      nativeID: "emoji-search",
    });
    expect(opened.native.focus).toBe(editor);
    expect(identity).toBeGreaterThan(0);
    expect(opened.native.editorConnection).toMatchObject({ accepted: true, selection: [0, 0] });
    expect(opened.native.listVisible).toBe(true);
    expect(calls.editorFocus).toEqual([editor]);

    let query = "";
    for (const letter of text) {
      const priorEdits = calls.edits.length;
      const after = await press(letter);
      query += letter;
      expect(after.native.focus).toBe(editor);
      expect(after.native.focusIdentity).toBe(identity);
      expect(after.native.text).toBe(query);
      expect(after.native.selection).toEqual([query.length, query.length]);
      expect(after.active).toBe("null");
      const edits = calls.edits.slice(priorEdits);
      expect(edits.length).toBeGreaterThan(0);
      for (const edit of edits) expect(edit).toMatchObject({ text: query, target: editor });
    }
    expect(
      calls.edits.every(
        ({ eventCount }, index) => index === 0 || eventCount > calls.edits[index - 1]!.eventCount,
      ),
    ).toBe(true);

    const filtered = await frame("filtered grid", undefined, undefined, true);
    expect(filtered.options.map(({ name }) => name)).toEqual(
      emojis.filter(([name]) => name.includes(text)).map(([name]) => name),
    );
    expect(filtered.active).toBe("null");
    expect(filtered.native.editorConnection).toMatchObject({
      accepted: true,
      selection: [text.length, text.length],
    });
    for (const [key, expectedIndex] of moves) {
      const after = await press(key);
      expect(after.native.focus).toBe(editor);
      expect(after.native.focusIdentity).toBe(identity);
      expect(after.native.text).toBe(text);
      expect(after.native.selection).toEqual([text.length, text.length]);
      expect(after.native.listVisible).toBe(true);
      expect(after.active).not.toBe(filtered.active);
      const active = after.options[Number(after.active)];
      expect(active).toBeDefined();
      expect(after.options.filter(({ active: marked }) => marked)).toEqual([active]);
      expect(after.activeDescendant).toBe(active!.name);
      expect(after.native.nodes?.find((node) => node.tag === active!.tag)).toMatchObject({
        selected: false,
        focused: false,
      });
      const orange = after.options.find(({ name }) => name === "orange");
      if (orange) {
        expect(orange.active).toBe(false);
        expect(after.native.nodes?.find((node) => node.tag === orange.tag)).toMatchObject({
          enabled: false,
          selected: false,
        });
      }
      expect(after.active).toBe(String(expectedIndex));
    }
    expect(calls.navigation.length).toBeGreaterThan(0);
    expect(find("selection")?.props?.nativeID).toBeUndefined();

    if (id === "1340-fresh") {
      expect(find("cherry")?.props?.borderBottomWidth).toBe(2);
      const selected = await press("Enter");
      expect(find("selection")?.props?.nativeID).toBe(byName.cherry);
      expect(selected.native.popupVisible).toBe(false);
      expect(calls.edits).toEqual([]);
    }
  } finally {
    write(id + "-summary", { trace, calls });
    write(id + "-" + packet + "-send", { action: "done" });
  }
});
