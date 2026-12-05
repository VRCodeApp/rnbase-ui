import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as React from "react";
import type { Menu as MenuParts } from "@rnbase-ui/react/menu";
import type { Select as SelectParts } from "@rnbase-ui/react/select";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

jest.setTimeout(180_000);

const fabric = createPopupWindowHarness({ getBoundingClientRect: () => [24, 48, 144, 48] });
const { View } = require("react-native") as typeof import("react-native");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const options = ["Alpha", "Beta", "Gamma"];
const legacyOption = process.env.RNBASE_FILTER_ACTIVE_OPTION_LEGACY === "1";
const cases = (["Menu", "Select"] as const).flatMap((family) =>
  [
    ...["ArrowDown", "ArrowUp", "Enter", "End"].map((key) => ({
      line: 364,
      name: key,
      key,
      query: "",
      matches: 3,
    })),
    { line: 385, name: "empty", key: "m", query: "", matches: 3 },
    { line: 385, name: "prefilled", key: "m", query: "al", matches: 1 },
    { line: 146, name: "controlled-reopen", key: "ArrowDown", query: "", matches: 3 },
    { line: undefined, name: "active-option-name", key: "ArrowDown", query: "", matches: 3 },
    { line: 275, name: "controlled-ignored-open", key: "ArrowDown", query: "", matches: 3 },
  ].map((scenario) => ({
    ...scenario,
    family,
    group: scenario.line === 364 || scenario.line === 385 ? "retained editor" : "controlled filter",
    title:
      scenario.line === undefined
        ? "active option name changes on the same host"
        : scenario.name + " (upstream " + scenario.line + ")",
    id: family.toLowerCase() + "-" + scenario.name,
  })),
);
type Scenario = (typeof cases)[number];
type CloseDetails = { reason: string; preventUnmountOnClose(): void };
type Observation = {
  open: (open: boolean, reason: string) => void;
  query: (value: string, reason: string) => void;
  activate: (value: string) => void;
  alphaRef: (node: unknown) => void;
  release: React.MutableRefObject<(() => void) | undefined>;
};

function Fixture({
  family,
  query,
  observe,
  controlled,
  openOverride,
  alphaName,
}: Pick<Scenario, "family" | "query"> & {
  observe: Observation;
  controlled: boolean;
  openOverride?: boolean;
  alphaName?: string;
}) {
  const [requestedOpen, setRequestedOpen] = React.useState(false);
  const open = controlled ? (openOverride ?? requestedOpen) : undefined;
  const menuActions = React.useRef<MenuParts.Root.Actions>(null);
  const selectActions = React.useRef<SelectParts.Root.Actions>(null);
  observe.release.current = () => {
    (family === "Menu" ? menuActions : selectActions).current?.unmount();
  };
  function onOpenChange(open: boolean, details: CloseDetails) {
    if (controlled) setRequestedOpen(open);
    else if (!open) details.preventUnmountOnClose();
    observe.open(open, details.reason);
  }
  const onValueChange = (value: string, details: { reason: string }) =>
    observe.query(value, details.reason);
  return (
    <View testID="surface">
      <PortalHost>
        {family === "Menu" ? (
          <Menu.FilterProvider defaultValue={query} onValueChange={onValueChange}>
            <Menu.Root open={open} actionsRef={menuActions} onOpenChange={onOpenChange}>
              <Menu.Trigger testID="trigger">Letters</Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup testID="popup">
                    <Menu.Input testID="editor" aria-label="Filter" showSoftInputOnFocus={false} />
                    <Menu.List>
                      {options.map((label) => (
                        <Menu.Item
                          key={label}
                          ref={label === "Alpha" ? observe.alphaRef : undefined}
                          aria-label={label === "Alpha" ? alphaName : undefined}
                          testID={label}
                          onClick={() => observe.activate(label)}
                        >
                          {label}
                        </Menu.Item>
                      ))}
                    </Menu.List>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </Menu.FilterProvider>
        ) : (
          <Select.FilterProvider defaultValue={query} onValueChange={onValueChange}>
            <Select.Root<string>
              open={open}
              actionsRef={selectActions}
              onOpenChange={onOpenChange}
              onValueChange={(value) => {
                if (value !== null) observe.activate(value);
              }}
            >
              <Select.Label>Letter</Select.Label>
              <Select.Trigger testID="trigger">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup testID="popup">
                    <Select.Input
                      testID="editor"
                      aria-label="Filter"
                      showSoftInputOnFocus={false}
                    />
                    <Select.List>
                      {options.map((label) => (
                        <Select.Item
                          key={label}
                          ref={label === "Alpha" ? observe.alphaRef : undefined}
                          aria-label={label === "Alpha" ? alphaName : undefined}
                          value={label}
                          testID={label}
                          onClick={label === "Alpha" ? () => observe.activate(label) : undefined}
                        >
                          {label}
                        </Select.Item>
                      ))}
                    </Select.List>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </Select.FilterProvider>
        )}
      </PortalHost>
    </View>
  );
}

type Event = { tag: number; type: string; payload: Record<string, unknown> };
type Frame = {
  focus: number;
  editorText?: string;
  editorName?: string | null;
  editorStateDescription?: string | null;
  editorSelection?: [number, number];
  genericKeys: boolean;
  visibleTags: number[];
  accessibility?: Record<string, { focused: boolean; shown: boolean }>;
  events: Event[];
};
const exchange = process.env.RNBASE_RETAINED_FILTER_EDITOR_EXCHANGE;
const filter = new RegExp(process.env.RNBASE_RETAINED_FILTER_EDITOR_FILTER ?? ".");
const selected = cases.filter(({ id }) => filter.test(id));
const surface = 1;
const find = (id: string) => fabric.find(surface, id);

function write(name: string, value: unknown) {
  const path = join(exchange!, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

function currentProps(node: PopupWindowNode) {
  const handle = node.handle as {
    stateNode: { canonical: { currentProps: Record<string, unknown> } };
  };
  return handle.stateNode.canonical.currentProps;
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
  "$family $group › $title",
  async ({ id, family, query, key, matches, name, group }) => {
    write(id + "-plan", { retainedFilterEditor: true });
    const changes: [string, string][] = [];
    const opens: [boolean, string][] = [];
    const activations: string[] = [];
    const alphaRefs: unknown[] = [];
    const alphaRef = (node: unknown) => {
      alphaRefs.push(node);
    };
    const release: Observation["release"] = { current: undefined };
    const controlled = group === "controlled filter";
    const ignoredRequest = name === "controlled-ignored-open";
    const renameOption = name === "active-option-name";
    const alphaName = renameOption ? "First letter" : undefined;
    async function render(openOverride?: boolean, alphaName?: string) {
      await React.act(async () =>
        fabric.renderer.render(
          <Fixture
            family={family}
            query={query}
            controlled={controlled}
            openOverride={openOverride}
            alphaName={alphaName}
            observe={{
              query: (...change) => changes.push(change),
              open: (...change) => opens.push(change),
              activate: (label) => activations.push(label),
              alphaRef,
              release,
            }}
          />,
          surface,
          null,
          true,
        ),
      );
    }
    await render(ignoredRequest ? false : undefined, alphaName);
    let step = 0;
    let nodes = new Map<number, PopupWindowNode>();
    const trace: { action?: string; key?: string; tag?: number; frame: Frame }[] = [];
    async function packet(action?: string, target?: PopupWindowNode, key?: string) {
      const previous = nodes;
      nodes = new Map();
      const tree = projectPopupWindow(find("surface")!, nodes, [
        "accessibilityLabel",
        "filterTrigger",
        "textInputMode",
        "readOnlyText",
        "comboboxActiveOption",
      ]);
      const commands = takePopupFocusCommands(fabric, ["setTextAndSelection"]);
      const editor = find("editor")?.tag;
      const initialEditorWrite = editor !== undefined && !previous.has(editor);
      const observeTags = options.flatMap((label) => (find(label) ? [find(label)!.tag] : []));
      const prefix = id + "-" + step++;
      write(prefix + "-send", {
        tree,
        commands,
        editor,
        observeTags,
        observeAccessibility: controlled && editor != null ? [editor] : undefined,
        action,
        key,
        target: target?.tag,
      });
      const path = join(exchange!, prefix + "-receive.json");
      const deadline = Date.now() + 60_000;
      while (!existsSync(path) && Date.now() < deadline) {
        await React.act(async () => new Promise((resolve) => setTimeout(resolve, 10)));
      }
      const frame = JSON.parse(readFileSync(path, "utf8")) as Frame;
      trace.push({ action, key, tag: editor, frame });
      await fabric.dispatchBatch(
        frame.events.flatMap(({ tag, type, payload }) => {
          // The projection initializes the Java manager with the committed text. Its
          // initial notification is not a hardware edit delivered to the Fabric input.
          if (initialEditorWrite && tag === editor && type === "topChange") return [];
          const node = nodes.get(tag) ?? previous.get(tag);
          return node ? [{ node, type, payload }] : [];
        }),
      );
      await React.act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 17));
      });
      return frame;
    }
    async function press(key: string) {
      const down = await packet("key-down", undefined, key);
      const up = await packet("key-up", undefined, key);
      return { down, up, settled: await packet() };
    }
    try {
      expect((await packet("focus", find("trigger"))).focus).toBe(find("trigger")!.tag);
      const opened = (await press("ArrowDown")).settled;
      if (controlled) {
        expect(opens).toEqual([[true, "list-navigation"]]);
        if (!ignoredRequest) {
          const input = find("editor")!;
          expect(opened.focus).toBe(input.tag);
          expect(opened.accessibility?.[input.tag]).toMatchObject({ focused: true, shown: true });
          const alpha = find("Alpha")!;
          expect(alpha.props?.nativeID).toEqual(expect.any(String));
          expect(currentProps(input)["aria-activedescendant"]).toBe(alpha.props?.nativeID);
          expect(opened.editorName).toBe("Filter");
          expect(opened.editorStateDescription).toBe(legacyOption ? null : (alphaName ?? "Alpha"));
          if (renameOption) {
            const refCount = alphaRefs.length;
            await render(undefined, "Renamed first letter");
            const renamed = await packet();
            expect(find("Alpha")!.tag).toBe(alpha.tag);
            expect(alphaRefs).toHaveLength(refCount);
            expect(renamed.focus).toBe(input.tag);
            expect(renamed.editorName).toBe("Filter");
            expect(renamed.editorStateDescription).toBe(
              legacyOption ? null : "Renamed first letter",
            );
            const next = (await press("ArrowDown")).settled;
            expect(next.focus).toBe(input.tag);
            expect(currentProps(input)["aria-activedescendant"]).toBe(
              find("Beta")!.props?.nativeID,
            );
            expect(next.editorName).toBe("Filter");
            expect(next.editorStateDescription).toBe(legacyOption ? null : "Beta");
          }
          await render(false);
          await packet();
        }
        expect(find("trigger")!.props?.accessibilityState?.expanded).toBe(false);
        expect((await packet()).visibleTags).toEqual([]);
        await render(true);
        await packet();
        const reopened = await packet();
        const input = find("editor")!;
        expect(find("trigger")!.props?.accessibilityState?.expanded).toBe(true);
        expect(reopened.accessibility?.[input.tag]).toMatchObject({ shown: true });
        expect(reopened.visibleTags).toEqual(options.map((label) => find(label)!.tag));
        expect(currentProps(input)["aria-activedescendant"]).toBeUndefined();
        expect(reopened.editorStateDescription).toBeNull();
        expect(opens).toEqual([[true, "list-navigation"]]);
        expect(activations).toEqual([]);
        expect(changes).toEqual([]);
        return;
      }
      const editor = find("editor")!;
      expect(editor.name).toBe("AndroidTextInput");
      expect(opened.focus).toBe(editor.tag);
      expect(opened.editorText).toBe(query);
      expect(opened.editorStateDescription).toBe(legacyOption ? null : "Alpha");
      expect(opened.visibleTags).toHaveLength(matches);
      const alphaId = find("Alpha")?.props?.nativeID;
      expect(alphaId).toEqual(expect.any(String));
      expect(currentProps(editor)["aria-activedescendant"]).toBe(alphaId);

      const closed = (await press("Escape")).settled;
      expect(find("popup")).toBeDefined();
      expect(closed.focus).toBe(editor.tag);
      expect(closed.editorText).toBe(query);
      expect(closed.editorStateDescription).toBeNull();
      expect(closed.visibleTags).toEqual(opened.visibleTags);
      const activeId = currentProps(find("editor")!)["aria-activedescendant"];
      const beforeEdit = [...changes];

      const { down, up, settled } = await press(key);
      for (const phase of [down, up, settled]) {
        expect(phase.focus).toBe(editor.tag);
        expect(phase.editorText).toBe(query);
        expect(phase.visibleTags).toEqual(closed.visibleTags);
      }
      expect(opens).toEqual([
        [true, "list-navigation"],
        [false, "escape-key"],
      ]);
      expect(activations).toEqual([]);
      expect(changes).toEqual(beforeEdit);
      expect(currentProps(find("editor")!)["aria-activedescendant"]).toBe(activeId);
      expect(find("trigger")!.props?.accessibilityState?.expanded).toBe(false);

      await React.act(async () => release.current?.());
      const released = await packet();
      expect(released.focus).not.toBe(editor.tag);
      expect(released.visibleTags).toEqual([]);
      // Returning focus can cause Select to warm up a new, hidden popup.
      expect(find("editor")?.tag).not.toBe(editor.tag);
      if (key !== "m") return;

      await packet("focus", find("trigger"));
      const reopenedFrame = (await press("ArrowDown")).settled;
      const reopened = find("editor")!;
      expect(reopened.tag).not.toBe(editor.tag);
      expect(reopenedFrame.focus).toBe(reopened.tag);
      expect(reopenedFrame.editorText).toBe("");
      const edited = await press("b");
      expect(edited.settled.focus).toBe(reopened.tag);
      expect(edited.settled.editorText).toBe("b");
      expect(edited.settled.visibleTags).toEqual([find("Beta")!.tag]);
      expect(changes.at(-1)).toEqual(["b", "input-change"]);
      await press("ArrowDown");
      await press("Enter");
      expect(activations).toEqual(["Beta"]);
      expect(opens.map(([open]) => open)).toEqual([true, false, true, false]);
    } finally {
      write(id + "-summary", { trace, opens, changes, activations });
      write(id + "-" + step + "-send", { action: "done" });
    }
  },
);
