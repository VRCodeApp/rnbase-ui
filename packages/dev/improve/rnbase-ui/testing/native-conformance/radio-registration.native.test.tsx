import * as React from "react";
import { Pressable } from "react-native";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { Radio } from "@rnbase-ui/react/radio";
import { RadioGroup } from "@rnbase-ui/react/radio-group";

async function expectSubmission(submit: jest.Mock, name: string, values: string[]) {
  for (const [index, value] of values.entries()) {
    await fireEvent.press(screen.getByTestId(`radio-${value}`));
    await fireEvent.press(screen.getByRole("button", { name: "Submit" }));
    expect(submit).toHaveBeenCalledTimes(index + 1);
    expect(submit.mock.lastCall?.[0]).toEqual({ [name]: value });
    expect(screen.getByTestId(`radio-${value}`)).toBeChecked();
    expect(screen.getByTestId(`radio-${value}`)).not.toHaveProp("name");
  }
}

async function checkLabelActivation({
  implicit,
  inField,
  describeItems = false,
}: {
  implicit: boolean;
  inField: boolean;
  describeItems?: boolean;
}) {
  const onValueChange = jest.fn((value: string) => value);
  const options = [
    { key: "apple", label: "Apple" },
    { key: "banana", label: "Banana" },
  ];
  const choices = (
    <RadioGroup onValueChange={onValueChange}>
      {options.map(({ key, label }) => {
        const radio = (
          <Radio.Root
            value={key}
            testID={key}
            id={implicit || inField ? undefined : `radio-${key}`}
          />
        );
        return (
          <Field.Item key={key}>
            {!implicit && radio}
            <Field.Label testID={`label-${key}`}>
              {implicit && radio}
              {label}
            </Field.Label>
            {describeItems && (
              <Field.Description
                testID={`description-${key}`}
              >{`${label} details`}</Field.Description>
            )}
          </Field.Item>
        );
      })}
    </RadioGroup>
  );
  await render(inField ? <Field.Root name="options">{choices}</Field.Root> : choices);
  expect(screen.getAllByRole("radio")).toHaveLength(2);
  for (const { key, label } of options) {
    const node = screen.getByTestId(key);
    expect(node.props.nativeID).toEqual(expect.any(String));
    expect(node).toHaveAccessibleName(label);
    expect(node).toHaveProp("accessibilityLabelledBy", [
      screen.getByTestId(`label-${key}`).props.nativeID,
    ]);
    if (describeItems) {
      const description = screen.getByTestId(`description-${key}`);
      expect(node).toHaveProp("aria-describedby", description.props.nativeID);
      expect(node).toHaveProp("accessibilityHint", `${label} details`);
    }
  }
  const order = inField ? [implicit ? "apple" : "banana"] : ["apple", "banana"];
  for (const [index, option] of order.entries()) {
    await fireEvent.press(screen.getByTestId(`label-${option}`));
    expect(onValueChange).toHaveBeenCalledTimes(index + 1);
    expect(onValueChange.mock.results.at(-1)?.value).toBe(option);
    expect(screen.getByTestId(option)).toBeChecked();
  }
}

describe("<RadioGroup />", () => {
  describe("prop: onValueChange", () => {
    it("does not change state when canceled via a hidden input click", async () => {
      const change = jest.fn((_value, details: RadioGroup.ChangeEventDetails) => details.cancel());
      await render(
        <Field.Root>
          <RadioGroup testID="group" onValueChange={change}>
            <Radio.Root value="a" testID="item" />
          </RadioGroup>
        </Field.Root>,
      );
      const item = screen.getByTestId("item");
      await fireEvent(item, "accessibilityTap");
      expect(change).toHaveBeenCalledTimes(1);
      expect(change).toHaveBeenCalledWith(
        "a",
        expect.objectContaining({ event: { actionName: "activate" }, isCanceled: true }),
      );
      expect(item).not.toBeChecked();
      const group = screen.getByTestId("group");
      for (const flag of ["data-touched", "data-dirty", "data-filled"]) {
        expect(group).not.toHaveProp(flag);
      }
    });
  });

  describe("prop: disabled", () => {
    it("should have the `aria-disabled` attribute", async () => {
      const onValueChange = jest.fn();
      await render(
        <RadioGroup disabled testID="group" onValueChange={onValueChange}>
          <Radio.Root value="a" />
        </RadioGroup>,
      );
      const group = screen.getByTestId("group");
      const radio = screen.getByRole("radio");
      expect(group).toBeDisabled();
      expect(radio).toHaveProp("accessibilityState", expect.objectContaining({ disabled: true }));
      expect(radio).toHaveProp("data-disabled", "");
      await userEvent.setup().press(radio);
      expect(onValueChange).not.toHaveBeenCalled();
      expect(radio).not.toBeChecked();
    });

    it("is not a tab stop when the whole group is disabled", async () => {
      await render(
        <>
          <Button>Before</Button>
          <RadioGroup disabled>
            <Radio.Root value="a" testID="a" />
            <Radio.Root value="b" testID="b" />
          </RadioGroup>
          <Button>After</Button>
        </>,
      );
      expect(screen.getByRole("button", { name: "Before" }).props.focusable).not.toBe(false);
      expect(screen.getByRole("button", { name: "After" }).props.focusable).not.toBe(false);
      for (const id of ["a", "b"]) {
        expect(screen.getByTestId(id)).toBeDisabled();
        expect(screen.getByTestId(id)).toHaveProp("focusable", false);
      }
    });

    it("lets a tabIndex prop override the disabled group tab index", async () => {
      await render(
        <RadioGroup disabled>
          <Radio.Root value="a" tabIndex={0} testID="a" />
        </RadioGroup>,
      );
      expect(screen.getByTestId("a")).toBeDisabled();
      expect(screen.getByTestId("a")).toHaveProp("focusable", true);
    });
  });

  describe("prop: readOnly", () => {
    it("should have the `aria-readonly` attribute", async () => {
      await render(
        <RadioGroup testID="group" readOnly>
          <Radio.Root value="a" />
        </RadioGroup>,
      );
      expect(screen.getByTestId("group")).toHaveProp("data-readonly", "");
      const radio = screen.getByRole("radio");
      expect(radio).toHaveProp("data-readonly", "");
      await userEvent.setup().press(radio);
      expect(radio).not.toBeChecked();
    });

    it("should not have the aria attribute when `readOnly` is not set", async () => {
      await render(
        <RadioGroup testID="group">
          <Radio.Root value="a" />
        </RadioGroup>,
      );
      expect(screen.getByTestId("group")).not.toHaveProp("data-readonly");
      const radio = screen.getByRole("radio");
      expect(radio).not.toHaveProp("data-readonly");
      await userEvent.setup().press(radio);
      expect(radio).toBeChecked();
    });
  });

  it("should update its state if the underlying input is toggled", async () => {
    const change = jest.fn();
    const groupInput = React.createRef<React.ComponentRef<typeof Radio.Root>>();
    const radioInput = React.createRef<React.ComponentRef<typeof Radio.Root>>();
    await render(
      <RadioGroup testID="root" inputRef={groupInput} onValueChange={change}>
        <Radio.Root value="" testID="item" inputRef={radioInput} />
      </RadioGroup>,
    );
    expect(groupInput.current).not.toBeNull();
    expect(groupInput.current).toBe(radioInput.current);
    const item = screen.getByTestId("item");
    expect(item).not.toBeChecked();
    await fireEvent(item, "accessibilityTap");
    expect(item).toBeChecked();
    expect(change).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledWith(
      "",
      expect.objectContaining({ event: { actionName: "activate" } }),
    );
  });

  it("should set the name attribute on each radio input", async () => {
    const onFormSubmit = jest.fn();
    await render(
      <Form onFormSubmit={onFormSubmit}>
        <RadioGroup name="radio-group">
          <Radio.Root value="a" testID="radio-a" />
          <Radio.Root value="b" testID="radio-b" />
        </RadioGroup>
        <Button type="submit">Submit</Button>
      </Form>,
    );
    await expectSubmission(onFormSubmit, "radio-group", ["a", "b"]);
  });

  describe("with native <label>", () => {
    it("associates implicitly", () => checkLabelActivation({ implicit: true, inField: false }));
    it("associates explicitly", () => checkLabelActivation({ implicit: false, inField: false }));
  });

  describe("Field", () => {
    it("passes the `name` prop to the radio input", async () => {
      const onFormSubmit = jest.fn();
      await render(
        <Form onFormSubmit={onFormSubmit}>
          <Field.Root name="test">
            <RadioGroup name="group">
              <Field.Item>
                <Radio.Root value="a" testID="radio-a" />
              </Field.Item>
            </RadioGroup>
          </Field.Root>
          <Button type="submit">Submit</Button>
        </Form>,
      );
      await expectSubmission(onFormSubmit, "test", ["a"]);
    });

    describe("Field.Root", () => {
      it("should receive name prop from Field.Root", async () => {
        const onFormSubmit = jest.fn();
        await render(
          <Form onFormSubmit={onFormSubmit}>
            <Field.Root name="field-radio">
              <RadioGroup value="a">
                <Field.Item>
                  <Radio.Root value="a" testID="radio-a" />
                </Field.Item>
              </RadioGroup>
            </Field.Root>
            <Button type="submit">Submit</Button>
          </Form>,
        );
        expect(screen.getByTestId("radio-a")).toBeChecked();
        await expectSubmission(onFormSubmit, "field-radio", ["a"]);
      });
    });

    describe("Field.Label", () => {
      it("associates implicitly", () => checkLabelActivation({ implicit: true, inField: true }));
      it("associates explicitly", () =>
        checkLabelActivation({ implicit: false, inField: true, describeItems: true }));
    });

    describe("Field.Description", () => {
      it("links the group and individual radios", async () => {
        await render(
          <Field.Root name="apple">
            <RadioGroup testID="group" defaultValue={[]} aria-describedby="external-description">
              <Field.Description testID="group-description">Group description</Field.Description>
              <Field.Item>
                <Field.Label>
                  <Radio.Root value="fuji-apple" aria-describedby="radio-description" />
                  Fuji
                </Field.Label>
              </Field.Item>
            </RadioGroup>
          </Field.Root>,
        );
        const id = screen.getByTestId("group-description").props.nativeID;
        expect(id).toEqual(expect.any(String));
        const group = screen.getByTestId("group");
        const radio = screen.getByRole("radio");
        expect(group).toHaveProp("aria-describedby", `external-description ${id}`);
        expect(group).toHaveProp("accessibilityHint", "Group description");
        expect(radio).toHaveProp("aria-describedby", `radio-description ${id}`);
        expect(radio).toHaveProp("accessibilityHint", "Group description");
      });
    });
  });
});

describe("<Radio.Root />", () => {
  it("associates `id` with the native button when `nativeButton=true`", async () => {
    await render(
      <RadioGroup defaultValue="b">
        <Field.Item>
          <Field.Label testID="label">A</Field.Label>
          <Radio.Root value="a" id="myRadio" nativeButton render={<Pressable />} testID="a" />
        </Field.Item>
        <Radio.Root value="b" testID="b" />
      </RadioGroup>,
    );
    const label = screen.getByTestId("label");
    const radio = screen.getByTestId("a");
    expect(radio).toHaveProp("nativeID", "myRadio");
    expect(radio).toHaveProp("accessibilityLabelledBy", [label.props.nativeID]);
    expect(radio).not.toBeChecked();
    await fireEvent.press(label);
    expect(radio).toBeChecked();
    expect(screen.getByTestId("b")).not.toBeChecked();
  });

  it("sets `aria-labelledby` from a sibling label associated with the hidden input", async () => {
    await render(
      <RadioGroup testID="group">
        <Field.Item>
          <Field.Label testID="label">Label</Field.Label>
          <Radio.Root value="a" id="radio-input" />
        </Field.Item>
      </RadioGroup>,
    );
    const label = screen.getByTestId("label");
    expect(label.props.nativeID).toEqual(expect.any(String));
    const radio = screen.getByRole("radio");
    expect(radio).toHaveProp("nativeID", "radio-input");
    expect(radio).toHaveProp("accessibilityLabelledBy", [label.props.nativeID]);
    expect(radio).toHaveAccessibleName("Label");
  });

  it("updates fallback `aria-labelledby` when the hidden input id changes", async () => {
    const change = jest.fn();
    function Example() {
      const [next, setNext] = React.useState(false);
      return (
        <>
          <RadioGroup testID="group" onValueChange={change}>
            <Field.Item>
              <Field.Label key={String(next)} testID="label">
                {next ? "Label B" : "Label A"}
              </Field.Label>
              <Radio.Root value="a" id={next ? "radio-input-b" : "radio-input-a"} />
            </Field.Item>
          </RadioGroup>
          <Button onClick={() => setNext(true)}>Toggle</Button>
        </>
      );
    }
    await render(<Example />);
    const radio = screen.getByRole("radio");
    const firstLabelId = screen.getByTestId("label").props.nativeID;
    expect(radio).toHaveProp("accessibilityLabelledBy", [firstLabelId]);
    expect(radio).toHaveAccessibleName("Label A");
    await fireEvent.press(screen.getByRole("button", { name: "Toggle" }));
    const label = screen.getByTestId("label");
    expect(label.props.nativeID).toEqual(expect.any(String));
    expect(label.props.nativeID).not.toBe(firstLabelId);
    expect(radio).toHaveProp("nativeID", "radio-input-b");
    expect(radio).toHaveProp("accessibilityLabelledBy", [label.props.nativeID]);
    expect(radio).toHaveAccessibleName("Label B");
    await fireEvent.press(label);
    expect(change).toHaveBeenCalledTimes(1);
    expect(radio).toBeChecked();
  });

  describe("prop: onClick", () => {
    async function performPress(nativeButton: boolean, stop: boolean) {
      const parent = jest.fn();
      const stopped = jest.fn();
      const click = jest.fn((event: Parameters<NonNullable<Radio.Root.Props["onClick"]>>[0]) => {
        if (stop) event.stopPropagation();
      });
      await render(
        <RadioGroup testID="group">
          <Pressable onPress={parent}>
            <Radio.Root
              value="a"
              testID="radio"
              nativeButton={nativeButton}
              render={nativeButton ? <Pressable /> : undefined}
              onClick={click}
            />
          </Pressable>
        </RadioGroup>,
      );
      const radio = screen.getByTestId("radio");
      await fireEvent.press(radio, { stopPropagation: stopped });
      expect(click).toHaveBeenCalledTimes(1);
      expect(stopped).toHaveBeenCalledTimes(stop ? 1 : 0);
      expect(radio).toBeChecked();
      // Native Pressability gives the gesture to the innermost press responder.
      expect(parent).not.toHaveBeenCalled();
    }

    it.each([false, true])(
      "propagates a single click event to ancestors per user click (nativeButton=%s)",
      (nativeButton) => performPress(nativeButton, false),
    );
    it.each([false, true])(
      "does not propagate to ancestors when stopPropagation() is called (nativeButton=%s)",
      (nativeButton) => performPress(nativeButton, true),
    );
  });

  describe("prop: disabled", () => {
    it("uses aria-disabled instead of HTML disabled", async () => {
      const change = jest.fn();
      await render(
        <RadioGroup testID="group" onValueChange={change}>
          <Radio.Root value="a" disabled testID="radio" />
        </RadioGroup>,
      );
      const radio = screen.getByTestId("radio");
      expect(radio).toHaveProp("accessibilityState", expect.objectContaining({ disabled: true }));
      await userEvent.setup().press(radio);
      expect(change).not.toHaveBeenCalled();
      expect(radio).not.toBeChecked();
    });
  });
});
