import * as React from "react";
import { Combobox } from "@rnbase-ui/react/combobox";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { Animated, type ViewProps } from "react-native";
import { nativeClock, nativePointer, nativePublicHost } from "#overlay-fixture";

const { collectionKeyEvent } = require("#collection-fixture");
const { queryNativeRole, renderFixture } = require("#fixture");

const fruits = ["apple", "apricot", "banana"];
const exitDuration = 10_000;
const includeHidden = { includeHiddenElements: true };
const getPopup = () => screen.getByTestId("popup", includeHidden);
const queryPopup = () => screen.queryByTestId("popup", includeHidden);
const getInput = () => screen.getByTestId("input", includeHidden);

function expectOptions(expected: string[]) {
  const options = screen.queryAllByRole("option", includeHidden);
  expect(options.length).toBe(expected.length);
  expected.forEach((name, index) => {
    expect(options.indexOf(screen.getByRole("option", { ...includeHidden, name }))).toBe(index);
  });
}

function AnimatedPopup({
  host,
  ending,
  opacity,
  onExit,
}: {
  host: ViewProps;
  ending: boolean;
  opacity: Animated.Value;
  onExit: (finished: boolean) => void;
}) {
  React.useEffect(() => {
    if (!ending) return undefined;

    const animation = Animated.timing(opacity, {
      toValue: 0,
      duration: exitDuration,
      easing: (progress) => progress,
      useNativeDriver: false,
    });
    animation.start(({ finished }) => onExit(finished));
    return () => animation.stop();
  }, [ending, onExit, opacity]);

  return <Animated.View {...host} style={[host.style, { opacity }]} />;
}

async function renderFilteredExit({ retain = true, releaseOnFinish = true } = {}) {
  const actionsRef = React.createRef<Combobox.Root.Actions>();
  const complete = jest.fn<void, [boolean]>();
  const onInputValueChange = jest.fn<void, [string, Combobox.Root.ChangeEventDetails]>();
  const onOpenChange = jest.fn<void, [boolean, Combobox.Root.OpenChangeEventDetails]>(
    (open, details) => {
      if (!open && retain) details.preventUnmountOnClose();
    },
  );
  const opacity = new Animated.Value(1);
  let progress = 1;
  const listener = opacity.addListener(({ value }) => {
    progress = value;
  });
  const release = () => actionsRef.current!.unmount();
  const onExit = jest.fn((finished: boolean) => {
    if (finished && releaseOnFinish) release();
  });
  const { user, unmount } = await renderFixture(
    <Combobox.Root
      multiple
      items={fruits}
      actionsRef={actionsRef}
      onInputValueChange={onInputValueChange}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={complete}
    >
      <Combobox.Trigger testID="trigger">
        <Combobox.Value />
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner>
          <Combobox.Popup
            testID="popup"
            aria-label="Fruits"
            render={(host, state) => (
              <AnimatedPopup
                host={host}
                ending={state.transitionStatus === "ending"}
                opacity={opacity}
                onExit={onExit}
              />
            )}
          >
            <Combobox.Input testID="input" />
            <Combobox.Empty>No matches</Combobox.Empty>
            <Combobox.List>
              {(item: string) => (
                <Combobox.Item key={item} value={item}>
                  {item}
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>,
  );
  return {
    async open() {
      opacity.setValue(1);
      const trigger = screen.getByTestId("trigger", includeHidden);
      await nativePointer(trigger, "pointerDown", { pointerType: "mouse" });
      await user.press(trigger);
      expect(getPopup()).toHaveProp("data-open", "");
    },
    async type(query: string) {
      await user.type(getInput(), query, { skipBlur: true });
      expect(getInput()).toHaveDisplayValue(query);
    },
    async escape() {
      const input = getInput();
      const host = nativePublicHost(input);
      const escape = collectionKeyEvent({ key: "Escape", target: host, currentTarget: host });
      await fireEvent(input, "keyDown", escape);
      expect(onOpenChange.mock.lastCall?.[0]).toBe(false);
      expect(onOpenChange.mock.lastCall?.[1].reason).toBe("escape-key");
      expect(onOpenChange.mock.lastCall?.[1].event).toBe(escape.nativeEvent);
    },
    complete,
    onExit,
    onInputValueChange,
    progress: () => progress,
    release,
    async dispose() {
      opacity.removeListener(listener);
      await unmount();
    },
  };
}

function expectNoMatches() {
  expect(queryNativeRole("getByRole", "status")).toHaveTextContent("No matches");
  expect(screen.queryByText("apple", includeHidden)).toBeNull();
  expectOptions([]);
}

describe("<Combobox.Root />", () => {
  describe("prop: multiple", () => {
    nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });

    it("keeps filtered popup content stable while closing with input inside popup", async () => {
      const exit = await renderFilteredExit();
      await exit.open();
      const popup = getPopup();
      const input = getInput();
      expectOptions(fruits);
      exit.onInputValueChange.mockClear();

      await exit.type("zz");
      expectNoMatches();
      await exit.escape();

      expect(getPopup()).toBe(popup);
      expect(popup).toHaveProp("data-ending-style", "");
      expectNoMatches();
      await nativeClock.tickAsync(exitDuration / 2);
      expect(getPopup()).toBe(popup);
      expect(getInput()).toBe(input);
      expect(input).toHaveDisplayValue("zz");
      expectNoMatches();
      expect(exit.progress()).toBeGreaterThan(0);
      expect(exit.progress()).toBeLessThan(1);
      expect(exit.onExit).not.toHaveBeenCalled();
      expect(exit.complete.mock.calls).toEqual([[true]]);
      expect(
        exit.onInputValueChange.mock.calls.map(([value, { reason }]) => [value, reason]),
      ).toEqual([
        ["z", "input-change"],
        ["zz", "input-change"],
      ]);

      await nativeClock.tickAsync(exitDuration / 2 + 50);
      expect(exit.onExit.mock.calls).toEqual([[true]]);
      expect(exit.progress()).toBe(0);
      expect(queryPopup()).toBeNull();
      expect(exit.complete.mock.calls).toEqual([[true], [false]]);
      expect(exit.onInputValueChange.mock.lastCall).toEqual([
        "",
        expect.objectContaining({ reason: "input-clear" }),
      ]);
      expect(exit.onInputValueChange).toHaveBeenCalledTimes(3);

      await exit.open();
      expect(getPopup()).not.toBe(popup);
      expect(getInput()).toHaveDisplayValue("");
      expectOptions(fruits);
      expect(screen.getByText("apple")).toBeOnTheScreen();
      expect(screen.queryByText("No matches")).toBeNull();
      expect(exit.complete.mock.calls).toEqual([[true], [false], [true]]);
      await exit.dispose();
    });

    it("retains a nonempty filtered list until a completed native exit is released", async () => {
      const exit = await renderFilteredExit({ releaseOnFinish: false });
      await exit.open();
      const popup = getPopup();
      await exit.type("ap");
      expectOptions(["apple", "apricot"]);
      await exit.escape();

      await nativeClock.tickAsync(exitDuration + 50);
      expect(exit.onExit.mock.calls).toEqual([[true]]);
      expect(exit.progress()).toBe(0);
      expect(getPopup()).toBe(popup);
      expect(popup).toHaveProp("data-ending-style", "");
      expect(getInput()).toHaveDisplayValue("ap");
      expectOptions(["apple", "apricot"]);
      expect(exit.complete.mock.calls).toEqual([[true]]);

      await act(exit.release);
      expect(queryPopup()).toBeNull();
      expect(exit.complete.mock.calls).toEqual([[true], [false]]);
      await exit.open();
      expect(getInput()).toHaveDisplayValue("");
      expectOptions(fruits);
      await exit.dispose();
    });

    it("completes the native close without waiting for an unretained exit", async () => {
      const exit = await renderFilteredExit({ retain: false });
      await exit.open();
      await exit.type("zz");
      expectNoMatches();
      await exit.escape();

      expect(queryPopup()).toBeNull();
      expect(exit.onExit).not.toHaveBeenCalledWith(true);
      expect(exit.complete.mock.calls).toEqual([[true], [false]]);
      await exit.open();
      expect(getInput()).toHaveDisplayValue("");
      expectOptions(fruits);
      await exit.dispose();
    });
  });
});
