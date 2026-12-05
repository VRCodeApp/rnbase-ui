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

jest.setTimeout(360_000);

const fabric = createPopupWindowHarness({ getBoundingClientRect: () => [0, 0, 120, 48] });
const { TextInput, View } = require("react-native") as typeof import("react-native");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { Tooltip } =
  require("@rnbase-ui/react/tooltip") as typeof import("@rnbase-ui/react/tooltip");
const { PreviewCard } =
  require("@rnbase-ui/react/preview-card") as typeof import("@rnbase-ui/react/preview-card");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const exchange = process.env.RNBASE_HOVER_POPUP_DISMISS_FOCUS_EXCHANGE!;
const genericKeys = process.env.RNBASE_HOVER_POPUP_DISMISS_GENERIC_KEYS === "true";
const filter = new RegExp(process.env.RNBASE_HOVER_POPUP_DISMISS_FOCUS_FILTER ?? ".");
const cases = (["tooltip", "preview-card"] as const)
  .flatMap((family) =>
    ["accepted", "veto"].map((mode) => ({
      id: family + "-" + mode,
      family,
      veto: mode === "veto",
    })),
  )
  .filter(({ id }) => filter.test(id));
const surface = 1;
const find = (id: string) => fabric.find(surface, id);

type Frame = {
  focus: number;
  focusIdentity: number;
  windowFocused: boolean;
  genericKeys: boolean;
  popupIdentity: number;
  popupAttached: boolean;
  popupShown: boolean;
  editor: { tag?: number; identity?: number; focused?: boolean };
  inputAction: { downTime?: number; device?: number };
  events: { tag: number; type: string; payload: Record<string, unknown> }[];
};

function write(name: string, value: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}
async function waitForPacket(name: string, timeout = 100_000) {
  const path = join(exchange, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(path) && Date.now() < deadline) await wait(10);
  if (!existsSync(path)) throw new Error(`The Window replay did not write ${name}`);
  return path;
}

beforeAll(() => write("ime-scenarios", { ids: cases.map(({ id }) => id), waitForWindow: true }));
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  jest.useRealTimers();
});

it.each(cases)(
  "$id holds the dismissal through popup focus return",
  async ({ id, family, veto }) => {
    jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] });
    const Popup = family === "tooltip" ? Tooltip : PreviewCard;
    const link = family === "preview-card" ? { href: "#" } : {};
    const triggerA = React.createRef<React.ComponentRef<typeof Tooltip.Trigger>>();
    const triggerB = React.createRef<React.ComponentRef<typeof Tooltip.Trigger>>();
    const requests: { open: boolean; reason: string; trigger: string | null; canceled: boolean }[] =
      [];
    const trace: { label: string; frame: Frame; popup?: number; requests: typeof requests }[] = [];
    let index = 0;
    let popup: number | undefined;

    function changed(
      open: boolean,
      details: { reason: string; trigger?: unknown; cancel(): void },
    ) {
      const canceled = veto && !open && requests.length === 0;
      if (canceled) details.cancel();
      const trigger =
        details.trigger === triggerA.current
          ? "a"
          : details.trigger === triggerB.current
            ? "b"
            : null;
      requests.push({ open, reason: details.reason, trigger, canceled });
    }

    async function packet(label: string, action = "settle", fields: object = {}) {
      const prefix = id + "-" + index++;
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(find("surface")!, nodes);
      const commands = takePopupFocusCommands(fabric);
      write(prefix + "-send", {
        tree,
        commands,
        action,
        popup,
        editor: find("editor")?.tag,
        ...fields,
      });
      const frame = JSON.parse(
        readFileSync(await waitForPacket(prefix + "-receive"), "utf8"),
      ) as Frame;
      await fabric.dispatchBatch(
        frame.events.flatMap(({ tag, type, payload }) => {
          const node = nodes.get(tag);
          return node ? [{ node, type, payload }] : [];
        }),
      );
      trace.push({ label, frame, popup: find("popup")?.tag, requests: [...requests] });
      expect(frame.windowFocused).toBe(true);
      expect(frame.genericKeys).toBe(genericKeys);
      return frame;
    }

    async function press(label: string, fields: { tab?: boolean; shift?: boolean } = {}) {
      const down = await packet(label + " down", "down", fields);
      const up = await packet(label + " up", "up", fields);
      expect(up.inputAction).toEqual(down.inputAction);
      return { down, up };
    }

    try {
      await waitForPacket(id + "-ready", 250_000);
      await React.act(async () =>
        fabric.renderer.render(
          <View testID="surface">
            <PortalHost>
              <Popup.Root defaultOpen defaultTriggerId="a" onOpenChange={changed}>
                <Popup.Trigger {...link} delay={0} id="a" testID="trigger-a" ref={triggerA}>
                  A
                </Popup.Trigger>
                <Button testID="outside">Outside</Button>
                <Popup.Trigger {...link} delay={0} id="b" testID="trigger-b" ref={triggerB}>
                  B
                </Popup.Trigger>
                <Popup.Portal>
                  <Popup.Positioner>
                    <Popup.Popup testID="popup">
                      <TextInput
                        testID="editor"
                        defaultValue="original"
                        showSoftInputOnFocus={false}
                      />
                    </Popup.Popup>
                  </Popup.Positioner>
                </Popup.Portal>
              </Popup.Root>
            </PortalHost>
          </View>,
          surface,
          null,
          true,
        ),
      );
      const originalPopup = find("popup")!.tag;
      const originalEditor = find("editor")!.tag;
      const a = find("trigger-a")!.tag;
      const b = find("trigger-b")!.tag;
      const outside = find("outside")!.tag;
      popup = originalPopup;
      const focused = await packet("focus popup editor", "focus");
      expect(focused.focus).toBe(originalEditor);
      expect(focused.editor).toMatchObject({ tag: originalEditor, focused: true });
      expect(focused.popupShown).toBe(true);
      expect(focused.popupIdentity).toBeGreaterThan(0);
      expect(focused.focusIdentity).toBeGreaterThan(0);
      expect(requests).toEqual([]);

      const close = { open: false, reason: "escape-key", trigger: "a", canceled: false };
      const accepted = veto ? [{ ...close, canceled: true }, close] : [close];
      if (veto) {
        const key = await press("vetoed Escape");
        expect(key.down.focus).toBe(originalEditor);
        const kept = await packet("after veto");
        expect(kept).toMatchObject({
          popupShown: true,
          popupIdentity: focused.popupIdentity,
          focus: originalEditor,
          focusIdentity: focused.focusIdentity,
        });
        expect(find("popup")?.tag).toBe(originalPopup);
        expect(requests).toEqual(accepted.slice(0, 1));
      }

      const key = await press("accepted Escape");
      expect(key.down.focus).toBe(originalEditor);
      expect(
        key.up.events.filter(
          ({ type, payload }) => type === "topHardwareKey" && payload.key === "Escape",
        ),
      ).toEqual([
        expect.objectContaining({
          payload: expect.objectContaining({ focusedTag: originalEditor }),
        }),
      ]);
      expect(requests).toEqual(accepted);

      await React.act(async () => jest.advanceTimersByTimeAsync(50));
      const returned = await packet("after popup removal");
      expect(returned.focus).toBe(a);
      expect(returned.events).toContainEqual(expect.objectContaining({ tag: a, type: "topFocus" }));
      expect(returned.popupAttached).toBe(false);
      expect(returned.popupShown).toBe(false);
      await React.act(async () => jest.advanceTimersByTimeAsync(50));
      const afterReturn = await packet("after focus settles");
      expect(afterReturn.focus).toBe(a);
      expect(afterReturn.focusIdentity).toBe(returned.focusIdentity);
      expect(requests).toEqual(accepted);
      expect(find("popup")).toBeUndefined();

      expect((await packet("focus outside", "focus-host", { target: outside })).focus).toBe(
        outside,
      );
      const next = veto ? b : a;
      const tab = await press("new focus entry", { tab: true, shift: !veto });
      expect(tab.up.focus).toBe(next);
      await React.act(async () => jest.advanceTimersByTimeAsync(50));
      expect(requests).toEqual([
        ...accepted,
        { open: true, reason: "trigger-focus", trigger: veto ? "b" : "a", canceled: false },
      ]);
      popup = find("popup")!.tag;
      expect(popup).not.toBe(originalPopup);
      expect(find("editor")!.tag).not.toBe(originalEditor);
      const opened = await packet("next popup");
      expect(opened.focus).toBe(next);
      expect(opened.popupShown).toBe(true);
      expect(opened.popupIdentity).not.toBe(focused.popupIdentity);
    } finally {
      write(id + "-" + index + "-send", { action: "done" });
      write(id + "-summary", { requests, trace });
    }
  },
);
