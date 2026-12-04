import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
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
  flags: { shiftKey?: boolean; altKey?: boolean; keyCode?: number; isComposing?: boolean } = {},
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

async function select(input: Input, start: number, end: number) {
  await fireEvent(input, "selectionChange", { nativeEvent: { selection: { start, end } } });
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
    await select(input, 0, 1);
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
      expect((await keyPress(input, symbol)).defaultPrevented).toBe(true);
      await editNativeNumberFieldText(input, 2, 2, symbol);
      expect(input).toHaveDisplayValue("12");
    }
    expect(onKeyPress).toHaveBeenCalledTimes(2);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: "accounting with negatives",
      currencySign: "accounting",
      min: -10,
      outOfRange: false,
      allowed: true,
    },
    {
      name: "accounting with out-of-range entry",
      currencySign: "accounting",
      min: 0,
      outOfRange: true,
      allowed: true,
    },
    {
      name: "accounting without negatives",
      currencySign: "accounting",
      min: 0,
      outOfRange: false,
      allowed: false,
    },
    {
      name: "standard currency sign",
      currencySign: "standard",
      min: -10,
      outOfRange: false,
      allowed: false,
    },
  ] as const)(
    "allows parentheses on keydown only for accounting formats that accept negatives ($name)",
    async ({ currencySign, min, outOfRange, allowed }) => {
      const { input, onValueChange } = await editFixture({
        min,
        allowOutOfRange: outOfRange,
        locale: "en-US",
        format: { style: "currency", currency: "USD", currencySign },
      });
      expect((await keyPress(input, "(")).defaultPrevented).toBe(!allowed);
      expect((await keyPress(input, ")")).defaultPrevented).toBe(!allowed);
      await fireEvent(input, "change", { nativeEvent: { text: "($5.00)" } });
      expect(input).toHaveDisplayValue(allowed ? "($5.00)" : "");
      if (allowed) {
        expect(onValueChange).toHaveBeenCalledWith(
          -5,
          expect.objectContaining({ reason: "input-change" }),
        );
      } else {
        expect(onValueChange).not.toHaveBeenCalled();
      }
    },
  );

  it("applies locale-aware decimal/group gating (de-DE)", async () => {
    const { input, onValueChange } = await editFixture({ locale: "de-DE" });
    expect((await keyPress(input, ",")).defaultPrevented).toBe(false);
    await fireEvent(input, "change", { nativeEvent: { text: "1," } });
    expect(input).toHaveDisplayValue("1,");

    await select(input, 2, 2);
    expect((await keyPress(input, ",")).defaultPrevented).toBe(true);
    onValueChange.mockClear();
    // TextInput can still deliver the edit separately from the key notification.
    await fireEvent(input, "change", { nativeEvent: { text: "1,," } });
    expect(input).toHaveDisplayValue("1,");
    expect(onValueChange).not.toHaveBeenCalled();

    expect((await keyPress(input, ".")).defaultPrevented).toBe(false);
    await fireEvent(input, "change", { nativeEvent: { text: "1.," } });
    expect((await keyPress(input, ".")).defaultPrevented).toBe(false);
  });

  describe("single sign character", () => {
    async function renderSigned() {
      const fixture = await editFixture({ min: -10, max: 10, defaultValue: -5 });
      expect(fixture.input).toHaveDisplayValue("-5");
      return fixture;
    }

    it("blocks a second minus sign when the existing one is not selected", async () => {
      const { input, onValueChange } = await renderSigned();
      await select(input, 2, 2);
      expect((await keyPress(input, "-")).defaultPrevented).toBe(true);
      await fireEvent(input, "change", { nativeEvent: { text: "-5-" } });
      expect(input).toHaveDisplayValue("-5");
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it("allows a minus sign that replaces the selected existing sign", async () => {
      const { input } = await renderSigned();
      await select(input, 0, 1);
      expect((await keyPress(input, "-")).defaultPrevented).toBe(false);
      await fireEvent(input, "change", { nativeEvent: { text: "-5" } });
      expect(input).toHaveDisplayValue("-5");
    });

    it("allows a minus sign when the whole value is selected", async () => {
      const { input } = await renderSigned();
      await select(input, 0, input.props.value.length);
      expect((await keyPress(input, "-")).defaultPrevented).toBe(false);
      await fireEvent(input, "change", { nativeEvent: { text: "-" } });
      expect(input).toHaveDisplayValue("-");
    });

    it.each([
      [
        "matching editor change",
        { eventCount: 2, target: 5, selection: { start: 1, end: 1 } },
        true,
      ],
      ["later edit", { eventCount: 3, target: 5, selection: { start: 1, end: 1 } }, false],
      ["different target", { eventCount: 2, target: 7, selection: { start: 1, end: 1 } }, false],
      ["missing selection", { eventCount: 2, target: 5 }, false],
      ["legacy edit", {}, false],
    ] as const)(
      "checks the iOS smart dash from a rejected minus for a %s",
      async (_, edit, reject) => {
        const platform = jest.replaceProperty(Platform, "OS", "ios");
        try {
          const { input, onValueChange } = await renderSigned();
          await select(input, 1, 1);
          await fireEvent(input, "keyPress", {
            nativeEvent: { key: "-", eventCount: 1, target: 5 },
          });
          const change = { nativeEvent: { text: "—5", ...edit } };
          await fireEvent(input, "change", change);
          expect(input).toHaveDisplayValue(reject ? "-5" : "—5");
          if (reject) {
            expect(onValueChange).not.toHaveBeenCalled();
          } else {
            expect(onValueChange.mock.lastCall?.[0]).toBe(-5);
            expect(onValueChange.mock.lastCall?.[1].event).toBe(change.nativeEvent);
          }
        } finally {
          platform.restore();
        }
      },
    );
  });

  describe("focus selection", () => {
    it("keeps the selection the browser set when focus moves into the input", async () => {
      let selection: { start: number; end: number } | undefined;
      await render(
        <NumberField.Root defaultValue={100}>
          <NumberField.Input
            testID="input"
            ref={(host) => {
              if (!host) return;
              Object.defineProperty(host, "setSelection", {
                configurable: true,
                value: (start: number, end: number) => {
                  selection = { start, end };
                },
              });
            }}
          />
        </NumberField.Root>,
      );
      const input = screen.getByTestId("input");
      const end = input.props.value.length;
      selection = { start: 0, end };
      await select(input, 0, end);
      await fireEvent(input, "focus", { nativeEvent: {} });
      expect(selection).toEqual({ start: 0, end: input.props.value.length });
    });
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
      await select(input, 1, decimalIndex + 2);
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

  describe("integration: exotic inputs and IME", () => {
    it("allows composition key events (IME) without preventing default", async () => {
      const { input } = await editFixture();
      expect((await keyPress(input, "a")).defaultPrevented).toBe(true);
      expect((await keyPress(input, "a", { keyCode: 229 })).defaultPrevented).toBe(false);
      expect((await keyPress(input, "a", { isComposing: true })).defaultPrevented).toBe(false);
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
    it("steps the editor up by the default large step on Shift+ArrowUp", async () => {
      await expectStepKeys({ defaultValue: 5 }, "ArrowUp", { shiftKey: true }, 15);
    });

    it("steps the editor down by the default large step on Shift+ArrowDown", async () => {
      await expectStepKeys({ defaultValue: 6 }, "ArrowDown", { shiftKey: true }, -4);
    });

    it("uses the configured large step on Shift+ArrowUp", async () => {
      await expectStepKeys({ defaultValue: 5, largeStep: 5 }, "ArrowUp", { shiftKey: true }, 10);
    });
  });

  describe("prop: smallStep", () => {
    it("steps the editor up by the default small step on Alt+ArrowUp", async () => {
      await expectStepKeys({ defaultValue: 5 }, "ArrowUp", { altKey: true }, 5.1);
    });

    it("steps the editor down by the default small step on Alt+ArrowDown", async () => {
      await expectStepKeys({ defaultValue: 6 }, "ArrowDown", { altKey: true }, 5.9);
    });

    it("uses the configured small step on Alt+ArrowUp", async () => {
      await expectStepKeys({ defaultValue: 5, smallStep: 0.5 }, "ArrowUp", { altKey: true }, 5.5);
    });

    it("returns to the ordinary keyboard step after releasing Alt", async () => {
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
