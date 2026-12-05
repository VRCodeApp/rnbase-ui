import * as React from "react";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { Field } from "@rnbase-ui/react/field";
import { PortalHost } from "@rnbase-ui/react/host";
import { Popover } from "@rnbase-ui/react/popover";
import { Radio } from "@rnbase-ui/react/radio";
import { RadioGroup } from "@rnbase-ui/react/radio-group";
import { useStableCallback } from "@rnbase-ui/utils/useStableCallback";
import { act, render, screen } from "@testing-library/react-native";
import { Animated, View, type ViewProps } from "react-native";
import { nativeClock } from "#overlay-fixture";

jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Components/View/View");

nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });

type Host = React.ComponentRef<typeof View>;
type NativeAnimation = NonNullable<React.ComponentProps<typeof Field.Error>["onExit"]>;
type UseNativeAnimation = (
  animation: NativeAnimation | undefined,
  complete: () => void,
  onPendingChange?: (pending: boolean) => void,
  options?: { batchCompletion: boolean },
) => void;
// Exercise the shipped animation owner without adding a public export.
const { useNativeAnimation } = jest.requireActual<{ useNativeAnimation: UseNativeAnimation }>(
  "../../../../../../npm/@rnbase-ui/react/dist/native/internals/useNativeAnimation.native.js",
);
const { useAnimationsFinished } = jest.requireActual<{
  useAnimationsFinished: (
    ref: React.RefObject<Host | null>,
  ) => (complete: () => void, signal?: AbortSignal) => void;
}>("../../../../../../npm/@rnbase-ui/react/dist/native/internals/useAnimationsFinished");
const hidden = { includeHiddenElements: true };

function motion(
  opacity: Animated.Value,
  toValue: number,
  duration: number,
  settle: (result: boolean, complete: () => void) => void = (finished, complete) => {
    if (finished) complete();
  },
) {
  const ended = jest.fn<void, [boolean]>();
  const cleanUp = jest.fn();
  const run = jest.fn((complete: () => void) => {
    const animation = Animated.timing(opacity, { toValue, duration, useNativeDriver: false });
    animation.start(({ finished }) => {
      ended(finished);
      settle(finished, complete);
    });
    return () => {
      cleanUp();
      animation.stop();
    };
  });
  return { run, ended, cleanUp };
}

function Surface({
  host,
  opacity,
  scale,
}: {
  host: ViewProps;
  opacity: Animated.Value;
  scale?: Animated.Value;
}) {
  const { style, ...props } = host;
  return (
    <Animated.View {...props} style={[style, { opacity }, scale && { transform: [{ scale }] }]} />
  );
}

type PresenceProps = {
  kind?: "checkbox" | "radio" | "field";
  id: string;
  open: boolean;
  opacity: Animated.Value;
  scale?: Animated.Value;
  onEnter?: NativeAnimation;
  onExit?: NativeAnimation;
  hostRef?: React.Ref<Host>;
};

function Presence({
  kind = "field",
  id,
  open,
  opacity,
  scale,
  onEnter,
  onExit,
  hostRef,
}: PresenceProps) {
  const props = {
    testID: id,
    onEnter,
    onExit,
    render: (host: ViewProps) => <Surface host={host} opacity={opacity} scale={scale} />,
  };
  switch (kind) {
    case "checkbox":
      return (
        <Checkbox.Root checked={open}>
          <Checkbox.Indicator {...props} ref={hostRef} />
        </Checkbox.Root>
      );
    case "radio":
      return (
        <RadioGroup value={open ? "selected" : null}>
          <Radio.Root value="selected">
            <Radio.Indicator {...props} ref={hostRef} />
          </Radio.Root>
        </RadioGroup>
      );
    case "field":
      return (
        <Field.Root>
          <Field.Control />
          <Field.Error {...props} ref={hostRef} match={open} />
        </Field.Root>
      );
  }
}

function IndependentMotion({
  infinite,
  onFrame,
  ...props
}: Omit<PresenceProps, "scale"> & {
  infinite: "iteration count" | "duration";
  onFrame?: (state: { value: number }) => void;
}) {
  const [scale] = React.useState(() => new Animated.Value(1));
  React.useEffect(() => {
    const listener = onFrame && scale.addListener(onFrame);
    const timing = Animated.timing(scale, {
      toValue: 2,
      duration: infinite === "duration" ? Infinity : 160,
      useNativeDriver: false,
      isInteraction: false,
    });
    const background = infinite === "duration" ? timing : Animated.loop(timing);
    background.start();
    return () => {
      if (listener) scale.removeListener(listener);
      background.stop();
    };
  }, [infinite, onFrame, scale]);
  return <Presence {...props} scale={scale} />;
}

function expectEnding(id: string) {
  const host = screen.getByTestId(id, hidden);
  expect(host).toHaveProp("data-ending-style", "");
  expect(host).not.toHaveProp("onExit");
  return host;
}

function OwnedHost({
  id,
  opacity,
  animation,
  complete,
  batch,
}: {
  id: string;
  opacity: Animated.Value;
  animation?: NativeAnimation;
  complete: () => void;
  batch?: boolean;
}) {
  useNativeAnimation(animation, complete, undefined, batch ? { batchCompletion: true } : undefined);
  return <Animated.View testID={id} style={{ opacity }} />;
}

describe("native animation completion", () => {
  it.each(["finish", "cancel"] as const)(
    "releases the owned finite exit on caller %s while an independent loop is running",
    async (completion) => {
      const opacity = new Animated.Value(1);
      const frames = jest.fn();
      // This owner treats either stock Animated result as terminal.
      const exit = motion(opacity, 0, 160, (_finished, complete) => complete());
      const tree = (open: boolean) => (
        <IndependentMotion
          infinite="iteration count"
          onFrame={frames}
          id="error"
          open={open}
          opacity={opacity}
          onExit={exit.run}
        />
      );
      const mounted = await render(tree(true));
      await mounted.rerender(tree(false));
      const host = expectEnding("error");
      await nativeClock.tickAsync(64);
      expect(screen.getByTestId("error")).toBe(host);
      expect(host.props.style.transform[0].scale).toBeGreaterThan(1);
      expect(host.props.style.opacity).toBeGreaterThan(0);
      expect(host.props.style.opacity).toBeLessThan(1);
      expect(exit.ended).not.toHaveBeenCalled();

      if (completion === "cancel") await act(() => opacity.stopAnimation());
      else await nativeClock.tickAsync(112);
      expect(exit.ended.mock.calls).toEqual([[completion === "finish"]]);
      expect(exit.cleanUp).not.toHaveBeenCalled();
      expect(screen.queryByTestId("error", hidden)).toBeNull();
    },
  );

  it.each(["iteration count", "duration"] as const)(
    "releases a host without an owned exit while an independent animation has infinite %s",
    async (infinite) => {
      const opacity = new Animated.Value(1);
      const frames = jest.fn();
      const tree = (open: boolean) => (
        <IndependentMotion
          infinite={infinite}
          onFrame={frames}
          id="error"
          open={open}
          opacity={opacity}
        />
      );
      const mounted = await render(tree(true));
      const host = screen.getByTestId("error");
      await nativeClock.tickAsync(64);
      if (infinite === "iteration count")
        expect(host.props.style.transform[0].scale).toBeGreaterThan(1);
      else expect(host).toHaveStyle({ transform: [{ scale: 1 }] });
      expect(frames).toHaveBeenCalled();

      await mounted.rerender(tree(false));
      expect(screen.queryByTestId("error", hidden)).toBeNull();
    },
  );

  it("waits for an explicitly supplied replacement after stopping the old exit", async () => {
    const opacity = new Animated.Value(1);
    const initial = motion(opacity, 0, 80, (_finished, complete) => complete());
    const replacement = motion(opacity, 0, 200);
    const tree = (open: boolean, onExit: NativeAnimation) => (
      <IndependentMotion
        infinite="iteration count"
        id="error"
        open={open}
        opacity={opacity}
        onExit={onExit}
      />
    );
    const mounted = await render(tree(true, initial.run));
    await mounted.rerender(tree(false, initial.run));
    const host = expectEnding("error");
    await nativeClock.tickAsync(32);
    await mounted.rerender(tree(false, replacement.run));
    expect(initial.cleanUp).toHaveBeenCalledTimes(1);
    expect(initial.ended.mock.calls).toEqual([[false]]);
    expect(initial.ended.mock.invocationCallOrder[0]).toBeLessThan(
      replacement.run.mock.invocationCallOrder[0]!,
    );
    await act(() => initial.run.mock.calls[0]![0]());

    await nativeClock.tickAsync(80);
    expect(expectEnding("error")).toBe(host);
    expect(replacement.ended).not.toHaveBeenCalled();
    await nativeClock.tickAsync(144);
    expect(replacement.ended.mock.calls).toEqual([[true]]);
    expect(screen.queryByTestId("error", hidden)).toBeNull();
  });

  it("uses fallback removal when the caller withdraws the canceled exit without replacing it", async () => {
    const opacity = new Animated.Value(1);
    const exit = motion(opacity, 0, 80);
    const tree = (open: boolean, onExit?: NativeAnimation) => (
      <Presence id="error" open={open} opacity={opacity} onExit={onExit} />
    );
    const mounted = await render(tree(true, exit.run));
    await mounted.rerender(tree(false, exit.run));
    const host = expectEnding("error");
    await act(() => opacity.stopAnimation());
    await nativeClock.tickAsync(160);
    expect(exit.ended.mock.calls).toEqual([[false]]);
    expect(expectEnding("error")).toBe(host);

    await mounted.rerender(tree(false));
    expect(exit.cleanUp).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("error", hidden)).toBeNull();
  });

  it("restores an indicator's animated opacity when its retained exit is interrupted", async () => {
    const opacity = new Animated.Value(1);
    const enter = motion(opacity, 1, 80);
    const exit = motion(opacity, 0, 160, (_finished, complete) => complete());
    const tree = (open: boolean) => (
      <Presence
        kind="checkbox"
        id="indicator"
        open={open}
        opacity={opacity}
        onEnter={enter.run}
        onExit={exit.run}
      />
    );
    const mounted = await render(tree(true));
    const host = screen.getByTestId("indicator");
    expect(enter.run).not.toHaveBeenCalled();
    await mounted.rerender(tree(false));
    await nativeClock.tickAsync(64);
    expect(host.props.style.opacity).toBeGreaterThan(0);
    expect(host.props.style.opacity).toBeLessThan(1);

    await mounted.rerender(tree(true));
    expect(exit.ended.mock.calls).toEqual([[false]]);
    expect(screen.getByTestId("indicator")).toBe(host);
    expect(host).not.toHaveProp("data-ending-style");
    expect(host).not.toHaveProp("onEnter");
    expect(enter.run).toHaveBeenCalledTimes(1);
    expect(exit.ended.mock.invocationCallOrder[0]).toBeLessThan(
      enter.run.mock.invocationCallOrder[0]!,
    );
    await act(() => exit.run.mock.calls[0]![0]());
    await nativeClock.tickAsync(128);
    expect(enter.ended.mock.calls).toEqual([[true]]);
    expect(screen.getByTestId("indicator")).toBe(host);
    expect(host).toHaveStyle({ opacity: 1 });
  });

  it.each([
    {
      name: "remove both hosts in one React commit when delivered together",
      duration: 32,
      counts: [0],
    },
    {
      name: "remove hosts in separate React commits when delivered in separate turns",
      duration: 160,
      counts: [1, 0],
    },
  ])("opted-in exits $name", async ({ duration, counts }) => {
    const hosts = new Map<string, Host>();
    const commits: number[] = [];
    const refs = ["checkbox", "radio"].map((id) => (host: Host | null) => {
      if (host) hosts.set(id, host);
      else hosts.delete(id);
    });
    const checkbox = new Animated.Value(1);
    const radio = new Animated.Value(1);
    const first = motion(checkbox, 0, 32);
    const second = motion(radio, 0, duration);
    const tree = (open: boolean) => (
      <React.Profiler id="indicators" onRender={() => commits.push(hosts.size)}>
        <Presence
          kind="checkbox"
          id="checkbox"
          open={open}
          opacity={checkbox}
          onExit={first.run}
          hostRef={refs[0]}
        />
        <Presence
          kind="radio"
          id="radio"
          open={open}
          opacity={radio}
          onExit={second.run}
          hostRef={refs[1]}
        />
      </React.Profiler>
    );
    const mounted = await render(tree(true));
    const original = [...hosts.values()];
    expect(original).toHaveLength(2);
    await mounted.rerender(tree(false));
    expectEnding("checkbox");
    expectEnding("radio");
    expect([...hosts.values()]).toEqual(original);
    commits.length = 0;
    const batchedUpdates = jest.spyOn(
      jest.requireActual<typeof import("react-native")>("react-native"),
      "unstable_batchedUpdates",
    );

    await nativeClock.tickAsync(48);
    expect(first.ended.mock.calls).toEqual([[true]]);
    expect(batchedUpdates).toHaveBeenCalledTimes(1);
    expect(hosts.has("checkbox")).toBe(false);
    if (duration > 48) {
      expect(second.ended).not.toHaveBeenCalled();
      expect(expectEnding("radio")).toBeOnTheScreen();
      expect(commits).toContain(1);
      await nativeClock.tickAsync(128);
    }
    expect(second.ended.mock.calls).toEqual([[true]]);
    expect(batchedUpdates).toHaveBeenCalledTimes(counts.length);
    expect([...new Set(commits.filter((count) => count !== 2))]).toEqual(counts);
    expect(commits.filter((count) => count === 0)).toHaveLength(1);
    expect(screen.queryByTestId("checkbox", hidden)).toBeNull();
    expect(screen.queryByTestId("radio", hidden)).toBeNull();
  });

  it("skips a queued completion when its animation owner is interrupted before the drain", async () => {
    const firstDone = jest.fn();
    const secondDone = jest.fn();
    const firstOpacity = new Animated.Value(1);
    const secondOpacity = new Animated.Value(1);
    const first = motion(firstOpacity, 0, 32);
    const second = motion(secondOpacity, 0, 32);
    let interruptSecond: () => void;
    function Pair() {
      const [active, setActive] = React.useState(true);
      React.useLayoutEffect(() => {
        interruptSecond = () => setActive(false);
      }, []);
      return (
        <>
          <OwnedHost
            id="first"
            batch
            opacity={firstOpacity}
            animation={first.run}
            complete={firstDone}
          />
          <OwnedHost
            id="second"
            batch
            opacity={secondOpacity}
            animation={active ? second.run : undefined}
            complete={secondDone}
          />
        </>
      );
    }
    await render(<Pair />);
    const secondHost = screen.getByTestId("second");
    // A synchronous act closes the React update scope before the real microtask drains.
    React.act(() => {
      jest.advanceTimersByTime(48);
      expect(first.ended.mock.calls).toEqual([[true]]);
      expect(second.ended.mock.calls).toEqual([[true]]);
      expect(firstDone).not.toHaveBeenCalled();
      expect(secondDone).not.toHaveBeenCalled();
      interruptSecond();
    });
    expect(firstDone).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(firstDone).toHaveBeenCalledTimes(1);
    expect(second.cleanUp).toHaveBeenCalledTimes(1);
    expect(secondDone).not.toHaveBeenCalled();
    expect(screen.getByTestId("second")).toBe(secondHost);
  });

  it.each([
    { name: "run inline in a shared animation turn", duration: 32 },
    {
      name: "preserve the reopened host when they arrive in separate turns",
      duration: 160,
    },
  ])("default callbacks $name", async ({ duration }) => {
    const events: string[] = [];
    const firstOpacity = new Animated.Value(1);
    const secondOpacity = new Animated.Value(1);
    const first = motion(firstOpacity, 0, 32, (finished, complete) => {
      expect(finished).toBe(true);
      events.push("first Animated end");
      complete();
      events.push("first Animated callback returned");
    });
    const second = motion(secondOpacity, 0, duration, (finished, complete) => {
      events.push(finished ? "second Animated end" : "second Animated stop");
      complete();
    });

    function Pair() {
      const [secondOpen, setSecondOpen] = React.useState(false);
      const [secondMounted, setSecondMounted] = React.useState(true);
      React.useLayoutEffect(() => {
        events.push(`commit: ${secondOpen}, ${secondMounted}`);
      }, [secondOpen, secondMounted]);
      return (
        <>
          <OwnedHost
            id="first"
            opacity={firstOpacity}
            animation={first.run}
            complete={() => {
              events.push("first completion");
              setSecondOpen(true);
            }}
          />
          {secondMounted && (
            <OwnedHost
              id="second"
              opacity={secondOpacity}
              animation={secondOpen ? undefined : second.run}
              complete={() => {
                events.push(`second completion saw open: ${secondOpen}`);
                if (!secondOpen) setSecondMounted(false);
              }}
            />
          )}
        </>
      );
    }
    await render(<Pair />);
    const host = screen.getByTestId("second");
    events.length = 0;
    await nativeClock.tickAsync(48);
    if (duration === 32) {
      // Run the pinned assertion against the baseline and against experimental archives.
      if (process.env.RNBASE_ANIMATION_EXPECT_COMMITTED_REOPEN === "1") {
        expect(events).not.toContain("second completion saw open: false");
        expect(events).toContain("commit: true, true");
        expect(screen.getByTestId("second")).toBe(host);
        return;
      }
      expect(events).toEqual([
        "first Animated end",
        "first completion",
        "first Animated callback returned",
        "second Animated end",
        "second completion saw open: false",
        "commit: true, false",
      ]);
      expect(screen.queryByTestId("second", hidden)).toBeNull();
    } else {
      expect(events).toEqual([
        "first Animated end",
        "first completion",
        "first Animated callback returned",
        "second Animated stop",
        "commit: true, true",
      ]);
      await nativeClock.tickAsync(duration);
      expect(second.ended.mock.calls).toEqual([[false]]);
      expect(screen.getByTestId("second")).toBe(host);
    }
  });

  it("completes a unique synchronous default animation inline exactly once", async () => {
    const events: string[] = [];
    const stop = jest.fn();
    const opacity = new Animated.Value(1);
    const animation: NativeAnimation = (finish) => {
      events.push("start");
      finish();
      events.push("returned");
      finish();
      return stop;
    };
    const tree = await render(
      <OwnedHost
        id="unique"
        opacity={opacity}
        animation={animation}
        complete={() => events.push("finish")}
      />,
    );
    expect(events).toEqual(["start", "finish", "returned"]);
    await tree.unmount();
    expect(stop).not.toHaveBeenCalled();
    expect(events).toEqual(["start", "finish", "returned"]);
  });

  it("finishes the sibling if the first completion unmounts its owner in the same root", async () => {
    const opacity = new Animated.Value(1);
    const completions: Array<() => void> = [];
    const finished = jest.fn<void, [string]>();
    const animations = [0, 1].map((index): NativeAnimation => (finish) => {
      completions[index] = finish;
    });
    function Pair() {
      const [firstMounted, setFirstMounted] = React.useState(true);
      return (
        <>
          {firstMounted && (
            <OwnedHost
              id="first"
              opacity={opacity}
              animation={animations[0]}
              complete={() => {
                finished("first");
                setFirstMounted(false);
              }}
            />
          )}
          <OwnedHost
            id="second"
            opacity={opacity}
            animation={animations[1]}
            complete={() => finished("second")}
          />
        </>
      );
    }
    await render(<Pair />);
    await act(() => {
      completions[0]!();
      completions[1]!();
    });
    expect(screen.queryByTestId("first")).toBeNull();
    expect(screen.getByTestId("second")).toBeOnTheScreen();
    expect(finished.mock.calls).toEqual([["first"], ["second"]]);
    await act(() => completions[0]!());
    expect(finished).toHaveBeenCalledTimes(2);
  });

  it.each([false, true])("completes independent roots with batch mode %s", async (batch) => {
    const opacity = new Animated.Value(1);
    const finishes: Array<() => void> = [];
    const complete = jest.fn<void, [number]>();
    const trees = [];
    for (const index of [0, 1]) {
      const animation: NativeAnimation = (finish) => {
        finishes[index] = finish;
      };
      trees.push(
        await render(
          <OwnedHost
            id={`root-${index}`}
            batch={batch}
            opacity={opacity}
            animation={animation}
            complete={() => complete(index)}
          />,
        ),
      );
    }
    let inlineCalls = 0;
    await act(() => {
      finishes[0]!();
      finishes[1]!();
      inlineCalls = complete.mock.calls.length;
    });
    expect(inlineCalls).toBe(batch ? 0 : 2);
    expect(complete.mock.calls).toEqual([[0], [1]]);
    await trees[0]!.unmount();
    await act(() => finishes[0]!());
    expect(complete).toHaveBeenCalledTimes(2);
    expect(trees[1]!.getByTestId("root-1")).toBeOnTheScreen();
  });

  it("keeps the reopened public Field.Error host when sibling exits finish in the same frame", async () => {
    const firstOpacity = new Animated.Value(1);
    const secondOpacity = new Animated.Value(1);
    const events: string[] = [];
    let reopenSecond: () => void;
    const first = motion(firstOpacity, 0, 32, (finished, complete) => {
      if (finished) {
        events.push("first end");
        reopenSecond();
        complete();
      }
    });
    const exit = motion(secondOpacity, 0, 32, (finished, complete) => {
      if (finished) {
        events.push("second end");
        complete();
      }
    });
    const enter = motion(secondOpacity, 1, 32);
    function Pair({ closing }: { closing: boolean }) {
      const [reopened, setReopened] = React.useState(false);
      React.useLayoutEffect(() => {
        reopenSecond = () => setReopened(true);
      }, []);
      return (
        <>
          <Presence id="first-error" open={!closing} opacity={firstOpacity} onExit={first.run} />
          <Presence
            id="second-error"
            open={!closing || reopened}
            opacity={secondOpacity}
            onExit={exit.run}
            onEnter={enter.run}
          />
        </>
      );
    }
    const tree = await render(<Pair closing={false} />);
    const second = screen.getByTestId("second-error");
    await tree.rerender(<Pair closing />);
    expectEnding("first-error");
    expect(expectEnding("second-error")).toBe(second);
    await nativeClock.tickAsync(48);
    expect(events).toEqual(["first end", "second end"]);
    expect(screen.queryByTestId("first-error", hidden)).toBeNull();
    expect(screen.getByTestId("second-error")).toBe(second);
    expect(second).not.toHaveProp("data-ending-style");
    await nativeClock.tickAsync(48);
    expect(enter.ended.mock.calls).toEqual([[true]]);
    expect(second).toHaveStyle({ opacity: 1 });
  });

  type PopupCloseCase = {
    name: string;
    duration: number | null;
    releaseFirst?: boolean;
    source?: "prop" | "request" | "ignored" | "canceled";
  };
  const popupCloseCases: PopupCloseCase[] = [
    { name: "with a same-frame reopen", duration: 32 },
    { name: "with a same-frame reopen after release", duration: 32, releaseFirst: true },
    { name: "with a reopen in an earlier turn", duration: 160 },
    { name: "with an accepted handle reopen", duration: 32, source: "request" },
    {
      name: "with an accepted handle reopen after release",
      duration: 32,
      source: "request",
      releaseFirst: true,
    },
    { name: "with an ignored controlled reopen request", duration: 32, source: "ignored" },
    { name: "with a canceled reopen request", duration: 32, source: "canceled" },
    { name: "for a unique release", duration: null },
  ];

  it.each(popupCloseCases)(
    "reports public popup close completion $name",
    async ({ duration, releaseFirst = false, source = "prop" }) => {
      const firstOpacity = new Animated.Value(1);
      const popupOpacity = new Animated.Value(1);
      const handle = Popover.createHandle();
      const onComplete = jest.fn<void, [boolean]>();
      const actions = React.createRef<Popover.Root.Actions>();
      const popupRef = React.createRef<React.ComponentRef<typeof Popover.Popup>>();
      const events: string[] = [];
      const releaseObservations: { open: boolean; closeCallbacks: number }[] = [];
      const openRequests: { next: boolean; canceled: boolean }[] = [];
      let reopenEnabled = duration !== null;
      let cancelNextClose = false;
      const release = () => {
        events.push("release");
        const open = handle.isOpen;
        actions.current!.unmount();
        releaseObservations.push({
          open,
          closeCallbacks: onComplete.mock.calls.filter(([next]) => !next).length,
        });
      };
      const exit = motion(popupOpacity, 0, duration ?? 160, (finished) => {
        if (finished) release();
      });
      const first = motion(firstOpacity, 0, 32);

      function ExitSurface({
        host,
        ending,
        reopen,
      }: {
        host: ViewProps;
        ending: boolean;
        reopen: () => void;
      }) {
        React.useLayoutEffect(() => {
          if (!ending) return undefined;
          if (!reopenEnabled) return exit.run(release);
          let stopFirst: () => void;
          let stopExit: () => void;
          if (releaseFirst) {
            stopExit = exit.run(release);
            stopFirst = first.run(reopen);
          } else {
            stopFirst = first.run(reopen);
            stopExit = exit.run(release);
          }
          return () => {
            stopFirst();
            stopExit();
          };
        }, [ending, reopen]);
        return <Surface host={host} opacity={popupOpacity} />;
      }
      function Pair() {
        const [open, setOpen] = React.useState(true);
        const reopen = React.useCallback(() => {
          events.push("reopen");
          if (source === "prop") setOpen(true);
          else handle.open("probe-trigger");
        }, []);
        return (
          <PortalHost>
            <Popover.Root
              actionsRef={actions}
              handle={handle}
              open={open}
              onOpenChange={(next, details) => {
                if (next ? source === "canceled" : cancelNextClose) details.cancel();
                openRequests.push({ next, canceled: details.isCanceled });
                if (details.isCanceled || (next && source === "ignored")) return;
                if (!next) details.preventUnmountOnClose();
                setOpen(next);
              }}
              onOpenChangeComplete={onComplete}
            >
              <Popover.Trigger id="probe-trigger" handle={handle} testID="trigger" />
              <Popover.Portal>
                <Popover.Positioner>
                  <Popover.Popup
                    ref={popupRef}
                    testID="popup"
                    render={(host, state) => (
                      <ExitSurface
                        host={host}
                        ending={state.transitionStatus === "ending"}
                        reopen={reopen}
                      />
                    )}
                  />
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
          </PortalHost>
        );
      }
      await render(<Pair />);
      const popup = screen.getByTestId("popup");
      const initialHost = popupRef.current;
      expect(initialHost).not.toBeNull();
      onComplete.mockClear();
      await act(() => actions.current!.close());
      expect(expectEnding("popup")).toBe(popup);
      if (duration === null) {
        await act(release);
        expect(screen.queryByTestId("popup", hidden)).toBeNull();
        expect(onComplete.mock.calls).toEqual([[false]]);
        expect(releaseObservations).toEqual([{ open: false, closeCallbacks: 1 }]);
        return;
      }
      await nativeClock.tickAsync(48);
      expect(first.ended.mock.calls).toEqual([[true]]);
      expect(exit.ended.mock.calls).toEqual(duration === 32 ? [[true]] : []);
      await nativeClock.tickAsync(192);
      expect(exit.ended.mock.calls).toEqual([[true]]);
      expect(events).toEqual(releaseFirst ? ["release", "reopen"] : ["reopen", "release"]);
      if (source !== "prop") {
        expect(openRequests).toEqual([
          { next: false, canceled: false },
          { next: true, canceled: source === "canceled" },
        ]);
      }
      if (source === "ignored" || source === "canceled") {
        expect(onComplete.mock.calls).toEqual([[false]]);
        expect(popupRef.current).toBeNull();
        await act(() => actions.current!.unmount());
        expect(onComplete.mock.calls).toEqual([[false]]);
        expect(releaseObservations).toEqual([{ open: false, closeCallbacks: 1 }]);
        return;
      }

      const repaired = process.env.RNBASE_ANIMATION_EXPECT_COMMITTED_REOPEN === "1";
      const reportedClose = duration === 32 && !repaired;
      const reopened = screen.getByTestId("popup");
      const reopenedHost = popupRef.current;
      expect(reopened).not.toHaveProp("data-ending-style");
      expect({
        sameHost: reopenedHost === initialHost,
        sameInstance: reopened === popup,
        callbacks: onComplete.mock.calls,
      }).toEqual({
        sameHost: true,
        sameInstance: true,
        callbacks: reportedClose ? [[false], [true]] : [[true]],
      });
      expect(releaseObservations).toEqual([
        { open: duration !== 32, closeCallbacks: reportedClose ? 1 : 0 },
      ]);

      reopenEnabled = false;
      cancelNextClose = true;
      await act(() => actions.current!.close());
      expect(openRequests.at(-1)).toEqual({ next: false, canceled: true });
      expect(popupRef.current).toBe(reopenedHost);
      expect(screen.getByTestId("popup")).toBe(reopened);
      expect(exit.run).toHaveBeenCalledTimes(1);
      const earlierNotifications = onComplete.mock.calls.length;
      cancelNextClose = false;
      await act(() => actions.current!.close());
      expect(expectEnding("popup")).toBe(reopened);
      await nativeClock.tickAsync(192);
      expect(popupRef.current).toBeNull();
      expect(screen.queryByTestId("popup", hidden)).toBeNull();
      expect(onComplete.mock.calls.slice(earlierNotifications)).toEqual([[false]]);
      await act(() => actions.current!.unmount());
      expect(onComplete.mock.calls.slice(earlierNotifications)).toEqual([[false]]);
    },
  );

  it("releases retained Popovers independently across React roots", async () => {
    async function mountPopup() {
      const actions = React.createRef<Popover.Root.Actions>();
      const completed = jest.fn<void, [boolean]>();
      const view = await render(
        <PortalHost>
          <Popover.Root
            defaultOpen
            actionsRef={actions}
            onOpenChange={(open, details) => {
              if (!open) details.preventUnmountOnClose();
            }}
            onOpenChangeComplete={completed}
          >
            <Popover.Trigger />
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup testID="popup" />
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </PortalHost>,
      );
      const popup = view.getByTestId("popup");
      completed.mockClear();
      await act(() => actions.current!.close());
      expect(view.getByTestId("popup", hidden)).toBe(popup);
      return { actions, completed, view, popup };
    }
    const first = await mountPopup();
    const second = await mountPopup();
    let firstInline = 0;
    await act(() => {
      first.actions.current!.unmount();
      firstInline = first.completed.mock.calls.length;
    });
    expect(first.view.queryByTestId("popup", hidden)).toBeNull();
    expect(second.view.getByTestId("popup", hidden)).toBe(second.popup);
    expect(second.completed).not.toHaveBeenCalled();
    let secondInline = 0;
    await act(() => {
      second.actions.current!.unmount();
      secondInline = second.completed.mock.calls.length;
    });
    expect(second.view.queryByTestId("popup", hidden)).toBeNull();
    expect(first.completed.mock.calls).toEqual([[false]]);
    expect(second.completed.mock.calls).toEqual([[false]]);
    expect([firstInline, secondInline]).toEqual([1, 1]);
  });

  it("keeps native animation discovery independent across roots", async () => {
    const deferred = [0, 1].map(() => {
      let finish!: () => void;
      const finished = new Promise<void>((resolve) => {
        finish = resolve;
      });
      return { finish, getAnimations: jest.fn(() => [{ finished }]) };
    });
    const secondClosed = jest.fn();
    const settings = globalThis as { BASE_UI_ANIMATIONS_DISABLED?: boolean | undefined };
    const previousAnimationsDisabled = settings.BASE_UI_ANIMATIONS_DISABLED;
    settings.BASE_UI_ANIMATIONS_DISABLED = false;

    function Popup({
      index,
      open,
      onClosed,
    }: {
      index: number;
      open: boolean;
      onClosed: () => void;
    }) {
      const ref = React.useRef<Host>(null);
      const run = useAnimationsFinished(ref);
      const complete = useStableCallback(() => {
        if (!open) onClosed();
      });
      React.useLayoutEffect(() => {
        if (ref.current)
          Object.assign(ref.current, {
            getAnimations: deferred[index]!.getAnimations,
            getRootNode: () => ref.current,
          });
      }, [index]);
      React.useEffect(() => {
        const lifetime = new AbortController();
        run(complete, lifetime.signal);
        return () => lifetime.abort();
      }, [complete, open, run]);
      return <View ref={ref} />;
    }
    let reopenSecond!: () => void;
    function SecondRoot() {
      const [open, setOpen] = React.useState(false);
      React.useLayoutEffect(() => {
        reopenSecond = () => setOpen(true);
      }, []);
      return <Popup index={1} open={open} onClosed={secondClosed} />;
    }
    try {
      await render(<Popup index={0} open={false} onClosed={() => reopenSecond()} />);
      await render(<SecondRoot />);
      await nativeClock.tickAsync(32);
      expect(deferred.every(({ getAnimations }) => getAnimations.mock.calls.length > 0)).toBe(true);
      expect(secondClosed).not.toHaveBeenCalled();
      await act(async () => {
        deferred.forEach(({ finish }) => finish());
        await Promise.resolve();
      });
      expect(secondClosed).toHaveBeenCalledTimes(1);
    } finally {
      settings.BASE_UI_ANIMATIONS_DISABLED = previousAnimationsDisabled;
    }
  });

  it("finishes immediately for a native host without animation discovery", async () => {
    const events: string[] = [];
    function Owner() {
      const ref = React.useRef<Host>(null);
      const run = useAnimationsFinished(ref);
      React.useLayoutEffect(() => {
        expect(typeof (ref.current as Host & { getAnimations?: unknown }).getAnimations).toBe(
          "undefined",
        );
        events.push("before");
        run(() => events.push("completion"));
        events.push("after");
      }, [run]);
      return <View ref={ref} />;
    }
    await render(<Owner />);
    expect(events).toEqual(["before", "completion", "after"]);
  });

  it.each([
    { name: "commits a same-frame reopen before the sibling can remove its host", duration: 48 },
    {
      name: "releases a sibling completion if the first owner unmounts",
      duration: 48,
      removeFirst: true,
    },
    { name: "skips an aborted sibling without removing its host", duration: 48, abortSecond: true },
    { name: "preserves the reopened host across separate frames", duration: 160 },
    {
      name: "finishes the close if its animation ends before the reopen",
      duration: 48,
      closeFirst: true,
    },
  ])("native discovery $name", async ({ duration, removeFirst, abortSecond, closeFirst }) => {
    const parent = React.createRef<Host>();
    const first = React.createRef<Host>();
    const second = React.createRef<Host>();
    const abort = new AbortController();
    const events: string[] = [];
    const closed = jest.fn();
    const drivers = [48, duration].map((ms, index) => {
      let finish!: () => void;
      const finished = new Promise<void>((resolve) => {
        finish = resolve;
      });
      const animation = motion(new Animated.Value(1), 0, ms, (completed, done) => {
        if (completed) {
          events.push(`end ${index}`);
          done();
        }
      });
      return { animation, finished, finish };
    });

    function Watch({
      index,
      open,
      host,
      onClosed,
    }: {
      index: number;
      open: boolean;
      host: React.RefObject<Host | null>;
      onClosed: () => void;
    }) {
      const run = useAnimationsFinished(host);
      const driver = drivers[index]!;
      const complete = useStableCallback(() => {
        events.push(`complete ${index}: ${open}`);
        if (!open) onClosed();
      });
      React.useLayoutEffect(() => {
        Object.assign(host.current!, {
          getAnimations: () => [{ finished: driver.finished }],
          getRootNode: () => parent.current,
        });
        return driver.animation.run(driver.finish);
      }, [driver, host]);
      React.useEffect(() => {
        if (open) return undefined;
        const lifetime = index === 0 ? new AbortController() : abort;
        run(complete, lifetime.signal);
        return () => lifetime.abort();
      }, [complete, index, open, run]);
      return <View ref={host} testID={`watched-${index}`} />;
    }

    function Pair() {
      const [showFirst, setShowFirst] = React.useState(true);
      const [open, setOpen] = React.useState(false);
      const [showSecond, setShowSecond] = React.useState(true);
      React.useLayoutEffect(() => {
        events.push(`commit ${open}: ${showSecond}`);
      }, [open, showSecond]);
      const opener = showFirst && (
        <Watch
          key="opener"
          index={0}
          open={false}
          host={first}
          onClosed={() => {
            if (removeFirst) setShowFirst(false);
            else if (abortSecond) abort.abort();
            else {
              setOpen(true);
              setShowSecond(true);
            }
          }}
        />
      );
      const closer = showSecond && (
        <Watch
          key="closer"
          index={1}
          open={open}
          host={second}
          onClosed={() => {
            closed();
            events.push(first.current ? "opener connected" : "opener detached");
            if (closeFirst) setShowSecond(false);
          }}
        />
      );
      return <View ref={parent}>{closeFirst ? [closer, opener] : [opener, closer]}</View>;
    }

    const settings = globalThis as { BASE_UI_ANIMATIONS_DISABLED?: boolean | undefined };
    const previous = settings.BASE_UI_ANIMATIONS_DISABLED;
    settings.BASE_UI_ANIMATIONS_DISABLED = false;
    try {
      await render(<Pair />);
      const original = second.current;
      expect(original).not.toBeNull();
      await nativeClock.tickAsync(64);
      if (duration > 48) {
        expect(events).not.toContain("end 1");
        expect(second.current).toBe(original);
        await nativeClock.tickAsync(128);
      }

      if (closeFirst) {
        expect(events).toContain("commit false: false");
        expect(events).toContain("commit true: true");
        expect(events.indexOf("end 1")).toBeLessThan(events.indexOf("end 0"));
        expect(events.indexOf("commit false: false")).toBeLessThan(
          events.indexOf("complete 0: false"),
        );
        expect(closed).toHaveBeenCalledTimes(1);
        expect(second.current).not.toBe(original);
      } else {
        expect(events.indexOf("end 0")).toBeLessThan(events.indexOf("end 1"));
        expect(second.current).toBe(original);
        if (removeFirst) {
          expect(first.current).toBeNull();
          expect(closed).toHaveBeenCalledTimes(1);
          expect(events).toContain("opener detached");
        } else {
          expect(closed).not.toHaveBeenCalled();
        }
      }
    } finally {
      settings.BASE_UI_ANIMATIONS_DISABLED = previous;
    }
  });

  it("waits for every finite child in a caller-owned Animated group", async () => {
    const opacity = new Animated.Value(1);
    const scale = new Animated.Value(1);
    const groupComplete = jest.fn();
    const onExit: NativeAnimation = (complete) => {
      const animations = Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 32, useNativeDriver: false }),
        Animated.timing(scale, { toValue: 2, duration: 160, useNativeDriver: false }),
      ]);
      animations.start(({ finished }) => {
        groupComplete(finished);
        if (finished) complete();
      });
      return () => animations.stop();
    };
    const tree = (open: boolean) => (
      <Presence id="error" open={open} opacity={opacity} scale={scale} onExit={onExit} />
    );
    const mounted = await render(tree(true));
    await mounted.rerender(tree(false));
    const host = expectEnding("error");
    await nativeClock.tickAsync(64);
    expect(host.props.style.opacity).toBe(0);
    expect(host.props.style.transform[0].scale).toBeGreaterThan(1);
    expect(host.props.style.transform[0].scale).toBeLessThan(2);
    expect(groupComplete).not.toHaveBeenCalled();
    expect(expectEnding("error")).toBe(host);

    await nativeClock.tickAsync(112);
    expect(groupComplete.mock.calls).toEqual([[true]]);
    expect(screen.queryByTestId("error", hidden)).toBeNull();
  });

  it("keeps sibling exits independent when a third animation owner unmounts", async () => {
    const indicators = ["first", "removed", "last"].map((id) => {
      const opacity = new Animated.Value(1);
      return { id, opacity, exit: motion(opacity, 0, 160, (_finished, complete) => complete()) };
    });
    const tree = (open: boolean, removeMiddle = false) =>
      indicators
        .filter(({ id }) => !removeMiddle || id !== "removed")
        .map(({ id, opacity, exit }) => (
          <Presence
            key={id}
            kind="checkbox"
            id={id}
            open={open}
            opacity={opacity}
            onExit={exit.run}
          />
        ));
    const mounted = await render(<>{tree(true)}</>);
    await mounted.rerender(<>{tree(false)}</>);
    const firstHost = expectEnding("first");
    const lastHost = expectEnding("last");
    expectEnding("removed");
    await nativeClock.tickAsync(64);
    await mounted.rerender(<>{tree(false, true)}</>);
    expect(indicators.map(({ exit }) => exit.ended.mock.calls)).toEqual([[], [[false]], []]);
    expect(indicators[1]!.exit.cleanUp).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("removed", hidden)).toBeNull();
    expect(expectEnding("first")).toBe(firstHost);
    expect(expectEnding("last")).toBe(lastHost);

    await nativeClock.tickAsync(112);
    expect(indicators.map(({ exit }) => exit.ended.mock.calls)).toEqual([
      [[true]],
      [[false]],
      [[true]],
    ]);
    expect(screen.queryByTestId("first", hidden)).toBeNull();
    expect(screen.queryByTestId("last", hidden)).toBeNull();
  });
});
