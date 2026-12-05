import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

const stock = process.env.RNBASE_DIALOG_FOCUS_STOCK_FLAGS !== "false";
const fabric = createPopupWindowHarness({
  getBoundingClientRect: () => [0, 0, 240, 48],
  viewFocus: !stock,
  imperativeEvents: !stock,
});
const { Pressable, Text, TextInput, View } =
  require("react-native") as typeof import("react-native");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { AlertDialog } =
  require("@rnbase-ui/react/alert-dialog") as typeof import("@rnbase-ui/react/alert-dialog");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

type Change = (
  owner: "parent" | "confirmation",
  open: boolean,
  reason: string,
  canceled?: boolean,
) => void;
const scenarios = [
  {
    id: "1185-contained",
    line: 1185,
    mode: "contained",
    title:
      "moves focus to the popup when a focused child is removed on pointerdown and outside press still dismisses",
  },
  {
    id: "1185-detached",
    line: 1185,
    mode: "detached",
    title:
      "moves focus to the popup when a focused child is removed on pointerdown and outside press still dismisses",
  },
  {
    id: "1185-multiple",
    line: 1185,
    mode: "multiple",
    title:
      "moves focus to the popup when a focused child is removed on pointerdown and outside press still dismisses",
  },
  {
    id: "2173",
    line: 2173,
    mode: "",
    title:
      "returns focus into the dialog when a close confirmation opened by an outside press closes",
  },
  {
    id: "2173-after-blur",
    line: 2173,
    mode: "",
    title: "recovers the parent draft after its native editor has blurred",
  },
  {
    id: "2245",
    line: 2245,
    mode: "",
    title: "does not leak a non-modal popup field into an unrelated dialog return focus",
  },
  {
    id: "2245-stock-click",
    line: 2245,
    mode: "",
    title: "distinguishes a stock outside click that leaves the editor focused",
  },
  {
    id: "control-child-remains",
    line: 1185,
    mode: "contained",
    title: "does not move focus to the popup while the child stays mounted",
  },
  {
    id: "control-explicit-return",
    line: 2245,
    mode: "",
    title: "honors explicit finalFocus on the unrelated alert",
  },
  {
    id: "control-neutral-default",
    line: 2245,
    mode: "",
    title: "lets the window focus its neutral control after a triggerless alert",
  },
] as const;
type Scenario = (typeof scenarios)[number];

function Removal({ scenario, change }: { scenario: Scenario; change: Change }) {
  const [show, setShow] = React.useState(true);
  const [handle] = React.useState(() => Dialog.createHandle());
  const detached = scenario.mode !== "contained";
  return (
    <>
      <View testID="outside" collapsable={false} />
      {detached && (
        <Dialog.Trigger testID="trigger" handle={handle}>
          Open
        </Dialog.Trigger>
      )}
      {scenario.mode === "multiple" && (
        <Dialog.Trigger testID="trigger-2" handle={handle}>
          Open another
        </Dialog.Trigger>
      )}
      <Dialog.Root
        defaultOpen
        modal="trap-focus"
        handle={detached ? handle : undefined}
        onOpenChange={(open, details) => change("parent", open, details.reason)}
      >
        {!detached && <Dialog.Trigger testID="trigger">Open</Dialog.Trigger>}
        <Dialog.Portal>
          <Dialog.Popup testID="dialog">
            {show && (
              <Button
                testID="remove"
                onPointerDown={() => {
                  if (scenario.id !== "control-child-remains") setShow(false);
                }}
              >
                Remove on pointer down
              </Button>
            )}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

function Confirmation({
  open,
  setOpen,
  change,
  finalFocus,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  change: Change;
  finalFocus?: React.RefObject<React.ComponentRef<typeof TextInput> | null>;
}) {
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next, details) => {
        change("confirmation", next, details.reason);
        setOpen(next);
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Popup testID="confirmation" finalFocus={finalFocus}>
          <AlertDialog.Close testID="go-back">Go back</AlertDialog.Close>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

function DraftAndConfirmation({
  change,
  draft,
}: {
  change: Change;
  draft: React.RefObject<React.ComponentRef<typeof TextInput> | null>;
}) {
  const [open, setOpen] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);
  const [text, setText] = React.useState("");
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next, details) => {
        if (!next && text) {
          details.cancel();
          setConfirming(true);
        } else {
          setOpen(next);
        }
        change("parent", next, details.reason, details.isCanceled);
      }}
    >
      <Dialog.Trigger testID="trigger">Tweet</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop testID="backdrop" />
        <Dialog.Popup testID="dialog">
          <TextInput
            ref={draft}
            testID="draft"
            multiline
            value={text}
            onChangeText={setText}
            showSoftInputOnFocus={false}
          />
        </Dialog.Popup>
      </Dialog.Portal>
      <Confirmation open={confirming} setOpen={setConfirming} change={change} />
    </Dialog.Root>
  );
}

function UnrelatedConfirmation({
  change,
  explicit,
  field,
  neutral,
}: {
  change: Change;
  explicit: boolean;
  field: React.RefObject<React.ComponentRef<typeof TextInput> | null>;
  neutral: boolean;
}) {
  const [confirming, setConfirming] = React.useState(false);
  return (
    <>
      <Pressable
        testID="outside"
        accessible={false}
        focusable={false}
        onPress={() => setConfirming(true)}
      >
        <Text>Surface</Text>
      </Pressable>
      {neutral && <Button testID="neutral">Neutral</Button>}
      <Dialog.Root open modal={false}>
        <Dialog.Portal>
          <Dialog.Popup testID="dialog">
            <TextInput
              ref={field}
              testID="unrelated-field"
              multiline
              showSoftInputOnFocus={false}
            />
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
      <Confirmation
        open={confirming}
        setOpen={setConfirming}
        change={change}
        finalFocus={explicit ? field : undefined}
      />
    </>
  );
}

type NativeEvent = {
  tag: number;
  type: string;
  payload: { key?: string; pointerType?: string; text?: string };
};
type NativeFrame = {
  focus: number;
  focusClass: string | null;
  focusTimeline: [string, number, number][];
  hit: number;
  beforeCommands: number;
  before: number;
  visibleTags: number[];
  events: NativeEvent[];
  rejectedCommands: unknown[];
  touchMode: boolean;
  targetFocusable?: boolean;
};
const exchange = process.env.RNBASE_DIALOG_FOCUS_OWNERSHIP_EXCHANGE;
const filter = new RegExp(process.env.RNBASE_DIALOG_FOCUS_OWNERSHIP_FILTER ?? ".");
const selected = scenarios.filter(({ id }) => filter.test(id));
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const observed = [
  "trigger",
  "outside",
  "neutral",
  "backdrop",
  "dialog",
  "remove",
  "draft",
  "unrelated-field",
  "confirmation",
  "go-back",
];

function write(name: string, value: unknown) {
  const file = join(exchange!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

async function read(name: string): Promise<NativeFrame> {
  const file = join(exchange!, name + ".json");
  const deadline = Date.now() + 155_000;
  while (!existsSync(file) && Date.now() < deadline)
    await new Promise((resolve) => setTimeout(resolve, 10));
  return JSON.parse(readFileSync(file, "utf8"));
}

beforeAll(() => {
  if (exchange) write("scenarios", { ids: selected.map(({ id }) => id) });
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

(exchange ? test : test.skip).each(selected)(
  "$id $title",
  async (scenario) => {
    const { id, line } = scenario;
    const editorRef = React.createRef<React.ComponentRef<typeof TextInput>>();
    const callbacks: Parameters<Change>[] = [];
    const change: Change = (...args) => callbacks.push(args);
    const frames = new Map<number, FrameRequestCallback>();
    let frame = 0;
    let index = 0;
    let nodes = new Map<number, PopupWindowNode>();
    const restoreRequests: (string | number)[] = [];
    let entered = false;
    const trace: unknown[] = [];
    jest.spyOn(globalThis, "requestAnimationFrame").mockImplementation((run) => {
      frames.set(++frame, run);
      return frame;
    });
    jest.spyOn(globalThis, "cancelAnimationFrame").mockImplementation((key) => {
      if (key != null) frames.delete(key);
    });

    async function packet(label: string, action?: string, target?: string, key?: string) {
      const previous = nodes;
      nodes = new Map();
      const tree = projectPopupWindow(find("surface")!, nodes);
      const commands = takePopupFocusCommands(fabric, ["setTextAndSelection"]);
      const packetName = id + "-" + index++;
      const tags = Object.fromEntries(observed.map((part) => [part, find(part)?.tag ?? null]));
      write(packetName + "-send", {
        tree,
        action,
        key,
        target: target && tags[target],
        commands,
        observeTags: Object.values(tags).filter((tag) => tag != null),
      });
      const result = await read(packetName + "-receive");
      await fabric.dispatchBatch(
        result.events.flatMap(({ tag, type, payload }) => {
          const node = nodes.get(tag) ?? previous.get(tag);
          return node ? [{ node, type, payload }] : [];
        }),
      );
      const describeTag = (tag: number) =>
        nodes.get(tag)?.props?.testID ?? previous.get(tag)?.props?.testID ?? tag;
      if (entered) {
        restoreRequests.push(
          ...commands.filter(({ name }) => name === "focus").map(({ tag }) => describeTag(tag)),
        );
      }
      const state = {
        label,
        focus: describeTag(result.focus),
        focusClass: result.focusClass,
        touchMode: result.touchMode,
        before: describeTag(result.before),
        beforeCommands: describeTag(result.beforeCommands),
        hit: describeTag(result.hit),
        shown: result.visibleTags.map(describeTag),
        targetFocusable: result.targetFocusable,
        focusTimeline: result.focusTimeline.map(([phase, from, to]) => [
          phase,
          describeTag(from),
          describeTag(to),
        ]),
        events: result.events.map(({ tag, type, payload }) => [
          describeTag(tag),
          type,
          payload.key ?? payload.text ?? payload.pointerType,
        ]),
        commands: commands.map(({ tag, name, args }) => [describeTag(tag), name, args]),
        callbacks: [...callbacks],
        tags,
        rejected: result.rejectedCommands,
        draft: find("draft")?.props?.text,
      };
      trace.push(state);
      return state;
    }

    async function settle(label: string) {
      let checkpoint = await packet(label);
      for (let tick = 1; tick <= 4; tick++) {
        const pending = [...frames.values()];
        frames.clear();
        await React.act(async () => pending.forEach((run) => run(performance.now())));
        checkpoint = await packet(label + " frame " + tick);
      }
      return checkpoint;
    }

    async function click(target: string, beforeRelease?: () => Promise<void>) {
      const down = await packet(target + " mouse down", "mouse-down", target);
      await beforeRelease?.();
      const up = await packet(target + " mouse up", "mouse-up", target);
      return { down, up };
    }

    async function key(name: string) {
      await packet(name + " down", "key-down", undefined, name);
      await packet(name + " up", "key-up");
    }

    write(id + "-plan", {
      initialFocusReplay: true,
      navigationReplay: true,
      tracePopupFocus: true,
    });
    try {
      await React.act(async () =>
        fabric.renderer.render(
          <View testID="surface" collapsable={false}>
            <PortalHost>
              {line === 1185 ? (
                <Removal scenario={scenario} change={change} />
              ) : line === 2173 ? (
                <DraftAndConfirmation change={change} draft={editorRef} />
              ) : (
                <UnrelatedConfirmation
                  change={change}
                  explicit={id === "control-explicit-return"}
                  field={editorRef}
                  neutral={id.startsWith("control-")}
                />
              )}
            </PortalHost>
          </View>,
          surface,
          null,
          true,
        ),
      );
      const initial = await settle("initial");
      if (line === 1185) {
        const down = await packet("child mouse down", "mouse-down", "remove");
        const fallback = await settle("after child down");
        await packet("child mouse up", "mouse-up", "outside");
        const retained = await settle("after release");
        const outside = await click("outside");
        const closed = await settle("after outside click");
        expect(initial.focus).toBe("remove");
        expect(down.hit).toBe("remove");
        if (id === "control-child-remains") expect(fallback.focus).not.toBe("dialog");
        else expect(fallback.focus).toBe("dialog");
        expect(fallback.shown.includes("remove")).toBe(id === "control-child-remains");
        expect(retained.shown).toContain("dialog");
        expect(retained.callbacks).toEqual([]);
        expect(outside.down.hit).toBe("outside");
        expect(closed.shown).not.toContain("dialog");
        expect(callbacks).toEqual([["parent", false, "outside-press"]]);
        return;
      }

      if (line === 2173) {
        await click("trigger");
        await settle("parent open");
      }
      const editor = line === 2173 ? "draft" : "unrelated-field";
      await click(editor);
      if (line === 2173) await key("x");
      const focused = await settle("editor before outside press");
      const clearField = id === "2173-after-blur" || (line === 2245 && id !== "2245-stock-click");
      const outside = await click(
        line === 2173 ? "backdrop" : "outside",
        clearField
          ? async () => {
              // Prevent automatic refocus during the stock blur. The source starts the
              // confirmation after the editor lost focus to the document body.
              await packet("pause automatic focus", "hold-no-focus");
              await React.act(async () => editorRef.current?.blur());
              const blurred = await packet("native field blur before opening");
              expect(blurred.focusClass).toBeNull();
            }
          : undefined,
      );
      if (clearField) await packet("resume automatic focus", "resume-default-focus");
      const confirmation = await settle("confirmation");
      entered = true;
      await key("Enter");
      const closed = await settle("confirmation closed");
      expect(focused.focus).toBe(editor);
      expect(outside.up.focus).toBe(clearField ? -1 : editor);
      expect(confirmation.focus).toBe("go-back");
      expect(closed.shown).toContain("dialog");
      expect(closed.shown).not.toContain("go-back");
      if (line === 2173) {
        expect(focused.draft).toBe("x");
        expect(outside.down.hit).toBe("backdrop");
        expect(callbacks).toEqual([
          ["parent", true, "trigger-press", false],
          ["parent", false, "outside-press", true],
          ["confirmation", false, "close-press"],
        ]);
        expect(closed.focus).toBe("draft");
        expect(closed.draft).toBe("x");
      } else {
        expect(outside.down.targetFocusable).toBe(false);
        expect(callbacks).toEqual([["confirmation", false, "close-press"]]);
        if (id === "control-neutral-default") {
          expect(closed.focus).toBe("neutral");
          expect(restoreRequests).not.toContain(editor);
        }
        if (id === "control-explicit-return" || id === "2245-stock-click") {
          expect(closed.focus).toBe(editor);
          if (id === "control-explicit-return") expect(restoreRequests).toContain(editor);
        } else if (id === "2245") {
          // The stock window may assign focus as soon as the alert detaches. That is
          // separate from sending a focus request back to the unrelated editor.
          expect(restoreRequests).not.toContain(editor);
        }
      }
    } finally {
      write(id + "-" + index + "-send", { action: "done" });
      write(id + "-summary", trace);
    }
  },
  240_000,
);
