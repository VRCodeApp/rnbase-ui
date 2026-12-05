import * as React from "react";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { FabricHost } from "@-/dev.improve.rnbase-ui.testing.native";
import type { Dialog as DialogTypes } from "@rnbase-ui/react/dialog";
import type { ViewProps } from "react-native";
import { createPopupWindowHarness } from "#popup-window-fabric";

const fabric = createPopupWindowHarness({ getBoundingClientRect: () => [24, 48, 144, 48] });
const { Animated, Text, View } = require("react-native") as typeof import("react-native");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const arrangements = [
  "contained triggers",
  "detached triggers",
  "multiple detached triggers",
] as const;
const surface = 1;

type Arrangement = (typeof arrangements)[number];
type AnimationEntry = { finished: Promise<void> };
type Host = FabricHost & {
  getAnimations?: () => AnimationEntry[];
  hasAttribute?: unknown;
};
type Point = {
  label: string;
  elapsed: number;
  tag?: number;
  connected?: boolean;
  hidden: boolean;
  opacity?: number;
  events: string[];
};

let animationsDisabled: boolean | undefined;
const settings = globalThis as { BASE_UI_ANIMATIONS_DISABLED?: boolean | undefined };

beforeEach(() => {
  animationsDisabled = settings.BASE_UI_ANIMATIONS_DISABLED;
  settings.BASE_UI_ANIMATIONS_DISABLED = false;
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
});

afterEach(async () => {
  try {
    await React.act(async () => fabric.renderer.stopSurface(surface));
    fabric.reset();
  } finally {
    settings.BASE_UI_ANIMATIONS_DISABLED = animationsDisabled;
    jest.useRealTimers();
  }
});

function makeDialog(name: Arrangement, register: boolean) {
  const popupRef = React.createRef<Host>();
  const actionsRef = React.createRef<DialogTypes.Root.Actions>();
  const handle = Dialog.createHandle();
  const onOpenChange = jest.fn();
  const events: string[] = [];
  const complete = jest.fn((open: boolean) =>
    events.push(open ? "open complete" : "close complete"),
  );
  const trace: Point[] = [];
  const opacity = new Animated.Value(1);
  const start = Date.now();

  function AnimatedPopup({
    host,
    ending,
    open,
  }: {
    host: ViewProps;
    ending: boolean;
    open: boolean;
  }) {
    const active = React.useRef<AnimationEntry | null>(null);
    React.useLayoutEffect(() => {
      if (!register) return undefined;
      const view = popupRef.current!;
      Object.defineProperty(view, "getAnimations", {
        configurable: true,
        value() {
          events.push(active.current ? "discovered exit" : "discovered no animation");
          return active.current ? [active.current] : [];
        },
      });
      return () => {
        delete view.getAnimations;
      };
    }, []);

    React.useLayoutEffect(() => {
      if (open || !ending) {
        if (open) opacity.setValue(1);
        return undefined;
      }

      let resolve!: () => void;
      let reject!: () => void;
      const finished = new Promise<void>((done, cancel) => {
        resolve = done;
        reject = () => cancel(new Error("The native exit stopped"));
      });
      // The owner can be interrupted before discovery reads this promise.
      void finished.catch(() => {});
      active.current = { finished };

      const exit = Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: false });
      events.push("exit start");
      exit.start(({ finished: reachedEnd }) => {
        active.current = null;
        events.push(reachedEnd ? "exit finished" : "exit canceled");
        if (reachedEnd) resolve();
        else reject();
      });
      return () => exit.stop();
    }, [ending, open]);

    return <Animated.View {...host} style={[host.style, { opacity }]} />;
  }

  function App({ open }: { open: boolean }) {
    const detached = name !== "contained triggers";
    return (
      <View>
        <PortalHost>
          {detached && (
            <Dialog.Trigger testID="trigger" handle={handle}>
              Open
            </Dialog.Trigger>
          )}
          {name === "multiple detached triggers" && (
            <Dialog.Trigger testID="trigger-2" handle={handle}>
              Open another
            </Dialog.Trigger>
          )}
          <Dialog.Root
            open={open}
            modal={false}
            handle={detached ? handle : undefined}
            actionsRef={actionsRef}
            onOpenChange={onOpenChange}
            onOpenChangeComplete={complete}
          >
            {!detached && <Dialog.Trigger testID="trigger">Open</Dialog.Trigger>}
            <Dialog.Portal keepMounted>
              <Dialog.Popup
                ref={popupRef}
                testID="controlled-dialog"
                render={(host, state) => (
                  <AnimatedPopup
                    host={host}
                    open={state.open}
                    ending={state.transitionStatus === "ending"}
                  />
                )}
              >
                <Text>Dialog content</Text>
                <Dialog.Close>Close</Dialog.Close>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </PortalHost>
      </View>
    );
  }

  function observe(label: string) {
    const node = fabric.find(surface, "controlled-dialog");
    const props = node?.props as
      | (NonNullable<typeof node>["props"] & {
          display?: string;
          accessibilityElementsHidden?: boolean;
        })
      | undefined;
    const reading = {
      label,
      elapsed: Date.now() - start,
      tag: node?.tag,
      connected: popupRef.current?.isConnected,
      hidden: props?.display === "none" || props?.accessibilityElementsHidden === true,
      opacity: node?.props?.opacity,
      events: events.slice(),
    };
    trace.push(reading);
    return reading;
  }

  function save(id: string) {
    const out = process.env.RNBASE_DIALOG_CONTROLLED_EXIT_REPORT;
    if (out)
      writeFileSync(
        join(out, name.replaceAll(" ", "-") + "-" + id + ".json"),
        JSON.stringify(trace),
      );
  }

  const render = (open: boolean) =>
    React.act(async () => fabric.renderer.render(<App open={open} />, surface, null, true));
  const tick = (ms: number) => React.act(async () => jest.advanceTimersByTimeAsync(ms));

  return { render, tick, observe, save, complete, onOpenChange, events, actionsRef, popupRef };
}

describe("<Dialog.Root />", () => {
  describe.each(arrangements.map((name) => ({ name })))("when using $name", ({ name }) => {
    it("waits for the exit transition to finish before unmounting", async () => {
      const scene = makeDialog(name, true);
      try {
        await scene.render(true);
        await scene.tick(48);
        const opened = scene.observe("open");
        const host = scene.popupRef.current!;
        expect(opened).toMatchObject({ opacity: 1, connected: true, hidden: false });
        expect(typeof host.getRootNode).toBe("function");
        expect(host.hasAttribute).toBeUndefined();
        expect(typeof host.getAnimations).toBe("function");
        expect(scene.complete.mock.calls).toEqual([[true]]);

        await scene.render(false);
        const start = scene.observe("prop close");
        expect(start).toMatchObject({ tag: opened.tag, hidden: false, connected: true });
        expect(scene.popupRef.current).toBe(host);
        expect(scene.complete.mock.calls).toEqual([[true]]);
        expect(scene.onOpenChange).not.toHaveBeenCalled();

        await scene.tick(80);
        const intermediate = scene.observe("intermediate opacity");
        expect(intermediate).toMatchObject({ tag: opened.tag, hidden: false, connected: true });
        expect(intermediate.opacity).toBeGreaterThan(0);
        expect(intermediate.opacity).toBeLessThan(1);
        expect(scene.events).toContain("discovered exit");

        await scene.tick(119);
        expect(scene.observe("199 ms").hidden).toBe(false);
        expect(scene.events).not.toContain("exit finished");
        expect(scene.complete.mock.calls).toEqual([[true]]);

        await scene.tick(48);
        expect(scene.observe("after exit")).toMatchObject({
          tag: opened.tag,
          hidden: true,
          connected: true,
          opacity: 0,
        });
        expect(scene.popupRef.current).toBe(host);
        expect(scene.complete.mock.calls).toEqual([[true], [false]]);
        expect(scene.events.filter((event) => event === "exit finished")).toHaveLength(1);
        expect(scene.events.indexOf("exit finished")).toBeLessThan(
          scene.events.indexOf("close complete"),
        );
        expect(scene.onOpenChange).not.toHaveBeenCalled();
      } finally {
        scene.save("registered");
      }
    });

    it("hides a controlled close with an unadvertised Animated exit", async () => {
      const scene = makeDialog(name, false);
      try {
        await scene.render(true);
        const host = scene.popupRef.current!;
        const opened = scene.observe("open");
        expect(host.getAnimations).toBeUndefined();
        expect(scene.complete.mock.calls).toEqual([[true]]);
        await scene.render(false);
        expect(scene.observe("prop close without discovery")).toMatchObject({
          tag: opened.tag,
          hidden: true,
          connected: true,
        });
        expect(scene.popupRef.current).toBe(host);
        expect(scene.complete.mock.calls).toEqual([[true], [false]]);
        await scene.tick(240);
        expect(scene.events).not.toContain("exit finished");
        expect(scene.complete.mock.calls).toEqual([[true], [false]]);
        expect(scene.onOpenChange).not.toHaveBeenCalled();
      } finally {
        scene.save("unadvertised");
      }
    });

    it("keeps the same controlled dialog through a canceled exit and the next close", async () => {
      const scene = makeDialog(name, true);
      try {
        await scene.render(true);
        await scene.tick(48);
        const initial = scene.observe("open");
        const host = scene.popupRef.current!;
        await scene.render(false);
        await scene.tick(80);
        expect(scene.observe("mid-exit")).toMatchObject({ tag: initial.tag, hidden: false });
        await scene.render(true);
        await scene.tick(240);
        expect(scene.observe("reopened past original deadline")).toMatchObject({
          tag: initial.tag,
          connected: true,
          hidden: false,
          opacity: 1,
        });
        expect(scene.popupRef.current).toBe(host);
        expect(scene.events.filter((event) => event === "exit canceled")).toHaveLength(1);
        expect(scene.events.filter((event) => event === "exit start")).toHaveLength(1);
        expect(scene.events).not.toContain("exit finished");
        expect(scene.complete.mock.calls).toEqual([[true], [true]]);
        await scene.render(false);
        await scene.tick(248);
        expect(scene.observe("next close complete")).toMatchObject({
          tag: initial.tag,
          connected: true,
          hidden: true,
        });
        expect(scene.popupRef.current).toBe(host);
        expect(scene.events.filter((event) => event === "exit finished")).toHaveLength(1);
        expect(scene.complete.mock.calls).toEqual([[true], [true], [false]]);
        expect(scene.onOpenChange).not.toHaveBeenCalled();
      } finally {
        scene.save("interrupted");
      }
    });
  });

  it("reports explicit release of the registered controlled Dialog inline", async () => {
    const scene = makeDialog("multiple detached triggers", true);
    try {
      await scene.render(true);
      await scene.tick(48);
      const initial = scene.observe("open");
      await scene.render(false);
      await scene.tick(80);
      expect(scene.observe("mid-exit")).toMatchObject({ tag: initial.tag, hidden: false });
      await React.act(async () => {
        scene.actionsRef.current!.unmount();
        expect(scene.complete.mock.calls).toEqual([[true], [false]]);
      });
      await scene.tick(240);
      expect(scene.observe("released")).toMatchObject({
        tag: initial.tag,
        hidden: true,
        connected: true,
      });
      expect(scene.events.filter((event) => event === "exit canceled")).toHaveLength(1);
      expect(scene.events).not.toContain("exit finished");
      expect(scene.complete.mock.calls).toEqual([[true], [false]]);
      expect(scene.onOpenChange).not.toHaveBeenCalled();
    } finally {
      scene.save("inline-release");
    }
  });
});
