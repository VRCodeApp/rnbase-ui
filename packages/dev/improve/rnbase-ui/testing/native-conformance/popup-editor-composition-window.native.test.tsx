import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  type PopupWindowNode,
} from "#popup-window-fabric";

jest.setTimeout(330_000);
const fabric = createPopupWindowHarness({ getBoundingClientRect: () => [0, 0, 240, 48] });
const { Text, View } = require("react-native") as typeof import("react-native");
const { Autocomplete } =
  require("@rnbase-ui/react/autocomplete") as typeof import("@rnbase-ui/react/autocomplete");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const cases = [
  { id: "autocomplete-441", autocomplete: true, select: true },
  { id: "autocomplete-488", autocomplete: true, select: false },
  { id: "combobox-823", autocomplete: false, select: true },
  { id: "combobox-870", autocomplete: false, select: false },
  { id: "autocomplete-488-veto", autocomplete: true, select: false, veto: true },
] as const;
const filter = new RegExp(process.env.RNBASE_POPUP_EDITOR_COMPOSITION_FILTER ?? ".");
const variants = cases
  .flatMap((scenario) =>
    (scenario.autocomplete && !("veto" in scenario) ? [false, true] : [false]).flatMap(
      (keepMounted) =>
        [false, true].map((genericKeys) => ({
          ...scenario,
          keepMounted,
          genericKeys,
          name: [
            scenario.id,
            keepMounted ? "retained" : "remount",
            genericKeys ? "generic" : "default",
          ].join("-"),
        })),
    ),
  )
  .filter(({ name }) => filter.test(name));
type Scenario = (typeof variants)[number];
const exchange = process.env.RNBASE_POPUP_EDITOR_COMPOSITION_EXCHANGE;
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const extraProps = ["textInputMode", "submitBehavior", "autoCapitalize", "selection"];
const textContent = (node: PopupWindowNode): string =>
  String(node.props?.text ?? "") + node.children.map(textContent).join("");
type Frame = {
  focus: number;
  beforeCommands: number;
  beforeInput: number;
  text?: string;
  popupVisible: boolean;
  touchMode: boolean;
  events: {
    tag: number;
    type: string;
    payload: Record<string, unknown>;
    projectedInitialText?: boolean;
  }[];
};
type Calls = {
  open: { next: boolean; reason: string; canceled: boolean }[];
  value: { value: string | null; reason: string }[];
  highlight: string | null;
  focus: string[];
};

function Fixture({ scenario, calls }: { scenario: Scenario; calls: Calls }) {
  const { autocomplete, select, keepMounted } = scenario;
  const parts = autocomplete ? Autocomplete : Combobox;
  const items = autocomplete ? ["alpha", "alpine", "beta"] : ["Apple", "Banana", "Cherry"];
  const rootProps = {
    items,
    autoHighlight: autocomplete && select,
    defaultValue: !autocomplete && !select ? "Apple" : undefined,
    onOpenChange(next: boolean, details: { reason: string; cancel(): void }) {
      const canceled =
        "veto" in scenario &&
        details.reason === "escape-key" &&
        !calls.open.some((call) => call.canceled);
      if (canceled) details.cancel();
      calls.open.push({ next, reason: details.reason, canceled });
    },
    onValueChange(value: string | null, details: { reason: string }) {
      calls.value.push({ value, reason: details.reason });
    },
    onItemHighlighted(value: string | undefined) {
      calls.highlight = value ?? null;
    },
  };
  const Root: React.ComponentType<React.PropsWithChildren<typeof rootProps>> = parts.Root;
  return (
    <View testID="surface" collapsable={false}>
      <PortalHost>
        <Root {...rootProps}>
          <parts.Trigger testID="trigger" onFocus={() => calls.focus.push("trigger")}>
            <Text>
              {autocomplete ? (
                <Autocomplete.Value />
              ) : (
                <Combobox.Value placeholder="Select a fruit" />
              )}
            </Text>
          </parts.Trigger>
          <parts.Portal keepMounted={keepMounted}>
            <parts.Positioner>
              <parts.Popup testID="popup" aria-label={autocomplete ? "Commands" : "Fruits"}>
                <parts.Input
                  testID="input"
                  showSoftInputOnFocus={false}
                  onFocus={() => calls.focus.push("input")}
                />
                <parts.List testID="list">
                  {(item: string) => (
                    <parts.Item key={item} value={item} testID={item}>
                      {item}
                    </parts.Item>
                  )}
                </parts.List>
              </parts.Popup>
            </parts.Positioner>
          </parts.Portal>
        </Root>
      </PortalHost>
    </View>
  );
}

function write(name: string, value: unknown) {
  const file = join(exchange!, `${name}.json`);
  writeFileSync(`${file}.tmp`, JSON.stringify(value));
  renameSync(`${file}.tmp`, file);
}

async function read(name: string, timeout: number): Promise<Frame> {
  const file = join(exchange!, `${name}.json`);
  const deadline = Date.now() + timeout;
  while (!existsSync(file) && Date.now() < deadline) await wait(10);
  if (!existsSync(file)) throw new Error(`Android did not respond to ${name}`);
  return JSON.parse(readFileSync(file, "utf8"));
}

beforeAll(() => {
  if (exchange)
    write("scenarios", {
      ids: variants.map(({ name }) => name),
      genericKeys: Object.fromEntries(variants.map(({ name, genericKeys }) => [name, genericKeys])),
    });
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

(exchange ? test : test.skip).each(variants)("Android popup editor $name", async (scenario) => {
  const { name, autocomplete, select, keepMounted } = scenario;
  const calls: Calls = { value: [], open: [], highlight: null, focus: [] };
  const issues: string[] = [];
  const trace: unknown[] = [];
  let index = 0;
  let previous = new Map<number, PopupWindowNode>();
  let lastPopupTag: number | undefined;
  function check(assert: () => void) {
    try {
      assert();
    } catch (error) {
      issues.push(`Packet ${index - 1}: ${String(error)}`);
    }
  }
  async function packet(
    action?: string,
    props: { text?: string; key?: string; target?: string } = {},
  ) {
    const prefix = `${name}-${index++}`;
    const current = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface")!, current, extraProps);
    const commands = fabric.dispatchCommand.mock.calls.map(([node, command, args]) => ({
      tag: node.tag,
      name: command,
      args,
    }));
    fabric.dispatchCommand.mockClear();
    lastPopupTag = find("popup")?.tag ?? lastPopupTag;
    write(`${prefix}-send`, {
      tree,
      commands,
      action,
      ...props,
      target: props.target ? find(props.target)?.tag : undefined,
      input: find("input")?.tag,
      popup: lastPopupTag,
      coalesceTextChanges: true,
    });
    const frame = await read(`${prefix}-receive`, index === 1 ? 280_000 : 40_000);
    await fabric.dispatchBatch(
      frame.events.flatMap(({ tag, type, payload, projectedInitialText }) => {
        const node = current.get(tag) ?? previous.get(tag);
        return node && !projectedInitialText ? [{ node, type, payload }] : [];
      }),
    );
    await React.act(async () => {
      await wait(54);
    });
    const label = (tag: number) =>
      current.get(tag)?.props?.testID ?? previous.get(tag)?.props?.testID ?? tag;
    const result = {
      action,
      ...props,
      text: frame.text,
      focus: label(frame.focus),
      beforeInput: label(frame.beforeInput),
      beforeCommands: label(frame.beforeCommands),
      popupVisible: frame.popupVisible,
      touchMode: frame.touchMode,
      editorTag: find("input")?.tag,
      triggerText: textContent(find("trigger")!),
      highlight: calls.highlight,
      open: [...calls.open],
      value: [...calls.value],
      options: ["alpha", "alpine", "beta", "Apple", "Banana", "Cherry"].filter((item) =>
        find(item),
      ),
      events: frame.events.map((event) => ({ ...event, host: label(event.tag) })),
      commands,
    };
    trace.push(result);
    previous = current;
    return result;
  }
  async function key(key: string) {
    const editor = find("input")?.tag;
    const down = await packet("key-down", { key });
    const up = await packet("key-up", { key });
    if (key === "Escape") {
      check(() => expect(down.focus).toBe("input"));
      check(() => expect(up.beforeInput).toBe("input"));
      check(() =>
        expect(up.events.filter(({ type }) => type === "topHardwareKey")).toEqual([
          expect.objectContaining({
            payload: expect.objectContaining({ key, focusedTag: editor }),
          }),
        ]),
      );
    }
    return { down, up, settled: await packet() };
  }
  async function clickTrigger() {
    const down = await packet("mouse-down", { target: "trigger" });
    await packet("mouse-up", { target: "trigger" });
    check(() => expect(down.beforeInput).toBe("trigger"));
    return packet();
  }
  const expectFocus = (frame: { focus: unknown }, host: string) =>
    check(() => expect(frame.focus).toBe(host));
  const closed = (frame: { focus: unknown; popupVisible: boolean }, value: string) => {
    expectFocus(frame, "trigger");
    check(() => expect(frame.popupVisible).toBe(false));
    check(() => expect(textContent(find("trigger")!)).toBe(value));
    check(() => expect(Boolean(find("input"))).toBe(keepMounted));
  };

  try {
    await React.act(async () =>
      fabric.renderer.render(<Fixture scenario={scenario} calls={calls} />, surface, null, true),
    );
    const triggerTag = find("trigger")!.tag;
    const initial = await packet();
    if (initial.focus !== "trigger") expectFocus((await key("Tab")).settled, "trigger");
    const opened = await clickTrigger();
    expectFocus(opened, "input");
    check(() => expect(opened.popupVisible).toBe(true));
    const editorTag = find("input")?.tag;
    check(() => expect(find("input")?.name).toBe("AndroidTextInput"));
    if (opened.focus !== "input") return;
    const query = autocomplete ? "al" : "ban";
    for (const character of query) await packet("text", { text: character });
    const typed = await packet();
    expectFocus(typed, "input");
    check(() => expect(typed.text).toBe(query));
    if (select) {
      if (!autocomplete) expectFocus((await key("ArrowDown")).settled, "input");
      check(() => expect(calls.highlight).toBe(autocomplete ? "alpha" : "Banana"));
    }
    if ("veto" in scenario) {
      const rejected = await key("Escape");
      expectFocus(rejected.settled, "input");
      check(() => expect(rejected.settled.popupVisible).toBe(true));
      check(() => expect(rejected.settled.text).toBe(query));
    }
    const closeKey = select ? "Enter" : "Escape";
    const ended = await key(closeKey);
    const expectedValue = autocomplete ? (select ? "alpha" : "al") : select ? "Banana" : "Apple";
    check(() => expect(ended.down.beforeInput).toBe("input"));
    if (select) {
      check(() =>
        expect(ended.down.events.filter(({ type }) => type === "topSubmitEditing")).toHaveLength(1),
      );
      check(() =>
        expect(ended.up.events.filter(({ type }) => type === "topSubmitEditing")).toHaveLength(0),
      );
    }
    closed(ended.settled, expectedValue);
    check(() =>
      expect(calls.open.filter(({ canceled }) => !canceled)).toEqual([
        { next: true, reason: "trigger-press", canceled: false },
        { next: false, reason: select ? "item-press" : "escape-key", canceled: false },
      ]),
    );
    const values = autocomplete
      ? ["a", "al", ...(select ? ["alpha"] : [])]
      : select
        ? ["Banana"]
        : [];
    check(() => expect(calls.value.map(({ value }) => value)).toEqual(values));
    if (ended.settled.popupVisible) return;

    const reopened = await clickTrigger();
    expectFocus(reopened, "input");
    check(() => expect(reopened.popupVisible).toBe(true));
    check(() => expect(reopened.text).toBe(autocomplete ? expectedValue : ""));
    check(() => expect(find("trigger")?.tag).toBe(triggerTag));
    check(() => expect(find("input")?.tag === editorTag).toBe(keepMounted));
    check(() =>
      expect(reopened.options).toEqual(
        autocomplete ? (select ? ["alpha"] : ["alpha", "alpine"]) : ["Apple", "Banana", "Cherry"],
      ),
    );
    if (!autocomplete) {
      check(() =>
        expect(find(expectedValue)?.props).toHaveProperty("accessibilityState.selected", true),
      );
      if (select) check(() => expect(calls.highlight).toBe("Banana"));
    } else if (reopened.focus === "input") {
      closed((await key("Escape")).settled, expectedValue);
      check(() => expect(calls.value.map(({ value }) => value)).toEqual(values));
    }
  } finally {
    write(`${name}-${index}-send`, { action: "done" });
    write(`${name}-summary`, { name, trace, issues, calls });
    expect(issues).toEqual([]);
  }
});
