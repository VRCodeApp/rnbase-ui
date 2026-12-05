import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

const fabric = createPopupWindowHarness({
  getBoundingClientRect: () => [24, 48, 144, 48],
  viewFocus: false,
  imperativeEvents: false,
});
const { View } = require("react-native") as typeof import("react-native");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { Input } = require("@rnbase-ui/react/input") as typeof import("@rnbase-ui/react/input");
const { Popover } =
  require("@rnbase-ui/react/popover") as typeof import("@rnbase-ui/react/popover");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const arrangements = ["contained", "detached", "multiple"] as const;
const cases = [
  { id: "111", line: 111, arrangement: "contained", control: false },
  ...arrangements.map((arrangement) => ({
    id: `1853-${arrangement}`,
    line: 1853,
    arrangement,
    control: false,
  })),
  { id: "hide-editor-takes-focus", line: 111, arrangement: "contained", control: false },
  { id: "hide-visible", line: 111, arrangement: "contained", control: true },
  { id: "child-remains", line: 1853, arrangement: "contained", control: true },
] as const;
type Row = (typeof cases)[number];

function Fixture({ row, record }: { row: Row; record: (event: string) => void }) {
  const [changed, setChanged] = React.useState(false);
  const [handle] = React.useState(() => Popover.createHandle());
  const editor = React.useRef<React.ComponentRef<typeof Input>>(null);
  const hiding = row.line === 111;
  const detached = row.arrangement !== "contained";
  const triggers = (
    <>
      <Popover.Trigger testID="trigger" handle={detached ? handle : undefined}>
        {hiding ? "Open" : "Toggle"}
      </Popover.Trigger>
      {row.arrangement === "multiple" && (
        <Popover.Trigger testID="trigger-2" handle={handle}>
          Toggle another
        </Popover.Trigger>
      )}
    </>
  );
  return (
    <View testID="surface" collapsable={false}>
      <PortalHost>
        {!hiding && <View testID="outside" collapsable={false} />}
        {detached && triggers}
        <Popover.Root
          open={hiding ? true : undefined}
          defaultOpen={hiding ? undefined : true}
          modal={hiding ? undefined : "trap-focus"}
          handle={detached ? handle : undefined}
          onOpenChange={(open, details) => record(`open:${open}:${details.reason}`)}
        >
          {!detached && triggers}
          <Popover.Portal>
            <Popover.Positioner testID="positioner">
              <Popover.Popup testID={hiding ? "popup" : "popover-popup"}>
                {hiding ? (
                  <>
                    <Button
                      testID="hide-button"
                      style={{ display: changed ? "none" : undefined }}
                      onClick={() => {
                        record("hide:click");
                        if (!row.control) setChanged(true);
                        if (row.id === "hide-editor-takes-focus") editor.current?.focus();
                      }}
                    >
                      Hide
                    </Button>
                    <Input ref={editor} testID="editor" />
                  </>
                ) : (
                  (!changed || row.control) && (
                    <Button
                      testID="remove"
                      onPointerDown={() => {
                        record("remove:pointerdown");
                        setChanged(true);
                      }}
                    >
                      Remove on pointer down
                    </Button>
                  )
                )}
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </PortalHost>
    </View>
  );
}

type Host = {
  identity: number;
  attached: boolean;
  shown: boolean;
  visibility: number;
  nativeClass: string;
};
type NativeFrame = {
  focus: number;
  focusClass: string | null;
  focusTimeline: [string, number, number][];
  before: number;
  beforeCommands: number;
  hit: number;
  uptimeMs: number;
  genericKeys: boolean;
  observedHosts: Record<string, Host>;
  mouseInput: { action: string; x: number; y: number; downTime: number }[];
  rejectedCommands: unknown[];
  events: { tag: number; type: string; payload: Record<string, unknown> }[];
};

const exchange = process.env.RNBASE_POPOVER_CHILD_FOCUS_EXCHANGE;
const selection = new RegExp(process.env.RNBASE_POPOVER_CHILD_FOCUS_FILTER ?? ".");
const selected = cases.filter(({ id }) => selection.test(id));
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const ids = [
  "trigger",
  "trigger-2",
  "positioner",
  "popup",
  "popover-popup",
  "hide-button",
  "editor",
  "remove",
  "outside",
];

function write(name: string, packet: unknown) {
  const path = join(exchange!, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(packet));
  renameSync(path + ".tmp", path);
}

async function read(name: string): Promise<NativeFrame> {
  const path = join(exchange!, name + ".json");
  const deadline = Date.now() + 40_000;
  while (!existsSync(path) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return JSON.parse(readFileSync(path, "utf8"));
}

beforeAll(() => {
  if (exchange) write("scenarios", { ids: selected.map(({ id }) => id) });
});

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

(exchange ? test : test.skip).each(selected)(
  "$id observes the real focused View and the public callback",
  async (row) => {
    const frames = new Map<number, FrameRequestCallback>();
    const log: string[] = [];
    const labels = new Map<number, string>();
    const trace: unknown[] = [];
    let nodes = new Map<number, PopupWindowNode>();
    let frame = 0;
    let index = 0;
    jest.spyOn(globalThis, "requestAnimationFrame").mockImplementation((run) => {
      frames.set(++frame, run);
      return frame;
    });
    jest.spyOn(globalThis, "cancelAnimationFrame").mockImplementation((key) => {
      if (key != null) frames.delete(key);
    });

    async function packet(label: string, action?: string, target?: string) {
      const previous = nodes;
      nodes = new Map();
      const tree = projectPopupWindow(find("surface")!, nodes);
      const commands = takePopupFocusCommands(fabric);
      const tags = Object.fromEntries(ids.map((id) => [id, find(id)?.tag ?? null]));
      for (const [id, tag] of Object.entries(tags)) {
        if (tag != null) labels.set(tag, id);
      }
      const name = row.id + "-" + index++;
      write(name + "-send", {
        tree,
        action,
        target: target && tags[target],
        commands,
        observeHosts: [...labels.keys()],
      });
      const receipt = await read(name + "-receive");
      await fabric.dispatchBatch(
        receipt.events.flatMap(({ tag, type, payload }) => {
          const node = nodes.get(tag) ?? previous.get(tag);
          return node ? [{ node, type, payload }] : [];
        }),
      );
      const state = {
        label,
        ...receipt,
        tags,
        focusedPart: labels.get(receipt.focus) ?? receipt.focus,
        hitPart: labels.get(receipt.hit) ?? receipt.hit,
        callbacks: [...log],
        commands,
      };
      trace.push(state);
      return state;
    }

    async function settle(label: string) {
      let state = await packet(label);
      for (let tick = 1; tick <= 4; tick++) {
        const pending = [...frames.values()];
        frames.clear();
        await React.act(async () => pending.forEach((run) => run(performance.now())));
        state = await packet(`${label} frame ${tick}`, "delay");
      }
      return state;
    }

    // Preserve the down coordinates for release after the original target unmounts.
    write(row.id + "-plan", {
      initialFocusReplay: true,
      navigationReplay: true,
      tracePopupFocus: true,
    });
    try {
      await React.act(async () =>
        fabric.renderer.render(
          <Fixture row={row} record={(event) => log.push(event)} />,
          surface,
          null,
          true,
        ),
      );
      const initial = await settle("initial");
      expect(initial.genericKeys).toBe(false);
      const child = row.line === 111 ? "hide-button" : "remove";
      const popup = row.line === 111 ? "popup" : "popover-popup";
      const childTag = initial.tags[child]!;
      const popupTag = initial.tags[popup]!;
      expect(initial.tags["trigger-2"] != null).toBe(row.arrangement === "multiple");

      const down = await packet("child mouse down", "mouse-down", child);
      let settled;
      let up;
      if (row.line === 111) {
        up = await packet("child mouse up", "mouse-up", child);
        settled = await settle("after hide click");
      } else {
        settled = await settle("after removal before release");
      }

      // Record the counterfactual and the outside sequence even when focus recovery fails.
      let released;
      let outside;
      let closed;
      if (row.line === 1853) {
        up = await packet("child mouse up", "mouse-up", "outside");
        released = await settle("after release");
        outside = await packet("outside mouse down", "mouse-down", "outside");
        await packet("outside mouse up", "mouse-up", "outside");
        closed = await settle("after outside click");
      }

      expect(initial.focusedPart).toBe(child);
      expect(initial.focusClass).toBe("ReactViewGroup");
      expect(down.hitPart).toBe(child);
      expect(down.before).toBe(childTag);
      expect(
        down.events.some(({ tag, type }) => tag === childTag && type === "topPointerDown"),
      ).toBe(true);
      expect(down.events.some(({ tag, type }) => tag === childTag && type === "topBlur")).toBe(
        true,
      );
      const press = down.mouseInput.find(({ action }) => action === "ACTION_DOWN")!;
      const release = up?.mouseInput.find(({ action }) => action === "ACTION_UP");
      expect(release).toMatchObject({ x: press.x, y: press.y, downTime: press.downTime });
      expect(settled.uptimeMs > down.uptimeMs).toBe(true);
      if (row.line === 1853) expect(up!.uptimeMs >= settled.uptimeMs).toBe(true);
      expect(settled.observedHosts[popupTag]?.identity).toBe(
        initial.observedHosts[popupTag]?.identity,
      );
      expect(settled.observedHosts[childTag]?.identity).toBe(
        initial.observedHosts[childTag]?.identity,
      );
      expect(settled.observedHosts[childTag]?.attached).toBe(row.line === 111 || row.control);
      expect(settled.observedHosts[childTag]?.shown).toBe(row.control);
      expect(settled.callbacks).toEqual([row.line === 111 ? "hide:click" : "remove:pointerdown"]);
      if (row.id === "hide-editor-takes-focus") {
        expect(settled.focusedPart).toBe("editor");
        expect(settled.focusClass).toBe("ReactEditText");
      } else if (row.control) {
        expect(settled.focusedPart).not.toBe(popup);
      } else {
        expect(settled.focusedPart).toBe(popup);
        expect(settled.focusClass).toBe("ReactViewGroup");
      }
      if (row.line === 111) {
        expect(settled.observedHosts[childTag]?.visibility).toBe(row.control ? 0 : 8);
      } else {
        expect(released?.observedHosts[popupTag]?.shown).toBe(true);
        if (!row.control) expect(released?.focusedPart).toBe(popup);
        expect(released?.callbacks).toEqual(["remove:pointerdown"]);
        expect(outside?.hitPart).toBe("outside");
        expect(closed?.observedHosts[popupTag]?.attached).toBe(false);
        expect(log).toEqual(["remove:pointerdown", "open:false:outside-press"]);
      }
    } finally {
      write(row.id + "-" + index + "-send", { action: "done" });
      write(row.id + "-summary", { row, trace, callbacks: log });
    }
  },
  120_000,
);
