import * as React from "react";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Platform } from "react-native";
import { NumberField } from "@rnbase-ui/react/number-field";

function textEdit(text: string) {
  return { nativeEvent: { eventCount: 1, target: 1, text } };
}

describe("<NumberField.Input />", () => {
  it("does not report a change when blurring a NaN value", async () => {
    const onValueChange = jest.fn();
    const onValueCommitted = jest.fn();
    await render(
      <NumberField.Root
        value={NaN}
        onValueChange={onValueChange}
        onValueCommitted={onValueCommitted}
      >
        <NumberField.Input testID="number" />
      </NumberField.Root>,
    );
    const input = screen.getByTestId("number");
    await fireEvent(input, "focus", textEdit("NaN"));
    await fireEvent(input, "blur", textEdit("NaN"));
    expect(onValueChange).not.toHaveBeenCalled();
    expect(onValueCommitted).not.toHaveBeenCalled();
  });

  describe("consumer-prevented defaults", () => {
    it("ignores a change whose native default was already prevented", async () => {
      const onValueChange = jest.fn();
      const onChange = jest.fn(
        (event: Parameters<NonNullable<NumberField.Input.Props["onChange"]>>[0]) =>
          event.preventDefault(),
      );
      await render(
        <NumberField.Root defaultValue={5} onValueChange={onValueChange}>
          <NumberField.Input testID="number" onChange={onChange} />
        </NumberField.Root>,
      );
      const input = screen.getByTestId("number");
      const event = {
        ...textEdit("9"),
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
      };
      await fireEvent(input, "focus", textEdit("5"));
      await fireEvent(input, "change", event);
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(event.defaultPrevented).toBe(true);
      expect(input).toHaveDisplayValue("5");
      expect(onValueChange).not.toHaveBeenCalled();
    });
  });
});

describe("<NumberField />", () => {
  describe("prop: inputMode", () => {
    it("should set the inputMode to numeric", async () => {
      for (const os of ["android", "ios"] as const) {
        const platform = jest.replaceProperty(Platform, "OS", os);
        try {
          const { rerender, unmount } = await render(
            <NumberField.Root>
              <NumberField.Input testID="number" />
            </NumberField.Root>,
          );
          expect(screen.getByTestId("number")).toHaveProp("inputMode", "text");
          await rerender(
            <NumberField.Root min={0}>
              <NumberField.Input testID="number" />
            </NumberField.Root>,
          );
          expect(screen.getByTestId("number")).toHaveProp("inputMode", "decimal");
          await rerender(
            <NumberField.Root min={0} allowOutOfRange>
              <NumberField.Input testID="number" />
            </NumberField.Root>,
          );
          expect(screen.getByTestId("number")).toHaveProp("inputMode", "text");
          await rerender(
            <NumberField.Root min={-10}>
              <NumberField.Input testID="number" inputMode="numeric" />
            </NumberField.Root>,
          );
          expect(screen.getByTestId("number")).toHaveProp("inputMode", "numeric");
          await unmount();
        } finally {
          platform.restore();
        }
      }
    });
  });

  describe("typing behavior (parseable changes)", () => {
    it("does not fire onValueChange for non-numeric composition/partial input", async () => {
      const onValueChange = jest.fn();
      const onValueCommitted = jest.fn();
      await render(
        <NumberField.Root onValueChange={onValueChange} onValueCommitted={onValueCommitted}>
          <NumberField.Input testID="number" />
        </NumberField.Root>,
      );
      const input = screen.getByTestId("number");
      await fireEvent(input, "focus", textEdit(""));
      await fireEvent(input, "change", textEdit("n"));
      await fireEvent(input, "change", textEdit("ni"));
      expect(onValueChange).not.toHaveBeenCalled();
      await fireEvent(input, "change", textEdit("一"));
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange.mock.lastCall?.[0]).toBe(1);
      expect(onValueCommitted).not.toHaveBeenCalled();
      await fireEvent(input, "blur", textEdit("一"));
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
      expect(onValueCommitted.mock.lastCall?.[0]).toBe(1);
    });
  });

  describe("integration: exotic inputs and IME", () => {
    it.each([
      ["Persian", "۱۲۳"],
      ["Arabic-Indic", "١٢٣"],
      ["fullwidth", "１２３"],
      ["Han", "一二三"],
    ] as const)("pastes %s numerals through the input contract", async (_, text) => {
      const onValueChange = jest.fn();
      const textBeforeBlur = jest.fn(() => screen.getByTestId("number").props.value);
      await render(
        <NumberField.Root defaultValue={0} onValueChange={onValueChange}>
          <NumberField.Input testID="number" onBlur={textBeforeBlur} />
        </NumberField.Root>,
      );
      const input = screen.getByTestId("number");
      await userEvent.setup().paste(input, text);
      expect(textBeforeBlur).toHaveReturnedWith(text);
      expect(input).toHaveDisplayValue("123");
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(
        123,
        expect.objectContaining({ reason: "input-change" }),
      );
    });
  });

  describe("pasting", () => {
    it("should allow pasting a valid number", async () => {
      await render(
        <NumberField.Root>
          <NumberField.Input testID="number" />
        </NumberField.Root>,
      );
      const input = screen.getByTestId("number");
      await userEvent.setup().paste(input, "123");
      expect(input).toHaveDisplayValue("123");
    });

    it("should not allow pasting an invalid number", async () => {
      await render(
        <NumberField.Root>
          <NumberField.Input testID="number" />
        </NumberField.Root>,
      );
      const input = screen.getByTestId("number");
      await userEvent.setup().paste(input, "abc");
      expect(input).toHaveDisplayValue("");
      await fireEvent(input, "blur", textEdit(""));
      expect(input).toHaveDisplayValue("");
    });
  });

  describe("pasting at the caret", () => {
    it("inserts pasted text at the caret instead of replacing the whole value", async () => {
      const onValueChange = jest.fn();
      await render(
        <NumberField.Root defaultValue={123} onValueChange={onValueChange}>
          <NumberField.Input testID="number" />
        </NumberField.Root>,
      );
      const input = screen.getByTestId("number");
      await fireEvent(input, "focus", { nativeEvent: {} });
      await fireEvent(input, "selectionChange", {
        nativeEvent: { selection: { start: 3, end: 3 } },
      });
      // The OS applies the clipboard edit before sending the full text to TextInput.
      await fireEvent(input, "change", textEdit("1235"));
      expect(input).toHaveDisplayValue("1235");
      expect(onValueChange.mock.lastCall?.[0]).toBe(1235);
    });

    it("replaces the selected range when pasting over a selection", async () => {
      await render(
        <NumberField.Root defaultValue={123}>
          <NumberField.Input testID="number" />
        </NumberField.Root>,
      );
      const input = screen.getByTestId("number");
      await fireEvent(input, "focus", { nativeEvent: {} });
      await fireEvent(input, "selectionChange", {
        nativeEvent: { selection: { start: 1, end: 2 } },
      });
      await fireEvent(input, "change", textEdit("193"));
      expect(input).toHaveDisplayValue("193");
    });

    it("keeps the caret just after the pasted text", async () => {
      const onValueChange = jest.fn();
      const onSelectionChange = jest.fn();
      const setSelection = jest.fn();
      await render(
        <NumberField.Root defaultValue={123} onValueChange={onValueChange}>
          <NumberField.Input
            testID="number"
            onSelectionChange={onSelectionChange}
            ref={(host) => {
              if (host)
                Object.defineProperty(host, "setSelection", {
                  configurable: true,
                  value: setSelection,
                });
            }}
          />
        </NumberField.Root>,
      );
      const input = screen.getByTestId("number");
      await fireEvent(input, "focus", { nativeEvent: {} });
      await fireEvent(input, "selectionChange", {
        nativeEvent: { selection: { start: 1, end: 2 } },
      });
      setSelection.mockClear();

      // TextInput reports an edit and its resulting selection after the host replaces the range.
      const change = textEdit("193");
      const caret = { nativeEvent: { selection: { start: 2, end: 2 } } };
      await fireEvent(input, "change", change);
      await fireEvent(input, "selectionChange", caret);
      expect(input).toHaveDisplayValue("193");
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(
        193,
        expect.objectContaining({ reason: "input-change" }),
      );
      expect(onValueChange.mock.lastCall?.[1].event).toBe(change.nativeEvent);
      expect(onSelectionChange.mock.lastCall?.[0]).toBe(caret);
      expect(input).not.toHaveProp("selection");
      expect(setSelection).not.toHaveBeenCalled();
    });

    it("ignores a paste that does not parse to a number", async () => {
      const onValueChange = jest.fn();
      await render(
        <NumberField.Root defaultValue={1} onValueChange={onValueChange}>
          <NumberField.Input testID="number" />
        </NumberField.Root>,
      );
      const input = screen.getByTestId("number");
      await userEvent.setup().paste(input, "abc");
      expect(input).toHaveDisplayValue("1");
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it("does not paste into a readOnly field", async () => {
      const onValueChange = jest.fn();
      await render(
        <NumberField.Root defaultValue={1} readOnly onValueChange={onValueChange}>
          <NumberField.Input testID="number" />
        </NumberField.Root>,
      );
      const input = screen.getByTestId("number");
      expect(input).toHaveProp("editable", false);
      await userEvent.setup().paste(input, "9");
      expect(input).toHaveDisplayValue("1");
      expect(onValueChange).not.toHaveBeenCalled();
    });
  });
});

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

describe("NumberField native input without formatToParts", () => {
  const formats: Array<[string, Intl.NumberFormatOptions, number]> = [
    ["en-US", {}, -1234.5],
    ["de-DE", {}, 1234.5],
    ["ar-EG", { numberingSystem: "arab" }, 1234.5],
    ["zh-CN-u-nu-hanidec", {}, 1234.5],
    ["pt-BR", { style: "currency", currency: "BRL", currencySign: "accounting" }, -1234.5],
    ["de-AT", { style: "currency", currency: "EUR" }, 1234.5],
    ["ru-RU", { style: "unit", unit: "day", unitDisplay: "long" }, 5],
    ["tr-TR", { style: "percent", maximumFractionDigits: 1 }, 0.125],
    ["fa-IR", { notation: "scientific" }, 0.0015],
  ];
  const prototype = Intl.NumberFormat.prototype;
  const original = Object.getOwnPropertyDescriptor(prototype, "formatToParts")!;
  beforeEach(() =>
    Object.defineProperty(prototype, "formatToParts", { ...original, value: undefined }),
  );
  afterEach(() => Object.defineProperty(prototype, "formatToParts", original));

  it.each(formats)(
    "accepts and commits the localized edit for %s",
    async (locale, format, value) => {
      const text = new Intl.NumberFormat(locale, format).format(value);
      const change = jest.fn();
      const commit = jest.fn();
      await render(
        <NumberField.Root
          locale={locale}
          format={format}
          onValueChange={change}
          onValueCommitted={commit}
        >
          <NumberField.Input testID="input" />
        </NumberField.Root>,
      );
      const input = screen.getByTestId("input");
      await fireEvent(input, "focus", textEdit(""));
      await fireEvent(input, "change", textEdit(text));
      expect(change.mock.calls.map(([next]) => next)).toEqual([value]);
      await fireEvent(input, "blur", textEdit(text));
      expect(commit.mock.calls.map(([next]) => next)).toEqual([value]);
    },
  );

  it("keeps an incomplete sign and rejects an irreversible compact suffix", async () => {
    const change = jest.fn();
    await render(
      <NumberField.Root locale="en" format={{ notation: "compact" }} onValueChange={change}>
        <NumberField.Input testID="input" />
      </NumberField.Root>,
    );
    const input = screen.getByTestId("input");
    await fireEvent(input, "focus", textEdit(""));
    await fireEvent(input, "change", textEdit("-"));
    expect(input).toHaveDisplayValue("-");
    await fireEvent(input, "change", textEdit("2K"));
    expect(input).toHaveDisplayValue("-");
    expect(change).not.toHaveBeenCalled();
  });
});
