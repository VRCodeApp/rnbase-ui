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

const fabric = createPopupWindowHarness({});
const { View } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { WindowTypeaheadFixture } =
  require("#private-typeahead-fixture") as typeof import("#private-typeahead-fixture");
const exchange = process.env.RNBASE_TYPEAHEAD_EXCHANGE!;
const genericKeys = process.env.RNBASE_TYPEAHEAD_GENERIC_KEYS !== "false";
const surface = 1;
const cases = [
  { id: "160", title: "rapidly focuses list items when they start with the same letter" },
  { id: "235", title: "capslock characters continue to match" },
  { id: "245", title: "does not depend on locale-sensitive lowercasing" },
  { id: "297", title: "matches when focus is within reference" },
  { id: "307", title: "matches when focus is within floating" },
  { id: "323", title: "onTyping is called with typing activity" },
  { id: "outside", title: "outside focus ends the session and receives its own keys" },
  { id: "modifiers", title: "modifier-only keys and Control+T leave the highlight alone" },
  { id: "legacy-editor", title: "generic-off does not read text keys from the native editor" },
] as const;
const filter = new RegExp(process.env.RNBASE_TYPEAHEAD_FILTER ?? ".");
const selected = cases.filter(
  ({ id }) => filter.test(id) && (!genericKeys || id !== "legacy-editor"),
);
const find = (id: string) => fabric.find(surface, id);
const tag = (id: string) => find(id)?.tag;
const inspected = ["editor", "option-0", "option-1", "option-2", "outside"];

type Payload = {
  target?: number;
  key?: string;
  code?: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
};
type Frame = {
  beforeInput: number;
  focus: number;
  focusIdentity?: number;
  text?: string;
  genericKeys: boolean;
  inputKey?: {
    keyCode: number;
    action: number;
    metaState: number;
    capsLock: boolean;
    shift: boolean;
    ctrl: boolean;
    unicode: number;
  };
  nodes: { tag: number; focused: boolean; selected: boolean; viewClass: string }[];
  events: { tag: number; type: string; payload: Payload }[];
};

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

beforeAll(() => write("scenarios", { ids: selected.map(({ id }) => `typeahead-${id}`) }));
beforeEach(() =>
  jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] }),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  jest.useRealTimers();
});

it.each(selected)(
  "$title",
  async ({ id }) => {
    const name = `typeahead-${id}`;
    const trace: unknown[] = [];
    const keys: { phase: string; payload: Payload }[] = [];
    const matches: { index: number; native: Payload; ordinal: number; type: string | undefined }[] =
      [];
    const typing: boolean[] = [];
    const eventOrdinals = new Map<object, number>();
    const editorRef = React.createRef<{ focus(): void }>();
    const viewReference = !genericKeys && id !== "legacy-editor";
    let previous = new Map<number, PopupWindowNode>();
    let step = 0;

    async function packet(label: string, action = "", options: object = {}) {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(find("surface")!, nodes, ["textInputMode", "readOnlyText"]);
      const commands = takePopupFocusCommands(fabric, ["focusReadOnlyInput"]);
      const tags = Object.fromEntries(inspected.map((part) => [part, tag(part)]));
      const prefix = `${name}-${step++}`;
      write(prefix + "-send", {
        tree,
        commands,
        action,
        inspect: Object.values(tags).filter((part) => part != null),
        input: tag("editor"),
        list: tag("floating"),
        traceTypeahead: true,
        ...options,
      });
      const result = await read(prefix + "-receive");
      for (const { tag: target, type, payload } of result.events) {
        const node = nodes.get(target) ?? previous.get(target);
        if (node) await fabric.dispatchNode(node, type, payload);
      }
      previous = nodes;
      trace.push({
        label,
        commands,
        tags,
        result,
        matches: [...matches],
        keys: [...keys],
        typing: [...typing],
      });
      return result;
    }

    async function focus(host: string) {
      const target = tag(host);
      expect(target).toBeDefined();
      if (host === "editor" && !viewReference) {
        expect(editorRef.current).toBeDefined();
        await React.act(async () => editorRef.current!.focus());
        return packet(`focus ${host}`);
      }
      return packet(`focus ${host}`, "focus", { target });
    }

    function expectFocus(frame: Frame, host: string) {
      expect(frame.focus).toBe(tag(host));
      expect(frame.focusIdentity).toBeDefined();
      expect(frame.nodes).toEqual(
        expect.arrayContaining([expect.objectContaining({ tag: tag(host), focused: true })]),
      );
    }

    function expectHighlight(frame: Frame, expected: number | null) {
      expect(
        frame.nodes
          .filter(({ selected: active }) => active)
          .map(({ tag: selectedTag }) => selectedTag),
      ).toEqual(expected == null ? [] : [tag(`option-${expected}`)]);
    }

    async function keyPhase(key: string, phase: "down" | "up", owner: string) {
      const frame = await packet(`${key} ${phase}`, `typeahead-key-${phase}`, { key });
      expect(frame.beforeInput).toBe(tag(owner));
      expectFocus(frame, owner);
      expect(frame.inputKey?.action).toBe(phase === "down" ? 0 : 1);
      return frame;
    }

    async function press(key: string, owner: string) {
      const down = await keyPhase(key, "down", owner);
      const up = await keyPhase(key, "up", owner);
      expect(up.inputKey?.keyCode).toBe(down.inputKey?.keyCode);
      const projected = await packet(`${key} committed`);
      expectFocus(projected, owner);
      return { down, up, projected };
    }

    function expectNativeKey(frame: Frame, owner: string, key: string) {
      expect(frame.events.filter(({ type }) => type === "topKeyDown")).toEqual([
        expect.objectContaining({
          tag: tag(owner),
          payload: expect.objectContaining({ key, target: tag(owner) }),
        }),
      ]);
    }

    function expectMatch(index: number, key: string, owner: string, target: string) {
      const ordinal = keys.length - 1;
      expect(keys[ordinal]).toEqual({
        phase: owner,
        payload: expect.objectContaining({ key, target: tag(target) }),
      });
      expect(matches.at(-1)).toEqual({
        index,
        native: keys[ordinal]!.payload,
        ordinal,
        type: "keydown",
      });
    }

    let restoreLocale: (() => void) | undefined;
    try {
      if (id === "245") {
        const spy = jest.spyOn(String.prototype, "toLocaleLowerCase");
        const lower = spy.getMockImplementation()!;
        spy.mockImplementation(function turkish(this: string) {
          return lower.call(this, "tr");
        });
        restoreLocale = () => spy.mockRestore();
      }
      await React.act(async () =>
        fabric.renderer.render(
          <View testID="surface">
            <PortalHost>
              <WindowTypeaheadFixture
                directReference={["160", "235", "245", "323"].includes(id) && !viewReference}
                viewReference={viewReference}
                labels={id === "245" ? ["Istanbul"] : undefined}
                editorRef={editorRef}
                onKey={(phase, event) => {
                  eventOrdinals.set(event, keys.length);
                  keys.push({ phase, payload: event.nativeEvent });
                }}
                onMatch={(index, event) => {
                  matches.push({
                    index,
                    native: event.nativeEvent,
                    ordinal: eventOrdinals.get(event) ?? -1,
                    type: event.type,
                  });
                }}
                onTyping={(typingNow) => typing.push(typingNow)}
              />
            </PortalHost>
          </View>,
          surface,
          null,
          true,
        ),
      );
      const mounted = await packet("initial mount");
      expect(mounted.genericKeys).toBe(genericKeys);
      expectHighlight(mounted, null);
      const editor = await focus("editor");
      expectFocus(editor, "editor");
      expect(editor.nodes).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            tag: tag("editor"),
            viewClass: viewReference ? "ReactViewGroup" : "ReactEditText",
          }),
        ]),
      );

      if (id === "legacy-editor") {
        const letter = await press("t", "editor");
        expect(letter.down.inputKey?.unicode).toBe("t".charCodeAt(0));
        expect(
          letter.down.events.filter(
            ({ type }) => type === "topKeyDown" || type === "topHardwareKey",
          ),
        ).toEqual([]);
        expectHighlight(letter.projected, null);
        expect(matches).toEqual([]);
        expect(letter.projected.text).toBe("");
        return;
      }

      if (id === "modifiers") {
        const shift = await press("ShiftLeft", "editor");
        expect([shift.down.inputKey?.shift, shift.up.inputKey?.shift]).toEqual([true, false]);
        const ctrl = await keyPhase("ControlLeft", "down", "editor");
        expect(ctrl.inputKey?.ctrl).toBe(true);
        const chord = await press("t", "editor");
        expect(chord.down.inputKey?.ctrl).toBe(true);
        expect((await keyPhase("ControlLeft", "up", "editor")).inputKey?.ctrl).toBe(false);
        expectHighlight(chord.projected, null);
        expect(matches).toEqual([]);
        expect(typing).toEqual([]);
        const letter = await press("t", "editor");
        expectNativeKey(letter.down, "editor", "t");
        expectMatch(1, "t", "reference", "editor");
        return;
      }

      if (id === "235") {
        const toggle = await press("CapsLock", "editor");
        expect(toggle.down.inputKey).toMatchObject({
          keyCode: 115,
          metaState: 0x100000,
          capsLock: true,
          unicode: 0,
          shift: false,
        });
        expect(toggle.up.inputKey?.capsLock).toBe(true);
        if (genericKeys) expectNativeKey(toggle.down, "editor", "Unidentified");
        else expect(toggle.down.events.filter(({ type }) => type === "topKeyDown")).toEqual([]);
        expectHighlight(toggle.projected, null);
        expect(matches).toEqual([]);
        expect(typing).toEqual([]);
      }
      const entered = id === "245" ? "i" : "t";
      const firstKey = id === "235" ? "T" : entered;
      const firstIndex = id === "245" ? 0 : 1;
      const first = await press(entered, "editor");
      expect(first.down.inputKey?.unicode).toBe(firstKey.charCodeAt(0));
      expectNativeKey(first.down, "editor", firstKey);
      expectHighlight(first.projected, firstIndex);
      expectMatch(firstIndex, firstKey, "reference", "editor");
      expect(matches).toHaveLength(1);
      if (!viewReference) expect(first.projected.text).toBe("");

      if (id === "160") {
        for (const index of [2, 1]) {
          const next = await press("t", "editor");
          expectNativeKey(next.down, "editor", "t");
          expectHighlight(next.projected, index);
          expectMatch(index, "t", "reference", "editor");
        }
        expect(matches.map(({ index }) => index)).toEqual([1, 2, 1]);
      } else if (id === "235") {
        await React.act(async () => jest.advanceTimersByTime(750));
        const toggle = await press("CapsLock", "editor");
        expect(toggle.down.inputKey).toMatchObject({
          keyCode: 115,
          metaState: 0,
          capsLock: false,
          unicode: 0,
          shift: false,
        });
        expect(toggle.up.inputKey?.capsLock).toBe(false);
        expectHighlight(toggle.projected, 1);
        expect(matches).toHaveLength(1);
        const lower = await press("t", "editor");
        expect(lower.down.inputKey).toMatchObject({ capsLock: false, unicode: 116 });
        expectNativeKey(lower.down, "editor", "t");
        expectHighlight(lower.projected, 2);
        expectMatch(2, "t", "reference", "editor");
      } else if (id === "307") {
        const focused = await focus("option-1");
        expectFocus(focused, "option-1");
        expectHighlight(focused, 1);
        await React.act(async () => jest.advanceTimersByTime(17));
        await packet("focus frame");
        const typingAfterFocus = [...typing];
        const floating = await press("h", "option-1");
        expectNativeKey(floating.down, "option-1", "h");
        expectHighlight(floating.projected, 2);
        expectMatch(2, "h", "floating", "option-1");
        expect(typingAfterFocus).toEqual([true]);
        expect(matches.map(({ index }) => index)).toEqual([1, 2]);
      } else if (id === "323") {
        expect(typing).toEqual([true]);
        await React.act(async () => jest.advanceTimersByTime(750));
        const idle = await packet("typing timeout");
        expectFocus(idle, "editor");
        expectHighlight(idle, 1);
        expect(typing).toEqual([true, false]);
      } else if (id === "outside") {
        expectFocus(await focus("outside"), "outside");
        await React.act(async () => jest.advanceTimersByTime(17));
        await packet("outside focus frame");
        expect(typing).toEqual([true, false]);
        const outside = await press("t", "outside");
        if (genericKeys) {
          expectNativeKey(outside.down, "outside", "t");
          expect(keys.at(-1)?.phase).toBe("outside");
        } else expect(outside.down.events.filter(({ type }) => type === "topKeyDown")).toEqual([]);
        expectHighlight(outside.projected, 1);
        expect(matches).toHaveLength(1);
        expect(typing).toEqual([true, false]);
        expectFocus(await focus("option-1"), "option-1");
        const floating = await press("h", "option-1");
        expectNativeKey(floating.down, "option-1", "h");
        expectHighlight(floating.projected, 1);
        expect(matches).toHaveLength(1);
      }
    } finally {
      restoreLocale?.();
      write(`${name}-${step}-send`, { action: "done" });
      write(`${name}-observations`, trace);
    }
  },
  165_000,
);
