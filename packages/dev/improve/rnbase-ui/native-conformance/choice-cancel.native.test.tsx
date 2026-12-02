import * as React from "react";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { Switch } from "@rnbase-ui/react/switch";

async function expectCanceledPress(role: "checkbox" | "switch") {
  const Control = role === "checkbox" ? Checkbox.Root : Switch.Root;
  const change = jest.fn((_checked, details: Checkbox.Root.ChangeEventDetails) => details.cancel());
  const submit = jest.fn();
  await render(
    <Form onFormSubmit={submit}>
      <Field.Root name="choice">
        <Control onCheckedChange={change} />
      </Field.Root>
      <Button type="submit">Submit</Button>
    </Form>,
  );
  const user = userEvent.setup();
  const control = screen.getByRole(role);
  await user.press(control);
  expect(change).toHaveBeenCalledTimes(1);
  expect(change).toHaveBeenCalledWith(
    true,
    expect.objectContaining({ reason: "none", isCanceled: true }),
  );
  expect(control).not.toBeChecked();
  expect(control).not.toHaveProp("data-dirty");
  expect(control).not.toHaveProp("data-filled");

  await user.press(screen.getByRole("button", { name: "Submit" }));
  expect(submit).toHaveBeenCalledTimes(1);
  expect(submit).toHaveBeenCalledWith({ choice: false }, expect.anything());
}

describe("<Checkbox.Root />", () => {
  describe("interactions", () => {
    it("does not update its state when onCheckedChange cancels the event", async () => {
      await expectCanceledPress("checkbox");
    });
  });
});

describe("<Switch.Root />", () => {
  describe("prop: onCheckedChange", () => {
    it("does not change state when canceled via a root click", async () => {
      await expectCanceledPress("switch");
    });
  });
});
