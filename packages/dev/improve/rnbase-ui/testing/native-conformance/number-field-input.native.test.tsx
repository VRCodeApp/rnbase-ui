import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { NumberField } from "@rnbase-ui/react/number-field";

function textEdit(text: string) {
  return { nativeEvent: { eventCount: 1, target: 1, text } };
}

describe("NumberField native localized input", () => {
  it("commits edits in pt-BR accounting currency and cancels the next edit", async () => {
    const format = { style: "currency", currency: "BRL", currencySign: "accounting" } as const;
    const formatter = new Intl.NumberFormat("pt-BR", format);
    const change = jest.fn((value: number | null, details: NumberField.Root.ChangeEventDetails) => {
      if (value === -15) details.cancel();
    });
    const commit = jest.fn();
    await render(
      <NumberField.Root
        locale="pt-BR"
        format={format}
        defaultValue={-13}
        onValueChange={change}
        onValueCommitted={commit}
      >
        <NumberField.Input testID="number" />
      </NumberField.Root>,
    );
    const input = screen.getByTestId("number");
    expect(input).toHaveDisplayValue(formatter.format(-13));
    await fireEvent(input, "change", textEdit(formatter.format(-14)));
    expect(input).toHaveAccessibilityValue({ now: -14 });
    expect(change).toHaveBeenLastCalledWith(
      -14,
      expect.objectContaining({ reason: "input-change" }),
    );
    expect(commit).not.toHaveBeenCalled();

    await fireEvent(input, "blur", textEdit(formatter.format(-14)));
    expect(commit).toHaveBeenCalledWith(-14, expect.objectContaining({ reason: "input-blur" }));
    expect(input).toHaveDisplayValue(formatter.format(-14));

    await fireEvent(input, "change", textEdit(formatter.format(-15)));
    expect(input).toHaveAccessibilityValue({ now: -14 });
    await fireEvent(input, "blur", textEdit(formatter.format(-15)));
    expect(change).toHaveBeenLastCalledWith(
      -15,
      expect.objectContaining({ reason: "input-blur", isCanceled: true }),
    );
    expect(input).toHaveAccessibilityValue({ now: -14 });
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it("commits a fullwidth percentage with a Unicode sign", async () => {
    const format = { style: "percent", maximumFractionDigits: 2 } as const;
    const change = jest.fn();
    const commit = jest.fn();
    await render(
      <NumberField.Root
        locale="en-US"
        format={format}
        onValueChange={change}
        onValueCommitted={commit}
      >
        <NumberField.Input testID="number" />
      </NumberField.Root>,
    );
    const input = screen.getByTestId("number");
    await fireEvent(input, "change", textEdit("−１２．５％"));
    expect(input).toHaveDisplayValue("−１２．５％");
    expect(change).toHaveBeenLastCalledWith(
      -0.125,
      expect.objectContaining({ reason: "input-change" }),
    );
    expect(commit).not.toHaveBeenCalled();

    await fireEvent(input, "blur", textEdit("−１２．５％"));
    expect(input).toHaveDisplayValue("-12.5%");
    expect(input).toHaveAccessibilityValue({ now: -0.125 });
    expect(commit).toHaveBeenCalledWith(-0.125, expect.objectContaining({ reason: "input-blur" }));
  });
});
