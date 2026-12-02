import * as React from "react";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { Field } from "@rnbase-ui/react/field";
import { Fieldset } from "@rnbase-ui/react/fieldset";
import { Form } from "@rnbase-ui/react/form";

describe("<Form />", () => {
  it("renders multiple validation errors as native list items", async () => {
    await render(
      <Form>
        <Field.Root name="password" validate={() => ["Use more characters", "Add a number"]}>
          <Field.Control />
          <Field.Error />
        </Field.Root>
        <Button type="submit">Submit</Button>
      </Form>,
    );
    await userEvent.setup().press(screen.getByRole("button", { name: "Submit" }));

    const lengthError = screen.getByText("Use more characters");
    const numberError = screen.getByText("Add a number");
    expect(lengthError.type).toBe("Text");
    expect(numberError.type).toBe("Text");
    expect(lengthError.parent).toHaveProp("role", "listitem");
    expect(numberError.parent).toHaveProp("role", "listitem");
    expect(lengthError.parent?.parent).toHaveProp("role", "list");
  });

  it("unmounted fields should be removed from the form", async () => {
    const submit = jest.fn<unknown, [Parameters<NonNullable<Form.Props["onSubmit"]>>[0]]>((event) =>
      event.preventDefault(),
    );
    function App() {
      const [checked, setChecked] = React.useState(true);
      return (
        <Form onSubmit={submit}>
          <Field.Root name="name">
            <Field.Control defaultValue="Alice" />
          </Field.Root>
          <Checkbox.Root checked={checked} onCheckedChange={setChecked}>
            Include email
          </Checkbox.Root>
          {checked && (
            <Field.Root name="email">
              <Field.Control defaultValue="" required testID="email" />
            </Field.Root>
          )}
          <Button type="submit">Submit</Button>
        </Form>
      );
    }
    await render(<App />);
    const user = userEvent.setup();
    const submitButton = screen.getByRole("button", { name: "Submit" });
    await user.press(submitButton);
    expect(submit).not.toHaveBeenCalled();
    expect(screen.getByTestId("email")).toHaveProp("aria-invalid", true);

    await user.press(screen.getByRole("checkbox", { name: "Include email" }));
    await user.press(submitButton);
    expect(submit).toHaveBeenCalledTimes(1);
  }, 15_000);

  it("excludes disabled fieldset fields from validation and onFormSubmit values", async () => {
    const submit = jest.fn();
    await render(
      <Form onFormSubmit={submit}>
        <Fieldset.Root disabled>
          <Field.Root name="disabled">
            <Field.Control required testID="disabled" />
          </Field.Root>
        </Fieldset.Root>
        <Field.Root name="enabled">
          <Field.Control defaultValue="sent" />
        </Field.Root>
        <Button type="submit">Submit</Button>
      </Form>,
    );
    await userEvent.setup().press(screen.getByRole("button", { name: "Submit" }));
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.lastCall?.[0]).toEqual({ enabled: "sent" });
    expect(screen.getByTestId("disabled")).not.toHaveProp("aria-invalid");
  });
});
