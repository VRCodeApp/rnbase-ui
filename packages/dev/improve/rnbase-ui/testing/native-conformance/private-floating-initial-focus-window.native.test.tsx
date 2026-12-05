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
import type { DismissDetails, Host } from "#popup-focus-dismiss-fixture";

const exchange = process.env.RNBASE_PRIVATE_FLOATING_INITIAL_FOCUS_EXCHANGE;
const stockFlags = process.env.RNBASE_PRIVATE_FLOATING_INITIAL_FOCUS_STOCK_FLAGS === "1";
const fabric = createPopupWindowHarness({ viewFocus: !stockFlags, imperativeEvents: !stockFlags });
const { View } = require("react-native") as typeof import("react-native");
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
  privateNative,
  holdFrames,
} = require("#floating-focus-replay-fixture") as typeof import("#floating-focus-replay-fixture");
type ClosePressProps = Pick<
  React.ComponentProps<typeof Button>,
  "onClick" | "onPointerDown" | "onPointerCancel"
>;
const { useNativePopupClosePressProps } = privateNative<{
  useNativePopupClosePressProps: () => Required<ClosePressProps>;
}>("utils/popups/interactions/nativePopupItemMetadata.native.js");
const { createChangeEventDetails } = privateNative<{
  createChangeEventDetails: (
    reason: "close-press",
    event: Parameters<Required<ClosePressProps>["onClick"]>[0]["nativeEvent"],
  ) => DismissDetails;
}>("internals/createBaseUIEventDetails.js");

const initialFocusCases = [
  { line: 208, title: "default behavior focuses first tabbable element", target: "one" },
  {
    line: 217,
    title: "default behavior focuses the checked radio in a named group",
    target: "radio-two",
  },
  { line: 226, title: "ref", target: "two" },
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
    line: "excluded",
    title: "respects the empty View's explicit negative tab index",
    target: "floating",
  },
] as const;
const scenarios = [...initialFocusCases, returnFocusCase, ...disabledCases] as const;
type Scenario = (typeof initialFocusCases)[number] | typeof returnFocusCase;
type DisabledCase = (typeof disabledCases)[number];
const { useClick } = privateNative<{
  useClick: (store: ReturnType<typeof useFloatingRootStore>) => {
    reference: React.ComponentProps<typeof View>;
  };
}>("utils/popups/interactions/useClick.native.js");
const surface = 1;
const find = (id: string) => fabric.find(surface, id);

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
          modal={scenario.line !== "nonmodal"}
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
              scenario.line === "eligible" ? 0 : scenario.line === "excluded" ? -1 : undefined
            }
          />
        </FloatingFocusManager>
      )}
    </View>
  );
}

function Fixture({ scenario, useSecond }: { scenario: Scenario; useSecond: boolean }) {
  const [open, setOpen] = React.useState(false);
  const [candidates] = React.useState(() => new Set<Host>());
  const explicit = React.useRef<Host>(null);
  const store = useFloatingRootStore({ open, onOpenChange: setOpen });
  const closePress = useNativePopupClosePressProps();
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
          <Button
            ref={useSecond ? undefined : anchor}
            testID="reference"
            onClick={() => setOpen(true)}
          >
            First
          </Button>
          <Button ref={useSecond ? anchor : undefined} testID="second-reference">
            Second
          </Button>
        </>
      ) : (
        <View ref={anchor} testID="reference" focusable onClick={() => setOpen(true)} />
      )}
      {open && (
        <NativeInitialFocusContext.Provider value={candidates}>
          <FloatingFocusManager
            store={store}
            initialFocus={scenario.line === 226 ? explicit : undefined}
            initialFocusCandidates={candidates}
            initialFocusViaScope
            openInteractionType="keyboard"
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
                  <Button testID="one">One</Button>
                  {scenario.line !== 705 && (
                    <Button ref={explicit} testID="two">
                      Two
                    </Button>
                  )}
                  <Button
                    {...closePress}
                    testID="close"
                    onClick={(event) => {
                      closePress.onClick(event);
                      store.setOpen(
                        false,
                        createChangeEventDetails("close-press", event.nativeEvent),
                      );
                    }}
                  >
                    Close
                  </Button>
                  {scenario.line === 234 && (
                    <Input autoFocus testID="input" showSoftInputOnFocus={false} />
                  )}
                </>
              )}
            </View>
          </FloatingFocusManager>
        </NativeInitialFocusContext.Provider>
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

async function verify(scenario: Scenario | DisabledCase) {
  const { line, target } = scenario;
  const frames = holdFrames();
  const trace: object[] = [];
  let nodes = new Map<number, PopupWindowNode>();
  let index = 0;

  async function render(useSecond = false) {
    await React.act(async () =>
      fabric.renderer.render(
        <View testID="surface" collapsable={false}>
          <PortalHost>
            {scenario.target === "floating" ? (
              <DisabledFixture scenario={scenario} />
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

  async function packet(label: string, action?: string, target?: number) {
    const previous = nodes;
    nodes = new Map();
    const tree = projectPopupWindow(find("surface")!, nodes, ["autoFocus"]);
    const commands = takePopupFocusCommands(fabric);
    const name = `${line}-${index++}`;
    write(`${name}-send`, { tree, commands, action, target });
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
    const reference = find("reference")!.tag;
    const start = await packet("focus original reference", "focus-from-touch", reference);
    expect(start).toMatchObject({
      focus: reference,
      genericKeys: !stockFlags,
      imperativeFocus: !stockFlags,
      imperativeEvents: !stockFlags,
      open: "false",
      commands: [],
    });
    const clicked = await packet("stock opening click", "view-click", reference);
    expect(clicked).toMatchObject({ focus: reference, open: "true", commands: [] });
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
      const expectsFocus = line === 1461 || line === 1500 || line === "eligible";
      expect(result).toMatchObject({
        open: "true",
        focus: expectsFocus ? popup : reference,
        commands: expectsFocus
          ? [{ tag: expect.any(Number), name: "focusPopupView", args: [popup] }]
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
    expect(held).toMatchObject({ focus: line === 234 ? selected : reference, commands: [] });
    expect(held.focusTimeline).toEqual(line === 234 ? [["mount", reference, selected]] : []);

    await frames.next();
    const focused = await packet("apply the first frame's focus policy");
    expect(focused).toMatchObject({
      focus: selected,
      focusClass: line === 234 ? "ReactEditText" : "ReactViewGroup",
    });
    expect(focused.commands).toEqual(
      line === 234 ? [] : [{ tag: expect.any(Number), name: "focusPopupView", args: [selected] }],
    );
    expect(focused.focusTimeline).toEqual(line === 234 ? [] : [["commands", reference, selected]]);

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
      expect((await packet("focus the inside Close", "focus-from-touch", close)).focus).toBe(close);
      const down = await packet("mouse down on the inside Close", "mouse-down", close);
      expect(down).toMatchObject({
        focus: -1,
        open: "true",
        commands: [],
        focusTimeline: [["action", close, -1]],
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
    (exchange ? test : test.skip)(returnFocusCase.title, () => verify(returnFocusCase), 120_000);
  });
  describe("prop: disabled", () => {
    (exchange ? test : test.skip).each(disabledCases)("$title", verify, 120_000);
  });
});
