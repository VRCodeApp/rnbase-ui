import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { Toolbar } from "@rnbase-ui/react/toolbar";
import { getDefaultFormSubmitter } from "@rnbase-ui/utils/getDefaultFormSubmitter";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { deliverPressEvent } from "#overlay-fixture";

type ButtonHost = React.ComponentRef<typeof Button>;
type SubmitEvent = Parameters<NonNullable<Form.Props["onSubmit"]>>[0];

async function space(
  name: string,
  target: ButtonHost | null,
  phase: "keyDown" | "keyUp",
  repeat = false,
) {
  if (!target) throw new Error("Expected a mounted Button host");
  const event = {
    type: phase.toLowerCase(),
    key: " ",
    target,
    currentTarget: target,
    nativeEvent: { key: " ", repeat, shiftKey: false },
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    isDefaultPrevented() {
      return this.defaultPrevented;
    },
  };
  await fireEvent(screen.getByRole("button", { name }), phase, event);
  return event;
}

it("submits the native Form once on composite Space keydown", async () => {
  const form = React.createRef<React.ComponentRef<typeof Form>>();
  const submitter = React.createRef<ButtonHost>();
  const adjacent = React.createRef<ButtonHost>();
  const onAdjacentClick = jest.fn();
  const onFormSubmit = jest.fn();
  const onSubmit = jest.fn((event: SubmitEvent) => {
    const before = event.isDefaultPrevented();
    event.preventDefault();
    return [before, event.isDefaultPrevented()];
  });
  await render(
    <Form ref={form} onSubmit={onSubmit} onFormSubmit={onFormSubmit}>
      <Field.Root name="name">
        <Field.Control defaultValue="Alice" />
      </Field.Root>
      <Toolbar.Root>
        <Toolbar.Button render={<Button ref={submitter} type="submit" />}>Submit</Toolbar.Button>
        <Toolbar.Button render={<Button ref={adjacent} onClick={onAdjacentClick} />}>
          Adjacent
        </Toolbar.Button>
      </Toolbar.Root>
    </Form>,
  );
  const button = screen.getByRole("button", { name: "Submit" });
  expect(button).toHaveProp("focusable", true);
  expect(getDefaultFormSubmitter(form.current) === submitter.current).toBe(true);
  submitter.current!.focus();
  await fireEvent(button, "focus", { target: submitter.current, nativeEvent: {} });
  expect(button).toHaveProp("data-composite-highlighted", "");

  const down = await space("Submit", submitter.current, "keyDown");
  expect(down.defaultPrevented).toBe(true);
  expect(onSubmit).toHaveBeenCalledTimes(1);
  const submit = onSubmit.mock.calls[0][0];
  expect(onSubmit.mock.results[0]?.value).toEqual([false, true]);
  expect(submit.type).toBe("submit");
  expect(Object.is(submit.target, form.current)).toBe(true);
  expect(Object.is(submit.currentTarget, form.current)).toBe(true);
  expect("key" in submit.nativeEvent && submit.nativeEvent.key).toBe(" ");
  expect(Object.is(submit.nativeEvent.submitter, submitter.current)).toBe(true);
  expect(onFormSubmit).toHaveBeenCalledTimes(1);
  expect(onFormSubmit.mock.calls[0][0]).toEqual({ name: "Alice" });
  expect(onAdjacentClick).not.toHaveBeenCalled();

  await space("Submit", submitter.current, "keyDown", true);
  expect(onSubmit).toHaveBeenCalledTimes(1);
  expect(onFormSubmit).toHaveBeenCalledTimes(1);
  const up = await space("Submit", submitter.current, "keyUp");
  expect(up.defaultPrevented).toBe(true);
  expect(onSubmit).toHaveBeenCalledTimes(1);
  expect(onFormSubmit).toHaveBeenCalledTimes(1);

  const user = userEvent.setup();
  await user.press(button);
  expect(onSubmit).toHaveBeenCalledTimes(2);
  expect(onFormSubmit).toHaveBeenCalledTimes(2);

  // A stock Button without an explicit type is an action, even inside this Form.
  const adjacentButton = screen.getByRole("button", { name: "Adjacent" });
  await space("Adjacent", adjacent.current, "keyDown");
  expect(onAdjacentClick).toHaveBeenCalledTimes(1);
  await space("Adjacent", adjacent.current, "keyUp");
  expect(onAdjacentClick).toHaveBeenCalledTimes(1);
  await user.press(adjacentButton);
  expect(onAdjacentClick).toHaveBeenCalledTimes(2);
  expect(onSubmit).toHaveBeenCalledTimes(2);
  expect(onFormSubmit).toHaveBeenCalledTimes(2);
});

it("lets consumers cancel composite keyboard activation and the submit action", async () => {
  const submitter = React.createRef<ButtonHost>();
  const onSubmit = jest.fn();
  const onFormSubmit = jest.fn();
  const onClick = jest.fn();
  const fixture = (cancel: "key" | "click" | null) => (
    <Form onSubmit={onSubmit} onFormSubmit={onFormSubmit}>
      <Toolbar.Root>
        <Toolbar.Button
          render={
            <Button
              ref={submitter}
              type="submit"
              onClick={(event) => {
                onClick(event);
                if (cancel === "click") event.preventDefault();
              }}
              onKeyDown={(event) => {
                if (cancel === "key") event.preventBaseUIHandler();
              }}
            />
          }
        >
          Submit
        </Toolbar.Button>
      </Toolbar.Root>
    </Form>
  );
  const { rerender } = await render(fixture("key"));

  await space("Submit", submitter.current, "keyDown");
  expect(onClick).not.toHaveBeenCalled();
  await space("Submit", submitter.current, "keyUp");
  expect(onClick).not.toHaveBeenCalled();
  expect(onSubmit).not.toHaveBeenCalled();
  expect(onFormSubmit).not.toHaveBeenCalled();

  await rerender(fixture("click"));
  await space("Submit", submitter.current, "keyDown");
  expect(onClick).toHaveBeenCalledTimes(1);
  expect(onSubmit).not.toHaveBeenCalled();
  await space("Submit", submitter.current, "keyUp");
  expect(onClick).toHaveBeenCalledTimes(1);
  expect(onSubmit).not.toHaveBeenCalled();
  await deliverPressEvent(screen.getByRole("button", { name: "Submit" }), "Click", {});
  expect(onClick).toHaveBeenCalledTimes(2);
  expect(onSubmit).not.toHaveBeenCalled();
  expect(onFormSubmit).not.toHaveBeenCalled();

  await rerender(fixture(null));
  await userEvent.setup().press(screen.getByRole("button", { name: "Submit" }));
  expect(onClick).toHaveBeenCalledTimes(3);
  expect(onSubmit).toHaveBeenCalledTimes(1);
  expect(onFormSubmit).toHaveBeenCalledTimes(1);

  await space("Submit", submitter.current, "keyDown");
  expect(onClick).toHaveBeenCalledTimes(4);
  expect(onSubmit).toHaveBeenCalledTimes(2);
  expect(onFormSubmit).toHaveBeenCalledTimes(2);
  await space("Submit", submitter.current, "keyUp");
  expect(onClick).toHaveBeenCalledTimes(4);
  expect(onSubmit).toHaveBeenCalledTimes(2);
  expect(onFormSubmit).toHaveBeenCalledTimes(2);
});

it("activates a reset-typed Button without a native Form reset route", async () => {
  const form = React.createRef<React.ComponentRef<typeof Form>>();
  const resetter = React.createRef<ButtonHost>();
  const onClick = jest.fn();
  const onReset = jest.fn();
  const onSubmit = jest.fn();
  const onFormSubmit = jest.fn();
  await render(
    <Form ref={form} onReset={onReset} onSubmit={onSubmit} onFormSubmit={onFormSubmit}>
      <Field.Root name="name">
        <Field.Control testID="name" defaultValue="Alice" />
      </Field.Root>
      <Toolbar.Root>
        <Toolbar.Button render={<Button ref={resetter} type="reset" onClick={onClick} />}>
          Reset
        </Toolbar.Button>
      </Toolbar.Root>
    </Form>,
  );
  const field = screen.getByTestId("name");
  const button = screen.getByRole("button", { name: "Reset" });
  await fireEvent.changeText(field, "Edited");
  expect(field).toHaveDisplayValue("Edited");
  expect(getDefaultFormSubmitter(form.current)).toBeNull();

  await space("Reset", resetter.current, "keyDown");
  expect(onClick).toHaveBeenCalledTimes(1);
  expect(onReset).not.toHaveBeenCalled();
  expect(field).toHaveDisplayValue("Edited");
  await space("Reset", resetter.current, "keyUp");
  expect(onClick).toHaveBeenCalledTimes(1);
  expect(onReset).not.toHaveBeenCalled();
  expect(field).toHaveDisplayValue("Edited");
  await userEvent.setup().press(button);
  expect(onClick).toHaveBeenCalledTimes(2);
  expect(onReset).not.toHaveBeenCalled();
  expect(field).toHaveDisplayValue("Edited");
  expect(onSubmit).not.toHaveBeenCalled();
  expect(onFormSubmit).not.toHaveBeenCalled();
});
