import * as React from "react";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { TextInput } from "react-native";
import { Button } from "@rnbase-ui/react/button";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { NumberField } from "@rnbase-ui/react/number-field";
import { OTPField } from "@rnbase-ui/react/otp-field";

function observeEditor() {
  const focus = jest.fn();
  const select = jest.fn();
  const ref = (node: object | null) => {
    if (node)
      Object.defineProperties(node, {
        focus: { configurable: true, value: focus },
        setSelection: { configurable: true, value: select },
      });
  };
  return { ref, focus, select };
}

describe("<Form />", () => {
  it("blocks submit and focuses the first invalid field across custom and native validation", async () => {
    const onFormSubmit = jest.fn();
    const first = observeEditor();
    const second = observeEditor();
    await render(
      <Form onFormSubmit={onFormSubmit}>
        <Field.Root name="custom" validate={() => "custom error"}>
          <Field.Control ref={first.ref} />
        </Field.Root>
        <Field.Root name="native">
          <Field.Control required ref={second.ref} />
        </Field.Root>
        <Button type="submit">Submit</Button>
      </Form>,
    );
    await userEvent.setup().press(screen.getByText("Submit"));
    expect(onFormSubmit).not.toHaveBeenCalled();
    expect(first.focus).toHaveBeenCalledTimes(1);
    expect(first.select.mock.calls).toEqual([[0, 0]]);
    expect(first.focus.mock.invocationCallOrder[0]).toBeLessThan(
      first.select.mock.invocationCallOrder[0],
    );
    expect(second.focus).not.toHaveBeenCalled();
    expect(second.select).not.toHaveBeenCalled();
  });

  it("selects the current single-line text on each failed submission and leaves multiline selection alone", async () => {
    const editor = observeEditor();
    function Inputs({ multiline, custom }: { multiline?: boolean; custom?: React.ReactElement }) {
      return (
        <Form>
          <Field.Root name="field" validate={() => "invalid"}>
            <Field.Control
              testID="editor"
              ref={editor.ref}
              defaultValue="old"
              multiline={multiline}
              render={custom}
            />
          </Field.Root>
          <Button type="submit">Submit</Button>
        </Form>
      );
    }
    const view = await render(<Inputs multiline={false} />);
    const user = userEvent.setup();
    const submit = () => user.press(screen.getByText("Submit"));
    await submit();
    await fireEvent(screen.getByTestId("editor"), "change", {
      nativeEvent: { text: "😀xyz", eventCount: 1 },
    });
    await submit();
    await view.rerender(<Inputs multiline />);
    await submit();
    await view.rerender(<Inputs custom={<TextInput multiline />} />);
    await submit();
    await view.rerender(
      <Inputs multiline custom={<TextInput multiline={false} value="display" />} />,
    );
    await submit();
    expect(editor.focus).toHaveBeenCalledTimes(5);
    expect(editor.select.mock.calls).toEqual([
      [0, 3],
      [0, 5],
      [0, 7],
    ]);
  });

  it.each(["number", "combobox", "otp"] as const)(
    "selects the displayed %s editor text when validation fails",
    async (kind) => {
      const editor = observeEditor();
      const field = {
        number: (
          <NumberField.Root locale="en-US" defaultValue={1234} format={{ useGrouping: true }}>
            <NumberField.Input ref={editor.ref} testID="input" />
          </NumberField.Root>
        ),
        combobox: (
          <Combobox.Root inputValue="Pacific Ocean">
            <Combobox.Input ref={editor.ref} testID="input" />
          </Combobox.Root>
        ),
        otp: (
          <OTPField.Root length={4} defaultValue="45">
            <OTPField.Input ref={editor.ref} testID="input" />
            <OTPField.Input />
            <OTPField.Input />
            <OTPField.Input />
          </OTPField.Root>
        ),
      }[kind];
      await render(
        <Form>
          <Field.Root name="field" validate={() => "invalid"}>
            {field}
          </Field.Root>
          <Button type="submit">Submit</Button>
        </Form>,
      );
      const text = { number: "1,234", combobox: "Pacific Ocean", otp: "4" }[kind];
      expect(screen.getByTestId("input")).toHaveDisplayValue(text);
      await userEvent.setup().press(screen.getByText("Submit"));
      expect(editor.focus).toHaveBeenCalledTimes(1);
      expect(editor.select.mock.calls).toEqual([[0, text.length]]);
    },
  );
});
