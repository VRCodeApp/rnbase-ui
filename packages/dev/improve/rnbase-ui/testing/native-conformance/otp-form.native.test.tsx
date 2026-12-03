import * as React from "react";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Modal, View } from "react-native";
import { Button } from "@rnbase-ui/react/button";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { Input } from "@rnbase-ui/react/input";
import { OTPField } from "@rnbase-ui/react/otp-field";

function Example(props: Partial<OTPField.Root.Props>) {
  return (
    <OTPField.Root length={6} testID="otp" {...props}>
      {Array.from({ length: 6 }, (_, index) => (
        <OTPField.Input key={index} testID={`slot-${index}`} />
      ))}
    </OTPField.Root>
  );
}

function slots() {
  return screen.getAllByTestId(/^slot-/);
}

async function enterCode(text: string) {
  await fireEvent(slots()[0]!, "change", { nativeEvent: { text, eventCount: 1 } });
}

describe("<OTPField.Root />", () => {
  describe("value handling", () => {
    describe("prop: validationType", () => {
      describe("built-in filtering", () => {
        it("applies single-character validation to each visible slot", async () => {
          const onValueInvalid = jest.fn();
          await render(<Example validationType="alphanumeric" onValueInvalid={onValueInvalid} />);
          for (const slot of slots()) expect(slot).toHaveProp("pattern", "[a-zA-Z0-9]{1}");
          await enterCode("A");
          await fireEvent(slots()[1]!, "change", { nativeEvent: { text: "!", eventCount: 1 } });
          expect(slots().map((slot) => slot.props.value)).toEqual(["A", "", "", "", "", ""]);
          expect(onValueInvalid).toHaveBeenCalledWith(
            "!",
            expect.objectContaining({ reason: "input-change" }),
          );
        });
      });
    });

    it("clamps an overlong default value to the rendered slot count", async () => {
      const submit = jest.fn();
      await render(
        <Form onFormSubmit={submit}>
          <Example defaultValue="12a34b56c7" name="otp" />
          <Button type="submit">Submit</Button>
        </Form>,
      );
      expect(slots().map((slot) => slot.props.value)).toEqual(["1", "2", "3", "4", "5", "6"]);
      await fireEvent.press(screen.getByRole("button", { name: "Submit" }));
      expect(submit).toHaveBeenCalledWith({ otp: "123456" }, expect.anything());
    });
  });

  describe("accessibility", () => {
    it("forwards root `aria-describedby` to the group", async () => {
      await render(<Example aria-describedby="description-id" />);
      const group = screen.getByTestId("otp");
      expect(group).toHaveProp("role", "group");
      expect(group).toHaveProp("aria-describedby", "description-id");
    });

    describe("prop: autoComplete", () => {
      it("allows overriding the autocomplete attribute", async () => {
        const { rerender } = await render(<Example name="otp" />);
        expect(slots()[0]).toHaveProp("autoComplete", "one-time-code");
        await rerender(<Example autoComplete="off" name="otp" />);
        for (const slot of slots()) expect(slot).toHaveProp("autoComplete", "off");
      });
    });
  });

  describe("Field", () => {
    it("applies the Field description to the group", async () => {
      await render(
        <Field.Root>
          <Field.Label testID="label">Verification code</Field.Label>
          <Field.Description testID="description">Enter the code.</Field.Description>
          <Example aria-describedby="external-description" />
        </Field.Root>,
      );
      const group = screen.getByTestId("otp");
      const labelID: unknown = screen.getByTestId("label").props.nativeID;
      const descriptionID: unknown = screen.getByTestId("description").props.nativeID;
      expect(typeof labelID).toBe("string");
      expect(typeof descriptionID).toBe("string");
      expect(group).toHaveProp("accessibilityLabelledBy", [labelID]);
      expect(group).toHaveProp("aria-describedby", `external-description ${String(descriptionID)}`);
    });
  });

  describe("prop: mask", () => {
    describe("slot overrides", () => {
      it("allows overriding the input type on individual slots", async () => {
        const { rerender } = await render(
          <OTPField.Root length={1} mask>
            <OTPField.Input testID="slot-0" type="tel" />
          </OTPField.Root>,
        );
        expect(slots()[0]?.props.secureTextEntry).toBeUndefined();
        await rerender(
          <OTPField.Root length={1} mask>
            <OTPField.Input testID="slot-0" />
          </OTPField.Root>,
        );
        expect(slots()[0]).toHaveProp("secureTextEntry", true);
      });
    });

    describe("native masking", () => {
      it("renders password slot inputs when enabled", async () => {
        await render(<Example defaultValue="123" mask />);
        expect(slots()).toHaveLength(6);
        slots().forEach((slot) => expect(slot).toHaveProp("secureTextEntry", true));
      });
    });
  });

  describe("Form", () => {
    async function expectValidity(code: string, valid: boolean) {
      const submit = jest.fn();
      await render(
        <Form onFormSubmit={submit}>
          <Example defaultValue={code} name="otp" required />
          <Button type="submit">Submit</Button>
        </Form>,
      );
      await userEvent.setup().press(screen.getByRole("button", { name: "Submit" }));
      if (valid) {
        expect(submit).toHaveBeenCalledTimes(1);
        expect(submit).toHaveBeenCalledWith({ otp: code }, expect.anything());
      } else {
        expect(submit).not.toHaveBeenCalled();
        await enterCode("123456");
        await userEvent.setup().press(screen.getByRole("button", { name: "Submit" }));
        expect(submit).toHaveBeenCalledTimes(1);
        expect(submit).toHaveBeenCalledWith({ otp: "123456" }, expect.anything());
      }
    }

    it("blocks form submission while the code is incomplete", async () => {
      await expectValidity("123", false);
    });

    it("allows form submission when the code is complete", async () => {
      await expectValidity("123456", true);
    });

    describe("prop: autoSubmit", () => {
      it.each([
        { name: "the root is portaled through render", root: true },
        { name: "the inputs are portaled", root: false },
      ])("submits the hidden input form when $name", async ({ root }) => {
        const submit = jest.fn();
        await render(
          <Form onFormSubmit={submit}>
            {root ? (
              <Example
                autoSubmit
                render={(props) => (
                  <Modal visible>
                    <View {...props} />
                  </Modal>
                )}
              />
            ) : (
              <OTPField.Root length={6} autoSubmit>
                <Modal visible>
                  {Array.from({ length: 6 }, (_, index) => (
                    <OTPField.Input key={index} testID={`slot-${index}`} />
                  ))}
                </Modal>
              </OTPField.Root>
            )}
          </Form>,
        );
        await enterCode("123456");
        expect(
          slots()
            .map((slot) => slot.props.value)
            .join(""),
        ).toBe("123456");
        expect(submit).toHaveBeenCalledTimes(1);
        expect(submit).toHaveBeenCalledWith({}, expect.anything());
      });

      it("keeps the completed value when the owning form has no requestSubmit method", async () => {
        const complete = jest.fn();
        const unrelatedSubmit = jest.fn();
        await render(
          <>
            <Form onFormSubmit={unrelatedSubmit} />
            <View accessibilityLabel="verification">
              <Example name="otp" autoSubmit onValueComplete={complete} />
            </View>
          </>,
        );
        await enterCode("123456");
        expect(
          slots()
            .map((slot) => slot.props.value)
            .join(""),
        ).toBe("123456");
        expect(complete).toHaveBeenCalledTimes(1);
        expect(complete).toHaveBeenCalledWith(
          "123456",
          expect.objectContaining({ reason: "input-change" }),
        );
        expect(unrelatedSubmit).not.toHaveBeenCalled();
      });

      it("submits its own form when an unscoped control in another form mounts later", async () => {
        const submit = jest.fn();
        const otherSubmit = jest.fn();
        await render(
          <>
            <Form onFormSubmit={submit}>
              <Example autoSubmit />
            </Form>
            <Form onFormSubmit={otherSubmit}>
              <Input aria-label="Unrelated input" />
            </Form>
          </>,
        );
        await enterCode("123456");
        expect(submit).toHaveBeenCalledTimes(1);
        expect(otherSubmit).not.toHaveBeenCalled();
      });

      it("keeps focus on the first invalid field when auto-submit is blocked", async () => {
        jest.useFakeTimers();
        try {
          const emailFocus = jest.fn();
          const submit = jest.fn();
          await render(
            <Form onFormSubmit={submit}>
              <Field.Root name="email" validate={() => "Required"}>
                <Field.Label>Email</Field.Label>
                <Field.Control
                  testID="email"
                  ref={(host) => {
                    if (host) {
                      Object.defineProperty(host, "focus", {
                        configurable: true,
                        value: emailFocus,
                      });
                    }
                  }}
                />
                <Field.Error />
              </Field.Root>
              <Field.Root name="otp">
                <Example autoSubmit />
              </Field.Root>
            </Form>,
          );
          expect(emailFocus).not.toHaveBeenCalled();
          await enterCode("123456");
          await act(() => jest.advanceTimersByTime(16));
          expect(screen.getByTestId("email")).toHaveProp("aria-invalid", true);
          expect(screen.getByText("Required")).toBeOnTheScreen();
          expect(emailFocus).toHaveBeenCalledTimes(1);
          expect(submit).not.toHaveBeenCalled();
        } finally {
          jest.useRealTimers();
        }
      });

      it("does not auto-submit the owning form when the OTP becomes complete by default", async () => {
        const submit = jest.fn();
        await render(
          <Form onFormSubmit={submit}>
            <Example />
            <Button type="submit">Submit</Button>
          </Form>,
        );
        await enterCode("123456");
        expect(
          slots()
            .map((slot) => slot.props.value)
            .join(""),
        ).toBe("123456");
        expect(submit).not.toHaveBeenCalled();
      });

      it("submits the completed named OTP value from the owning form when enabled", async () => {
        const submit = jest.fn();
        await render(
          <Form onFormSubmit={submit}>
            <Example name="otp" autoSubmit />
          </Form>,
        );
        await enterCode("123456");
        expect(
          slots()
            .map((slot) => slot.props.value)
            .join(""),
        ).toBe("123456");
        expect(submit).toHaveBeenCalledTimes(1);
        expect(submit).toHaveBeenCalledWith({ otp: "123456" }, expect.anything());
      });

      it("does not submit the owning form before the OTP becomes complete when enabled", async () => {
        const submit = jest.fn();
        await render(
          <Form onFormSubmit={submit}>
            <Example name="otp" autoSubmit />
          </Form>,
        );
        await enterCode("12345");
        expect(
          slots()
            .map((slot) => slot.props.value)
            .join(""),
        ).toBe("12345");
        expect(submit).not.toHaveBeenCalled();
      });
    });

    describe("prop: form", () => {
      it("submits an associated external form when used with `autoSubmit`", async () => {
        const submit = jest.fn();
        const parent = jest.fn();
        await render(
          <>
            <Form id="verification-form" onFormSubmit={submit} />
            <Form onFormSubmit={parent}>
              <Example form="verification-form" name="otp" autoSubmit />
            </Form>
          </>,
        );
        await enterCode("123456");
        expect(
          slots()
            .map((slot) => slot.props.value)
            .join(""),
        ).toBe("123456");
        expect(submit).toHaveBeenCalledTimes(1);
        expect(submit).toHaveBeenCalledWith({ otp: "123456" }, expect.anything());
        expect(parent).not.toHaveBeenCalled();
      });

      it("does not submit an ancestor form when the explicit form id is not a form", async () => {
        const submit = jest.fn();
        await render(
          <>
            <View nativeID="verification-form" />
            <Form onFormSubmit={submit}>
              <Example form="verification-form" name="otp" autoSubmit />
            </Form>
          </>,
        );
        await enterCode("123456");
        expect(
          slots()
            .map((slot) => slot.props.value)
            .join(""),
        ).toBe("123456");
        expect(submit).not.toHaveBeenCalled();
      });
    });
  });
});
