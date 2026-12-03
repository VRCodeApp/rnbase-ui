import * as React from "react";
import { act, isHiddenFromAccessibility, screen } from "@testing-library/react-native";
import { Animated, Text, type ViewProps } from "react-native";
import { AlertDialog } from "@rnbase-ui/react/alert-dialog";
import { Dialog } from "@rnbase-ui/react/dialog";
import { PortalHost } from "@rnbase-ui/react/host";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { Select } from "@rnbase-ui/react/select";
import { Tooltip } from "@rnbase-ui/react/tooltip";
import { flushOverlayCloseFocus, nativeClock } from "#overlay-fixture";
import { registerSharedHelper } from "#shared-upstream";

type Actions = { close(): void; unmount(): void };
type Details = { reason: string; preventUnmountOnClose(): void };
type Enter = (complete: () => void) => () => void;
type State = { open: boolean; transitionStatus?: string };
type Fixture = {
  createComponent: (props: {
    root: {
      open?: boolean;
      defaultOpen?: boolean;
      actionsRef: React.RefObject<Actions | null>;
      onOpenChangeComplete(open: boolean): void;
      onOpenChange?(open: boolean, details: Details): void | Promise<void>;
    };
    trigger: { "data-testid": string; delay?: number };
    portal?: { keepMounted: boolean };
    popup: {
      "data-testid": string;
      onEnter?: Enter;
      render(props: ViewProps, state: State): React.ReactElement;
    };
  }) => React.ReactElement;
  render: <Props extends object>(
    element: React.ReactElement<Props>,
  ) => Promise<{
    setProps: (props: Partial<Props>) => Promise<void>;
    user: { keyboard(sequence: string): Promise<void> };
  }>;
  triggerMouseAction: "click" | "hover";
  alwaysMounted?: boolean | "only-after-open";
  exitAnimation?: boolean;
};

const duration = 200;
const includeHiddenElements = { includeHiddenElements: true };
const popup = () => screen.getByTestId("popup", includeHiddenElements);
const queryPopup = () => screen.queryByTestId("popup", includeHiddenElements);
const entryTitle = "is called on open once the enter animation finishes";

function opacityAnimation(initial: number, toValue: number, milliseconds = duration) {
  const opacity = new Animated.Value(initial);
  const started = jest.fn();
  const ended = jest.fn();
  let progress = initial;
  const start: Enter = (complete) => {
    started();
    opacity.setValue(initial);
    progress = initial;
    const listener = opacity.addListener(({ value }) => {
      progress = value;
    });
    const animation = Animated.timing(opacity, {
      toValue,
      duration: milliseconds,
      useNativeDriver: false,
    });
    animation.start(({ finished }) => {
      opacity.removeListener(listener);
      ended(finished);
      if (finished) complete();
    });
    return () => animation.stop();
  };
  return { opacity, start, started, ended, value: () => progress };
}

type OpacityAnimation = ReturnType<typeof opacityAnimation>;

function Surface({
  host,
  opacity,
  animation,
  run,
  complete,
}: {
  host: ViewProps;
  opacity: Animated.Value | ReturnType<typeof Animated.multiply>;
  animation: OpacityAnimation;
  run: boolean;
  complete: () => void;
}) {
  React.useEffect(() => {
    if (run) return animation.start(complete);
    return undefined;
  }, [animation, complete, run]);
  const { style, children, ...props } = host;
  return (
    <Animated.View {...props} style={[style, { opacity }]}>
      {typeof children === "string" ? <Text>{children}</Text> : children}
    </Animated.View>
  );
}

const noop = () => {};

function scenario(
  { createComponent, triggerMouseAction, alwaysMounted }: Fixture,
  {
    entry,
    keepMounted: forceKeepMounted,
    exitDuration,
    retain,
    release,
  }: {
    entry: "integrated" | "independent" | "none";
    keepMounted?: boolean;
    exitDuration?: number;
    retain?: (details: Details) => void | Promise<void>;
    release?: boolean;
  },
) {
  const actionsRef = React.createRef<Actions>();
  const complete = jest.fn();
  const request = jest.fn((open: boolean, details: Details) => {
    if (!open) return retain?.(details);
    return undefined;
  });
  const enter = opacityAnimation(entry === "none" ? 1 : 0, 1);
  const exit = opacityAnimation(1, 0, exitDuration);
  const opacity = Animated.multiply(enter.opacity, exit.opacity);
  const finishExit = () => {
    if (release) actionsRef.current!.unmount();
  };

  function Popup({ open, defaultOpen }: { open?: boolean; defaultOpen?: boolean }) {
    const [hasOpened, setHasOpened] = React.useState(Boolean(open ?? defaultOpen));
    React.useEffect(() => {
      if (open) setHasOpened(true);
    }, [open]);
    const keepMounted =
      forceKeepMounted ||
      alwaysMounted === true ||
      (alwaysMounted === "only-after-open" && hasOpened);
    const contents = createComponent({
      root: {
        open,
        defaultOpen,
        actionsRef,
        onOpenChange: request,
        onOpenChangeComplete: complete,
      },
      trigger: { "data-testid": "trigger", ...(triggerMouseAction === "hover" && { delay: 0 }) },
      ...(keepMounted && { portal: { keepMounted } }),
      popup: {
        "data-testid": "popup",
        ...(entry === "integrated" && { onEnter: enter.start }),
        render(host, state) {
          const independent = entry === "independent";
          return (
            <Surface
              host={host}
              opacity={opacity}
              animation={independent ? enter : exit}
              run={independent ? state.open : state.transitionStatus === "ending"}
              complete={independent ? noop : finishExit}
            />
          );
        },
      },
    });
    return <PortalHost>{contents}</PortalHost>;
  }

  return { Popup, actionsRef, complete, enter, exit, request };
}

async function expectInFlight(animation: OpacityAnimation) {
  await nativeClock.tickAsync(80);
  expect(animation.started).toHaveBeenCalledTimes(1);
  expect(animation.value()).toBeGreaterThan(0);
  expect(animation.value()).toBeLessThan(1);
  expect(animation.ended).not.toHaveBeenCalled();
}

function registerNative(config: Fixture, verifyEntryCompatibility: boolean) {
  if (config.exitAnimation === false) throw new Error("Expected an animation source invocation");

  describe("Popup conformance", () => {
    nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });

    describe("prop: onOpenChangeComplete", () => {
      it("is not called on close when onOpenChange prevents unmounting after an await", async () => {
        const retained = jest.fn();
        const { Popup, actionsRef, complete, exit, request } = scenario(config, {
          entry: "none",
          async retain(details) {
            await Promise.resolve();
            details.preventUnmountOnClose();
            retained();
          },
        });
        const { user } = await config.render(<Popup defaultOpen />);
        const opened = popup();
        expect(opened).toBeVisible();
        const beforeClose = complete.mock.calls.slice();

        await user.keyboard("[Escape]");
        expect(request).toHaveBeenCalledTimes(1);
        expect(request).toHaveBeenCalledWith(
          false,
          expect.objectContaining({ reason: "escape-key" }),
        );
        expect(retained).toHaveBeenCalledTimes(1);
        expect(retained.mock.invocationCallOrder[0]).toBeGreaterThan(
          request.mock.invocationCallOrder[0]!,
        );
        expect(popup()).toBe(opened);
        expect(opened).toHaveProp("data-ending-style", "");

        await expectInFlight(exit);
        expect(popup()).toBe(opened);
        expect(complete.mock.calls).toEqual(beforeClose);
        await nativeClock.tickAsync(400 - 80);
        expect(exit.ended.mock.calls).toEqual([[true]]);
        expect(exit.value()).toBe(0);
        expect(popup()).toBe(opened);
        expect(complete.mock.calls).toEqual(beforeClose);
        expect(complete).not.toHaveBeenCalledWith(false);

        await act(() => actionsRef.current!.unmount());
        expect(complete.mock.calls).toEqual([...beforeClose, [false]]);
      });

      it(entryTitle, async () => {
        const { Popup, complete, enter, request } = scenario(config, { entry: "integrated" });
        const { setProps } = await config.render(<Popup open={false} />);
        expect(queryPopup()).toBeNull();
        expect(complete).not.toHaveBeenCalled();

        await setProps({ open: true });
        const opened = popup();
        await expectInFlight(enter);
        expect(popup()).toBe(opened);
        expect(opened).not.toHaveProp("onEnter");
        expect(complete).not.toHaveBeenCalled();

        await nativeClock.tickAsync(duration);
        expect(enter.ended.mock.calls).toEqual([[true]]);
        expect(enter.value()).toBe(1);
        expect(complete.mock.calls).toEqual([[true]]);
        expect(complete.mock.invocationCallOrder[0]).toBeGreaterThan(
          enter.ended.mock.invocationCallOrder[0]!,
        );
        expect(popup()).toBe(opened);
        expect(request).not.toHaveBeenCalled();
      });

      if (verifyEntryCompatibility) {
        it("completes open independently of a caller animation without registering onEnter", async () => {
          const { Popup, complete, enter } = scenario(config, { entry: "independent" });
          const { setProps } = await config.render(<Popup open={false} />);
          await setProps({ open: true });

          await expectInFlight(enter);
          expect(complete.mock.calls).toEqual([[true]]);
          await nativeClock.tickAsync(duration);
          expect(enter.ended.mock.calls).toEqual([[true]]);
          expect(complete.mock.invocationCallOrder[0]).toBeLessThan(
            enter.ended.mock.invocationCallOrder[0]!,
          );
          expect(complete.mock.calls).toEqual([[true]]);
        });

        it("cancels a running onEnter on close and completes the next entry", async () => {
          const { Popup, complete, enter } = scenario(config, { entry: "integrated" });
          const { setProps } = await config.render(<Popup open={false} />);
          await setProps({ open: true });
          await expectInFlight(enter);
          expect(complete).not.toHaveBeenCalled();

          await setProps({ open: false });
          expect(enter.ended.mock.calls).toEqual([[false]]);
          await nativeClock.tickAsync(duration);
          expect(complete.mock.calls).toEqual([[false]]);

          await setProps({ open: true });
          await nativeClock.tickAsync(80);
          expect(enter.started).toHaveBeenCalledTimes(2);
          expect(enter.value()).toBeGreaterThan(0);
          expect(enter.value()).toBeLessThan(1);
          expect(complete.mock.calls).toEqual([[false]]);
          await nativeClock.tickAsync(duration);
          expect(enter.ended.mock.calls).toEqual([[false], [true]]);
          expect(complete.mock.calls).toEqual([[false], [true]]);
        });
      }

      it("is called on close once the exit animation finishes", async () => {
        const { Popup, actionsRef, complete, exit, request } = scenario(config, {
          entry: "integrated",
          retain: (details) => details.preventUnmountOnClose(),
          release: true,
        });
        const { setProps } = await config.render(<Popup open />);
        const opened = popup();
        await nativeClock.tickAsync(duration + 32);
        expect(complete.mock.calls).toEqual([[true]]);

        // Arm the public retention API while the caller still controls open=true.
        await act(() => actionsRef.current!.close());
        expect(request).toHaveBeenCalledTimes(1);
        expect(request).toHaveBeenCalledWith(
          false,
          expect.objectContaining({ reason: "imperative-action" }),
        );
        expect(popup()).toBe(opened);
        expect(opened).toHaveProp("data-open", "");
        expect(exit.started).not.toHaveBeenCalled();

        await setProps({ open: false });
        expect(opened).toHaveProp("data-ending-style", "");
        await expectInFlight(exit);
        expect(popup()).toBe(opened);
        expect(complete.mock.calls).toEqual([[true]]);

        await nativeClock.tickAsync(duration);
        expect(exit.ended.mock.calls).toEqual([[true]]);
        expect(exit.value()).toBe(0);
        expect(complete.mock.calls).toEqual([[true], [false]]);
        expect(complete.mock.invocationCallOrder[1]).toBeGreaterThan(
          exit.ended.mock.invocationCallOrder[0]!,
        );
        if (config.alwaysMounted) {
          expect(popup()).toBe(opened);
          expect(isHiddenFromAccessibility(opened)).toBe(true);
        } else {
          expect(queryPopup()).toBeNull();
        }
        await act(() => actionsRef.current!.unmount());
        await nativeClock.tickAsync(duration);
        expect(complete.mock.calls).toEqual([[true], [false]]);
      });
    });

    describe("animations", () => {
      it("hides the kept-mounted popup once the exit animation finishes", async () => {
        const exitDuration = 150;
        const { Popup, actionsRef, complete, exit, request } = scenario(config, {
          entry: "none",
          keepMounted: !config.alwaysMounted,
          exitDuration,
          retain: (details) => details.preventUnmountOnClose(),
          release: true,
        });
        const { setProps } = await config.render(<Popup open />);
        const opened = popup();
        expect(opened).toHaveProp("data-open", "");
        expect(opened).toBeVisible();
        expect(isHiddenFromAccessibility(opened)).toBe(false);
        expect(exit.started).not.toHaveBeenCalled();

        await act(() => actionsRef.current!.close());
        expect(request).toHaveBeenCalledTimes(1);
        expect(opened).toHaveProp("data-open", "");
        await setProps({ open: false });
        expect(opened).toHaveProp("data-ending-style", "");
        await expectInFlight(exit);
        expect(popup()).toBe(opened);
        expect(opened).toBeVisible();
        expect(isHiddenFromAccessibility(opened)).toBe(false);
        expect(complete.mock.calls).toEqual([[true]]);

        await nativeClock.tickAsync(exitDuration);
        expect(exit.ended.mock.calls).toEqual([[true]]);
        expect(exit.value()).toBe(0);
        expect(popup()).toBe(opened);
        expect(isHiddenFromAccessibility(opened)).toBe(true);
        expect(opened).not.toHaveProp("data-ending-style");
        expect(complete.mock.calls).toEqual([[true], [false]]);
      });
    });
  });
}

afterAll(flushOverlayCloseFocus);

const newEntryParts = { PreviewCard, Select, Tooltip } satisfies Record<
  string,
  { Popup: React.ComponentType<{ onEnter?: Enter }> }
>;
const families = { AlertDialog, Dialog, Menu, Popover, ...newEntryParts };
for (const [part, components] of Object.entries(families)) {
  const folder = part.replace(/(\p{Ll})(\p{Lu})/gu, "$1-$2").toLowerCase();
  registerSharedHelper(
    `src/${folder}/root/${part}Root.test.tsx`,
    "popupConformanceTests",
    { [part]: components },
    {
      nativeOnly: true,
      registerNative: (config: Fixture) =>
        registerNative(config, Object.hasOwn(newEntryParts, part)),
    },
  );
}
