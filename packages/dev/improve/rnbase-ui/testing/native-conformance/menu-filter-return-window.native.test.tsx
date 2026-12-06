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

const fabric = createPopupWindowHarness({ viewFocus: false, imperativeEvents: false });
const { TextInput, View } = require("react-native") as typeof import("react-native");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { returnCases } = require("#menu-filter-tail-catalog") as {
  returnCases: { id: string; kind: string; open?: string; close: string }[];
};
const exchange = process.env.RNBASE_MENU_FILTER_RETURN_EXCHANGE!;
const generic = process.env.RNBASE_MENU_FILTER_RETURN_GENERIC_KEYS === "true";
const find = (id: string) => fabric.find(1, id);
const tag = (id: string) => find(id)?.tag;
type Frame = {
  focus: number;
  focusIdentity?: number;
  genericKeys: boolean;
  text?: string;
  editorConnection?: { accepted: boolean };
  visible: number[];
  inputKey?: { keyCode: number; action: number; shift: boolean; source: number };
  events: {
    tag: number;
    type: string;
    payload: Record<string, unknown>;
    projectedInitialText?: boolean;
  }[];
};

function write(name: string, value: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read(name: string): Promise<Frame> {
  const path = join(exchange, name + ".json");
  const deadline = Date.now() + 120_000;
  while (!existsSync(path) && Date.now() < deadline) await wait(10);
  return JSON.parse(readFileSync(path, "utf8"));
}

beforeAll(() =>
  write("scenarios", { ids: returnCases.map(({ id }) => id), imperativeFocus: false }),
);
beforeEach(() =>
  jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] }),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(1));
  fabric.reset();
  jest.useRealTimers();
});

test.each(returnCases)(
  "$id",
  async ({ id, kind, open, close }) => {
    const Wrapper = kind === "filtered" ? Menu.FilterProvider : React.Fragment;
    const rootChanges: [boolean, string][] = [];
    const callerKeys: string[] = [];
    const childChanges: [boolean, string][] = [];
    const trace: unknown[] = [];
    const parts = ["trigger", "parent", "child", "more", "action", "rename", "next"];
    const observed = new Map<string, number>();
    let previous = new Map<number, PopupWindowNode>();
    let index = 0;

    async function packet(
      action = "",
      fields: { key?: string; keyModifiers?: number; text?: string } = {},
    ) {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(find("surface")!, nodes);
      for (const part of parts) {
        const target = tag(part);
        if (target != null) observed.set(part, target);
      }
      const commands = takePopupFocusCommands(fabric, ["setTextAndSelection"]);
      const prefix = id + "-" + index++;
      write(prefix + "-send", {
        tree,
        commands,
        action,
        ...fields,
        input:
          kind === "forward" && action === "text" ? tag("next") : (tag("child") ?? tag("parent")),
        freshKeyClock: true,
        traceInputKey: true,
        traceFocusIdentity: true,
        probeInputConnection: true,
        coalesceTextChanges: true,
        observeVisible: [...observed.values()],
      });
      const frame = await read(prefix + "-receive");
      await fabric.dispatchBatch(
        frame.events.flatMap(({ tag: target, type, payload, projectedInitialText }) => {
          const node = nodes.get(target) ?? previous.get(target);
          return node && !projectedInitialText ? [{ node, type, payload }] : [];
        }),
      );
      previous = nodes;
      await React.act(async () => jest.advanceTimersByTime(17));
      trace.push({
        action,
        fields,
        commands,
        frame,
        tags: Object.fromEntries(observed),
        rootChanges: [...rootChanges],
        childChanges: [...childChanges],
        callerKeys: [...callerKeys],
      });
      return frame;
    }

    async function settle() {
      await packet();
      await packet();
      return packet();
    }
    const keyCodes: Record<string, number> = {
      ArrowDown: 20,
      ArrowRight: 22,
      ArrowLeft: 21,
      Tab: 61,
      Enter: 66,
      Escape: 111,
    };
    async function press(chord: string) {
      const shift = chord === "Shift+Tab";
      const key = shift ? "Tab" : chord;
      const down = await packet("key-down", { key, keyModifiers: shift ? 1 : 0 });
      const up = await packet("key-up");
      if (kind === "veto" || kind === "key-veto") {
        expect(down.focus).toBe(tag("parent"));
        expect(up.focus).toBe(tag("parent"));
      }
      expect(down.inputKey).toMatchObject({
        keyCode: keyCodes[key],
        shift,
        source: 257,
        action: 0,
      });
      expect(up.inputKey).toMatchObject({ keyCode: keyCodes[key], shift, source: 257, action: 1 });
      return settle();
    }

    try {
      await React.act(async () =>
        fabric.renderer.render(
          <View testID="surface">
            <PortalHost>
              <Menu.FilterProvider>
                <Menu.Root
                  defaultOpen
                  onOpenChange={(next, details) => {
                    rootChanges.push([next, details.reason]);
                    if (!next && kind === "veto") details.cancel();
                  }}
                >
                  <Menu.Trigger testID="trigger">Actions</Menu.Trigger>
                  <Menu.Portal>
                    <Menu.Positioner>
                      <Menu.Popup>
                        <Menu.Input
                          testID="parent"
                          aria-label="Filter actions"
                          onKeyDown={(event) => {
                            callerKeys.push(event.nativeEvent.key);
                            if (kind === "key-veto" && event.nativeEvent.key === "Tab")
                              event.preventBaseUIHandler();
                          }}
                          showSoftInputOnFocus={false}
                        />
                        {kind === "forward" && (
                          <TextInput testID="next" showSoftInputOnFocus={false} />
                        )}
                        <Menu.List>
                          {open && (
                            <Wrapper>
                              <Menu.SubmenuRoot
                                onOpenChange={(next, details) =>
                                  childChanges.push([next, details.reason])
                                }
                              >
                                <Menu.SubmenuTrigger testID="more" openOnHover={false}>
                                  More
                                </Menu.SubmenuTrigger>
                                <Menu.Portal>
                                  <Menu.Positioner>
                                    <Menu.Popup>
                                      {kind === "filtered" ? (
                                        <>
                                          <Menu.Input
                                            testID="child"
                                            aria-label="Filter child actions"
                                            showSoftInputOnFocus={false}
                                          />
                                          <Menu.List>
                                            <Menu.Item testID="action">Child action</Menu.Item>
                                          </Menu.List>
                                        </>
                                      ) : (
                                        <Menu.Item testID="action">Child action</Menu.Item>
                                      )}
                                    </Menu.Popup>
                                  </Menu.Positioner>
                                </Menu.Portal>
                              </Menu.SubmenuRoot>
                            </Wrapper>
                          )}
                          <Menu.Item testID="rename">Rename</Menu.Item>
                        </Menu.List>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.Root>
              </Menu.FilterProvider>
            </PortalHost>
          </View>,
          1,
          null,
          true,
        ),
      );
      const mounted = await settle();
      const parent = tag("parent")!;
      const trigger = tag("trigger")!;
      expect(mounted).toMatchObject({
        genericKeys: generic,
        focus: parent,
        editorConnection: { accepted: true },
      });
      expect(mounted.focusIdentity).toEqual(expect.any(Number));
      if (open) {
        await press("ArrowDown");
        const opened = await press(open);
        const child = tag(kind === "filtered" ? "child" : "action");
        expect(child).toEqual(expect.any(Number));
        expect(opened.focus).toBe(child);
        expect(opened.visible).toContain(tag("action"));
        if (kind === "filtered") expect(opened.editorConnection?.accepted).toBe(true);
      }
      const closed = await press(close);
      if (kind === "forward") {
        expect(closed.focus).toBe(tag("next"));
        const next = await packet("text", { text: "x" });
        expect(next).toMatchObject({
          focus: tag("next"),
          text: "x",
          editorConnection: { accepted: true },
        });
        expect(rootChanges).toEqual([]);
        return;
      }
      if (kind === "root") {
        expect(rootChanges).toEqual([[false, "focus-out"]]);
        expect(closed.visible).not.toContain(parent);
        expect(closed.focus).toBe(trigger);
        return;
      }
      if (open) {
        expect(closed.visible).not.toContain(observed.get("action"));
        expect(tag("action")).toBeUndefined();
      } else {
        expect(rootChanges).toEqual(kind === "veto" ? [[false, "focus-out"]] : []);
        expect(callerKeys).toEqual(["Tab"]);
        expect(find("trigger")?.props?.accessibilityState?.expanded).toBe(true);
      }
      expect(closed).toMatchObject({
        focus: parent,
        focusIdentity: mounted.focusIdentity,
        editorConnection: { accepted: true },
      });
      const text = open ? "ren" : "r";
      for (const character of text) await packet("text", { text: character });
      const edited = await settle();
      expect(edited.text).toBe(text);
      expect(find("parent")?.props?.text).toBe(text);
      expect(edited.visible).toContain(tag("rename"));
    } finally {
      write(id + "-" + index + "-send", { action: "done" });
      write(id + "-trace", trace);
    }
  },
  300_000,
);
