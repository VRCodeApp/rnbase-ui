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
type Step = [key: Key, active: number | null, selection?: [number, number], text?: string];
type Scenario = {
  id: string;
  title: string;
  rows: number[][];
  steps: Step[];
  autoHighlight?: boolean;
  rtl?: boolean;
  grouped?: boolean;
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
const scenarios: Scenario[] = [
  {
    id: "6946",
    title: "arrow keys navigate across rows and columns in grid mode",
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
    title: "does not re-report the highlight on keys the grid does not handle",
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
    title: "keeps grid navigation when autoHighlight surfaces an item before typing arrow keys",
    rows: [[1, 2]],
    autoHighlight: true,
    steps: [
      ["a", 1, [1, 1], "a"],
      ["ArrowRight", 2, [1, 1], "a"],
    ],
  },
  {
    id: "7144",
    title: "mirrors horizontal grid navigation in RTL mode",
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
    title: "supports uneven rows navigation",
    rows: unevenRows,
    steps: [...unevenMoves, ["ArrowLeft", 6], ["ArrowUp", 4]],
  },
  {
    id: "7257",
    title: "supports uneven rows navigation within groups",
    rows: unevenRows,
    grouped: true,
    steps: unevenMoves,
  },
  {
    id: "editor-no-highlight",
    title: "unclaimed horizontal keys and endpoints edit the stock selection",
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
    title: "shift selection and endpoints stay in an editor with an active cell",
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
const selected = scenarios.filter(({ id }) => filter.test(id));
const surface = 1;
const find = (id: string) => fabric.find(surface, id);

function Fixture({
  scenario,
  highlight,
}: {
  scenario: Scenario;
  highlight: (value: string | undefined, reason: string) => void;
}) {
  return (
    <View testID="surface">
      <PortalHost>
        <DirectionProvider direction={scenario.rtl ? "rtl" : "ltr"}>
          <Combobox.Root<string>
            grid
            defaultOpen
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
                              value={String(value)}
                              testID={`cell-${value}`}
                              style={({ highlighted }) => ({
                                borderBottomWidth: highlighted ? 2 : 0,
                              })}
                            >
                              <Text>{value}</Text>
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
  let step = 0;
  await React.act(async () =>
    fabric.renderer.render(
      <Fixture
        scenario={scenario}
        highlight={(value, reason) => callbacks.push({ value, reason })}
      />,
      surface,
      null,
      true,
    ),
  );
  await idle();
  const editor = find("editor")!.tag;
  const grid = find("grid")!.tag;
  const rowTags = rows.map((_, index) => find(`row-${index}`)!.tag);
  const groupTags = rows.flatMap((_, index) => find(`group-${index}`)?.tag ?? []);
  const cells = Object.fromEntries(rows.flat().map((value) => [value, find(`cell-${value}`)!.tag]));

  async function packet(action: string, key?: string) {
    const prefix = `${id}-${step++}`;
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface")!, nodes);
    const commands = fabric.dispatchCommand.mock.calls
      .filter(([, name]) =>
        ["focus", "blur", "setTextAndSelection", "focusPopupView"].includes(name),
      )
      .map(([node, name, args]) => ({ tag: node.tag, name, args }));
    fabric.dispatchCommand.mockClear();
    write(prefix + "-send", {
      action,
      key,
      tree,
      commands,
      editor,
      rtl: !!scenario.rtl,
      rows: rowTags,
      observe: [grid, editor, ...rowTags, ...groupTags, ...Object.values(cells)],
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

  const initial = await packet("focus");
  const checkpoints = [];
  for (const [key, active, selection, text] of steps) {
    const down = await packet("down", key);
    const up = await packet("up", key);
    const settled = await packet("settle");
    checkpoints.push({ key, active, selection, text, down, up, settled });
  }
  write(`${id}-${step}-send`, { action: "done" });
  write(`${id}-summary`, {
    id,
    title: scenario.title,
    editor,
    grid,
    rows: rowTags,
    groups: groupTags,
    cells,
    initial,
    checkpoints,
  });

  const identities = initial.native.identities;
  const actualGrid = identities[grid];
  expect(actualGrid).toEqual(
    expect.objectContaining({ role: "GRID", resolves: true, shown: true }),
  );
  expect(initial.controls).toBe(actualGrid!.nativeID);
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
  for (const { key, active, selection, text, down, up, settled } of checkpoints) {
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
    if (active !== lastActive)
      expectedCallbacks.push({ value: String(active), reason: key === "a" ? "none" : "keyboard" });
    lastActive = active;
    expect(settled.callbacks).toEqual(expectedCallbacks);
    expect(settled.highlighted).toEqual(active == null ? [] : [active]);
    expect(settled.controls).toBe(actualGrid!.nativeID);
    const activeCell = active == null ? undefined : settled.native.identities[cells[active]!];
    if (active != null) expect(activeCell).toMatchObject({ resolves: true, shown: true });
    expect(settled.descendant).toBe(activeCell?.nativeID);
    if (selection) expect(settled.native.selection).toEqual(selection);
    if (text) expect(settled.native.text).toBe(text);
  }
});
