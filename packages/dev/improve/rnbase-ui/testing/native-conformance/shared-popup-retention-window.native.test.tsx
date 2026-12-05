import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

jest.setTimeout(180_000);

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
const title = "is not called on close when onOpenChange prevents unmounting after an await";
const group = "Popup conformance › prop: onOpenChangeComplete";
const modes = ["control", "retain"] as const;
const exchange = process.env.RNBASE_POPUP_RETENTION_EXCHANGE!;
const filter = new RegExp(process.env.RNBASE_POPUP_RETENTION_FILTER ?? ".");
const surface = 1;
const find = (id: string) => fabric.find(surface, id);

type Actions = { unmount(): void };
type Details = { reason: string; preventUnmountOnClose(): void };
type State = { open: boolean; transitionStatus?: string };
type Props = import("react-native").ViewProps;
type Fixture = {
  alwaysMounted?: boolean | "only-after-open";
  triggerMouseAction: "click" | "hover";
  createComponent(props: {
    root: {
      defaultOpen: boolean;
      actionsRef: React.RefObject<Actions | null>;
      onOpenChange(open: boolean, details: Details): Promise<void>;
      onOpenChangeComplete(open: boolean): void;
    };
    trigger: { testID: string };
    portal?: { keepMounted: true };
    popup: {
      testID: string;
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
  events: { tag: number; type: string; payload: { key?: string; focusedTag?: number } }[];
};

function write(name: string, value: unknown) {
  const file = join(exchange, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

async function read(name: string, timeout: number): Promise<Frame> {
  const file = join(exchange, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(file) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return JSON.parse(readFileSync(file, "utf8"));
}

function AnimatedPopup({
  host,
  status,
  opacity,
  onEnd,
}: {
  host: Props;
  status?: string;
  opacity: InstanceType<typeof Animated.Value>;
  onEnd: (result: { finished: boolean }) => void;
}) {
  React.useEffect(() => {
    if (status !== "ending") return undefined;
    const animation = Animated.timing(opacity, {
      toValue: 0,
      duration: 200,
      useNativeDriver: false,
    });
    animation.start(onEnd);
    return () => animation.stop();
  }, [onEnd, opacity, status]);
  const { children, style, ...props } = host;
  return (
    <Animated.View {...props} style={[style, { opacity }]}>
      {typeof children === "string" ? <Text>{children}</Text> : children}
    </Animated.View>
  );
}

const selected = Object.keys(families).flatMap((family) =>
  modes.map((mode) => family + "-" + mode).filter((id) => filter.test(id)),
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
      frame = await read(prefix + "-receive", step === 1 ? 150_000 : 30_000);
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
                      status={state.transitionStatus}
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
          const retain = mode === "retain";
          const fullTitle = [
            file,
            invocation,
            "Popup conformance",
            "prop: onOpenChangeComplete",
            title,
          ].join(" › ");
          test(
            group + " › " + (retain ? title : "ordinary Escape completes close without retention"),
            () => replay(config, family, id, retain, fullTitle),
          );
        }
      },
    },
  );
}
