import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

const exchange = process.env.RNBASE_POPUP_PRESS_FOCUS_EXCHANGE;
const defaultFlags = process.env.RNBASE_POPUP_PRESS_FOCUS_DEFAULT_FLAGS === "true";
const fabric = createPopupWindowHarness({
  getBoundingClientRect: () => [24, 48, 144, 48],
  viewFocus: !defaultFlags,
  imperativeEvents: !defaultFlags,
});
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Input } = require("@rnbase-ui/react/input") as typeof import("@rnbase-ui/react/input");
const { TextInput, View } = require("react-native") as typeof import("react-native");
const surface = 1;
const find = (id: string) => fabric.find(surface, id);

const title245 = "focuses without a frame delay when a screen reader press opens it";
const title257 = "keeps the frame delay for a real mouse press";
const scenes = [
  { id: "245-accessibility", method: "accessibility", line: 245, title: title245, editor: false },
  { id: "257-mouse", method: "mouse", line: 257, title: title257, editor: false },
  {
    id: "editor-accessibility",
    method: "accessibility",
    line: null,
    title: "focuses the first registered stock editor before the first frame after ACTION_CLICK",
    editor: true,
  },
  {
    id: "editor-mouse",
    method: "mouse",
    line: null,
    title: "keeps the first registered stock editor unfocused until the mouse opening frame",
    editor: true,
  },
] as const;

type NativeEvent = {
  key?: string;
  pointerType?: string;
  button?: number;
  buttons?: number;
  actionName?: string;
  target?: number;
};
type NativeSample = {
  focus: number;
  focusClass: string;
  beforeCommands: number;
  before: number;
  hit: number;
  mouseInput: { buttons: number; pointerId: number; action: string; downTime: number }[];
  accessibilityClick: boolean;
  events: { tag: number; type: string; payload: NativeEvent }[];
  rejectedCommands: unknown[];
};

function write(name: string, data: object) {
  const path = join(exchange!, `${name}.json`);
  writeFileSync(`${path}.tmp`, JSON.stringify(data));
  renameSync(`${path}.tmp`, path);
}

async function read(name: string, timeout: number): Promise<NativeSample> {
  const path = join(exchange!, `${name}.json`);
  const deadline = Date.now() + timeout;
  while (!existsSync(path)) {
    if (Date.now() >= deadline) throw new Error(`Android did not write ${path}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return JSON.parse(readFileSync(path, "utf8"));
}

beforeAll(() => {
  if (exchange) write("scenarios", { ids: scenes.map(({ id }) => id) });
});

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  fabric.dispatchCommand.mockClear();
});

(exchange ? test : test.skip).each(scenes)(
  "$title",
  async (scene) => {
    const { id, method, editor } = scene;
    const observed = jest.fn<void, [kind: string, event: object]>();
    const changed = jest.fn<void, [boolean, { reason: string; event: object }]>();
    const outsideEditor = React.createRef<React.ComponentRef<typeof TextInput>>();
    const insideEditor = React.createRef<React.ComponentRef<typeof Input>>();
    const frames = new Map<number, FrameRequestCallback>();
    let nextId = 0;
    jest.spyOn(globalThis, "requestAnimationFrame").mockImplementation((callback) => {
      frames.set(++nextId, callback);
      return nextId;
    });
    jest.spyOn(globalThis, "cancelAnimationFrame").mockImplementation((handle) => {
      if (handle != null) frames.delete(handle);
    });
    const renderTime = performance.now();
    async function runFrame(number: number) {
      const ready = [...frames.values()];
      frames.clear();
      await React.act(async () => {
        for (const callback of ready) callback(renderTime + number * 16);
      });
    }

    function render() {
      return React.act(async () =>
        fabric.renderer.render(
          <View testID="surface">
            <PortalHost>
              <TextInput ref={outsideEditor} testID="outside-editor" showSoftInputOnFocus={false} />
              <Dialog.Root onOpenChange={changed}>
                <Dialog.Trigger
                  testID="reference"
                  onPointerDown={(event) => observed("pointer-down", event.nativeEvent)}
                  onPointerUp={(event) => observed("pointer-up", event.nativeEvent)}
                  onAccessibilityAction={(event) => observed("accessibility", event.nativeEvent)}
                  onPress={(event) => observed("press", event.nativeEvent)}
                >
                  Open
                </Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Popup testID="floating">
                    {editor && (
                      <Input ref={insideEditor} testID="one" showSoftInputOnFocus={false} />
                    )}
                    <Dialog.Close testID={editor ? "close" : "one"}>Close</Dialog.Close>
                    {!editor && <TextInput testID="inside-editor" showSoftInputOnFocus={false} />}
                  </Dialog.Popup>
                </Dialog.Portal>
              </Dialog.Root>
            </PortalHost>
          </View>,
          surface,
          null,
          true,
        ),
      );
    }

    let packet = 0;
    let mounted = new Map<number, PopupWindowNode>();
    const trace: object[] = [];
    async function step(label: string, action?: string, target?: string) {
      const name = `${id}-${packet++}`;
      const previous = mounted;
      mounted = new Map();
      const tree = projectPopupWindow(find("surface")!, mounted, ["accessibilityActions"]);
      const commands = takePopupFocusCommands(fabric);
      const pendingFrames = frames.size;
      write(`${name}-send`, { tree, commands, action, target: target && find(target)?.tag });
      const sample = await read(`${name}-receive`, packet === 1 ? 150_000 : 40_000);
      await fabric.dispatchBatch(
        sample.events.flatMap(({ tag, type, payload }) => {
          const node = mounted.get(tag) ?? previous.get(tag);
          return node ? [{ node, type, payload }] : [];
        }),
      );
      const focusedEditor = TextInput.State.currentlyFocusedInput();
      const editorFocus =
        focusedEditor === outsideEditor.current && focusedEditor != null
          ? "outside-editor"
          : focusedEditor === insideEditor.current && focusedEditor != null
            ? "one"
            : null;
      const reading = { label, action, commands, pendingFrames, ...sample, editorFocus };
      trace.push(reading);
      return reading;
    }

    try {
      write(`${id}-plan`, { pressFocusReplay: true });
      await render();
      const reference = find("reference")!;
      const outside = find("outside-editor")!;
      const start = await step("outside editor focused", "focus-from-touch", "outside-editor");
      expect(start.focus).toBe(outside.tag);
      expect(start.focusClass).toBe("ReactEditText");
      expect(start.editorFocus).toBe("outside-editor");
      expect(find("floating")).toBeUndefined();

      if (method === "accessibility") {
        const action = await step(
          "framework accessibility activate",
          "accessibility-click",
          "reference",
        );
        expect(action.accessibilityClick).toBe(true);
        expect(action.focus).toBe(outside.tag);
        expect(
          action.events.map(({ tag, type, payload }) => [tag, type, payload.actionName]),
        ).toEqual([[reference.tag, "topAccessibilityAction", "activate"]]);
        expect(observed.mock.calls.map(([kind]) => kind)).toEqual(["accessibility", "press"]);
        expect(changed.mock.calls[0]?.[1].event).toBe(observed.mock.calls[0]?.[1]);
      } else {
        const down = await step("primary mouse down", "mouse-down", "reference");
        expect(down.hit).toBe(reference.tag);
        expect(down.mouseInput).toEqual([
          expect.objectContaining({ action: "ACTION_DOWN", buttons: 1 }),
        ]);
        expect(observed).toHaveBeenCalledWith(
          "pointer-down",
          expect.objectContaining({ pointerType: "mouse", button: 0, buttons: 1 }),
        );
        expect(find("floating")).toBeUndefined();
        const up = await step("primary mouse release", "mouse-up", "reference");
        expect(up.hit).toBe(reference.tag);
        expect(up.mouseInput).toEqual([
          expect.objectContaining({
            action: "ACTION_UP",
            buttons: 0,
            downTime: down.mouseInput[0]?.downTime,
          }),
        ]);
        expect(up.mouseInput[0]?.pointerId).toBe(down.mouseInput[0]?.pointerId);
        expect(observed).toHaveBeenCalledWith(
          "pointer-up",
          expect.objectContaining({ pointerType: "mouse", button: 0, buttons: 0 }),
        );
        expect(observed.mock.calls.some(([kind]) => kind === "accessibility")).toBe(false);
        expect(changed.mock.calls[0]?.[1].event).toBe(
          observed.mock.calls.find(([kind]) => kind === "press")?.[1],
        );
      }
      expect(changed.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
        [true, "trigger-press"],
      ]);
      const popup = find("floating")!;
      const first = find("one")!;
      expect(first.name).toBe(editor ? "AndroidTextInput" : "RCTView");

      const before = await step("opened with the JavaScript frame held");
      await runFrame(1);
      const firstFrame = await step("after the first frame");
      await runFrame(2);
      const secondFrame = await step("after the second frame");
      expect(find("floating")?.tag).toBe(popup.tag);
      expect(find("outside-editor")?.tag).toBe(outside.tag);
      expect(find("one")?.tag).toBe(first.tag);
      expect(
        [before, firstFrame, secondFrame].flatMap(({ rejectedCommands }) => rejectedCommands),
      ).toEqual([]);
      expect(secondFrame.focus).toBe(first.tag);
      const move = (sample: NativeSample) =>
        sample.events.filter(({ type }) => type === "topFocus").map(({ tag }) => tag);
      if (method === "accessibility") {
        expect(before.beforeCommands).toBe(outside.tag);
        expect(before.focus).toBe(first.tag);
        expect(before.editorFocus).toBe(editor ? "one" : null);
        expect(move(before)).toEqual([first.tag]);
        expect(firstFrame.commands).toEqual([]);
        expect(move(firstFrame)).toEqual([]);
      } else {
        expect(before.focus).toBe(reference.tag);
        expect(before.pendingFrames).toBeGreaterThan(0);
        expect(before.editorFocus).toBeNull();
        expect(
          before.commands.some(({ tag, args }) => tag === first.tag || args[0] === first.tag),
        ).toBe(false);
        expect(move(before)).not.toContain(first.tag);
        expect(firstFrame.beforeCommands).toBe(reference.tag);
        expect(firstFrame.focus).toBe(first.tag);
        expect(move(firstFrame)).toEqual([first.tag]);
      }
      expect(secondFrame.focusClass).toBe(editor ? "ReactEditText" : "ReactViewGroup");
      expect(secondFrame.editorFocus).toBe(editor ? "one" : null);
      expect(move(secondFrame)).toEqual([]);
    } finally {
      write(`${id}-${packet}-send`, { action: "done" });
      write(`${id}-summary`, {
        ...scene,
        trace,
        observed: observed.mock.calls,
        opened: changed.mock.calls.map(([open, { reason, event }]) => ({ open, reason, event })),
      });
    }
  },
  260_000,
);
