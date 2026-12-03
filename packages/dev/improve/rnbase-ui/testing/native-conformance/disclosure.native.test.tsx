import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Accordion } from "@rnbase-ui/react/accordion";
import { Collapsible } from "@rnbase-ui/react/collapsible";

type Host = ReturnType<typeof screen.getByTestId>;

type EntranceProps = React.ComponentProps<typeof Animated.View> & {
  starting: boolean;
  kind: "transition" | "keyframes";
  onStart: () => void;
};

function AnimatedEntrance({ starting, kind, onStart, style, ...props }: EntranceProps) {
  const opacity = React.useRef(new Animated.Value(1)).current;
  const motion = React.useRef<Animated.CompositeAnimation | null>(null);
  React.useLayoutEffect(() => () => motion.current?.stop(), []);
  React.useLayoutEffect(() => {
    if (!starting) return;
    onStart();
    opacity.setValue(0);
    const timing = (toValue: number) =>
      Animated.timing(opacity, { toValue, duration: 32, useNativeDriver: false });
    motion.current = kind === "keyframes" ? Animated.sequence([timing(0.5), timing(1)]) : timing(1);
    motion.current.start();
  }, [kind, onStart, opacity, starting]);
  return <Animated.View {...props} style={[style, { opacity }]} />;
}

const panelHeight = 48;
const entranceDuration = 100;
const panelContent = "This is panel content";
const linear = (progress: number) => Easing.linear(progress);

function renderChildren({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}

type DisclosureMotionOptions = {
  family: "accordion" | "collapsible";
  motion: "animation-test-panel" | "transition-test-panel" | "inline";
  initiallyOpen: boolean;
  keepMounted?: boolean;
};

function createDisclosureMotion({
  family,
  motion,
  initiallyOpen,
  keepMounted,
}: DisclosureMotionOptions) {
  type RenderPanel = Extract<Collapsible.Panel.Props["render"], (...args: never[]) => unknown>;
  const serverPanel = jest.fn<void, Parameters<RenderPanel>>();
  const enter = jest.fn();
  const enterFinished = jest.fn();
  const exit = jest.fn();
  const inline = motion === "inline";

  function MotionHost({
    starting,
    entrance,
    startEntrance,
    ...props
  }: React.ComponentProps<typeof View> & {
    starting: boolean;
    entrance: EntranceProps["kind"] | undefined;
    startEntrance: (kind: EntranceProps["kind"]) => () => void;
  }) {
    const stop = React.useRef<(() => void) | undefined>(undefined);
    React.useLayoutEffect(() => () => stop.current?.(), []);
    React.useLayoutEffect(() => {
      if (!starting || !entrance) return;
      stop.current?.();
      stop.current = startEntrance(entrance);
    }, [entrance, starting, startEntrance]);
    return <View {...props} />;
  }

  function Disclosure({ server = false }: { server?: boolean }) {
    const [height, setHeight] = React.useState(panelHeight);
    const animate = React.useCallback(
      (from: number, targets: number[], duration: number, onFinish: () => void) => {
        const value = new Animated.Value(from);
        setHeight(from);
        const listener = value.addListener(({ value: nextHeight }) => setHeight(nextHeight));
        const segments = targets.map((toValue) =>
          Animated.timing(value, {
            toValue,
            duration: duration / targets.length,
            easing: linear,
            useNativeDriver: false,
          }),
        );
        const animation = segments.length === 1 ? segments[0] : Animated.sequence(segments);
        animation.start(({ finished }) => {
          value.removeListener(listener);
          if (finished) onFinish();
        });
        return () => animation.stop();
      },
      [],
    );
    const startEntrance = React.useCallback(
      (kind: EntranceProps["kind"]) => {
        enter();
        const targets = kind === "keyframes" ? [panelHeight / 2, panelHeight] : [panelHeight];
        return animate(0, targets, entranceDuration, enterFinished);
      },
      [animate],
    );
    const startExit = (complete: () => void) => {
      exit();
      return animate(panelHeight, [0], entranceDuration, complete);
    };
    const heightStyle = { height, overflow: "hidden" as const };
    const panelProps = {
      testID: "panel",
      keepMounted,
      className: inline ? undefined : motion,
      style: inline ? heightStyle : undefined,
      onExit: startExit,
      render: (({ className, style, ...props }, state) => {
        if (server) {
          serverPanel({ className, style, ...props }, state);
          return renderChildren(props);
        }
        // The render host consumes class tokens. Inline height flows through the public style prop.
        const classEntrance =
          className === "animation-test-panel"
            ? "keyframes"
            : className === "transition-test-panel"
              ? "transition"
              : undefined;
        return (
          <MotionHost
            {...props}
            starting={state.transitionStatus === "starting"}
            entrance={
              inline && typeof StyleSheet.flatten(style)?.height === "number"
                ? "keyframes"
                : classEntrance
            }
            startEntrance={startEntrance}
            style={[style, classEntrance && heightStyle]}
          />
        );
      }) satisfies RenderPanel,
      children: server ? panelContent : <Text>{panelContent}</Text>,
    };
    const renderHost = server ? renderChildren : undefined;
    return family === "accordion" ? (
      <Accordion.Root defaultValue={initiallyOpen ? [0] : []} render={renderHost}>
        <Accordion.Item value={0} render={renderHost}>
          <Accordion.Header render={renderHost}>
            <Accordion.Trigger render={renderHost}>Trigger</Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Panel {...panelProps} />
        </Accordion.Item>
      </Accordion.Root>
    ) : (
      <Collapsible.Root defaultOpen={initiallyOpen} render={renderHost}>
        <Collapsible.Trigger render={renderHost}>Trigger</Collapsible.Trigger>
        <Collapsible.Panel {...panelProps} />
      </Collapsible.Root>
    );
  }

  return { Disclosure, serverPanel, enter, enterFinished, exit };
}

async function finishEntrance(motion: ReturnType<typeof createDisclosureMotion>) {
  const panel = screen.getByTestId("panel");
  expect(panel).toHaveProp("data-open", "");
  expect(panel).toHaveProp("data-starting-style", "");
  expect(panel).toHaveStyle({ height: 0 });
  expect(motion.enter).toHaveBeenCalledTimes(1);
  await act(() => jest.advanceTimersByTime(32));
  const { height } = StyleSheet.flatten(panel.props.style);
  expect(height).toBeGreaterThan(0);
  expect(height).toBeLessThan(panelHeight);
  expect(motion.enterFinished).not.toHaveBeenCalled();
  await act(() => jest.advanceTimersByTime(128));
  expect(motion.enterFinished).toHaveBeenCalledTimes(1);
  expect(panel).not.toHaveProp("data-starting-style");
  expect(panel).toHaveStyle({ height: panelHeight });
}

async function verifyServerEntrance(family: DisclosureMotionOptions["family"], inline: boolean) {
  jest.useFakeTimers();
  const timing = jest.spyOn(Animated, "timing");
  try {
    const motion = inline ? "inline" : "animation-test-panel";
    const fixture = createDisclosureMotion({ family, motion, initiallyOpen: true });
    const { Disclosure, serverPanel, enter, exit } = fixture;
    expect(renderToStaticMarkup(<Disclosure server />)).toBe(`Trigger${panelContent}`);
    expect(serverPanel).toHaveBeenCalledTimes(1);
    const [[props, state]] = serverPanel.mock.calls;
    expect(state).toMatchObject({ open: true, transitionStatus: "idle" });
    expect(props).toHaveProperty("data-open", "");
    expect(props).not.toHaveProperty("data-starting-style");
    if (inline) {
      expect(props.className).toBeUndefined();
      expect(StyleSheet.flatten(props.style)).toEqual({ height: panelHeight, overflow: "hidden" });
    } else {
      expect(props.className).toBe(motion);
      expect(props.style).toBeUndefined();
    }
    expect(timing).not.toHaveBeenCalled();

    await render(<Disclosure />);
    const initial = screen.getByTestId("panel");
    expect(initial).toHaveTextContent(panelContent);
    expect(initial).toHaveProp("data-open", "");
    expect(initial).not.toHaveProp("data-starting-style");
    expect(initial).toHaveStyle({ height: panelHeight });
    await act(() => jest.advanceTimersByTime(160));
    expect(enter).not.toHaveBeenCalled();
    expect(exit).not.toHaveBeenCalled();
    expect(timing).not.toHaveBeenCalled();

    const trigger = screen.getByRole("button", { name: "Trigger" });
    await fireEvent.press(trigger);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("panel", { includeHiddenElements: true })).toBe(initial);
    expect(initial).toHaveProp("data-ending-style", "");
    expect(initial).not.toHaveStyle({ display: "none" });
    await act(() => jest.advanceTimersByTime(32));
    expect(screen.getByTestId("panel", { includeHiddenElements: true })).toBe(initial);
    const exitHeight = StyleSheet.flatten(initial.props.style).height;
    expect(exitHeight).toBeLessThan(panelHeight);
    expect(exitHeight).toBeGreaterThan(0);
    await act(() => jest.advanceTimersByTime(128));
    expect(screen.queryByTestId("panel", { includeHiddenElements: true })).toBeNull();

    timing.mockClear();
    await fireEvent.press(trigger);
    await finishEntrance(fixture);
    if (inline) {
      expect(
        timing.mock.calls.map(([, { toValue, duration, easing }]) => ({
          toValue,
          duration,
          easing,
        })),
      ).toEqual([
        { toValue: panelHeight / 2, duration: 50, easing: linear },
        { toValue: panelHeight, duration: 50, easing: linear },
      ]);
    }
  } finally {
    timing.mockRestore();
    jest.useRealTimers();
  }
}

async function verifyActivityEntrance(options: DisclosureMotionOptions) {
  jest.useFakeTimers();
  try {
    const fixture = createDisclosureMotion(options);
    const { Disclosure, enter, exit } = fixture;
    function Example() {
      const [hidden, setHidden] = React.useState(false);
      return (
        <>
          <Pressable role="button" onPress={() => setHidden((previous) => !previous)}>
            <Text>Toggle activity</Text>
          </Pressable>
          <React.Activity mode={hidden ? "hidden" : "visible"}>
            <Disclosure />
          </React.Activity>
        </>
      );
    }
    await render(<Example />);
    const trigger = screen.getByRole("button", { name: "Trigger" });
    if (!options.initiallyOpen) {
      await fireEvent.press(trigger);
      await finishEntrance(fixture);
    }
    const panelBeforeHide = screen.getByTestId("panel");
    expect(panelBeforeHide).toHaveProp("data-open", "");
    const initialEntrances = options.initiallyOpen ? 0 : 1;
    expect(enter).toHaveBeenCalledTimes(initialEntrances);
    expect(panelBeforeHide).toHaveStyle({ height: panelHeight });
    expect(panelBeforeHide).not.toHaveProp("data-starting-style");

    const toggle = screen.getByRole("button", { name: "Toggle activity" });
    await fireEvent.press(toggle);
    expect(screen.queryByTestId("panel")).toBeNull();
    await fireEvent.press(toggle);
    const revealed = screen.getByTestId("panel");
    expect(revealed).toBe(panelBeforeHide);
    expect(revealed).toHaveProp("data-open", "");
    expect(revealed).not.toHaveProp("data-starting-style");
    expect(revealed).toHaveStyle({ height: panelHeight });
    await act(() => jest.advanceTimersByTime(160));
    expect(enter).toHaveBeenCalledTimes(initialEntrances);
    expect(exit).not.toHaveBeenCalled();

    if (options.initiallyOpen) {
      await fireEvent.press(trigger);
      await act(() => jest.advanceTimersByTime(160));
      await fireEvent.press(trigger);
      await finishEntrance(fixture);
    }
  } finally {
    jest.useRealTimers();
  }
}

async function deliverKey(host: Host, phase: "keyDown" | "keyUp", key: string) {
  const event = { nativeEvent: { key, type: phase }, preventDefault: jest.fn() };
  await fireEvent(host, phase, event);
  return event.nativeEvent;
}

async function verifyMeasuredExit(kind: EntranceProps["kind"]) {
  jest.useFakeTimers();
  try {
    const height = new Animated.Value(0);
    const frames = jest.fn();
    height.addListener(({ value }) => frames(value));
    await render(
      <Collapsible.Root defaultOpen>
        <Collapsible.Trigger>Trigger</Collapsible.Trigger>
        <Collapsible.Panel
          testID="panel"
          onLayout={(event) => height.setValue(event.nativeEvent.layout.height)}
          onExit={(complete) => {
            const timing = (toValue: number) =>
              Animated.timing(height, {
                toValue,
                duration: 100,
                useNativeDriver: false,
              });
            const motion =
              kind === "keyframes" ? Animated.sequence([timing(20), timing(0)]) : timing(0);
            motion.start(({ finished }) => {
              if (finished) complete();
            });
            return () => motion.stop();
          }}
          render={(props, state) => (
            <Animated.View
              {...props}
              style={[
                props.style,
                state.transitionStatus === "ending" ? { height, overflow: "hidden" } : null,
              ]}
            />
          )}
        >
          <View style={{ height: 48, width: 120 }} />
        </Collapsible.Panel>
      </Collapsible.Root>,
    );

    const panel = screen.getByTestId("panel");
    expect(panel).not.toHaveStyle({ height: 48 });
    await fireEvent(panel, "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 120, height: 48 } },
    });
    expect(frames).toHaveBeenLastCalledWith(48);
    await fireEvent.press(screen.getByRole("button"));
    expect(panel).toHaveProp("data-ending-style", "");
    expect(panel).toHaveStyle({ height: 48, overflow: "hidden" });
    expect(panel).not.toHaveStyle({ display: "none" });
    await act(() => jest.advanceTimersByTime(48));
    expect(frames.mock.lastCall?.[0]).toBeLessThan(48);
    expect(frames.mock.lastCall?.[0]).toBeGreaterThan(0);
    await act(() => jest.advanceTimersByTime(192));
    expect(frames).toHaveBeenLastCalledWith(0);
    expect(screen.queryByTestId("panel", { includeHiddenElements: true })).toBeNull();
  } finally {
    jest.useRealTimers();
  }
}

async function verifyKeyframesOnReopen(kind: "removed" | "both" | "enter") {
  jest.useFakeTimers();
  try {
    const onEnter = jest.fn();
    const height = new Animated.Value(48);
    const onExit = jest.fn((complete: () => void) => {
      const motion = Animated.sequence([
        Animated.timing(height, { toValue: 20, duration: 32, useNativeDriver: false }),
        Animated.timing(height, { toValue: 0, duration: 32, useNativeDriver: false }),
      ]);
      motion.start(({ finished }) => {
        if (finished) complete();
      });
      return () => {
        motion.stop();
        height.setValue(48);
      };
    });
    function RemovableEntrance({ open, ...props }: EntranceProps & { open: boolean }) {
      return open ? <AnimatedEntrance {...props} /> : null;
    }
    await render(
      <Collapsible.Root defaultOpen>
        <Collapsible.Trigger>Trigger</Collapsible.Trigger>
        <Collapsible.Panel
          testID="panel"
          keepMounted={kind !== "removed"}
          onExit={kind === "both" ? onExit : undefined}
          render={(props, state) => {
            const entrance = {
              ...props,
              kind: "keyframes" as const,
              onStart: onEnter,
              starting: state.transitionStatus === "starting",
              style: [props.style, kind === "both" ? { height } : undefined],
            };
            return kind === "removed" ? (
              <RemovableEntrance {...entrance} open={state.open} />
            ) : (
              <AnimatedEntrance {...entrance} />
            );
          }}
        />
      </Collapsible.Root>,
    );
    const trigger = screen.getByRole("button");
    const initiallyOpen = screen.getByTestId("panel");
    expect(initiallyOpen).not.toHaveProp("data-starting-style");
    expect(onEnter).not.toHaveBeenCalled();
    expect(onExit).not.toHaveBeenCalled();

    await fireEvent.press(trigger);
    if (kind === "removed") {
      expect(screen.queryByTestId("panel", { includeHiddenElements: true })).toBeNull();
    } else {
      const closing = screen.getByTestId("panel", { includeHiddenElements: true });
      expect(closing).toBe(initiallyOpen);
      expect(closing).toHaveProp("data-closed", "");
      if (kind === "both") {
        expect(onExit).toHaveBeenCalledTimes(1);
        expect(closing).toHaveProp("data-ending-style", "");
        expect(closing).toHaveStyle({ height: 48 });
        await act(() => jest.advanceTimersByTime(32));
        expect(closing).toHaveStyle({ height: 20 });
      } else {
        expect(closing).toHaveStyle({ display: "none" });
        expect(onExit).not.toHaveBeenCalled();
      }
    }

    await fireEvent.press(trigger);
    const reopened = screen.getByTestId("panel");
    expect(reopened).toHaveProp("data-open", "");
    expect(reopened).toHaveProp("data-starting-style", "");
    expect(onEnter).toHaveBeenCalledTimes(1);
    expect(reopened).toHaveStyle({ opacity: 0 });
    await act(() => jest.advanceTimersByTime(128));
    expect(reopened).toHaveStyle({ opacity: 1 });
    expect(reopened).not.toHaveProp("data-starting-style");
  } finally {
    jest.useRealTimers();
  }
}

describe("<Accordion.Root />", () => {
  it("allows onMouseUp to call preventBaseUIHandler on the trigger", async () => {
    const pointerUp = jest.fn();
    await render(
      <Accordion.Root>
        <Accordion.Item value={0}>
          <Accordion.Header>
            <Accordion.Trigger
              onPointerUp={(event) => {
                event.preventBaseUIHandler();
                pointerUp(event.nativeEvent);
              }}
            >
              Trigger 1
            </Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Panel>Panel contents 1</Accordion.Panel>
        </Accordion.Item>
      </Accordion.Root>,
    );

    const trigger = screen.getByRole("button", { name: "Trigger 1" });
    const nativeEvent = { pointerType: "mouse", pointerId: 1, button: 0 };
    await fireEvent(trigger, "pointerUp", { nativeEvent });
    expect(pointerUp).toHaveBeenCalledTimes(1);
    expect(pointerUp).toHaveBeenCalledWith(nativeEvent);
  });

  describe("prop: onValueChange", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(async () => {
      await act(() => jest.runOnlyPendingTimers());
      jest.useRealTimers();
    });

    it("default item value", async () => {
      const onValueChange = jest.fn();
      await render(
        <Accordion.Root multiple onValueChange={onValueChange}>
          <Accordion.Item value={0}>
            <Accordion.Header>
              <Accordion.Trigger>Trigger 1</Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel>1</Accordion.Panel>
          </Accordion.Item>
          <Accordion.Item value={1}>
            <Accordion.Header>
              <Accordion.Trigger>Trigger 2</Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel>2</Accordion.Panel>
          </Accordion.Item>
        </Accordion.Root>,
      );
      const [first, second] = screen.getAllByRole("button");
      expect(onValueChange).not.toHaveBeenCalled();

      const press = { pageX: 8, pageY: 16, timestamp: 1 };
      await fireEvent.press(first, { nativeEvent: press });
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenLastCalledWith(
        [0],
        expect.objectContaining({
          reason: "trigger-press",
          event: expect.objectContaining(press),
        }),
      );

      await fireEvent(second, "focus", { nativeEvent: {} });
      await deliverKey(second, "keyDown", " ");
      expect(onValueChange).toHaveBeenCalledTimes(1);
      const spaceUp = await deliverKey(second, "keyUp", " ");
      expect(onValueChange).toHaveBeenCalledTimes(2);
      expect(onValueChange).toHaveBeenLastCalledWith(
        [0, 1],
        expect.objectContaining({
          reason: "trigger-press",
          event: spaceUp,
        }),
      );
    });
  });

  describe("BaseUIChangeEventDetails", () => {
    it("onValueChange cancel() prevents closing while uncontrolled", async () => {
      const change = jest.fn<void, Parameters<NonNullable<Accordion.Root.Props["onValueChange"]>>>(
        (_value, details) => details.cancel(),
      );

      await render(
        <Accordion.Root defaultValue={[0]} onValueChange={change}>
          <Accordion.Item value={0}>
            <Accordion.Header>
              <Accordion.Trigger>Trigger 1</Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel testID="panel">Panel contents 1</Accordion.Panel>
          </Accordion.Item>
        </Accordion.Root>,
      );
      const trigger = screen.getByRole("button");
      await userEvent.setup().press(trigger);
      expect(trigger).toBeExpanded();
      // React Native renders the panel string in a Text child. Expansion belongs to the panel View.
      expect(screen.getByTestId("panel")).toHaveProp("data-open");
      expect(change).toHaveBeenCalledTimes(1);
      expect(change.mock.lastCall?.[0]).toEqual([]);
    });
  });
});

describe("<Accordion.Trigger />", () => {
  it("renders the disabled attribute when disabled", async () => {
    await render(
      <Accordion.Root>
        <Accordion.Item disabled>
          <Accordion.Header>
            <Accordion.Trigger>Trigger</Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Panel>Panel</Accordion.Panel>
        </Accordion.Item>
      </Accordion.Root>,
    );
    const trigger = screen.getByRole("button", { name: "Trigger" });
    expect(trigger).toBeDisabled();
    expect(trigger).toHaveProp("accessibilityState", expect.objectContaining({ disabled: true }));
    expect(trigger).toHaveProp("focusable", false);
  });

  it("removes a disabled non-native trigger from the tab order", async () => {
    const onValueChange = jest.fn();
    await render(
      <Accordion.Root onValueChange={onValueChange}>
        <Accordion.Item disabled>
          <Accordion.Header>
            <Accordion.Trigger nativeButton={false} render={<View />}>
              Trigger
            </Accordion.Trigger>
          </Accordion.Header>
        </Accordion.Item>
      </Accordion.Root>,
    );
    const trigger = screen.getByRole("button", { name: "Trigger" });
    expect(trigger).toBeDisabled();
    expect(trigger).toHaveProp("focusable", false);
    await userEvent.setup().press(trigger);
    expect(onValueChange).not.toHaveBeenCalled();
  });
});

describe("<Collapsible.Trigger />", () => {
  it("renders the disabled attribute when disabled", async () => {
    await render(
      <Collapsible.Root disabled>
        <Collapsible.Trigger>Trigger</Collapsible.Trigger>
      </Collapsible.Root>,
    );
    const trigger = screen.getByRole("button", { name: "Trigger" });
    expect(trigger).toBeDisabled();
    expect(trigger).toHaveProp("accessibilityState", expect.objectContaining({ disabled: true }));
    expect(trigger).toHaveProp("focusable", false);
  });

  it("removes a disabled non-native trigger from the tab order", async () => {
    const onOpenChange = jest.fn();
    await render(
      <Collapsible.Root disabled onOpenChange={onOpenChange}>
        <Collapsible.Trigger nativeButton={false} render={<View />}>
          Trigger
        </Collapsible.Trigger>
      </Collapsible.Root>,
    );
    const trigger = screen.getByRole("button", { name: "Trigger" });
    expect(trigger).toBeDisabled();
    expect(trigger).toHaveProp("focusable", false);
    await userEvent.setup().press(trigger);
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe("<Collapsible.Root />", () => {
  describe("state callbacks", () => {
    it("passes state to className and style callbacks", async () => {
      const rootClass = jest.fn((state: Collapsible.Root.State) =>
        state.open ? "root-open" : "root-closed",
      );
      const triggerClass = jest.fn((state: Collapsible.Trigger.State) =>
        state.open ? "trigger-open" : "trigger-closed",
      );
      const panelClass = jest.fn((state: Collapsible.Panel.State) =>
        state.open ? "panel-open" : "panel-closed",
      );
      const style = (state: { open: boolean }) => ({ opacity: state.open ? 1 : 0.5 });
      await render(
        <Collapsible.Root testID="root" className={rootClass} style={style}>
          <Collapsible.Trigger className={triggerClass} style={style}>
            Trigger
          </Collapsible.Trigger>
          <Collapsible.Panel keepMounted testID="panel" className={panelClass} style={style}>
            Panel
          </Collapsible.Panel>
        </Collapsible.Root>,
      );

      const trigger = screen.getByRole("button", { name: "Trigger" });
      const hosts = [
        screen.getByTestId("root"),
        trigger,
        screen.getByTestId("panel", { includeHiddenElements: true }),
      ];
      for (const host of hosts) expect(host).toHaveStyle({ opacity: 0.5 });
      for (const callback of [rootClass, triggerClass, panelClass]) {
        expect(callback).toHaveBeenLastCalledWith(expect.objectContaining({ open: false }));
      }

      await userEvent.setup().press(trigger);
      for (const host of hosts) expect(host).toHaveStyle({ opacity: 1 });
      for (const callback of [rootClass, triggerClass, panelClass]) {
        expect(callback).toHaveBeenLastCalledWith(expect.objectContaining({ open: true }));
      }
    });
  });

  describe("keyboard interactions", () => {
    it.each([{ key: "Enter" }, { key: "Space" }])(
      "key: $key does not toggle or call onOpenChange when disabled",
      async ({ key }) => {
        const onOpenChange = jest.fn();
        await render(
          <Collapsible.Root disabled onOpenChange={onOpenChange}>
            <Collapsible.Trigger>Trigger</Collapsible.Trigger>
            <Collapsible.Panel>Panel</Collapsible.Panel>
          </Collapsible.Root>,
        );
        const trigger = screen.getByRole("button");
        expect(trigger).toHaveProp("focusable", false);
        await deliverKey(trigger, "keyDown", key === "Space" ? " " : key);
        await deliverKey(trigger, "keyUp", key === "Space" ? " " : key);
        expect(onOpenChange).not.toHaveBeenCalled();
        expect(trigger).not.toBeExpanded();
        expect(screen.queryByText("Panel", { includeHiddenElements: true })).toBeNull();
      },
    );
  });
});

describe("<Accordion.Panel />", () => {
  describe("server-side rendering", () => {
    it("suppresses the initial keyframe animation from inline styles when rendered open", async () => {
      await verifyServerEntrance("accordion", true);
    });
  });

  describe("React.Activity", () => {
    it("does not replay open keyframe animations from inline styles when revealing a panel opened by the user", async () => {
      await verifyActivityEntrance({
        family: "accordion",
        motion: "inline",
        initiallyOpen: false,
        keepMounted: true,
      });
    });
  });

  describe("CSS transitions", () => {
    it("keeps the closing panel visible until its exit transition completes when switching items", async () => {
      jest.useFakeTimers();
      try {
        const height = new Animated.Value(48);
        const frames = jest.fn();
        height.addListener(({ value }) => frames(value));
        const animateExit = jest.fn((complete: () => void) => {
          const motion = Animated.timing(height, {
            toValue: 0,
            duration: 300,
            useNativeDriver: false,
          });
          motion.start(({ finished }) => {
            if (finished) complete();
          });
          return () => motion.stop();
        });
        await render(
          <Accordion.Root defaultValue={[0]} multiple={false}>
            <Accordion.Item value={0}>
              <Accordion.Header>
                <Accordion.Trigger>Trigger 1</Accordion.Trigger>
              </Accordion.Header>
              <Accordion.Panel
                keepMounted
                testID="panel-1"
                onExit={animateExit}
                render={(props) => (
                  <Animated.View {...props} style={[props.style, { height, overflow: "hidden" }]} />
                )}
              >
                <View style={{ height: 48 }} />
              </Accordion.Panel>
            </Accordion.Item>
            <Accordion.Item value={1}>
              <Accordion.Header>
                <Accordion.Trigger>Trigger 2</Accordion.Trigger>
              </Accordion.Header>
              <Accordion.Panel keepMounted testID="panel-2">
                Second panel
              </Accordion.Panel>
            </Accordion.Item>
          </Accordion.Root>,
        );
        const first = screen.getByTestId("panel-1");
        expect(first).toHaveProp("data-open", "");
        expect(first).toHaveStyle({ height: 48 });

        await fireEvent.press(screen.getByRole("button", { name: "Trigger 2" }));
        expect(animateExit).toHaveBeenCalledTimes(1);
        expect(first).toHaveProp("data-ending-style", "");
        expect(first).not.toHaveStyle({ display: "none" });
        expect(first).toHaveStyle({ height: 48 });
        expect(screen.getByTestId("panel-2")).toHaveProp("data-open", "");

        await act(() => jest.advanceTimersByTime(144));
        const midway = frames.mock.lastCall?.[0];
        expect(midway).toBeGreaterThan(0);
        expect(midway).toBeLessThan(48);
        expect(first).toHaveProp("data-ending-style", "");
        expect(first).not.toHaveStyle({ display: "none" });

        await act(() => jest.advanceTimersByTime(200));
        expect(frames).toHaveBeenLastCalledWith(0);
        expect(first).toHaveStyle({ display: "none" });
        expect(first).not.toHaveProp("data-ending-style");
        expect(screen.getByTestId("panel-2")).not.toHaveStyle({ display: "none" });
      } finally {
        jest.useRealTimers();
      }
    });
  });
});

describe("<Collapsible.Panel />", () => {
  describe("server-side rendering", () => {
    it("suppresses the initial keyframe animation when rendered open", async () => {
      await verifyServerEntrance("collapsible", false);
    });

    it("suppresses the initial keyframe animation from inline styles when rendered open", async () => {
      await verifyServerEntrance("collapsible", true);
    });
  });

  describe("React.Activity", () => {
    it("does not replay open transitions when revealing an initially open panel", async () => {
      await verifyActivityEntrance({
        family: "collapsible",
        motion: "transition-test-panel",
        initiallyOpen: true,
      });
    });

    it("does not replay open transitions when revealing a panel opened by the user", async () => {
      await verifyActivityEntrance({
        family: "collapsible",
        motion: "transition-test-panel",
        initiallyOpen: false,
        keepMounted: true,
      });
    });

    it("does not replay open keyframe animations when revealing an initially open panel", async () => {
      await verifyActivityEntrance({
        family: "collapsible",
        motion: "animation-test-panel",
        initiallyOpen: true,
        keepMounted: true,
      });
    });

    it("does not replay open keyframe animations when revealing a panel opened by the user", async () => {
      await verifyActivityEntrance({
        family: "collapsible",
        motion: "animation-test-panel",
        initiallyOpen: false,
        keepMounted: true,
      });
    });

    it("does not replay open keyframe animations from inline styles when revealing a panel opened by the user", async () => {
      await verifyActivityEntrance({
        family: "collapsible",
        motion: "inline",
        initiallyOpen: false,
        keepMounted: true,
      });
    });
  });

  describe("CSS transitions", () => {
    it("restores a measured height before applying closing transition styles", async () => {
      await verifyMeasuredExit("transition");
    });

    it("unmounts a zero-size panel without waiting for unrelated transitions", async () => {
      jest.useFakeTimers();
      try {
        const opacity = new Animated.Value(1);
        const finish = jest.fn();
        const motion = Animated.timing(opacity, {
          toValue: 0,
          duration: 10_000,
          useNativeDriver: false,
        });
        await render(
          <Collapsible.Root defaultOpen>
            <Collapsible.Trigger>Trigger</Collapsible.Trigger>
            <Collapsible.Panel
              testID="panel"
              render={(props) => (
                <Animated.View {...props} style={[props.style, { height: 0, width: 0, opacity }]} />
              )}
            />
          </Collapsible.Root>,
        );
        expect(screen.getByTestId("panel")).toHaveProp("data-open", "");
        expect(screen.getByTestId("panel")).toHaveStyle({ height: 0, width: 0, opacity: 1 });
        await act(() => motion.start(finish));
        expect(finish).not.toHaveBeenCalled();
        await fireEvent.press(screen.getByRole("button"));
        await act(() => jest.advanceTimersByTime(32));
        expect(screen.queryByTestId("panel", { includeHiddenElements: true })).toBeNull();
        expect(finish).toHaveBeenCalledTimes(1);
        expect(finish).toHaveBeenCalledWith({ finished: false });
      } finally {
        jest.useRealTimers();
      }
    });

    it("finishes closing when the render function removes the panel element", async () => {
      const onOpenChange = jest.fn();
      const onExit = jest.fn();
      function RemovablePanel({
        open,
        ...props
      }: React.ComponentProps<typeof View> & { open: boolean }) {
        return open ? <View {...props} /> : null;
      }
      await render(
        <Collapsible.Root defaultOpen onOpenChange={onOpenChange}>
          <Collapsible.Trigger>Trigger</Collapsible.Trigger>
          <Collapsible.Panel
            onExit={onExit}
            testID="panel"
            render={(props, state) => <RemovablePanel {...props} open={state.open} />}
          >
            <Text>Panel</Text>
          </Collapsible.Panel>
        </Collapsible.Root>,
      );

      const trigger = screen.getByRole("button", { name: "Trigger" });
      expect(screen.getByTestId("panel")).toHaveProp("data-open", "");
      await userEvent.setup().press(trigger);
      expect(trigger).not.toBeExpanded();
      expect(screen.queryByTestId("panel", { includeHiddenElements: true })).toBeNull();
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledWith(
        false,
        expect.objectContaining({ reason: "trigger-press" }),
      );
      expect(onExit).not.toHaveBeenCalled();
      expect(trigger).not.toHaveProp("data-ending-style");
    });

    it("applies data-starting-style while opening", async () => {
      jest.useFakeTimers();
      try {
        await render(
          <Collapsible.Root>
            <Collapsible.Trigger>Trigger</Collapsible.Trigger>
            <Collapsible.Panel
              testID="panel"
              style={(state) => ({ opacity: state.transitionStatus === "starting" ? 0 : 1 })}
            >
              Panel
            </Collapsible.Panel>
          </Collapsible.Root>,
        );
        expect(screen.queryByTestId("panel", { includeHiddenElements: true })).toBeNull();
        await fireEvent.press(screen.getByRole("button"));
        const panel = screen.getByTestId("panel");
        expect(panel).toHaveProp("data-open", "");
        expect(panel).toHaveProp("data-starting-style", "");
        expect(panel).toHaveStyle({ opacity: 0 });

        await act(() => jest.advanceTimersByTime(32));
        expect(panel).not.toHaveProp("data-starting-style");
        expect(panel).toHaveStyle({ opacity: 1 });
      } finally {
        jest.useRealTimers();
      }
    });

    it("preserves inline alignment styles while measuring an opening panel", async () => {
      jest.useFakeTimers();
      try {
        const onLayout = jest.fn();
        await render(
          <Collapsible.Root>
            <Collapsible.Trigger>Trigger</Collapsible.Trigger>
            <Collapsible.Panel
              keepMounted
              testID="panel"
              style={{ width: 120, height: 80, justifyContent: "center" }}
              onLayout={onLayout}
            >
              <View style={{ height: 20, width: 24 }} />
            </Collapsible.Panel>
          </Collapsible.Root>,
        );
        const panel = screen.getByTestId("panel", { includeHiddenElements: true });
        expect(panel).toHaveStyle({ display: "none" });

        await fireEvent.press(screen.getByRole("button"));
        expect(screen.getByTestId("panel")).toBe(panel);
        expect(panel).toHaveProp("data-starting-style", "");
        expect(panel).toHaveStyle({ justifyContent: "center" });

        const layout = { x: 0, y: 0, width: 120, height: 80 };
        await fireEvent(panel, "layout", { nativeEvent: { layout } });
        expect(onLayout).toHaveBeenCalledTimes(1);
        expect(onLayout).toHaveBeenCalledWith(expect.objectContaining({ nativeEvent: { layout } }));
        expect(panel).toHaveProp("data-starting-style", "");
        expect(panel).toHaveStyle({ width: 120, height: 80, justifyContent: "center" });

        await act(() => jest.advanceTimersByTime(32));
        expect(screen.getByTestId("panel")).toBe(panel);
        expect(panel).not.toHaveProp("data-starting-style");
        expect(panel).toHaveStyle({ justifyContent: "center" });
      } finally {
        jest.useRealTimers();
      }
    });

    it("keeps the measured size when an open animation finishes during a close commit", async () => {
      jest.useFakeTimers();
      try {
        const events = jest.fn();
        const opacity = new Animated.Value(0.25);
        const height = new Animated.Value(0);
        const opacityFrames = jest.fn();
        const heightFrames = jest.fn();
        opacity.addListener(({ value }) => opacityFrames(value));
        height.addListener(({ value }) => heightFrames(value));
        const openMotion = Animated.timing(opacity, {
          toValue: 1,
          duration: 48,
          useNativeDriver: false,
        });
        let measuredWidth = 0;
        let measuredHeight = 0;

        function FinishOpenDuringClose({ open }: { open: boolean }) {
          React.useLayoutEffect(() => {
            if (!open) {
              events("close commit");
              jest.advanceTimersByTime(64);
            }
          }, [open]);
          return null;
        }

        await render(
          <Collapsible.Root defaultOpen>
            <Collapsible.Trigger>Trigger</Collapsible.Trigger>
            <Collapsible.Panel
              keepMounted
              testID="panel"
              onLayout={({ nativeEvent: { layout } }) => {
                measuredWidth = layout.width;
                measuredHeight = layout.height;
                height.setValue(layout.height);
              }}
              onExit={(complete) => {
                events("exit start", measuredWidth, measuredHeight);
                const closeMotion = Animated.timing(height, {
                  toValue: 0,
                  duration: 100,
                  useNativeDriver: false,
                });
                closeMotion.start(({ finished }) => {
                  if (finished) complete();
                });
                return () => closeMotion.stop();
              }}
              render={(props, state) => (
                <Animated.View
                  {...props}
                  style={[
                    props.style,
                    { opacity },
                    state.transitionStatus === "ending"
                      ? { height, width: measuredWidth, overflow: "hidden" }
                      : undefined,
                  ]}
                >
                  <FinishOpenDuringClose open={state.open} />
                  {props.children}
                </Animated.View>
              )}
            >
              <View style={{ width: 120, height: 48 }} />
            </Collapsible.Panel>
          </Collapsible.Root>,
        );
        const panel = screen.getByTestId("panel");
        await fireEvent(panel, "layout", {
          nativeEvent: { layout: { x: 0, y: 0, width: 120, height: 48 } },
        });
        await act(() => openMotion.start(({ finished }) => events("open finish", finished)));
        expect(events).not.toHaveBeenCalled();
        expect(panel).toHaveStyle({ opacity: 0.25 });

        await fireEvent.press(screen.getByRole("button"));
        expect(events.mock.calls).toEqual([
          ["close commit"],
          ["open finish", true],
          ["exit start", 120, 48],
        ]);
        expect(screen.getByTestId("panel", { includeHiddenElements: true })).toBe(panel);
        expect(panel).toHaveProp("data-ending-style", "");
        expect(panel).toHaveStyle({ width: 120, height: 48 });
        expect(panel).not.toHaveStyle({ display: "none" });
        expect(opacityFrames).toHaveBeenLastCalledWith(1);

        await act(() => jest.advanceTimersByTime(48));
        expect(heightFrames.mock.lastCall?.[0]).toBeGreaterThan(0);
        expect(heightFrames.mock.lastCall?.[0]).toBeLessThan(48);
        expect(panel).toHaveProp("data-ending-style", "");
        await act(() => jest.advanceTimersByTime(112));
        expect(heightFrames).toHaveBeenLastCalledWith(0);
        expect(screen.getByTestId("panel", { includeHiddenElements: true })).toBe(panel);
        expect(panel).not.toHaveProp("data-ending-style");
        expect(panel).toHaveStyle({ display: "none" });
      } finally {
        jest.useRealTimers();
      }
    });

    it("keeps exit transitions working after a close is interrupted by reopening", async () => {
      const completions: (() => void)[] = [];
      const cancel = jest.fn();
      const onExit = jest.fn((complete: () => void) => {
        completions.push(complete);
        return cancel;
      });
      await render(
        <Collapsible.Root defaultOpen>
          <Collapsible.Trigger>Trigger</Collapsible.Trigger>
          <Collapsible.Panel testID="panel" onExit={onExit}>
            Panel
          </Collapsible.Panel>
        </Collapsible.Root>,
      );
      const trigger = screen.getByRole("button");
      const panel = screen.getByTestId("panel");

      await fireEvent.press(trigger);
      expect(panel).toHaveProp("data-ending-style", "");
      expect(onExit).toHaveBeenCalledTimes(1);
      expect(panel).not.toHaveStyle({ display: "none" });

      await fireEvent.press(trigger);
      expect(cancel).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("panel")).toBe(panel);
      expect(panel).toHaveProp("data-open", "");

      await fireEvent.press(trigger);
      expect(onExit).toHaveBeenCalledTimes(2);
      await act(() => completions[0]());
      expect(screen.getByTestId("panel", { includeHiddenElements: true })).toBe(panel);
      expect(panel).toHaveProp("data-ending-style", "");
      expect(panel).not.toHaveStyle({ display: "none" });

      await act(() => {
        completions[1]();
        completions[1]();
      });
      expect(screen.queryByTestId("panel", { includeHiddenElements: true })).toBeNull();
    });

    it("does not restart the entrance transition when a close animation finishes after reopening", async () => {
      jest.useFakeTimers();
      try {
        const onStart = jest.fn();
        const cancel = jest.fn();
        let completeExit!: () => void;
        const onExit = jest.fn((complete: () => void) => {
          completeExit = complete;
          return cancel;
        });
        await render(
          <Collapsible.Root defaultOpen>
            <Collapsible.Trigger>Trigger</Collapsible.Trigger>
            <Collapsible.Panel
              testID="panel"
              onExit={onExit}
              render={(props, state) => (
                <AnimatedEntrance
                  {...props}
                  kind="transition"
                  starting={state.transitionStatus === "starting"}
                  onStart={onStart}
                />
              )}
            />
          </Collapsible.Root>,
        );
        const trigger = screen.getByRole("button");
        const panel = screen.getByTestId("panel");

        await fireEvent.press(trigger);
        expect(onExit).toHaveBeenCalledTimes(1);
        expect(panel).toHaveProp("data-ending-style", "");
        await fireEvent.press(trigger);
        expect(cancel).toHaveBeenCalledTimes(1);
        expect(onStart).toHaveBeenCalledTimes(1);
        await act(() => jest.advanceTimersByTime(96));
        expect(panel).not.toHaveProp("data-starting-style");

        await act(() => completeExit());
        expect(screen.getByTestId("panel")).toBe(panel);
        expect(panel).toHaveProp("data-open", "");
        expect(panel).not.toHaveProp("data-starting-style");
        expect(panel).toHaveStyle({ opacity: 1 });
        expect(onStart).toHaveBeenCalledTimes(1);
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe("CSS animations", () => {
    it("animates on reopen after an initially open panel is removed by the render function", async () => {
      await verifyKeyframesOnReopen("removed");
    });

    it("still animates on close and reopen after being initially open", async () => {
      await verifyKeyframesOnReopen("both");
    });

    it("still animates on reopen after being initially open when only open keyframes are defined", async () => {
      await verifyKeyframesOnReopen("enter");
    });

    it("restores measured dimensions before applying a closing keyframe animation", async () => {
      await verifyMeasuredExit("keyframes");
    });

    it("does not run the mount animation when initially open", async () => {
      const onStart = jest.fn();
      await render(
        <Collapsible.Root defaultOpen>
          <Collapsible.Trigger>Trigger</Collapsible.Trigger>
          <Collapsible.Panel
            testID="panel"
            render={(props, state) => (
              <AnimatedEntrance
                {...props}
                kind="keyframes"
                starting={state.transitionStatus === "starting"}
                onStart={onStart}
              />
            )}
          />
        </Collapsible.Root>,
      );
      const panel = screen.getByTestId("panel");
      expect(panel).toHaveProp("data-open", "");
      expect(panel).not.toHaveProp("data-starting-style");
      expect(panel).toHaveStyle({ opacity: 1 });
      expect(onStart).not.toHaveBeenCalled();
    });
  });
});
