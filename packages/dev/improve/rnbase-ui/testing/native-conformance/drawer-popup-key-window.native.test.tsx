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

const exchange = process.env.RNBASE_DRAWER_POPUP_KEY_EXCHANGE!;
const genericKeys = process.env.RNBASE_DRAWER_POPUP_GENERIC_KEYS !== "false";
const fabric = createPopupWindowHarness({});
const { View, TextInput } = require("react-native") as typeof import("react-native");
const { Drawer } = require("@rnbase-ui/react/drawer") as typeof import("@rnbase-ui/react/drawer");
const surface = 1;
const scene = "drawer-popup-145";
const find = (id: string) => fabric.find(surface, id)!;

type Reading = {
  focus: number;
  focusIdentity: number;
  beforeInput: number;
  genericKeys: boolean;
  text: string;
  selection: [number, number];
  observed: { tag: number; className: string; focused: boolean };
  inputKey?: { keyCode: number; action: number; unicode: number; source: number };
  events: {
    tag: number;
    type: string;
    payload: { key?: string; text?: string; projectedInitialText?: boolean };
    projectedInitialText?: boolean;
  }[];
};

function write(name: string, value: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read(name: string): Promise<Reading> {
  const path = join(exchange, name + ".json");
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    if (existsSync(path)) return JSON.parse(readFileSync(path, "utf8"));
    await wait(10);
  }
  throw new Error(`Android did not publish ${name}`);
}

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

describe("<Drawer.Popup />", () => {
  it("stops composite navigation keys from escaping the popup", async () => {
    const parentKeys: string[] = [];
    const editorKeys: string[] = [];
    const edits: string[] = [];
    const trace: object[] = [];
    let index = 0;

    async function packet(label: string, action?: string, options: object = {}) {
      const name = `${scene}-${index++}`;
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(find("surface"), nodes);
      const commands = takePopupFocusCommands(fabric);
      const input = find("field").tag;
      write(name + "-send", {
        tree,
        commands,
        action,
        traceInputKey: true,
        coalesceTextChanges: true,
        input,
        observe: input,
        inspect: [input],
        ...options,
      });
      const receipt = await read(name + "-receive");
      await fabric.dispatchBatch(
        receipt.events.flatMap(({ tag, type, payload, projectedInitialText }) => {
          const node = nodes.get(tag);
          return node && !projectedInitialText ? [{ node, type, payload }] : [];
        }),
      );
      const frame = {
        label,
        ...receipt,
        commands,
        parentKeys: parentKeys.slice(),
        editorKeys: editorKeys.slice(),
        edits: edits.slice(),
      };
      trace.push(frame);
      expect(frame.genericKeys).toBe(genericKeys);
      return frame;
    }

    write("scenarios", { ids: [scene] });
    try {
      await React.act(async () =>
        fabric.renderer.render(
          <View
            testID="surface"
            collapsable={false}
            onKeyDown={({ nativeEvent }) => {
              parentKeys.push(nativeEvent.key);
            }}
          >
            <Drawer.Root open modal={false}>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup testID="popup">
                    <TextInput
                      accessibilityLabel="Field"
                      testID="field"
                      nativeID="drawer-popup-editor"
                      showSoftInputOnFocus={false}
                      onChangeText={(text) => {
                        edits.push(text);
                      }}
                      onKeyDown={({ nativeEvent }) => {
                        editorKeys.push(nativeEvent.key);
                      }}
                    />
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.Root>
          </View>,
          surface,
          null,
          true,
        ),
      );
      const input = find("field").tag;
      await packet("mount open nonmodal Drawer");
      const focused = await packet("focus the stock editor", "focus-from-touch", { target: input });
      expect(focused).toMatchObject({
        focus: input,
        observed: { tag: input, className: "ReactEditText", focused: true },
        text: "",
        parentKeys: [],
        editorKeys: [],
      });

      const arrow = await packet("ArrowDown", "key-down", { key: "ArrowDown" });
      expect(arrow).toMatchObject({
        beforeInput: input,
        focus: input,
        focusIdentity: focused.focusIdentity,
        inputKey: { action: 0, keyCode: 20, source: 257 },
        editorKeys: genericKeys ? ["ArrowDown"] : [],
        text: "",
      });
      const arrowRelease = await packet("ArrowDown release", "key-up");
      expect(arrowRelease).toMatchObject({
        inputKey: { action: 1, keyCode: 20 },
        focus: input,
      });
      const letter = await packet("ordinary a", "key-down", { key: "a" });
      expect(letter).toMatchObject({
        beforeInput: input,
        focus: input,
        focusIdentity: focused.focusIdentity,
        inputKey: { action: 0, keyCode: 29, unicode: 97, source: 257 },
        editorKeys: genericKeys ? ["ArrowDown", "a"] : [],
      });
      const release = await packet("ordinary a release", "key-up");
      expect(release).toMatchObject({
        inputKey: { action: 1, keyCode: 29 },
        focus: input,
        focusIdentity: focused.focusIdentity,
        text: "a",
        selection: [1, 1],
        edits: ["a"],
      });
      const inserted = await packet("stock InputConnection inserts b", "text", { text: "b" });
      expect(inserted).toMatchObject({
        focus: input,
        focusIdentity: focused.focusIdentity,
        text: "ab",
        selection: [2, 2],
        edits: ["a", "ab"],
        commands: [],
      });
      expect(find("popup")).toBeDefined();
      for (const [frame, key] of [
        [arrow, "ArrowDown"],
        [letter, "a"],
      ] as const) {
        expect(frame.events.filter(({ type }) => type === "topKeyDown")).toEqual(
          genericKeys
            ? [expect.objectContaining({ tag: input, payload: expect.objectContaining({ key }) })]
            : [],
        );
      }
      expect(arrow.parentKeys).toEqual([]);
      expect(arrowRelease.parentKeys).toEqual([]);
      for (const frame of [letter, release, inserted]) {
        expect(frame.parentKeys).toEqual(genericKeys ? ["a"] : []);
      }
    } finally {
      write(scene + "-trace", trace);
      write(scene + "-" + index + "-send", { action: "done" });
    }
  });
});
