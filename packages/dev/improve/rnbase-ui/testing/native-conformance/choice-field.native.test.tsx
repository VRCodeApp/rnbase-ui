import * as React from "react";
import { render, screen, fireEvent, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { CheckboxGroup } from "@rnbase-ui/react/checkbox-group";
import { Field } from "@rnbase-ui/react/field";
import { Fieldset } from "@rnbase-ui/react/fieldset";
import { Form } from "@rnbase-ui/react/form";
import { PortalHost } from "@rnbase-ui/react/host";
import { Popover } from "@rnbase-ui/react/popover";
import { Switch } from "@rnbase-ui/react/switch";
import { deliverPressEvent } from "#overlay-fixture";

function submitButton(name = "Submit") {
  return screen.getByRole("button", { name });
}

describe("Hosted native choices", () => {
  it.each(["Field.Root", "Field.Item", "Fieldset.Root"] as const)(
    "applies changes to %s disabled state across a popup destination",
    async (scope) => {
      const destination = React.createRef<React.ComponentRef<typeof PortalHost>>();
      const checkbox = React.createRef<React.ComponentRef<typeof Checkbox.Root>>();
      const changed = jest.fn();
      const host = await render(<PortalHost ref={destination} />);
      const choice = (
        <Popover.Root defaultOpen modal={false}>
          <Popover.Portal container={destination}>
            <Checkbox.Root testID="choice" ref={checkbox} onCheckedChange={changed} />
          </Popover.Portal>
        </Popover.Root>
      );
      function tree(disabled: boolean) {
        if (scope === "Fieldset.Root")
          return <Fieldset.Root disabled={disabled}>{choice}</Fieldset.Root>;
        if (scope === "Field.Item") {
          return (
            <Field.Root>
              <Field.Item disabled={disabled}>{choice}</Field.Item>
            </Field.Root>
          );
        }
        return <Field.Root disabled={disabled}>{choice}</Field.Root>;
      }
      const source = await render(tree(true));
      const control = host.getByTestId("choice");
      const firstHost = checkbox.current;
      expect(firstHost).not.toBeNull();
      expect(control).toBeDisabled();
      await fireEvent.press(control);
      expect(changed).not.toHaveBeenCalled();
      await source.rerender(tree(false));
      expect(checkbox.current).toBe(firstHost);
      expect(control).toBeEnabled();
      await deliverPressEvent(control, "Click", {});
      expect(control).toBeChecked();
      expect(changed).toHaveBeenCalledTimes(1);
    },
  );
});

function choiceCases(
  Control: typeof Checkbox.Root | typeof Switch.Root,
  role: "checkbox" | "switch",
) {
  return {
    fieldName: async () => {
      const name = `field-${role}`;
      const submit = jest.fn();
      await render(
        <Form onFormSubmit={submit}>
          <Field.Root name={name}>
            <Control />
          </Field.Root>
          <Button type="submit">Submit</Button>
        </Form>,
      );
      const control = screen.getByRole(role);
      expect(control).not.toHaveProp("name");
      const user = userEvent.setup();
      await user.press(submitButton());
      expect(submit).toHaveBeenCalledTimes(1);
      expect(submit.mock.calls[0][0]).toEqual({ [name]: false });
      await user.press(control);
      await user.press(submitButton());
      expect(submit.mock.calls[1][0]).toEqual({ [name]: true });
    },
    booleanRegistration: async () => {
      const reference = jest.fn();
      const custom = jest.fn();
      await render(
        <>
          <Form onFormSubmit={reference}>
            <Checkbox.Root name="native" testID="reference" />
            <Button type="submit">Reference</Button>
          </Form>
          <Form onFormSubmit={custom}>
            <Field.Root name="custom">
              <Control testID="custom" />
            </Field.Root>
            <Button type="submit">Custom</Button>
          </Form>
        </>,
      );
      const user = userEvent.setup();
      await user.press(submitButton("Reference"));
      await user.press(submitButton("Custom"));
      expect(reference.mock.calls[0][0]).toEqual({ native: false });
      expect(custom.mock.calls[0][0]).toEqual({ custom: false });
      await user.press(screen.getByTestId("reference"));
      await user.press(screen.getByTestId("custom"));
      await user.press(submitButton("Reference"));
      await user.press(submitButton("Custom"));
      expect(reference.mock.calls[1][0]).toEqual({ native: true });
      expect(custom.mock.calls[1][0]).toEqual({ custom: true });
    },
    explicitName: async () => {
      const submit = jest.fn();
      const name = `${role}-name`;
      await render(
        <Form onFormSubmit={submit}>
          <Control name={name} />
          <Button type="submit">Submit</Button>
        </Form>,
      );
      const control = screen.getByRole(role);
      expect(control).not.toHaveProp("name");
      await userEvent.setup().press(submitButton());
      expect(submit.mock.lastCall?.[0]).toEqual({ [name]: false });
    },
  };
}

describe("<Checkbox.Root />", () => {
  const Control = Checkbox.Root;
  const role = "checkbox" as const;
  const cases = choiceCases(Control, role);
  describe("Field", () => {
    it("should receive name prop from Field.Root", cases.fieldName);

    it("[data-touched]", async () => {
      await render(
        <Field.Root testID="field">
          <Checkbox.Root />
        </Field.Root>,
      );
      const checkbox = screen.getByRole("checkbox");
      expect(checkbox).not.toHaveProp("data-touched");
      await fireEvent(checkbox, "focus", { nativeEvent: {} });
      expect(screen.getByTestId("field")).toHaveProp("data-focused", "");
      expect(checkbox).not.toHaveProp("data-touched");
      await fireEvent(checkbox, "blur", { nativeEvent: {} });
      expect(checkbox).toHaveProp("data-touched", "");
      expect(screen.getByTestId("field")).not.toHaveProp("data-focused");
    });
    it("[data-valid]", async () => {
      await render(
        <Field.Root validationMode="onBlur">
          <Checkbox.Root required />
        </Field.Root>,
      );
      const checkbox = screen.getByRole("checkbox");
      expect(checkbox).not.toHaveProp("data-valid");
      expect(checkbox).not.toHaveProp("data-invalid");
      await userEvent.setup().press(checkbox);
      await fireEvent(checkbox, "focus", { nativeEvent: {} });
      await fireEvent(checkbox, "blur", { nativeEvent: {} });
      expect(checkbox).toHaveProp("data-valid", "");
      expect(checkbox).not.toHaveProp("data-invalid");
    });
    it("prop: validationMode=onBlur", async () => {
      const validate = jest.fn((value) => (value ? "error" : null));
      await render(
        <Field.Root validationMode="onBlur" validate={validate}>
          <Checkbox.Root />
          <Field.Error testID="error" />
        </Field.Root>,
      );
      const checkbox = screen.getByRole("checkbox");
      expect(checkbox).not.toHaveProp("aria-invalid");
      await userEvent.setup().press(checkbox);
      expect(checkbox).not.toHaveProp("aria-invalid");
      await fireEvent(checkbox, "blur", { nativeEvent: {} });
      expect(validate.mock.lastCall?.[0]).toBe(true);
      expect(checkbox).toHaveProp("aria-invalid", true);
      expect(screen.getByText("error")).toBeOnTheScreen();
    });
  });
  describe("Form", () => {
    it("matches native checkbox form submission behavior", cases.booleanRegistration);
  });
  it("should set the name attribute only on the input", cases.explicitName);
});

describe("<Switch.Root />", () => {
  const Control = Switch.Root;
  const role = "switch" as const;
  const cases = choiceCases(Control, role);
  describe("Field", () => {
    it("should receive name prop from Field.Root", cases.fieldName);
  });
  describe("Form", () => {
    it("matches native checkbox form submission behavior", cases.booleanRegistration);
  });
  it("should set the name attribute only on the input", cases.explicitName);

  it("should not set the value attribute by default", async () => {
    const submit = jest.fn();
    await render(
      <Form onFormSubmit={submit}>
        <Switch.Root name="test-switch" />
        <Button type="submit">Submit</Button>
      </Form>,
    );
    expect(screen.getByRole("switch")).not.toHaveProp("value");
    await userEvent.setup().press(submitButton());
    expect(submit.mock.lastCall?.[0]).toEqual({ "test-switch": false });
  });
  it("should set the value attribute only on the input", async () => {
    const submit = jest.fn();
    await render(
      <Form onFormSubmit={submit}>
        <Switch.Root name="test-switch" value="1" />
        <Button type="submit">Submit</Button>
      </Form>,
    );
    const control = screen.getByRole("switch");
    expect(control).not.toHaveProp("value");
    const user = userEvent.setup();
    await user.press(control);
    await user.press(submitButton());
    expect(submit.mock.lastCall?.[0]).toEqual({ "test-switch": true });
  });
  describe("prop: required", () => {
    it("should have the `aria-required` attribute", async () => {
      await render(<Switch.Root required />);
      expect(screen.getByRole("switch")).toHaveProp("data-required", "");
      expect(screen.getByRole("switch")).toHaveProp("aria-required", true);
    });
    it("should not have the aria attribute when `required` is not set", async () => {
      await render(<Switch.Root />);
      expect(screen.getByRole("switch")).not.toHaveProp("aria-required");
    });
  });
});

describe("<Checkbox.Root />", () => {
  describe("Form", () => {
    async function verifyValues(uncheckedValue: string, value?: string) {
      const submit = jest.fn();
      await render(
        <Form onFormSubmit={submit}>
          <Field.Root name="test-checkbox">
            <Checkbox.Root value={value} uncheckedValue={uncheckedValue} />
          </Field.Root>
          <Button type="submit">Submit</Button>
        </Form>,
      );
      const user = userEvent.setup();
      const checkbox = screen.getByRole("checkbox");
      expect(checkbox).not.toHaveProp("uncheckedValue");
      await user.press(submitButton());
      expect(submit.mock.calls[0][0]).toEqual({ "test-checkbox": false });
      await user.press(checkbox);
      await user.press(submitButton());
      expect(submit.mock.calls[1][0]).toEqual({ "test-checkbox": true });
      await user.press(checkbox);
      await user.press(submitButton());
      expect(submit.mock.calls[2][0]).toEqual({ "test-checkbox": false });
      expect(submit).toHaveBeenCalledTimes(3);
    }

    it("should submit uncheckedValue when checkbox is unchecked and uncheckedValue is specified", async () => {
      await verifyValues("off");
    });

    it("does not submit uncheckedValue when disabled", async () => {
      const submit = jest.fn();
      await render(
        <Form onFormSubmit={submit}>
          <Checkbox.Root name="test-checkbox" uncheckedValue="off" disabled />
          <Button type="submit">Submit</Button>
        </Form>,
      );
      await userEvent.setup().press(submitButton());
      expect(submit).toHaveBeenCalledTimes(1);
      expect(submit.mock.lastCall?.[0]).not.toHaveProperty("test-checkbox");
    });

    it("should submit custom uncheckedValue when checkbox is unchecked", async () => {
      await verifyValues("false", "true");
    });
  });
});

describe("<CheckboxGroup />", () => {
  it("keeps a required checkbox in its source group when a different Form hosts the popup", async () => {
    const destination = React.createRef<React.ComponentRef<typeof PortalHost>>();
    const checkbox = React.createRef<React.ComponentRef<typeof Checkbox.Root>>();
    const sourceSubmit = jest.fn();
    const destinationSubmit = jest.fn();
    const groupChange = jest.fn();
    const host = await render(
      <Form onFormSubmit={destinationSubmit}>
        <PortalHost ref={destination} />
        <Button type="submit" testID="destination-submit">
          Submit destination
        </Button>
      </Form>,
    );
    const source = await render(
      <Form onFormSubmit={sourceSubmit}>
        <Field.Root name="choices">
          <CheckboxGroup defaultValue={[]} onValueChange={groupChange}>
            <Popover.Root defaultOpen modal={false}>
              <Popover.Portal container={destination}>
                <Checkbox.Root value="portaled" required ref={checkbox} testID="portaled" />
              </Popover.Portal>
            </Popover.Root>
          </CheckboxGroup>
        </Field.Root>
        <Button type="submit" testID="source-submit">
          Submit source
        </Button>
      </Form>,
    );
    const control = host.getByTestId("portaled");
    expect(source.queryByTestId("portaled")).toBeNull();
    const focus = jest.spyOn(checkbox.current!, "focus");
    await deliverPressEvent(host.getByTestId("destination-submit"), "Click", {});
    expect(destinationSubmit.mock.calls.map(([values]) => values)).toEqual([{}]);
    const submit = source.getByTestId("source-submit");
    await fireEvent.press(submit);
    expect(sourceSubmit).not.toHaveBeenCalled();
    expect(focus).toHaveBeenCalledTimes(1);
    await deliverPressEvent(control, "Click", {});
    expect(control).toBeChecked();
    expect(groupChange.mock.calls.map(([values]) => values)).toEqual([["portaled"]]);
    await fireEvent.press(submit);
    expect(sourceSubmit.mock.calls.map(([values]) => values)).toEqual([{ choices: ["portaled"] }]);
    await deliverPressEvent(control, "Click", {});
    expect(control).not.toBeChecked();
    expect(groupChange.mock.calls.map(([values]) => values)).toEqual([["portaled"], []]);
    await fireEvent.press(submit);
    expect(sourceSubmit).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledTimes(2);
  });

  describe("Field", () => {
    it("clears custom validity from disabled registered inputs when the group becomes valid", async () => {
      const validate = jest.fn((value: unknown) =>
        (value as string[]).length < 2 ? "pick two" : null,
      );
      function Example() {
        const [disabled, setDisabled] = React.useState(false);
        const [value, setValue] = React.useState<string[]>([]);
        return (
          <Field.Root name="protocols" validationMode="onChange" validate={validate}>
            <CheckboxGroup value={value} onValueChange={setValue}>
              <Field.Item>
                <Checkbox.Root value="http" testID="cb-http" disabled={disabled} />
              </Field.Item>
              <Field.Item>
                <Checkbox.Root value="https" testID="cb-https" />
              </Field.Item>
            </CheckboxGroup>
            <Field.Error />
            <Button onClick={() => setDisabled(true)}>disable</Button>
          </Field.Root>
        );
      }
      await render(<Example />);
      const user = userEvent.setup();
      const http = screen.getByTestId("cb-http");
      await user.press(http);
      expect(validate.mock.lastCall?.[0]).toEqual(["http"]);
      expect(http).toHaveProp("data-invalid", "");
      expect(screen.getByText("pick two")).toBeOnTheScreen();
      await user.press(screen.getByRole("button", { name: "disable" }));
      expect(http).toBeDisabled();
      await user.press(screen.getByTestId("cb-https"));
      expect(validate.mock.lastCall?.[0]).toEqual(["http", "https"]);
      expect(http).not.toHaveProp("data-invalid");
      expect(screen.queryByText("pick two")).toBeNull();
    });
  });
});
