import * as React from "react";
import { Pressable } from "react-native";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";

type SubmitEvent = Parameters<NonNullable<Form.Props["onSubmit"]>>[0];
type FormKeyEvent = Parameters<NonNullable<Form.Props["onKeyDown"]>>[0];

function observeSubmit() {
  return jest.fn((event: SubmitEvent) => {
    event.preventDefault();
    return {
      form: event.currentTarget,
      submitter: (event.nativeEvent as Event & { submitter?: unknown }).submitter,
    };
  });
}

function keyEvent(repeat = false) {
  return {
    key: "Enter",
    nativeEvent: { key: "Enter", repeat },
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    isDefaultPrevented() {
      return this.defaultPrevented;
    },
  };
}

async function enter(repeat = false) {
  const checkbox = screen.getByRole("checkbox");
  await fireEvent(checkbox, "focus", { nativeEvent: {} });
  expect(checkbox).toHaveProp("data-focused", "");
  await fireEvent(checkbox, "keyDown", keyEvent(repeat));
  await fireEvent(checkbox, "keyUp", keyEvent());
  expect(checkbox).not.toBeChecked();
}

describe("<Checkbox.Root />", () => {
  describe("Form", () => {
    it("submits the form when Enter is pressed while focused", async () => {
      const submit = observeSubmit();
      const values = jest.fn();
      const click = jest.fn();
      const defaultButton = React.createRef<React.ComponentRef<typeof Button>>();
      const form = React.createRef<React.ComponentRef<typeof Form>>();
      await render(
        <Form ref={form} onSubmit={submit} onFormSubmit={values}>
          <Field.Root name="test-checkbox">
            <Checkbox.Root />
          </Field.Root>
          <Button id="submit-button" type="submit" ref={defaultButton} onClick={click}>
            Submit
          </Button>
        </Form>,
      );
      await enter();
      expect(submit).toHaveBeenCalledTimes(1);
      expect(submit.mock.results[0].value?.form === form.current).toBe(true);
      expect(submit.mock.results[0].value?.submitter === defaultButton.current).toBe(true);
      expect(values.mock.lastCall?.[0]).toEqual({ "test-checkbox": false });
      expect(click).toHaveBeenCalledTimes(1);
    });

    it("does not submit the form with Enter when the consumer prevents default", async () => {
      const submit = observeSubmit();
      const prevent = jest.fn((event: { preventDefault(): void }) => event.preventDefault());
      await render(
        <Form onSubmit={submit}>
          <Field.Root name="test-checkbox">
            <Checkbox.Root onKeyDown={prevent} />
          </Field.Root>
          <Button type="submit">Submit</Button>
        </Form>,
      );
      await enter();
      expect(prevent).toHaveBeenCalledTimes(1);
      expect(submit).not.toHaveBeenCalled();
    });

    it("does not submit the form with Enter when an ancestor prevents default", async () => {
      const submit = observeSubmit();
      const prevent = jest.fn((event: FormKeyEvent) => {
        const wasPrevented = event.defaultPrevented;
        event.preventDefault();
        return wasPrevented;
      });
      await render(
        <Form onSubmit={submit} onKeyDown={prevent} testID="form">
          <Field.Root name="test-checkbox">
            <Checkbox.Root />
          </Field.Root>
          <Button type="submit">Submit</Button>
        </Form>,
      );
      const checkbox = screen.getByRole("checkbox");
      await fireEvent(checkbox, "focus", { nativeEvent: {} });
      expect(checkbox).toHaveProp("data-focused", "");
      const event = keyEvent();
      await act(async () => {
        // RNTL does not bubble keyDown. Dispatch both public handlers before the default action.
        checkbox.props.onKeyDown(event);
        screen.getByTestId("form").props.onKeyDown(event);
      });
      await fireEvent(checkbox, "keyUp", keyEvent());
      expect(prevent.mock.results.at(-1)?.value).toBe(false);
      expect(submit).not.toHaveBeenCalled();
      expect(checkbox).not.toBeChecked();
    });

    it("submits the form with Enter when readOnly", async () => {
      const submit = observeSubmit();
      const button = React.createRef<React.ComponentRef<typeof Button>>();
      await render(
        <Form onSubmit={submit}>
          <Field.Root name="test-checkbox">
            <Checkbox.Root readOnly />
          </Field.Root>
          <Button type="submit" ref={button}>
            Submit
          </Button>
        </Form>,
      );
      await enter();
      expect(submit).toHaveBeenCalledTimes(1);
      expect(submit.mock.results[0].value?.submitter === button.current).toBe(true);
    });

    it("submits the form once with Enter when rendered as a native button", async () => {
      const submit = observeSubmit();
      const click = jest.fn();
      const button = React.createRef<React.ComponentRef<typeof Button>>();
      await render(
        <Form onSubmit={submit}>
          <Field.Root name="test-checkbox">
            <Checkbox.Root nativeButton render={<Pressable />} />
          </Field.Root>
          <Button type="submit" ref={button} onClick={click}>
            Submit
          </Button>
        </Form>,
      );
      await enter();
      await enter(true);
      expect(submit).toHaveBeenCalledTimes(1);
      expect(submit.mock.results[0].value?.submitter === button.current).toBe(true);
      expect(click).toHaveBeenCalledTimes(1);
    });

    it("does not submit the form with Enter when there is no submit button", async () => {
      const submit = observeSubmit();
      await render(
        <Form onSubmit={submit}>
          <Field.Root name="test-checkbox">
            <Checkbox.Root />
          </Field.Root>
        </Form>,
      );
      await enter();
      expect(submit).not.toHaveBeenCalled();
    });

    it("does not submit the form with Enter when the default button is disabled", async () => {
      const submit = observeSubmit();
      const fallback = jest.fn();
      await render(
        <Form onSubmit={submit}>
          <Field.Root name="test-checkbox">
            <Checkbox.Root />
          </Field.Root>
          <Button type="submit" disabled>
            Disabled
          </Button>
          <Button type="submit" onClick={fallback}>
            Enabled
          </Button>
        </Form>,
      );
      await enter();
      expect(submit).not.toHaveBeenCalled();
      expect(fallback).not.toHaveBeenCalled();
    });

    it("submits to an external form with Enter when `form` is provided", async () => {
      const submit = observeSubmit();
      const button = React.createRef<React.ComponentRef<typeof Button>>();
      const form = React.createRef<React.ComponentRef<typeof Form>>();
      await render(
        <>
          <Checkbox.Root name="test-checkbox" form="external-form" />
          <Form id="external-form" ref={form} onSubmit={submit}>
            <Button ref={button} type="submit">
              Submit
            </Button>
          </Form>
        </>,
      );
      await enter();
      expect(submit).toHaveBeenCalledTimes(1);
      expect(submit.mock.results[0].value?.form === form.current).toBe(true);
      expect(submit.mock.results[0].value?.submitter === button.current).toBe(true);
    });
  });
});

describe("native default submitter", () => {
  it("lets the default Button prevent implicit submission without falling through", async () => {
    const submit = observeSubmit();
    const first = jest.fn((event: { preventDefault(): void }) => event.preventDefault());
    const fallback = jest.fn();
    await render(
      <Form onSubmit={submit}>
        <Checkbox.Root name="test-checkbox" />
        <Button type="submit" onClick={first}>
          First
        </Button>
        <Button type="submit" onClick={fallback}>
          Second
        </Button>
      </Form>,
    );
    await enter();
    expect(first).toHaveBeenCalledTimes(1);
    expect(submit).not.toHaveBeenCalled();
    expect(fallback).not.toHaveBeenCalled();
  });

  it("retains submitter identity on a direct native press", async () => {
    const submit = observeSubmit();
    const button = React.createRef<React.ComponentRef<typeof Button>>();
    const form = React.createRef<React.ComponentRef<typeof Form>>();
    await render(
      <Form ref={form} onSubmit={submit}>
        <Button type="submit" ref={button}>
          Submit
        </Button>
      </Form>,
    );
    await userEvent.setup().press(screen.getByRole("button"));
    expect(submit.mock.results[0].value?.form === form.current).toBe(true);
    expect(submit.mock.results[0].value?.submitter === button.current).toBe(true);
  });
});
