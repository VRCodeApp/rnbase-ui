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

const stockFlags = process.env.RNBASE_POPUP_RETURN_POLICY_STOCK_FLAGS === "1";
const fabric = createPopupWindowHarness({ viewFocus: !stockFlags, imperativeEvents: !stockFlags });
const { TextInput, View } = require("react-native") as typeof import("react-native");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { FloatingFocusManager, useFloatingRootStore, holdFrames } =
  require("#floating-focus-replay-fixture") as typeof import("#floating-focus-replay-fixture");

const resolverCases = [
  { id: "1590", title: "treats a returnFocus resolver returning true as explicit" },
  { id: "resolver-false", title: "honors a resolver declining focus after the outside Close" },
  { id: "resolver-target", title: "returns to the connected button selected by the resolver" },
  { id: "resolver-reopen", title: "abandons the old focus return when a new open session commits" },
  {
    id: "resolver-teardown",
    title: "leaves no focus return when the owner and reference unmount together",
  },
] as const;
type ResolverCase = (typeof resolverCases)[number];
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
    title: "keeps the outside Close focused when the retained private policy becomes implicit",
    policy: "mounted-explicit",
    before: true,
    after: false,
    destination: "close",
  },
  {
    id: "mounted-explicit-true",
    title: "restores the reference when the retained private policy becomes explicit",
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
  {
    id: "implicit-inside",
    title: "returns to the reference when an implicit close starts with focus inside",
    policy: "mounted-explicit",
    before: false,
    after: false,
    destination: "reference",
  },
  {
    id: "menu-implicit",
    title: "preserves outside focus during a retained public submenu close",
    policy: "menu",
    before: true,
    after: false,
    destination: "close",
  },
  {
    id: "menu-explicit",
    title: "honors an explicit finalFocus ref during a retained public submenu close",
    policy: "menu",
    before: false,
    after: true,
    destination: "reference",
  },
  {
    id: "menu-implicit-inside",
    title: "uses the submenu's implicit return target when focus starts inside",
    policy: "menu",
    before: false,
    after: false,
    destination: "reference",
  },
  {
    id: "menu-unmounted-implicit",
    title: "preserves outside focus after an implicit public submenu unmounts",
    policy: "menu",
    before: true,
    after: false,
    destination: "close",
  },
  {
    id: "menu-unmounted-explicit",
    title: "honors an explicit finalFocus ref after a public submenu unmounts",
    policy: "menu",
    before: false,
    after: true,
    destination: "reference",
  },
] as const;
type Scene = (typeof scenarios)[number];

type RecordClose = (target: number | undefined) => void;

function PublicSubmenu({
  explicit,
  keepMounted,
  close,
}: {
  explicit: boolean;
  keepMounted: boolean;
  close: RecordClose;
}) {
  const [open, setOpen] = React.useState(false);
  const reference = React.useRef<React.ComponentRef<typeof Menu.Input>>(null);
  return (
    <View testID="state" nativeID={String(open)} collapsable={false}>
      <View testID="reference-action" focusable onClick={() => setOpen(true)} />
      <TextInput testID="close" showSoftInputOnFocus={false} />
      <View
        testID="close-action"
        focusable
        onClick={({ nativeEvent }) => {
          close(nativeEvent.target);
          setOpen(false);
        }}
      />
      <Menu.FilterProvider>
        <Menu.Root open modal={false}>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup testID="parent-menu">
                <Menu.Input ref={reference} testID="reference" showSoftInputOnFocus={false} />
                <Menu.List>
                  <Menu.FilterProvider>
                    <Menu.SubmenuRoot open={open}>
                      <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
                      <Menu.Portal keepMounted={keepMounted}>
                        <Menu.Positioner>
                          <Menu.Popup
                            testID="floating"
                            finalFocus={explicit ? reference : undefined}
                          >
                            <Menu.Input testID="child" showSoftInputOnFocus={false} />
                            <Menu.List>
                              <Menu.Item>Details</Menu.Item>
                            </Menu.List>
                          </Menu.Popup>
                        </Menu.Positioner>
                      </Menu.Portal>
                    </Menu.SubmenuRoot>
                  </Menu.FilterProvider>
                </Menu.List>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </Menu.FilterProvider>
    </View>
  );
}

function Popup({
  policy,
  value,
  close,
}: {
  policy: Exclude<Scene["policy"], "menu">;
  value: boolean;
  close: RecordClose;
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
  const options = policy === "return" ? { returnFocus: value } : { explicitReturnFocus: value };
  const closePopup = ({ nativeEvent }: { nativeEvent: { target: number | undefined } }) => {
    close(nativeEvent.target);
    setOpen(false);
  };
  return (
    <View testID="state" nativeID={String(open)} collapsable={false}>
      {stockFlags ? (
        <>
          <TextInput ref={reference} testID="reference" showSoftInputOnFocus={false} />
          <View testID="reference-action" focusable onClick={() => setOpen(true)} />
          <TextInput testID="close" showSoftInputOnFocus={false} />
          <View testID="close-action" focusable onClick={closePopup} />
        </>
      ) : (
        <>
          <View ref={reference} testID="reference" focusable onClick={() => setOpen(true)} />
          <View testID="close" focusable onClick={closePopup} />
        </>
      )}
      {(open || policy !== "conditional-explicit") && (
        <FloatingFocusManager store={store} modal={false} initialFocus={initialFocus} {...options}>
          {open && (
            <View ref={popup} testID="floating" collapsable={false}>
              {stockFlags ? (
                <TextInput
                  ref={initialFocus as React.Ref<React.ComponentRef<typeof TextInput>>}
                  testID="child"
                  showSoftInputOnFocus={false}
                />
              ) : (
                <Button ref={initialFocus} testID="child" onClick={() => setOpen(false)}>
                  Close
                </Button>
              )}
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
  imperativeFocus: boolean;
  imperativeEvents: boolean;
  touchMode: boolean;
  events: { tag: number; type: string; payload: object }[];
  rejectedCommands: unknown[];
  windowFocused: boolean;
};

const exchange = process.env.RNBASE_POPUP_RETURN_POLICY_EXCHANGE;
const selected = scenarios.filter(({ id }) =>
  new RegExp(process.env.RNBASE_POPUP_RETURN_POLICY_FILTER ?? ".").test(id),
);
const selectedResolvers = resolverCases.filter(({ id }) =>
  new RegExp(process.env.RNBASE_POPUP_RETURN_POLICY_FILTER ?? ".").test(id),
);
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
  if (exchange)
    write("scenarios", { ids: [...selected, ...selectedResolvers].map(({ id }) => id) });
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

async function exchangePacket(id: string, action?: string, target?: number) {
  const nodes = new Map<number, PopupWindowNode>();
  const tree = projectPopupWindow(find("surface")!, nodes);
  const commands = takePopupFocusCommands(fabric);
  write(id + "-send", { tree, commands, action, target });
  const result = await read(id + "-receive");
  await fabric.dispatchBatch(
    result.events.flatMap(({ tag, type, payload }) => {
      const node = nodes.get(tag);
      return node ? [{ node, type, payload }] : [];
    }),
  );
  expect(result.rejectedCommands).toEqual([]);
  return { ...result, commands };
}
describe("FloatingFocusManager › JSDOM-only coverage › prop: disabled", () => {
  (exchange ? test : test.skip).each(selected)(
    "$title",
    async ({ id, policy, before, after, destination }) => {
      const frames = holdFrames();
      const trace: object[] = [];
      const close = jest.fn<void, [number | undefined]>();
      let index = 0;
      const keepMounted = policy === "menu" && !id.startsWith("menu-unmounted-");

      async function render(value: boolean) {
        await React.act(async () =>
          fabric.renderer.render(
            <View testID="surface" collapsable={false}>
              <PortalHost>
                {policy === "menu" ? (
                  <PublicSubmenu explicit={value} keepMounted={keepMounted} close={close} />
                ) : (
                  <Popup policy={policy} value={value} close={close} />
                )}
              </PortalHost>
            </View>,
            surface,
            null,
            true,
          ),
        );
      }

      async function packet(label: string, action?: string, target?: number) {
        const result = await exchangePacket(id + "-" + index++, action, target);
        const state = {
          label,
          ...result,
          open: find("state")?.props?.nativeID,
          closeCalls: close.mock.calls.slice(),
        };
        trace.push(state);
        return state;
      }

      write(id + "-plan", { tracePopupFocus: true, navigationReplay: true });
      try {
        await render(before);
        const reference = find("reference")!.tag;
        const closeTag = find("close")!.tag;
        const openAction = find("reference-action")?.tag ?? reference;
        const closeAction = find("close-action")?.tag ?? closeTag;
        const focusClass = stockFlags || policy === "menu" ? "ReactEditText" : "ReactViewGroup";
        const start = await packet("focus reference", "focus-from-touch", reference);
        expect(start).toMatchObject({
          focus: reference,
          genericKeys: !stockFlags,
          imperativeFocus: !stockFlags,
          imperativeEvents: !stockFlags,
          windowFocused: true,
        });
        expect((await packet("open by stock click", "view-click", openAction)).open).toBe("true");
        await frames.next();
        const child = find("child")!.tag;
        const floating = find("floating")!.tag;
        const opened =
          policy === "menu"
            ? await packet("focus public submenu editor", "focus-from-touch", child)
            : await packet("apply initial focus");
        expect(opened).toMatchObject({ focus: child, focusClass });
        if (policy !== "menu") {
          expect(opened.focusTimeline).toContainEqual(["commands", reference, child]);
        }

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
        const inside = id.endsWith("-inside");
        let origin = child;
        if (!inside) {
          const focusedClose = await packet("focus outside Close", "focus-from-touch", closeTag);
          expect(focusedClose).toMatchObject({ focus: closeTag, open: "true", closeCalls: [] });
          origin = closeTag;
        }
        const closed = await packet("press outside Close", "view-click", closeAction);
        expect(closed).toMatchObject({ before: origin, focus: origin, open: "false" });
        expect(closed.events).toEqual(
          expect.arrayContaining([expect.objectContaining({ tag: closeAction, type: "topClick" })]),
        );
        expect(close.mock.calls).toEqual([[closeAction]]);
        await frames.next();
        await frames.next();

        const settled = await packet("apply close policy");
        expect(settled).toMatchObject({
          focus: destination === "reference" ? reference : closeTag,
          focusClass,
          windowFocused: true,
          open: "false",
          commands:
            destination === "reference"
              ? [
                  ...(inside && stockFlags && policy !== "menu"
                    ? [{ tag: child, name: "blur", args: [] }]
                    : []),
                  { tag: reference, name: "focus", args: [] },
                ]
              : [],
          closeCalls: [[closeAction]],
        });
        if (!inside) {
          expect(settled.beforeCommands).toBe(closeTag);
          expect(settled.focusTimeline).toEqual(
            destination === "reference" ? [["commands", closeTag, reference]] : [],
          );
        }
        if (policy === "menu") expect(find("parent-menu")).toBeDefined();
        if (keepMounted) {
          expect(find("floating")?.tag).toBe(floating);
          expect(find("child")?.tag).toBe(child);
        } else {
          expect(find("floating")).toBeUndefined();
          expect(find("child")).toBeUndefined();
        }
      } finally {
        write(id + "-trace", trace);
        write(id + "-" + index + "-send", { action: "done" });
      }
    },
    120_000,
  );
});

function ResolverPopup({ id, resolved }: { id: ResolverCase["id"]; resolved: () => void }) {
  const [open, setOpen] = React.useState(false);
  const store = useFloatingRootStore({ open, onOpenChange: setOpen });
  const other = React.useRef<Host>(null);
  const reopening = React.useRef(false);
  React.useLayoutEffect(() => {
    if (!open && reopening.current) {
      reopening.current = false;
      setOpen(true);
    }
  }, [open]);
  const anchor = React.useCallback(
    (node: Host | null) => store.update({ anchorElement: node }),
    [store],
  );
  const popup = React.useCallback(
    (node: Host | null) => store.update({ positionerElement: node }),
    [store],
  );
  return (
    <>
      <Button testID="reference" ref={anchor} onClick={() => setOpen(true)}>
        Open
      </Button>
      <Button
        testID="close"
        onClick={() => {
          reopening.current = id === "resolver-reopen";
          setOpen(false);
        }}
      >
        Close
      </Button>
      {id === "resolver-target" && (
        <Button testID="other" ref={other}>
          Other
        </Button>
      )}
      {open && (
        <FloatingFocusManager
          store={store}
          returnFocus={() => {
            resolved();
            if (id === "resolver-target") return other.current;
            return id !== "resolver-false";
          }}
        >
          <View ref={popup} testID="floating" collapsable={false}>
            <Button testID="child">Child</Button>
          </View>
        </FloatingFocusManager>
      )}
    </>
  );
}

describe("FloatingFocusManager › JSDOM-only coverage › prop: disabled", () => {
  (exchange ? test : test.skip).each(selectedResolvers)(
    "$title",
    async ({ id }) => {
      const frames = holdFrames();
      const resolved = jest.fn();
      const trace: object[] = [];
      let index = 0;
      async function packet(action?: string, target?: number) {
        const result = await exchangePacket(id + "-" + index++, action, target);
        trace.push({
          action: action ?? "commit",
          target,
          result,
          resolved: resolved.mock.calls.length,
        });
        expect(result.windowFocused).toBe(true);
        return result;
      }
      async function mouseClick(tag: number) {
        const down = await packet("mouse-down", tag);
        const up = await packet("mouse-up", tag);
        expect(down.events).toContainEqual(
          expect.objectContaining({ tag, type: "topPointerDown" }),
        );
        expect(up.events).toContainEqual(expect.objectContaining({ tag, type: "topClick" }));
      }
      write(id + "-plan", { initialFocusReplay: true, tracePopupFocus: true });
      try {
        await React.act(async () =>
          fabric.renderer.render(
            <View testID="surface" collapsable={false}>
              <PortalHost>
                <ResolverPopup id={id} resolved={resolved} />
              </PortalHost>
            </View>,
            surface,
            null,
            true,
          ),
        );
        const reference = find("reference")!.tag;
        const close = find("close")!.tag;
        await mouseClick(reference);
        await packet();
        await frames.next();
        expect((await packet()).focus).toBe(find("child")!.tag);
        expect(resolved).toHaveBeenCalledTimes(0);
        if (id === "resolver-teardown") {
          await React.act(async () =>
            fabric.renderer.render(
              <View testID="surface" collapsable={false}>
                <PortalHost>
                  <Button testID="other">Other</Button>
                </PortalHost>
              </View>,
              surface,
              null,
              true,
            ),
          );
          expect(find("reference")).toBeUndefined();
          await frames.next();
          expect((await packet()).commands).toEqual([]);
          expect(resolved).toHaveBeenCalledTimes(0);
          return;
        }
        const firstChild = find("child")!.tag;
        await mouseClick(close);
        if (id === "resolver-reopen") {
          const nextChild = find("child")!.tag;
          expect(nextChild).not.toBe(firstChild);
          await packet();
          await frames.next();
          expect((await packet()).focus).toBe(nextChild);
          expect(resolved).toHaveBeenCalledTimes(0);
          return;
        }
        expect(find("floating")).toBeUndefined();
        const committed = await packet();
        await frames.next();
        await frames.next();
        const settled = await packet();
        expect(resolved).toHaveBeenCalledTimes(1);
        if (id === "resolver-false") {
          expect(committed.commands).toEqual([]);
          expect(settled.commands).toEqual([]);
          expect(settled.focus).not.toBe(reference);
        } else {
          expect(settled.focus).toBe(id === "1590" ? reference : find("other")!.tag);
        }
      } finally {
        write(id + "-trace", trace);
        write(id + "-" + index + "-send", { action: "done" });
      }
    },
    120_000,
  );
});
