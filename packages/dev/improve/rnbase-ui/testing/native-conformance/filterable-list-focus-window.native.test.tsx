import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as React from "react";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

jest.setTimeout(180_000);

const defaultFlags = process.env.RNBASE_FILTER_LIST_FOCUS_DEFAULT_FLAGS === "1";
const fabric = createPopupWindowHarness({
  getBoundingClientRect: () => [24, 48, 144, 48],
  viewFocus: !defaultFlags,
  imperativeEvents: !defaultFlags,
});
const { NativeModules, Text, TextInput, View } =
  require("react-native") as typeof import("react-native");
const legacy = process.env.RNBASE_FILTER_LIST_FOCUS_LEGACY === "1";
const legacyDrag = process.env.RNBASE_FILTER_LIST_FOCUS_DRAG_COMPAT === "1";
let dragPacket: NativeEvent | undefined;
function matchDrag(identity: number[]) {
  const sample = dragPacket?.payload;
  return sample &&
    [sample.targetSurface, sample.target, sample.identifier, sample.timestamp].every(
      (n, index) => n === identity[index],
    )
    ? dragPacket
    : undefined;
}
let mousePress: { identity: number[]; route: number } | undefined;
const readMouseStart = jest.fn((...identity: number[]) =>
  mousePress && identity.every((value, index) => value === mousePress?.identity[index])
    ? mousePress.route
    : 0,
);
Object.defineProperty(NativeModules, "RnbaseMouseModifiers", {
  get: () =>
    legacy
      ? {}
      : {
          getPrimaryPressRoute: readMouseStart,
          ...(!legacyDrag && {
            beginPrimaryMouseDrag: (...identity: number[]) =>
              matchDrag(identity)?.beganDrag === true,
            getPrimaryMouseDragPath(
              surface: number,
              target: number,
              pointer: number,
              time: number,
              release: boolean,
            ) {
              const entry = matchDrag([surface, target, pointer, time]);
              return entry?.type === (release ? "topTouchEnd" : "topTouchMove")
                ? entry.dragPath
                : [];
            },
          }),
        },
});
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

type Scenario = {
  id: string;
  family: "Menu" | "Select" | "Scrollable Menu";
  line: number | null;
  title: string;
};

const selected: Scenario[] = require("#filterable-list-focus-cases");

function Fixture({
  family,
  onInputFocus,
  onOpen,
}: {
  family: Scenario["family"];
  onInputFocus: () => void;
  onOpen: (open: boolean, details: { reason: string; cancel(): void }) => void;
}) {
  const entries = ["Alpha", "Beta", "Gamma"];
  const label = <Text>Letters</Text>;
  return (
    <View testID="surface">
      <PortalHost>
        {family === "Select" ? (
          <Select.FilterProvider>
            <Select.Root onOpenChange={onOpen}>
              <Select.Label>{label}</Select.Label>
              <Select.Trigger testID="trigger">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup testID="popup">
                    <Select.Input
                      onFocus={onInputFocus}
                      testID="editor"
                      aria-label="Filter"
                      showSoftInputOnFocus={false}
                    />
                    <Select.List testID="list">
                      <Select.Group>
                        <Select.GroupLabel testID="label" render={<View />}>
                          {label}
                        </Select.GroupLabel>
                        {entries.map((value) => (
                          <Select.Item key={value} value={value} testID={value}>
                            <Text>{value}</Text>
                          </Select.Item>
                        ))}
                      </Select.Group>
                    </Select.List>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </Select.FilterProvider>
        ) : (
          <Menu.FilterProvider>
            <Menu.Root onOpenChange={onOpen}>
              <Menu.Trigger testID="trigger">{label}</Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup testID="popup">
                    <Menu.Input
                      onFocus={onInputFocus}
                      testID="editor"
                      aria-label="Filter"
                      showSoftInputOnFocus={false}
                    />
                    <Menu.List
                      testID="list"
                      style={family === "Scrollable Menu" ? { maxHeight: 192 } : undefined}
                    >
                      <Menu.Group>
                        <Menu.GroupLabel testID="label" render={<View />}>
                          {label}
                        </Menu.GroupLabel>
                        {entries.map((value) => (
                          <Menu.Item key={value} testID={value}>
                            <Text>{value}</Text>
                          </Menu.Item>
                        ))}
                      </Menu.Group>
                    </Menu.List>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </Menu.FilterProvider>
        )}
      </PortalHost>
    </View>
  );
}

const countries = [
  { value: "au", label: "Australia" },
  { value: "fr", label: "France" },
  { value: "de", label: "Germany" },
  { value: "jp", label: "Japan" },
];

function CountrySelect({
  scenario,
  onItemHighlighted,
  onOptionClick,
  onEditorKeyDown,
  onOpenChange,
  onListKeyDown,
  onOptionKeyDown,
  onValueChange,
}: {
  scenario: string;
  onItemHighlighted: React.ComponentProps<typeof Select.Root<string, boolean>>["onItemHighlighted"];
  onOptionClick: React.ComponentProps<typeof Select.Item>["onClick"];
  onEditorKeyDown: React.ComponentProps<typeof Select.Input>["onKeyDown"];
  onOpenChange: NonNullable<
    React.ComponentProps<typeof Select.Root<string, boolean>>["onOpenChange"]
  >;
  onListKeyDown: React.ComponentProps<typeof Select.List>["onKeyDown"];
  onOptionKeyDown: React.ComponentProps<typeof Select.Item>["onKeyDown"];
  onValueChange: NonNullable<
    React.ComponentProps<typeof Select.Root<string, boolean>>["onValueChange"]
  >;
}) {
  const forwardTab = scenario.startsWith("select-filter-tab-forward-");
  const filterDrag = scenario.startsWith("select-filter-drag-");
  return (
    <View testID="surface">
      <PortalHost>
        <Select.FilterProvider defaultValue={forwardTab ? "a" : undefined}>
          <Select.Root<string, boolean>
            multiple={filterDrag && !scenario.endsWith("drag-single")}
            defaultValue={scenario.endsWith("drag-selected") ? ["de"] : undefined}
            onItemHighlighted={onItemHighlighted}
            highlightItemOnHover={filterDrag ? scenario.endsWith("drag-hover") : undefined}
            defaultOpen={!forwardTab && !filterDrag}
            modal={!scenario.endsWith("-nonmodal")}
            onOpenChange={onOpenChange}
            items={countries}
            onValueChange={onValueChange}
          >
            <Select.Label>Country</Select.Label>
            <Select.Trigger testID="trigger">
              <Select.Value testID="value" />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup testID="popup">
                  <Select.Input
                    testID="editor"
                    onKeyDown={onEditorKeyDown}
                    aria-label="Filter countries"
                    showSoftInputOnFocus={false}
                  />
                  <Select.Clear
                    testID="clear"
                    aria-label="Clear filter"
                    {...(scenario.endsWith("forward-clear") && { tabIndex: 0 })}
                  />
                  {scenario.endsWith("forward-control") && (
                    <TextInput testID="auxiliary" showSoftInputOnFocus={false} />
                  )}
                  <Select.Empty>No matches</Select.Empty>
                  <Select.List testID="list" onKeyDown={onListKeyDown}>
                    {countries.map(({ value, label }) => (
                      <Select.Item
                        key={value}
                        disabled={scenario.endsWith("drag-disabled") && value === "de"}
                        onClick={value === "de" ? onOptionClick : undefined}
                        testID={value}
                        value={value}
                        onKeyDown={onOptionKeyDown}
                      >
                        <Select.ItemText testID={filterDrag ? value + "-text" : undefined}>
                          {label}
                        </Select.ItemText>
                      </Select.Item>
                    ))}
                  </Select.List>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Select.FilterProvider>
        {(forwardTab || scenario.endsWith("drag-outside")) && (
          <TextInput testID="after" aria-label="After" showSoftInputOnFocus={false} />
        )}
      </PortalHost>
    </View>
  );
}

type NativeEvent = {
  tag: number;
  type: string;
  primaryPressRoute?: number;
  beganDrag?: boolean;
  dragPath?: number[];
  payload: {
    key?: string;
    pointerType?: string;
    buttons?: number;
    targetSurface?: number;
    target?: number;
    identifier?: number;
    timestamp?: number;
  };
};
type Frame = {
  uptimeMs: number;
  mouseInput?: { downTime: number; y: number; buttons: number }[];
  focus: number;
  editorName?: string;
  editorText?: string;
  focusIdentity?: number;
  keyInput?: { action: number; keyCode: number; downTime: number; source: number };
  editorStateDescription?: string | null;
  visibleTags: number[];
  observedHosts?: Record<number, { identity: number; selected: boolean }>;
  pointerEvents: boolean;
  before: number;
  hit: number;
  touchMode: boolean;
  focusAccepted: boolean;
  targetClass?: string;
  targetFocusable?: boolean;
  events: NativeEvent[];
};

const exchange = process.env.RNBASE_FILTER_LIST_FOCUS_EXCHANGE;
const surface = 1;
const find = (id: string) => fabric.find(surface, id);

function write(name: string, data: unknown) {
  const file = join(exchange!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(data));
  renameSync(file + ".tmp", file);
}

async function wait(ms: number) {
  await React.act(async () => new Promise((resolve) => setTimeout(resolve, ms)));
}

beforeAll(() => {
  if (exchange) write("scenarios", { ids: selected.map(({ id }) => id) });
});

afterEach(async () => {
  if (!exchange) return;
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

(exchange ? test : test.skip).each(selected)(
  "$id › $title",
  async ({ id, family, line, title }) => {
    const opens: [boolean, string][] = [];
    const filterTab = id.startsWith("select-filter-tab-");
    const forwardTab = id.startsWith("select-filter-tab-forward-");
    const filterDrag = id.startsWith("select-filter-drag-");
    let optionClicks = 0;
    const highlights: [string | undefined, string][] = [];
    const listKeyboard = id.startsWith("select-list-key-") || filterTab;
    const vetoedKeys: string[] = [];
    const tabKeys: boolean[] = [];
    const values: { value: string | string[] | null; reason: string }[] = [];
    let inputFocuses = 0;
    let vetoOpen = id.endsWith("-veto");
    write(id + "-plan", {
      filterListReplay: true,
      reportFeatureFlags: true,
      filterOpeningContact: line === 80 || filterDrag,
      pressFocusReplay: filterDrag,
      filterDrag,
      filterListKeys: listKeyboard || filterDrag,
      traceSelectSelection: filterDrag,
    });
    await React.act(async () =>
      fabric.renderer.render(
        listKeyboard || filterDrag ? (
          <CountrySelect
            scenario={id}
            onItemHighlighted={
              filterDrag ? (value, details) => highlights.push([value, details.reason]) : undefined
            }
            onOptionClick={
              filterDrag
                ? (event) => {
                    optionClicks++;
                    if (id.endsWith("click-veto")) event.preventBaseUIHandler();
                  }
                : undefined
            }
            onEditorKeyDown={
              filterTab
                ? (event) => {
                    if (event.nativeEvent.key !== "Tab") return;
                    tabKeys.push(event.nativeEvent.shiftKey);
                    if (id.endsWith("forward-key-veto")) event.preventDefault();
                    if (id.endsWith("back-key-veto")) event.preventBaseUIHandler();
                  }
                : undefined
            }
            onOpenChange={(open, details) => {
              opens.push([open, details.reason]);
              if (open && id.endsWith("drag-open-veto")) details.cancel();
              if (!open && details.reason === "focus-out" && id === "select-filter-tab-veto")
                details.cancel();
            }}
            onListKeyDown={
              id.endsWith("list-veto")
                ? (event) => {
                    vetoedKeys.push(event.nativeEvent.key);
                    event.preventBaseUIHandler();
                  }
                : undefined
            }
            onOptionKeyDown={
              id.endsWith("option-veto")
                ? (event) => {
                    vetoedKeys.push(event.nativeEvent.key);
                    event.preventBaseUIHandler();
                  }
                : undefined
            }
            onValueChange={(value, details) => values.push({ value, reason: details.reason })}
          />
        ) : (
          <Fixture
            family={family}
            onInputFocus={() => {
              inputFocuses++;
            }}
            onOpen={(open, details) => {
              opens.push([open, details.reason]);
              if (vetoOpen) details.cancel();
            }}
          />
        ),
        surface,
        null,
        true,
      ),
    );
    let index = 0;
    let nodes = new Map<number, PopupWindowNode>();
    const trace: ReturnType<typeof describeFrame>[] = [];
    function describeFrame(
      frame: Frame,
      commands: ReturnType<typeof takePopupFocusCommands>,
      name: (tag: number) => unknown,
      action?: string,
      targetId?: string,
    ) {
      const { events, focus, before, hit, ...rest } = frame;
      return {
        action,
        target: targetId,
        focus: name(focus),
        before: name(before),
        hit: name(hit),
        ...rest,
        commands: commands.map(({ name: command, tag }) => ({ command, target: name(tag) })),
        events: events.map(({ tag, type, payload, primaryPressRoute }) => ({
          ...(primaryPressRoute === undefined ? {} : { primaryPressRoute }),
          target: name(tag),
          type,
          ...(payload.key ? { key: payload.key } : {}),
          pointerType: payload.pointerType,
          ...(filterDrag && payload.buttons !== undefined && { buttons: payload.buttons }),
        })),
      };
    }
    async function packet(
      action?: string,
      targetId?: string,
      delayMs?: number,
      key?: string,
      mouseOffsetY?: number,
    ) {
      const prefix = id + "-" + index++;
      const previous = nodes;
      nodes = new Map();
      const tree = projectPopupWindow(find("surface")!, nodes, [
        "accessibilityLabel",
        "filterTrigger",
        "textInputMode",
        "readOnlyText",
        "comboboxActiveOption",
        "skipKeyboardTab",
      ]);
      const commands = takePopupFocusCommands(
        fabric,
        filterTab
          ? ["setTextAndSelection", "focusMenuTabTarget"]
          : listKeyboard
            ? ["setTextAndSelection"]
            : [],
      );
      const target = targetId ? find(targetId) : undefined;
      if (targetId) expect(target).toBeDefined();
      write(prefix + "-send", {
        tree,
        commands,
        action,
        delayMs,
        mouseOffsetY,
        key,
        target: target?.tag,
        editor: find("editor")?.tag,
        observeHosts: filterDrag && find("de") ? [find("de")!.tag] : undefined,
        observeTags: filterTab && find("popup") ? [find("popup")!.tag] : [],
      });
      const file = join(exchange!, prefix + "-receive.json");
      const deadline = Date.now() + 60_000;
      while (!existsSync(file) && Date.now() < deadline) await wait(10);
      const frame = JSON.parse(readFileSync(file, "utf8")) as Frame;
      const name = (tag: number) =>
        nodes.get(tag)?.props?.testID ?? previous.get(tag)?.props?.testID ?? tag;
      dragPacket = frame.events.find(({ type }) =>
        ["topTouchStart", "topTouchMove", "topTouchEnd"].includes(type),
      );
      const start = frame.events.find((event) => event.type === "topTouchStart");
      mousePress = start?.primaryPressRoute
        ? {
            route: start.primaryPressRoute,
            identity: [
              start.payload.targetSurface!,
              start.payload.target!,
              start.payload.identifier!,
              start.payload.timestamp!,
            ],
          }
        : undefined;
      const entry = describeFrame(frame, commands, name, action, targetId);
      trace.push(entry);
      // The stock focus window runs on Android uptime. IPC between Gradle and
      // Jest can exceed the entire 150 ms touch grace period on a busy host.
      const clock = jest.spyOn(performance, "now").mockReturnValue(frame.uptimeMs);
      try {
        await fabric.dispatchBatch(
          frame.events.flatMap(({ tag, type, payload }) => {
            const node = nodes.get(tag) ?? previous.get(tag);
            return node ? [{ node, type, payload }] : [];
          }),
        );
      } finally {
        clock.mockRestore();
      }
      await wait(25);
      return entry;
    }

    const pointer = line === 289 ? "mouse" : line === 303 || id === "menu-expired" ? "touch" : null;
    const opening = line === 335 ? "touch" : "mouse";
    const rawScrollRequest = id.endsWith("-scroll-request");
    try {
      if (filterDrag) {
        await packet();
        const finger = id.endsWith("drag-finger");
        const quick = id.endsWith("drag-quick");
        const down = await packet(finger ? "touch-down" : "mouse-down", "trigger");
        expect(down.hit).toBe("trigger");
        if (finger) {
          expect(opens).toEqual([]);
          await packet("touch-up", "trigger");
          const deadline = Date.now() + 1000;
          while (opens.length === 0 && Date.now() < deadline) await wait(10);
          expect(opens).toEqual([[true, "trigger-press"]]);
          expect((await packet()).focus).not.toBe("editor");
          return;
        }
        if (legacyDrag) {
          expect(opens).toEqual([]);
          const released = await packet("mouse-up", "trigger");
          expect(released.hit).toBe("trigger");
          expect(opens).toEqual([[true, "trigger-press"]]);
          expect((await packet()).focus).toBe("editor");
          expect(values).toEqual([]);
          return;
        }
        const downRequests = opens.slice();
        // Complete the native contact even when testing an archive that misses the press.
        if (!downRequests.length) await packet("mouse-up", "trigger");
        expect(downRequests).toEqual([[true, "trigger-press"]]);
        if (id.endsWith("drag-open-veto")) {
          await packet("mouse-up", "trigger");
          expect(opens).toEqual([[true, "trigger-press"]]);
          expect(find("trigger")?.props?.accessibilityState?.expanded).toBe(false);
          return;
        }
        const opened = await packet();
        expect(opened.focus).toBe("editor");
        if (id.endsWith("drag-outside")) {
          const up = await packet("mouse-up", "after");
          expect(up.hit).toBe("after");
          const after = await packet();
          expect(opens).toEqual([
            [true, "trigger-press"],
            [false, "cancel-open"],
          ]);
          expect(find("trigger")?.props?.accessibilityState?.expanded).toBe(false);
          expect(after.focus).not.toBe("editor");
          expect(values).toEqual([]);
          return;
        }
        const row = find("de")!.tag;
        const beforeRow = opened.observedHosts![row];
        expect(beforeRow.selected).toBe(id.endsWith("drag-selected"));
        const fast = quick || id.endsWith("drag-travel") || id.endsWith("drag-selected");
        if (!quick) {
          const enter = await packet("mouse-drag", "de", undefined, undefined, -8);
          const move = await packet("mouse-drag", "de");
          expect(enter.hit).toBe(move.hit);
          if (!id.endsWith("drag-disabled")) expect(move.hit).toBe("de-text");
          expect(move.mouseInput![0].y - enter.mouseInput![0].y).toBe(8);
          expect(move.mouseInput![0].buttons).toBe(1);
          expect(values).toEqual([]);
          if (id.endsWith("drag-hover")) expect(highlights).toContainEqual(["de", "pointer"]);
          if (!fast) {
            const held = await packet("delay", undefined, 450);
            expect(held.uptimeMs - move.uptimeMs).toBeGreaterThanOrEqual(450);
          }
        }
        const release = await packet("mouse-up", "de");
        expect(release.mouseInput![0].downTime).toBe(down.mouseInput![0].downTime);
        if (fast) expect(release.uptimeMs - down.uptimeMs).toBeLessThan(400);
        const after = await packet();
        if (id.endsWith("drag-single")) {
          expect(values).toEqual([{ value: "de", reason: "item-press" }]);
          expect(opens).toEqual([
            [true, "trigger-press"],
            [false, "item-press"],
          ]);
          expect(optionClicks).toBe(1);
          return;
        }
        const accepted = ["drag-germany", "drag-travel", "drag-hover"].some((suffix) =>
          id.endsWith(suffix),
        );
        expect(values).toEqual(accepted ? [{ value: ["de"], reason: "item-press" }] : []);
        expect(optionClicks).toBe(accepted || id.endsWith("click-veto") ? 1 : 0);
        expect(find("de")?.props?.accessibilityState?.selected).toBe(
          accepted || id.endsWith("drag-selected"),
        );
        expect(after.focus).toBe("editor");
        expect(after.focusIdentity).toBe(opened.focusIdentity);
        expect(after.observedHosts![row]).toMatchObject({
          identity: beforeRow.identity,
          selected: accepted || id.endsWith("drag-selected"),
        });
        expect(after.editorText).toBe("");
        expect(opens).toEqual([[true, "trigger-press"]]);
        return;
      }
      if (listKeyboard) {
        const active = (id: string) => {
          const handle = find(id)?.handle as
            | { stateNode: { canonical: { currentProps: Record<string, unknown> } } }
            | undefined;
          return handle?.stateNode.canonical.currentProps["aria-activedescendant"];
        };
        async function press(key: string) {
          const down = await packet("key-down", undefined, undefined, key);
          const up = await packet("key-up");
          expect(down.keyInput).toMatchObject({ action: 0, source: 257 });
          expect(up.keyInput).toMatchObject({
            action: 1,
            downTime: down.keyInput!.downTime,
            keyCode: down.keyInput!.keyCode,
          });
          return packet();
        }
        await packet();
        if (forwardTab) {
          expect(find("popup")).toBeUndefined();
          expect((await packet("focus-list", "trigger")).focus).toBe("trigger");
          await press("Enter");
        }
        const mounted = await packet();
        expect(mounted.editorName).toBe("Filter countries");
        expect(mounted.focus).toBe("editor");
        if (filterTab) {
          const popup = find("popup")!.tag;
          expect(mounted.visibleTags).toContain(popup);
          if (forwardTab) expect(mounted.editorText).toBe("a");
          const first = await press(forwardTab ? "Tab" : "Shift+Tab");
          expect(tabKeys).toEqual([!forwardTab]);
          if (id.endsWith("key-veto")) {
            expect(first.focusIdentity).toBe(mounted.focusIdentity);
            expect(first.visibleTags).toContain(popup);
            expect(opens.filter(([open]) => !open)).toEqual([]);
            return;
          }
          if (id.endsWith("forward-control") || id.endsWith("forward-clear")) {
            expect(first.focus).toBe(id.endsWith("forward-clear") ? "clear" : "auxiliary");
            expect(first.visibleTags).toContain(popup);
            expect(opens.filter(([open]) => !open)).toEqual([]);
            await press("Tab");
          }
          const settled = await packet();
          expect(opens.filter(([open]) => !open)).toEqual([[false, "focus-out"]]);
          if (id === "select-filter-tab-veto") {
            expect(settled.focusIdentity).toBe(mounted.focusIdentity);
            expect(settled.focus).toBe("editor");
            expect(settled.visibleTags).toContain(popup);
          } else {
            expect(settled.focus).toBe(forwardTab ? "after" : "trigger");
            expect(settled.visibleTags).not.toContain(popup);
            expect(find("trigger")?.props?.accessibilityState?.expanded).toBe(false);
          }
          return;
        }
        const requested = await packet("focus-list", "list");
        expect(requested).toMatchObject({ focus: "list", focusAccepted: true });
        const settled = await packet();
        expect(settled.focus).toBe("list");
        expect(active("list")).toBeUndefined();
        if (id.endsWith("list-veto")) {
          expect((await press("ArrowDown")).focusIdentity).toBe(settled.focusIdentity);
          expect(vetoedKeys).toEqual(["ArrowDown"]);
          expect(active("list")).toBeUndefined();
          return;
        }
        if (id.endsWith("option-veto")) {
          const focused = await packet("focus-list", "fr");
          expect(focused.focus).toBe("fr");
          expect((await press("g")).focusIdentity).toBe(focused.focusIdentity);
          expect(vetoedKeys).toEqual(["g"]);
          expect(find("editor")?.props?.text ?? "").toBe("");
          return;
        }
        if (line === 1446 || line === 1471) {
          await press("ArrowDown");
          await press("ArrowDown");
          await press(line === 1446 ? "Enter" : " ");
          expect(values).toEqual([{ value: "fr", reason: "item-press" }]);
          return;
        }
        if (line === 1480 || line === 1492) {
          if (line === 1492) {
            const option = await packet("focus-list", "fr");
            expect(option.focus).toBe("fr");
          }
          const typed = await press("g");
          expect(typed.focus).toBe("editor");
          expect(typed.editorText).toBe("g");
          if (line === 1480)
            expect(
              countries.flatMap(({ value }) => {
                const option = find(value);
                return option
                  ? [(option.props as React.ComponentProps<typeof View>).accessibilityLabel]
                  : [];
              }),
            ).toEqual(["Germany"]);
          return;
        }
        const down = await press("ArrowDown");
        expect(down.focus).toBe("list");
        const australia = find("au")?.props?.nativeID;
        expect(australia).toEqual(expect.any(String));
        expect(active("list")).toBe(australia);
        if (line === 1504) {
          expect((await press("ArrowUp")).focus).toBe("editor");
          expect(active("editor")).toBeUndefined();
        } else if (line === 1455) {
          expect((await press("End")).focusIdentity).toBe(settled.focusIdentity);
          expect(active("list")).toBe(find("jp")!.props?.nativeID);
          expect((await press("Home")).focusIdentity).toBe(settled.focusIdentity);
          expect(active("list")).toBe(australia);
        } else {
          expect((await press("ArrowDown")).focusIdentity).toBe(settled.focusIdentity);
          expect(active("list")).toBe(find("fr")!.props?.nativeID);
          expect(values).toEqual([]);
        }
        return;
      }
      if (line === 80) {
        const veto = id.endsWith("-veto");
        const inputTool = veto ? "mouse" : id.split("-").at(-1)!;
        expect((await packet("focus", "trigger")).focus).toBe("trigger");
        if (veto) {
          await packet("mouse-down", "trigger");
          await packet("mouse-up", "trigger");
          await packet();
          expect(find("trigger")?.props?.accessibilityState).toMatchObject({ expanded: false });
          expect(inputFocuses).toBe(0);
          expect(opens.length).toBeGreaterThan(0);
          expect(opens.every(([open, reason]) => open && reason === "trigger-press")).toBe(true);
          vetoOpen = false;
        }
        const priorRequests = opens.length;
        const down = await packet(inputTool + "-down", "trigger");
        const up = await packet(inputTool + "-up", "trigger");
        const opened = await packet();
        expect(down.hit).toBe("trigger");
        expect(up.hit).toBe("trigger");
        expect(opened.pointerEvents).toBe(!defaultFlags);
        expect(find("trigger")?.props?.accessibilityState).toMatchObject({ expanded: true });
        expect(find("popup")).toBeDefined();
        const editor = find("editor")!;
        expect(opened.editorName).toBe("Filter");
        expect(opened.editorStateDescription).toBeNull();
        expect(editor.name).toBe("AndroidTextInput");
        expect(editor.props).toMatchObject({ role: "searchbox" });
        const handle = editor.handle as {
          stateNode: { canonical: { currentProps: Record<string, unknown> } };
        };
        expect(handle.stateNode.canonical.currentProps["aria-activedescendant"]).toBeUndefined();
        expect(opens.slice(priorRequests)).toEqual([[true, "trigger-press"]]);
        const expectedFocus = inputTool === "mouse" && (!defaultFlags || !legacy);
        expect(down.events.find((event) => event.type === "topTouchStart")?.primaryPressRoute).toBe(
          inputTool === "mouse" ? (defaultFlags ? 1 : 2) : 0,
        );
        expect(opened.focus === "editor").toBe(expectedFocus);
        expect(inputFocuses > 0).toBe(expectedFocus);
        return;
      }
      await packet();
      await packet(`${opening}-down`, "trigger");
      await packet(`${opening}-up`, "trigger");
      const opened = await packet();
      const down = pointer ? await packet(`${pointer}-down`, "label") : null;
      const pressed = pointer === "mouse" ? await packet("focus-list", "list") : null;
      const restored = pressed ? await packet() : null;
      const release = pointer ? await packet(`${pointer}-up`, "label") : null;
      if (pointer === "touch") await packet("delay");
      if (id === "menu-expired") await packet("delay", undefined, 180);
      const requested = await packet(rawScrollRequest ? "focus-from-touch" : "focus-list", "list");
      const settled = await packet();

      if (line === 335) {
        expect(opened.focus).not.toBe("editor");
        expect(requested.before).not.toBe("editor");
      } else {
        expect(opened.focus).toBe("editor");
      }
      if (down && release) {
        for (const [sample, type] of [
          [down, "topPointerDown"],
          [release, "topPointerUp"],
        ] as const) {
          expect(sample.hit).toBe("label");
          expect(sample.focus).toBe("editor");
          expect(sample.events).toContainEqual({ target: "label", type, pointerType: pointer });
        }
        if (pointer === "touch") {
          expect(release.events).toContainEqual({
            target: "label",
            type: "topClick",
            pointerType: "touch",
          });
          expect(requested.before).toBe("editor");
          const elapsed = requested.uptimeMs - release.uptimeMs;
          if (id === "menu-expired") expect(elapsed).toBeGreaterThanOrEqual(180);
          else expect(elapsed).toBeLessThan(150);
        }
      }
      if (pressed) {
        expect(pressed.focus).toBe("list");
        expect(pressed.focusAccepted).toBe(true);
        expect(restored?.focus).toBe("editor");
      }
      expect(requested.focusAccepted).toBe(true);
      expect(requested.targetClass).toBe(family === "Menu" ? "ReactViewGroup" : "ReactScrollView");
      expect(requested.focus).toBe(rawScrollRequest ? "Alpha" : "list");
      expect(requested.events).toContainEqual(
        expect.objectContaining({ target: requested.focus, type: "topFocus" }),
      );
      expect(settled.focus).toBe(line === 303 ? "editor" : requested.focus);
      if (line === 303) {
        expect(settled.commands).toContainEqual({ target: "editor", command: "focus" });
        expect(settled.events).toContainEqual(
          expect.objectContaining({ target: "editor", type: "topFocus" }),
        );
      } else {
        expect(settled.commands).toEqual([]);
      }
    } finally {
      write(id + "-" + index + "-send", { action: "done" });
      write(id + "-summary", {
        opens,
        inputFocuses,
        values,
        vetoedKeys,
        title,
        family,
        line,
        trace,
      });
    }
  },
);
