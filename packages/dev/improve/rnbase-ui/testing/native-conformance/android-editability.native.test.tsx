import * as React from "react";
import { Platform } from "react-native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Field } from "@rnbase-ui/react/field";
import { Input } from "@rnbase-ui/react/input";
import { NumberField } from "@rnbase-ui/react/number-field";

it("keeps public Android text fields non-editable when accessibilityState declares them enabled", async () => {
  const platform = jest.replaceProperty(Platform, "OS", "android");
  try {
    const enabled = { disabled: false };
    function Fixture({ mode }: { mode: "readonly" | "enabled" | "disabled" }) {
      const readOnly = mode === "readonly";
      const disabled = mode === "disabled";
      return (
        <>
          <Input
            testID="input"
            defaultValue="1"
            readOnly={readOnly}
            disabled={disabled}
            editable
            accessibilityState={enabled}
          />
          <Field.Root disabled={disabled}>
            <Field.Control
              testID="field"
              defaultValue="2"
              readOnly={false}
              editable={!readOnly}
              accessibilityState={enabled}
            />
          </Field.Root>
          <NumberField.Root defaultValue={3} readOnly={readOnly} disabled={disabled}>
            <NumberField.Input testID="number" accessibilityState={enabled} />
          </NumberField.Root>
        </>
      );
    }

    const ids = ["input", "field", "number"];
    function expectEditability(editable: boolean) {
      for (const id of ids) {
        const input = screen.getByTestId(id);
        expect(input.props.editable !== false).toBe(editable);
        expect(input.props.accessibilityState?.disabled).toBe(!editable);
      }
    }

    const component = await render(<Fixture mode="readonly" />);
    expectEditability(false);
    await component.rerender(<Fixture mode="disabled" />);
    expectEditability(false);
    await component.rerender(<Fixture mode="enabled" />);
    expectEditability(true);

    const user = userEvent.setup();
    for (const [index, id] of ids.entries()) {
      await user.type(screen.getByTestId(id), "9");
      expect(screen.getByTestId(id)).toHaveDisplayValue(`${index + 1}9`);
    }

    await component.rerender(<Fixture mode="readonly" />);
    expectEditability(false);
    for (const [index, id] of ids.entries()) {
      expect(screen.getByTestId(id)).toHaveDisplayValue(`${index + 1}9`);
    }
  } finally {
    platform.restore();
  }
});
