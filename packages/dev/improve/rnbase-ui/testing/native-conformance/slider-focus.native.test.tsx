import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Platform, StyleSheet, type View } from "react-native";
import { Button } from "@rnbase-ui/react/button";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { Slider } from "@rnbase-ui/react/slider";

function command(name: "focus" | "blur") {
  const call = jest.fn();
  return {
    call,
    ref: (host: React.ComponentRef<typeof View> | null) => {
      // The RN Jest preset shares its focus and blur mocks between View instances.
      if (host) Object.defineProperty(host, name, { configurable: true, value: call });
    },
  };
}

async function sendFocus(event: "focus" | "blur", testID: string) {
  await fireEvent(screen.getByTestId(testID), event, { nativeEvent: {} });
}

async function advanceFrame() {
  await act(() => jest.advanceTimersByTime(16));
}

describe("<Slider.Root />", () => {
  describe("Field", () => {
    describe("prop: validate", () => {
      it("moves focus to the range input on invalid submit", async () => {
        const thumb = command("focus");
        const control = command("focus");
        await render(
          <Form>
            <Field.Root validate={() => "error"}>
              <Slider.Root defaultValue={50}>
                <Slider.Control ref={control.ref}>
                  <Slider.Thumb inputRef={thumb.ref} />
                </Slider.Control>
              </Slider.Root>
              <Field.Error testID="error" />
            </Field.Root>
            <Button type="submit">submit</Button>
          </Form>,
        );
        expect(thumb.call).not.toHaveBeenCalled();
        await fireEvent.press(screen.getByText("submit"));
        expect({
          thumb: thumb.call.mock.calls.length,
          control: control.call.mock.calls.length,
        }).toEqual({ thumb: 1, control: 0 });
        expect(screen.getByTestId("error")).toHaveTextContent("error");
      });
    });
  });

  describe("prop: disabled", () => {
    it("explicitly blurs the focused thumb when disabled", async () => {
      const thumb = command("blur");
      function App({ disabled = false }: { disabled?: boolean }) {
        return (
          <Slider.Root defaultValue={30} disabled={disabled} testID="root">
            <Slider.Control>
              <Slider.Thumb testID="thumb" inputRef={thumb.ref} />
            </Slider.Control>
          </Slider.Root>
        );
      }
      const { rerender } = await render(<App />);
      await sendFocus("focus", "thumb");
      expect(screen.getByTestId("thumb")).toHaveProp("focusable", true);
      await rerender(<App disabled />);
      expect(thumb.call).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("thumb")).toHaveProp("focusable", false);
    });
  });
});

describe("<Slider.Thumb />", () => {
  describe("stacking order", () => {
    it("keeps the most recently active thumb on top after focus moves away", async () => {
      await render(
        <Slider.Root defaultValue={[20, 20]}>
          <Slider.Control>
            <Slider.Thumb testID="first" />
            <Slider.Thumb testID="second" />
          </Slider.Control>
        </Slider.Root>,
      );
      const zIndex = (testID: string) =>
        StyleSheet.flatten(screen.getByTestId(testID).props.style)?.zIndex;
      await sendFocus("focus", "first");
      expect(zIndex("first")).toBeGreaterThan(zIndex("second") ?? 0);
      await sendFocus("blur", "first");
      await sendFocus("focus", "second");
      expect(zIndex("second")).toBeGreaterThan(zIndex("first") ?? 0);
      await sendFocus("blur", "second");
      expect(zIndex("second")).toBe(1);
      expect(zIndex("first")).toBeUndefined();
    });

    it("raises the last used thumb without reordering Android views", async () => {
      const platform = jest.replaceProperty(Platform, "OS", "android");
      try {
        await render(
          <Slider.Root defaultValue={[20, 20]}>
            <Slider.Control>
              <Slider.Thumb testID="first" />
              <Slider.Thumb testID="second" />
            </Slider.Control>
          </Slider.Root>,
        );
        const style = (testID: string) =>
          StyleSheet.flatten(screen.getByTestId(testID).props.style);
        await sendFocus("focus", "first");
        expect(style("first")).toMatchObject({ elevation: 1, shadowColor: "transparent" });
        expect(style("first").zIndex).toBeUndefined();
        expect(style("second").elevation).toBeUndefined();
        await sendFocus("blur", "first");
        await sendFocus("focus", "second");
        expect(style("second")).toMatchObject({ elevation: 1 });
        expect(style("first").elevation).toBeUndefined();
        expect(style("second").zIndex).toBeUndefined();
        await sendFocus("blur", "second");
        expect(style("second")).toMatchObject({ elevation: 1 });
        expect(style("first").elevation).toBeUndefined();
      } finally {
        platform.restore();
      }
    });
  });
});

describe("Slider native focus", () => {
  it("focuses the first eligible thumb and keeps an already focused thumb on invalid submit", async () => {
    const first = command("focus");
    const second = command("focus");
    const third = command("focus");
    const control = command("focus");
    const validate = jest.fn((_value: unknown) => "error");
    const onFormSubmit = jest.fn();
    await render(
      <Form onFormSubmit={onFormSubmit}>
        <Field.Root name="range" validate={validate}>
          <Slider.Root value={[20, 50, 80]}>
            <Slider.Control ref={control.ref}>
              <Slider.Thumb index={2} inputRef={third.ref} testID="third" />
              <Slider.Thumb index={0} disabled inputRef={first.ref} />
              <Slider.Thumb index={1} inputRef={second.ref} />
            </Slider.Control>
          </Slider.Root>
        </Field.Root>
        <Button type="submit">submit</Button>
      </Form>,
    );
    const submit = screen.getByText("submit");
    await fireEvent.press(submit);
    expect({
      first: first.call.mock.calls.length,
      second: second.call.mock.calls.length,
      third: third.call.mock.calls.length,
      control: control.call.mock.calls.length,
    }).toEqual({ first: 0, second: 1, third: 0, control: 0 });
    await sendFocus("focus", "third");
    await fireEvent.press(submit);
    expect(third.call).toHaveBeenCalledTimes(1);
    expect(second.call).toHaveBeenCalledTimes(1);
    expect(first.call).not.toHaveBeenCalled();
    expect(control.call).not.toHaveBeenCalled();
    expect(validate.mock.lastCall?.[0]).toEqual([20, 50, 80]);
    expect(onFormSubmit).not.toHaveBeenCalled();
  });

  it.each(["Field", "thumb"] as const)(
    "blurs only the focused thumb when disabled through the %s",
    async (target) => {
      const first = command("blur");
      const second = command("blur");
      const validate = jest.fn();
      const onValueCommitted = jest.fn();
      function App({ disabled = false }: { disabled?: boolean }) {
        return (
          <Field.Root
            disabled={disabled && target === "Field"}
            validationMode="onBlur"
            validate={validate}
            testID="field"
          >
            <Slider.Root value={[20, 50]} onValueCommitted={onValueCommitted}>
              <Slider.Control>
                <Slider.Thumb index={0} inputRef={first.ref} testID="first" />
                <Slider.Thumb
                  index={1}
                  disabled={disabled && target === "thumb"}
                  inputRef={second.ref}
                  testID="second"
                />
              </Slider.Control>
            </Slider.Root>
          </Field.Root>
        );
      }
      const { rerender } = await render(<App />);
      await sendFocus("focus", "second");
      expect(screen.getByTestId("field")).toHaveProp("data-focused", "");
      await rerender(<App disabled />);
      expect(first.call).not.toHaveBeenCalled();
      expect(second.call).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("field")).not.toHaveProp("data-focused");
      expect(onValueCommitted).not.toHaveBeenCalled();
      expect(validate).not.toHaveBeenCalled();
    },
  );

  it("validates only the accepted controlled single value when focus leaves", async () => {
    const validate = jest.fn((_value: unknown) => null);
    const onValueCommitted = jest.fn();
    function App() {
      const [value, setValue] = React.useState(30);
      return (
        <Field.Root validationMode="onBlur" validate={validate}>
          <Slider.Root
            value={value}
            onValueCommitted={onValueCommitted}
            onValueChange={(next, details) => {
              if (next === 31) details.cancel();
              else setValue(next as number);
            }}
          >
            <Slider.Control>
              <Slider.Thumb testID="single" />
            </Slider.Control>
          </Slider.Root>
        </Field.Root>
      );
    }
    await render(<App />);
    const thumb = screen.getByTestId("single");
    await sendFocus("focus", "single");
    await fireEvent(thumb, "accessibilityAction", { nativeEvent: { actionName: "increment" } });
    expect(thumb).toHaveAccessibilityValue({ now: 30 });
    expect(onValueCommitted).not.toHaveBeenCalled();
    await fireEvent(thumb, "accessibilityAction", { nativeEvent: { actionName: "decrement" } });
    expect(thumb).toHaveAccessibilityValue({ now: 29 });
    expect(onValueCommitted).toHaveBeenCalledTimes(1);
    expect(onValueCommitted).toHaveBeenCalledWith(
      29,
      expect.objectContaining({ reason: "input-change" }),
    );
    expect(validate).not.toHaveBeenCalled();
    await sendFocus("blur", "single");
    expect(validate).toHaveBeenCalledTimes(1);
    expect(validate.mock.lastCall?.[0]).toBe(29);
  });

  describe("controlled range blur", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("validates the latest controlled value only after leaving, even after a canceled change", async () => {
      const validate = jest.fn((_value: unknown) => null);
      const onValueChange = jest.fn((_, details: Slider.Root.ChangeEventDetails) =>
        details.cancel(),
      );
      const onValueCommitted = jest.fn();
      function App({ values }: { values: number[] }) {
        return (
          <Field.Root validationMode="onBlur" validate={validate}>
            <Slider.Root
              value={values}
              onValueChange={onValueChange}
              onValueCommitted={onValueCommitted}
            >
              <Slider.Control>
                <Slider.Thumb index={0} testID="first" />
                <Slider.Thumb index={1} testID="second" />
              </Slider.Control>
            </Slider.Root>
          </Field.Root>
        );
      }
      const { rerender } = await render(<App values={[20, 50]} />);
      await sendFocus("focus", "first");
      await sendFocus("focus", "second");
      await sendFocus("blur", "first");
      await advanceFrame();
      expect(validate).not.toHaveBeenCalled();
      await fireEvent(screen.getByTestId("second"), "accessibilityAction", {
        nativeEvent: { actionName: "increment" },
      });
      expect(onValueChange).toHaveBeenCalledWith(
        [20, 51],
        expect.objectContaining({ reason: "input-change", activeThumbIndex: 1 }),
      );
      expect(onValueCommitted).not.toHaveBeenCalled();
      expect(screen.getByTestId("second")).toHaveAccessibilityValue({ now: 50 });
      await sendFocus("blur", "second");
      await rerender(<App values={[25, 55]} />);
      expect(validate).not.toHaveBeenCalled();
      await advanceFrame();
      expect(validate).toHaveBeenCalledTimes(1);
      expect(validate.mock.lastCall?.[0]).toEqual([25, 55]);
    });

    it("discards an in-flight blur when disabled and validates a later exit after reenabling", async () => {
      const validate = jest.fn((_value: unknown) => null);
      const left = command("blur");
      function App({ disabled = false }: { disabled?: boolean }) {
        return (
          <Field.Root validationMode="onBlur" validate={validate}>
            <Slider.Root value={[20, 50]} disabled={disabled}>
              <Slider.Control>
                <Slider.Thumb index={0} testID="first" inputRef={left.ref} />
                <Slider.Thumb index={1} testID="second" />
              </Slider.Control>
            </Slider.Root>
          </Field.Root>
        );
      }
      const { rerender } = await render(<App />);
      await sendFocus("focus", "first");
      await sendFocus("blur", "first");
      await rerender(<App disabled />);
      await rerender(<App />);
      await advanceFrame();
      expect(left.call).not.toHaveBeenCalled();
      expect(validate).not.toHaveBeenCalled();
      await sendFocus("focus", "second");
      await sendFocus("blur", "second");
      await advanceFrame();
      expect(validate).toHaveBeenCalledTimes(1);
      expect(validate.mock.lastCall?.[0]).toEqual([20, 50]);
    });
  });
});
