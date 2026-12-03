import * as React from "react";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { deliverPressEvent } from "#overlay-fixture";
import { Button } from "@rnbase-ui/react/button";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { Field } from "@rnbase-ui/react/field";
import { Fieldset } from "@rnbase-ui/react/fieldset";
import { Form } from "@rnbase-ui/react/form";
import { PortalHost } from "@rnbase-ui/react/host";
import { Popover } from "@rnbase-ui/react/popover";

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

  it("keeps the registration-order focus fallback stable across disconnected trees", async () => {
    const firstContainer = React.createRef<React.ComponentRef<typeof PortalHost>>();
    const secondContainer = React.createRef<React.ComponentRef<typeof PortalHost>>();
    const destinationSubmit = jest.fn();
    const firstRoot = await render(
      <Form onFormSubmit={destinationSubmit}>
        <PortalHost ref={firstContainer} />
        <Button type="submit" testID="destination-submit">
          Submit destination
        </Button>
      </Form>,
    );
    const secondRoot = await render(<PortalHost ref={secondContainer} />);
    const a = React.createRef<React.ComponentRef<typeof Checkbox.Root>>();
    const b = React.createRef<React.ComponentRef<typeof Checkbox.Root>>();
    const onFormSubmit = jest.fn();
    function fields(includeSecond: boolean) {
      return (
        <Form onFormSubmit={onFormSubmit}>
          <Popover.Root defaultOpen>
            <Popover.Portal container={firstContainer}>
              <Field.Root name="a">
                <Checkbox.Root ref={a} required testID="a" />
              </Field.Root>
            </Popover.Portal>
          </Popover.Root>
          {includeSecond && (
            <Popover.Root defaultOpen>
              <Popover.Portal container={secondContainer}>
                <Field.Root name="b">
                  <Checkbox.Root ref={b} required testID="b" />
                </Field.Root>
              </Popover.Portal>
            </Popover.Root>
          )}
          <Button type="submit">Submit</Button>
        </Form>
      );
    }
    // Separate renderer roots commit independently. Establish A as the first registration.
    const form = await render(fields(false));
    expect(a.current).not.toBeNull();
    await form.rerender(fields(true));
    const checkboxA = firstRoot.getByTestId("a");
    const checkboxB = secondRoot.getByTestId("b");
    expect(firstRoot.queryByTestId("b")).toBeNull();
    expect(secondRoot.queryByTestId("a")).toBeNull();
    await deliverPressEvent(firstRoot.getByTestId("destination-submit"), "Click", {});
    expect(destinationSubmit.mock.lastCall?.[0]).toEqual({});
    const focusA = jest.fn();
    const focusB = jest.fn();
    a.current!.focus = focusA;
    b.current!.focus = focusB;
    const submit = form.getByText("Submit");
    await fireEvent.press(submit);
    expect(onFormSubmit).not.toHaveBeenCalled();
    expect(focusA).toHaveBeenCalledTimes(1);
    expect(focusB).not.toHaveBeenCalled();
    await deliverPressEvent(checkboxA, "Click", {});
    expect(checkboxA).toBeChecked();
    await deliverPressEvent(checkboxA, "Click", {});
    expect(checkboxA).not.toBeChecked();
    focusA.mockClear();
    await fireEvent.press(submit);
    expect(focusA).toHaveBeenCalledTimes(1);
    expect(focusB).not.toHaveBeenCalled();

    await deliverPressEvent(checkboxA, "Click", {});
    expect(checkboxA).toBeChecked();
    await fireEvent.press(submit);
    expect(focusB).toHaveBeenCalledTimes(1);
    expect(onFormSubmit).not.toHaveBeenCalled();
    await deliverPressEvent(checkboxB, "Click", {});
    await fireEvent.press(submit);
    expect(onFormSubmit).toHaveBeenCalledTimes(1);
    expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ a: true, b: true });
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
