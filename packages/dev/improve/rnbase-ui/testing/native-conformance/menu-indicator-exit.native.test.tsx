import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Menu } from "@rnbase-ui/react/menu";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { Animated, View, type ViewProps } from "react-native";
import { nativeClock, renderUnderPortalHost } from "#overlay-fixture";

const { queryNativeRole } = require("#fixture");

const animationSettings = globalThis as { BASE_UI_ANIMATIONS_DISABLED?: boolean | undefined };
const indicatorId = "indicator";
const hidden = { includeHiddenElements: true };
type Kind = "checkbox" | "radio";
type Exit = (complete: () => void) => void | (() => void);

it("leaves iOS popup rows individually accessible unless the caller groups the popup", async () => {
  const changed = jest.fn();
  const result = await renderUnderPortalHost(<MenuRadioPopups changed={changed} />);
  const a = screen.getByRole("radio", { name: "First" });
  const b = screen.getByRole("radio", { name: "Second" });
  const menus = queryNativeRole("getAllByRole", "menu");
  expect(menus).toContain(screen.getByTestId("outer-popup"));
  expect(menus).toContain(screen.getByTestId("inner-popup"));
  expect(screen.getByTestId("outer-popup")).toHaveProp("accessible", false);
  expect(screen.getByTestId("inner-popup")).toHaveProp("accessible", false);
  expect(a.props.accessibilityState.checked).toBe(true);
  expect(b.props.accessibilityState.checked).toBe(false);

  await fireEvent.press(b);
  expect(changed.mock.calls.map(([value]) => value)).toEqual(["b"]);
  expect(a.props.accessibilityState.checked).toBe(false);
  expect(b.props.accessibilityState.checked).toBe(true);
  expect(b.props.accessibilityState.selected).toBeUndefined();

  await result.setProps({ group: true });
  expect(screen.getByTestId("inner-popup")).toHaveProp("accessible", true);
});

function MenuRadioPopups({
  changed,
  group,
}: {
  changed: (value: string) => void;
  group?: boolean;
}) {
  return (
    <Menu.Root open modal={false}>
      <Menu.Portal>
        <Menu.Positioner>
          <Menu.Popup testID="outer-popup">
            <Menu.Popup testID="inner-popup" accessible={group}>
              <Menu.RadioGroup defaultValue="a" onValueChange={changed}>
                <Menu.RadioItem value="a">First</Menu.RadioItem>
                <Menu.RadioItem value="b">Second</Menu.RadioItem>
              </Menu.RadioGroup>
            </Menu.Popup>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function recordExit(duration: number) {
  const opacity = new Animated.Value(1);
  let currentOpacity = 1;
  opacity.addListener(({ value }) => (currentOpacity = value));
  const ended = jest.fn();
  const finishRequests: Array<() => void> = [];
  const onExit = jest.fn<ReturnType<Exit>, Parameters<Exit>>((complete) => {
    finishRequests.push(complete);
    opacity.setValue(1);
    const motion = Animated.timing(opacity, { toValue: 0, duration, useNativeDriver: false });
    motion.start(({ finished }) => {
      ended(finished);
      if (finished) complete();
    });
    return () => motion.stop();
  });
  return { onExit, ended, finishRequests, opacity, currentOpacity: () => currentOpacity };
}

function Fixture({
  kind,
  checked = true,
  keepMounted,
  exit,
  duplicateRadioPopup,
  keepAlternative,
  closeLabel = "Close",
}: {
  kind: Kind;
  checked?: boolean;
  keepMounted?: boolean;
  exit?: ReturnType<typeof recordExit>;
  duplicateRadioPopup?: boolean;
  keepAlternative?: boolean;
  closeLabel?: string;
}) {
  const [value, setValue] = React.useState(checked);
  React.useLayoutEffect(() => setValue(checked), [checked]);
  const Indicator = kind === "checkbox" ? Menu.CheckboxItemIndicator : Menu.RadioItemIndicator;
  const indicator = (
    <Indicator
      onExit={exit?.onExit}
      testID={indicatorId}
      keepMounted={keepMounted}
      render={
        exit &&
        (({ style, ...props }: ViewProps) => (
          <Animated.View {...props} style={[style, { opacity: exit.opacity }]} />
        ))
      }
    />
  );
  const options = (
    <Menu.RadioGroup value={value ? "a" : "b"}>
      <Menu.RadioItem value="a">{indicator}</Menu.RadioItem>
      <Menu.RadioItem value="b">
        <Menu.RadioItemIndicator keepMounted={keepAlternative} />
      </Menu.RadioItem>
    </Menu.RadioGroup>
  );

  return (
    <View>
      <Button onPress={() => setValue(false)}>{closeLabel}</Button>
      <Menu.Root open modal={false}>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              {kind === "checkbox" ? (
                <Menu.CheckboxItem checked={value}>{indicator}</Menu.CheckboxItem>
              ) : duplicateRadioPopup ? (
                <Menu.Popup>{options}</Menu.Popup>
              ) : (
                options
              )}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </View>
  );
}

function indicator() {
  return screen.getByTestId(indicatorId, hidden);
}

async function pressClose(name = "Close") {
  await fireEvent.press(screen.getByRole("button", { name }));
}

function registerSuiteTimers(kind: Kind) {
  nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });
  let previousAnimationsDisabled: boolean | undefined;
  beforeEach(() => {
    previousAnimationsDisabled = animationSettings.BASE_UI_ANIMATIONS_DISABLED;
    if (kind === "checkbox") animationSettings.BASE_UI_ANIMATIONS_DISABLED = true;
  });
  afterEach(() => {
    animationSettings.BASE_UI_ANIMATIONS_DISABLED = previousAnimationsDisabled;
  });
}

async function removeWithoutExit(kind: Kind) {
  const requested = jest.spyOn(globalThis, "requestAnimationFrame");
  try {
    await renderUnderPortalHost(
      <Fixture kind={kind} duplicateRadioPopup={kind === "radio"} keepAlternative />,
    );
    expect(indicator()).toBeOnTheScreen();
    expect(requested).toHaveBeenCalled();
    await nativeClock.tickAsync(32);
  } finally {
    requested.mockRestore();
  }

  await pressClose();
  expect(screen.queryByTestId(indicatorId, hidden)).toBeNull();
}

async function finishWithKeepMounted(kind: Kind) {
  animationSettings.BASE_UI_ANIMATIONS_DISABLED = false;
  const exit = recordExit(1);
  await renderUnderPortalHost(<Fixture kind={kind} keepMounted keepAlternative exit={exit} />);
  const initial = indicator();
  expect(initial).toBeOnTheScreen();
  if (kind === "checkbox") expect(initial).not.toHaveProp("hidden");

  await pressClose();
  expect(exit.ended).not.toHaveBeenCalled();
  expect(indicator()).toBe(initial);
  expect(initial).toHaveProp("data-ending-style", "");
  await nativeClock.tickAsync(32);
  expect(exit.ended.mock.calls).toEqual([[true]]);
  expect(exit.currentOpacity()).toBe(0);
  expect(indicator()).toBe(initial);
  expect(initial).not.toHaveProp("data-ending-style");
  expect(initial).toHaveProp("data-unchecked", "");
}

async function finishWithoutKeepMounted(kind: Kind) {
  animationSettings.BASE_UI_ANIMATIONS_DISABLED = false;
  const exit = recordExit(1);
  const closeLabel = kind === "radio" ? "Select b" : "Close";
  await renderUnderPortalHost(<Fixture kind={kind} exit={exit} closeLabel={closeLabel} />);
  const initial = indicator();
  expect(initial).toBeOnTheScreen();

  await pressClose(closeLabel);
  expect(indicator()).toBe(initial);
  expect(initial).toHaveProp("data-ending-style", "");
  expect(exit.ended).not.toHaveBeenCalled();
  await nativeClock.tickAsync(32);
  expect(exit.ended.mock.calls).toEqual([[true]]);
  expect(screen.queryByTestId(indicatorId, hidden)).toBeNull();
}

async function interruptExit(kind: Kind) {
  animationSettings.BASE_UI_ANIMATIONS_DISABLED = false;
  const exit = recordExit(300);
  const fixture = await renderUnderPortalHost(<Fixture kind={kind} exit={exit} />);
  const initial = indicator();
  await fixture.setProps({ checked: false });
  expect(indicator()).toBe(initial);
  expect(initial).toHaveProp("data-ending-style", "");
  await nativeClock.tickAsync(80);
  expect(exit.currentOpacity()).toBeLessThan(1);
  expect(exit.currentOpacity()).toBeGreaterThan(0);

  await fixture.setProps({ checked: true });
  expect(exit.ended.mock.calls).toEqual([[false]]);
  expect(indicator()).toBe(initial);
  expect(initial).not.toHaveProp("data-ending-style");

  await fixture.setProps({ checked: false });
  const [obsolete] = exit.finishRequests;
  await nativeClock.tickAsync(80);
  await act(() => obsolete());
  expect(indicator()).toBe(initial);
  expect(initial).toHaveProp("data-ending-style", "");
  await fixture.unmount();
  expect(exit.ended.mock.calls).toEqual([[false], [false]]);
  await nativeClock.tickAsync(320);
  expect(exit.ended.mock.calls).toEqual([[false], [false]]);
}

describe("<Menu.CheckboxItemIndicator />", () => {
  registerSuiteTimers("checkbox");

  it("should remove the indicator when there is no exit animation defined", () =>
    removeWithoutExit("checkbox"));
  it("should remove the indicator when the animation finishes", () =>
    finishWithKeepMounted("checkbox"));
  it("keeps the indicator mounted to play its exit animation when unchecked without keepMounted", () =>
    finishWithoutKeepMounted("checkbox"));
  it("cancels an interrupted indicator exit and ignores its obsolete completion", () =>
    interruptExit("checkbox"));
});

describe("<Menu.RadioItemIndicator />", () => {
  registerSuiteTimers("radio");

  it("should remove the indicator when there is no exit animation defined", () =>
    removeWithoutExit("radio"));
  it("should remove the indicator when the animation finishes", () =>
    finishWithKeepMounted("radio"));
  it("keeps the indicator mounted to play its exit animation when unchecked without keepMounted", () =>
    finishWithoutKeepMounted("radio"));
  it("cancels an interrupted indicator exit and ignores its obsolete completion", () =>
    interruptExit("radio"));
});
