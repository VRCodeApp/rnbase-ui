import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { NumberField } from "@rnbase-ui/react/number-field";
import { findNodeHandle } from "react-native";
import wheelEvents from "#number-field-wheel-events";

jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const react = jest.requireActual<typeof React>("react");
  const name = "RnbaseNumberFieldWheel";
  const tags = new WeakMap<object, number>();
  let nextTag = 20;
  return new Proxy(native, {
    get(target, property, receiver) {
      if (property === "Platform") return { ...native.Platform, OS: "android" };
      if (property === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (viewName: string) =>
            viewName === name || native.UIManager.hasViewManagerConfig(viewName),
        };
      }
      if (property === "requireNativeComponent") {
        return (viewName: string) =>
          viewName === name
            ? (props: Record<string, unknown>) =>
                react.createElement(native.View, { ...props, testID: "wheel-registration" })
            : native.requireNativeComponent(viewName);
      }
      if (property === "findNodeHandle") {
        return (host: object | null) => {
          if (!host) return null;
          const tag = tags.get(host) ?? ++nextTag;
          tags.set(host, tag);
          return tag;
        };
      }
      return Reflect.get(target, property, receiver);
    },
  });
});

function registration() {
  return screen.getByTestId("wheel-registration", { includeHiddenElements: true });
}

async function dispatchWheel(index = 0, inputTag = registration().props.inputTag) {
  // These are the direct-event payloads captured by the mounted Android test.
  // The renderer assigns its own actual TextInput tag.
  const nativeEvent = { ...wheelEvents[index]!, inputTag };
  await fireEvent(registration(), "numberFieldWheel", { nativeEvent });
  return nativeEvent;
}

describe("<NumberField />", () => {
  describe("prop: onValueChange", () => {
    it("includes the reason for wheel scrubbing", async () => {
      const onValueChange = jest.fn();
      const onValueCommitted = jest.fn();
      const ref = React.createRef<React.ComponentRef<typeof NumberField.Input>>();
      await render(
        <NumberField.Root
          allowWheelScrub
          defaultValue={4}
          onValueChange={onValueChange}
          onValueCommitted={onValueCommitted}
        >
          <NumberField.Input ref={ref} testID="input" />
        </NumberField.Root>,
      );
      const input = screen.getByTestId("input");
      await fireEvent(input, "focus", { nativeEvent: {} });
      expect(registration()).toHaveProp("inputTag", findNodeHandle(ref.current));
      expect(registration()).toHaveProp("pointerEvents", "none");
      expect(registration()).toHaveProp("importantForAccessibility", "no-hide-descendants");
      const event = await dispatchWheel();

      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange.mock.calls[0]?.[1].reason).toBe("wheel");
      expect(onValueChange).toHaveBeenCalledWith(5, expect.objectContaining({ event }));
      expect(input).toHaveDisplayValue("5");
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
      expect(onValueCommitted).toHaveBeenCalledWith(
        5,
        expect.objectContaining({ reason: "wheel", event }),
      );
    });
  });

  it("uses the delivered direction, large step and small step, and skips a boundary commit", async () => {
    const onValueChange = jest.fn();
    const onValueCommitted = jest.fn();
    await render(
      <NumberField.Root
        allowWheelScrub
        defaultValue={4}
        max={10}
        largeStep={6}
        smallStep={0.5}
        onValueChange={onValueChange}
        onValueCommitted={onValueCommitted}
      >
        <NumberField.Input testID="input" />
      </NumberField.Root>,
    );
    await fireEvent(screen.getByTestId("input"), "focus", { nativeEvent: {} });
    await dispatchWheel(0);
    await dispatchWheel(1);
    await dispatchWheel(2);
    await dispatchWheel(0);
    await dispatchWheel(3);
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([5, 4, 10, 9.5]);
    expect(onValueCommitted.mock.calls.map(([value]) => value)).toEqual([5, 4, 10, 9.5]);
    expect(screen.getByTestId("input")).toHaveDisplayValue("9.5");
  });

  it("keeps a canceled value and ignores a payload from a different editor", async () => {
    const onValueChange = jest.fn((_value, details: NumberField.Root.ChangeEventDetails) => {
      details.cancel();
    });
    const onValueCommitted = jest.fn();
    await render(
      <NumberField.Root
        allowWheelScrub
        defaultValue={4}
        onValueChange={onValueChange}
        onValueCommitted={onValueCommitted}
      >
        <NumberField.Input testID="input" />
      </NumberField.Root>,
    );
    const input = screen.getByTestId("input");
    await fireEvent(input, "focus", { nativeEvent: {} });
    await dispatchWheel(0, -1);
    expect(onValueChange).not.toHaveBeenCalled();
    await dispatchWheel();
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith(
      5,
      expect.objectContaining({ reason: "wheel", isCanceled: true }),
    );
    expect(input).toHaveDisplayValue("4");
    expect(onValueCommitted).not.toHaveBeenCalled();
  });

  it.each([
    { label: "disabled", root: { disabled: true } },
    { label: "readOnly", root: { readOnly: true } },
    { label: "allowWheelScrub false", root: { allowWheelScrub: false } },
    { label: "editor editable false", input: { editable: false } },
  ])("removes the wheel registration for $label", async ({ root, input }) => {
    const fixture = (locked: boolean) => (
      <NumberField.Root allowWheelScrub {...(locked ? root : {})}>
        <NumberField.Input testID="input" {...(locked ? input : {})} />
      </NumberField.Root>
    );
    const { rerender } = await render(fixture(false));
    expect(registration()).toBeOnTheScreen();
    await rerender(fixture(true));
    expect(screen.queryByTestId("wheel-registration", { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId("input")).toBeOnTheScreen();
  });
});
