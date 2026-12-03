import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Tabs } from "@rnbase-ui/react/tabs";
import { Field } from "@rnbase-ui/react/field";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Animated, Text } from "react-native";
import { nativeClock } from "#overlay-fixture";

const settings = globalThis as { BASE_UI_ANIMATIONS_DISABLED?: boolean | undefined };
nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });
let previousAnimationsDisabled: boolean | undefined;
beforeEach(() => {
  previousAnimationsDisabled = settings.BASE_UI_ANIMATIONS_DISABLED;
  settings.BASE_UI_ANIMATIONS_DISABLED = false;
});
afterEach(() => {
  settings.BASE_UI_ANIMATIONS_DISABLED = previousAnimationsDisabled;
});

type Animation = (complete: () => void) => void | (() => void);

function Message({
  initiallyShown = false,
  onEnter,
  onExit,
  opacity,
}: {
  initiallyShown?: boolean;
  onEnter?: Animation;
  onExit?: Animation;
  opacity: Animated.Value;
}) {
  const [shown, setShown] = React.useState(initiallyShown);
  return (
    <Field.Root>
      <Field.Control required />
      <Button onPress={() => setShown(true)}>Show</Button>
      <Button onPress={() => setShown(false)}>Hide</Button>
      <Field.Error
        match={shown}
        testID="error"
        onEnter={onEnter}
        onExit={onExit}
        render={(props) => <Animated.View {...props} style={[props.style, { opacity }]} />}
      >
        <Text>Message</Text>
      </Field.Error>
    </Field.Root>
  );
}

function fade(opacity: Animated.Value, toValue: number) {
  const finished = jest.fn();
  const start = jest.fn((complete: () => void) => {
    const animation = Animated.timing(opacity, { toValue, duration: 100, useNativeDriver: false });
    animation.start(({ finished: done }) => {
      if (done) {
        finished();
        complete();
      }
    });
    return () => animation.stop();
  });
  return { start, finished };
}

describe("<Field.Error />", () => {
  describe("animations", () => {
    it("triggers enter animation via data-starting-style when mounting", async () => {
      const opacity = new Animated.Value(0);
      const enter = fade(opacity, 1);
      await render(<Message opacity={opacity} onEnter={enter.start} />);
      expect(screen.queryByTestId("error")).toBeNull();
      await fireEvent.press(screen.getByText("Show"));
      const error = screen.getByTestId("error");
      expect(error).toHaveProp("data-starting-style", "");
      expect(enter.start).toHaveBeenCalledTimes(1);
      expect(enter.finished).not.toHaveBeenCalled();
      await nativeClock.tickAsync(160);
      expect(enter.finished).toHaveBeenCalledTimes(1);
      expect(error).toHaveStyle({ opacity: 1 });
      expect(screen.getByText("Message")).toBeVisible();
    });

    it("applies data-ending-style before unmount", async () => {
      const opacity = new Animated.Value(1);
      const exit = fade(opacity, 0);
      await render(<Message initiallyShown opacity={opacity} onExit={exit.start} />);
      await fireEvent.press(screen.getByText("Hide"));
      const error = screen.getByTestId("error");
      expect(error).toHaveProp("data-ending-style", "");
      expect(exit.start).toHaveBeenCalledTimes(1);
      await nativeClock.tickAsync(35);
      expect(screen.getByTestId("error")).toBe(error);
      expect(exit.finished).not.toHaveBeenCalled();
      await nativeClock.tickAsync(130);
      expect(exit.finished).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId("error")).toBeNull();
    });

    it("ignores a retained exit completion after a field error reopens", async () => {
      const opacity = new Animated.Value(1);
      const cleanup = jest.fn();
      const exit = jest.fn((_complete: () => void) => cleanup);
      await render(<Message initiallyShown opacity={opacity} onExit={exit} />);
      await fireEvent.press(screen.getByText("Hide"));
      const error = screen.getByTestId("error");
      const complete = exit.mock.calls[0]![0];
      await fireEvent.press(screen.getByText("Show"));
      expect(cleanup).toHaveBeenCalledTimes(1);
      await act(complete);
      expect(screen.getByTestId("error")).toBe(error);
      expect(error).not.toHaveProp("data-ending-style");
    });
  });
});

function Panels({
  opacity,
  onEnter,
  onExit,
  keepMounted = false,
}: {
  opacity: Animated.Value;
  onEnter?: Animation;
  onExit?: Animation;
  keepMounted?: boolean;
}) {
  const panel = (value: string, text: string) => (
    <Tabs.Panel
      value={value}
      testID={value}
      keepMounted={keepMounted}
      onEnter={value === "two" ? onEnter : undefined}
      onExit={value === "one" ? onExit : undefined}
      render={(props) => <Animated.View {...props} style={[props.style, { opacity }]} />}
    >
      <Text>{text}</Text>
    </Tabs.Panel>
  );
  return (
    <Tabs.Root defaultValue="one">
      <Tabs.List>
        <Tabs.Tab value="one">One</Tabs.Tab>
        <Tabs.Tab value="two">Two</Tabs.Tab>
      </Tabs.List>
      {panel("one", "Panel one")}
      {panel("two", "Panel two")}
    </Tabs.Root>
  );
}

describe("<Tabs.Panel />", () => {
  describe("animations", () => {
    it("triggers enter animation via data-starting-style when mounting", async () => {
      const opacity = new Animated.Value(0);
      const enter = fade(opacity, 1);
      await render(<Panels opacity={opacity} onEnter={enter.start} />);
      expect(screen.queryByTestId("two")).toBeNull();
      await fireEvent.press(screen.getByRole("tab", { name: "Two" }));
      const panel = screen.getByTestId("two");
      expect(panel).toHaveProp("data-starting-style", "");
      expect(enter.start).toHaveBeenCalledTimes(1);
      await nativeClock.tickAsync(160);
      expect(enter.finished).toHaveBeenCalledTimes(1);
      expect(panel).toHaveStyle({ opacity: 1 });
      expect(screen.getByText("Panel two")).toBeVisible();
    });

    it("applies data-ending-style before unmount", async () => {
      const opacity = new Animated.Value(1);
      const exit = fade(opacity, 0);
      await render(<Panels opacity={opacity} onExit={exit.start} />);
      const panel = screen.getByTestId("one");
      await fireEvent.press(screen.getByRole("tab", { name: "Two" }));
      expect(screen.getByTestId("one", { includeHiddenElements: true })).toBe(panel);
      expect(panel).toHaveProp("data-ending-style", "");
      await nativeClock.tickAsync(35);
      expect(exit.finished).not.toHaveBeenCalled();
      expect(screen.getByTestId("one", { includeHiddenElements: true })).toBe(panel);
      await nativeClock.tickAsync(130);
      expect(exit.finished).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId("one", { includeHiddenElements: true })).toBeNull();
    });

    it("hides a kept panel after its exit and cancels the pending exit on reactivation", async () => {
      const opacity = new Animated.Value(1);
      const cancel = jest.fn();
      const exit = jest.fn((_complete: () => void) => cancel);
      await render(<Panels opacity={opacity} onExit={exit} keepMounted />);
      const panel = screen.getByTestId("one");
      await fireEvent.press(screen.getByRole("tab", { name: "Two" }));
      const first = exit.mock.calls[0]![0];
      await fireEvent.press(screen.getByRole("tab", { name: "One" }));
      expect(cancel).toHaveBeenCalledTimes(1);
      await act(first);
      expect(panel).toBeVisible();
      await fireEvent.press(screen.getByRole("tab", { name: "Two" }));
      await act(exit.mock.calls[1]![0]);
      expect(screen.getByTestId("one", { includeHiddenElements: true })).toBe(panel);
      expect(panel).not.toBeVisible();
    });
  });
});
