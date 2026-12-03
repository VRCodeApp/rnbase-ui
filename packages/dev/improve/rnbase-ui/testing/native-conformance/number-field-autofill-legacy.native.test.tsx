import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Field } from "@rnbase-ui/react/field";
import { NumberField } from "@rnbase-ui/react/number-field";
import { Platform, UIManager } from "react-native";

jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const oldAndroid = process.env.RNBASE_TEST_AUTOFILL_API30 === "1";
  return new Proxy(native, {
    get(target, property, receiver) {
      if (property === "Platform") {
        return { ...native.Platform, OS: "android", Version: oldAndroid ? 30 : 35 };
      }
      if (property === "UIManager" && oldAndroid) {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (name: string) =>
            name === "RnbaseNumberFieldAutofill" || native.UIManager.hasViewManagerConfig(name),
        };
      }
      return Reflect.get(target, property, receiver);
    },
  });
});

it("keeps the stock fallback when the Android autofill transport is unavailable", async () => {
  const oldAndroid = process.env.RNBASE_TEST_AUTOFILL_API30 === "1";
  expect(Platform.Version).toBe(oldAndroid ? 30 : 35);
  expect(UIManager.hasViewManagerConfig("RnbaseNumberFieldAutofill")).toBe(oldAndroid);
  const validate = jest.fn((_value: unknown) => null);
  const onValueChange = jest.fn((_value, details: NumberField.Root.ChangeEventDetails) => {
    details.cancel();
  });
  await render(
    <Field.Root validate={validate} validationMode="onChange">
      <NumberField.Root onValueChange={onValueChange}>
        <NumberField.Input testID="input" validateNativeAutofill autoComplete="postal-code" />
      </NumberField.Root>
    </Field.Root>,
  );
  const input = screen.getByTestId("input");
  expect(input).toHaveProp("autoComplete", "postal-code");
  await fireEvent(input, "change", { nativeEvent: { text: "7", eventCount: 1 } });
  expect(input).toHaveDisplayValue("7");
  expect(onValueChange).toHaveBeenCalledTimes(1);
  expect(onValueChange).toHaveBeenCalledWith(
    7,
    expect.objectContaining({ reason: "input-change" }),
  );
  expect(validate).not.toHaveBeenCalled();
});
