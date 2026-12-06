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

const fabric = createPopupWindowHarness({ viewFocus: true });
const { View, Text, TextInput, Pressable } =
  require("react-native") as typeof import("react-native");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const { DirectionProvider } =
  require("@rnbase-ui/react/direction-provider") as typeof import("@rnbase-ui/react/direction-provider");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const exchange = process.env.RNBASE_COMBOBOX_CHIP_FOCUS_EXCHANGE!;
const genericKeys = process.env.RNBASE_COMBOBOX_CHIP_FOCUS_GENERIC_KEYS !== "false";
const legacyBridge = process.env.RNBASE_COMBOBOX_CHIP_FOCUS_LEGACY_BRIDGE === "1";
const legacyEditor = process.env.RNBASE_COMBOBOX_CHIP_FOCUS_LEGACY_EDITOR_SCOPE === "1";
const baseline = process.env.RNBASE_COMBOBOX_CHIP_FOCUS_BASELINE === "1";
const surface = 1;
const gatedChipCases = [
  {
    id: "disabled-reenable",
    title: "restores traversal when a ref-focused disabled chip becomes enabled",
  },
  { id: "disabled-child", title: "preserves child hit testing inside a ref-focused disabled chip" },
  {
    id: "disabled-child-box-only",
    title: "preserves box-only hit exclusion on a ref-focused disabled chip",
  },
  {
    id: "disabled-ref-release",
    title: "keeps a ref-focused disabled chip out of mouse and Tab navigation",
  },
  { id: "36", title: "should prevent keyboard navigation when disabled" },
  { id: "61", title: "should prevent deletion when disabled" },
  { id: "92", title: "should prevent mouse interactions when disabled" },
  { id: "110", title: "should prevent focus when disabled" },
  { id: "140", title: "should prevent deletion when readOnly" },
  { id: "171", title: "should prevent navigation when readOnly and also prevent deletion" },
  { id: "198", title: "moves focus to the input when a chip is pressed while readOnly" },
] as const;
const cases = [
  ...gatedChipCases,
  { id: "243", title: "closes the popup when a chip receives focus" },
  {
    id: "arrow",
    title: "ArrowLeft moves from the open editor to the last chip and closes the popup",
  },
  { id: "cancel", title: "a canceled focus-out leaves the popup open and the chip focused" },
  { id: "custom", title: "a TextInput-rendered chip keeps its native public focus method" },
  { id: "215", title: "does not dismiss the popup when clicking a chip (outsidePress is blocked)" },
  { id: "276", title: "should handle keyboard navigation when enabled" },
  {
    id: "318",
    title: "returns focus to the input for activation, vertical navigation, and text entry",
  },
  ...(["ArrowDown", "ArrowUp"] as const).map((key) => ({
    id: `365-${key}` as const,
    title: `focuses a conditional input when reopening from a chip with ${key}`,
  })),
  { id: "veto-chip-editor", title: "allows the chip to veto editor focus transfer" },
  { id: "405", title: "leaves focus on a chip for modified printable keys" },
  { id: "450", title: "focuses the next chip after removing a chip rendered from the value" },
  { id: "tab", title: "Tab reaches the ordinary outside control without stopping on a chip" },
  { id: "chips-306", title: "clears the highlighted chip when the popup opens" },
  {
    id: "input-667",
    title: "removes the last chip after leaving a chip and tabbing back to the input",
  },
  { id: "input-1073", title: "removes the last chip after tabbing from a chip back to the input" },
  { id: "input-1178", title: "closes the popup when tabbing out" },
  { id: "backspace-text", title: "deletes query text before removing a chip with Backspace" },
  { id: "backspace-veto", title: "allows the editor to veto Backspace chip removal" },
  { id: "backspace-modifier", title: "keeps modified Backspace with the editor" },
  { id: "backspace-readonly", title: "retains the last chip on Backspace in a read-only editor" },
  { id: "input-611", title: "clears the chip highlight when focus returns to the input" },
  {
    id: "input-1114",
    title: "focuses the last chip with ArrowLeft after tabbing from a chip back to the input",
  },
  { id: "chip-476", title: "mirrors chip keyboard navigation in RTL mode" },
  {
    id: "caret",
    title: "keeps native caret movement and transfers only at the collapsed boundary",
  },
  { id: "modifier", title: "leaves Shift and Control arrows with the editor" },
  { id: "veto-editor", title: "honors the editor caller veto on the boundary key" },
  { id: "read-only", title: "keeps a read-only editor focused on a horizontal arrow" },
  { id: "marked", title: "keeps a marked-text arrow with the editor" },
  { id: "standalone", title: "does not capture the arrow without a Chips editor context" },
  { id: "custom-editor", title: "preserves generic arrow handling for a custom editor render" },
  { id: "legacy-editor", title: "preserves the arrow routes when the editor capability is absent" },
  {
    id: "legacy-default",
    title: "keeps the stock chip nonfocusable without the native chip registration capability",
  },
] as const;
type ID = (typeof cases)[number]["id"];
const filter = new RegExp(process.env.RNBASE_COMBOBOX_CHIP_FOCUS_FILTER ?? ".");
const selectedCases = cases.filter(
  ({ id }) =>
    filter.test(id) &&
    (legacyEditor
      ? id === "legacy-editor"
      : legacyBridge
        ? ["legacy-default", "custom", "215", "tab"].includes(id)
        : id !== "legacy-default" && id !== "legacy-editor"),
);
const opensByDefault = ["243", "arrow", "cancel", "custom", "215", "legacy-default"];
type FocusHost = React.ComponentRef<typeof Combobox.Chip>;
type Observation =
  | { name: "open"; open: boolean; reason: string; event: unknown; canceled: boolean }
  | { name: "value"; values: string[]; reason: string; event: unknown }
  | { name: "chip-focus"; host: string; event: unknown }
  | { name: "veto"; key: string };
type Frame = {
  beforeInput: number;
  focus: number;
  focusIdentity?: number;
  listVisible: boolean;
  selection: [number, number];
  text: string;
  composingSpan?: [number, number];
  inputKey?: { action: number; keyCode: number; metaState: number; source: number };
  hit: number;
  genericKeys: boolean;
  nodes: { tag: number; focusable: boolean; focused: boolean; viewClass: string }[];
  events: {
    tag: number;
    type: string;
    payload: { target?: number; focusedTag?: number; key?: string };
  }[];
};

const find = (id: string) => fabric.find(surface, id);
const tag = (id: string) => find(id)?.tag;
const inspected = [
  "before",
  "editor",
  "chips",
  "chip-apple",
  "chip-banana",
  "chip-cherry",
  "after",
];
const chipNavigationKeys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Delete"];

function ConditionalEditor({ report }: { report: (entry: Observation) => void }) {
  const [open, setOpen] = React.useState(true);
  return (
    <View testID="surface">
      <PortalHost>
        <Combobox.Root<string, true>
          multiple
          defaultValue={["apple"]}
          open={open}
          onOpenChange={(next, details) => {
            report({
              name: "open",
              open: next,
              reason: details.reason,
              event: details.event,
              canceled: false,
            });
            setOpen(next);
          }}
        >
          <Combobox.Chips testID="chips">
            <Combobox.Chip testID="chip-apple">
              <Text>apple</Text>
            </Combobox.Chip>
            {open && <Combobox.Input testID="editor" showSoftInputOnFocus={false} />}
          </Combobox.Chips>
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup testID="popup">
                <Combobox.List testID="list">
                  <Combobox.Item value="banana">
                    <Text>banana</Text>
                  </Combobox.Item>
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      </PortalHost>
    </View>
  );
}

function GatedChips({
  id,
  chips,
  report,
  disabled,
}: {
  id: (typeof gatedChipCases)[number]["id"];
  disabled: boolean;
  chips: Map<string, FocusHost>;
  report: (entry: Observation) => void;
}) {
  const readOnly = ["140", "171", "198"].includes(id);
  const single = ["92", "110", "198"].includes(id);
  const editor = <Combobox.Input testID="editor" showSoftInputOnFocus={false} />;
  return (
    <View testID="surface">
      <Combobox.Root<string, true>
        multiple
        disabled={disabled}
        readOnly={readOnly}
        defaultValue={single ? (id === "198" ? ["apple"] : undefined) : ["apple", "banana"]}
        onValueChange={(values, { reason, event }) =>
          report({ name: "value", values, reason, event })
        }
      >
        {id !== "110" && id !== "198" && editor}
        <Combobox.Chips testID="chips">
          {(single ? ["apple"] : ["apple", "banana"]).map((value) => (
            <Combobox.Chip
              key={value}
              testID={`chip-${value}`}
              style={id === "disabled-child-box-only" ? { pointerEvents: "box-only" } : undefined}
              ref={(host) => {
                if (host) chips.set(value, host);
                else chips.delete(value);
              }}
            >
              {id.startsWith("disabled-child") && value === "apple" ? (
                <Pressable testID="child" onPress={() => {}}>
                  <Text>{value}</Text>
                </Pressable>
              ) : (
                <Text>{value}</Text>
              )}
            </Combobox.Chip>
          ))}
          {id === "198" && editor}
        </Combobox.Chips>
      </Combobox.Root>
      <Pressable testID="after" onPress={() => {}}>
        <Text>After</Text>
      </Pressable>
    </View>
  );
}

function TabbedEditor({ id, report }: { id: ID; report: (entry: Observation) => void }) {
  const editor = (
    <Combobox.Input
      testID="editor"
      showSoftInputOnFocus={false}
      onKeyDown={
        id === "backspace-veto"
          ? (event) => {
              if (event.nativeEvent.key === "Backspace") {
                report({ name: "veto", key: event.nativeEvent.key });
                event.preventBaseUIHandler();
              }
            }
          : undefined
      }
    />
  );
  const chip = (value: string) => (
    <Combobox.Chip key={value} testID={`chip-${value}`}>
      <Text>{value}</Text>
    </Combobox.Chip>
  );
  const values = ["apple", "banana", "cherry"];
  if (id === "input-1178") {
    return (
      <View testID="surface">
        <PortalHost>
          <Combobox.Root
            onOpenChange={(open, details) =>
              report({
                name: "open",
                open,
                reason: details.reason,
                event: details.event,
                canceled: details.isCanceled,
              })
            }
          >
            {editor}
            <Combobox.Portal>
              <Combobox.Positioner>
                <Combobox.Popup testID="popup">
                  <Combobox.List testID="list">
                    <Combobox.Item value="apple">
                      <Text>apple</Text>
                    </Combobox.Item>
                    <Combobox.Item value="banana">
                      <Text>banana</Text>
                    </Combobox.Item>
                  </Combobox.List>
                </Combobox.Popup>
              </Combobox.Positioner>
            </Combobox.Portal>
          </Combobox.Root>
          <Pressable testID="after" onPress={() => {}}>
            <Text>After</Text>
          </Pressable>
        </PortalHost>
      </View>
    );
  }
  return (
    <View testID="surface">
      {id === "input-667" && (
        <Pressable testID="before" onPress={() => {}}>
          <Text>Outside</Text>
        </Pressable>
      )}
      <Combobox.Root<string, true>
        multiple
        defaultValue={values}
        open={id === "input-667" ? undefined : false}
        defaultInputValue={id === "backspace-text" ? "x" : ""}
        readOnly={id === "backspace-readonly"}
        onValueChange={(next, { reason, event }) =>
          report({ name: "value", values: next, reason, event })
        }
      >
        <Combobox.Chips testID="chips">
          {id === "input-667" ? (
            <>
              {values.map(chip)}
              {editor}
            </>
          ) : (
            <Combobox.Value>
              {(current: string[]) => (
                <>
                  {current.map(chip)}
                  {editor}
                </>
              )}
            </Combobox.Value>
          )}
        </Combobox.Chips>
      </Combobox.Root>
    </View>
  );
}

function Fixture({
  id,
  report,
  chips,
}: {
  id: ID;
  report: (observation: Observation) => void;
  chips: Map<string, FocusHost>;
}) {
  if (id.startsWith("backspace-") || ["input-667", "input-1073", "input-1178"].includes(id))
    return <TabbedEditor id={id} report={report} />;
  if (id.startsWith("365-")) return <ConditionalEditor report={report} />;
  const inChips = ![
    "243",
    "cancel",
    "custom",
    "215",
    "276",
    "318",
    "405",
    "veto-chip-editor",
    "tab",
    "legacy-default",
    "standalone",
  ].includes(id);
  const editor = (
    <Combobox.Input
      testID="editor"
      showSoftInputOnFocus={false}
      render={id === "custom-editor" ? <TextInput /> : undefined}
      onKeyDown={
        id === "veto-editor"
          ? (event) => {
              const key = event.nativeEvent.key;
              if (key === "ArrowLeft") {
                report({ name: "veto", key });
                event.preventBaseUIHandler();
              }
            }
          : undefined
      }
    />
  );
  return (
    <View testID="surface">
      <PortalHost>
        <DirectionProvider direction={id === "chip-476" ? "rtl" : "ltr"}>
          <Combobox.Root<string, true>
            multiple
            readOnly={id === "read-only"}
            open={id === "input-1114" ? false : undefined}
            defaultOpen={opensByDefault.includes(id)}
            defaultInputValue={id === "caret" || id === "marked" || id === "modifier" ? "abcd" : ""}
            defaultValue={
              id === "318" || id === "405"
                ? ["apple"]
                : id === "276" || id === "450" || id === "input-611" || id === "input-1114"
                  ? ["apple", "banana", "cherry"]
                  : ["apple", "banana"]
            }
            onOpenChange={(open, details) => {
              if (id === "cancel" && details.reason === "focus-out") details.cancel();
              report({
                name: "open",
                open,
                reason: details.reason,
                event: details.event,
                canceled: details.isCanceled,
              });
            }}
            onValueChange={(values, { reason, event }) =>
              report({ name: "value", values, reason, event })
            }
          >
            {!inChips && editor}
            <Combobox.Portal>
              <Combobox.Positioner>
                <Combobox.Popup testID="popup">
                  <Combobox.List testID="list">
                    <Combobox.Item value="a">
                      <Text>a</Text>
                    </Combobox.Item>
                    <Combobox.Item value="b">
                      <Text>b</Text>
                    </Combobox.Item>
                  </Combobox.List>
                </Combobox.Popup>
              </Combobox.Positioner>
            </Combobox.Portal>
            <Combobox.Chips testID="chips">
              <Combobox.Value>
                {(values: string[]) => (
                  <>
                    {values.map((value) => (
                      <Combobox.Chip
                        key={value}
                        testID={`chip-${value}`}
                        render={
                          id === "custom" && value === "apple" ? (
                            <TextInput showSoftInputOnFocus={false} />
                          ) : undefined
                        }
                        ref={(host) => {
                          if (host) chips.set(value, host);
                          else chips.delete(value);
                        }}
                        onKeyDown={
                          id === "veto-chip-editor"
                            ? (event) => {
                                report({ name: "veto", key: event.nativeEvent.key });
                                event.preventBaseUIHandler();
                              }
                            : undefined
                        }
                        onFocus={(event) =>
                          report({ name: "chip-focus", host: value, event: event.nativeEvent })
                        }
                      >
                        <Text>{value}</Text>
                      </Combobox.Chip>
                    ))}
                    {inChips && editor}
                  </>
                )}
              </Combobox.Value>
            </Combobox.Chips>
          </Combobox.Root>
        </DirectionProvider>
        <Pressable testID="after" onPress={() => {}}>
          <Text>After</Text>
        </Pressable>
      </PortalHost>
    </View>
  );
}

function write(file: string, value: unknown) {
  const path = join(exchange, file + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read(file: string): Promise<Frame> {
  const path = join(exchange, file + ".json");
  const deadline = Date.now() + 120_000;
  while (!existsSync(path) && Date.now() < deadline) await wait(10);
  return JSON.parse(readFileSync(path, "utf8"));
}

beforeAll(() => write("scenarios", { ids: selectedCases.map(({ id }) => `chip-focus-${id}`) }));
beforeEach(() =>
  jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] }),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  jest.useRealTimers();
});

it.each(selectedCases)(
  "$title",
  async ({ id }) => {
    const name = `chip-focus-${id}`;
    const trace: unknown[] = [];
    const calls: Observation[] = [];
    const chips = new Map<string, FocusHost>();
    const gated = gatedChipCases.find((entry) => entry.id === id);
    let previous = new Map<number, PopupWindowNode>();
    let step = 0;

    async function packet(label: string, action = "", options: object = {}) {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(find("surface")!, nodes, [
        "height",
        "focusNonTabStop",
        "focusDisabledRadio",
        "textInputMode",
        "readOnlyText",
        "comboboxChipStartKey",
      ]);
      const commands = takePopupFocusCommands(fabric, [
        "setTextAndSelection",
        "focusReadOnlyInput",
        "blurRadioTarget",
      ]);
      const tags = Object.fromEntries(inspected.map((part) => [part, tag(part)]));
      const prefix = `${name}-${step++}`;
      write(prefix + "-send", {
        tree,
        commands,
        action,
        input: tag("editor"),
        popup: tag("popup"),
        list: tag("list"),
        inspect: Object.values(tags).filter((part) => part != null),
        traceChipFocus: true,
        traceFocusIdentity: Boolean(gated),
        traceInputKey: true,
        traceComposition: id === "marked",
        ...options,
      });
      const result = await read(prefix + "-receive");
      for (const { tag: target, type, payload } of result.events) {
        const node = nodes.get(target) ?? previous.get(target);
        if (node) await fabric.dispatchNode(node, type, payload);
      }
      previous = nodes;
      trace.push({ label, commands, tags, result, calls: [...calls] });
      return result;
    }

    async function settle(label: string) {
      let result = await packet(label);
      for (let i = 0; i < 3; i++) {
        await React.act(async () => jest.advanceTimersByTime(17));
        result = await packet(`${label} frame ${i}`);
      }
      return result;
    }

    async function focusChip(value: string) {
      expect(chips.get(value)).toBeDefined();
      await React.act(async () => chips.get(value)!.focus());
      return settle(`public focus on ${value}`);
    }

    async function press(key: string, origin: string, inspectingKey = true) {
      const originTag = tag(origin);
      expect(originTag).toBeDefined();
      const down = await packet(`${key} down`, "key-down", { key });
      expect(down.beforeInput).toBe(originTag);
      const chipNavigation = origin.startsWith("chip-") && chipNavigationKeys.includes(key);
      if (chipNavigation) expect(down.focus).toBe(originTag);
      if (inspectingKey && (down.genericKeys || chipNavigation)) {
        expect(down.events.filter(({ type }) => type === "topKeyDown")).toEqual([
          expect.objectContaining({
            tag: originTag,
            payload: expect.objectContaining({ key, target: originTag }),
          }),
        ]);
      }
      await packet(`${key} up`, "key-up");
      return settle(key);
    }

    async function positionCaret(caret: number) {
      await packet("set native selection", "select-text", { caret });
      const positioned = await settle("selection committed");
      expect(positioned.selection).toEqual([caret, caret]);
      return positioned;
    }

    async function editorArrow(key = "ArrowLeft", keyModifiers = 0) {
      const down = await packet(`${key} from editor down`, "key-down", { key, keyModifiers });
      const up = await packet(`${key} from editor up`, "key-up");
      const final = await settle("editor arrow");
      expect(down.beforeInput).toBe(tag("editor"));
      for (const [action, phase] of [down, up].entries()) {
        expect(phase.inputKey).toMatchObject({
          action,
          source: 257,
          metaState: keyModifiers,
          keyCode: key === "ArrowLeft" ? 21 : 22,
        });
      }
      return { down, up, final };
    }

    function expectEditorRoute(down: Frame, key: string) {
      const target = tag("editor");
      const native = down.events.filter(({ type }) => type === "topKeyDown");
      expect(native).toEqual([
        expect.objectContaining({
          tag: target,
          payload: expect.objectContaining({
            key,
            target,
            ...(!legacyEditor &&
              !baseline &&
              id !== "custom-editor" && { rnbaseComboboxChipStart: true }),
          }),
        }),
      ]);
    }

    async function click(host: string, hitHost = host) {
      const target = tag(host);
      expect(target).toBeDefined();
      const down = await packet(`${host} mouse down`, "mouse-down", { target });
      const up = await packet(`${host} mouse up`, "mouse-up");
      expect([down.hit, up.hit]).toEqual([tag(hitHost), tag(hitHost)]);
      return settle(`${host} click`);
    }

    async function tabFromOutsideClick() {
      const clicked = await click("before");
      let entry = clicked;
      if (clicked.focus !== tag("before")) {
        // In Android touch mode a stock Pressable can activate with no View focused.
        expect(clicked.focus).toBe(-1);
        await packet("Tab from cleared mouse focus", "key-down", { key: "Tab" });
        await packet("Tab release from cleared focus", "key-up");
        entry = await settle("keyboard entry after outside click");
      }
      if (entry.focus === tag("before")) entry = await press("Tab", "before", false);
      if (entry.focus === tag("chips")) entry = await press("Tab", "chips", false);
      return entry;
    }

    function expectFocus(result: Frame, host: string) {
      const target = tag(host);
      expect(target).toBeDefined();
      expect(result.focus).toBe(target);
      expect(result.nodes).toEqual(
        expect.arrayContaining([expect.objectContaining({ tag: target, focused: true })]),
      );
      expect(result.focusIdentity).toBeDefined();
    }

    async function renderFixture(
      disabled = ["36", "61", "92", "110"].includes(id) || id.startsWith("disabled-"),
    ) {
      const props = { report: (entry: Observation) => calls.push(entry), chips };
      const element = gated ? (
        <GatedChips id={gated.id} {...props} disabled={disabled} />
      ) : (
        <Fixture id={id} {...props} />
      );
      await React.act(async () => fabric.renderer.render(element, surface, null, true));
    }

    try {
      await renderFixture();
      const mounted = await settle("initial mount");
      expect(mounted.genericKeys).toBe(genericKeys);
      if (id === "input-1178") {
        for (let i = 0; i < 2; i++) {
          const opened = await click("editor");
          expectFocus(opened, "editor");
          expect(opened.listVisible).toBe(true);
          const exit = await press("Tab", "editor", false);
          expectFocus(exit, "after");
          expect(exit.listVisible).toBe(false);
        }
        return;
      }
      if (id.startsWith("backspace-")) {
        const clicked = await click("editor");
        expectFocus(clicked, "editor");
        if (id === "backspace-text") {
          expect(clicked.text).toBe("x");
          await positionCaret(1);
          const deleted = await press("Backspace", "editor", false);
          expect(deleted.text).toBe("");
          expect(calls.filter(({ name }) => name === "value")).toEqual([]);
          expect(find("chip-cherry")).toBeDefined();
          expectFocus(await press("Backspace", "editor", false), "editor");
          expect(calls.filter(({ name }) => name === "value")).toMatchObject([
            { values: ["apple", "banana"] },
          ]);
          expect(find("chip-cherry")).toBeUndefined();
        } else {
          const keyModifiers = id === "backspace-modifier" ? 4096 : 0;
          await packet("Backspace down", "key-down", { key: "Backspace", keyModifiers });
          await packet("Backspace up", "key-up");
          expectFocus(await settle("Backspace"), "editor");
          expect(find("chip-cherry")).toBeDefined();
          expect(calls.filter(({ name }) => name === "value")).toEqual([]);
          if (id === "backspace-veto")
            expect(calls.filter(({ name }) => name === "veto")).toEqual([
              { name: "veto", key: "Backspace" },
            ]);
        }
        return;
      }
      if (id === "input-667" || id === "input-1073") {
        if (id === "input-667") {
          expectFocus(await tabFromOutsideClick(), "editor");
        } else {
          expectFocus(await click("editor"), "editor");
        }
        expectFocus((await editorArrow()).final, "chip-cherry");
        if (id === "input-667") {
          expectFocus(await tabFromOutsideClick(), "editor");
        } else {
          expectFocus(await press("Tab", "chip-cherry", false), "editor");
        }
        expectFocus(await press("Backspace", "editor", false), "editor");
        expect(calls.filter(({ name }) => name === "value")).toMatchObject([
          { values: ["apple", "banana"] },
        ]);
        if (id === "input-1073") expect(find("chip-cherry")).toBeUndefined();
        return;
      } else if (id === "243" || id === "legacy-default") {
        expect(mounted.nodes).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ tag: tag("chip-apple"), focusable: false, focused: false }),
          ]),
        );
      }
      if (id === "92" || id === "110" || id === "198") {
        const final = await click("chip-apple", id === "198" ? "chip-apple" : "chips");
        if (id === "198") expectFocus(final, "editor");
        else {
          expect(final.focus).not.toBe(tag("chip-apple"));
          if (id === "92") expect(final.focus).not.toBe(tag("editor"));
        }
        expect(calls.filter((entry) => entry.name === "value")).toEqual([]);
      } else if (id === "disabled-child" || id === "disabled-child-box-only") {
        expectFocus(await focusChip("apple"), "chip-apple");
        await click("child", id === "disabled-child" ? "child" : "chips");
        expect(calls).toEqual([]);
      } else if (id === "disabled-reenable") {
        const before = await focusChip("apple");
        expectFocus(before, "chip-apple");
        await renderFixture(false);
        const enabled = await settle("enabled the focused chip");
        expectFocus(enabled, "chip-apple");
        expect(enabled.focusIdentity).toBe(before.focusIdentity);
        const next = await press("ArrowRight", "chip-apple");
        expectFocus(next, "chip-banana");
        expect(next.nodes).toContainEqual(
          expect.objectContaining({ tag: tag("chip-apple"), enabled: true, focusable: false }),
        );
      } else if (id === "disabled-ref-release") {
        const chip = await focusChip("apple");
        expectFocus(chip, "chip-apple");
        expect((await focusChip("apple")).focusIdentity).toBe(chip.focusIdentity);
        const clicked = await click("chip-apple", "chips");
        expect(clicked.focus).not.toBe(tag("editor"));
        expectFocus(await focusChip("apple"), "chip-apple");
        const after = await press("Tab", "chip-apple", false);
        expectFocus(after, "after");
        expect(after.nodes).toContainEqual(
          expect.objectContaining({ tag: tag("chip-apple"), focusable: false, enabled: false }),
        );
        expectFocus(await focusChip("apple"), "chip-apple");
        await React.act(async () => chips.get("apple")!.blur());
        const blurred = await settle("public blur on apple");
        expect(blurred.focus).not.toBe(tag("chip-apple"));
        expect(blurred.nodes).toContainEqual(
          expect.objectContaining({ tag: tag("chip-apple"), focusable: false, enabled: false }),
        );
        const later = await click("chip-apple", "chips");
        expect(later.focus).not.toBe(tag("chip-apple"));
        expect(calls.filter((entry) => entry.name === "value")).toEqual([]);
      } else if (["36", "61", "140", "171"].includes(id)) {
        const focused = await focusChip("apple");
        expectFocus(focused, "chip-apple");
        if (id === "36" || id === "61") {
          expect(focused.nodes).toContainEqual(
            expect.objectContaining({ tag: tag("chip-apple"), enabled: false, clickable: false }),
          );
        }
        const keys =
          id === "171" ? ["ArrowRight", "Delete"] : [id === "36" ? "ArrowRight" : "Backspace"];
        for (const key of keys) {
          const down = await packet(`${key} down`, "key-down", { key });
          expect(down.beforeInput).toBe(tag("chip-apple"));
          expect(down.inputKey).toEqual(
            expect.objectContaining({
              keyCode: key === "ArrowRight" ? 22 : key === "Backspace" ? 67 : 112,
              action: 0,
              source: 257,
            }),
          );
          await packet(`${key} up`, "key-up");
          const final = await settle(key);
          expectFocus(final, "chip-apple");
          expect(final.focusIdentity).toBe(focused.focusIdentity);
          expect(tag("chip-banana")).toBeDefined();
          expect(calls.filter((entry) => entry.name === "value")).toEqual([]);
        }
      } else if (opensByDefault.includes(id)) {
        expect(mounted.listVisible).toBe(true);
        const editor = await click("editor");
        expectFocus(editor, "editor");
        expect(editor.listVisible).toBe(true);
        calls.length = 0;
        if (id === "legacy-default") {
          const final = await focusChip("apple");
          expectFocus(final, "editor");
          expect(final.focusIdentity).toBe(editor.focusIdentity);
          expect(final.listVisible).toBe(true);
          expect(final.nodes).toContainEqual(
            expect.objectContaining({ tag: tag("chip-apple"), focusable: false, focused: false }),
          );
          expect(calls).toEqual([]);
        } else if (id === "215") {
          const final = await click("chip-apple");
          expectFocus(final, "editor");
          expect(final.focusIdentity).toBe(editor.focusIdentity);
          expect(final.listVisible).toBe(true);
          expect(calls.filter(({ name: callback }) => callback === "open")).toEqual([]);
        } else {
          const apple = id === "arrow" ? "banana" : "apple";
          if (id === "arrow") expect(editor.selection).toEqual([0, 0]);
          const final =
            id === "arrow" ? await press("ArrowLeft", "editor") : await focusChip(apple);
          expectFocus(final, `chip-${apple}`);
          expect(final.focusIdentity).not.toBe(editor.focusIdentity);
          expect(final.listVisible).toBe(id === "cancel");
          const focuses = calls.filter((call) => call.name === "chip-focus");
          const changes = calls.filter((call) => call.name === "open");
          expect(focuses).toEqual([
            expect.objectContaining({
              host: apple,
              event: expect.objectContaining({ target: tag(`chip-${apple}`) }),
            }),
          ]);
          expect(changes).toEqual([
            expect.objectContaining({
              open: false,
              reason: "focus-out",
              canceled: id === "cancel",
            }),
          ]);
          expect(changes[0]!.event).toBe(focuses[0]!.event);
          expect(calls.filter(({ name: callback }) => callback === "value")).toEqual([]);
          if (id === "custom") {
            expect(final.nodes).toEqual(
              expect.arrayContaining([
                expect.objectContaining({
                  tag: tag("chip-apple"),
                  viewClass: "ReactEditText",
                  focused: true,
                }),
              ]),
            );
          }
          if (id === "243") {
            const stockChip = tag("chip-apple");
            expect(final.nodes).toEqual(
              expect.arrayContaining([
                expect.objectContaining({
                  tag: stockChip,
                  viewClass: "ReactViewGroup",
                  focused: true,
                }),
              ]),
            );
            await packet("move focus off the chip", "focus", { target: tag("after") });
            const after = await settle("ordinary control focused");
            expectFocus(after, "after");
            expect(after.nodes).toEqual(
              expect.arrayContaining([
                expect.objectContaining({ tag: stockChip, focusable: false, focused: false }),
              ]),
            );
            expect(calls.filter(({ name: callback }) => callback === "open")).toHaveLength(1);
          }
        }
      } else if (id.startsWith("365-")) {
        expect(mounted.listVisible).toBe(true);
        const firstEditor = tag("editor");
        const clicked = await click("editor");
        expectFocus(clicked, "editor");
        calls.length = 0;
        const chip = await press("ArrowLeft", "editor");
        expectFocus(chip, "chip-apple");
        expect(chip.listVisible).toBe(false);
        expect(tag("editor")).toBeUndefined();
        const direction = id.slice(4);
        const reopened = await press(direction, "chip-apple");
        expectFocus(reopened, "editor");
        expect(reopened.focus).not.toBe(firstEditor);
        expect(reopened.listVisible).toBe(true);
        expect(calls.filter((x) => x.name === "open")).toEqual([
          expect.objectContaining({ open: false, reason: "focus-out" }),
          expect.objectContaining({
            open: true,
            reason: "list-navigation",
            event: expect.objectContaining({ key: direction, target: tag("chip-apple") }),
          }),
        ]);
      } else if (id === "veto-chip-editor") {
        const chip = await focusChip("apple");
        expectFocus(chip, "chip-apple");
        for (const key of ["Enter", " ", "a"]) {
          calls.length = 0;
          const final = await press(key, "chip-apple");
          expectFocus(final, "chip-apple");
          expect(final.focusIdentity).toBe(chip.focusIdentity);
          expect(calls).toEqual([{ name: "veto", key }]);
          expect(final.listVisible).toBe(false);
        }
      } else if (id === "405") {
        const chip = await focusChip("apple");
        expectFocus(chip, "chip-apple");
        calls.length = 0;
        for (const keyModifiers of [4096, 65536, 2]) {
          const down = await packet("modified a down", "key-down", { key: "a", keyModifiers });
          expect(down.inputKey).toMatchObject({
            keyCode: 29,
            metaState: keyModifiers,
            source: 257,
          });
          await packet("modified a up", "key-up");
          const after = await settle("modified printable");
          expectFocus(after, "chip-apple");
          expect(after.focusIdentity).toBe(chip.focusIdentity);
          expect(after.listVisible).toBe(false);
        }
        expect(calls).toEqual([]);
      } else if (id === "276") {
        expectFocus(await focusChip("apple"), "chip-apple");
        expectFocus(await press("ArrowRight", "chip-apple"), "chip-banana");
        expectFocus(await press("ArrowRight", "chip-banana"), "chip-cherry");
        expectFocus(await press("ArrowRight", "chip-cherry"), "editor");
        expectFocus(await focusChip("apple"), "chip-apple");
        expectFocus(await press("ArrowLeft", "chip-apple"), "editor");
      } else if (id === "318") {
        for (const key of ["Enter", " ", "ArrowDown", "ArrowUp", "a"]) {
          expectFocus(await focusChip("apple"), "chip-apple");
          calls.length = 0;
          const final = await press(key, "chip-apple");
          expectFocus(final, "editor");
          expect(final.text).toBe("");
          if (key === "ArrowDown" || key === "ArrowUp") {
            expect(final.listVisible).toBe(true);
            expect(calls.filter((call) => call.name === "open")).toEqual([
              expect.objectContaining({
                open: true,
                reason: "list-navigation",
                event: expect.objectContaining({ key, target: tag("chip-apple") }),
              }),
            ]);
            expect((await press("Escape", "editor", false)).listVisible).toBe(false);
          } else {
            expect(final.listVisible).toBe(false);
          }
        }
      } else if (id === "450") {
        const cherry = tag("chip-cherry");
        expectFocus(await focusChip("banana"), "chip-banana");
        expectFocus(await press("Delete", "chip-banana"), "chip-cherry");
        expect(tag("chip-cherry")).toBe(cherry);
        expect(find("chip-banana")).toBeUndefined();
        expect(calls.filter((call) => call.name === "value")).toEqual([
          expect.objectContaining({
            values: ["apple", "cherry"],
            reason: "none",
            event: expect.objectContaining({ key: "Delete" }),
          }),
        ]);
      } else if (id === "tab") {
        await packet("focus editor with closed popup", "focus", { target: tag("editor") });
        expectFocus(await settle("editor focused"), "editor");
        expectFocus(await press("Tab", "editor"), "chips");
        expectFocus(await press("Tab", "chips"), "after");
        expect(calls.filter(({ name: callback }) => callback === "chip-focus")).toEqual([]);
      } else {
        let focused: Frame;
        if (id === "input-1114" || id === "read-only" || id === "legacy-editor") {
          focused = await click("editor");
        } else {
          await packet("request native editor focus", "focus-from-touch", {
            target: tag("editor"),
          });
          focused = await settle("editor focused");
        }
        expectFocus(focused, "editor");
        if (id === "caret") {
          await positionCaret(2);
          const interior = await editorArrow();
          expectFocus(interior.final, "editor");
          expect(interior.down.selection).not.toEqual([2, 2]);
          expect(interior.final.text).toBe("abcd");
          expect(
            interior.down.events.some(({ payload }) => "rnbaseComboboxChipStart" in payload),
          ).toBe(false);
          await packet("select a range starting at zero", "select-text", {
            caret: 0,
            selectionEnd: 2,
          });
          expect((await settle("native range selected")).selection).toEqual([0, 2]);
          const range = await editorArrow();
          expectFocus(range.final, "editor");
          expect(
            range.down.events.some(({ payload }) => "rnbaseComboboxChipStart" in payload),
          ).toBe(false);
          await positionCaret(0);
          const edge = await editorArrow();
          expectFocus(edge.final, "chip-banana");
          expectEditorRoute(edge.down, "ArrowLeft");
        } else if (id === "modifier") {
          await positionCaret(2);
          const range = await editorArrow("ArrowLeft", 1);
          expectFocus(range.final, "editor");
          expect(
            range.down.events.some(({ payload }) => "rnbaseComboboxChipStart" in payload),
          ).toBe(false);
          await positionCaret(0);
          for (const modifiers of [1, 4096]) {
            const control = await editorArrow("ArrowLeft", modifiers);
            expectFocus(control.final, "editor");
            expect(
              control.down.events.some(({ payload }) => "rnbaseComboboxChipStart" in payload),
            ).toBe(false);
          }
        } else if (id === "marked") {
          await positionCaret(0);
          const marked = await packet("IME sets a composing region", "compose-region", {
            start: 0,
            end: 4,
          });
          expect(marked.composingSpan).toEqual([0, 4]);
          expect(marked.selection).toEqual([0, 0]);
          const control = await editorArrow();
          expectFocus(control.final, "editor");
          expect(control.final.composingSpan).toEqual([0, 4]);
          expect(
            control.down.events.some(({ payload }) => "rnbaseComboboxChipStart" in payload),
          ).toBe(false);
          await packet("IME finishes composing", "finish-composition");
          const cleared = await settle("composition finished");
          expect(cleared.composingSpan).toEqual([-1, -1]);
          expect(cleared.selection).toEqual([0, 0]);
          const edge = await editorArrow();
          expectFocus(edge.final, "chip-banana");
          expectEditorRoute(edge.down, "ArrowLeft");
        } else {
          const direction = id === "chip-476" ? "ArrowRight" : "ArrowLeft";
          expect(focused.selection).toEqual([0, 0]);
          const first = await editorArrow(direction);
          if (
            id === "veto-editor" ||
            id === "read-only" ||
            id === "standalone" ||
            ((id === "legacy-editor" || id === "custom-editor") && !genericKeys)
          ) {
            expectFocus(first.final, "editor");
            expect(first.final.focusIdentity).toBe(focused.focusIdentity);
            if (id === "veto-editor") {
              expectEditorRoute(first.down, direction);
              expect(calls.filter((call) => call.name === "veto")).toEqual([
                { name: "veto", key: direction },
              ]);
            } else {
              expect(first.down.events.some(({ type }) => type === "topHardwareKey")).toBe(false);
            }
          } else {
            const last = id === "input-611" || id === "input-1114" ? "chip-cherry" : "chip-banana";
            expectFocus(first.final, last);
            expectEditorRoute(first.down, direction);
            if (id === "chips-306") {
              expect((await press("ArrowDown", last)).listVisible).toBe(true);
              await packet("restore editor focus", "focus-from-touch", { target: tag("editor") });
              await positionCaret(0);
              expectFocus((await editorArrow()).final, last);
            } else if (id === "input-611") {
              expectFocus(await press("ArrowLeft", last), "chip-banana");
              await packet("restore editor focus", "focus-from-touch", { target: tag("editor") });
              expectFocus(await settle("editor focused again"), "editor");
              expectFocus((await editorArrow()).final, last);
            } else if (id === "input-1114") {
              expectFocus(await press("Tab", last), "editor");
              expectFocus((await editorArrow()).final, last);
            } else if (id === "chip-476") {
              expectFocus(await press("ArrowRight", last), "chip-apple");
              expectFocus(await press("ArrowRight", "chip-apple"), "editor");
              expectFocus(await focusChip("apple"), "chip-apple");
              expectFocus(await press("ArrowLeft", "chip-apple"), last);
              expectFocus(await press("ArrowLeft", last), "editor");
            } else {
              const returned = await press("ArrowRight", last);
              expectFocus(returned, "editor");
              expect(returned.focusIdentity).toBe(focused.focusIdentity);
            }
          }
        }
      }
    } finally {
      write(`${name}-${step}-send`, { action: "done" });
      write(`${name}-observations`, trace);
    }
  },
  165_000,
);
