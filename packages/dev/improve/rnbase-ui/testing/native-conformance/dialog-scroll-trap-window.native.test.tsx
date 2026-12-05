import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

jest.setTimeout(240_000);

const fabric = createPopupWindowHarness({
  viewFocus: false,
  imperativeEvents: false,
  getBoundingClientRect: () => [48, 128, 200, 200],
});
const { Pressable, Text, View } = require("react-native") as typeof import("react-native");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { ScrollArea } =
  require("@rnbase-ui/react/scroll-area") as typeof import("@rnbase-ui/react/scroll-area");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const scenarios = [
  {
    id: "short-trap",
    title: "keeps focus trapped when dialog content contains a non-scrollable scroll area",
    modal: "trap-focus",
    height: 100,
    open: true,
    control: null,
  },
  {
    id: "overflow-trap",
    title: "contains Tab with overflowing content",
    modal: "trap-focus",
    height: 400,
    open: true,
    control: null,
  },
  {
    id: "nonmodal",
    title: "lets outside controls receive Tab in a nonmodal dialog",
    modal: false,
    height: 100,
    open: true,
    control: null,
  },
  {
    id: "ordinary",
    title: "traverses both ordinary outside buttons",
    modal: false,
    height: 100,
    open: false,
    control: null,
  },
  {
    id: "no-initial-command",
    title: "detects the missing initial Android focus command",
    modal: "trap-focus",
    height: 100,
    open: true,
    control: "no-initial-command",
  },
  {
    id: "no-tab-scope",
    title: "detects when Android delegates Tab after the popup receives focus",
    modal: "trap-focus",
    height: 100,
    open: true,
    control: "no-tab-scope",
  },
] as const;

type Scenario = (typeof scenarios)[number];
type Frame = {
  focus: number;
  insidePopup: boolean;
  focusClass: string | null;
  popupShown: boolean;
  viewport: null | { width: number; height: number; scrollsDown: boolean };
  horizontal: null | { scrollsRight: boolean };
  content: null | { width: number; height: number };
  events: { tag: number; type: string; payload: Record<string, unknown> }[];
};

const exchange = process.env.RNBASE_DIALOG_SCROLL_TRAP_EXCHANGE;
const surface = 1;
const scrollHosts = ["AndroidHorizontalScrollView", "AndroidHorizontalScrollContentView"];
const find = (id: string) => fabric.find(surface, id);

function write(name: string, data: unknown) {
  const path = join(exchange!, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(data));
  renameSync(path + ".tmp", path);
}

async function read(name: string): Promise<Frame> {
  const path = join(exchange!, name + ".json");
  const deadline = Date.now() + 150_000;
  while (!existsSync(path) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return JSON.parse(readFileSync(path, "utf8"));
}

function Fixture({
  scenario,
  change,
}: {
  scenario: Scenario;
  change: React.ComponentProps<typeof Dialog.Root>["onOpenChange"];
}) {
  return (
    <PortalHost testID="surface">
      <View>
        <Pressable testID="outside-before" accessibilityRole="button" onPress={() => {}}>
          <Text>Outside before</Text>
        </Pressable>
        <Dialog.Root defaultOpen={scenario.open} modal={scenario.modal} onOpenChange={change}>
          <Dialog.Portal>
            <Dialog.Popup testID="dialog-popup">
              <ScrollArea.Root testID="scroll-area" style={{ width: 200, height: 200 }}>
                <ScrollArea.Viewport testID="viewport" style={{ width: "100%", height: "100%" }}>
                  <View testID="content" style={{ width: 100, height: scenario.height }}>
                    <Text>
                      {scenario.height === 100 ? "Non-scrollable content" : "Scrollable content"}
                    </Text>
                  </View>
                </ScrollArea.Viewport>
              </ScrollArea.Root>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
        <Pressable testID="outside-after" accessibilityRole="button" onPress={() => {}}>
          <Text>Outside after</Text>
        </Pressable>
      </View>
    </PortalHost>
  );
}

beforeAll(() => {
  if (exchange) write("scenarios", { ids: scenarios.map(({ id }) => id) });
});

afterEach(async () => {
  if (!exchange) return;
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  jest.restoreAllMocks();
});

describe("<Dialog.Root />", () => {
  (exchange ? it : it.skip).each(scenarios)("$title", async (scenario) => {
    const pending = new Map<number, FrameRequestCallback>();
    let frameId = 0;
    let time = performance.now();
    jest.spyOn(globalThis, "requestAnimationFrame").mockImplementation((callback) => {
      pending.set(++frameId, callback);
      return frameId;
    });
    jest.spyOn(globalThis, "cancelAnimationFrame").mockImplementation((handle) => {
      if (handle != null) pending.delete(handle);
    });
    const change = jest.fn();
    await React.act(async () =>
      fabric.renderer.render(<Fixture scenario={scenario} change={change} />, surface, null, true),
    );
    const trace: {
      label: string;
      focus: string | number;
      frame: Frame;
      commands: ReturnType<typeof takePopupFocusCommands>;
    }[] = [];
    let index = 0;

    async function step(label: string, action = "observe", shiftKey = false) {
      const prefix = `${scenario.id}-${index++}`;
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(find("surface")!, nodes, [], scrollHosts);
      const commands = takePopupFocusCommands(fabric);
      write(prefix + "-send", {
        tree,
        commands,
        action,
        shiftKey,
        height: scenario.height,
        control: scenario.control,
      });
      const frame = await read(prefix + "-receive");
      await fabric.dispatchBatch(
        frame.events.flatMap(({ tag, type, payload }) => {
          const node = nodes.get(tag);
          return node ? [{ node, type, payload }] : [];
        }),
      );
      const focusedNode = nodes.get(frame.focus);
      const focus = focusedNode?.props?.testID ?? focusedNode?.name ?? frame.focus;
      const result = { label, focus, frame, commands };
      trace.push(result);
      return result;
    }

    try {
      const mounted = await step("first committed tree", "mount");
      for (let frame = 1; frame <= 5; frame++) {
        const callbacks = [...pending.values()];
        pending.clear();
        time += 16;
        await React.act(async () => {
          for (const callback of callbacks) callback(time);
        });
        await step(`opening frame ${frame}`);
      }
      const open = trace.at(-1)!;
      const keys = [false, false, true];
      for (const [index, shift] of keys.entries()) {
        await step(`key ${index + 1} down`, "down", shift);
        await step(`key ${index + 1} up`, "up", shift);
      }
      const phases = trace.slice(-6);
      if (scenario.open) {
        expect(mounted.frame.viewport).toEqual({
          width: 200,
          height: 200,
          scrollsDown: scenario.height > 200,
        });
        expect(mounted.frame.horizontal).toEqual({ scrollsRight: false });
        expect(mounted.frame.content).toEqual({ width: 100, height: scenario.height });
      }
      if (scenario.modal === "trap-focus") {
        expect(trace.flatMap(({ commands }) => commands)).toContainEqual(
          expect.objectContaining({
            name: "focusDialogTarget",
            args: [find("dialog-popup")?.tag, true],
          }),
        );
      }
      for (let i = 0; i < phases.length; i += 2) {
        expect(phases[i + 1]?.frame.focus).toBe(phases[i]?.frame.focus);
      }
      if (scenario.modal === "trap-focus" && !scenario.control) {
        expect(open.focus).toBe("dialog-popup");
        expect([open, ...phases].every(({ frame }) => frame.insidePopup && frame.popupShown)).toBe(
          true,
        );
        expect(change).not.toHaveBeenCalled();
      } else {
        const destinations = phases.map(({ focus }) => focus);
        if (scenario.control === "no-tab-scope") {
          expect(open.focus).toBe("dialog-popup");
          expect(
            destinations.some((focus) => focus === "outside-before" || focus === "outside-after"),
          ).toBe(true);
        } else {
          expect(destinations).toEqual([
            "outside-before",
            "outside-before",
            "outside-after",
            "outside-after",
            "outside-before",
            "outside-before",
          ]);
          expect(open.frame.insidePopup).toBe(false);
        }
      }
    } finally {
      write(scenario.id + "-summary", { scenario, trace });
      write(`${scenario.id}-${index}-send`, { action: "done" });
    }
  });
});
