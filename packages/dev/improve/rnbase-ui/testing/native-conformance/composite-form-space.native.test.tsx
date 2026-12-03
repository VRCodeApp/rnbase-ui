import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { Input } from "@rnbase-ui/react/input";
import { Toolbar } from "@rnbase-ui/react/toolbar";
import { getDefaultFormSubmitter } from "@rnbase-ui/utils/getDefaultFormSubmitter";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { deliverPressEvent } from "#overlay-fixture";

type ButtonHost = React.ComponentRef<typeof Button>;
type SubmitEvent = Parameters<NonNullable<Form.Props["onSubmit"]>>[0];
type ResetEvent = Parameters<NonNullable<Form.Props["onReset"]>>[0];

async function editText(field: ReturnType<typeof screen.getByTestId>, text: string) {
  await fireEvent(field, "change", { nativeEvent: { text, eventCount: 1 } });
  await fireEvent.changeText(field, text);
}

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

it("dispatches one cancellable native Form reset on composite Space keydown", async () => {
  const form = React.createRef<React.ComponentRef<typeof Form>>();
  const resetter = React.createRef<ButtonHost>();
  const onClick = jest.fn();
  const onReset = jest.fn((event: ResetEvent) => {
    const before = event.isDefaultPrevented();
    event.preventDefault();
    return [before, event.isDefaultPrevented(), event.defaultPrevented];
  });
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
  await editText(field, "Edited");
  expect(field).toHaveDisplayValue("Edited");
  expect(getDefaultFormSubmitter(form.current)).toBeNull();
  expect(button).toHaveProp("focusable", true);
  resetter.current!.focus();
  await fireEvent(button, "focus", { target: resetter.current, nativeEvent: {} });
  expect(button).toHaveProp("data-composite-highlighted", "");

  const down = await space("Reset", resetter.current, "keyDown");
  expect(down.defaultPrevented).toBe(true);
  expect(onClick).toHaveBeenCalledTimes(1);
  expect(onReset).toHaveBeenCalledTimes(1);
  const reset = onReset.mock.calls[0][0];
  expect(onReset.mock.results[0]?.value).toEqual([false, true, true]);
  expect(reset.type).toBe("reset");
  expect(reset.cancelable).toBe(true);
  expect(reset.target).toBe(form.current);
  expect(reset.currentTarget).toBe(form.current);
  expect("key" in reset.nativeEvent && reset.nativeEvent.key).toBe(" ");
  expect(field).toHaveDisplayValue("Edited");

  await space("Reset", resetter.current, "keyDown", true);
  expect(onClick).toHaveBeenCalledTimes(1);
  expect(onReset).toHaveBeenCalledTimes(1);
  const up = await space("Reset", resetter.current, "keyUp");
  expect(up.defaultPrevented).toBe(true);
  expect(onClick).toHaveBeenCalledTimes(1);
  expect(onReset).toHaveBeenCalledTimes(1);
  expect(field).toHaveDisplayValue("Edited");
  await userEvent.setup().press(button);
  expect(onClick).toHaveBeenCalledTimes(2);
  expect(onReset).toHaveBeenCalledTimes(2);
  expect(field).toHaveDisplayValue("Edited");
  expect(onSubmit).not.toHaveBeenCalled();
  expect(onFormSubmit).not.toHaveBeenCalled();
});

it("restores the mounted uncontrolled text fields and preserves app-owned values", async () => {
  const resetter = React.createRef<ButtonHost>();
  const input = React.createRef<React.ComponentRef<typeof Field.Control>>();
  const onReset = jest.fn();
  const onFormSubmit = jest.fn();
  const onValueChange = jest.fn();
  const validate = jest.fn((value: unknown) => (value === "Edited" ? "Use the default" : null));
  const fixture = (defaultValue: string, appValue: string, disabled = false) => (
    <Form onReset={onReset} onFormSubmit={onFormSubmit}>
      <Field.Root name="name" validate={validate} validationMode="onChange">
        <Field.Control
          ref={input}
          testID="name"
          defaultValue={defaultValue}
          onValueChange={onValueChange}
        />
        <Field.Control testID="second-name" defaultValue="Second default" />
        <Field.Error />
      </Field.Root>
      <Field.Control testID="notes" name="notes" multiline />
      <Input
        testID="disabled"
        name="disabled"
        defaultValue="Disabled default"
        disabled={disabled}
      />
      <Field.Control
        testID="controlled"
        name="controlled"
        value={appValue}
        onValueChange={onValueChange}
      />
      <Toolbar.Root>
        <Toolbar.Button render={<Button ref={resetter} type="reset" />}>Reset</Toolbar.Button>
      </Toolbar.Root>
      <Button type="submit">Submit</Button>
    </Form>
  );
  const { rerender } = await render(fixture("Alice", "Initial app value"));
  const host = input.current;
  await editText(screen.getByTestId("second-name"), "Second edit");
  await editText(screen.getByTestId("name"), "Edited");
  await editText(screen.getByTestId("notes"), "One\nTwo");
  await editText(screen.getByTestId("disabled"), "Edited while enabled");
  await fireEvent(screen.getByTestId("name"), "blur");
  await rerender(fixture("New default", "App value", true));
  const field = screen.getByTestId("name");
  expect(field).toHaveDisplayValue("Edited");
  expect(field).toHaveProp("data-dirty", "");
  expect(field).toHaveProp("data-touched", "");
  expect(screen.getByText("Use the default")).toBeOnTheScreen();
  expect(screen.getByTestId("notes")).toHaveDisplayValue("One\nTwo");
  expect(screen.getByTestId("disabled")).toHaveDisplayValue("Edited while enabled");
  expect(onValueChange).toHaveBeenCalledWith("Edited", expect.anything());
  onValueChange.mockClear();
  validate.mockClear();

  await space("Reset", resetter.current, "keyDown");
  await space("Reset", resetter.current, "keyUp");
  expect(input.current).toBe(host);
  expect(field).toHaveDisplayValue("New default");
  expect(screen.getByTestId("second-name")).toHaveDisplayValue("Second default");
  expect(field).not.toHaveProp("data-dirty");
  expect(field).not.toHaveProp("data-touched");
  expect(screen.queryByText("Use the default")).not.toBeOnTheScreen();
  expect(screen.getByTestId("notes")).toHaveDisplayValue("");
  expect(screen.getByTestId("disabled")).toHaveDisplayValue("Disabled default");
  expect(screen.getByTestId("controlled")).toHaveDisplayValue("App value");
  expect(onValueChange).not.toHaveBeenCalled();
  expect(validate).not.toHaveBeenCalled();
  expect(onReset).toHaveBeenCalledTimes(1);
  expect(onFormSubmit).not.toHaveBeenCalled();

  const user = userEvent.setup();
  await user.press(screen.getByRole("button", { name: "Submit" }));
  expect(onFormSubmit.mock.lastCall?.[0]).toEqual({
    name: "New default",
    notes: "",
    controlled: "App value",
  });
  await editText(field, "Edited again");
  expect(field).toHaveDisplayValue("Edited again");
  await user.press(screen.getByRole("button", { name: "Reset" }));
  expect(onReset).toHaveBeenCalledTimes(2);
  expect(field).toHaveDisplayValue("New default");
});

it("ignores disabled and consumer-cancelled reset activations", async () => {
  const resetter = React.createRef<ButtonHost>();
  const onReset = jest.fn();
  const onClick = jest.fn();
  const fixture = (state: "key" | "click" | "disabled" | "enabled") => (
    <Form onReset={onReset}>
      <Field.Control testID="name" defaultValue="Alice" />
      <Toolbar.Root>
        <Toolbar.Button
          disabled={state === "disabled"}
          focusableWhenDisabled
          render={
            <Button
              ref={resetter}
              type="reset"
              onKeyDown={(event) => {
                if (state === "key") event.preventBaseUIHandler();
              }}
              onClick={(event) => {
                onClick(event);
                if (state === "click") event.preventDefault();
              }}
            />
          }
        >
          Reset
        </Toolbar.Button>
      </Toolbar.Root>
    </Form>
  );
  const { rerender } = await render(fixture("key"));
  const field = screen.getByTestId("name");
  const button = screen.getByRole("button", { name: "Reset" });
  await editText(field, "Edited");
  await space("Reset", resetter.current, "keyDown");
  await space("Reset", resetter.current, "keyUp");
  expect(onClick).not.toHaveBeenCalled();

  await rerender(fixture("click"));
  await space("Reset", resetter.current, "keyDown");
  await space("Reset", resetter.current, "keyUp");
  await deliverPressEvent(button, "Click", {});
  expect(onClick).toHaveBeenCalledTimes(2);

  await rerender(fixture("disabled"));
  expect(button).toBeDisabled();
  await space("Reset", resetter.current, "keyDown");
  await space("Reset", resetter.current, "keyUp");
  await userEvent.setup().press(button);
  expect(onClick).toHaveBeenCalledTimes(2);
  expect(onReset).not.toHaveBeenCalled();
  expect(field).toHaveDisplayValue("Edited");

  await rerender(fixture("enabled"));
  await space("Reset", resetter.current, "keyDown");
  expect(onClick).toHaveBeenCalledTimes(3);
  expect(onReset).toHaveBeenCalledTimes(1);
  expect(field).toHaveDisplayValue("Alice");
});

it("resets only the explicit owner and its associated text fields", async () => {
  const left = React.createRef<React.ComponentRef<typeof Form>>();
  const right = React.createRef<React.ComponentRef<typeof Form>>();
  const resetter = React.createRef<ButtonHost>();
  const onLeftReset = jest.fn();
  const onRightReset = jest.fn((event: ResetEvent) => event.currentTarget);
  const fixture = (buttonOwner?: string, fieldOwner = "right") => (
    <>
      <Form ref={left} id="left" onReset={onLeftReset}>
        <Field.Control testID="left" defaultValue="Left default" />
        <Toolbar.Root>
          <Toolbar.Button render={<Button ref={resetter} type="reset" form={buttonOwner} />}>
            Reset
          </Toolbar.Button>
        </Toolbar.Root>
      </Form>
      <Form ref={right} id="right" onReset={onRightReset}>
        <Field.Control testID="right" defaultValue="Right default" />
      </Form>
      <Field.Control testID="external" form={fieldOwner} defaultValue="External default" />
    </>
  );
  const { rerender } = await render(fixture("right"));
  const leftField = screen.getByTestId("left");
  const rightField = screen.getByTestId("right");
  const external = screen.getByTestId("external");
  await editText(leftField, "Left edit");
  await editText(rightField, "Right edit");
  await editText(external, "External edit");
  await space("Reset", resetter.current, "keyDown");
  await space("Reset", resetter.current, "keyUp");
  expect(onRightReset).toHaveBeenCalledTimes(1);
  expect(onRightReset.mock.results[0]?.value).toBe(right.current);
  expect(onLeftReset).not.toHaveBeenCalled();
  expect(leftField).toHaveDisplayValue("Left edit");
  expect(rightField).toHaveDisplayValue("Right default");
  expect(external).toHaveDisplayValue("External default");

  const user = userEvent.setup();
  const button = screen.getByRole("button", { name: "Reset" });
  await editText(external, "Reassociated edit");
  await rerender(fixture("right", "left"));
  await user.press(button);
  expect(onRightReset).toHaveBeenCalledTimes(2);
  expect(external).toHaveDisplayValue("Reassociated edit");

  for (const disconnected of ["", "missing"]) {
    await rerender(fixture(disconnected, "left"));
    await user.press(button);
    expect(onRightReset).toHaveBeenCalledTimes(2);
    expect(onLeftReset).not.toHaveBeenCalled();
    expect(leftField).toHaveDisplayValue("Left edit");
    expect(external).toHaveDisplayValue("Reassociated edit");
  }

  await rerender(fixture(undefined, "left"));
  await user.press(button);
  expect(onLeftReset).toHaveBeenCalledTimes(1);
  expect(onLeftReset.mock.lastCall?.[0].target).toBe(left.current);
  expect(leftField).toHaveDisplayValue("Left default");
  expect(external).toHaveDisplayValue("External default");
});

it("discards validation still pending for the pre-reset edit", async () => {
  let complete!: (value: string) => void;
  const pending = new Promise<string>((resolve) => {
    complete = resolve;
  });
  const validate = jest.fn(() => pending);
  await render(
    <Form>
      <Field.Root validate={validate} validationMode="onChange">
        <Field.Control defaultValue="Alice" testID="name" />
        <Field.Error />
      </Field.Root>
      <Button type="reset">Reset</Button>
    </Form>,
  );
  const field = screen.getByTestId("name");
  await editText(field, "Edited");
  expect(validate).toHaveBeenCalledWith("Edited", {});
  await userEvent.setup().press(screen.getByRole("button", { name: "Reset" }));
  expect(field).toHaveDisplayValue("Alice");
  await act(async () => complete("Stale validation error"));
  expect(screen.queryByText("Stale validation error")).not.toBeOnTheScreen();
  expect(field).not.toHaveProp("aria-invalid");
  expect(validate).toHaveBeenCalledTimes(1);
});
