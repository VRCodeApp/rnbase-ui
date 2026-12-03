import * as React from "react";
import { View } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { NumberField } from "@rnbase-ui/react/number-field";

const settleDelay = 50;
const startDelay = 400;
const repeatDelay = 60;

function mouse(button = 0, buttons = 1, pointerId = 1) {
  return { nativeEvent: { pointerType: "mouse", pointerId, button, buttons } };
}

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

function compatibilityTouchClick(button: Awaited<ReturnType<typeof renderStepper>>["button"]) {
  const release = touch(0, 0, true);
  return fireEvent(button, "click", {
    ...release,
    nativeEvent: { ...release.nativeEvent, pointerType: "touch" },
  });
}

async function tick(duration: number) {
  await act(async () => {
    jest.advanceTimersByTime(duration);
  });
}

async function renderStepper(
  role: "Increase" | "Decrease" = "Increase",
  cancel = false,
  rootProps: NumberField.Root.Props = {},
  buttonDisabled = false,
) {
  const onValueChange = jest.fn((_value, details: NumberField.Root.ChangeEventDetails) => {
    if (cancel) details.cancel();
  });
  const onValueCommitted = jest.fn();
  const Stepper = role === "Increase" ? NumberField.Increment : NumberField.Decrement;
  function Example({ disabled, mounted = true }: { disabled?: boolean; mounted?: boolean }) {
    return (
      <NumberField.Root
        defaultValue={0}
        {...rootProps}
        disabled={disabled}
        onValueChange={onValueChange}
        onValueCommitted={onValueCommitted}
      >
        <NumberField.Input testID="input" />
        {mounted && <Stepper disabled={buttonDisabled} />}
      </NumberField.Root>
    );
  }
  const { rerender } = await render(<Example />);
  return {
    button: screen.getByRole("button", { name: role }),
    input: screen.getByTestId("input"),
    onValueChange,
    onValueCommitted,
    setDisabled: (disabled: boolean) => rerender(<Example disabled={disabled} />),
    removeStepper: () => rerender(<Example mounted={false} />),
  };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe("<NumberField.Increment />", () => {
  describe("press and hold", () => {
    it("stops the hold on release when an ancestor stops pointerup propagation", async () => {
      const stopPropagation = jest.fn();
      const onValueCommitted = jest.fn();
      await render(
        <View testID="ancestor" onPointerUp={(event) => event.stopPropagation()}>
          <NumberField.Root defaultValue={0} onValueCommitted={onValueCommitted}>
            <NumberField.Increment />
            <NumberField.Input testID="input" />
          </NumberField.Root>
        </View>,
      );
      const button = screen.getByRole("button", { name: "Increase" });
      const input = screen.getByTestId("input");
      await fireEvent(button, "responderGrant", touch());
      await fireEvent(button, "pointerDown", mouse());
      expect(input).toHaveDisplayValue("1");

      await fireEvent(screen.getByTestId("ancestor"), "pointerUp", {
        ...mouse(0, 0),
        stopPropagation,
      });
      expect(stopPropagation).toHaveBeenCalledTimes(1);
      await fireEvent(button, "responderRelease", touch(0, 0, true));
      expect(onValueCommitted).not.toHaveBeenCalled();
      await fireEvent(button, "touchEnd", touch(0, 0, true));
      await tick(startDelay + repeatDelay * 2);
      expect(input).toHaveDisplayValue("1");
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
    });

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
      await compatibilityTouchClick(button);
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

  it("places the caret at the end of the input when a mouse press focuses it", async () => {
    const commands: Array<[string, ...number[]]> = [];
    const { button, input } = await renderStepper("Increase", false, {
      defaultValue: 100,
      inputRef(host) {
        if (!host) return;
        Object.defineProperties(host, {
          setSelection: {
            configurable: true,
            value: (start: number, end: number) => commands.push(["selection", start, end]),
          },
          focus: { configurable: true, value: () => commands.push(["focus"]) },
        });
      },
    });
    await fireEvent(button, "pointerDown", mouse());
    expect(input).toHaveDisplayValue("101");
    expect(commands).toEqual([
      ["selection", input.props.value.length, input.props.value.length],
      ["focus"],
    ]);
  });
});

describe("<NumberField />", () => {
  describe("prop: onValueCommitted", () => {
    it("fires once per press-release even after mouseleave/mouseenter during a hold", async () => {
      const { button, input, onValueCommitted } = await renderStepper();
      await fireEvent(button, "responderGrant", touch());
      await fireEvent(button, "pointerDown", mouse());
      await fireEvent(button, "pointerLeave", mouse(-1));
      await fireEvent(button, "pointerEnter", mouse(-1));
      await fireEvent(button, "pointerUp", mouse(0, 0));
      await fireEvent(button, "responderRelease", touch(0, 0, true));
      await tick(startDelay + repeatDelay * 2);
      expect(input).toHaveDisplayValue("1");
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
    });
  });

  describe("prop: largeStep", () => {
    it("should not use the `largeStep` prop if no longer holding the shift key", async () => {
      const { button, input, onValueCommitted } = await renderStepper("Increase", false, {
        defaultValue: 5,
        largeStep: 5,
      });
      const shifted = { nativeEvent: { ...mouse().nativeEvent, shiftKey: true } };
      await fireEvent(button, "pointerDown", shifted);
      expect(input).toHaveDisplayValue("10");
      await fireEvent(button, "pointerUp", mouse(0, 0));
      await fireEvent(button, "pointerDown", shifted);
      expect(input).toHaveDisplayValue("15");
      await fireEvent(button, "pointerUp", mouse(0, 0));
      await fireEvent(button, "pointerDown", mouse());
      expect(input).toHaveDisplayValue("16");
      await fireEvent(button, "pointerUp", mouse(0, 0));
      expect(onValueCommitted.mock.calls.map(([value]) => value)).toEqual([10, 15, 16]);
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
      name: "NumberField.Increment",
      role: "Increase",
      Stepper: NumberField.Increment,
      step: 1,
      boundary: 10,
      props: { defaultValue: 9, max: 10 },
      reason: "increment-press",
    },
    {
      name: "NumberField.Decrement",
      role: "Decrease",
      Stepper: NumberField.Decrement,
      step: -1,
      boundary: -10,
      props: { defaultValue: -9, min: -10 },
      reason: "decrement-press",
    },
  ] as const;

  describe.each(steppers)("<$name />", ({ role, Stepper, step, boundary, props, reason }) => {
    describe("dirty input", () => {
      it("ignores non-primary pointer buttons", async () => {
        const { input, button, onValueChange, onValueCommitted } = await renderStepper(
          role,
          false,
          { value: 0 },
        );
        await fireEvent(input, "focus", { nativeEvent: {} });
        await fireEvent(input, "change", { nativeEvent: { text: "100" } });
        onValueChange.mockClear();
        await fireEvent(button, "responderGrant", touch());
        await fireEvent(button, "pointerDown", mouse(1, 4));
        await tick(settleDelay + startDelay + repeatDelay);
        await fireEvent(button, "pointerUp", mouse(1, 0));
        await fireEvent(button, "responderRelease", touch(0, 0, true));
        expect(input).toHaveDisplayValue("100");
        expect(onValueChange).not.toHaveBeenCalled();
        expect(onValueCommitted).not.toHaveBeenCalled();
      });

      it("steps when input is dirty but not blurred (pointerdown)", async () => {
        const { button, input, onValueChange, onValueCommitted } = await renderStepper(role);
        await fireEvent(input, "focus", { nativeEvent: {} });
        await fireEvent(input, "change", { nativeEvent: { text: "100" } });
        expect(input).toHaveDisplayValue("100");
        onValueChange.mockClear();
        await fireEvent(button, "responderGrant", touch());
        await tick(settleDelay);
        expect(input).toHaveDisplayValue(String(100 + step));
        expect(onValueChange).toHaveBeenCalledTimes(1);
        expect(onValueChange).toHaveBeenCalledWith(100 + step, expect.objectContaining({ reason }));
        expect(onValueCommitted).not.toHaveBeenCalled();
        await fireEvent(button, "responderRelease", touch(0, 0, true));
        expect(onValueCommitted).toHaveBeenCalledTimes(1);
        expect(onValueCommitted).toHaveBeenCalledWith(
          100 + step,
          expect.objectContaining({ reason }),
        );
      });
    });

    describe("touch", () => {
      it("treats pen pointer as touch-like", async () => {
        const focus = jest.fn();
        const { input, button } = await renderStepper(role, false, {
          inputRef(host) {
            if (host) Object.defineProperty(host, "focus", { configurable: true, value: focus });
          },
        });
        await fireEvent(button, "responderGrant", touch());
        await fireEvent(button, "pointerDown", {
          nativeEvent: { ...mouse().nativeEvent, pointerType: "pen" },
        });
        expect(input).toHaveDisplayValue("0");
        expect(focus).not.toHaveBeenCalled();
        await tick(settleDelay);
        expect(input).toHaveDisplayValue(String(step));
        expect(focus).not.toHaveBeenCalled();
      });

      it.each([
        { order: "click before touchend", clickFirst: true },
        { order: "touchend before click", clickFirst: false },
      ])("always steps on quick touch ($order, before TOUCH_TIMEOUT)", async ({ clickFirst }) => {
        const { button, input, onValueChange, onValueCommitted } = await renderStepper(role);
        async function tap() {
          await fireEvent(button, "responderGrant", touch());
          if (clickFirst) await compatibilityTouchClick(button);
          await fireEvent(button, "responderRelease", touch(0, 0, true));
          if (!clickFirst) await compatibilityTouchClick(button);
          await tick(settleDelay);
        }
        await tap();
        expect(input).toHaveDisplayValue(String(step));
        await tap();
        expect(input).toHaveDisplayValue(String(step * 2));
        expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([step, step * 2]);
        expect(onValueCommitted.mock.calls.map(([value]) => value)).toEqual([step, step * 2]);
      });

      it("fires onValueCommitted once on first soft tap (touch)", async () => {
        const { button, input, onValueCommitted } = await renderStepper(role);
        await fireEvent(button, "responderGrant", touch());
        await fireEvent(button, "responderRelease", touch(0, 0, true));
        await tick(300);
        await compatibilityTouchClick(button);
        expect(input).toHaveDisplayValue(String(step));
        expect(onValueCommitted).toHaveBeenCalledTimes(1);
        expect(onValueCommitted).toHaveBeenCalledWith(step, expect.objectContaining({ reason }));
      });
    });

    describe("press and hold", () => {
      async function startMouseHold() {
        const fixture = await renderStepper(role);
        await fireEvent(fixture.button, "pointerDown", mouse());
        expect(fixture.input).toHaveDisplayValue(String(step));
        await tick(startDelay + repeatDelay * 3);
        expect(fixture.input).toHaveDisplayValue(String(step * 4));
        return fixture;
      }

      it("stops stepping after mouseleave", async () => {
        const { button, input, onValueCommitted } = await startMouseHold();
        await fireEvent(button, "pointerLeave", mouse(-1));
        await tick(repeatDelay);
        expect(input).toHaveDisplayValue(String(step * 4));
        expect(onValueCommitted).not.toHaveBeenCalled();
      });

      it("starts stepping again after mouseleave then mouseenter", async () => {
        const { button, input } = await startMouseHold();
        await fireEvent(button, "pointerLeave", mouse(-1));
        await tick(repeatDelay);
        expect(input).toHaveDisplayValue(String(step * 4));
        await fireEvent(button, "pointerEnter", mouse(-1));
        await tick(repeatDelay);
        expect(input).toHaveDisplayValue(String(step * 5));
      });

      it("does not start stepping again after mouseleave then mouseenter after pointerup", async () => {
        const { button, input, onValueCommitted } = await startMouseHold();
        await fireEvent(button, "pointerUp", mouse(0, 0));
        await tick(repeatDelay);
        expect(input).toHaveDisplayValue(String(step * 4));
        await fireEvent(button, "pointerLeave", mouse(-1, 0));
        await tick(repeatDelay);
        expect(input).toHaveDisplayValue(String(step * 4));
        await fireEvent(button, "pointerEnter", mouse(-1, 0));
        await tick(repeatDelay);
        expect(input).toHaveDisplayValue(String(step * 4));
        expect(onValueCommitted).toHaveBeenCalledTimes(1);
      });

      it("cancels an active mouse press-and-hold interaction when disabled", async () => {
        const { button, input, setDisabled } = await renderStepper(role);
        await fireEvent(button, "pointerDown", mouse());
        expect(input).toHaveDisplayValue(String(step));
        await setDisabled(true);
        await tick(startDelay + repeatDelay * 2);
        expect(input).toHaveDisplayValue(String(step));
        await setDisabled(false);
        await fireEvent(button, "pointerLeave", mouse(-1));
        await fireEvent(button, "pointerEnter", mouse(-1));
        await tick(repeatDelay);
        expect(input).toHaveDisplayValue(String(step));
      });

      it("removes the global release listener when unmounted during a hold", async () => {
        const { button, input, onValueChange, onValueCommitted, removeStepper } =
          await renderStepper(role);
        const schedule = jest.spyOn(globalThis, "setTimeout");
        const cancel = jest.spyOn(globalThis, "clearTimeout");
        await fireEvent(button, "pointerDown", mouse());
        expect(input).toHaveDisplayValue(String(step));
        const repeatTimer =
          schedule.mock.results[
            schedule.mock.calls.findIndex(([, delay]) => delay === startDelay + repeatDelay)
          ];
        expect(repeatTimer).toBeDefined();
        await removeStepper();
        expect(cancel).toHaveBeenCalledWith(repeatTimer.value);
        await tick(startDelay + repeatDelay * 2);
        expect(input).toHaveDisplayValue(String(step));
        expect(onValueChange).toHaveBeenCalledTimes(1);
        expect(onValueCommitted).not.toHaveBeenCalled();
      });

      it("steps continuously when holding pointerdown", async () => {
        const { button, input, onValueChange, onValueCommitted } = await renderStepper(role);
        await fireEvent(button, "responderGrant", touch());
        await tick(settleDelay);
        expect(input).toHaveDisplayValue(String(step));
        await tick(startDelay + repeatDelay * 3);
        expect(input).toHaveDisplayValue(String(step * 4));
        expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([
          step,
          step * 2,
          step * 3,
          step * 4,
        ]);
        expect(onValueCommitted).not.toHaveBeenCalled();
        await fireEvent(button, "responderRelease", touch(0, 0, true));
        await tick(repeatDelay);
        expect(input).toHaveDisplayValue(String(step * 4));
        expect(onValueChange).toHaveBeenCalledTimes(4);
        expect(onValueCommitted).toHaveBeenCalledTimes(1);
      });

      it("does not step twice with pointerdown and click", async () => {
        const { button, input, onValueChange, onValueCommitted } = await renderStepper(role);
        await fireEvent(button, "responderGrant", touch());
        await tick(settleDelay);
        await fireEvent(button, "responderRelease", touch(0, 0, true));
        await compatibilityTouchClick(button);
        expect(input).toHaveDisplayValue(String(step));
        expect(onValueChange).toHaveBeenCalledTimes(1);
        expect(onValueCommitted).toHaveBeenCalledTimes(1);
        expect(onValueCommitted).toHaveBeenCalledWith(step, expect.objectContaining({ reason }));
      });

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

      it("does not commit a stale value when the first hold tick is canceled after dirty input", async () => {
        let cancelStep = false;
        const onValueCommitted = jest.fn();
        const attempted = jest.fn();
        function Controlled() {
          const [value, setValue] = React.useState<number | null>(0);
          return (
            <NumberField.Root
              value={value}
              onValueCommitted={onValueCommitted}
              onValueChange={(next, details) => {
                attempted(next);
                if (cancelStep) details.cancel();
                else setValue(next);
              }}
            >
              <NumberField.Input testID="input" />
              <Stepper />
              <Button onClick={() => setValue(10)}>External</Button>
            </NumberField.Root>
          );
        }
        await render(<Controlled />);
        const input = screen.getByTestId("input");
        const button = screen.getByRole("button", { name: role });
        await fireEvent.press(button);
        expect(onValueCommitted).toHaveBeenCalledWith(step, expect.objectContaining({ reason }));
        await fireEvent.press(screen.getByRole("button", { name: "External" }));
        expect(input).toHaveDisplayValue("10");
        await fireEvent(input, "focus", { nativeEvent: {} });
        await fireEvent(input, "change", { nativeEvent: { text: "-" } });
        expect(input).toHaveDisplayValue("-");
        cancelStep = true;
        attempted.mockClear();
        await fireEvent(button, "responderGrant", touch());
        await tick(settleDelay + startDelay + repeatDelay);
        await fireEvent(button, "responderRelease", touch(0, 0, true));
        expect(attempted.mock.calls).toEqual([[10 + step]]);
        expect(onValueCommitted).toHaveBeenCalledTimes(1);
        expect(input).toHaveDisplayValue("-");
        expect(input).toHaveAccessibilityValue({ now: 10 });
      });

      it("cancels the compatibility click from a touch press when disabled", async () => {
        const { button, input, onValueChange, onValueCommitted, setDisabled } =
          await renderStepper(role);
        await fireEvent(button, "responderGrant", touch());
        await setDisabled(true);
        await setDisabled(false);
        await fireEvent(button, "responderRelease", touch(0, 0, true));
        await compatibilityTouchClick(button);
        await tick(settleDelay + startDelay + repeatDelay);
        expect(input).toHaveDisplayValue("0");
        expect(onValueChange).not.toHaveBeenCalled();
        expect(onValueCommitted).not.toHaveBeenCalled();

        await fireEvent(button, "responderGrant", touch());
        await fireEvent(button, "responderRelease", touch(0, 0, true));
        expect(input).toHaveDisplayValue(String(step));
        expect(onValueChange).toHaveBeenCalledTimes(1);
        expect(onValueCommitted).toHaveBeenCalledTimes(1);
      });
    });

    describe("disabled and read-only states", () => {
      it("does not step when the button is disabled", async () => {
        const { button, input, onValueChange, onValueCommitted } = await renderStepper(
          role,
          false,
          {},
          true,
        );
        expect(button).toBeDisabled();
        expect(input).toHaveDisplayValue("0");
        await fireEvent(button, "responderGrant", touch());
        await tick(settleDelay + startDelay + repeatDelay);
        expect(onValueChange).not.toHaveBeenCalled();
        expect(onValueCommitted).not.toHaveBeenCalled();
        expect(input).toHaveDisplayValue("0");
      });
    });
  });
});
