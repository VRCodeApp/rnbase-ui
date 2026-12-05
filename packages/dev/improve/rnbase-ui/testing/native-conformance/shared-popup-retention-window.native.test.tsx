import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import type { FabricHost } from "@-/dev.improve.rnbase-ui.testing.native";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

const exchangeTimeout = Number(process.env.RNBASE_POPUP_RETENTION_TIMEOUT_MS ?? 150_000);
const packetTimeout = Math.max(30_000, exchangeTimeout - 120_000);
jest.setTimeout(exchangeTimeout + packetTimeout);

const fabric = createPopupWindowHarness({ getBoundingClientRect: () => [24, 48, 144, 48] });
const { registerSharedHelper } = require("#shared-upstream") as typeof import("#shared-upstream");
const { Animated, Text, View } = require("react-native") as typeof import("react-native");
const { AlertDialog } =
  require("@rnbase-ui/react/alert-dialog") as typeof import("@rnbase-ui/react/alert-dialog");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { Popover } =
  require("@rnbase-ui/react/popover") as typeof import("@rnbase-ui/react/popover");
const { PreviewCard } =
  require("@rnbase-ui/react/preview-card") as typeof import("@rnbase-ui/react/preview-card");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");
const { Tooltip } =
  require("@rnbase-ui/react/tooltip") as typeof import("@rnbase-ui/react/tooltip");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const families = { AlertDialog, Dialog, Menu, Popover, PreviewCard, Select, Tooltip };
type ControlledMode =
  | "entry"
  | "entry-unregistered"
  | "entry-interrupted"
  | "exit"
  | "exit-unretained"
  | "exit-native-select"
  | "kept"
  | "kept-unreleased";
type Mode = "control" | "retain" | ControlledMode;
const { popupCompletionWindowCases } = require("#shared-selection") as {
  popupCompletionWindowCases: Record<Mode, string>;
};
const modes = Object.keys(popupCompletionWindowCases) as Mode[];
const exchange = process.env.RNBASE_POPUP_RETENTION_EXCHANGE!;
const filter = new RegExp(process.env.RNBASE_POPUP_RETENTION_FILTER ?? ".");
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const wallTime = Date.now;

type Actions = { close(): void; unmount(): void };
type Details = { reason: string; preventUnmountOnClose(): void };
type Enter = (complete: () => void) => () => void;
type State = { open: boolean; transitionStatus?: string };
type Props = import("react-native").ViewProps;
type Fixture = {
  alwaysMounted?: boolean | "only-after-open";
  triggerMouseAction: "click" | "hover";
  createComponent(props: {
    root: {
      defaultOpen?: boolean;
      open?: boolean;
      actionsRef: React.RefObject<Actions | null>;
      onOpenChange(open: boolean, details: Details): void | Promise<void>;
      onOpenChangeComplete(open: boolean): void;
    };
    trigger: { testID: string };
    portal?: { keepMounted: true };
    popup: {
      testID: string;
      ref?: React.Ref<FabricHost>;
      onEnter?: Enter;
      render(props: Props, state: State): React.ReactElement;
    };
  }): React.ReactElement;
};
type Frame = {
  focus: number;
  before: number;
  focusAncestors: number[];
  focusClass: string | null;
  windowFocused: boolean;
  genericKeys: boolean;
  closeAttached: boolean;
  closeShown: boolean;
  observedHosts?: Record<
    number,
    { identity: number; attached: boolean; shown: boolean; alpha: number }
  >;
  events: { tag: number; type: string; payload: { key?: string; focusedTag?: number } }[];
};

function write(name: string, value: unknown) {
  const file = join(exchange, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

async function read(name: string, timeout: number): Promise<Frame> {
  const file = join(exchange, name + ".json");
  const deadline = wallTime() + timeout;
  while (!existsSync(file) && wallTime() < deadline) {
    await wait(10);
  }
  return JSON.parse(readFileSync(file, "utf8"));
}

function AnimatedPopup({
  host,
  running,
  opacity,
  onEnd,
  toValue = 0,
  duration = 200,
}: {
  host: Props;
  running: boolean;
  opacity: InstanceType<typeof Animated.Value>;
  onEnd: (result: { finished: boolean }) => void;
  toValue?: number;
  duration?: number;
}) {
  React.useEffect(() => {
    if (!running) return undefined;
    const animation = Animated.timing(opacity, {
      toValue,
      duration,
      useNativeDriver: false,
    });
    animation.start(onEnd);
    return () => animation.stop();
  }, [duration, onEnd, opacity, running, toValue]);
  const { children, style, ...props } = host;
  return (
    <Animated.View {...props} style={[style, { opacity }]}>
      {typeof children === "string" ? <Text>{children}</Text> : children}
    </Animated.View>
  );
}

const selected = Object.keys(families).flatMap((family) =>
  modes
    .filter((mode) => mode !== "exit-native-select" || family === "Select")
    .map((mode) => family + "-" + mode)
    .filter((id) => filter.test(id)),
);

beforeAll(() => write("scenarios", { ids: selected }));
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

async function replay(
  config: Fixture,
  family: string,
  id: string,
  retain: boolean,
  fullTitle: string,
) {
  const actionsRef = React.createRef<Actions>();
  const calls: unknown[] = [];
  const complete: boolean[] = [];
  const states: State[] = [];
  const opacity = new Animated.Value(1);
  const samples: number[] = [];
  const listener = opacity.addListener(({ value }) => samples.push(value));
  const animationEnds: boolean[] = [];
  const onEnd = ({ finished }: { finished: boolean }) => animationEnds.push(finished);
  const trace: unknown[] = [];
  let nodes = new Map<number, PopupWindowNode>();
  let step = 0;
  let openedTag: number | undefined;

  async function packet(action?: string, target?: number) {
    const prefix = id + "-" + step++;
    const previous = nodes;
    nodes = new Map();
    const tree = projectPopupWindow(find("surface")!, nodes);
    const commands = takePopupFocusCommands(fabric);
    write(prefix + "-send", { tree, commands, action, target, closeTag: openedTag });
    let frame!: Frame;
    await React.act(async () => {
      frame = await read(prefix + "-receive", step === 1 ? exchangeTimeout : packetTimeout);
    });
    await fabric.dispatchBatch(
      frame.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag) ?? previous.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    trace.push({
      action,
      target,
      frame,
      popupTag: find("popup")?.tag ?? null,
      state: states.at(-1),
      calls: calls.slice(),
      complete: complete.slice(),
      opacity: samples.at(-1) ?? 1,
    });
    return frame;
  }

  write(id + "-plan", { tracePopupFocus: true });
  try {
    await React.act(async () =>
      fabric.renderer.render(
        <View testID="surface">
          <View testID="outside-focus" focusable />
          <PortalHost>
            {config.createComponent({
              root: {
                defaultOpen: true,
                actionsRef,
                async onOpenChange(open, details) {
                  calls.push(["request", open, details.reason]);
                  if (!open) {
                    await Promise.resolve();
                    if (retain) details.preventUnmountOnClose();
                    calls.push(["resumed", retain]);
                  }
                },
                onOpenChangeComplete(open) {
                  complete.push(open);
                },
              },
              trigger: { testID: "trigger" },
              ...(config.alwaysMounted && { portal: { keepMounted: true } }),
              popup: {
                testID: "popup",
                render(host, state) {
                  states.push({
                    open: state.open,
                    transitionStatus: state.transitionStatus,
                  });
                  return (
                    <AnimatedPopup
                      host={
                        state.open &&
                        (config.triggerMouseAction === "hover" || family.endsWith("Dialog"))
                          ? { ...host, focusable: true }
                          : host
                      }
                      running={state.transitionStatus === "ending"}
                      opacity={opacity}
                      onEnd={onEnd}
                    />
                  );
                },
              },
            })}
          </PortalHost>
        </View>,
        surface,
        null,
        true,
      ),
    );
    openedTag = find("popup")?.tag;
    const initiallyOpen = states.at(-1)?.open;
    const mounted = await packet();
    await packet("focus", openedTag);
    const focused = await packet();
    const beforeClose = complete.slice();
    const down = await packet("escape-down");
    const up = await packet("escape-up");
    const ending = await packet();
    const stateAfterEscape = states.at(-1);
    await React.act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 400));
    });
    const settled = await packet();
    const afterWait = complete.slice();
    const settledTag = find("popup")?.tag;
    const settledStatus = settledTag === undefined ? undefined : states.at(-1)?.transitionStatus;
    const settledAnimationEnds = animationEnds.slice();
    if (retain) await React.act(async () => actionsRef.current!.unmount());
    const released = await packet();

    expect(initiallyOpen).toBe(true);
    expect(mounted.closeShown).toBe(true);
    expect(focused.windowFocused).toBe(true);
    expect(focused.focusAncestors).toContain(openedTag);
    expect(down.before).toBe(focused.focus);
    const scopedEscapes = [...down.events, ...up.events].filter(
      ({ type, payload }) => type === "topHardwareKey" && payload.key === "Escape",
    );
    expect(scopedEscapes.map(({ payload }) => payload.focusedTag)).toEqual([focused.focus]);
    expect(calls).toEqual([
      ["request", false, "escape-key"],
      ["resumed", retain],
    ]);
    expect(settled.windowFocused).toBe(true);
    expect(beforeClose).not.toContain(false);

    if (retain) {
      expect(stateAfterEscape).toEqual({ open: false, transitionStatus: "ending" });
      expect(ending.closeAttached).toBe(true);
      expect(settled.closeAttached).toBe(true);
      expect(settledTag).toBe(openedTag);
      expect(settledStatus).toBe("ending");
      expect(settledAnimationEnds).toEqual([true]);
      expect(samples.some((value) => value > 0 && value < 1)).toBe(true);
      expect(samples.at(-1)).toBe(0);
      expect(afterWait).toEqual(beforeClose);
    } else {
      expect(settled.closeShown).toBe(false);
      expect(settledStatus).not.toBe("ending");
      expect(afterWait).toEqual([...beforeClose, false]);
    }
    expect(released.closeShown).toBe(false);
    expect(complete).toEqual([...beforeClose, false]);
  } finally {
    opacity.removeListener(listener);
    write(id + "-" + step + "-send", { action: "done" });
    write(id + "-summary", {
      title: retain ? fullTitle : "ordinary Escape control",
      trace,
      openedTag,
      states,
      calls,
      complete,
      animationEnds,
      samples,
    });
  }
}

async function replayControlled(
  config: Fixture,
  id: string,
  mode: ControlledMode,
  fullTitle: string,
) {
  const entering = mode.startsWith("entry");
  const integrated = entering && mode !== "entry-unregistered";
  const kept = mode.startsWith("kept");
  const retain = !entering && mode !== "exit-unretained";
  const keepSelectHost = config.alwaysMounted && mode !== "exit-native-select";
  const duration = kept ? 150 : 200;
  const actionsRef = React.createRef<Actions>();
  const popupRef = React.createRef<FabricHost>();
  const opacity = new Animated.Value(entering ? 0 : 1);
  const changes: [boolean, string][] = [];
  const complete: boolean[] = [];
  const endings: boolean[] = [];
  const events: (string | boolean)[] = [];
  const trace: unknown[] = [];
  let cancelCompletion: (() => void) | undefined;
  let step = 0;
  let popupTag: number | undefined;

  const onEnter: Enter = (done) => {
    opacity.setValue(0);
    const animation = Animated.timing(opacity, { toValue: 1, duration, useNativeDriver: false });
    animation.start(({ finished }) => {
      endings.push(finished);
      events.push(finished ? "animation finished" : "animation canceled");
      if (finished) done();
      else cancelCompletion = done;
    });
    return () => animation.stop();
  };
  const finish = ({ finished }: { finished: boolean }) => {
    endings.push(finished);
    events.push(finished ? "animation finished" : "animation canceled");
    if (!entering && finished && mode !== "kept-unreleased") actionsRef.current!.unmount();
  };

  function App({ open }: { open: boolean }) {
    const [opened, setOpened] = React.useState(open);
    React.useEffect(() => {
      if (open) setOpened(true);
    }, [open]);
    return (
      <View testID="surface">
        <View testID="outside-focus" focusable />
        <PortalHost>
          {config.createComponent({
            root: {
              open,
              actionsRef,
              onOpenChange(next, details) {
                changes.push([next, details.reason]);
                if (retain && !next) details.preventUnmountOnClose();
              },
              onOpenChangeComplete(next) {
                complete.push(next);
                events.push(next);
              },
            },
            trigger: { testID: "trigger" },
            ...(kept || (keepSelectHost && opened && mode !== "exit-unretained")
              ? { portal: { keepMounted: true } }
              : {}),
            popup: {
              testID: "popup",
              ref: popupRef,
              ...(integrated && { onEnter }),
              render(host, state) {
                return (
                  <AnimatedPopup
                    host={host}
                    running={
                      entering ? !integrated && state.open : state.transitionStatus === "ending"
                    }
                    opacity={opacity}
                    toValue={entering ? 1 : 0}
                    duration={duration}
                    onEnd={finish}
                  />
                );
              },
            },
          })}
        </PortalHost>
      </View>
    );
  }

  const render = (open: boolean) =>
    React.act(async () => fabric.renderer.render(<App open={open} />, surface, null, true));
  const tick = (ms: number) => React.act(async () => jest.advanceTimersByTimeAsync(ms));
  async function observe(label: string) {
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface")!, nodes, ["opacity"]);
    const currentTag = find("popup")?.tag;
    const observed = [...new Set([popupTag, currentTag].filter((tag) => tag !== undefined))];
    const packet = `${id}-${step++}`;
    write(packet + "-send", {
      tree,
      commands: takePopupFocusCommands(fabric),
      closeTag: popupTag,
      observeHosts: observed,
      observeHostOpacity: true,
    });
    const frame = await read(packet + "-receive", step === 1 ? exchangeTimeout : packetTimeout);
    await fabric.dispatchBatch(
      frame.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    const host = popupTag === undefined ? undefined : frame.observedHosts?.[popupTag];
    trace.push({
      label,
      currentTag,
      host,
      closeAttached: frame.closeAttached,
      closeShown: frame.closeShown,
      opacity: find("popup")?.props?.opacity,
      events: events.slice(),
    });
    return { frame, host };
  }

  write(id + "-plan", { tracePopupFocus: true });
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
  try {
    await render(!entering);
    if (entering) {
      expect(find("popup")).toBeUndefined();
      await observe("initially closed");
      expect(complete).toEqual([]);
      await render(true);
    }
    popupTag = find("popup")!.tag;
    const openedRef = popupRef.current!;
    expect(openedRef.isConnected).toBe(true);
    const opened = await observe("popup mounted");
    expect(opened.host).toMatchObject({ attached: true, shown: true });
    expect(opened.host!.alpha).toBe(entering ? 0 : 1);
    const initialIdentity = opened.host!.identity;

    if (!entering) {
      expect(complete).toEqual([true]);
      if (retain) {
        await React.act(async () => actionsRef.current!.close());
        expect(changes).toEqual([[false, "imperative-action"]]);
        expect(popupRef.current).toBe(openedRef);
        expect(complete).toEqual([true]);
        expect(endings).toEqual([]);
      }
      await render(false);
    }

    await tick(80);
    const during = await observe("80 ms into the transition");
    if (mode === "exit-unretained") {
      expect(complete).toEqual([true, false]);
      expect(endings).not.toContain(true);
      expect(during.frame.closeShown).toBe(false);
      expect(during.frame.closeAttached).toBe(Boolean(config.alwaysMounted));
      await tick(duration);
      expect(complete).toEqual([true, false]);
      return;
    }
    expect(popupRef.current).toBe(openedRef);
    expect(during.host).toMatchObject({ identity: initialIdentity, attached: true, shown: true });
    expect(during.host!.alpha).toBeGreaterThan(0);
    expect(during.host!.alpha).toBeLessThan(1);
    expect(endings).toEqual([]);
    expect(complete).toEqual(entering && integrated ? [] : [true]);

    if (mode === "entry-interrupted") {
      await render(false);
      await tick(40);
      const interrupted = await observe("enter canceled by a close");
      expect(interrupted.frame.closeShown).toBe(false);
      expect(endings).toEqual([false]);
      expect(complete).toEqual([false]);
      await render(true);
      await React.act(async () => cancelCompletion!());
      await tick(80);
      expect(complete).toEqual([false]);
      await tick(duration);
      const reopenedTag = find("popup")!.tag;
      const reopened = await observe("reopened enter finished");
      expect(reopenedTag === popupTag).toBe(Boolean(config.alwaysMounted));
      expect(reopened.frame.observedHosts?.[reopenedTag]).toMatchObject({
        attached: true,
        shown: true,
        alpha: 1,
      });
      expect(popupRef.current?.isConnected).toBe(true);
      expect(endings).toEqual([false, true]);
      expect(complete).toEqual([false, true]);
      return;
    }

    await tick(duration - 80 + 32);
    const finished = await observe("animation finished");
    expect(endings).toEqual([true]);
    if (entering) {
      expect(finished.host).toMatchObject({
        identity: initialIdentity,
        attached: true,
        shown: true,
        alpha: 1,
      });
      expect(popupRef.current).toBe(openedRef);
      expect(complete).toEqual([true]);
      expect(events).toEqual(
        integrated ? ["animation finished", true] : [true, "animation finished"],
      );
      return;
    }

    if (mode === "kept-unreleased") {
      expect(complete).toEqual([true]);
      expect(finished.host).toMatchObject({
        identity: initialIdentity,
        attached: true,
        shown: true,
        alpha: 0,
      });
      expect(popupRef.current).toBe(openedRef);
      await React.act(async () => actionsRef.current!.unmount());
    }
    const released = await observe("exit released");
    expect(complete).toEqual([true, false]);
    expect(events).toEqual([true, "animation finished", false]);
    expect(released.frame.closeShown).toBe(false);
    if (kept || keepSelectHost) {
      expect(released.host).toMatchObject({
        identity: initialIdentity,
        attached: true,
        shown: false,
      });
      expect(popupRef.current).toBe(openedRef);
    } else {
      expect(released.frame.closeAttached).toBe(false);
      expect(openedRef.isConnected).toBe(false);
      expect(popupRef.current).toBeNull();
    }
  } finally {
    write(`${id}-${step}-send`, { action: "done" });
    write(id + "-summary", { title: fullTitle, trace, changes, complete, events, endings });
    jest.useRealTimers();
  }
}

for (const [family, components] of Object.entries(families)) {
  const folder = family.replace(/(\p{Ll})(\p{Lu})/gu, "$1-$2").toLowerCase();
  const file = "src/" + folder + "/root/" + family + "Root.test.tsx";
  const invocation = "<" + family + ".Root />" + (family === "Select" ? " › conformance" : "");
  registerSharedHelper(
    file,
    "popupConformanceTests",
    // The Fabric harness supplies native geometry for the stock public instance refs.
    { [family]: components, measuredRef() {} },
    {
      nativeFile: "shared-popup-completion.native.test.tsx",
      nativeOnly: true,
      registerNative(config: Fixture) {
        for (const mode of modes) {
          const id = family + "-" + mode;
          if (!selected.includes(id)) continue;
          const testTitle = popupCompletionWindowCases[mode];
          const fullTitle = [file, invocation, testTitle].join(" › ");
          test(testTitle, () =>
            mode === "retain" || mode === "control"
              ? replay(config, family, id, mode === "retain", fullTitle)
              : replayControlled(config, id, mode, fullTitle),
          );
        }
      },
    },
  );
}
