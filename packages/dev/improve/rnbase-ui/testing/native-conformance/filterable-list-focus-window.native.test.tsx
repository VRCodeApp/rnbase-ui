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

const fabric = createPopupWindowHarness({ getBoundingClientRect: () => [24, 48, 144, 48] });
const { Text, View } = require("react-native") as typeof import("react-native");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const originals = [
  [289, "returns focus to the input when a press focuses the list"],
  [303, "returns focus to the input when a touch press focuses the list after the touch ends"],
  [323, "keeps focus on the list when a screen reader moves it there from the input"],
  [335, "leaves focus on the list when the input did not have it"],
] as const;
const families = ["Menu", "Select", "Scrollable Menu"] as const;
const originalsByFamily = families.flatMap((family) => {
  const name = family === "Scrollable Menu" ? "Menu" : family;
  return originals.map(([line, title]) => ({
    id: `${family.replace(" ", "-").toLowerCase()}-${line}`,
    family,
    line,
    title: `src/${name.toLowerCase()}/filter-root/${name}FilterRoot.test.tsx › <${name}.FilterProvider><${name}.Root/></${name}.FilterProvider> › filterable popup conformance › list focus › ${title}`,
  }));
});
const cases = [
  ...originalsByFamily,
  { id: "menu-expired", family: "Menu", line: null, title: "permits later unrelated list focus" },
  ...(["Select", "Scrollable Menu"] as const).map((family) => ({
    id: family === "Select" ? "select-scroll-request" : "menu-scroll-request",
    family,
    line: null,
    title: "reports the stock ScrollView request's default descendant focus",
  })),
] as const;
type Scenario = (typeof cases)[number];

function Fixture({ family }: { family: Scenario["family"] }) {
  const entries = ["Alpha", "Beta", "Gamma"];
  const label = <Text>Letters</Text>;
  return (
    <View testID="surface">
      <PortalHost>
        {family === "Select" ? (
          <Select.FilterProvider>
            <Select.Root>
              <Select.Label>{label}</Select.Label>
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
            <Menu.Root>
              <Menu.Trigger testID="trigger">{label}</Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup testID="popup">
                    <Menu.Input testID="editor" aria-label="Filter" showSoftInputOnFocus={false} />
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

type NativeEvent = {
  tag: number;
  type: string;
  payload: { pointerType?: string };
};
type Frame = {
  focus: number;
  before: number;
  hit: number;
  touchMode: boolean;
  focusAccepted: boolean;
  targetClass?: string;
  targetFocusable?: boolean;
  events: NativeEvent[];
};

const exchange = process.env.RNBASE_FILTER_LIST_FOCUS_EXCHANGE;
const filter = new RegExp(process.env.RNBASE_FILTER_LIST_FOCUS_FILTER ?? ".");
const selected = cases.filter(({ id }) => filter.test(id));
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
    write(id + "-plan", { filterListReplay: true });
    await React.act(async () =>
      fabric.renderer.render(<Fixture family={family} />, surface, null, true),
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
        events: events.map(({ tag, type, payload }) => ({
          target: name(tag),
          type,
          pointerType: payload.pointerType,
        })),
      };
    }
    async function packet(action?: string, targetId?: string) {
      const prefix = id + "-" + index++;
      const previous = nodes;
      nodes = new Map();
      const tree = projectPopupWindow(find("surface")!, nodes);
      const commands = takePopupFocusCommands(fabric);
      const target = targetId ? find(targetId) : undefined;
      if (targetId) expect(target).toBeDefined();
      write(prefix + "-send", { tree, commands, action, target: target?.tag });
      const file = join(exchange!, prefix + "-receive.json");
      const deadline = Date.now() + 60_000;
      while (!existsSync(file) && Date.now() < deadline) await wait(10);
      const frame = JSON.parse(readFileSync(file, "utf8")) as Frame;
      const name = (tag: number) =>
        nodes.get(tag)?.props?.testID ?? previous.get(tag)?.props?.testID ?? tag;
      const entry = describeFrame(frame, commands, name, action, targetId);
      trace.push(entry);
      await fabric.dispatchBatch(
        frame.events.flatMap(({ tag, type, payload }) => {
          const node = nodes.get(tag) ?? previous.get(tag);
          return node ? [{ node, type, payload }] : [];
        }),
      );
      await wait(25);
      return entry;
    }

    const pointer = line === 289 ? "mouse" : line === 303 || id === "menu-expired" ? "touch" : null;
    const opening = line === 335 ? "touch" : "mouse";
    const rawScrollRequest = id.endsWith("-scroll-request");
    try {
      await packet();
      await packet(`${opening}-down`, "trigger");
      await packet(`${opening}-up`, "trigger");
      const opened = await packet();
      const down = pointer ? await packet(`${pointer}-down`, "label") : null;
      const pressed = pointer === "mouse" ? await packet("focus-list", "list") : null;
      const restored = pressed ? await packet() : null;
      const release = pointer ? await packet(`${pointer}-up`, "label") : null;
      if (pointer === "touch") await packet("delay");
      if (id === "menu-expired") await wait(180);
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
      write(id + "-summary", { title, family, line, trace });
    }
  },
);
