import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { NumberField } from "@rnbase-ui/react/number-field";
import { OTPField } from "@rnbase-ui/react/otp-field";

describe("<OTPField.Root />", () => {
  function Example({ length = 6, ...props }: Partial<OTPField.Root.Props>) {
    return (
      <OTPField.Root length={length} {...props}>
        {Array.from({ length }, (_, index) => (
          <OTPField.Input key={index} testID={`slot-${index}`} />
        ))}
      </OTPField.Root>
    );
  }

  function expectSlots(values: string[]) {
    const slots = screen.getAllByTestId(/^slot-/);
    expect(slots).toHaveLength(values.length);
    slots.forEach((slot, index) => expect(slot).toHaveDisplayValue(values[index]));
  }

  describe("value handling", () => {
    it("splits the default value across inputs", async () => {
      await render(<Example defaultValue="12a34b56" />);
      expectSlots(["1", "2", "3", "4", "5", "6"]);
    });

    it("assigns slot indexes from render order when omitted", async () => {
      await render(<Example defaultValue="123" length={3} />);
      expectSlots(["1", "2", "3"]);
    });

    it("updates the rendered value in controlled mode", async () => {
      const { rerender } = await render(<Example value="123456" />);
      expectSlots(["1", "2", "3", "4", "5", "6"]);
      await rerender(<Example value="654321" />);
      expectSlots(["6", "5", "4", "3", "2", "1"]);
    });
  });
});

describe("<NumberField />", () => {
  function Example(props: NumberField.Root.Props) {
    return (
      <NumberField.Root {...props}>
        <NumberField.Group>
          <NumberField.Input testID="number" />
          <NumberField.Increment />
          <NumberField.Decrement />
          <NumberField.ScrubArea />
        </NumberField.Group>
      </NumberField.Root>
    );
  }

  describe("prop: defaultValue", () => {
    it("should accept a number value", async () => {
      await render(<Example defaultValue={1} />);
      expect(screen.getByTestId("number")).toHaveDisplayValue("1");
    });
  });

  describe("prop: value", () => {
    it("should accept a number value that can change over time", async () => {
      const { rerender } = await render(<Example value={1} />);
      expect(screen.getByTestId("number")).toHaveDisplayValue("1");
      await rerender(<Example value={2} />);
      expect(screen.getByTestId("number")).toHaveDisplayValue("2");
    });

    it("should accept a `null` value", async () => {
      await render(<Example value={null} />);
      expect(screen.getByTestId("number")).toHaveDisplayValue("");
    });
  });
});
