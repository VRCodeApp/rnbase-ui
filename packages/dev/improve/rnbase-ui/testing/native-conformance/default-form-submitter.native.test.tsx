import * as React from "react";
import { TextInput, View } from "react-native";
import { cancellablePressEvent } from "@-/dev.improve.rnbase-ui.testing.native";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { Form } from "@rnbase-ui/react/form";
import { host } from "@rnbase-ui/react/host";
import { Input } from "@rnbase-ui/react/input";
import { useRender } from "@rnbase-ui/react/use-render";
import { getDefaultFormSubmitter } from "@rnbase-ui/utils/getDefaultFormSubmitter";
import { enterForm, trackSubmitterOrder } from "#default-form-submitter-fixture";

type SubmitEvent = Parameters<NonNullable<Form.Props["onSubmit"]>>[0];
const HostButton = host("button");
const HostInput = host("input");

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

it("composes a bare submitter with useRender and preserves managed button defaults", async () => {
  const form = React.createRef<React.ComponentRef<typeof Form>>();
  const track = trackSubmitterOrder();
  const bare = track("bare");
  const managed = track("managed");
  const submit = trackSubmission();
  const defaultAction = jest.fn();
  const managedAction = jest.fn();
  const click = jest.fn();

  function BareSubmitter() {
    return useRender({
      render: <HostButton ref={bare.attach} testID="bare" onClick={click} />,
      props: { children: "Bare submitter" },
    });
  }

  function DefaultAction() {
    return useRender({
      defaultTagName: "button",
      props: { children: "Default action", onPress: defaultAction },
    });
  }

  await render(
    <Form ref={form} onSubmit={submit}>
      <DefaultAction />
      <Button render={<HostButton />} onClick={managedAction}>
        Managed action
      </Button>
      <Checkbox.Root testID="enter" />
      <BareSubmitter />
      <Button
        ref={managed.attach}
        testID="managed"
        type="submit"
        render={<HostButton type="submit" />}
      >
        Managed submitter
      </Button>
    </Form>,
  );
  expect(bare.ref.current).not.toBeNull();
  expect(managed.ref.current).not.toBeNull();
  expect(getDefaultFormSubmitter(form.current)).toBe(bare.ref.current);
  const user = userEvent.setup();
  await user.press(screen.getByRole("button", { name: "Default action" }));
  await user.press(screen.getByRole("button", { name: "Managed action" }));
  expect(defaultAction).toHaveBeenCalledTimes(1);
  expect(managedAction).toHaveBeenCalledTimes(1);
  expect(submit).not.toHaveBeenCalled();

  await enterForm("enter");
  expect(click).toHaveBeenCalledTimes(1);
  expect(submit).toHaveBeenCalledTimes(1);
  expect(submit.mock.results[0]?.value.submitter).toBe(bare.ref.current);
  await user.press(screen.getByRole("button", { name: "Managed submitter" }));
  expect(submit).toHaveBeenCalledTimes(2);
  expect(submit.mock.results[1]?.value.submitter).toBe(managed.ref.current);
});

it("honors an input submitter's explicit owner, disabled state, and canceled activation", async () => {
  const left = React.createRef<React.ComponentRef<typeof Form>>();
  const right = React.createRef<React.ComponentRef<typeof Form>>();
  const track = trackSubmitterOrder();
  const external = track("external-input");
  const fallback = track("fallback");
  const submitLeft = trackSubmission();
  const submitRight = trackSubmission();
  const click = jest.fn<
    unknown,
    Parameters<NonNullable<React.ComponentProps<typeof HostButton>["onClick"]>>
  >();
  const user = userEvent.setup();

  const fixture = (form: string, disabled: boolean) => (
    <>
      <Form id="left" ref={left} onSubmit={submitLeft}>
        <Checkbox.Root testID="left-enter" />
        <HostInput
          testID="external-input"
          ref={external.attach}
          form={form}
          type="submit"
          value="Send"
          disabled={disabled}
          onClick={click}
        />
      </Form>
      <Form id="right" ref={right} onSubmit={submitRight}>
        <Checkbox.Root testID="right-enter" />
        <Button testID="fallback" type="submit" ref={fallback.attach}>
          Fallback
        </Button>
      </Form>
    </>
  );
  const { rerender } = await render(fixture("right", true));
  const externalHost = external.ref.current;
  expect(externalHost).not.toBeNull();
  expect(getDefaultFormSubmitter(left.current)).toBeNull();
  expect(getDefaultFormSubmitter(right.current)).toBe(externalHost);
  await enterForm("right-enter");
  const action = screen.getByRole("button", { name: "Send" });
  await user.press(action);
  expect(click).not.toHaveBeenCalled();
  expect(submitRight).not.toHaveBeenCalled();

  await rerender(fixture("right", false));
  click.mockImplementationOnce((event) => event.preventBaseUIHandler());
  await enterForm("right-enter");
  click.mockImplementationOnce((event) => event.preventDefault());
  const vetoed = cancellablePressEvent();
  await fireEvent.press(action, vetoed);
  expect(vetoed.isDefaultPrevented()).toBe(true);
  expect(click).toHaveBeenCalledTimes(2);
  expect(submitRight).not.toHaveBeenCalled();
  await enterForm("right-enter");
  expect(submitRight).toHaveBeenCalledTimes(1);
  expect(submitRight.mock.results[0]?.value).toEqual({
    form: right.current,
    submitter: externalHost,
  });

  await rerender(fixture("left", false));
  expect(external.ref.current).toBe(externalHost);
  expect(getDefaultFormSubmitter(left.current)).toBe(externalHost);
  expect(getDefaultFormSubmitter(right.current)).toBe(fallback.ref.current);
  await enterForm("left-enter");
  expect(submitLeft.mock.results[0]?.value.submitter).toBe(externalHost);

  await rerender(fixture("missing", false));
  expect(getDefaultFormSubmitter(left.current)).toBeNull();
  await user.press(action);
  expect(submitLeft).toHaveBeenCalledTimes(1);
  expect(submitRight).toHaveBeenCalledTimes(1);
});

it("routes input reset to the owning Form and preserves ordinary TextInput editing", async () => {
  const form = React.createRef<React.ComponentRef<typeof Form>>();
  const editor = React.createRef<React.ComponentRef<typeof TextInput>>();
  const submit = trackSubmission();
  const change = jest.fn();
  type ResetEvent = Parameters<NonNullable<Form.Props["onReset"]>>[0];
  const onReset = jest.fn<void, [ResetEvent]>();
  onReset.mockImplementationOnce((event) => event.preventDefault());

  await render(
    <>
      <HostInput type="reset" form="settings" />
      <Form id="settings" ref={form} onReset={onReset} onSubmit={submit}>
        <Input testID="registered-input" defaultValue="Original" />
        <HostInput ref={editor} testID="raw-editor" type="password" onChangeText={change} />
      </Form>
    </>,
  );
  expect(editor.current).not.toBeNull();
  const raw = screen.getByTestId("raw-editor");
  expect(raw).toHaveProp("secureTextEntry", true);
  await fireEvent.changeText(raw, "Typed password");
  expect(change).toHaveBeenCalledWith("Typed password");
  const input = screen.getByTestId("registered-input");
  await fireEvent(input, "change", { nativeEvent: { text: "Edited", eventCount: 1 } });
  await fireEvent.changeText(input, "Edited");
  expect(input).toHaveDisplayValue("Edited");
  expect(getDefaultFormSubmitter(form.current)).toBeNull();

  const user = userEvent.setup();
  const reset = screen.getByRole("button", { name: "Reset" });
  await user.press(reset);
  expect(onReset.mock.calls[0]?.[0].currentTarget).toBe(form.current);
  expect(input).toHaveDisplayValue("Edited");
  await user.press(reset);
  expect(onReset).toHaveBeenCalledTimes(2);
  expect(input).toHaveDisplayValue("Original");
  expect(submit).not.toHaveBeenCalled();
});
