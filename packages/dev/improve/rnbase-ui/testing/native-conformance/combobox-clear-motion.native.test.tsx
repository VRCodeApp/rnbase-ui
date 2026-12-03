import * as React from "react";
import { Combobox } from "@rnbase-ui/react/combobox";
import { act, screen, waitFor } from "@testing-library/react-native";
import { Animated } from "react-native";

const { renderFixture } = require("#fixture");
const { comboboxEditingRef, renderComboboxEditing } = require("#combobox-editing-fixture");
const includeHidden = { includeHiddenElements: true };

function animateOpacity(opacity: Animated.Value, toValue: number) {
  const finished = jest.fn();
  let play: (() => void) | undefined;
  const run = jest.fn((complete: () => void) => {
    const animation = Animated.timing(opacity, { toValue, duration: 32, useNativeDriver: false });
    play = () =>
      animation.start((result) => {
        finished(result.finished);
        if (result.finished) complete();
      });
    return () => animation.stop();
  });
  async function finish() {
    if (!play) throw new Error("The component has not started the animation");
    await act(play);
    await waitFor(() => expect(finished).toHaveBeenCalledWith(true));
  }
  return { run, finished, finish };
}

function scene(selected: boolean, keepMounted = false) {
  const opacity = new Animated.Value(selected ? 1 : 0);
  const enter = animateOpacity(opacity, 1);
  const exit = animateOpacity(opacity, 0);
  const motion = { onEnter: enter.run, onExit: exit.run };
  const tree = renderComboboxEditing(
    renderFixture,
    <Combobox.Root defaultValue={selected ? "a" : null}>
      <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
      <Combobox.Clear testID="clear" keepMounted={keepMounted} {...motion}>
        <Animated.Text style={{ opacity }}>x</Animated.Text>
      </Combobox.Clear>
      <Combobox.Portal>
        <Combobox.Positioner>
          <Combobox.Popup>
            <Combobox.List>
              <Combobox.Item value="a">a</Combobox.Item>
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>,
  );
  return { tree, enter, exit };
}

describe("<Combobox.Clear /> › animations", () => {
  it("triggers enter animation via data-starting-style when becoming visible", async () => {
    const { tree, enter } = scene(false);
    const { user } = await tree;
    expect(screen.queryByTestId("clear", includeHidden)).toBeNull();
    await user.press(screen.getByTestId("input"));
    await user.press(await screen.findByRole("option", { name: "a" }));
    const clear = screen.getByTestId("clear");
    expect(enter.run).toHaveBeenCalledTimes(1);
    expect(enter.finished).not.toHaveBeenCalled();
    await enter.finish();
    expect(enter.finished.mock.calls).toEqual([[true]]);
    expect(screen.getByTestId("clear")).toBe(clear);
  });

  it("triggers exit animation via data-ending-style before unmount", async () => {
    const { tree, exit } = scene(true, true);
    const { user } = await tree;
    const clear = screen.getByTestId("clear");
    await user.press(clear);
    expect(exit.run).toHaveBeenCalledTimes(1);
    expect(clear).toHaveProp("data-ending-style", "");
    expect(clear).not.toHaveStyle({ display: "none" });
    expect(exit.finished).not.toHaveBeenCalled();
    await exit.finish();
    expect(exit.finished.mock.calls).toEqual([[true]]);
    expect(screen.getByTestId("clear", includeHidden)).toBe(clear);
    expect(clear).toHaveStyle({ display: "none" });
  });

  it("detaches the ordinary clear button after its exit finishes", async () => {
    const { tree, exit } = scene(true);
    const { user } = await tree;
    const clear = screen.getByTestId("clear");
    await user.press(clear);
    expect(screen.getByTestId("clear", includeHidden)).toBe(clear);
    expect(clear).toHaveProp("data-ending-style", "");
    await exit.finish();
    expect(exit.finished.mock.calls).toEqual([[true]]);
    expect(screen.queryByTestId("clear", includeHidden)).toBeNull();
  });
});
