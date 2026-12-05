import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";
import type { Host, OnChange } from "#popup-focus-dismiss-fixture";

const stock = process.env.RNBASE_POPUP_REFERENCE_FOCUS_OUT_DEFAULT_FLAGS !== "false";
const fabric = createPopupWindowHarness({ viewFocus: !stock, imperativeEvents: !stock });
const { View } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { FloatingFocusManager, useFloatingRootStore } =
  require("#floating-focus-replay-fixture") as typeof import("#floating-focus-replay-fixture");

const scenarios = [
  {
    id: "open",
    title: "focus leaving the reference closes the floating element while it is open",
  },
  {
    id: "already-closed",
    title:
      "focus leaving the reference does not close again a floating element that already closed",
  },
  { id: "inside-first", title: "observes popup focus before the reference leaves" },
  { id: "veto", title: "keeps the popup open when the reference focus-out is canceled" },
] as const;
type Scene = (typeof scenarios)[number]["id"];

function KeptMounted({
  id,
  change,
  focused,
}: {
  id: Scene;
  change: OnChange;
  focused: (id: string, event: object) => void;
}) {
  const [open, setOpen] = React.useState(true);
  const store = useFloatingRootStore({
    open,
    onOpenChange(next, details) {
      if (id === "veto") details.cancel();
      change(next, details);
      if (!details.isCanceled) setOpen(next);
    },
  });
  // These are the same root store fields written by the upstream test's ref setters.
  const popup = React.useCallback(
    (node: Host | null) => store.update({ positionerElement: node }),
    [store],
  );
  const reference = React.useCallback(
    (node: Host | null) => store.update({ anchorElement: node }),
    [store],
  );
  return (
    <>
      <FloatingFocusManager store={store} modal={false} initialFocus={false} closeOnFocusOut>
        <View ref={popup} testID="floating" nativeID={String(open)} collapsable={false}>
          {id === "inside-first" && (
            <View
              testID="inside"
              focusable
              onFocus={({ nativeEvent }) => focused("inside", nativeEvent)}
            />
          )}
        </View>
      </FloatingFocusManager>
      <View testID="close" focusable onClick={() => setOpen(false)} />
      <View
        ref={reference}
        testID="reference"
        focusable
        onFocus={({ nativeEvent }) => focused("reference", nativeEvent)}
      />
      <View testID="last" focusable onFocus={({ nativeEvent }) => focused("last", nativeEvent)} />
    </>
  );
}

type NativeEvent = { tag: number; type: string; payload: { target?: number; key?: string } };
type NativePacket = {
  before: number;
  focus: number;
  focusClass: string;
  genericKeys: boolean;
  windowFocused: boolean;
  touchMode: boolean;
  visibleTags: number[];
  focusTimeline: [phase: string, from: number, to: number][];
  events: NativeEvent[];
  rejectedCommands: unknown[];
};

const exchange = process.env.RNBASE_POPUP_REFERENCE_FOCUS_OUT_EXCHANGE;
const surface = 1;
const find = (id: string) => fabric.find(surface, id)!;

function write(name: string, value: unknown) {
  const file = join(exchange!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

async function read(name: string): Promise<NativePacket> {
  const file = join(exchange!, name + ".json");
  const deadline = Date.now() + 60_000;
  while (!existsSync(file) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return JSON.parse(readFileSync(file, "utf8"));
}

beforeAll(() => {
  if (exchange) write("scenarios", { ids: scenarios.map(({ id }) => id) });
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

describe("FloatingFocusManager › prop: closeOnFocusOut", () => {
  (exchange ? test : test.skip).each(scenarios)(
    "$title",
    async ({ id }) => {
      const changed = jest.fn<ReturnType<OnChange>, Parameters<OnChange>>();
      const delivered: { id: string; event: object }[] = [];
      const focusCommands: ReturnType<typeof takePopupFocusCommands> = [];
      const trace: unknown[] = [];
      let index = 0;
      let tabEvent: object | undefined;

      async function packet(action?: string, target?: string, key?: string) {
        const name = id + "-" + index++;
        const nodes = new Map<number, PopupWindowNode>();
        const tree = projectPopupWindow(find("surface"), nodes);
        const commands = takePopupFocusCommands(fabric);
        focusCommands.push(...commands);
        write(name + "-send", {
          tree,
          action,
          key,
          target: target && find(target).tag,
          commands,
          observeTags: [find("floating").tag],
        });
        const result = await read(name + "-receive");
        await fabric.dispatchBatch(
          result.events.flatMap(({ tag, type, payload }) => {
            const node = nodes.get(tag);
            return node ? [{ node, type, payload }] : [];
          }),
        );
        trace.push({
          action: action ?? "commit",
          result,
          commands,
          open: find("floating").props?.nativeID === "true",
          delivered: delivered.map(({ id: host }) => host),
          changes: changed.mock.calls.map(([open, details]) => ({
            open,
            reason: details.reason,
            canceled: details.isCanceled,
            destinationEvent: details.event === tabEvent && tabEvent !== undefined,
          })),
        });
        expect(result.rejectedCommands).toEqual([]);
        return result;
      }

      write(id + "-plan", {
        tracePopupFocus: true,
        navigationReplay: true,
      });
      try {
        await React.act(async () =>
          fabric.renderer.render(
            <View testID="surface" collapsable={false}>
              <PortalHost>
                <KeptMounted
                  id={id}
                  change={changed}
                  focused={(host, event) => {
                    delivered.push({ id: host, event });
                    if (host === "last") tabEvent = event;
                  }}
                />
              </PortalHost>
            </View>,
            surface,
            null,
            true,
          ),
        );
        const popup = find("floating").tag;
        const reference = find("reference").tag;
        const last = find("last").tag;
        expect(find("floating").props?.nativeID).toBe("true");
        if (id === "already-closed") {
          await packet("view-click", "close");
          expect(find("floating").props?.nativeID).toBe("false");
          const closed = await packet();
          if (!stock) expect(closed.focus).toBe(reference);
        } else if (id === "inside-first") {
          expect((await packet("focus-from-touch", "inside")).focus).toBe(find("inside").tag);
        }

        const from = await packet("focus-from-touch", "reference");
        expect(from.focus).toBe(reference);
        expect(delivered.map(({ id: host }) => host)).toEqual(
          id === "inside-first" ? ["inside", "reference"] : ["reference"],
        );
        expect(changed).toHaveBeenCalledTimes(0);
        expect(find("floating").props?.nativeID).toBe(String(id !== "already-closed"));

        const down = await packet("key-down", undefined, "Tab");
        const changesAtDestination = changed.mock.calls.slice();
        const eventAtDestination = tabEvent;
        const up = await packet("key-up");
        const settled = await packet();
        expect(down).toMatchObject({
          before: reference,
          focus: last,
          focusClass: "ReactViewGroup",
          genericKeys: !stock,
          windowFocused: true,
          touchMode: false,
        });
        expect(down.focusTimeline).toContainEqual(["action", reference, last]);
        expect(down.events).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ tag: reference, type: "topBlur" }),
            expect.objectContaining({ tag: last, type: "topFocus" }),
          ]),
        );
        expect(down.events.some(({ type }) => type === "topKeyDown")).toBe(!stock);
        expect(delivered.map(({ id: host }) => host)).toEqual(
          id === "inside-first" ? ["inside", "reference", "last"] : ["reference", "last"],
        );
        expect(focusCommands).toEqual(
          id === "already-closed" && !stock ? [{ tag: reference, name: "focus", args: [] }] : [],
        );
        expect(eventAtDestination).toBeDefined();
        expect(changesAtDestination).toHaveLength(id === "already-closed" ? 0 : 1);
        if (id !== "already-closed") {
          const [open, details] = changesAtDestination[0]!;
          expect([open, details.reason, details.isCanceled]).toEqual([
            false,
            "focus-out",
            id === "veto",
          ]);
          expect(details.event).toBe(eventAtDestination);
        }

        expect(up.focus).toBe(last);
        expect(settled.focus).toBe(last);
        expect(settled.visibleTags).toContain(popup);
        expect(find("floating").tag).toBe(popup);
        expect(find("floating").props?.nativeID).toBe(String(id === "veto"));
        expect(changed).toHaveBeenCalledTimes(changesAtDestination.length);
        expect(takePopupFocusCommands(fabric)).toEqual([]);
      } finally {
        write(id + "-trace", trace);
        write(id + "-" + index + "-send", { action: "done" });
      }
    },
    240_000,
  );
});
