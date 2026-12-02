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
  });
});
