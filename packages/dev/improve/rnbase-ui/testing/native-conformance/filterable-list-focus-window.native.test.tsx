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
let mousePress: { identity: number[]; route: number } | undefined;
const readMouseStart = jest.fn((...identity: number[]) =>
  mousePress && identity.every((value, index) => value === mousePress?.identity[index])
    ? mousePress.route
    : 0,
);
Object.defineProperty(NativeModules, "RnbaseMouseModifiers", {
  get: () => (legacy ? {} : { getPrimaryPressRoute: readMouseStart }),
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
  forwardTab,
  insideControl,
  clearTabStop,
  onEditorKeyDown,
  modal,
  onOpenChange,
  onListKeyDown,
  onOptionKeyDown,
  onValueChange,
}: {
  forwardTab: boolean;
  insideControl: boolean;
  clearTabStop: boolean;
  onEditorKeyDown: React.ComponentProps<typeof Select.Input>["onKeyDown"];
  modal: boolean;
  onOpenChange: NonNullable<React.ComponentProps<typeof Select.Root<string>>["onOpenChange"]>;
  onListKeyDown: React.ComponentProps<typeof Select.List>["onKeyDown"];
  onOptionKeyDown: React.ComponentProps<typeof Select.Item>["onKeyDown"];
  onValueChange: NonNullable<React.ComponentProps<typeof Select.Root<string>>["onValueChange"]>;
}) {
  return (
    <View testID="surface">
      <PortalHost>
        <Select.FilterProvider defaultValue={forwardTab ? "a" : undefined}>
          <Select.Root<string>
            defaultOpen={!forwardTab}
            modal={modal}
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
                    {...(clearTabStop && { tabIndex: 0 })}
                  />
                  {insideControl && <TextInput testID="auxiliary" showSoftInputOnFocus={false} />}
                  <Select.Empty>No matches</Select.Empty>
                  <Select.List testID="list" onKeyDown={onListKeyDown}>
                    {countries.map(({ value, label }) => (
                      <Select.Item
                        key={value}
                        testID={value}
                        value={value}
                        onKeyDown={onOptionKeyDown}
                      >
                        <Select.ItemText>{label}</Select.ItemText>
                      </Select.Item>
                    ))}
                  </Select.List>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Select.FilterProvider>
        {forwardTab && <TextInput testID="after" aria-label="After" showSoftInputOnFocus={false} />}
      </PortalHost>
    </View>
  );
}

type NativeEvent = {
  tag: number;
  type: string;
  primaryPressRoute?: number;
  payload: {
    key?: string;
    pointerType?: string;
    targetSurface?: number;
    target?: number;
    identifier?: number;
    timestamp?: number;
  };
};
type Frame = {
  uptimeMs: number;
  focus: number;
  editorName?: string;
  editorText?: string;
  focusIdentity?: number;
  keyInput?: { action: number; keyCode: number; downTime: number; source: number };
  editorStateDescription?: string | null;
  visibleTags: number[];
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
    const listKeyboard = id.startsWith("select-list-key-") || filterTab;
    const vetoedKeys: string[] = [];
    const tabKeys: boolean[] = [];
    const values: { value: string | null; reason: string }[] = [];
    let inputFocuses = 0;
    let vetoOpen = id.endsWith("-veto");
    write(id + "-plan", {
      filterListReplay: true,
      reportFeatureFlags: true,
      filterOpeningContact: line === 80,
      filterListKeys: listKeyboard,
    });
    await React.act(async () =>
      fabric.renderer.render(
        listKeyboard ? (
          <CountrySelect
            forwardTab={forwardTab}
            insideControl={id.endsWith("forward-control")}
            clearTabStop={id.endsWith("forward-clear")}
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
            modal={!id.endsWith("-nonmodal")}
            onOpenChange={(open, details) => {
              opens.push([open, details.reason]);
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
        })),
      };
    }
    async function packet(action?: string, targetId?: string, delayMs?: number, key?: string) {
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
        key,
        target: target?.tag,
        editor: find("editor")?.tag,
        observeTags: filterTab && find("popup") ? [find("popup")!.tag] : [],
      });
      const file = join(exchange!, prefix + "-receive.json");
      const deadline = Date.now() + 60_000;
      while (!existsSync(file) && Date.now() < deadline) await wait(10);
      const frame = JSON.parse(readFileSync(file, "utf8")) as Frame;
      const name = (tag: number) =>
        nodes.get(tag)?.props?.testID ?? previous.get(tag)?.props?.testID ?? tag;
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
