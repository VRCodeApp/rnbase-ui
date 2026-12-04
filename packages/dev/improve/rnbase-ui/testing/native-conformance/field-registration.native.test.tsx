import * as React from "react";
import { Text, View } from "react-native";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { CheckboxGroup } from "@rnbase-ui/react/checkbox-group";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";

describe("<Field.Control /> native edit registration", () => {
  it("submits the latest accepted edit from the active control", async () => {
    const onFormSubmit = jest.fn();
    await render(
      <Form onFormSubmit={onFormSubmit}>
        <Field.Root name="code">
          <Field.Control
            id="first"
            testID="first"
            defaultValue="a"
            onValueChange={(text, details) => {
              if (text.endsWith("x")) details.cancel();
            }}
          />
          <Field.Control id="second" testID="second" defaultValue="b" />
        </Field.Root>
        <Button type="submit">Submit</Button>
      </Form>,
    );

    const user = userEvent.setup();
    const first = screen.getByTestId("first");
    const submit = screen.getByText("Submit");
    await user.press(submit);
    expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ code: "b" });

    await user.type(first, "cx");
    expect(first).toHaveDisplayValue("ac");
    await user.press(submit);
    expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ code: "ac" });

    await user.type(first, "de");
    expect(first).toHaveDisplayValue("acde");
    await user.press(submit);
    expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ code: "acde" });
  });
});

function observeFocus() {
  const focus = jest.fn();
  const ref = (node: React.ComponentRef<typeof Field.Control> | null) => {
    if (node) Object.defineProperty(node, "focus", { configurable: true, value: focus });
  };
  return { focus, ref };
}

describe("<Field.Item />", () => {
  it("associates a Field.Item label with a parent checkbox", async () => {
    await render(
      <Field.Root>
        <CheckboxGroup allValues={["a", "b"]}>
          <Field.Item>
            <Field.Label testID="label">
              <Checkbox.Root parent testID="parent" />
              Toggle all
            </Field.Label>
          </Field.Item>
          <Checkbox.Root value="a" testID="a" />
          <Checkbox.Root value="b" testID="b" />
        </CheckboxGroup>
      </Field.Root>,
    );
    const label = screen.getByTestId("label");
    const parent = screen.getByTestId("parent");
    expect(parent.props.nativeID).toEqual(expect.any(String));
    expect(label.props.nativeID).toEqual(expect.any(String));
    expect(parent).toHaveProp("accessibilityLabelledBy", [label.props.nativeID]);
    expect(parent).toHaveAccessibleName("Toggle all");
    expect(parent).not.toBeChecked();
    await userEvent.setup().press(label);
    expect(parent).toBeChecked();
    expect(screen.getByTestId("a")).toBeChecked();
    expect(screen.getByTestId("b")).toBeChecked();
  });
});

describe("<Field.Label />", () => {
  it("should set htmlFor referencing the control automatically", async () => {
    const control = observeFocus();
    await render(
      <Field.Root testID="field">
        <Field.Control ref={control.ref} testID="control" />
        <Field.Label testID="label">Label</Field.Label>
      </Field.Root>,
    );
    const label = screen.getByTestId("label");
    const textbox = screen.getByTestId("control");
    expect(label.props.nativeID).toEqual(expect.any(String));
    expect(textbox.props.nativeID).toEqual(expect.any(String));
    expect(textbox).toHaveProp("accessibilityLabelledBy", [label.props.nativeID]);
    expect(textbox).toHaveAccessibleName("Label");
    await userEvent.setup().press(label);
    expect(control.focus).toHaveBeenCalledTimes(1);
  });

  it("when nativeLabel={false}, clicking focuses the associated control", async () => {
    const control = observeFocus();
    await render(
      <Field.Root>
        <Field.Control ref={control.ref} testID="control" />
        <Field.Label nativeLabel={false} render={<View />} testID="label">
          Label
        </Field.Label>
      </Field.Root>,
    );
    const label = screen.getByTestId("label");
    expect(label.props.htmlFor).toBeUndefined();
    expect(label.props.for).toBeUndefined();
    expect(screen.getByTestId("control")).toHaveProp("accessibilityLabelledBy", [
      label.props.nativeID,
    ]);
    expect(control.focus).not.toHaveBeenCalled();
    await userEvent.setup().press(label);
    expect(control.focus).toHaveBeenCalledTimes(1);
  });

  describe("control selection", () => {
    async function verifySelection(removed: "a" | "b") {
      const first = observeFocus();
      const second = observeFocus();
      function Fields({ omit }: { omit?: "a" | "b" }) {
        return (
          <Field.Root>
            {omit !== "a" && <Field.Control id="a" ref={first.ref} testID="a" />}
            {omit !== "b" && <Field.Control id="b" ref={second.ref} testID="b" />}
            <Field.Label testID="label">Label</Field.Label>
          </Field.Root>
        );
      }
      const { rerender } = await render(<Fields />);
      const label = screen.getByTestId("label");
      expect(screen.getByTestId("a")).toHaveProp("nativeID", "a");
      expect(screen.getByTestId("b")).toHaveProp("nativeID", "b");
      await fireEvent.press(label);
      expect(first.focus).toHaveBeenCalledTimes(1);
      expect(second.focus).not.toHaveBeenCalled();

      await rerender(<Fields omit={removed} />);
      expect(screen.queryByTestId(removed)).toBeNull();
      const remaining = removed === "a" ? "b" : "a";
      expect(screen.getByTestId(remaining)).toHaveProp("nativeID", remaining);
      expect(screen.getByTestId(remaining)).toHaveProp("accessibilityLabelledBy", [
        label.props.nativeID,
      ]);
      await fireEvent.press(label);
      expect(first.focus).toHaveBeenCalledTimes(removed === "a" ? 1 : 2);
      expect(second.focus).toHaveBeenCalledTimes(removed === "b" ? 0 : 1);
    }

    it("keeps the selected control id when another control unmounts", () => verifySelection("b"));

    it("falls over to the remaining control when the selected one unmounts", () =>
      verifySelection("a"));
  });

  describe("dev warnings", () => {
    it("does not warn by default", async () => {
      const error = jest.spyOn(console, "error").mockImplementation(() => {});
      await render(
        <Field.Root>
          <Field.Control testID="control" />
          <Field.Label>Label</Field.Label>
        </Field.Root>,
      );
      expect(screen.getByTestId("control")).toHaveAccessibleName("Label");
      expect(error).not.toHaveBeenCalled();
    });

    it("does not warn when the render function returns no element", async () => {
      const error = jest.spyOn(console, "error").mockImplementation(() => {});
      const EmptyLabel = React.forwardRef(function EmptyLabel() {
        return null;
      });
      await render(
        <Field.Root>
          <Field.Label render={<EmptyLabel />}>Label</Field.Label>
        </Field.Root>,
      );
      expect(screen.queryByText("Label")).toBeNull();
      expect(error).not.toHaveBeenCalled();
    });
  });

  describe("prop: render", () => {
    it("labels the control with the id prop when the render element id goes away", async () => {
      function Example({ override }: { override?: boolean }) {
        return (
          <Field.Root>
            <Field.Control testID="control" />
            <Field.Label id="fallback" render={override ? <Text id="temporary" /> : <Text />}>
              Label
            </Field.Label>
          </Field.Root>
        );
      }
      const { rerender } = await render(<Example override />);
      const control = screen.getByTestId("control");
      expect(control).toHaveProp("accessibilityLabelledBy", ["temporary"]);
      await rerender(<Example />);
      expect(screen.getByText("Label")).toHaveProp("nativeID", "fallback");
      expect(control).toHaveProp("accessibilityLabelledBy", ["fallback"]);
      expect(control).toHaveAccessibleName("Label");
    });
  });
});

describe("<Field.Validity />", () => {
  it.each([{ validationMode: "onBlur" }, { validationMode: "onSubmit" }] as const)(
    "surfaces valueMissing immediately after a stale custom error in $validationMode mode",
    async ({ validationMode }) => {
      const observe = jest.fn();
      const validate = jest.fn(() => "custom error");
      await render(
        <Form>
          <Field.Root validationMode={validationMode} validate={validate}>
            <Field.Control required testID="control" />
            <Field.Error match="valueMissing">Required</Field.Error>
            <Field.Validity>
              {(state) => {
                observe(state);
                return null;
              }}
            </Field.Validity>
          </Field.Root>
          <Button type="submit">submit</Button>
        </Form>,
      );
      const input = screen.getByTestId("control");
      const commit = () =>
        validationMode === "onBlur"
          ? fireEvent(input, "blur", { nativeEvent: {} })
          : fireEvent.press(screen.getByRole("button", { name: "submit" }));
      await fireEvent(input, "focus", { nativeEvent: {} });
      await fireEvent(input, "change", { nativeEvent: { text: "invalid", eventCount: 1 } });
      await commit();
      expect(observe).toHaveBeenLastCalledWith(
        expect.objectContaining({
          value: "invalid",
          validity: expect.objectContaining({ customError: true, valueMissing: false }),
        }),
      );
      expect(validate).toHaveBeenCalledTimes(1);

      await fireEvent(input, "focus", { nativeEvent: {} });
      await fireEvent(input, "change", { nativeEvent: { text: "", eventCount: 2 } });
      const current = expect.objectContaining({
        value: "",
        validity: expect.objectContaining({
          customError: validationMode === "onSubmit",
          valueMissing: true,
        }),
      });
      expect(observe).toHaveBeenLastCalledWith(current);
      expect(screen.getByText("Required")).toBeVisible();
      expect(validate).toHaveBeenCalledTimes(validationMode === "onBlur" ? 1 : 2);
      await commit();
      expect(observe).toHaveBeenLastCalledWith(current);
      expect(screen.getByText("Required")).toBeVisible();
    },
  );
});
