import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { Radio } from "@rnbase-ui/react/radio";
import { RadioGroup } from "@rnbase-ui/react/radio-group";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Animated, View, type ViewProps } from "react-native";
import { nativeClock } from "#overlay-fixture";

type Kind = "checkbox" | "radio";
type Animation = (complete: () => void) => void | (() => void);
const hidden = { includeHiddenElements: true };
const settings = globalThis as { BASE_UI_ANIMATIONS_DISABLED?: boolean | undefined };
const indicator = (id = "indicator") => screen.getByTestId(id, hidden);

nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });
let previousAnimationsDisabled: boolean | undefined;
beforeEach(() => {
  previousAnimationsDisabled = settings.BASE_UI_ANIMATIONS_DISABLED;
  settings.BASE_UI_ANIMATIONS_DISABLED = false;
});
afterEach(() => {
  settings.BASE_UI_ANIMATIONS_DISABLED = previousAnimationsDisabled;
});

function recordAnimation(start: number, end: number, duration = 1) {
  const opacity = new Animated.Value(start);
  let value = start;
  opacity.addListener(({ value: current }) => (value = current));
  const finished = jest.fn<void, [boolean]>();
  const completions: Array<() => void> = [];
  const run = jest.fn<ReturnType<Animation>, Parameters<Animation>>((complete) => {
    completions.push(complete);
    opacity.setValue(start);
    const animation = Animated.timing(opacity, { toValue: end, duration, useNativeDriver: false });
    animation.start(({ finished: completed }) => {
      finished(completed);
      if (completed) complete();
    });
    return () => animation.stop();
  });
  function renderIndicator({ style, ...props }: ViewProps) {
    return <Animated.View {...props} style={[style, { opacity }]} />;
  }
  return { run, finished, completions, renderIndicator, value: () => value };
}

type Motion = ReturnType<typeof recordAnimation>;

function Fixture({
  kind,
  initialChecked = true,
  keepMounted,
  duplicateRadio,
  enter,
  exit,
}: {
  kind: Kind;
  initialChecked?: boolean;
  keepMounted?: boolean;
  duplicateRadio?: boolean;
  enter?: Motion;
  exit?: Motion;
}) {
  const [checked, setChecked] = React.useState(initialChecked);
  const Indicator = kind === "checkbox" ? Checkbox.Indicator : Radio.Indicator;
  const animated = (
    <Indicator
      testID="indicator"
      onEnter={enter?.run}
      onExit={exit?.run}
      keepMounted={keepMounted}
      render={enter?.renderIndicator ?? exit?.renderIndicator}
    />
  );
  return (
    <View>
      <Button onPress={() => setChecked(true)}>{kind === "radio" ? "Select a" : "Check"}</Button>
      <Button onPress={() => setChecked(false)}>{kind === "radio" ? "Select b" : "Uncheck"}</Button>
      {kind === "checkbox" ? (
        <Checkbox.Root checked={checked}>{animated}</Checkbox.Root>
      ) : (
        <RadioGroup value={checked ? "a" : "b"}>
          <Radio.Root value="a">{animated}</Radio.Root>
          <Radio.Root value={duplicateRadio ? "a" : "b"}>
            <Radio.Indicator testID="second-radio-indicator" keepMounted={keepMounted} />
          </Radio.Root>
        </RadioGroup>
      )}
    </View>
  );
}

async function change(kind: Kind, checked: boolean) {
  const name =
    kind === "radio" ? (checked ? "Select a" : "Select b") : checked ? "Check" : "Uncheck";
  await fireEvent.press(screen.getByRole("button", { name }));
}

async function keepMountedOnCompletion(kind: Kind) {
  const exit = recordAnimation(1, 0);
  await render(<Fixture kind={kind} keepMounted duplicateRadio={kind === "radio"} exit={exit} />);
  const before = indicator();
  const second = kind === "radio" ? indicator("second-radio-indicator") : null;
  expect(before).toHaveProp("data-checked", "");
  expect(exit.run).not.toHaveBeenCalled();

  await change(kind, false);
  expect(indicator()).toBe(before);
  expect(before).toHaveProp("data-ending-style", "");
  expect(exit.run).toHaveBeenCalledTimes(1);
  expect(exit.finished).not.toHaveBeenCalled();
  await nativeClock.tickAsync(32);

  expect(exit.finished.mock.calls).toEqual([[true]]);
  expect(exit.value()).toBe(0);
  expect(indicator()).toBe(before);
  expect(before).toHaveProp("data-unchecked", "");
  expect(before).not.toHaveProp("data-ending-style");
  if (second) expect(indicator("second-radio-indicator")).toBe(second);
}

async function animateEntry(kind: Kind) {
  const enter = recordAnimation(0, 1);
  await render(<Fixture kind={kind} initialChecked={false} enter={enter} />);
  expect(screen.queryByTestId("indicator", hidden)).toBeNull();
  if (kind === "radio") expect(indicator("second-radio-indicator")).toBeOnTheScreen();

  await change(kind, true);
  const host = indicator();
  expect(host).toHaveProp("data-starting-style", "");
  expect(enter.run).toHaveBeenCalledTimes(1);
  expect(enter.finished).not.toHaveBeenCalled();
  await nativeClock.tickAsync(32);
  expect(enter.finished.mock.calls).toEqual([[true]]);
  expect(enter.value()).toBe(1);
  expect(indicator()).toBe(host);
  expect(host).not.toHaveProp("data-starting-style");
  if (kind === "radio") expect(screen.queryByTestId("second-radio-indicator", hidden)).toBeNull();
}

async function animateExit(kind: Kind) {
  const exit = recordAnimation(1, 0);
  await render(<Fixture kind={kind} exit={exit} />);
  const before = indicator();

  await change(kind, false);
  expect(indicator()).toBe(before);
  expect(before).toHaveProp("data-ending-style", "");
  expect(exit.finished).not.toHaveBeenCalled();
  if (kind === "radio") expect(indicator("second-radio-indicator")).toBeOnTheScreen();

  await nativeClock.tickAsync(32);
  expect(exit.finished.mock.calls).toEqual([[true]]);
  expect(screen.queryByTestId("indicator", hidden)).toBeNull();
}

describe("<Checkbox.Indicator />", () => {
  it("should remove the indicator when the animation finishes", () =>
    keepMountedOnCompletion("checkbox"));

  describe("animations", () => {
    it("triggers enter animation via data-starting-style when mounting", () =>
      animateEntry("checkbox"));

    it("applies data-ending-style before unmount", () => animateExit("checkbox"));

    it("removes all indicators in a single commit when multiple checkboxes are unchecked", async () => {
      const motions = Array.from({ length: 10 }, () => recordAnimation(1, 0));
      const hosts = new Map<number, React.ComponentRef<typeof View>>();
      const counts: number[] = [];
      const refs = motions.map((_, index) => (host: React.ComponentRef<typeof View> | null) => {
        if (host) hosts.set(index, host);
        else hosts.delete(index);
      });

      function Group() {
        const [checked, setChecked] = React.useState(true);
        return (
          <View>
            <Button onPress={() => setChecked(false)}>Uncheck</Button>
            <React.Profiler id="checkboxes" onRender={() => counts.push(hosts.size)}>
              {motions.map((motion, index) => (
                <Checkbox.Root key={index} checked={checked}>
                  <Checkbox.Indicator
                    testID={`indicator-${index}`}
                    ref={refs[index]}
                    onExit={motion.run}
                    render={motion.renderIndicator}
                  />
                </Checkbox.Root>
              ))}
            </React.Profiler>
          </View>
        );
      }

      await render(<Group />);
      expect(hosts.size).toBe(10);
      const originalHosts = [...hosts.values()];
      const commitsBeforeUncheck = counts.length;
      await change("checkbox", false);
      expect([...hosts.values()]).toEqual(originalHosts);
      expect(motions.every((motion) => motion.run.mock.calls.length === 1)).toBe(true);
      expect(motions.every((motion) => motion.finished.mock.calls.length === 0)).toBe(true);

      await nativeClock.tickAsync(32);
      expect(motions.map((motion) => motion.finished.mock.calls)).toEqual(
        motions.map(() => [[true]]),
      );
      const exitCounts = counts.slice(commitsBeforeUncheck);
      expect(exitCounts).toContain(10);
      expect(exitCounts.filter((count) => count === 0)).toHaveLength(1);
      expect(exitCounts.every((count) => count === 0 || count === 10)).toBe(true);
      expect(screen.queryByTestId("indicator-0", hidden)).toBeNull();
      expect(screen.queryByTestId("indicator-9", hidden)).toBeNull();
    });
  });
});

describe("<Radio.Indicator />", () => {
  it("should remove the indicator when the animation finishes", () =>
    keepMountedOnCompletion("radio"));

  describe("animations", () => {
    it("triggers enter animation via data-starting-style when mounting", () =>
      animateEntry("radio"));

    it("applies data-ending-style before unmount", () => animateExit("radio"));
  });
});

it("keeps an entering indicator animating after its starting state clears", async () => {
  const enter = recordAnimation(0, 1, 100);
  await render(<Fixture kind="checkbox" initialChecked={false} enter={enter} />);
  await change("checkbox", true);
  const host = indicator();
  expect(host).toHaveProp("data-starting-style", "");

  await nativeClock.tickAsync(32);
  expect(host).not.toHaveProp("data-starting-style");
  expect(enter.value()).toBeGreaterThan(0);
  expect(enter.value()).toBeLessThan(1);
  expect(enter.finished).not.toHaveBeenCalled();

  await nativeClock.tickAsync(100);
  expect(indicator()).toBe(host);
  expect(enter.run).toHaveBeenCalledTimes(1);
  expect(enter.finished.mock.calls).toEqual([[true]]);
});

it.each(["checkbox", "radio"] as const)(
  "cancels an interrupted %s indicator exit",
  async (kind) => {
    const exit = recordAnimation(1, 0, 300);
    const tree = await render(<Fixture kind={kind} exit={exit} />);
    const host = indicator();
    await change(kind, false);
    await nativeClock.tickAsync(80);
    expect(exit.value()).toBeGreaterThan(0);
    expect(exit.value()).toBeLessThan(1);
    await change(kind, true);
    expect(indicator()).toBe(host);
    expect(host).not.toHaveProp("data-ending-style");
    expect(exit.finished.mock.calls).toEqual([[false]]);

    await change(kind, false);
    const [obsolete] = exit.completions;
    await act(() => obsolete());
    expect(indicator()).toBe(host);
    expect(host).toHaveProp("data-ending-style", "");
    await tree.unmount();
    await nativeClock.tickAsync(320);
    expect(exit.finished.mock.calls).toEqual([[false], [false]]);
  },
);
