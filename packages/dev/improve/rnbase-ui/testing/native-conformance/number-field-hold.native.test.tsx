import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { NumberField } from "@rnbase-ui/react/number-field";

const settleDelay = 50;
const startDelay = 400;
const repeatDelay = 60;

function touch(x = 0, y = 0, released = false) {
  const contact = { identifier: 1, pageX: x, pageY: y, locationX: x, locationY: y, target: 1 };
  return {
    currentTarget: {
      measure: (callback: (...metrics: number[]) => void) => callback(0, 0, 40, 40, 0, 0),
    },
    nativeEvent: { ...contact, touches: released ? [] : [contact], changedTouches: [contact] },
    persist() {},
  };
}

async function tick(duration: number) {
  await act(async () => {
    jest.advanceTimersByTime(duration);
  });
}

async function renderStepper(
  role: "Increase" | "Decrease" = "Increase",
  cancel = false,
  boundaries: { min?: number; max?: number } = {},
) {
  const onValueChange = jest.fn((_value, details: NumberField.Root.ChangeEventDetails) => {
    if (cancel) details.cancel();
  });
  const onValueCommitted = jest.fn();
  await render(
    <NumberField.Root
      defaultValue={0}
      {...boundaries}
      onValueChange={onValueChange}
      onValueCommitted={onValueCommitted}
    >
      <NumberField.Input testID="input" />
      <NumberField.Increment />
      <NumberField.Decrement />
    </NumberField.Root>,
  );
  return {
    button: screen.getByRole("button", { name: role }),
    input: screen.getByTestId("input"),
    onValueChange,
    onValueCommitted,
  };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe("<NumberField.Increment />", () => {
  describe("press and hold", () => {
    it("treats a touch press with several small moves as a tap", async () => {
      const { button, input, onValueChange, onValueCommitted } = await renderStepper();

      await fireEvent(button, "responderGrant", touch());
      for (const x of [1, 2, 3]) await fireEvent(button, "responderMove", touch(x));
      await tick(settleDelay);
      await tick(startDelay);

      expect(input).toHaveDisplayValue("0");
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onValueCommitted).not.toHaveBeenCalled();

      await fireEvent(button, "responderRelease", touch(3, 0, true));
      expect(input).toHaveDisplayValue("1");
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
      expect(onValueCommitted).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ reason: "increment-press" }),
      );
    });

    it("starts the hold once a touch press settles and ignores the compatibility click", async () => {
      const { button, input, onValueChange, onValueCommitted } = await renderStepper();

      await fireEvent(button, "responderGrant", touch());
      expect(input).toHaveDisplayValue("0");
      await tick(settleDelay);
      expect(input).toHaveDisplayValue("1");
      await tick(startDelay);
      await tick(repeatDelay);
      await tick(repeatDelay);
      expect(input).toHaveDisplayValue("3");
      expect(onValueCommitted).not.toHaveBeenCalled();

      await fireEvent(button, "responderRelease", touch(0, 0, true));
      const release = touch(0, 0, true);
      await fireEvent(button, "click", {
        ...release,
        nativeEvent: { ...release.nativeEvent, pointerType: "touch" },
      });
      await tick(repeatDelay);
      expect(input).toHaveDisplayValue("3");
      expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([1, 2, 3]);
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
      expect(onValueCommitted).toHaveBeenCalledWith(
        3,
        expect.objectContaining({ reason: "increment-press" }),
      );
    });

    it("does not start the hold when the touch moves like a scroll", async () => {
      const { button, input, onValueChange, onValueCommitted } = await renderStepper();

      await fireEvent(button, "responderGrant", touch());
      await fireEvent(button, "responderMove", touch(0, 20));
      await tick(settleDelay);
      await tick(startDelay);
      await tick(repeatDelay);
      expect(input).toHaveDisplayValue("0");

      await fireEvent(button, "responderTerminate", touch(0, 20, true));
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onValueCommitted).not.toHaveBeenCalled();
    });
  });
});

describe("NumberField native responder release", () => {
  it.each(["Increase", "Decrease"] as const)(
    "commits a quick %s tap once before Pressable's delayed press-out",
    async (role) => {
      const { button, input, onValueChange, onValueCommitted } = await renderStepper(role);
      const value = role === "Increase" ? 1 : -1;
      await fireEvent(button, "responderGrant", touch());
      await tick(settleDelay - 1);
      expect(onValueChange).not.toHaveBeenCalled();
      await fireEvent(button, "responderRelease", touch(0, 0, true));
      expect(input).toHaveDisplayValue(String(value));
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
      await tick(startDelay + repeatDelay);
      expect(input).toHaveDisplayValue(String(value));
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
    },
  );

  it("keeps a canceled decrement hold from committing or repeating on release", async () => {
    const { button, input, onValueChange, onValueCommitted } = await renderStepper(
      "Decrease",
      true,
    );
    await fireEvent(button, "responderGrant", touch());
    await tick(settleDelay + startDelay + repeatDelay);
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith(
      -1,
      expect.objectContaining({ reason: "decrement-press" }),
    );
    await fireEvent(button, "responderRelease", touch(0, 0, true));
    expect(input).toHaveDisplayValue("0");
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueCommitted).not.toHaveBeenCalled();
  });
});

describe("useNumberFieldStepperButton", () => {
  const steppers = [
    {
      name: "Increment",
      role: "Increase",
      boundary: 1,
      props: { max: 1 },
      reason: "increment-press",
    },
    {
      name: "Decrement",
      role: "Decrease",
      boundary: -1,
      props: { min: -1 },
      reason: "decrement-press",
    },
  ] as const;

  describe.each(steppers)("<$name />", ({ role, boundary, props, reason }) => {
    describe("press and hold", () => {
      async function holdToBoundary() {
        const stepper = await renderStepper(role, false, props);
        await fireEvent(stepper.button, "responderGrant", touch());
        await tick(settleDelay);
        expect(stepper.input).toHaveDisplayValue(String(boundary));
        expect(stepper.onValueChange).toHaveBeenCalledTimes(1);
        await tick(startDelay + repeatDelay * 3);
        return stepper;
      }

      it("stops calling onValueChange once the boundary is reached", async () => {
        const { button, input, onValueChange } = await holdToBoundary();
        expect(input).toHaveDisplayValue(String(boundary));
        expect(onValueChange).toHaveBeenCalledTimes(1);
        await fireEvent(button, "responderRelease", touch(0, 0, true));
        expect(button).toBeDisabled();
      });

      it("commits on release after a hold reaches the boundary", async () => {
        const { button, onValueCommitted } = await holdToBoundary();
        expect(onValueCommitted).not.toHaveBeenCalled();
        await fireEvent(button, "responderRelease", touch(0, 0, true));
        expect(button).toBeDisabled();
        expect(onValueCommitted).toHaveBeenCalledTimes(1);
        expect(onValueCommitted).toHaveBeenCalledWith(
          boundary,
          expect.objectContaining({ reason }),
        );
      });
    });
  });
});
