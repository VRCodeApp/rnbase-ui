import * as React from "react";
import { View } from "react-native";
import { render } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { Form } from "@rnbase-ui/react/form";
import { getDefaultFormSubmitter } from "@rnbase-ui/utils/getDefaultFormSubmitter";
import { enterForm, trackSubmitterOrder } from "#default-form-submitter-fixture";

type SubmitEvent = Parameters<NonNullable<Form.Props["onSubmit"]>>[0];

function trackSubmission() {
  return jest.fn((event: SubmitEvent) => ({
    form: event.currentTarget,
    submitter: (event.nativeEvent as Event & { submitter?: unknown }).submitter,
  }));
}

it("shares the public lookup with Enter as keyed buttons reorder and unmount", async () => {
  const form = React.createRef<React.ComponentRef<typeof Form>>();
  const track = trackSubmitterOrder();
  const buttons = { first: track("first"), second: track("second") };
  const submit = trackSubmission();
  function Fixture({ order }: { order: ("first" | "second")[] }) {
    return (
      <Form ref={form} onSubmit={submit}>
        <Checkbox.Root testID="enter" />
        {order.map((id) => (
          <Button key={id} testID={id} ref={buttons[id].attach} type="submit">
            {id}
          </Button>
        ))}
      </Form>
    );
  }
  const { rerender, unmount } = await render(<Fixture order={["first", "second"]} />);
  const oldForm = form.current;
  const oldFirst = buttons.first.ref.current;
  const oldSecond = buttons.second.ref.current;
  expect(oldForm).not.toBeNull();
  expect(oldFirst).not.toBeNull();
  expect(oldSecond).not.toBeNull();

  const lookup = () => getDefaultFormSubmitter(form.current);
  expect(lookup()).toBe(oldFirst);
  await enterForm("enter");
  expect(submit.mock.lastCall).toBeDefined();
  expect(submit.mock.results.at(-1)?.value.form).toBe(oldForm);
  expect(submit.mock.results.at(-1)?.value.submitter).toBe(oldFirst);

  await rerender(<Fixture order={["second", "first"]} />);
  expect(buttons.first.ref.current).toBe(oldFirst);
  expect(buttons.second.ref.current).toBe(oldSecond);
  expect(lookup()).toBe(oldSecond);
  await enterForm("enter");
  expect(submit.mock.results.at(-1)?.value.submitter).toBe(oldSecond);

  await rerender(<Fixture order={["first"]} />);
  expect(buttons.second.ref.current).toBeNull();
  expect(lookup()).toBe(oldFirst);
  await enterForm("enter");
  expect(submit.mock.results.at(-1)?.value.submitter).toBe(oldFirst);

  await rerender(<Fixture order={[]} />);
  expect(lookup()).toBeNull();
  await enterForm("enter");
  expect(submit).toHaveBeenCalledTimes(3);
  await unmount();
  expect(form.current).toBeNull();
  expect(getDefaultFormSubmitter(oldForm)).toBeNull();
});

it("follows a swapped Form host and ignores unrelated native Views", async () => {
  const form = React.createRef<React.ComponentRef<typeof Form>>();
  const changedRef = React.createRef<React.ComponentRef<typeof Form>>();
  const unrelated = React.createRef<React.ComponentRef<typeof View>>();
  const button = React.createRef<React.ComponentRef<typeof Button>>();
  const submit = trackSubmission();
  const fixture = (key: string, ref: typeof form) => (
    <>
      <View ref={unrelated} />
      <Form ref={ref} render={<View key={key} />} onSubmit={submit}>
        <Checkbox.Root testID="enter" />
        <Button type="submit" ref={button}>
          Submit
        </Button>
      </Form>
    </>
  );
  const { rerender, unmount } = await render(fixture("old", form));
  const oldForm = form.current;
  const oldButton = button.current;
  expect(oldForm).not.toBeNull();
  expect(oldButton).not.toBeNull();
  expect(unrelated.current).not.toBeNull();
  expect(getDefaultFormSubmitter(unrelated.current)).toBeNull();
  expect(getDefaultFormSubmitter(null)).toBeNull();
  expect(getDefaultFormSubmitter(oldForm)).toBe(oldButton);

  await rerender(fixture("old", changedRef));
  expect(form.current).toBeNull();
  expect(changedRef.current).toBe(oldForm);
  expect(button.current).toBe(oldButton);
  expect(getDefaultFormSubmitter(changedRef.current)).toBe(oldButton);

  await rerender(fixture("new", changedRef));
  const newForm = changedRef.current;
  expect(newForm).not.toBeNull();
  expect(newForm).not.toBe(oldForm);
  expect(button.current).not.toBe(oldButton);
  expect(getDefaultFormSubmitter(oldForm)).toBeNull();
  expect(getDefaultFormSubmitter(newForm)).toBe(button.current);
  await enterForm("enter");
  expect(submit.mock.results.at(-1)?.value.form).toBe(newForm);
  expect(submit.mock.results.at(-1)?.value.submitter).toBe(button.current);

  await unmount();
  expect(getDefaultFormSubmitter(newForm)).toBeNull();
});

it("moves an external submitter between Forms and stops Enter at a disabled first button", async () => {
  const left = React.createRef<React.ComponentRef<typeof Form>>();
  const right = React.createRef<React.ComponentRef<typeof Form>>();
  const track = trackSubmitterOrder();
  const external = track("external");
  const internalLeft = track("internal-left");
  const internalRight = track("internal-right");
  const leftSubmit = trackSubmission();
  const rightSubmit = trackSubmission();

  const fixture = (form: "left" | "right", disabled: boolean) => (
    <>
      <Button ref={external.attach} testID="external" form={form} type="submit" disabled={disabled}>
        External
      </Button>
      <Form id="left" ref={left} onSubmit={leftSubmit}>
        <Checkbox.Root testID="enter-left" />
        <Button ref={internalLeft.attach} testID="internal-left" type="submit">
          Left
        </Button>
      </Form>
      <Form id="right" ref={right} onSubmit={rightSubmit}>
        <Checkbox.Root testID="enter-right" />
        <Button ref={internalRight.attach} testID="internal-right" type="submit">
          Right
        </Button>
      </Form>
    </>
  );
  const { rerender } = await render(fixture("left", true));
  const externalHost = external.ref.current;
  expect(externalHost).not.toBeNull();
  expect(internalLeft.ref.current).not.toBeNull();
  expect(internalRight.ref.current).not.toBeNull();
  expect(getDefaultFormSubmitter(left.current)).toBe(externalHost);
  expect(getDefaultFormSubmitter(right.current)).toBe(internalRight.ref.current);
  await enterForm("enter-left");
  expect(leftSubmit).not.toHaveBeenCalled();

  await rerender(fixture("right", true));
  expect(external.ref.current).toBe(externalHost);
  expect(getDefaultFormSubmitter(left.current)).toBe(internalLeft.ref.current);
  expect(getDefaultFormSubmitter(right.current)).toBe(externalHost);
  await enterForm("enter-left");
  await enterForm("enter-right");
  expect(leftSubmit).toHaveBeenCalledTimes(1);
  expect(leftSubmit.mock.results[0]?.value.submitter).toBe(internalLeft.ref.current);
  expect(rightSubmit).not.toHaveBeenCalled();

  await rerender(fixture("right", false));
  await enterForm("enter-right");
  expect(rightSubmit).toHaveBeenCalledTimes(1);
  expect(rightSubmit.mock.results[0]?.value.form).toBe(right.current);
  expect(rightSubmit.mock.results[0]?.value.submitter).toBe(externalHost);
});
