import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { OTPField } from "@rnbase-ui/react/otp-field";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";

function Slots() {
  return [0, 1, 2, 3].map((index) => <OTPField.Input key={index} testID={`slot-${index}`} />);
}

function slot(index: number) {
  return screen.getByTestId(`slot-${index}`);
}

function value() {
  return [0, 1, 2, 3].map((index) => slot(index).props.value).join("");
}

async function edit(index: number, text: string) {
  await fireEvent(slot(index), "change", { nativeEvent: { text, eventCount: 1, target: index } });
}

describe("OTPField native one-time code entry", () => {
  // OTPFieldRoot.test.tsx and OTPFieldInput.test.tsx — typed input, normalization and completion.
  it("accepts one character at a time and completes once at the configured length", async () => {
    const complete = jest.fn();
    const change = jest.fn();
    await render(
      <OTPField.Root length={4} onValueChange={change} onValueComplete={complete}>
        <Slots />
      </OTPField.Root>,
    );
    expect(slot(0).props.autoComplete).toBe("one-time-code");
    expect(slot(1).props.autoComplete).toBe("off");
    await edit(0, "7");
    await edit(1, "1");
    await edit(2, "2");
    expect(value()).toBe("712");
    expect(complete).not.toHaveBeenCalled();
    await edit(3, "3");
    expect(value()).toBe("7123");
    expect(change).toHaveBeenCalledTimes(4);
    expect(complete).toHaveBeenCalledTimes(1);
    expect(complete).toHaveBeenCalledWith(
      "7123",
      expect.objectContaining({ reason: "input-change" }),
    );
  });

  it("distributes bulk input, reports invalid characters, and masks slots", async () => {
    const invalid = jest.fn();
    const complete = jest.fn();
    await render(
      <OTPField.Root length={4} mask onValueInvalid={invalid} onValueComplete={complete}>
        <Slots />
      </OTPField.Root>,
    );
    const raw = "12 - x34";
    await edit(0, raw);
    expect(value()).toBe("1234");
    expect(slot(0).props.secureTextEntry).toBe(true);
    expect(slot(3).props.secureTextEntry).toBe(true);
    expect(invalid).toHaveBeenCalledWith(raw, expect.objectContaining({ reason: "input-change" }));
    expect(complete).toHaveBeenCalledWith(
      "1234",
      expect.objectContaining({ reason: "input-change" }),
    );
  });

  it("deletes the previous character when Backspace is pressed on an empty slot", async () => {
    const change = jest.fn();
    await render(
      <OTPField.Root length={4} defaultValue="123" onValueChange={change}>
        <Slots />
      </OTPField.Root>,
    );
    await fireEvent(slot(3), "keyPress", { nativeEvent: { key: "Backspace" } });
    expect(value()).toBe("12");
    await fireEvent(slot(0), "keyPress", { nativeEvent: { key: "Backspace" } });
    await edit(0, "");
    expect(value()).toBe("2");
    expect(change.mock.calls.map(([nextValue]) => nextValue)).toEqual(["12", "2"]);
  });

  it("waits for the controlled value before completing and honors canceled edits", async () => {
    const complete = jest.fn();
    const change = jest.fn((nextValue, details: OTPField.Root.ChangeEventDetails) => {
      if (nextValue === "9999") details.cancel();
    });
    const widget = (current: string) => (
      <OTPField.Root length={4} value={current} onValueComplete={complete} onValueChange={change}>
        <Slots />
      </OTPField.Root>
    );
    const { rerender } = await render(widget(""));
    await edit(0, "9999");
    expect(value()).toBe("");
    await edit(0, "1234");
    expect(value()).toBe("");
    expect(complete).not.toHaveBeenCalled();
    await rerender(widget("1234"));
    expect(value()).toBe("1234");
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it("submits the owning form with the accepted code", async () => {
    const submit = jest.fn();
    await render(
      <Form onFormSubmit={submit}>
        <Field.Root>
          <OTPField.Root name="code" length={4} autoSubmit>
            <Slots />
          </OTPField.Root>
        </Field.Root>
      </Form>,
    );
    await edit(0, "1234");
    expect(submit).toHaveBeenCalledWith({ code: "1234" }, expect.anything());
  });

  it("submits a named code to an external native form", async () => {
    const submit = jest.fn();
    await render(
      <>
        <Form id="verification" onFormSubmit={submit} />
        <OTPField.Root form="verification" name="code" length={4} autoSubmit>
          <Slots />
        </OTPField.Root>
      </>,
    );
    await edit(0, "4321");
    expect(submit).toHaveBeenCalledWith({ code: "4321" }, expect.anything());
  });

  it("normalizes alphanumeric text and ignores edits after becoming read-only", async () => {
    const change = jest.fn();
    const widget = (readOnly: boolean) => (
      <OTPField.Root
        length={4}
        validationType="alphanumeric"
        normalizeValue={(text) => text.toUpperCase()}
        readOnly={readOnly}
        onValueChange={change}
      >
        <Slots />
      </OTPField.Root>
    );
    const { rerender } = await render(widget(false));
    await edit(0, "a9 d7");
    expect(value()).toBe("A9D7");
    await rerender(widget(true));
    expect(slot(0).props.editable).toBe(false);
    await edit(0, "b8e6");
    expect(value()).toBe("A9D7");
    expect(change).toHaveBeenCalledTimes(1);
  });
});
