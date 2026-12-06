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

const fabric = createPopupWindowHarness({ getBoundingClientRect: () => [0, 48, 240, 48] });
const { View, TextInput } = require("react-native") as typeof import("react-native");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const exchange = process.env.RNBASE_MENU_FILTER_COMPOSITION_EXCHANGE!;
const legacy = Boolean(process.env.RNBASE_MENU_FILTER_LEGACY_BRIDGE);
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const labels = ["japanese", "rename", "empty"];
const both = ["japanese", "rename"];
const { compositionCases: cases } = require("#menu-filter-tail-catalog") as {
  compositionCases: Array<{ id: string; generic: boolean; kind: string }>;
};

type NativeEvent = {
  tag: number;
  type: string;
  projectedInitialText?: boolean;
  payload: Record<string, unknown>;
};
type Frame = {
  focus: number;
  beforeInput: number;
  text: string;
  composingSpan: [number, number];
  genericKeys: boolean;
  events: NativeEvent[];
  listVisible: boolean;
  visible: number[];
};

function write(name: string, value: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function settle(ms = 30) {
  await React.act(async () => new Promise((resolve) => setTimeout(resolve, ms)));
}

async function read(name: string, timeout: number): Promise<Frame> {
  const path = join(exchange, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(path) && Date.now() < deadline) await settle(10);
  if (!existsSync(path)) throw new Error(`Android did not respond to ${name}`);
  return JSON.parse(readFileSync(path, "utf8"));
}

beforeAll(() =>
  write("scenarios", {
    ids: cases.map(({ id }) => id),
    genericKeys: Object.fromEntries(cases.map(({ id, generic }) => [id, generic])),
  }),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

test.each(cases)("$id", async ({ id, generic, kind }) => {
  const candidate = kind.startsWith("candidate-");
  const submenu = kind === "candidate-submenu";
  const activate = jest.fn();
  const inputKeyDown = jest.fn();
  const inputChange = jest.fn();
  const onValueChange = jest.fn();
  await React.act(async () =>
    fabric.renderer.render(
      <View testID="surface">
        <TextInput testID="outside" showSoftInputOnFocus={false} />
        <PortalHost>
          <Menu.FilterProvider
            onValueChange={(next, details) => {
              onValueChange(next, details);
              if (kind === "query-veto") details.cancel();
            }}
          >
            <Menu.Root open={candidate ? undefined : true} defaultOpen={candidate}>
              {candidate && <Menu.Trigger>Actions</Menu.Trigger>}
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Input
                      testID="input"
                      aria-label="Filter actions"
                      onKeyDown={(event) => inputKeyDown(event.nativeEvent.key)}
                      showSoftInputOnFocus={false}
                      onChange={(event) => {
                        inputChange(event.nativeEvent);
                        if (kind === "draft-veto" && event.nativeEvent.text === "日本") {
                          event.preventBaseUIHandler();
                        }
                      }}
                    />
                    {!candidate && <Menu.Empty testID="empty">No actions found.</Menu.Empty>}
                    <Menu.List testID="list">
                      {!candidate && <Menu.Item testID="japanese">日本語</Menu.Item>}
                      {submenu ? (
                        <Menu.FilterProvider>
                          <Menu.SubmenuRoot>
                            <Menu.SubmenuTrigger testID="move" openOnHover={false}>
                              Move to folder
                            </Menu.SubmenuTrigger>
                            <Menu.Portal>
                              <Menu.Positioner>
                                <Menu.Popup>
                                  <Menu.Input
                                    testID="folders"
                                    aria-label="Filter folders"
                                    showSoftInputOnFocus={false}
                                  />
                                  <Menu.List>
                                    <Menu.Item>Documents</Menu.Item>
                                  </Menu.List>
                                </Menu.Popup>
                              </Menu.Positioner>
                            </Menu.Portal>
                          </Menu.SubmenuRoot>
                        </Menu.FilterProvider>
                      ) : (
                        <Menu.Item testID="rename" onClick={activate}>
                          Rename
                        </Menu.Item>
                      )}
                    </Menu.List>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </Menu.FilterProvider>
        </PortalHost>
      </View>,
      surface,
      null,
      true,
    ),
  );
  await settle();

  const editor = find("input")!.tag;
  const outside = find("outside")!.tag;
  const list = find("list")!.tag;
  const tags = new Map<number, string>();
  const trace: unknown[] = [];
  let index = 0;

  async function packet(
    action = "",
    options: { target?: number; text?: string; key?: string } = {},
  ) {
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface")!, nodes, [
      "textInputMode",
      "otpComposition",
      "submitBehavior",
      "onKeyPress",
      "onSelectionChange",
    ]);
    for (const label of labels) {
      const node = find(label);
      if (node) tags.set(node.tag, label);
    }
    const prefix = `${id}-${index++}`;
    const registration = [...nodes.values()].find((node) => {
      const props = node.props as { inputTag?: number; otpComposition?: boolean } | undefined;
      return props?.inputTag === editor && props.otpComposition;
    })?.tag;
    write(prefix + "-send", {
      action,
      ...options,
      tree,
      commands: takePopupFocusCommands(fabric, ["setTextAndSelection"]),
      coalesceTextChanges: true,
      traceComposition: true,
      freshKeyClock: candidate,
      traceInputKey: candidate,
      input: editor,
      list,
      observeVisible: [...tags.keys()],
    });
    const native = await read(prefix + "-receive", index === 1 ? 300_000 : 45_000);
    const events = native.events.filter((event) => !event.projectedInitialText);
    inputKeyDown.mockClear();
    await fabric.dispatchBatch(
      events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    await settle();
    const inputProps = (
      find("input")?.handle as
        | { stateNode: { canonical: { currentProps: React.AriaAttributes } } }
        | undefined
    )?.stateNode.canonical.currentProps;
    const result = {
      action,
      ...options,
      active: inputProps?.["aria-activedescendant"],
      option: find(submenu ? "move" : "rename")?.props?.nativeID,
      submenuEditor: find("folders")?.tag,
      activations: activate.mock.calls.length,
      callerKeys: inputKeyDown.mock.calls.flat(),
      native,
      registration,
      editor: find("input")?.tag,
      value: find("input")?.props?.text,
      rendered: labels.filter((label) => {
        const node = find(label);
        const props = node?.props as { display?: string } | undefined;
        return node != null && props?.display !== "none";
      }),
      visible: labels.filter((label) => native.visible.some((tag) => tags.get(tag) === label)),
      events,
      phases: events.filter(({ type }) => type === "topOtpComposition"),
      changes: inputChange.mock.calls.map(([event]) => event.text),
      notifications: onValueChange.mock.calls.map(([value, details]) => [value, details.reason]),
    };
    trace.push(result);
    return result;
  }

  if (candidate) {
    try {
      await packet();
      expect((await packet()).native.focus).toBe(editor);
      await packet("key-down", { key: "ArrowDown" });
      await packet("key-up", { key: "ArrowDown" });
      const highlighted = await packet();
      expect(highlighted.active).toEqual(expect.any(String));
      expect(highlighted.active).toBe(highlighted.option);

      const draft = kind === "candidate-space" ? " " : "r";
      const marked = await packet("compose-text", { text: draft });
      expect(marked.native.composingSpan).toEqual([0, 1]);
      expect(marked.value).toBe(draft);
      expect(marked.notifications).toEqual([]);
      expect(marked.activations).toBe(0);
      expect(marked.active).toBe(highlighted.active);

      if (kind === "candidate-space") {
        expect(marked.events).toContainEqual(
          expect.objectContaining({
            type: "topKeyPress",
            payload: expect.objectContaining({ key: " " }),
          }),
        );
        expect(marked.callerKeys).toEqual([" "]);
      }
      const key = submenu ? "ArrowRight" : kind === "candidate-space" ? " " : "Enter";
      const held = await packet("key-down", { key });
      expect(held.events).toMatchObject([
        { type: "topHardwareKey", payload: { key, isComposing: true, focusedTag: editor } },
      ]);
      expect(held.callerKeys).toEqual([key]);
      expect(held.native.focus).toBe(editor);
      expect(held.activations).toBe(0);
      expect(held.submenuEditor).toBeUndefined();
      expect(held.active).toBe(highlighted.active);
      await packet("compose-text", { text: "" });
      const finish = await packet("finish-composition");
      const released = await packet("key-up", { key });
      expect(finish.native.composingSpan).toEqual([-1, -1]);
      expect(released.activations).toBe(0);
      expect(released.submenuEditor).toBeUndefined();
      if (!released.active) {
        await packet("key-down", { key: "ArrowDown" });
        await packet("key-up", { key: "ArrowDown" });
      }
      expect((await packet()).active).toBe(highlighted.active);
      await packet("key-down", { key });
      await packet("key-up", { key });
      const ordinary = await packet();
      if (submenu) expect(ordinary.submenuEditor).toEqual(expect.any(Number));
      else expect(ordinary.activations).toBe(1);
    } finally {
      write(`${id}-${index}-send`, { action: "done" });
      write(`${id}-trace`, trace);
    }
    return;
  }
  const initial = await packet("focus", { target: editor });
  const first = await packet(kind === "ordinary" ? "replace-text" : "compose-text", {
    text: kind === "ordinary" ? "Ren" : "にほ",
  });
  const next = await packet(kind === "ordinary" ? "" : "compose-text", {
    ...(kind !== "ordinary" && { text: "日本" }),
  });
  const finish = await packet(
    kind === "ordinary" ? "" : kind === "blur" ? "focus" : "finish-composition",
    kind === "blur" ? { target: outside } : {},
  );
  const final = await packet(kind === "ordinary" || kind === "blur" ? "" : "finish-composition");
  write(`${id}-${index}-send`, { action: "done" });
  write(`${id}-trace`, trace);

  expect(initial).toMatchObject({
    native: { focus: editor, genericKeys: generic, text: "", composingSpan: [-1, -1] },
    value: "",
    rendered: both,
    visible: both,
    notifications: [],
  });
  for (const step of [first, next, finish, final]) {
    expect(step.editor).toBe(editor);
    expect(step.native.listVisible).toBe(true);
  }
  if (kind === "ordinary") {
    expect(first).toMatchObject({
      native: { text: "Ren", composingSpan: [-1, -1] },
      value: "Ren",
      changes: ["Ren"],
      notifications: [["Ren", "input-change"]],
      phases: [],
    });
    expect(final).toMatchObject({
      rendered: ["rename"],
      visible: ["rename"],
      notifications: first.notifications,
    });
    return;
  }

  expect(first.native).toMatchObject({ text: "にほ", focus: editor, composingSpan: [0, 2] });
  expect(first.value).toBe("にほ");
  for (const step of [first, next]) {
    const changes = step.events.filter(({ type, tag }) => type === "topChange" && tag === editor);
    expect(changes).toHaveLength(1);
    expect(Object.keys(changes[0]!.payload).sort()).toEqual([
      "eventCount",
      "selection",
      "target",
      "text",
      "timeStamp",
    ]);
  }
  if (legacy) {
    expect(initial.registration).toBeUndefined();
    expect(first).toMatchObject({
      phases: [],
      rendered: ["empty"],
      notifications: [["にほ", "input-change"]],
    });
    expect(next).toMatchObject({
      phases: [],
      visible: ["empty"],
      notifications: [
        ["にほ", "input-change"],
        [next.native.text, "input-change"],
      ],
    });
    expect(next.value).toBe(next.native.text);
    expect(final).toMatchObject({
      value: next.native.text,
      visible: next.native.text === "日本" ? ["japanese"] : ["empty"],
      notifications: next.notifications,
    });
    expect([...finish.events, ...final.events].some(({ type }) => type === "topChange")).toBe(
      false,
    );
    expect([...finish.phases, ...final.phases]).toEqual([]);
    return;
  }

  expect(first.notifications).toEqual([]);
  expect(next.native).toMatchObject({ text: "日本", focus: editor, composingSpan: [0, 2] });
  expect(next.changes).toEqual(["にほ", "日本"]);
  expect(initial.registration).toBeDefined();
  expect(first.phases).toMatchObject([
    { tag: initial.registration, payload: { phase: "start", focusedTag: editor, text: "" } },
  ]);
  expect(first.events.findIndex(({ type }) => type === "topOtpComposition")).toBeLessThan(
    first.events.findIndex(({ type }) => type === "topChange"),
  );
  expect(first).toMatchObject({ rendered: both, visible: both });
  expect(next).toMatchObject({
    value: kind === "draft-veto" ? "にほ" : "日本",
    rendered: both,
    visible: both,
    notifications: [],
    phases: [],
  });
  if (kind === "blur") {
    expect(finish).toMatchObject({
      native: { focus: outside },
      phases: [{ payload: { phase: "cancel", focusedTag: editor } }],
      notifications: [],
    });
    expect(final).toMatchObject({
      native: { text: "" },
      value: "",
      visible: both,
      notifications: [],
    });
    return;
  }
  if (kind === "draft-veto") {
    expect(final).toMatchObject({
      native: { text: "" },
      value: "",
      visible: both,
      notifications: [],
    });
    return;
  }
  expect(finish).toMatchObject({
    native: { composingSpan: [-1, -1], text: "日本", focus: editor },
    phases: [
      { tag: initial.registration, payload: { phase: "finish", focusedTag: editor, text: "日本" } },
    ],
    changes: next.changes,
    notifications: [["日本", "input-change"]],
  });
  expect(finish.events.some(({ type }) => type === "topChange")).toBe(false);
  expect(final).toMatchObject(
    kind === "query-veto"
      ? { native: { text: "" }, value: "", visible: both, notifications: finish.notifications }
      : {
          native: { text: "日本" },
          value: "日本",
          visible: ["japanese"],
          notifications: finish.notifications,
        },
  );
  expect(final.phases).toEqual([]);
});
