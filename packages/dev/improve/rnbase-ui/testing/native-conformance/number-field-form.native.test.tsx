import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { NumberField } from "@rnbase-ui/react/number-field";

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

async function typeNumber(text: string) {
  await fireEvent(screen.getByTestId("number"), "change", { nativeEvent: { text } });
}

async function submit(name = "Submit") {
  await fireEvent.press(screen.getByRole("button", { name }));
  await act(() => jest.advanceTimersByTime(16));
}

function QuantityForm({
  onFormSubmit,
  field = false,
  ...props
}: NumberField.Root.Props & { onFormSubmit: Form.Props["onFormSubmit"]; field?: boolean }) {
  const numberField = (
    <NumberField.Root name="quantity" {...props}>
      <NumberField.Group>
        <NumberField.Input testID="number" />
        <NumberField.Increment />
      </NumberField.Group>
    </NumberField.Root>
  );
  return (
    <Form onFormSubmit={onFormSubmit}>
      {field ? (
        <Field.Root name="quantity">
          {numberField}
          <Field.Error match="valueMissing">Required</Field.Error>
          <Field.Error match="stepMismatch">Step mismatch</Field.Error>
          <Field.Error match="rangeOverflow">Too large</Field.Error>
        </Field.Root>
      ) : (
        numberField
      )}
      <Button type="submit">Submit</Button>
    </Form>
  );
}

describe("<NumberField />", () => {
  describe("prop: required", () => {
    it("should mark the input as required", async () => {
      const onFormSubmit = jest.fn();
      await render(<QuantityForm required field onFormSubmit={onFormSubmit} />);
      expect(screen.getByTestId("number")).toHaveProp("required", true);
      await submit();
      expect(screen.getByText("Required")).toBeOnTheScreen();
      expect(onFormSubmit).not.toHaveBeenCalled();
    });
  });

  describe("prop: name", () => {
    it("should set the name attribute on the hidden input", async () => {
      const onFormSubmit = jest.fn();
      await render(<QuantityForm name="test" defaultValue={5} onFormSubmit={onFormSubmit} />);
      await submit();
      expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ test: 5 });
    });

    it("marks the hidden input readOnly when the field is readOnly", async () => {
      const onFormSubmit = jest.fn();
      const onValueChange = jest.fn();
      await render(
        <QuantityForm
          name="test"
          defaultValue={5}
          readOnly
          onValueChange={onValueChange}
          onFormSubmit={onFormSubmit}
        />,
      );
      expect(screen.getByTestId("number")).toHaveProp("editable", false);
      await act(() => screen.getByTestId("number").props.onChange({ nativeEvent: { text: "7" } }));
      expect(onValueChange).not.toHaveBeenCalled();
      await submit();
      expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ test: 5 });
    });
  });

  describe("hidden input", () => {
    it("clears the value when autofill empties the hidden input", async () => {
      const onValueChange = jest.fn();
      await render(
        <QuantityForm defaultValue={5} onValueChange={onValueChange} onFormSubmit={jest.fn()} />,
      );
      await typeNumber("");
      expect(screen.getByTestId("number")).toHaveDisplayValue("");
      expect(onValueChange.mock.lastCall?.[0]).toBe(null);
    });

    it("applies an autofilled value to the visible input", async () => {
      const onValueChange = jest.fn();
      await render(<QuantityForm onValueChange={onValueChange} onFormSubmit={jest.fn()} />);
      await typeNumber("7");
      expect(screen.getByTestId("number")).toHaveDisplayValue("7");
      expect(onValueChange.mock.lastCall?.[0]).toBe(7);
    });
  });

  it.each([7, 77])("does not validate a canceled TextInput edit of %i", async (attempted) => {
    const validate = jest.fn((_value: unknown) => null);
    const onValueChange = jest.fn((_value, details: NumberField.Root.ChangeEventDetails) => {
      details.cancel();
    });
    await render(
      <Field.Root validationMode="onChange" validate={validate}>
        <NumberField.Root onValueChange={onValueChange}>
          <NumberField.Input
            testID="number"
            autoComplete="postal-code"
            importantForAutofill="yes"
          />
        </NumberField.Root>
      </Field.Root>,
    );

    const input = screen.getByTestId("number");
    expect(input).toHaveProp("autoComplete", "postal-code");
    expect(input).toHaveProp("importantForAutofill", "yes");
    await fireEvent(input, "focus", { nativeEvent: {} });
    await typeNumber(String(attempted));
    // A visible draft survives cancellation of the numeric value change.
    expect(input).toHaveDisplayValue(String(attempted));
    expect(input).not.toHaveAccessibilityValue({ now: attempted });
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith(
      attempted,
      expect.objectContaining({ reason: "input-change", isCanceled: true }),
    );
    expect(validate).not.toHaveBeenCalled();
  });

  it("blocks submission when step mismatch occurs", async () => {
    const onFormSubmit = jest.fn();
    await render(<QuantityForm min={0} step={0.1} field onFormSubmit={onFormSubmit} />);
    await typeNumber("0.11");
    await submit();
    expect(screen.getByText("Step mismatch")).toBeOnTheScreen();
    expect(onFormSubmit).not.toHaveBeenCalled();
  });

  it("blocks submission when step mismatch occurs with default step", async () => {
    const onFormSubmit = jest.fn();
    await render(<QuantityForm min={0} field onFormSubmit={onFormSubmit} />);
    await typeNumber("0.11");
    await submit();
    expect(screen.getByText("Step mismatch")).toBeOnTheScreen();
    expect(onFormSubmit).not.toHaveBeenCalled();
  });

  it('does not block submission when step="any"', async () => {
    const onFormSubmit = jest.fn();
    await render(<QuantityForm min={0} step="any" onFormSubmit={onFormSubmit} />);
    await typeNumber("0.11");
    await submit();
    expect(onFormSubmit).toHaveBeenCalledTimes(1);
    expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ quantity: 0.11 });
  });

  describe("prop: allowOutOfRange", () => {
    it("allows typing a negative value via keyboard when min is 0", async () => {
      const onValueChange = jest.fn();
      await render(
        <QuantityForm
          min={0}
          allowOutOfRange
          onValueChange={onValueChange}
          onFormSubmit={jest.fn()}
        />,
      );
      await typeNumber("-");
      expect(screen.getByTestId("number")).toHaveDisplayValue("-");
      await typeNumber("-1");
      expect(onValueChange.mock.lastCall?.[0]).toBe(-1);
    });

    it("allows range overflow validation when true", async () => {
      const onFormSubmit = jest.fn();
      await render(<QuantityForm max={5} allowOutOfRange field onFormSubmit={onFormSubmit} />);
      await typeNumber("6");
      expect(screen.getByTestId("number")).toHaveAccessibilityValue({ now: 6 });
      await submit();
      expect(screen.getByText("Too large")).toBeOnTheScreen();
      expect(onFormSubmit).not.toHaveBeenCalled();
    });

    it("still clamps step interactions when true", async () => {
      const onFormSubmit = jest.fn();
      await render(
        <QuantityForm max={5} defaultValue={5} allowOutOfRange onFormSubmit={onFormSubmit} />,
      );
      await fireEvent.press(screen.getByRole("button", { name: "Increase" }));
      expect(screen.getByTestId("number")).toHaveDisplayValue("5");
      await submit();
      expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ quantity: 5 });
    });

    it("clamps to range when false", async () => {
      const onFormSubmit = jest.fn();
      await render(<QuantityForm max={5} allowOutOfRange={false} onFormSubmit={onFormSubmit} />);
      await typeNumber("6");
      expect(screen.getByTestId("number")).toHaveAccessibilityValue({ now: 5 });
      await submit();
      expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ quantity: 5 });
    });
  });

  describe("Field", () => {
    it("Field.Label", async () => {
      const focus = jest.fn();
      await render(
        <Field.Root>
          <NumberField.Root>
            <NumberField.Input
              testID="number"
              ref={(host) => {
                if (host)
                  Object.defineProperty(host, "focus", { configurable: true, value: focus });
              }}
            />
          </NumberField.Root>
          <Field.Label testID="label">Quantity</Field.Label>
        </Field.Root>,
      );
      const label = screen.getByTestId("label");
      const input = screen.getByTestId("number");
      expect(label.props.nativeID).toEqual(expect.any(String));
      expect(input).toHaveProp("accessibilityLabelledBy", [label.props.nativeID]);
      expect(input).toHaveAccessibleName("Quantity");
      expect(focus).not.toHaveBeenCalled();
      await fireEvent.press(label);
      expect(focus).toHaveBeenCalledTimes(1);
    });

    it("prevents form submission when the value does not match the step", async () => {
      const onFormSubmit = jest.fn();
      await render(
        <QuantityForm defaultValue={0} min={0} step={0.1} onFormSubmit={onFormSubmit} />,
      );
      await fireEvent(screen.getByTestId("number"), "focus", { nativeEvent: {} });
      await typeNumber("0.11");
      await submit();
      expect(onFormSubmit).not.toHaveBeenCalled();
      await typeNumber("0.1");
      await submit();
      expect(onFormSubmit).toHaveBeenCalledTimes(1);
      expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ quantity: 0.1 });
    });
  });

  describe("Form", () => {
    it("updates both input form owners when `form` changes or is removed", async () => {
      const first = jest.fn();
      const second = jest.fn();
      const parent = jest.fn();
      function Fixture({ form }: { form?: string }) {
        return (
          <>
            <Form id="first-form" onFormSubmit={first}>
              <Button type="submit">First</Button>
            </Form>
            <Form id="second-form" onFormSubmit={second}>
              <Button type="submit">Second</Button>
            </Form>
            <Form onFormSubmit={parent}>
              <NumberField.Root form={form} name="quantity" defaultValue={12}>
                <NumberField.Input testID="number" />
              </NumberField.Root>
              <Button type="submit">Parent</Button>
            </Form>
          </>
        );
      }
      const { rerender } = await render(<Fixture form="first-form" />);
      for (const [form, owner] of [
        ["first-form", first],
        ["second-form", second],
        [undefined, parent],
      ] as const) {
        await rerender(<Fixture form={form} />);
        for (const [name, callback] of [
          ["First", first],
          ["Second", second],
          ["Parent", parent],
        ] as const) {
          callback.mockClear();
          await submit(name);
          expect(callback.mock.lastCall?.[0]).toEqual(callback === owner ? { quantity: 12 } : {});
        }
        for (const callback of [first, second, parent]) callback.mockClear();
        const preventDefault = jest.fn();
        await fireEvent(screen.getByTestId("number"), "submitEditing", {
          nativeEvent: { text: "12" },
          preventDefault,
        });
        expect(preventDefault).toHaveBeenCalledTimes(1);
        expect(owner).toHaveBeenCalledTimes(1);
        expect(owner.mock.lastCall?.[0]).toEqual({ quantity: 12 });
        for (const callback of [first, second, parent]) {
          if (callback !== owner) expect(callback).not.toHaveBeenCalled();
        }
      }
    });

    it("focuses the input when the field receives an error from Form", async () => {
      const focus = jest.fn();
      function Fixture() {
        const [errors, setErrors] = React.useState<Form.Props["errors"]>({});
        return (
          <Form errors={errors} onFormSubmit={() => setErrors({ quantity: "server error" })}>
            <Field.Root name="quantity">
              <NumberField.Root defaultValue={1}>
                <NumberField.Input
                  testID="number"
                  ref={(host) => {
                    if (host)
                      Object.defineProperty(host, "focus", { configurable: true, value: focus });
                  }}
                />
              </NumberField.Root>
              <Field.Error testID="error" />
            </Field.Root>
            <Button type="submit">Submit</Button>
          </Form>
        );
      }
      await render(<Fixture />);
      expect(screen.queryByTestId("error")).toBeNull();
      expect(focus).not.toHaveBeenCalled();
      await submit();
      expect(focus).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("number")).toHaveProp("aria-invalid", true);
      expect(screen.getByTestId("error")).toHaveTextContent("server error");
    });

    it("should handle browser autofill", async () => {
      const onValueChange = jest.fn();
      await render(
        <Field.Root name="quantity">
          <NumberField.Root onValueChange={onValueChange}>
            <NumberField.Input testID="number" />
          </NumberField.Root>
        </Field.Root>,
      );
      const input = screen.getByTestId("number");
      expect(input).not.toHaveProp("data-focused");
      await typeNumber("42");
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(
        42,
        expect.objectContaining({ reason: "input-change" }),
      );
      expect(input).toHaveDisplayValue("42");
      expect(input).toHaveAccessibilityValue({ now: 42 });
    });

    it("validates the parsed number when handling browser autofill", async () => {
      const validate = jest.fn((_value: unknown) => null);
      await render(
        <Field.Root name="quantity" validationMode="onChange" validate={validate}>
          <NumberField.Root>
            <NumberField.Input testID="number" />
          </NumberField.Root>
        </Field.Root>,
      );
      expect(validate).not.toHaveBeenCalled();
      await typeNumber("42");
      expect(validate).toHaveBeenCalled();
      expect(validate.mock.calls.every(([value]) => value === 42)).toBe(true);
      expect(validate.mock.lastCall?.[0]).toBe(42);
    });

    // Model the payload and event boundary the native TextInput exposes for bulk replacement.
    async function deliverLockedReplacement() {
      const input = screen.getByTestId("number");
      expect(input).toHaveProp("editable", false);
      await act(() => input.props.onChange({ nativeEvent: { text: "42", eventCount: 1 } }));
    }

    it.each([
      { lockState: "readOnly", invalid: true },
      { lockState: "disabled", invalid: undefined },
    ] as const)(
      "ignores hidden-input autofill when $lockState inside Field",
      async ({ lockState, invalid }) => {
        const onValueChange = jest.fn();
        await render(
          <Form errors={{ quantity: "test" }}>
            <Field.Root name="quantity">
              <NumberField.Root
                defaultValue={1}
                readOnly={lockState === "readOnly"}
                disabled={lockState === "disabled"}
                onValueChange={onValueChange}
              >
                <NumberField.Input testID="number" />
              </NumberField.Root>
              <Field.Error testID="error" />
            </Field.Root>
          </Form>,
        );
        await act(() => jest.advanceTimersByTime(16));
        const input = screen.getByTestId("number");
        expect(screen.getByTestId("error")).toHaveTextContent("test");
        expect(input.props["aria-invalid"]).toBe(invalid);
        await deliverLockedReplacement();
        expect(onValueChange).not.toHaveBeenCalled();
        expect(input).toHaveDisplayValue("1");
        expect(screen.getByTestId("error")).toHaveTextContent("test");
        expect(input.props["aria-invalid"]).toBe(invalid);
      },
    );

    it.each([{ lockState: "readOnly" }, { lockState: "disabled" }] as const)(
      "ignores hidden-input autofill when $lockState outside Field",
      async ({ lockState }) => {
        const onValueChange = jest.fn();
        await render(
          <NumberField.Root
            name="quantity"
            defaultValue={1}
            readOnly={lockState === "readOnly"}
            disabled={lockState === "disabled"}
            onValueChange={onValueChange}
          >
            <NumberField.Input testID="number" />
          </NumberField.Root>,
        );
        await deliverLockedReplacement();
        expect(onValueChange).not.toHaveBeenCalled();
        expect(screen.getByTestId("number")).toHaveDisplayValue("1");
      },
    );
  });
});

describe("<NumberField.Input />", () => {
  it("allows overriding the form provided by the root", async () => {
    const rootSubmit = jest.fn();
    const inputSubmit = jest.fn();
    function Example({ form }: { form?: string }) {
      return (
        <>
          <Form id="root-form" onFormSubmit={rootSubmit}>
            <Button type="submit">Root form</Button>
          </Form>
          <Form id="input-form" onFormSubmit={inputSubmit}>
            <Button type="submit">Input form</Button>
          </Form>
          <NumberField.Root form="root-form" name="quantity" defaultValue={5}>
            <NumberField.Input form={form} testID="number" />
          </NumberField.Root>
        </>
      );
    }
    const { rerender } = await render(<Example form="input-form" />);
    const input = screen.getByTestId("number");
    await typeNumber("12");
    const submitEditing = () =>
      fireEvent(input, "submitEditing", {
        nativeEvent: { text: "12" },
        preventDefault: jest.fn(),
      });

    await submitEditing();
    expect(inputSubmit).toHaveBeenCalledTimes(1);
    expect(inputSubmit).toHaveBeenLastCalledWith({}, expect.anything());
    expect(rootSubmit).not.toHaveBeenCalled();
    await submit("Root form");
    expect(rootSubmit).toHaveBeenLastCalledWith({ quantity: 12 }, expect.anything());

    rootSubmit.mockClear();
    inputSubmit.mockClear();
    await rerender(<Example form="missing-form" />);
    await submitEditing();
    expect(rootSubmit).not.toHaveBeenCalled();
    expect(inputSubmit).not.toHaveBeenCalled();

    await rerender(<Example />);
    await submitEditing();
    expect(rootSubmit).toHaveBeenCalledTimes(1);
    expect(rootSubmit).toHaveBeenLastCalledWith({ quantity: 12 }, expect.anything());
    expect(inputSubmit).not.toHaveBeenCalled();
  });
});
