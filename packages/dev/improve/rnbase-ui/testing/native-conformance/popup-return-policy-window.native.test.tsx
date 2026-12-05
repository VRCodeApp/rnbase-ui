import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";
import type { Host } from "#popup-focus-dismiss-fixture";

const fabric = createPopupWindowHarness({});
const { View } = require("react-native") as typeof import("react-native");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { FloatingFocusManager, useFloatingRootStore, holdFrames } =
  require("#floating-focus-replay-fixture") as typeof import("#floating-focus-replay-fixture");

const scenarios = [
  {
    id: "1628",
    title: "uses the latest explicitReturnFocus value without moving focus while open",
    policy: "conditional-explicit",
    before: true,
    after: false,
    destination: "close",
  },
  {
    id: "mounted-explicit-false",
    title: "leaves mounted native default return active when the private flag becomes false",
    policy: "mounted-explicit",
    before: true,
    after: false,
    destination: "reference",
  },
  {
    id: "mounted-explicit-true",
    title: "leaves mounted native default return active when the private flag becomes true",
    policy: "mounted-explicit",
    before: false,
    after: true,
    destination: "reference",
  },
  {
    id: "return-false",
    title: "keeps the pressed Close focused when native returnFocus becomes false",
    policy: "return",
    before: true,
    after: false,
    destination: "close",
  },
  {
    id: "return-true",
    title: "returns to the reference when native returnFocus becomes true",
    policy: "return",
    before: false,
    after: true,
    destination: "reference",
  },
] as const;
type Scene = (typeof scenarios)[number];

function Popup({
  policy,
  value,
  close,
}: {
  policy: Scene["policy"];
  value: boolean;
  close: (target: number | undefined) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const initialFocus = React.useRef<Host>(null);
  const store = useFloatingRootStore({ open });
  const reference = React.useCallback(
    (host: Host | null) => store.update({ anchorElement: host }),
    [store],
  );
  const popup = React.useCallback(
    (host: Host | null) => store.update({ positionerElement: host }),
    [store],
  );
  // Pass the web-only argument without adding it to the packed native type.
  const options = policy === "return" ? { returnFocus: value } : { explicitReturnFocus: value };
  return (
    <View testID="state" nativeID={String(open)} collapsable={false}>
      <View ref={reference} testID="reference" focusable onClick={() => setOpen(true)} />
      <View
        testID="close"
        focusable
        onClick={({ nativeEvent }) => {
          close(nativeEvent.target);
          setOpen(false);
        }}
      />
      {(open || policy !== "conditional-explicit") && (
        <FloatingFocusManager store={store} modal={false} initialFocus={initialFocus} {...options}>
          {open && (
            <View ref={popup} testID="floating" collapsable={false}>
              <Button ref={initialFocus} testID="child" onClick={() => setOpen(false)}>
                Close
              </Button>
            </View>
          )}
        </FloatingFocusManager>
      )}
    </View>
  );
}

type Sample = {
  before: number;
  beforeCommands: number;
  focus: number;
  focusClass: string;
  focusTimeline: [phase: string, from: number, to: number][];
  genericKeys: boolean;
  touchMode: boolean;
  events: { tag: number; type: string; payload: object }[];
  rejectedCommands: unknown[];
  windowFocused: boolean;
};

const exchange = process.env.RNBASE_POPUP_RETURN_POLICY_EXCHANGE;
const surface = 1;
const find = (id: string) => fabric.find(surface, id);

function write(name: string, value: unknown) {
  const file = join(exchange!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

async function read(name: string): Promise<Sample> {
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

describe("FloatingFocusManager › JSDOM-only coverage › prop: disabled", () => {
  (exchange ? test : test.skip).each(scenarios)(
    "$title",
    async ({ id, policy, before, after, destination }) => {
      const frames = holdFrames();
      const trace: object[] = [];
      const close = jest.fn<void, [number | undefined]>();
      let index = 0;

      async function render(value: boolean) {
        await React.act(async () =>
          fabric.renderer.render(
            <View testID="surface" collapsable={false}>
              <PortalHost>
                <Popup policy={policy} value={value} close={close} />
              </PortalHost>
            </View>,
            surface,
            null,
            true,
          ),
        );
      }

      async function packet(label: string, action?: string, target?: number) {
        const nodes = new Map<number, PopupWindowNode>();
        const tree = projectPopupWindow(find("surface")!, nodes);
        const commands = takePopupFocusCommands(fabric);
        const name = id + "-" + index++;
        write(name + "-send", { tree, commands, action, target });
        const result = await read(name + "-receive");
        await fabric.dispatchBatch(
          result.events.flatMap(({ tag, type, payload }) => {
            const node = nodes.get(tag);
            return node ? [{ node, type, payload }] : [];
          }),
        );
        const state = {
          label,
          ...result,
          commands,
          open: find("state")?.props?.nativeID,
          closeCalls: close.mock.calls.slice(),
        };
        trace.push(state);
        expect(state.rejectedCommands).toEqual([]);
        return state;
      }

      write(id + "-plan", { tracePopupFocus: true, navigationReplay: true });
      try {
        await render(before);
        const reference = find("reference")!.tag;
        const closeTag = find("close")!.tag;
        const start = await packet("focus reference", "focus-from-touch", reference);
        expect(start).toMatchObject({ focus: reference, genericKeys: true, windowFocused: true });
        expect((await packet("open by stock click", "view-click", reference)).open).toBe("true");
        await frames.next();
        const child = find("child")!.tag;
        const floating = find("floating")!.tag;
        const opened = await packet("apply initial focus");
        expect(opened).toMatchObject({ focus: child, focusClass: "ReactViewGroup" });
        expect(opened.focusTimeline).toContainEqual(["commands", reference, child]);

        await render(after);
        await frames.next();
        await frames.next();
        const updated = await packet("rerender changed policy while open");
        expect(updated).toMatchObject({
          beforeCommands: child,
          focus: child,
          open: "true",
          commands: [],
          focusTimeline: [],
          closeCalls: [],
        });
        expect(find("child")?.tag).toBe(child);
        expect(find("floating")?.tag).toBe(floating);

        // A stock Android View click alone does not focus the button as the browser click does.
        const focusedClose = await packet("focus outside Close", "focus-from-touch", closeTag);
        expect(focusedClose).toMatchObject({ focus: closeTag, open: "true", closeCalls: [] });
        const closed = await packet("press outside Close", "view-click", closeTag);
        expect(closed).toMatchObject({ before: closeTag, focus: closeTag, open: "false" });
        expect(closed.events).toEqual(
          expect.arrayContaining([expect.objectContaining({ tag: closeTag, type: "topClick" })]),
        );
        expect(close.mock.calls).toEqual([[closeTag]]);
        await frames.next();
        await frames.next();

        const settled = await packet("apply close policy");
        expect(settled).toMatchObject({
          beforeCommands: closeTag,
          focus: destination === "reference" ? reference : closeTag,
          focusClass: "ReactViewGroup",
          windowFocused: true,
          open: "false",
          commands:
            destination === "reference" ? [{ tag: reference, name: "focus", args: [] }] : [],
          focusTimeline: destination === "reference" ? [["commands", closeTag, reference]] : [],
          closeCalls: [[closeTag]],
        });
        expect(find("floating")).toBeUndefined();
        expect(find("child")).toBeUndefined();
      } finally {
        write(id + "-trace", trace);
        write(id + "-" + index + "-send", { action: "done" });
      }
    },
    120_000,
  );
});
