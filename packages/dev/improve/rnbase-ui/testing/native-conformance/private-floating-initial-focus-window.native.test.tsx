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
import type { Host, Interaction } from "#popup-focus-dismiss-fixture";

const exchange = process.env.RNBASE_PRIVATE_FLOATING_INITIAL_FOCUS_EXCHANGE;
const stockFlags = process.env.RNBASE_PRIVATE_FLOATING_INITIAL_FOCUS_STOCK_FLAGS === "1";
const fabric = createPopupWindowHarness({ viewFocus: !stockFlags, imperativeEvents: !stockFlags });
const { Pressable, View } = require("react-native") as typeof import("react-native");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { Input } = require("@rnbase-ui/react/input") as typeof import("@rnbase-ui/react/input");
const { Radio } = require("@rnbase-ui/react/radio") as typeof import("@rnbase-ui/react/radio");
const { RadioGroup } =
  require("@rnbase-ui/react/radio-group") as typeof import("@rnbase-ui/react/radio-group");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const {
  FloatingFocusManager,
  NativeInitialFocusContext,
  useFloatingRootStore,
  useNativeOverlayFocusOwner,
  useDismiss,
  privateNative,
  holdFrames,
} = require("#floating-focus-replay-fixture") as typeof import("#floating-focus-replay-fixture");
const { mergeProps } =
  require("@rnbase-ui/react/merge-props") as typeof import("@rnbase-ui/react/merge-props");
const { FloatingPortal } = require("#private-floating-portal");
const { PopupTree, PopupTreeNode, usePopupNodeId } = privateNative<
  Pick<
    typeof import("#popup-focus-dismiss-fixture"),
    "PopupTree" | "PopupTreeNode" | "usePopupNodeId"
  >
>("utils/popups/tree/PopupTree.js");
type ClosePressProps = Pick<
  React.ComponentProps<typeof Button>,
  "onClick" | "onPointerDown" | "onPointerCancel"
>;
const { useOpenMethodTriggerProps } = privateNative<{
  useOpenMethodTriggerProps: (
    open: boolean,
    set: (type: Interaction) => void,
    trackPointer: boolean,
    trackNonPointer: boolean,
  ) => Required<ClosePressProps>;
}>("utils/popups/interactions/useOpenInteractionType.native.js");

const initialFocusCases = [
  { line: 208, title: "default behavior focuses first tabbable element", target: "one" },
  {
    line: 217,
    title: "default behavior focuses the checked radio in a named group",
    target: "radio-two",
  },
  { line: 226, title: "ref", target: "two" },
  {
    line: "first-eligible",
    title: "skips a disabled Button and focuses the first stock Pressable",
    target: "one",
  },
  { line: 234, title: "respects autoFocus", target: "input" },
] as const;
const returnFocusCase = {
  line: 705,
  title: "does not return focus while open when the reference changes",
  target: "one",
} as const;
const disabledCases = [
  { line: 1461, title: "true -> false", target: "floating" },
  { line: 1500, title: "when false", target: "floating" },
  {
    line: "cancel",
    title: "disabling before the opening frame cancels the pending focus",
    target: "floating",
  },
  {
    line: "opt-out",
    title: "explicit initialFocus false preserves focus on the reference",
    target: "floating",
  },
  {
    line: "nonmodal",
    title: "the empty nonmodal View leaves native input focus on the reference",
    target: "floating",
  },
  {
    line: "ineligible",
    title: "respects an explicitly nonfocusable empty View",
    target: "floating",
  },
  {
    line: "eligible",
    title: "explicit default focus reaches an eligible keyboard target",
    target: "floating",
  },
  {
    line: "negative-nonmodal",
    title: "leaves the negative-tab-index View outside the nonmodal focus order",
    target: "floating",
  },
  {
    line: "excluded",
    title: "focuses the negative-tab-index fallback when opening the empty modal",
    target: "floating",
  },
] as const;
const returnOptions = [
  { line: 270, title: "when true", target: "return-option" },
  { line: 289, title: "when false", target: "return-option" },
  { line: 302, title: "ref", target: "return-option" },
  {
    line: "return-enabled",
    title: "returns to the reference when returnFocus stays enabled",
    target: "return-option",
  },
  {
    line: "return-redirect",
    title: "preserves the outside editor focused by the closing caller",
    target: "return-option",
  },
  {
    line: "return-reenabled",
    title: "restores return focus after the option is re-enabled while open",
    target: "return-option",
  },
  {
    line: "return-caller-reference",
    title: "keeps deliberate focus on the reference while automatic return is disabled",
    target: "return-option",
  },
  {
    line: "return-caller-outside",
    title: "keeps an outside Button focused when the caller closes the modal",
    target: "return-option",
  },
] as const;
type ReturnOptionCase = (typeof returnOptions)[number];
const returnDialogs = [
  { line: 325, title: "always returns to the reference for nested elements", target: "nested" },
  {
    line: 373,
    title:
      "return to the first focusable descendent of the reference, if the reference is not focusable",
    target: "wrapped",
  },
  {
    line: "wrapped-last",
    title: "returns to the first eligible Button after another child opens the popup",
    target: "wrapped",
  },
] as const;
type ReturnDialogCase = (typeof returnDialogs)[number];
const modalCases = [
  {
    line: 1128,
    title: "fallback to floating element when it has no tabbable content",
    target: "empty-modal",
  },
  {
    line: "tabbable-fallback",
    title: "preserves a newly tabbable popup after releasing the empty-modal fallback",
    target: "empty-modal",
  },
  { line: 951, title: "when true", target: "tab" },
  { line: 982, title: "wraps focus within the same frame as the Tab", target: "tab" },
  { line: 1000, title: "when false", target: "tab" },
  {
    line: 1023,
    title: "closeOnFocusOut: false keeps a non-modal element open when focus leaves",
    target: "tab",
  },
  {
    line: "enable-trap",
    title: "starts wrapping after a mounted nonmodal popup becomes modal",
    target: "tab",
  },
  {
    line: "release-trap",
    title: "lets Tab leave after a mounted modal becomes nonmodal",
    target: "tab",
  },
  {
    line: "veto-tab",
    title: "keeps the popup and outside focus after a canceled focus-out",
    target: "tab",
  },
] as const;
type ModalCase = (typeof modalCases)[number];
const scenarios = [
  ...initialFocusCases,
  ...returnOptions,
  ...returnDialogs,
  returnFocusCase,
  ...disabledCases,
  ...modalCases,
] as const;
type Scenario = (typeof initialFocusCases)[number] | typeof returnFocusCase;
type DisabledCase = (typeof disabledCases)[number];
const { useClick } = privateNative<Pick<typeof import("#popup-focus-dismiss-fixture"), "useClick">>(
  "utils/popups/interactions/useClick.native.js",
);
const surface = 1;
const find = (id: string) => fabric.find(surface, id);

function InitiallyOpenEmptyModal({ disabled, tabbable }: { disabled: boolean; tabbable: boolean }) {
  const store = useFloatingRootStore({ open: true, onOpenChange() {} });
  const anchor = React.useCallback(
    (host: Host | null) => store.update({ anchorElement: host }),
    [store],
  );
  const floating = React.useCallback(
    (host: Host | null) => store.update({ positionerElement: host }),
    [store],
  );
  return (
    <>
      <Button testID="reference" ref={anchor}>
        Reference
      </Button>
      <FloatingFocusManager store={store} modal disabled={disabled}>
        <View testID="floating" ref={floating} tabIndex={tabbable ? 0 : -1} collapsable={false} />
      </FloatingFocusManager>
    </>
  );
}

function DisabledFixture({ scenario }: { scenario: DisabledCase }) {
  const [open, setOpen] = React.useState(false);
  const [disabled, setDisabled] = React.useState(
    scenario.line === 1461 || scenario.line === "cancel",
  );
  const store = useFloatingRootStore({ open, onOpenChange: setOpen });
  const click = useClick(store);
  useNativeOverlayFocusOwner(store, open);
  const anchor = React.useCallback(
    (host: Host | null) => store.update({ anchorElement: host }),
    [store],
  );
  const floating = React.useCallback(
    (host: Host | null) => store.update({ positionerElement: host }),
    [store],
  );
  return (
    <View testID="state" nativeID={String(open)} collapsable={false}>
      <View
        {...(scenario.line === 1500
          ? click.reference
          : { onClick: () => setOpen((value) => !value) })}
        testID="reference"
        role="button"
        focusable
        ref={anchor}
      />
      <Button testID="toggle" onClick={() => setDisabled((value) => !value)}>
        Toggle
      </Button>
      {open && (
        <FloatingFocusManager
          store={store}
          disabled={disabled}
          modal={scenario.line !== "nonmodal" && scenario.line !== "negative-nonmodal"}
          initialFocus={
            scenario.line === "eligible" ? true : scenario.line === "opt-out" ? false : undefined
          }
          openInteractionType={scenario.line === "eligible" ? "keyboard" : undefined}
        >
          <View
            ref={floating}
            testID="floating"
            role={scenario.line === 1461 ? "dialog" : undefined}
            collapsable={false}
            focusable={scenario.line === "ineligible" ? false : undefined}
            tabIndex={
              scenario.line === "eligible"
                ? 0
                : scenario.line === "excluded" || scenario.line === "negative-nonmodal"
                  ? -1
                  : undefined
            }
          />
        </FloatingFocusManager>
      )}
    </View>
  );
}

function ReturnDialog({
  scenario,
  inner = false,
  changes,
}: {
  scenario: ReturnDialogCase;
  inner?: boolean;
  changes: [string, boolean, string][];
}) {
  const [open, setOpen] = React.useState(false);
  const [candidates] = React.useState(() => new Set<Host>());
  const nodeId = usePopupNodeId();
  const id = (name: string) => (inner ? "inner-" + name : name);
  const store = useFloatingRootStore({
    open,
    nodeId,
    onOpenChange(next, details) {
      changes.push([inner ? "inner" : "outer", next, details.reason]);
      if (!details.isCanceled) setOpen(next);
    },
  });
  useNativeOverlayFocusOwner(store, open);
  const click = useClick(store);
  const [interaction, setInteraction] = React.useState<Interaction>();
  const opener = useOpenMethodTriggerProps(open, setInteraction, true, true);
  const dismiss = useDismiss(store, { bubbles: false });
  const anchor = React.useCallback(
    (host: Host | null) => store.update({ anchorElement: host }),
    [store],
  );
  const floating = React.useCallback(
    (host: Host | null) => store.update({ positionerElement: host }),
    [store],
  );
  return (
    <PopupTreeNode id={nodeId}>
      <View testID={id("state")} nativeID={String(open)} collapsable={false}>
        {!inner && <Button testID="before">Before</Button>}
        {scenario.target === "nested" ? (
          <Button
            {...mergeProps<typeof Button>(click.reference, opener)}
            ref={anchor}
            testID={id("reference")}
          >
            Open
          </Button>
        ) : (
          <View
            {...click.reference}
            ref={anchor}
            testID="wrapper"
            focusable={false}
            collapsable={false}
          >
            {scenario.line === "wrapped-last" && (
              <Button disabled testID="disabled-reference">
                Disabled
              </Button>
            )}
            <Button {...opener} testID="reference">
              Open
            </Button>
            {scenario.line === "wrapped-last" && (
              <Button {...opener} testID="later">
                Later
              </Button>
            )}
          </View>
        )}
        {!inner && <View testID="after" focusable collapsable={false} />}
        {open && (
          <FloatingPortal store={store}>
            <NativeInitialFocusContext.Provider value={candidates}>
              <FloatingFocusManager
                store={store}
                openInteractionType={interaction}
                initialFocusCandidates={candidates}
                initialFocusViaScope
              >
                <View
                  {...dismiss.floating}
                  ref={floating}
                  testID={id("floating")}
                  collapsable={false}
                >
                  {scenario.target === "nested" && !inner && (
                    <ReturnDialog inner scenario={scenario} changes={changes} />
                  )}
                  <Button testID={id("close")} onClick={() => setOpen(false)}>
                    Close
                  </Button>
                </View>
              </FloatingFocusManager>
            </NativeInitialFocusContext.Provider>
          </FloatingPortal>
        )}
      </View>
    </PopupTreeNode>
  );
}

function ButtonPopupFixture({
  line,
  suppress,
  changes,
}: {
  line: ReturnOptionCase["line"] | ModalCase["line"];
  changes: [string, boolean, string][];
  suppress: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [interaction, setInteraction] = React.useState<Interaction>();
  const triggerProps = useOpenMethodTriggerProps(open, setInteraction, true, true);
  const skipReturn =
    (suppress && line !== "enable-trap" && line !== "release-trap") ||
    line === 289 ||
    line === "return-caller-reference";
  const [candidates] = React.useState(() => new Set<Host>());
  const editor = React.useRef<React.ComponentRef<typeof Input>>(null);
  const store = useFloatingRootStore({
    open,
    onOpenChange(next, details) {
      if (line === "veto-tab") details.cancel();
      changes.push(["popup", next, details.reason]);
      if (!details.isCanceled) setOpen(next);
    },
  });
  useNativeOverlayFocusOwner(store, open);
  const anchor = React.useCallback(
    (host: Host | null) => store.update({ anchorElement: host }),
    [store],
  );
  const floating = React.useCallback(
    (host: Host | null) => store.update({ positionerElement: host }),
    [store],
  );
  return (
    <View testID="state" nativeID={String(open)} collapsable={false}>
      {(line === 302 || line === "return-redirect") && (
        <>
          <Input testID="before" showSoftInputOnFocus={false} />
          <Input testID="focus-target" ref={editor} showSoftInputOnFocus={false} />
          <Input testID="after" showSoftInputOnFocus={false} />
        </>
      )}
      <Button
        ref={anchor}
        testID="reference"
        {...triggerProps}
        onClick={(event) => {
          triggerProps.onClick(event);
          setOpen(!open);
        }}
      >
        Open
      </Button>
      {open && (
        <NativeInitialFocusContext.Provider value={candidates}>
          <FloatingFocusManager
            store={store}
            initialFocusCandidates={candidates}
            initialFocusViaScope
            openInteractionType={interaction}
            modal={
              line === "enable-trap"
                ? suppress
                : line === "release-trap"
                  ? !suppress
                  : line !== 1000 && line !== 1023 && line !== "veto-tab"
            }
            closeOnFocusOut={line === 1023 ? false : undefined}
            returnFocus={line === 302 ? editor : skipReturn ? false : undefined}
          >
            <View ref={floating} testID="floating" role="dialog" collapsable={false}>
              <Button testID="one">close</Button>
              <Button testID="two">confirm</Button>
              <Button
                testID="three"
                onClick={() => {
                  if (line === "return-redirect") editor.current?.focus();
                  setOpen(false);
                }}
              >
                x
              </Button>
            </View>
          </FloatingFocusManager>
        </NativeInitialFocusContext.Provider>
      )}
      <Button testID="last">outside</Button>
    </View>
  );
}

function Fixture({ scenario, useSecond }: { scenario: Scenario; useSecond: boolean }) {
  const [open, setOpen] = React.useState(false);
  const explicit = React.useRef<Host>(null);
  const store = useFloatingRootStore({ open, onOpenChange: setOpen });
  const click = useClick(store);
  useNativeOverlayFocusOwner(store, open);
  const anchor = React.useCallback(
    (host: Host | null) => store.update({ anchorElement: host }),
    [store],
  );
  const floating = React.useCallback(
    (host: Host | null) => store.update({ positionerElement: host }),
    [store],
  );
  return (
    <View testID="state" nativeID={String(open)} collapsable={false}>
      {scenario.line === 705 ? (
        <>
          <Button ref={useSecond ? undefined : anchor} testID="reference" {...click.reference}>
            First
          </Button>
          <Button ref={useSecond ? anchor : undefined} testID="second-reference">
            Second
          </Button>
        </>
      ) : (
        <Button ref={anchor} testID="reference" onClick={() => setOpen(true)}>
          Open
        </Button>
      )}
      {open && (
        <FloatingFocusManager
          store={store}
          initialFocus={scenario.line === 226 ? explicit : undefined}
        >
          <View ref={floating} testID="floating" collapsable={false}>
            {scenario.line === 217 ? (
              <>
                <RadioGroup defaultValue="checked" name="group">
                  <Radio.Root value="unchecked" testID="radio-one" />
                  <Radio.Root value="checked" testID="radio-two" />
                </RadioGroup>
                <Button testID="after-radio">After</Button>
              </>
            ) : (
              <>
                {scenario.line === "first-eligible" ? (
                  <>
                    <Button testID="disabled-first" disabled>
                      Unavailable
                    </Button>
                    <Pressable testID="one" focusable onPress={() => {}} />
                  </>
                ) : (
                  <Button testID="one">One</Button>
                )}
                {scenario.line !== 705 && (
                  <Button ref={explicit} testID="two">
                    Two
                  </Button>
                )}
                <Button testID="close" onClick={() => setOpen(false)}>
                  Close
                </Button>
                {scenario.line === 234 && (
                  <Input autoFocus testID="input" showSoftInputOnFocus={false} />
                )}
              </>
            )}
          </View>
        </FloatingFocusManager>
      )}
    </View>
  );
}

type Reading = {
  before: number;
  beforeCommands: number;
  focus: number;
  focusClass: string | null;
  focusTimeline: [phase: string, from: number, to: number][];
  genericKeys: boolean;
  imperativeFocus: boolean;
  imperativeEvents: boolean;
  events: { tag: number; type: string; payload: object }[];
  rejectedCommands: unknown[];
  windowFocused: boolean;
};

function write(name: string, value: unknown) {
  const file = join(exchange!, `${name}.json`);
  writeFileSync(`${file}.tmp`, JSON.stringify(value));
  renameSync(`${file}.tmp`, file);
}

async function read(name: string): Promise<Reading> {
  const file = join(exchange!, `${name}.json`);
  const deadline = Date.now() + 60_000;
  while (!existsSync(file) && Date.now() < deadline) await wait(10);
  return JSON.parse(readFileSync(file, "utf8"));
}

beforeAll(() => {
  if (exchange) write("scenarios", { ids: scenarios.map(({ line }) => String(line)) });
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.dispatchCommand.mockClear();
  fabric.reset();
});

async function verify(
  scenario: Scenario | DisabledCase | ReturnOptionCase | ReturnDialogCase | ModalCase,
) {
  const { line, target } = scenario;
  const frames = holdFrames();
  const trace: object[] = [];
  const changes: [string, boolean, string][] = [];
  let nodes = new Map<number, PopupWindowNode>();
  let index = 0;

  async function render(useSecond = false, tabbable = false) {
    await React.act(async () =>
      fabric.renderer.render(
        <View testID="surface" collapsable={false}>
          <PortalHost>
            {scenario.target === "empty-modal" ? (
              <InitiallyOpenEmptyModal disabled={useSecond} tabbable={tabbable} />
            ) : scenario.target === "floating" ? (
              <DisabledFixture scenario={scenario} />
            ) : scenario.target === "wrapped" || scenario.target === "nested" ? (
              <PopupTree>
                <ReturnDialog scenario={scenario} changes={changes} />
              </PopupTree>
            ) : scenario.target === "return-option" || scenario.target === "tab" ? (
              <ButtonPopupFixture line={scenario.line} suppress={useSecond} changes={changes} />
            ) : (
              <Fixture scenario={scenario} useSecond={useSecond} />
            )}
          </PortalHost>
        </View>,
        surface,
        null,
        true,
      ),
    );
  }

  async function packet(label: string, action?: string, target?: number, key?: string) {
    const previous = nodes;
    nodes = new Map();
    const tree = projectPopupWindow(find("surface")!, nodes, ["autoFocus"]);
    const commands = takePopupFocusCommands(fabric);
    const name = `${line}-${index++}`;
    write(`${name}-send`, { tree, commands, action, target, key });
    const result = await read(`${name}-receive`);
    await fabric.dispatchBatch(
      result.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag) ?? previous.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    const state = {
      label,
      action,
      target,
      ...result,
      commands,
      changes: [...changes],
      open: find("state")?.props?.nativeID,
    };
    trace.push(state);
    expect(state.rejectedCommands).toEqual([]);
    expect(state.windowFocused).toBe(true);
    return state;
  }

  write(`${line}-plan`, { initialFocusReplay: true, tracePopupFocus: true });
  try {
    await render();
    const reference = find(line === "wrapped-last" ? "later" : "reference")!.tag;
    if (target === "empty-modal") {
      const popup = find("floating")!.tag;
      await packet("mount initially open modal");
      await frames.next();
      expect((await packet("focus the empty popup")).focus).toBe(popup);
      for (const key of ["Tab", "Shift+Tab"]) {
        expect((await packet("dispatch down", "key-down", undefined, key)).focus).toBe(popup);
        expect((await packet("dispatch up", "key-up", undefined, key)).focus).toBe(popup);
      }
      const tabbable = line === "tabbable-fallback";
      if (tabbable) {
        await render(false, true);
        expect(await packet("make the active fallback a tab stop", undefined, popup)).toMatchObject(
          { focus: popup, targetFocusable: true },
        );
      }
      await render(true, tabbable);
      await packet("disable the manager");
      await packet("focus reference", "focus-from-touch", reference);
      expect(await packet("inspect the released popup", undefined, popup)).toMatchObject({
        targetFocusable: tabbable,
        focus: reference,
      });
      const next = await packet("Tab with the modal disabled", "key-down", reference, "Tab");
      if (tabbable) expect(next.focus).toBe(popup);
      else expect(next.focus).not.toBe(popup);
      await packet("finish released Tab", "key-up", undefined, "Tab");
      expect(find("floating")!.tag).toBe(popup);
      return;
    }
    const start = await packet("focus original reference", "focus-from-touch", reference);
    expect(start).toMatchObject({
      focus: reference,
      genericKeys: !stockFlags,
      imperativeFocus: !stockFlags,
      imperativeEvents: !stockFlags,
      open: "false",
      commands: [],
    });
    if (target === "nested") {
      async function mouseOpen(tag: number) {
        await packet("mouse down on opener", "mouse-down", tag);
        await packet("mouse release on opener", "mouse-up", tag);
        await packet("mount dialog");
        await frames.next();
        await packet("settle dialog focus");
      }
      await mouseOpen(reference);
      const inner = find("inner-reference")!.tag;
      await mouseOpen(inner);
      expect(find("inner-close")).toBeDefined();
      const outside = find("after")!.tag;
      for (const [owner, nextFocus] of [
        ["inner", inner],
        ["outer", reference],
      ] as const) {
        const down = await packet("outside down closes " + owner, "mouse-down", outside);
        expect(down.events).toContainEqual(
          expect.objectContaining({ tag: outside, type: "topPointerDown" }),
        );
        expect(find(owner === "inner" ? "inner-close" : "close")).toBeUndefined();
        expect(changes.at(-1)).toEqual([owner, false, "outside-press"]);
        if (owner === "inner") expect(find("close")).toBeDefined();
        await packet("outside release", "mouse-up", outside);
        await frames.next();
        await frames.next();
        expect((await packet("return from " + owner)).focus).toBe(nextFocus);
      }
      expect(changes.map(([owner, open]) => [owner, open])).toEqual([
        ["outer", true],
        ["inner", true],
        ["inner", false],
        ["outer", false],
      ]);
      return;
    }
    if (target === "wrapped") {
      const first = find("reference")!.tag;
      const wrapper = find("wrapper")!;
      expect(wrapper.props?.focusable).toBe(false);
      expect(await packet("inspect nonfocusable reference", undefined, wrapper.tag)).toMatchObject({
        targetShown: true,
        targetFocusable: false,
        focus: reference,
      });
      expect((await packet("Enter down", "key-down", reference, "Enter")).open).toBe("false");
      expect((await packet("Enter release", "key-up", reference, "Enter")).open).toBe("true");
      await packet("mount opened portal");
      const close = find("close")!.tag;
      await frames.next();
      expect((await packet("focus inside portal")).focus).toBe(close);
      await packet("Escape down", "key-down", close, "Escape");
      await packet("Escape release", "key-up", close, "Escape");
      expect(find("close")).toBeUndefined();
      const detached = await packet("detach popup");
      expect(detached.commands).toContainEqual({
        tag: expect.any(Number),
        name: "focusPopupView",
        args: [first],
      });
      await frames.next();
      await frames.next();
      expect(await packet("settled wrapper return")).toMatchObject({ focus: first, open: "false" });
      return;
    }
    if (target === "tab") {
      await packet("open from the reference", "view-click", reference);
      const popup = find("floating")!.tag;
      const first = find("one")!.tag;
      await packet("mount popup");
      await frames.next();
      expect((await packet("initial focus")).focus).toBe(first);
      if (line === "enable-trap" || line === "release-trap") {
        await render(true);
        expect(find("floating")?.tag).toBe(popup);
        expect((await packet("change the live modal policy")).focus).toBe(first);
      }
      if (line === 982 || line === "enable-trap") {
        const third = find("three")!.tag;
        expect((await packet("focus last inside button", "focus-from-touch", third)).focus).toBe(
          third,
        );
      }
      const path =
        line === 951
          ? ["two", "three", "one", "-three", "-two", "-one", "-three", "one"]
          : line === 982 || line === "enable-trap"
            ? ["one", "-three"]
            : ["two", "three", "last"];
      for (const step of path) {
        const reverse = step.startsWith("-");
        const id = reverse ? step.slice(1) : step;
        const expected = find(id)!.tag;
        const key = reverse ? "Shift+Tab" : "Tab";
        const down = await packet(key + " to " + id, "key-down", undefined, key);
        const up = await packet("release " + key, "key-up", undefined, key);
        expect(down.focus).toBe(expected);
        expect(down.focusTimeline).toEqual([["action", down.before, expected]]);
        expect(up.focus).toBe(expected);
        if (id !== "last") expect(find("floating")?.tag).toBe(popup);
      }
      await frames.next();
      const dismissed = line === 1000 || line === "release-trap";
      expect(changes).toEqual(
        dismissed || line === "veto-tab" ? [["popup", false, "focus-out"]] : [],
      );
      expect(find("floating")?.tag).toBe(dismissed ? undefined : popup);
      expect((await packet("settled focus")).focus).toBe(
        find(line === 951 ? "one" : line === 982 || line === "enable-trap" ? "three" : "last")!.tag,
      );
      return;
    }
    if (target === "return-option") {
      const external = find("focus-target")?.tag;
      async function click(
        tag: number,
        mouse = process.env.RNBASE_PRIVATE_FLOATING_INITIAL_FOCUS_MOUSE === "1",
      ) {
        if (!mouse) {
          const clicked = await packet("stock click", "view-click", tag);
          expect(clicked.events).toContainEqual(expect.objectContaining({ tag, type: "topClick" }));
          return clicked;
        }
        const down = await packet("mouse down", "mouse-down", tag);
        expect(down.events).toContainEqual(
          expect.objectContaining({ tag, type: "topPointerDown" }),
        );
        const up = await packet("mouse release", "mouse-up", tag);
        expect(up.events).toContainEqual(expect.objectContaining({ tag, type: "topClick" }));
        return up;
      }
      expect((await click(reference)).open).toBe("true");
      const first = find("one")!.tag;
      const second = find("two")!.tag;
      const popup = find("floating")!.tag;
      await packet("mount popup");
      await frames.next();
      expect(await packet("default first focus")).toMatchObject({ focus: first, open: "true" });
      if (line === 270 || line === "return-reenabled") {
        expect((await packet("focus second button", "focus-from-touch", second)).focus).toBe(
          second,
        );
        await render(true);
        await frames.next();
        expect(await packet("disable the return policy while open")).toMatchObject({
          focus: second,
          commands: [],
          focusTimeline: [],
          open: "true",
        });
        expect(find("floating")?.tag).toBe(popup);
        if (line === "return-reenabled") {
          await render(false);
          await frames.next();
          expect(await packet("re-enable return while open")).toMatchObject({
            focus: second,
            focusTimeline: [],
            commands: [],
            open: "true",
          });
        }
      }
      const callerFocus =
        line === "return-caller-reference"
          ? reference
          : line === "return-caller-outside"
            ? find("last")!.tag
            : undefined;
      if (callerFocus !== undefined) {
        expect(
          (await packet("focus caller target before removal", "focus-from-touch", callerFocus))
            .focus,
        ).toBe(callerFocus);
      }
      // A View click activates Close without taking focus from the caller's target.
      const close = find("three")!.tag;
      const closed = callerFocus !== undefined ? await click(close, false) : await click(close);
      expect(closed.open).toBe("false");
      expect(find("floating")).toBeUndefined();
      const unmounted = await packet("unmount popup");
      await frames.next();
      await frames.next();
      const after = await packet("settled return");
      expect(after.open).toBe("false");
      if (line === "return-caller-outside") {
        expect(after.focus).toBe(callerFocus);
      } else if (line === 302 || line === "return-redirect") {
        expect(after).toMatchObject({
          focus: external,
          focusClass: "ReactEditText",
        });
      } else if (
        line === "return-enabled" ||
        line === "return-reenabled" ||
        line === "return-caller-reference"
      ) {
        expect(after.focus).toBe(reference);
      } else {
        for (const step of [unmounted, after]) {
          expect(step.focus).not.toBe(reference);
          expect(step.focusTimeline.map(([, , to]) => to)).not.toContain(reference);
          expect(step.commands).toEqual([]);
        }
      }
      return;
    }
    if (line === 705) {
      await packet("mouse down on the first trigger", "mouse-down", reference);
    }
    const clicked =
      line === 705
        ? await packet("release opens the first trigger", "mouse-up", reference)
        : await packet("stock opening click", "view-click", reference);
    expect(clicked).toMatchObject({
      focus: line === 705 ? -1 : reference,
      open: "true",
      commands: [],
    });
    expect(clicked.events).toContainEqual(
      expect.objectContaining({ tag: reference, type: "topClick" }),
    );
    const selected = find(target)!.tag;
    const popup = find("floating")!.tag;
    if (scenario.target === "floating") {
      expect(await packet("mount empty popup")).toMatchObject({ focus: reference, commands: [] });
      if (line === 1461 || line === "cancel") {
        await frames.next();
        expect(await packet("disabled manager leaves focus on the reference")).toMatchObject({
          focus: reference,
          commands: [],
        });
        const toggle = find("toggle")!.tag;
        const enabled = await packet("enable the open manager", "view-click", toggle);
        expect(enabled.events).toContainEqual(
          expect.objectContaining({ tag: toggle, type: "topClick" }),
        );
        expect(find("floating")?.tag).toBe(popup);
        if (line === "cancel") {
          await packet("disable before the queued frame", "view-click", toggle);
        }
      }
      await frames.next();
      const result = await packet("apply the queued frame");
      const expectsFocus =
        line === 1461 || line === 1500 || line === "eligible" || line === "excluded";
      expect(result).toMatchObject({
        open: "true",
        focus: expectsFocus ? popup : reference,
        commands: expectsFocus
          ? [
              {
                tag: expect.any(Number),
                name: "focusPopupView",
                args: line === "excluded" ? [popup, true] : [popup],
              },
            ]
          : [],
      });
      await frames.next();
      expect(await packet("same popup after another frame")).toMatchObject({
        open: "true",
        focus: result.focus,
        commands: [],
      });
      expect(find("floating")?.tag).toBe(popup);
      return;
    }
    if (line === 217) {
      expect(find("radio-one")!.props?.accessibilityState?.checked).toBe(false);
      expect(find("radio-two")!.props?.accessibilityState?.checked).toBe(true);
    }
    if (line === 234) expect(find(target)?.props).toMatchObject({ autoFocus: true });
    const held = await packet("mount popup before the first frame");
    expect(held).toMatchObject({ focus: line === 234 ? selected : clicked.focus, commands: [] });
    expect(held.focusTimeline).toEqual(line === 234 ? [["mount", reference, selected]] : []);

    await frames.next();
    const focused = await packet("apply the first frame's focus policy");
    if (line === 705) {
      const second = find("second-reference")!.tag;
      expect(await packet("focus the inside child", "focus-from-touch", selected)).toMatchObject({
        focus: selected,
        commands: [],
      });
      await render(true);
      await frames.next();
      await frames.next();
      expect(await packet("swap the reference while open")).toMatchObject({
        focus: selected,
        open: "true",
        commands: [],
        focusTimeline: [],
      });
      expect(find("reference")?.tag).toBe(reference);
      expect(find("second-reference")?.tag).toBe(second);
      expect(find("floating")?.tag).toBe(popup);
      expect(find(target)?.tag).toBe(selected);
      const close = find("close")!.tag;
      const down = await packet("mouse down on the inside Close", "mouse-down", close);
      expect(down).toMatchObject({
        focus: -1,
        open: "true",
        commands: [],
        focusTimeline: [["action", selected, -1]],
      });
      expect(down.events).toContainEqual(
        expect.objectContaining({ tag: close, type: "topPointerDown" }),
      );
      const up = await packet("mouse up closes the popup", "mouse-up", close);
      expect(up).toMatchObject({
        focus: -1,
        open: "false",
        commands: [],
      });
      expect(up.events).toContainEqual(expect.objectContaining({ tag: close, type: "topClick" }));
      expect(find("floating")).toBeUndefined();
      expect(await packet("apply return focus to the live reference")).toMatchObject({
        focus: second,
        focusClass: "ReactViewGroup",
        open: "false",
        commands: [{ tag: expect.any(Number), name: "focusPopupView", args: [second] }],
        focusTimeline: [["commands", -1, second]],
      });
      await frames.next();
      await frames.next();
      expect(await packet("after return focus")).toMatchObject({
        focus: second,
        commands: [],
        focusTimeline: [],
      });
    } else {
      expect(focused).toMatchObject({
        focus: selected,
        focusClass: line === 234 ? "ReactEditText" : "ReactViewGroup",
      });
      if (line === 234) {
        expect(focused.commands).toEqual([]);
      } else {
        const [command] = focused.commands;
        expect(focused.commands).toHaveLength(1);
        expect(command).toEqual(
          command?.name === "focus"
            ? { tag: selected, name: "focus", args: [] }
            : { tag: expect.any(Number), name: "focusPopupView", args: [selected] },
        );
      }
      expect(focused.focusTimeline).toEqual(
        line === 234 ? [] : [["commands", held.focus, selected]],
      );

      await frames.next();
      await frames.next();
      expect(await packet("after initial focus settles")).toMatchObject({
        focus: selected,
        commands: [],
        focusTimeline: [],
      });
      expect(find("floating")?.tag).toBe(popup);
    }
  } finally {
    write(`${line}-trace`, trace);
    write(`${line}-${index}-send`, { action: "done" });
  }
}

describe("FloatingFocusManager › JSDOM-only coverage", () => {
  describe("prop: initialFocus", () => {
    (exchange ? test : test.skip).each(initialFocusCases)("$title", verify, 120_000);
  });
  describe("prop: returnFocus", () => {
    (exchange ? test : test.skip).each(returnOptions)("$title", verify, 120_000);
    (exchange ? test : test.skip).each(returnDialogs)("$title", verify, 120_000);
    (exchange ? test : test.skip)(returnFocusCase.title, () => verify(returnFocusCase), 120_000);
  });
  describe("prop: disabled", () => {
    (exchange ? test : test.skip).each(disabledCases)("$title", verify, 120_000);
  });
  describe("prop: modal", () => {
    (exchange ? test : test.skip).each(modalCases)("$title", verify, 120_000);
  });
});
