import * as React from "react";
import { fireEvent, screen, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Form } from "@rnbase-ui/react/form";
import { nativeChangeText } from "#fixture";

export async function editNativeNumberFieldText(input, start, end, keys) {
  const operations = keys.match(/\{Backspace\}|[^{}]/gu) ?? [];
  if (operations.join("") !== keys) throw new Error(`Unsupported native text edit: ${keys}`);

  for (const operation of operations) {
    const value = input.props.value;
    if (operation === "{Backspace}" && start === end) start = Math.max(0, start - 1);
    const inserted = operation === "{Backspace}" ? "" : operation;
    const changed = value.slice(0, start) + inserted + value.slice(end);
    await fireEvent(input, "selectionChange", { nativeEvent: { selection: { start, end } } });
    await nativeChangeText(input, changed);
    if (input.props.value === changed) {
      start += inserted.length;
      end = start;
    }
  }
}

export function createNumberFieldForm() {
  const submit = jest.fn();
  return {
    wrap(element) {
      return (
        <Form onFormSubmit={submit}>
          {element}
          <Button type="submit" testID="submit-number-field">
            Submit
          </Button>
        </Form>
      );
    },
    async value(name) {
      submit.mockClear();
      await userEvent.setup().press(screen.getByTestId("submit-number-field"));
      expect(submit).toHaveBeenCalledTimes(1);
      return submit.mock.lastCall[0][name];
    },
  };
}
