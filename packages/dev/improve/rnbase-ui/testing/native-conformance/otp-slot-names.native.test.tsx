import * as React from "react";
import { Platform, Text } from "react-native";
import { render, screen } from "@testing-library/react-native";
import { Field } from "@rnbase-ui/react/field";
import { OTPField } from "@rnbase-ui/react/otp-field";

function Fixture({
  label,
  labelId,
  first,
  second,
  firstNative,
  thirdNative,
  groupLabel,
  sixthLabel,
}: {
  label?: string;
  labelId?: string;
  first?: string;
  second?: string;
  firstNative?: string;
  thirdNative?: string;
  groupLabel?: string;
  sixthLabel?: string;
}) {
  return (
    <Field.Root>
      {label && <Field.Label id={labelId}>{label}</Field.Label>}
      <Text nativeID="other-label">Other label</Text>
      <OTPField.Root length={6} aria-labelledby={groupLabel} testID="otp-group">
        <OTPField.Input
          testID="otp-slot-0"
          aria-label={first}
          {...(firstNative && { accessibilityLabel: firstNative })}
        />
        <OTPField.Input testID="otp-slot-1" aria-label={second} />
        <OTPField.Input
          testID="otp-slot-2"
          {...(thirdNative && { accessibilityLabel: thirdNative })}
        />
        <OTPField.Input testID="otp-slot-3" />
        <OTPField.Input testID="otp-slot-4" />
        <OTPField.Input testID="otp-slot-5" aria-labelledby={sixthLabel} />
      </OTPField.Root>
    </Field.Root>
  );
}

function slots() {
  const inputs = screen.getAllByTestId(/^otp-slot-/);
  expect(inputs.map((slot) => slot.type)).toEqual(Array(6).fill("TextInput"));
  return inputs;
}

describe("<OTPField.Input />", () => {
  it("keeps the shared label on the first slot even if an aria-label is provided", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const { rerender } = await render(<Fixture label="Verification code" labelId="verification" />);
    const initialSlots = slots();
    function expectNames(names: (string | undefined)[]) {
      const currentSlots = slots();
      currentSlots.forEach((slot, index) => {
        expect(slot).toBe(initialSlots[index]);
        expect(slot.props.accessibilityLabel).toBe(names[index]);
      });
    }
    expectNames(Array(6).fill("Verification code"));

    const competing = {
      first: "Character 1 of 6",
      second: "Character 2 of 6",
      thirdNative: "Native third digit",
    };
    await rerender(<Fixture label="Verification code" labelId="verification" {...competing} />);
    expectNames([
      "Verification code",
      "Character 2 of 6",
      "Native third digit",
      "Verification code",
      "Verification code",
      "Verification code",
    ]);
    expect(slots()[0]).not.toHaveAccessibleName("Character 1 of 6");
    expect(slots()[1]).not.toHaveProp("accessibilityLabelledBy");

    await rerender(<Fixture label="Recovery code" labelId="recovery" {...competing} />);
    expectNames([
      "Recovery code",
      "Character 2 of 6",
      "Native third digit",
      "Recovery code",
      "Recovery code",
      "Recovery code",
    ]);
    expect(slots()[0]).toHaveProp("accessibilityLabelledBy", ["recovery"]);
    expect(warn).not.toHaveBeenCalled();

    await rerender(<Fixture {...competing} />);
    expectNames([
      undefined,
      "Character 2 of 6",
      "Native third digit",
      undefined,
      undefined,
      undefined,
    ]);
    expect(slots()[0]).not.toHaveProp("accessibilityLabelledBy");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain("ignores `aria-label` on the first input");

    await rerender(<Fixture label="Sign-in code" firstNative="Native first digit" />);
    expectNames([
      "Native first digit",
      "Sign-in code",
      "Sign-in code",
      "Sign-in code",
      "Sign-in code",
      "Sign-in code",
    ]);
  });

  it("preserves explicit slot references and group-only references", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    const { rerender } = await render(<Fixture label="Field label" sixthLabel="other-label" />);
    expect(slots()[5]).toHaveProp("accessibilityLabelledBy", ["other-label"]);
    expect(slots()[5]).not.toHaveProp("accessibilityLabel");

    await rerender(<Fixture label="Field label" groupLabel="other-label" />);
    expect(screen.getByTestId("otp-group")).toHaveProp("accessibilityLabelledBy", ["other-label"]);
    for (const slot of slots().slice(1)) {
      expect(slot).not.toHaveProp("accessibilityLabelledBy");
      expect(slot).not.toHaveProp("accessibilityLabel");
    }
    expect(slots()[0]).toHaveProp("accessibilityLabel", "Field label");
  });
});
