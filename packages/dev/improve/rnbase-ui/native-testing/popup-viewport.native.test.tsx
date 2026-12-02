import * as React from "react";
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { Tooltip } from "@rnbase-ui/react/tooltip";
import { cancellablePressEvent } from "#events";

const parts = { Menu, Popover, PreviewCard, Tooltip };
type Popup = keyof typeof parts;
type ViewportState =
  | Menu.Viewport.State
  | Popover.Viewport.State
  | PreviewCard.Viewport.State
  | Tooltip.Viewport.State;
type Measure = React.ComponentRef<typeof View>["measureInWindow"];
type Rect = Parameters<Parameters<Measure>[0]>;
const boxes = {
  A: [20, 40, 100, 80],
  B: [50, 50, 10, 10],
  C: [180, 170, 20, 20],
} satisfies Record<string, Rect>;

function measure(box: Rect): Measure {
  return (receive) => receive(...box);
}

function withMeasurement(implementation: Measure) {
  return (view: React.ComponentRef<typeof View> | null) => {
    if (view) {
      Object.defineProperty(view, "measureInWindow", { configurable: true, value: implementation });
    }
  };
}

const firstTriggerRef = withMeasurement(measure(boxes.A));
const secondTriggerRef = withMeasurement(measure(boxes.B));
const thirdTriggerRef = withMeasurement(measure(boxes.C));

function fixture({
  name = "Popover",
  firstKey = "A",
  firstMeasure,
  secondMeasure,
  secondPayload = "B",
  controlledOpen,
  controlledTrigger,
  transitionDuration,
  side = "bottom",
  onState,
  onOpenChange,
}: {
  name?: Popup;
  firstKey?: string;
  firstMeasure?: Measure;
  secondMeasure?: Measure;
  secondPayload?: string;
  controlledOpen?: boolean;
  controlledTrigger?: string;
  transitionDuration?: number;
  side?: Popover.Positioner.Props["side"];
  onState?: (state: ViewportState) => void;
  onOpenChange?: (open: boolean, details: Pick<Popover.Root.ChangeEventDetails, "cancel">) => void;
} = {}) {
  const { Root, Trigger, Portal, Positioner, Popup, Viewport } = parts[name];
  const takesModal = name === "Menu" || name === "Popover";
  const firstRef = firstMeasure ? withMeasurement(firstMeasure) : firstTriggerRef;
  const secondRef = secondMeasure ? withMeasurement(secondMeasure) : secondTriggerRef;
  const triggerOptions = name === "PreviewCard" || name === "Tooltip" ? { delay: 0 } : {};
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Outside" />
      <Root
        {...(takesModal ? { modal: false } : {})}
        open={controlledOpen}
        triggerId={controlledTrigger}
        onOpenChange={onOpenChange}
      >
        {({ payload }: { payload: unknown }) => (
          <>
            <Trigger
              {...triggerOptions}
              key={firstKey}
              id="a"
              testID="trigger-A"
              payload="A"
              ref={firstRef}
            >
              Trigger A
            </Trigger>
            <Trigger
              {...triggerOptions}
              id="b"
              testID="trigger-B"
              payload={secondPayload}
              ref={secondRef}
            >
              Trigger B
            </Trigger>
            <Trigger
              {...triggerOptions}
              id="c"
              testID="trigger-C"
              payload="C"
              ref={thirdTriggerRef}
            >
              Trigger C
            </Trigger>
            <Portal keepMounted>
              <Positioner
                testID="positioner"
                side={side}
                collisionAvoidance={{ side: "none", align: "none" }}
              >
                <Popup testID="popup">
                  <Viewport
                    testID="viewport"
                    {...(transitionDuration === undefined ? {} : { transitionDuration })}
                    render={(props, state) => {
                      onState?.(state);
                      return <View {...props} />;
                    }}
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Content ${String(payload)}`}
                    >
                      <Text>{`Content ${String(payload)}`}</Text>
                    </Pressable>
                  </Viewport>
                </Popup>
              </Positioner>
            </Portal>
          </>
        )}
      </Root>
    </>
  );
}

function viewport() {
  return screen.getByTestId("viewport", { includeHiddenElements: true });
}

function layer(type: "current" | "previous") {
  return screen.container.queryAll(
    (node) => typeof node.type === "string" && `data-${type}` in node.props,
  )[0];
}

function direction() {
  return viewport().props["data-activation-direction"]?.split(" ").filter(Boolean);
}

async function activate(name: Popup, trigger: "A" | "B" | "C") {
  const target = screen.getByTestId(`trigger-${trigger}`);
  if (name === "Tooltip") {
    await fireEvent(target, "longPress", cancellablePressEvent());
  } else if (name === "PreviewCard") {
    await fireEvent(target, "focus", cancellablePressEvent());
  } else {
    await fireEvent.press(target, cancellablePressEvent());
  }
  await fireEvent.layout(screen.getByTestId("positioner", { includeHiddenElements: true }), {
    x: 0,
    y: 0,
    width: 140,
    height: 80,
  });
}

function controlAnimations() {
  const animations: { stop: jest.Mock; finish: (finished: boolean) => void }[] = [];
  const timing = jest.spyOn(Animated, "timing").mockImplementation(() => {
    let complete: Parameters<ReturnType<typeof Animated.timing>["start"]>[0];
    const stop = jest.fn(() => complete?.({ finished: false }));
    animations.push({ stop, finish: (finished) => complete?.({ finished }) });
    return {
      start: (callback) => {
        complete = callback ?? undefined;
      },
      stop,
      reset: jest.fn(),
    };
  });
  return { animations, timing };
}

function runTimingOnJs() {
  // The React Native Jest preset completes native-driver animations after one frame.
  const timing = Animated.timing;
  jest
    .spyOn(Animated, "timing")
    .mockImplementation((value, config) => timing(value, { ...config, useNativeDriver: false }));
}

jest.setTimeout(15_000);
afterEach(() => jest.restoreAllMocks());

describe.each(Object.keys(parts) as Popup[])("native %s viewport conformance", (name) => {
  it.each([undefined, 0])(
    "switches immediately without styling at duration %s",
    async (duration) => {
      const { timing } = controlAnimations();
      const onState = jest.fn();
      await render(fixture({ name, onState, transitionDuration: duration }));
      await activate(name, "A");
      const first = layer("current");
      expect(first).toHaveTextContent("Content A");
      expect(first.props.style).toBeUndefined();
      expect(layer("previous")).toBeUndefined();
      expect(direction()).toBeUndefined();

      await activate(name, "B");
      expect(layer("current")).not.toBe(first);
      expect(layer("current")).toHaveTextContent("Content B");
      expect(layer("current").props.style).toBeUndefined();
      expect(layer("previous")).toBeUndefined();
      expect(screen.queryByText("Content A", { includeHiddenElements: true })).toBeNull();
      expect(screen.getByRole("button", { name: "Content B" })).toBeVisible();
      expect(viewport().props["data-transitioning"]).toBeUndefined();
      expect(direction()).toEqual(["left", "up"]);
      expect(onState.mock.calls.every(([state]) => !state.transitioning)).toBe(true);
      expect(timing).not.toHaveBeenCalled();
    },
  );

  it("renders current and outgoing content, uses physical trigger centers, and settles", async () => {
    const { animations, timing } = controlAnimations();
    const state = jest.fn();
    await render(fixture({ name, onState: state, transitionDuration: 300 }));
    await activate(name, "A");
    const first = layer("current");
    expect(first).toHaveTextContent("Content A");
    expect(layer("previous")).toBeUndefined();
    expect(state).toHaveBeenLastCalledWith(
      expect.objectContaining({ transitioning: false, activationDirection: undefined }),
    );

    await fireEvent.layout(first, { x: 0, y: 0, width: 126, height: 52 });
    await activate(name, "B");

    expect(layer("current")).not.toBe(first);
    expect(layer("current")).toHaveTextContent("Content B");
    expect(layer("previous")).toBe(first);
    expect(layer("previous")).toHaveTextContent("Content A");
    expect(StyleSheet.flatten(layer("previous").props.style)).toMatchObject({
      position: "absolute",
      width: 126,
      height: 52,
    });
    expect(layer("previous")).toHaveProp("pointerEvents", "none");
    expect(layer("previous")).toHaveProp("accessibilityElementsHidden", true);
    expect(layer("previous")).toHaveProp("importantForAccessibility", "no-hide-descendants");
    expect(screen.queryByRole("button", { name: "Content A" })).toBeNull();
    expect(screen.getByRole("button", { name: "Content B" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Outside" })).toBeDefined();
    expect(viewport()).toHaveProp("data-transitioning", "");
    expect(viewport().props.transitionDuration).toBeUndefined();
    expect(direction()).toEqual(["left", "up"]);
    expect(state).toHaveBeenLastCalledWith(
      expect.objectContaining({ transitioning: true, activationDirection: "left up" }),
    );
    expect(timing).toHaveBeenLastCalledWith(
      expect.any(Animated.Value),
      expect.objectContaining({ duration: 300, useNativeDriver: true }),
    );

    const current = layer("current");
    await act(() => animations.at(-1)?.finish(true));
    expect(layer("previous")).toBeUndefined();
    expect(layer("current")).toBe(current);
    expect(screen.getByRole("button", { name: "Content B" })).toBeVisible();
    expect(viewport().props["data-transitioning"]).toBeUndefined();
    expect(state).toHaveBeenLastCalledWith(
      expect.objectContaining({ transitioning: false, activationDirection: "left up" }),
    );
  });
});

it("replaces the outgoing content and ignores measurements and completions from older switches", async () => {
  const { animations, timing } = controlAnimations();
  const pending: Parameters<Measure>[0][] = [];
  let deferFirst = false;
  const firstMeasure: Measure = (receive) => {
    if (deferFirst) {
      pending.push(receive);
    } else {
      receive(...boxes.A);
    }
  };
  await render(fixture({ firstMeasure, transitionDuration: 10_000 }));
  await activate("Popover", "A");
  deferFirst = true;
  await activate("Popover", "B");
  expect(pending.length).toBeGreaterThan(0);
  expect(layer("previous")).toHaveTextContent("Content A");
  const replaced = animations.at(-1)!;

  await activate("Popover", "C");
  expect(layer("previous")).toHaveTextContent("Content B");
  expect(layer("current")).toHaveTextContent("Content C");
  expect(direction()).toEqual(["right", "down"]);
  expect(replaced.stop).toHaveBeenCalledTimes(1);

  await act(() => {
    pending.forEach((receive) => receive(...boxes.A));
    replaced.finish(true);
  });
  expect(direction()).toEqual(["right", "down"]);
  expect(layer("previous")).toHaveTextContent("Content B");
  expect(viewport()).toHaveProp("data-transitioning", "");
  expect(timing).toHaveBeenLastCalledWith(
    expect.any(Animated.Value),
    expect.objectContaining({ duration: 10_000 }),
  );

  await act(() => animations.at(-1)?.finish(true));
  expect(layer("previous")).toBeUndefined();
  expect(layer("current")).toHaveTextContent("Content C");
});

it("restarts the entry animation when a lagging payload remounts current content", async () => {
  const { animations, timing } = controlAnimations();
  const content = (secondPayload: string) => fixture({ secondPayload, transitionDuration: 10_000 });
  const view = await render(content("A"));
  await activate("Popover", "A");
  await activate("Popover", "B");
  const first = layer("previous");
  const pending = layer("current");
  expect(pending).toHaveTextContent("Content A");
  await view.rerender(content("Ready"));
  expect(layer("current")).not.toBe(pending);
  expect(layer("current")).toHaveTextContent("Content Ready");
  expect(layer("previous")).toBe(first);
  expect(animations[0].stop).toHaveBeenCalledTimes(1);
  expect(timing).toHaveBeenLastCalledWith(
    expect.any(Animated.Value),
    expect.objectContaining({ duration: 10_000 }),
  );

  await act(() => animations[0].finish(true));
  expect(layer("previous")).toBe(first);
  await act(() => animations.at(-1)?.finish(true));
  expect(layer("previous")).toBeUndefined();
  expect(direction()).toEqual(["left", "up"]);

  const settled = layer("current");
  await view.rerender(content("Changed"));
  expect(layer("current")).toBe(settled);
  expect(settled).toHaveTextContent("Content Changed");
});

it("cancels on close, ignores a closed trigger remount, and transitions again after reopening", async () => {
  const { animations } = controlAnimations();
  const content = (controlledOpen: boolean, controlledTrigger: string, firstKey?: string) => (
    <React.StrictMode>
      {fixture({ controlledOpen, controlledTrigger, firstKey, transitionDuration: 200 })}
    </React.StrictMode>
  );
  const view = await render(content(true, "b"));
  await view.rerender(content(true, "a"));
  expect(layer("previous")).toHaveTextContent("Content B");
  const interrupted = animations.at(-1)!;

  await view.rerender(content(false, "a"));
  expect(interrupted.stop).toHaveBeenCalledTimes(1);
  expect(layer("previous")).toBeUndefined();
  const count = animations.length;
  await view.rerender(content(false, "a", "remount"));
  expect(viewport().props["data-transitioning"]).toBeUndefined();
  expect(animations).toHaveLength(count);

  await view.rerender(content(true, "a", "remount"));
  expect(layer("previous")).toBeUndefined();
  await view.rerender(content(true, "b", "remount"));
  expect(layer("previous")).toHaveTextContent("Content A");
  expect(layer("current")).toHaveTextContent("Content B");
  await act(() => interrupted.finish(true));
  expect(layer("previous")).toHaveTextContent("Content A");

  const last = animations.at(-1)!;
  await view.unmount();
  expect(last.stop).toHaveBeenCalledTimes(1);
  await act(() => last.finish(true));
});

it("respects reduced motion while preserving direction and trigger remounts", async () => {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValueOnce(true);
  const { timing } = controlAnimations();
  await render(fixture({ transitionDuration: 300 }));
  await activate("Popover", "A");
  const initial = layer("current");
  await activate("Popover", "B");
  expect(layer("current")).not.toBe(initial);
  expect(layer("current")).toHaveTextContent("Content B");
  expect(layer("previous")).toBeUndefined();
  expect(viewport().props["data-transitioning"]).toBeUndefined();
  expect(direction()).toEqual(["left", "up"]);
  expect(timing).not.toHaveBeenCalled();
});

it("cancels an in-flight animation when reduce motion is turned on", async () => {
  const subscribe = jest.spyOn(AccessibilityInfo, "addEventListener");
  subscribe.mockClear();
  const { animations } = controlAnimations();
  await render(fixture({ transitionDuration: 300 }));
  await activate("Popover", "A");
  await activate("Popover", "B");
  expect(layer("previous")).toBeDefined();
  const count = animations.length;
  const interrupted = animations.at(-1)!;

  const listener = subscribe.mock.calls.find(([event]) => event === "reduceMotionChanged")?.[1];
  expect(listener).toEqual(expect.any(Function));
  await act(() => listener?.(true));
  expect(layer("previous")).toBeUndefined();
  expect(interrupted.stop).toHaveBeenCalledTimes(1);
  expect(direction()).toEqual(["left", "up"]);

  await act(() => listener?.(false));
  expect(layer("previous")).toBeUndefined();
  expect(animations).toHaveLength(count);
});

it("cancels an active transition when its duration becomes zero", async () => {
  const { animations } = controlAnimations();
  const view = await render(fixture({ transitionDuration: 300 }));
  await activate("Popover", "A");
  await activate("Popover", "B");
  const count = animations.length;
  const interrupted = animations.at(-1)!;
  const current = layer("current");

  await view.rerender(fixture({ transitionDuration: 0 }));
  expect(interrupted.stop).toHaveBeenCalledTimes(1);
  expect(layer("previous")).toBeUndefined();
  expect(layer("current")).toBe(current);
  expect(viewport().props["data-transitioning"]).toBeUndefined();

  await view.rerender(fixture({ transitionDuration: 200 }));
  await act(() => interrupted.finish(false));
  expect(animations).toHaveLength(count);
  expect(layer("current")).toBe(current);
  expect(screen.getByRole("button", { name: "Content B" })).toBeVisible();
});

it("leaves current content and direction intact when a trigger change is canceled", async () => {
  const { animations } = controlAnimations();
  let cancel = false;
  const onOpenChange = jest.fn(
    (_open: boolean, details: Pick<Popover.Root.ChangeEventDetails, "cancel">) => {
      if (cancel) {
        details.cancel();
      }
    },
  );
  await render(fixture({ onOpenChange, transitionDuration: 300 }));
  await activate("Popover", "A");
  const first = layer("current");

  cancel = true;
  await activate("Popover", "B");
  expect(onOpenChange).toHaveBeenLastCalledWith(
    true,
    expect.objectContaining({ isCanceled: true }),
  );
  expect(layer("current")).toBe(first);
  expect(layer("previous")).toBeUndefined();
  expect(direction()).toBeUndefined();
  expect(animations).toHaveLength(0);
});

it("omits an axis within the upstream activation tolerance", async () => {
  controlAnimations();
  // The centers are (70, 80) and (75, 130). An offset of five has no horizontal token.
  await render(fixture({ secondMeasure: measure([70, 125, 10, 10]), transitionDuration: 300 }));
  await activate("Popover", "A");
  await activate("Popover", "B");
  expect(direction()).toEqual(["down"]);
});

it("clears the outgoing native view when the timing animation completes", async () => {
  jest.useFakeTimers();
  runTimingOnJs();
  try {
    await render(fixture({ transitionDuration: 300 }));
    await activate("Popover", "A");
    await activate("Popover", "B");
    expect(layer("previous")).toHaveTextContent("Content A");
    await act(() => jest.advanceTimersByTime(280));
    expect(layer("previous")).toHaveTextContent("Content A");
    expect(viewport()).toHaveProp("data-transitioning", "");
    await act(() => jest.advanceTimersByTime(40));
    expect(layer("previous")).toBeUndefined();
    expect(screen.getByRole("button", { name: "Content B" })).toBeVisible();
    expect(direction()).toEqual(["left", "up"]);
  } finally {
    jest.useRealTimers();
  }
});

it("runs the full 10-second transition after the latest of several rapid swaps", async () => {
  jest.useFakeTimers();
  runTimingOnJs();
  try {
    await render(fixture({ transitionDuration: 10_000 }));
    await activate("Popover", "A");
    await activate("Popover", "B");
    await act(() => jest.advanceTimersByTime(100));
    await activate("Popover", "C");
    await act(() => jest.advanceTimersByTime(100));
    await activate("Popover", "A");
    const current = layer("current");

    await act(() => jest.advanceTimersByTime(9_900));
    expect(layer("previous")).toHaveTextContent("Content C");
    expect(current).toHaveTextContent("Content A");
    expect(viewport()).toHaveProp("data-transitioning", "");
    await act(() => jest.advanceTimersByTime(130));
    expect(layer("previous")).toBeUndefined();
    expect(layer("current")).toBe(current);
    expect(screen.getByRole("button", { name: "Content A" })).toBeVisible();
    expect(viewport().props["data-transitioning"]).toBeUndefined();
  } finally {
    jest.useRealTimers();
  }
});

it("clears the outgoing view when the native driver interrupts the current animation", async () => {
  const { animations } = controlAnimations();
  await render(fixture({ transitionDuration: 300 }));
  await activate("Popover", "A");
  await activate("Popover", "B");
  expect(layer("previous")).toHaveTextContent("Content A");

  await act(() => animations.at(-1)?.finish(false));
  expect(layer("previous")).toBeUndefined();
  expect(viewport().props["data-transitioning"]).toBeUndefined();
  expect(screen.getByRole("button", { name: "Content B" })).toBeVisible();
});

it.each([
  ["top", "rtl", { bottom: 0, left: 0 }],
  ["bottom", "ltr", { top: 0, left: 0 }],
  ["left", "rtl", { top: 0, right: 0 }],
  ["right", "ltr", { top: 0, left: 0 }],
  ["inline-start", "ltr", { top: 0, right: 0 }],
  ["inline-start", "rtl", { top: 0, left: 0 }],
  ["inline-end", "ltr", { top: 0, left: 0 }],
  ["inline-end", "rtl", { top: 0, right: 0 }],
] as const)("anchors outgoing content for %s in %s", async (side, textDirection, expected) => {
  controlAnimations();
  await render(
    <DirectionProvider direction={textDirection}>
      {fixture({ side, transitionDuration: 300 })}
    </DirectionProvider>,
  );
  await activate("Popover", "A");
  await fireEvent.layout(layer("current"), { x: 0, y: 0, width: 100, height: 30 });
  await activate("Popover", "B");
  expect(StyleSheet.flatten(layer("previous").props.style)).toMatchObject({
    ...expected,
    width: 100,
    height: 30,
  });
  expect(direction()).toEqual(["left", "up"]);
});
