import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Field } from "@rnbase-ui/react/field";
import { NumberField } from "@rnbase-ui/react/number-field";

type Input = ReturnType<typeof screen.getByTestId>;
const { editNativeNumberFieldText } = jest.requireActual<{
  editNativeNumberFieldText: (
    input: Input,
    start: number,
    end: number,
    keys: string,
  ) => Promise<void>;
}>("./number-field-fixture.jsx");

async function keyPress(
  input: Input,
  key: string,
  flags: { shiftKey?: boolean; altKey?: boolean } = {},
) {
  const event = {
    nativeEvent: { key, ...flags },
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
  await fireEvent(input, "keyPress", event);
  return event;
}

async function editFixture(props: NumberField.Root.Props = {}) {
  const onKeyPress = jest.fn();
  const onValueChange = jest.fn();
  const onValueCommitted = jest.fn();
  await render(
    <NumberField.Root {...props} onValueChange={onValueChange} onValueCommitted={onValueCommitted}>
      <NumberField.Input testID="input" onKeyPress={onKeyPress} />
      <NumberField.Increment />
      <NumberField.Decrement />
    </NumberField.Root>,
  );
  const input = screen.getByTestId("input");
  await fireEvent(input, "focus", { nativeEvent: {} });
  return { input, onKeyPress, onValueChange, onValueCommitted };
}

describe("<NumberField.Input />", () => {
  it("allows unicode plus/minus, permille and fullwidth digits on keydown when formatted as percent", async () => {
    const { input, onValueChange } = await editFixture({
      format: { style: "percent" },
      locale: "en-US",
    });
    expect((await keyPress(input, "−")).defaultPrevented).toBe(false);
    await editNativeNumberFieldText(input, 0, 0, "−");
    expect(input).toHaveDisplayValue("−");
    expect((await keyPress(input, "＋")).defaultPrevented).toBe(false);
    await editNativeNumberFieldText(input, 0, 1, "＋");
    expect(input).toHaveDisplayValue("＋");
    expect((await keyPress(input, "１")).defaultPrevented).toBe(false);
    await editNativeNumberFieldText(input, 1, 1, "１");
    expect(input).toHaveDisplayValue("＋１");
    expect((await keyPress(input, "‰")).defaultPrevented).toBe(false);
    await editNativeNumberFieldText(input, 2, 2, "‰");
    expect(input).toHaveDisplayValue("＋１‰");
    expect(onValueChange).toHaveBeenLastCalledWith(
      0.001,
      expect.objectContaining({ reason: "input-change" }),
    );
  });

  it("blocks percent and permille symbols on keydown when not formatted as percent", async () => {
    const { input, onKeyPress, onValueChange } = await editFixture({ defaultValue: 12 });
    for (const symbol of ["%", "‰"]) {
      await keyPress(input, symbol);
      await editNativeNumberFieldText(input, 2, 2, symbol);
      expect(input).toHaveDisplayValue("12");
    }
    expect(onKeyPress).toHaveBeenCalledTimes(2);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("allows space key when locale uses space-like grouping (pl-PL)", async () => {
    const { input, onValueChange } = await editFixture({ locale: "pl-PL" });
    expect((await keyPress(input, " ")).defaultPrevented).toBe(false);
    await fireEvent(input, "change", { nativeEvent: { text: "1 234" } });
    expect(input).toHaveDisplayValue("1 234");
    expect(onValueChange).toHaveBeenLastCalledWith(
      1234,
      expect.objectContaining({ reason: "input-change" }),
    );
  });
});

describe("<NumberField />", () => {
  describe("typing behavior (parseable changes)", () => {
    it("allows typing a decimal while replacing a selection", async () => {
      const { input, onValueChange } = await editFixture({ defaultValue: 12.3, locale: "en-US" });
      const decimalIndex = String(input.props.value).indexOf(".");
      expect(decimalIndex).toBeGreaterThan(-1);
      expect((await keyPress(input, ".")).defaultPrevented).toBe(false);
      await editNativeNumberFieldText(input, 1, decimalIndex + 2, ".");
      expect(input).toHaveDisplayValue("1.");
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ reason: "input-change" }),
      );
    });

    it("allows backspace to remove trailing currency symbol that follows a locale literal", async () => {
      const format = {
        style: "currency",
        currency: "EUR",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      } as const;
      const { input, onValueChange, onValueCommitted } = await editFixture({
        defaultValue: 12.34,
        locale: "de-DE",
        format,
      });
      const formatted = new Intl.NumberFormat("de-DE", format).format(12.34);
      expect(input).toHaveDisplayValue(formatted);
      expect((await keyPress(input, "Backspace")).defaultPrevented).toBe(false);
      await editNativeNumberFieldText(input, formatted.length, formatted.length, "{Backspace}");
      expect(input).toHaveDisplayValue(formatted.slice(0, -1));
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(
        12.34,
        expect.objectContaining({ reason: "input-change" }),
      );
      expect(onValueCommitted).not.toHaveBeenCalled();
    });
  });

  describe("prop: readOnly", () => {
    it("keeps focus state in sync on a readOnly field", async () => {
      await render(
        <Field.Root>
          <NumberField.Root readOnly>
            <NumberField.Input testID="input" />
          </NumberField.Root>
        </Field.Root>,
      );
      const input = screen.getByTestId("input");
      expect(input).toHaveProp("editable", false);
      expect(input).not.toHaveProp("data-focused");
      // RNTL filters focus on a non-editable host, while the platform can deliver it.
      await act(() => input.props.onFocus({ nativeEvent: {} }));
      expect(input).toHaveProp("data-focused", "");
      await act(() => input.props.onBlur({ nativeEvent: {} }));
      expect(input).not.toHaveProp("data-focused");
    });

    it("does not render aria-readonly on stepper buttons", async () => {
      const { input } = await editFixture({ readOnly: true });
      expect(input).toHaveProp("editable", false);
      for (const name of ["Increase", "Decrease"]) {
        const button = screen.getByRole("button", { name });
        expect(button).not.toHaveProp("aria-readonly");
        expect(button).toBeDisabled();
      }
    });
  });

  async function expectStepKeys(
    props: NumberField.Root.Props,
    key: "ArrowUp" | "ArrowDown",
    flags: { shiftKey?: boolean; altKey?: boolean },
    expected: number,
    next?: number,
  ) {
    const { input, onValueChange, onValueCommitted } = await editFixture({
      locale: "en-US",
      ...props,
    });
    await keyPress(input, key, flags);
    expect(input).toHaveDisplayValue(String(expected));
    if (next !== undefined) {
      await keyPress(input, key);
      expect(input).toHaveDisplayValue(String(next));
    }
    const values = next === undefined ? [expected] : [expected, next];
    for (const callback of [onValueChange, onValueCommitted]) {
      expect(callback.mock.calls).toEqual(
        values.map((value) => [value, expect.objectContaining({ reason: "keyboard" })]),
      );
    }
  }

  describe("prop: largeStep", () => {
    it("should increment the value by the default `largeStep` prop of 10 while holding the shift key", async () => {
      await expectStepKeys({ defaultValue: 5 }, "ArrowUp", { shiftKey: true }, 15);
    });

    it("should decrement the value by the default `largeStep` prop of 10 while holding the shift key", async () => {
      await expectStepKeys({ defaultValue: 6 }, "ArrowDown", { shiftKey: true }, -4);
    });

    it("should use explicit `largeStep` value if provided while holding the shift key", async () => {
      await expectStepKeys({ defaultValue: 5, largeStep: 5 }, "ArrowUp", { shiftKey: true }, 10);
    });
  });

  describe("prop: smallStep", () => {
    it("should increment the value by the default `smallStep` prop of 0.1 while holding the alt key", async () => {
      await expectStepKeys({ defaultValue: 5 }, "ArrowUp", { altKey: true }, 5.1);
    });

    it("should decrement the value by the default `smallStep` prop of 0.1 while holding the alt key", async () => {
      await expectStepKeys({ defaultValue: 6 }, "ArrowDown", { altKey: true }, 5.9);
    });

    it("should use explicit `smallStep` value if provided while holding the alt key", async () => {
      await expectStepKeys({ defaultValue: 5, smallStep: 0.5 }, "ArrowUp", { altKey: true }, 5.5);
    });

    it("should not use the `smallStep` prop if no longer holding the alt key", async () => {
      await expectStepKeys(
        { defaultValue: 5, smallStep: 0.5 },
        "ArrowUp",
        { altKey: true },
        5.5,
        6.5,
      );
    });
  });

  async function expectKeysUnhandled(keys: string[], value: number) {
    const { input, onKeyPress, onValueChange, onValueCommitted } = await editFixture({
      defaultValue: value,
    });
    for (const key of keys) expect((await keyPress(input, key)).defaultPrevented).toBe(false);
    expect(onKeyPress.mock.calls.map(([event]) => event.nativeEvent.key)).toEqual(keys);
    expect(input).toHaveDisplayValue(String(value));
    expect(onValueChange).not.toHaveBeenCalled();
    expect(onValueCommitted).not.toHaveBeenCalled();
  }

  it("should allow navigation keys and not prevent their default behavior", async () => {
    await expectKeysUnhandled(
      ["Backspace", "Delete", "ArrowLeft", "ArrowRight", "Tab", "Enter"],
      123,
    );
  });

  it("does not prevent native caret movement for Home/End without min/max", async () => {
    await expectKeysUnhandled(["Home", "End"], 5);
  });

  it("does not swallow non-printing keys it does not handle", async () => {
    await expectKeysUnhandled(["PageUp", "PageDown", "Insert", "F5"], 5);
  });
});
