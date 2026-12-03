import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { useButton } from "@rnbase-ui/react/internals/use-button";
import { mergeProps, mergePropsN } from "@rnbase-ui/react/merge-props";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Pressable, Text } from "react-native";
import { nativePointer } from "#overlay-fixture";

type CustomTarget = (props: { onlyShowVotes?: boolean; onyx?: () => unknown }) => null;

describe("useTestInteractions", () => {
  it("correctly merges functions", async () => {
    const order: string[] = [];
    const firstPress = jest.fn(() => order.push("first"));
    const secondPress = jest.fn(() => order.push("second"));
    const secondPointer = jest.fn();
    const userPress = jest.fn(() => order.push("user"));
    const props = mergePropsN<typeof Button>([
      { onPress: firstPress },
      { onPress: secondPress, onPointerDown: secondPointer },
      { onPress: userPress },
    ]);
    await render(<Button testID="target" {...props} />);
    const target = screen.getByTestId("target");
    await fireEvent.press(target);
    await nativePointer(target, "pointerDown");
    expect(firstPress).toHaveBeenCalledTimes(1);
    expect(secondPress).toHaveBeenCalledTimes(1);
    expect(userPress).toHaveBeenCalledTimes(1);
    expect(secondPointer).toHaveBeenCalledTimes(1);
    expect(order).toEqual(["user", "second", "first"]);
  });

  it("does not error with undefined user supplied functions", async () => {
    const press = jest.fn();
    const props = mergeProps<typeof Button>({ onPress: press }, { onPress: undefined });
    expect(typeof props.onPress).toBe("function");
    await render(<Button testID="target" {...props} />);
    await fireEvent.press(screen.getByTestId("target"));
    expect(press).toHaveBeenCalledTimes(1);
  });

  it("does not break props that start with `on`", () => {
    const callback = () => {};
    const props = mergePropsN<CustomTarget>([{ onlyShowVotes: true, onyx: callback }]);
    expect(props.onlyShowVotes).toBe(true);
    expect(typeof props.onyx).toBe("function");
    expect(props.onyx).toBe(callback);
  });

  it("does not break props that return values", () => {
    const props = mergePropsN<CustomTarget>([{ onyx: () => "returned value" }]);
    expect(props.onyx?.()).toBe("returned value");
  });

  it("prop getters are memoized", async () => {
    const renderedGetters: ReturnType<typeof useButton>["getButtonProps"][] = [];
    const effectRuns = jest.fn();
    const press = jest.fn();

    function App() {
      const [count, setCount] = React.useState(0);
      const { getButtonProps } = useButton();
      renderedGetters.push(getButtonProps);
      React.useEffect(() => {
        effectRuns();
        setCount((number) => number + 1);
      }, [getButtonProps]);
      return (
        <Pressable {...getButtonProps({ onPress: press })} testID="target">
          <Text>{count}</Text>
        </Pressable>
      );
    }

    await render(<App />);
    expect(effectRuns).toHaveBeenCalledTimes(1);
    expect(renderedGetters).toHaveLength(2);
    expect(renderedGetters[1]).toBe(renderedGetters[0]);
    await fireEvent.press(screen.getByTestId("target"));
    expect(press).toHaveBeenCalledTimes(1);
  });
});
