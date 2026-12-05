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

jest.setTimeout(200_000);
const measuredBounds = new Map<number, [number, number, number, number]>();
const fabric = createPopupWindowHarness({
  getBoundingClientRect: ({ tag }) => measuredBounds.get(tag) ?? [0, 0, 240, 48],
});
const { Text, TextInput, View } = require("react-native") as typeof import("react-native");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");

const exchange = process.env.RNBASE_SELECTION_FILTER_EXCHANGE;
const filter = new RegExp(process.env.RNBASE_SELECTION_FILTER_CASES ?? ".");
const cases = [
  "select-158",
  "select-158-explicit-label",
  "select-158-native-label",
  "select-252",
  "select-252-inline",
  "combobox-435",
  "combobox-471",
  "combobox-471-plain",
  "combobox-471-bare-editor",
  "combobox-471-single-line",
].filter((id) => filter.test(id));
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const countries = [
  { value: "au", label: "Australia" },
  { value: "fr", label: "France" },
  { value: "de", label: "Germany" },
  { value: "jp", label: "Japan" },
];
const extraProps = [
  "accessibilityLabel",
  "accessibilityLabelledBy",
  "accessibilityHint",
  "accessibilityViewIsModal",
  "multiline",
  "textInputMode",
  "filterTrigger",
  "onPointerMove",
  "onPointerLeave",
  "testID",
  "accessibilityElementsHidden",
];
type Calls = {
  open: [boolean, string][];
  nestedOpen: boolean[];
  value: unknown[];
  nestedValue: unknown[];
  filter: string[];
  highlight: (string | null)[];
};
function FilterFixture({ id, calls }: { id: string; calls: Calls }) {
  const semantics = id.startsWith("select-158");
  const inline = id === "select-252-inline";
  const options = semantics ? countries : countries.filter(({ value }) => value === "fr");
  const nestedPopup = (
    <Select.Positioner id="nested-positioner">
      <Select.Popup testID="nested-popup" id="nested-popup">
        <Select.List testID="nested-list">
          <Select.Item value="name" testID="name">
            Name
          </Select.Item>
        </Select.List>
      </Select.Popup>
    </Select.Positioner>
  );
  return (
    <Select.FilterProvider onValueChange={(query) => calls.filter.push(query)}>
      <Select.Root
        items={semantics ? countries : undefined}
        defaultOpen
        onOpenChange={(open, details) => calls.open.push([open, details.reason])}
        onValueChange={(value) => calls.value.push(value)}
      >
        {semantics && <Select.Label testID="country-label">Country</Select.Label>}
        <Select.Trigger id="trigger" testID="trigger">
          {semantics ? <Select.Value /> : "Country"}
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup
              id="popup"
              testID="popup"
              aria-label={id === "select-158-explicit-label" ? "Destination choices" : undefined}
              {...(id === "select-158-native-label"
                ? { accessibilityLabel: "Native options" }
                : {})}
            >
              <Select.Input id="filter" testID="input" aria-label="Filter countries" />
              {semantics ? (
                <>
                  <Select.Clear aria-label="Clear filter" />
                  <Select.Empty>No matches</Select.Empty>
                </>
              ) : (
                <Select.Root
                  defaultOpen
                  open={inline ? true : undefined}
                  modal={inline ? false : undefined}
                  onOpenChange={(open) => calls.nestedOpen.push(open)}
                  onValueChange={(value) => calls.nestedValue.push(value)}
                >
                  <Select.Trigger id="nested-trigger" testID="nested-trigger">
                    <Select.Value placeholder="Sort" />
                  </Select.Trigger>
                  {inline ? nestedPopup : <Select.Portal>{nestedPopup}</Select.Portal>}
                </Select.Root>
              )}
              <Select.List id="list" testID="list">
                {options.map((item) => (
                  <Select.Item key={item.value} value={item.value} testID={item.value}>
                    <Select.ItemText>{item.label}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </Select.FilterProvider>
  );
}

const notes = "alpha\nbravo\ncharlie";
function ComboboxFixture({ id, calls }: { id: string; calls: Calls }) {
  const plain = id === "combobox-471-plain" || id === "combobox-471-bare-editor";
  const multiline = id !== "combobox-471-single-line" && id !== "combobox-435";
  return (
    <Combobox.Root<string>
      openOnInputClick={false}
      defaultInputValue={plain || id === "combobox-435" ? undefined : multiline ? notes : "alpha"}
      onOpenChange={(open, details) => calls.open.push([open, details.reason])}
      onValueChange={(value) => calls.value.push(value)}
      onItemHighlighted={(value) => calls.highlight.push(value ?? null)}
    >
      <Combobox.Trigger testID="trigger">Open</Combobox.Trigger>
      {plain ? (
        <TextInput
          multiline
          testID="input"
          accessibilityLabel="notes"
          defaultValue={id === "combobox-471-bare-editor" ? notes : undefined}
        />
      ) : (
        <Combobox.Input
          testID="input"
          aria-label="Notes"
          render={<TextInput multiline={multiline} />}
        />
      )}
      {!plain && (
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup testID="popup">
              <Combobox.List testID="list">
                <Combobox.Item value="alpha" testID="alpha">
                  Alpha
                </Combobox.Item>
                <Combobox.Item value="beta" testID="beta">
                  Beta
                </Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      )}
    </Combobox.Root>
  );
}

type NativeNode = {
  tag: number;
  role: string;
  className: string;
  viewClass: string;
  contentDescription?: string;
  stateDescription?: string;
  editable: boolean;
  focusable: boolean;
  ignoredAncestor: boolean;
  important: number;
  multiLine: boolean;
  selected: boolean;
  visible: boolean;
  shown: boolean;
  bounds: [number, number, number, number];
};
type Frame = {
  focus: number;
  beforeCommands: number;
  beforeInput: number;
  text?: string;
  selection?: [number, number];
  lineCount?: number;
  touchMode: boolean;
  popupVisible: boolean;
  events: {
    tag: number;
    type: string;
    payload: Record<string, unknown>;
    projectedInitialText?: boolean;
  }[];
  nodes: NativeNode[];
};
const inspect = [
  "trigger",
  "country-label",
  "popup",
  "input",
  "list",
  "au",
  "fr",
  "de",
  "jp",
  "nested-trigger",
  "nested-popup",
  "nested-list",
  "name",
] as const;
function write(name: string, data: unknown) {
  const path = join(exchange!, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(data));
  renameSync(path + ".tmp", path);
}
async function read(name: string, timeout: number): Promise<Frame> {
  const path = join(exchange!, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(path) && Date.now() < deadline) await wait(10);
  if (!existsSync(path)) throw new Error("Missing Android response " + name);
  return JSON.parse(readFileSync(path, "utf8"));
}

beforeAll(() => {
  if (exchange) write("scenarios", { ids: cases });
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  measuredBounds.clear();
});

(exchange ? test : test.skip).each(cases)("Android selection semantics %s", async (id) => {
  const calls: Calls = {
    open: [],
    nestedOpen: [],
    value: [],
    nestedValue: [],
    filter: [],
    highlight: [],
  };
  let index = 0;
  let previous = new Map<number, PopupWindowNode>();
  const trace: unknown[] = [];
  const issues: string[] = [];
  function check(assert: () => void) {
    try {
      assert();
    } catch (error) {
      issues.push("Packet " + (index - 1) + ": " + String(error));
    }
  }
  async function packet(
    action?: string,
    options: { target?: string; key?: string; text?: string; caret?: number } = {},
  ) {
    const prefix = id + "-" + index++;
    const current = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface")!, current, extraProps);
    const commands = takePopupFocusCommands(fabric, ["setTextAndSelection"]);
    const { target, ...input } = options;
    const tags = inspect.flatMap((name) => (find(name) ? [find(name)!.tag] : []));
    write(prefix + "-send", {
      tree,
      commands,
      action,
      ...input,
      inspect: tags,
      target: target ? find(target)?.tag : undefined,
      input: find("input")?.tag,
      list: find("list")?.tag,
      popup: find("popup")?.tag,
      coalesceTextChanges: true,
    });
    const result = await read(prefix + "-receive", index === 1 ? 150_000 : 45_000);
    for (const node of result.nodes) measuredBounds.set(node.tag, node.bounds);
    await fabric.dispatchBatch(
      result.events.flatMap(({ tag, type, payload, projectedInitialText }) => {
        const node = current.get(tag) ?? previous.get(tag);
        return node && !projectedInitialText ? [{ node, type, payload }] : [];
      }),
    );
    await React.act(async () => {
      await wait(25);
    });
    const named = (tag: number) =>
      current.get(tag)?.props?.testID ?? previous.get(tag)?.props?.testID ?? tag;
    const frame = {
      action,
      ...options,
      focus: named(result.focus),
      beforeInput: named(result.beforeInput),
      text: result.text,
      selection: result.selection,
      lineCount: result.lineCount,
      touchMode: result.touchMode,
      popupVisible: result.popupVisible,
      commands,
      events: result.events.map((event) => ({ ...event, host: named(event.tag) })),
      nodes: Object.fromEntries((result.nodes ?? []).map((node) => [named(node.tag), node])),
      fabric: Object.fromEntries(
        inspect.flatMap((name) => {
          const p = find(name)?.props as Record<string, unknown> | undefined;
          return p
            ? [
                [
                  name,
                  {
                    nativeID: p.nativeID,
                    role: p.role,
                    label: p.accessibilityLabel,
                    labelledBy: p.accessibilityLabelledBy,
                    state: p.accessibilityState,
                    focusable: p.focusable,
                    text: readText(find(name)!),
                    important: p.importantForAccessibility,
                    active: p["aria-activedescendant"],
                  },
                ],
              ]
            : [];
        }),
      ),
      calls: structuredClone(calls),
    };
    trace.push(frame);
    previous = current;
    return frame;
  }
  async function key(value: string) {
    const down = await packet("key-down", { key: value });
    const up = await packet("key-up", { key: value });
    return { down, up, after: await packet() };
  }
  async function click(target: string) {
    await packet("mouse-down", { target });
    const release = await packet("mouse-up", { target });
    check(() => expect(release.events.some(({ host }) => host === target)).toBe(true));
    return packet();
  }
  function readText(node: PopupWindowNode): string {
    return String(node.props?.text ?? "") + node.children.map(readText).join("");
  }
  try {
    await React.act(async () =>
      fabric.renderer.render(
        <View testID="surface" collapsable={false}>
          <PortalHost>
            {id.startsWith("select-") ? (
              <FilterFixture {...{ id, calls }} />
            ) : (
              <ComboboxFixture {...{ id, calls }} />
            )}
            <View testID="outside" focusable={true} />
          </PortalHost>
        </View>,
        surface,
        null,
        true,
      ),
    );
    const starting = await packet();
    if (id.startsWith("select-158")) {
      const opened = starting.focus === "input" ? starting : await packet();
      check(() => expect(opened.focus).toBe("input"));
      check(() =>
        expect(opened.nodes.input).toMatchObject({
          viewClass: "ReactEditText",
          role: "SEARCHBOX",
          editable: true,
          contentDescription: "Filter countries",
        }),
      );
      check(() =>
        expect(opened.nodes.popup).toMatchObject({
          role: "DIALOG",
          contentDescription:
            id === "select-158-explicit-label"
              ? "Destination choices"
              : id === "select-158-native-label"
                ? "Native options"
                : "Country",
        }),
      );
      check(() => expect(opened.nodes.list.role).toBe("LIST"));
      check(() => expect(opened.nodes.list.contentDescription).toBe("Country"));
      check(() => expect(opened.nodes.trigger.ignoredAncestor).toBe(true));
      check(() => expect(opened.nodes.input.ignoredAncestor).toBe(false));
      check(() => expect(opened.fabric.trigger?.state).toMatchObject({ expanded: true }));
      check(() => expect(opened.fabric.trigger?.role).toBe("combobox"));
      for (const { value } of countries) {
        check(() => expect(opened.nodes[value]).toMatchObject({ role: "OPTION", focused: false }));
        check(() => expect(opened.fabric[value].nativeID).toEqual(expect.any(String)));
        check(() => expect(opened.fabric[value].focusable).toBe(false));
      }
      const arrow = await key("ArrowDown");
      check(() => expect(arrow.after.focus).toBe("input"));
      check(() => expect(calls.value).toEqual([]));
      await key("Escape");
      const closed = await packet();
      check(() => expect(closed.popupVisible).toBe(false));
      check(() => expect(closed.nodes.trigger.contentDescription).toBe("Country"));
      const reopened = await click("trigger");
      check(() => expect(reopened.focus).toBe("input"));
      check(() => expect(reopened.popupVisible).toBe(true));
    } else if (id.startsWith("select-252")) {
      const opened = await packet();
      const inline = id === "select-252-inline";
      check(() => expect(opened.popupVisible).toBe(true));
      check(() => expect(opened.nodes.fr).toBeDefined());
      check(() => expect(opened.nodes.name).toBeDefined());
      check(() => expect(opened.nodes["nested-popup"].role).not.toBe("DIALOG"));
      check(() => expect(opened.fabric["nested-trigger"].role).toBe("combobox"));
      check(() => expect(opened.focus).toBe("name"));
      check(() => expect(opened.nodes.input.ignoredAncestor).toBe(!inline));
      if (!opened.popupVisible || !opened.nodes.name?.shown) {
        throw new Error(
          issues.join("\n") || "Nested option is hidden before it can receive a press",
        );
      }
      if (!inline) {
        const selected = await click("name");
        check(() => expect(selected.popupVisible).toBe(true));
        check(() => expect(calls.nestedValue).toEqual(["name"]));
        check(() => expect(calls.value).toEqual([]));
      }
      const focused = await click("input");
      check(() => expect(focused.focus).toBe("input"));
      if (focused.focus === "input") {
        await packet("replace-text", { text: "zz" });
        const typed = await packet();
        check(() => expect(typed.text).toBe("zz"));
        check(() => expect(calls.filter).toContain("zz"));
        check(() => expect(typed.nodes.fr).toBeUndefined());
        check(() => expect(calls.value).toEqual([]));
        if (inline) {
          check(() => expect(typed.nodes.name).toBeDefined());
          check(() => expect(calls.nestedValue).toEqual([]));
          if (typed.nodes.name?.shown) {
            const selected = await click("name");
            check(() => expect(calls.nestedValue).toEqual(["name"]));
            check(() => expect(calls.value).toEqual([]));
            check(() => expect(selected.popupVisible).toBe(true));
            check(() => expect(selected.text).toBe("zz"));
          }
        } else {
          check(() => expect(typed.fabric["nested-trigger"].text).toBe("name"));
          check(() => expect(calls.nestedValue).toEqual(["name"]));
          await packet("focus-from-touch", { target: "outside" });
          const outside = await packet();
          check(() => expect(outside.focus).toBe("outside"));
          check(() => expect(outside.popupVisible).toBe(false));
        }
      }
    } else if (id === "combobox-435") {
      for (const direction of ["ArrowDown", "ArrowUp"]) {
        const focused = await packet("focus-from-touch", { target: "trigger" });
        check(() => expect(focused.focus).toBe("trigger"));
        const opened = await key(direction);
        check(() => expect(opened.after.focus).toBe("input"));
        check(() => expect(opened.after.popupVisible).toBe(true));
        const closed = await key("Escape");
        check(() => expect(closed.after.popupVisible).toBe(false));
      }
      check(() =>
        expect(calls.open).toEqual([
          [true, "list-navigation"],
          [false, "escape-key"],
          [true, "list-navigation"],
          [false, "escape-key"],
        ]),
      );
    } else if (id === "combobox-471-plain") {
      const pressed = await click("trigger");
      check(() => expect(pressed.nodes.trigger.role).toBe("COMBOBOX"));
      check(() => expect(pressed.popupVisible).toBe(false));
      const down = await key("ArrowDown");
      check(() => expect(down.after.popupVisible).toBe(false));
      const up = await key("ArrowUp");
      check(() => expect(up.after.popupVisible).toBe(false));
    } else {
      const focused = await click("input");
      check(() => expect(focused.focus).toBe("input"));
      const multiline = id !== "combobox-471-single-line";
      check(() =>
        expect(focused.nodes.input).toMatchObject({ editable: true, multiLine: multiline }),
      );
      check(() => expect(focused.popupVisible).toBe(false));
      if (!multiline) {
        const opens = await key("ArrowDown");
        check(() => expect(opens.after.popupVisible).toBe(true));
        check(() => expect(opens.after.focus).toBe("input"));
      } else {
        const atStart = await packet("select-text", { caret: 2 });
        check(() => expect(atStart.selection).toEqual([2, 2]));
        check(() => expect(atStart.lineCount).toBe(3));
        const down = await key("ArrowDown");
        check(() => expect(down.after.focus).toBe("input"));
        check(() => expect(down.after.selection?.[0]).not.toBe(2));
        check(() => expect(down.after.popupVisible).toBe(false));
        const up = await key("ArrowUp");
        check(() => expect(up.after.focus).toBe("input"));
        check(() => expect(up.after.text).toBe(notes));
        check(() => expect(up.after.popupVisible).toBe(false));
        check(() => expect(calls.open).toEqual([]));
        check(() => expect(calls.value).toEqual([]));
        if (id === "combobox-471") {
          await packet("focus", { target: "trigger" });
          const control = await key("ArrowDown");
          check(() => expect(control.after.popupVisible).toBe(true));
          check(() => expect(control.after.focus).toBe("input"));
        }
      }
    }
  } finally {
    write(id + "-" + index + "-send", { action: "done" });
    write(id + "-summary", { id, trace, calls, issues });
  }
  expect(issues).toEqual([]);
});
