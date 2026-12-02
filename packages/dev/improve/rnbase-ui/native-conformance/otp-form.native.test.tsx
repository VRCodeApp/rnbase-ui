import * as React from "react";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Form } from "@rnbase-ui/react/form";
import { OTPField } from "@rnbase-ui/react/otp-field";

function Example(props: Partial<OTPField.Root.Props>) {
  return (
    <OTPField.Root length={6} {...props}>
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
  describe("prop: mask", () => {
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
  });
});
