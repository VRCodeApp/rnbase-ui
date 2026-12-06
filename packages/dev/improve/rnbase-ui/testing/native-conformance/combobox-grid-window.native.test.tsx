import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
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
const { DirectionProvider } =
  require("@rnbase-ui/react/direction-provider") as typeof import("@rnbase-ui/react/direction-provider");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const keyCodes = {
  a: 29,
  b: 30,
  c: 31,
  n: 42,
  e: 33,
  w: 51,
  " ": 62,
  ArrowDown: 20,
  ArrowUp: 19,
  ArrowLeft: 21,
  ArrowRight: 22,
  Shift: 59,
  "Shift+ArrowLeft": 21,
  "Shift+ArrowDown": 20,
  Home: 122,
  End: 123,
} as const;
type Key = keyof typeof keyCodes;
type Step = [
  key: Key,
  active: number | null | undefined,
  selection?: [number, number],
  text?: string,
  startingCaret?: number,
];
type Scenario = {
  id: string;
  rows: number[][];
  steps: Step[];
  autoHighlight?: boolean;
  rtl?: boolean;
  grouped?: boolean;
  options?: { value: string; label: string }[];
};
const evenRows = [
  [1, 2, 3],
  [4, 5, 6],
];
const unevenRows = [
  [1, 2, 3],
  [4, 5],
  [6, 7, 8, 9, 10],
];
const unevenMoves: Step[] = [
  ["ArrowDown", 1],
  ["ArrowRight", 2],
  ["ArrowRight", 3],
  ["ArrowDown", 5],
  ["ArrowUp", 2],
  ["ArrowDown", 5],
  ["ArrowDown", 7],
];
const { gridWindowTitles } = require("#combobox-editor-window-cases") as {
  gridWindowTitles: Record<string, string>;
};
const scenarios: Scenario[] = [
  {
    id: "9794",
    rows: [
      [1, 2],
      [3, 4],
    ],
    autoHighlight: true,
    options: [
      { value: "new-york", label: "new york" },
      { value: "new-jersey", label: "new jersey" },
      { value: "old-town", label: "old town" },
      { value: "other", label: "other" },
    ],
    steps: [
      ["n", undefined, [1, 1], "n"],
      ["e", undefined, [2, 2], "ne"],
      ["w", 1, [3, 3], "new"],
      [" ", 1, [4, 4], "new "],
    ],
  },
  {
    id: "6946",
    rows: evenRows,
    steps: [
      ["ArrowDown", 1],
      ["ArrowRight", 2],
      ["ArrowRight", 3],
      ["ArrowDown", 6],
      ["ArrowLeft", 5],
      ["ArrowUp", 2],
    ],
  },
  {
    id: "6995",
    rows: [
      [1, 2],
      [3, 4],
    ],
    steps: [
      ["ArrowDown", 1],
      ["Shift", 1],
      ["ArrowRight", 2],
    ],
  },
  {
    id: "7113",
    rows: [[1, 2]],
    autoHighlight: true,
    steps: [
      ["a", 1, [1, 1], "a"],
      ["ArrowRight", 2, [1, 1], "a"],
    ],
  },
  {
    id: "7144",
    rows: evenRows,
    rtl: true,
    steps: [
      ["ArrowDown", 1],
      ["ArrowLeft", 2],
      ["ArrowLeft", 3],
      ["ArrowRight", 2],
    ],
  },
  {
    id: "7189",
    rows: unevenRows,
    steps: [...unevenMoves, ["ArrowLeft", 6], ["ArrowUp", 4]],
  },
  {
    id: "7257",
    rows: unevenRows,
    grouped: true,
    steps: unevenMoves,
  },
  ...(["ArrowLeft", "ArrowRight"] as const).map((key): Scenario => ({
    id: key === "ArrowLeft" ? "7039" : "7076",
    rows: [[1, 2]],
    steps: [
      ["a", null, [1, 1], "a"],
      ["b", null, [2, 2], "ab"],
      ["c", null, [3, 3], "abc"],
      [key, null, [2, 2], "abc", key === "ArrowRight" ? 1 : undefined],
    ],
  })),
  {
    id: "editor-no-highlight",
    rows: [[1, 2]],
    steps: [
      ["a", null, [1, 1], "a"],
      ["b", null, [2, 2], "ab"],
      ["c", null, [3, 3], "abc"],
      ["ArrowLeft", null, [2, 2], "abc"],
      ["Home", null, [0, 0], "abc"],
      ["ArrowRight", null, [1, 1], "abc"],
      ["ArrowRight", null, [2, 2], "abc"],
      ["End", null, [3, 3], "abc"],
      ["Shift+ArrowLeft", null, [3, 2], "abc"],
    ],
  },
  {
    id: "editor-highlight",
    rows: [
      [1, 2],
      [3, 4],
    ],
    autoHighlight: true,
    steps: [
      ["a", 1, [1, 1], "a"],
      ["Shift+ArrowLeft", 1, [1, 0], "a"],
      ["Home", 1, [0, 0], "a"],
      ["Shift+ArrowDown", 1, [0, 1], "a"],
      ["End", 1, [1, 1], "a"],
      ["ArrowRight", 2, [1, 1], "a"],
    ],
  },
];

const exchange = process.env.RNBASE_COMBOBOX_GRID_EXCHANGE;
const genericKeys = process.env.RNBASE_COMBOBOX_GRID_GENERIC_KEYS !== "false";
const filter = new RegExp(process.env.RNBASE_COMBOBOX_GRID_FILTER ?? ".");
const selected = scenarios
  .filter(({ id }) => filter.test(id))
  .map((scenario) => ({
    ...scenario,
    title: gridWindowTitles[scenario.id],
  }));
const surface = 1;
const find = (id: string) => fabric.find(surface, id);

function Fixture({
  scenario,
  highlight,
  onValueChange,
}: {
  scenario: Scenario;
  onValueChange: (value: string | null) => void;
  highlight: (value: string | undefined, reason: string) => void;
}) {
  return (
    <View testID="surface">
      <PortalHost>
        <DirectionProvider direction={scenario.rtl ? "rtl" : "ltr"}>
          <Combobox.Root<string>
            grid
            defaultOpen={scenario.id !== "9794"}
            onValueChange={onValueChange}
            autoHighlight={scenario.autoHighlight}
            onItemHighlighted={(value, details) => highlight(value, details.reason)}
          >
            <Combobox.Input testID="editor" />
            <Combobox.Portal>
              <Combobox.Positioner>
                <Combobox.Popup>
                  <Combobox.List testID="grid">
                    {scenario.rows.map((cells, index) => {
                      const id = `row-${index}`;
                      const row = (
                        <Combobox.Row key={id} testID={id}>
                          {cells.map((value) => (
                            <Combobox.Item
                              key={value}
                              value={scenario.options?.[value - 1]?.value ?? String(value)}
                              testID={`cell-${value}`}
                              style={({ highlighted }) => ({
                                borderBottomWidth: highlighted ? 2 : 0,
                              })}
                            >
                              <Text>{scenario.options?.[value - 1]?.label ?? value}</Text>
                            </Combobox.Item>
                          ))}
                        </Combobox.Row>
                      );
                      return scenario.grouped ? (
                        <Combobox.Group key={id} testID={`group-${index}`}>
                          {row}
                        </Combobox.Group>
                      ) : (
                        row
                      );
                    })}
                  </Combobox.List>
                </Combobox.Popup>
              </Combobox.Positioner>
            </Combobox.Portal>
          </Combobox.Root>
        </DirectionProvider>
      </PortalHost>
    </View>
  );
}

type Identity = {
  nativeID?: string;
  resolves: boolean;
  role: string;
  parent: number;
  shown: boolean;
  x: number;
  y: number;
};
type Android = {
  before: number;
  focus: number;
  editorWindowFocus: boolean;
  hit: number;
  mouseInput: { action: string; buttons: number; source: number; downTime: number }[];
  stateDescription?: string;
  text: string;
  selection: [number, number];
  identities: Record<number, Identity>;
  events: { tag: number; type: string; payload: Record<string, unknown> }[];
  dispatched?: { action: number; code: number; source: number; modifiers: number };
};
const idle = (ms = 20) => React.act(async () => new Promise((resolve) => setTimeout(resolve, ms)));
function write(name: string, value: unknown) {
  const file = join(exchange!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}
async function read(name: string, timeout: number): Promise<Android> {
  const file = join(exchange!, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(file) && Date.now() < deadline) await idle(10);
  return JSON.parse(readFileSync(file, "utf8"));
}

function editorRelations(node: PopupWindowNode) {
  const handle = node.handle as {
    stateNode: { canonical: { currentProps: React.AriaAttributes } };
  };
  const props = handle.stateNode.canonical.currentProps;
  return { controls: props["aria-controls"], descendant: props["aria-activedescendant"] };
}

beforeAll(() => {
  if (exchange) write("scenarios", { ids: selected.map(({ id }) => id) });
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

(exchange ? test : test.skip).each(selected)("$id $title", async (scenario) => {
  const { id, steps, rows } = scenario;
  const callbacks: { value: string | undefined; reason: string }[] = [];
  const onValueChange = jest.fn();
  let step = 0;
  await React.act(async () =>
    fabric.renderer.render(
      <Fixture
        scenario={scenario}
        onValueChange={onValueChange}
        highlight={(value, reason) => callbacks.push({ value, reason })}
      />,
      surface,
      null,
      true,
    ),
  );
  await idle();
  const editor = find("editor")!.tag;
  function mountedGrid() {
    const grid = find("grid")?.tag;
    const rowTags = rows.flatMap((_, index) => find(`row-${index}`)?.tag ?? []);
    const groupTags = rows.flatMap((_, index) => find(`group-${index}`)?.tag ?? []);
    const cells = Object.fromEntries(
      rows.flat().flatMap((value) => {
        const cell = find(`cell-${value}`);
        return cell ? [[value, cell.tag] as const] : [];
      }),
    );
    return { grid, rowTags, groupTags, cells };
  }

  async function packet(action: string, key?: string, caret?: number) {
    const { grid, rowTags, groupTags, cells } = mountedGrid();
    const prefix = `${id}-${step++}`;
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface")!, nodes, ["comboboxActiveOption"]);
    const commands = fabric.dispatchCommand.mock.calls
      .filter(([, name]) =>
        ["focus", "blur", "setTextAndSelection", "focusPopupView"].includes(name),
      )
      .map(([node, name, args]) => ({ tag: node.tag, name, args }));
    fabric.dispatchCommand.mockClear();
    write(prefix + "-send", {
      action,
      key,
      caret,
      tree,
      commands,
      editor,
      rtl: !!scenario.rtl,
      rows: rowTags,
      observe: [
        editor,
        ...(grid === undefined ? [] : [grid]),
        ...rowTags,
        ...groupTags,
        ...Object.values(cells),
      ],
    });
    const native = await read(prefix + "-receive", step === 1 ? 150_000 : 45_000);
    await fabric.dispatchBatch(
      native.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    await idle();
    return {
      action,
      key,
      native,
      ...editorRelations(find("editor")!),
      highlighted: rows
        .flat()
        .filter((value) => find(`cell-${value}`)?.props?.borderBottomWidth === 2),
      callbacks: callbacks.slice(),
    };
  }

  const opensWithClick = id !== "9794" && !id.startsWith("editor-");
  const mouseDown = opensWithClick ? await packet("mouse-down") : undefined;
  const mouseUp = opensWithClick ? await packet("mouse-up") : undefined;
  const initial = await packet(opensWithClick ? "settle" : "focus");
  const checkpoints = [];
  for (const [key, active, selection, text, startingCaret] of steps) {
    const positioned =
      startingCaret === undefined
        ? undefined
        : await packet("position-caret", undefined, startingCaret);
    const down = await packet("down", key);
    const up = await packet("up", key);
    const settled = await packet("settle");
    checkpoints.push({
      key,
      active,
      selection,
      text,
      startingCaret,
      positioned,
      down,
      up,
      settled,
    });
  }
  write(`${id}-${step}-send`, { action: "done" });
  const { grid, rowTags, groupTags, cells } = mountedGrid();
  write(`${id}-summary`, {
    id,
    title: scenario.title,
    editor,
    grid,
    rows: rowTags,
    groups: groupTags,
    cells,
    mouseDown,
    mouseUp,
    initial,
    checkpoints,
    selectedValues: onValueChange.mock.calls,
  });

  if (mouseDown && mouseUp) {
    expect(mouseDown.native.before).not.toBe(editor);
    expect(mouseDown.native.hit).toBe(editor);
    expect(mouseDown.native.events).toContainEqual(
      expect.objectContaining({ tag: editor, type: "topTouchStart" }),
    );
    expect(mouseUp.native.hit).toBe(editor);
    expect(mouseUp.native.events).toContainEqual(
      expect.objectContaining({ tag: editor, type: "topTouchEnd" }),
    );
    expect(mouseUp.native.focus).toBe(editor);
    expect(mouseDown.native.mouseInput).toEqual([
      expect.objectContaining({ action: "ACTION_DOWN", buttons: 1, source: 8194 }),
    ]);
    expect(mouseUp.native.mouseInput).toEqual([
      expect.objectContaining({
        action: "ACTION_UP",
        buttons: 0,
        source: 8194,
        downTime: mouseDown.native.mouseInput[0]!.downTime,
      }),
    ]);
  }
  const opened = id === "9794" ? checkpoints[0]!.settled : initial;
  const identities = opened.native.identities;
  expect(grid).toEqual(expect.any(Number));
  const actualGrid = identities[grid!];
  expect(actualGrid).toEqual(
    expect.objectContaining({ role: "GRID", resolves: true, shown: true }),
  );
  expect(opened.controls).toBe(actualGrid!.nativeID);
  expect(initial.native.focus).toBe(editor);
  expect(initial.highlighted).toEqual([]);
  expect(initial.descendant).toBeUndefined();
  expect(initial.callbacks).toEqual([]);
  rows.forEach((row, index) => {
    const rowTag = rowTags[index]!;
    const groupTag = groupTags[index];
    if (groupTag) expect(identities[groupTag]).toMatchObject({ role: "ROWGROUP", parent: grid });
    expect(identities[rowTag]).toMatchObject({ role: "ROW", parent: groupTag ?? grid });
    if (index > 0)
      expect(identities[rowTag]!.y).toBeGreaterThan(identities[rowTags[index - 1]!]!.y);
    row.forEach((value, column) => {
      const cell = identities[cells[value]!]!;
      expect(cell).toMatchObject({ role: "CELL", parent: rowTag, resolves: true, shown: true });
      if (column > 0) {
        const previous = identities[cells[row[column - 1]!]!]!;
        expect(cell.x - previous.x).toBe(scenario.rtl ? -48 : 48);
        expect(cell.y).toBe(previous.y);
      }
    });
  });

  let lastActive: number | null = null;
  const expectedCallbacks: typeof callbacks = [];
  for (const {
    key,
    active,
    selection,
    text,
    startingCaret,
    positioned,
    down,
    up,
    settled,
  } of checkpoints) {
    if (positioned) {
      expect(positioned.native.focus).toBe(editor);
      expect(positioned.native.selection).toEqual([startingCaret, startingCaret]);
    }
    expect(down.native.dispatched).toMatchObject({ action: 0, source: 257, code: keyCodes[key] });
    expect(up.native.dispatched).toMatchObject({ action: 1, source: 257, code: keyCodes[key] });
    const scoped =
      key === "ArrowDown" ||
      key === "ArrowUp" ||
      (lastActive !== null && (key === "ArrowLeft" || key === "ArrowRight"));
    const events = [down, up, settled].flatMap((phase) => phase.native.events);
    const hardware = events.filter(({ type }) => type === "topHardwareKey");
    expect(hardware.map((event) => event.payload)).toEqual(
      scoped ? [expect.objectContaining({ key, focusedTag: editor })] : [],
    );
    if (genericKeys && !scoped) {
      const stockKey = key === "Home" || key === "End" ? "Unidentified" : key.replace("Shift+", "");
      for (const type of ["topKeyDown", "topKeyUp"]) {
        expect(events).toContainEqual(
          expect.objectContaining({
            tag: editor,
            type,
            payload: expect.objectContaining({ key: stockKey }),
          }),
        );
      }
    }
    for (const phase of [down, up, settled]) {
      expect(phase.native.before).toBe(editor);
      expect(phase.native.focus).toBe(editor);
      expect(phase.native.editorWindowFocus).toBe(true);
    }
    if (selection) expect(settled.native.selection).toEqual(selection);
    if (text !== undefined) expect(settled.native.text).toBe(text);
    if (id === "9794" && active === 1) {
      expect(settled.native.stateDescription).toBe("new york");
    }
    if (active === null) expect(settled.native.stateDescription).toBeUndefined();
    if (active === undefined) continue;
    if (active !== lastActive)
      expectedCallbacks.push({
        value:
          active === null ? undefined : (scenario.options?.[active - 1]?.value ?? String(active)),
        reason: /^[a-z]$/.test(key) ? "none" : "keyboard",
      });
    lastActive = active;
    expect(settled.callbacks).toEqual(expectedCallbacks);
    expect(settled.highlighted).toEqual(active == null ? [] : [active]);
    expect(settled.controls).toBe(actualGrid!.nativeID);
    const activeCell = active == null ? undefined : settled.native.identities[cells[active]!];
    if (active != null) expect(activeCell).toMatchObject({ resolves: true, shown: true });
    expect(settled.descendant).toBe(activeCell?.nativeID);
  }
  expect(onValueChange).not.toHaveBeenCalled();
});
