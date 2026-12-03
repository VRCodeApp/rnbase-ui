import * as React from "react";
import { OTPField } from "@rnbase-ui/react/otp-field";
import { fireEvent, render, screen } from "@testing-library/react-native";

// Exercise the stock TextInput's conversion from inputMode to the platform keyboard type.
jest.unmock("react-native/Libraries/Components/TextInput/TextInput");

async function editors(validationType: "none" | "numeric", inputMode: "text" | "numeric") {
  const change = jest.fn();
  await render(
    <OTPField.Root
      length={6}
      name="otp"
      validationType={validationType}
      inputMode={inputMode}
      onValueChange={change}
    >
      {Array.from({ length: 6 }, (_, index) => (
        <OTPField.Input key={index} testID={`slot-${index}`} />
      ))}
    </OTPField.Root>,
  );
  const slots = screen.getAllByTestId(/^slot-/);
  expect(slots).toHaveLength(6);
  return { slots, change };
}

describe("<OTPField.Root />", () => {
  describe("value handling", () => {
    describe("prop: validationType", () => {
      describe("hidden validation input", () => {
        it("allows a custom inputMode when validation is set to `none`", async () => {
          const { slots, change } = await editors("none", "numeric");
          for (const slot of slots) expect(slot).toHaveProp("keyboardType", "number-pad");
          await fireEvent(slots[0]!, "change", { nativeEvent: { text: "A", eventCount: 1 } });
          expect(change).toHaveBeenCalledWith(
            "A",
            expect.objectContaining({ reason: "input-change" }),
          );
        });

        it("allows overriding the built-in inputMode when needed", async () => {
          const { slots, change } = await editors("numeric", "text");
          for (const slot of slots) expect(slot).toHaveProp("keyboardType", "default");
          await fireEvent(slots[0]!, "change", { nativeEvent: { text: "A", eventCount: 1 } });
          expect(change).not.toHaveBeenCalled();
          await fireEvent(slots[0]!, "change", { nativeEvent: { text: "4", eventCount: 2 } });
          expect(change).toHaveBeenCalledWith(
            "4",
            expect.objectContaining({ reason: "input-change" }),
          );
        });
      });
    });
  });
});
