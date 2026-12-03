import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { NumberField } from "@rnbase-ui/react/number-field";
import { UIManager } from "react-native";

jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  return new Proxy(native, {
    get(target, property, receiver) {
      if (property === "Platform") return { ...native.Platform, OS: "android" };
      return Reflect.get(target, property, receiver);
    },
  });
});

it("keeps the native editor and keyboard behavior on Android without a wheel manager", async () => {
  expect(UIManager.hasViewManagerConfig("RnbaseNumberFieldWheel")).toBe(false);
  const onValueChange = jest.fn();
  await render(
    <NumberField.Root allowWheelScrub defaultValue={4} onValueChange={onValueChange}>
      <NumberField.Input testID="input" />
    </NumberField.Root>,
  );
  const input = screen.getByTestId("input");
  await fireEvent(input, "focus", { nativeEvent: {} });
  await fireEvent(input, "keyPress", { nativeEvent: { key: "ArrowUp" } });
  expect(input).toHaveDisplayValue("5");
  expect(onValueChange).toHaveBeenCalledTimes(1);
  expect(onValueChange).toHaveBeenCalledWith(5, expect.objectContaining({ reason: "keyboard" }));
});
