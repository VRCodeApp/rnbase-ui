import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet, View } from "react-native";
import { Button } from "@rnbase-ui/react/button";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { Slider } from "@rnbase-ui/react/slider";

type Host = ReturnType<typeof screen.getByTestId>;

function TestSlider({
  range = false,
  disabledThumb = false,
  ...props
}: Slider.Root.Props & { range?: boolean; disabledThumb?: boolean }) {
  return (
    <Slider.Root thumbAlignment="edge-client-only" testID="root" {...props}>
      <Slider.Control testID="control">
        <Slider.Track>
          <Slider.Indicator testID="indicator" />
          <Slider.Thumb index={0} testID="thumb-0" />
          {range && <Slider.Thumb index={1} disabled={disabledThumb} testID="thumb-1" />}
        </Slider.Track>
      </Slider.Control>
    </Slider.Root>
  );
}

function control() {
  return screen.getByTestId("control");
}

function thumb(index = 0) {
  return screen.getByTestId(`thumb-${index}`);
}

function focusCommand() {
  const focus = jest.fn();
  return {
    focus,
    ref: (node: React.ComponentRef<typeof View> | null) => {
      if (node) Object.defineProperty(node, "focus", { configurable: true, value: focus });
    },
  };
}

async function layout(host: Host, width: number, height: number) {
  await fireEvent(host, "layout", { nativeEvent: { layout: { x: 0, y: 0, width, height } } });
}

function contact(x: number, y = 0, identifier = 1) {
  return { nativeEvent: { locationX: x, locationY: y, pageX: x, pageY: y, identifier } };
}

async function trackTap(x: number) {
  await fireEvent(control(), "responderGrant", contact(x));
  await fireEvent(control(), "responderRelease", contact(x));
}

async function adjust(host: Host, actionName: "increment" | "decrement" = "increment") {
  await fireEvent(host, "accessibilityAction", { nativeEvent: { actionName } });
}

async function keyDown(host: Host, key: string, shiftKey = false) {
  await fireEvent(host, "keyDown", {
    nativeEvent: { key, shiftKey },
    preventDefault() {},
    stopPropagation() {},
  });
}

async function settleFieldError() {
  await act(async () => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
}

describe("<Slider.Root />", () => {
  it("warns when max is not greater than min", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    await render(<TestSlider defaultValue={10} min={10} max={10} />);
    expect(warn).toHaveBeenCalledWith("Base UI: Slider `max` must be greater than `min`.");
  });

  it("should not break when initial value is out of range", async () => {
    const onValueChange = jest.fn();
    await render(
      <TestSlider range value={[19, 41]} min={20} max={40} onValueChange={onValueChange} />,
    );
    await layout(control(), 100, 10);
    expect(screen.getAllByRole("adjustable")).toHaveLength(2);
    expect(thumb()).toHaveAccessibilityValue({ now: 20 });
    expect(thumb(1)).toHaveAccessibilityValue({ now: 40 });
    await fireEvent(control(), "responderGrant", contact(100));
    await fireEvent(control(), "responderMove", contact(20));
    expect(onValueChange).toHaveBeenLastCalledWith([20, 24], expect.anything());
    await fireEvent(control(), "responderRelease", contact(20));
    await fireEvent(control(), "responderGrant", contact(0));
    await fireEvent(control(), "responderMove", contact(20));
    expect(onValueChange).toHaveBeenLastCalledWith([24, 40], expect.anything());
  });

  describe("rtl", () => {
    it("should handle RTL", async () => {
      const onValueChange = jest.fn((value) => value);
      await render(
        <DirectionProvider direction="rtl">
          <TestSlider value={30} onValueChange={onValueChange} />
        </DirectionProvider>,
      );
      expect(thumb()).toHaveStyle({ start: "30%" });
      await layout(control(), 100, 10);
      await fireEvent(control(), "responderGrant", contact(20));
      await fireEvent(control(), "responderMove", contact(22));
      expect(onValueChange).toHaveBeenCalledTimes(2);
      expect(onValueChange.mock.results.map(({ value }) => value)).toEqual([80, 78]);
    });
  });

  describe("prop: orientation", () => {
    it("should report the right position", async () => {
      const onValueChange = jest.fn();
      await render(
        <TestSlider orientation="vertical" defaultValue={20} onValueChange={onValueChange} />,
      );
      await layout(control(), 10, 100);
      await fireEvent(control(), "responderGrant", contact(0, 20));
      await fireEvent(control(), "responderMove", contact(0, 22));
      expect(onValueChange).toHaveBeenCalledTimes(2);
      expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([80, 78]);
    });
  });

  describe("prop: step", () => {
    async function measuredSteps(props: Slider.Root.Props, points: [number, number][]) {
      await render(<TestSlider {...props} />);
      const slider = thumb();
      await fireEvent(slider, "focus", { nativeEvent: {} });
      await layout(control(), 100, 10);
      expect(slider).toHaveAccessibilityValue({ now: props.defaultValue as number });
      const [[start], ...moves] = points;
      await fireEvent(control(), "responderGrant", contact(start));
      for (const [x, now] of moves) {
        await fireEvent(control(), "responderMove", contact(x));
        expect(slider).toHaveAccessibilityValue({ now });
      }
    }

    it("should round value to step precision", () =>
      measuredSteps({ defaultValue: 0.2, min: 0, max: 1, step: 0.1 }, [
        [20, 0.2],
        [80, 0.8],
        [40, 0.4],
      ]));

    it("should not fail to round value to step precision when step is very small", () =>
      measuredSteps({ defaultValue: 2e-8, min: 0, max: 1e-7, step: 1e-8 }, [
        [20, 2e-8],
        [80, 8e-8],
      ]));

    it("should not fail to round value to step precision when step is very small and negative", () =>
      measuredSteps({ defaultValue: -2e-8, min: -1e-7, max: 0, step: 1e-8 }, [
        [80, -2e-8],
        [20, -8e-8],
      ]));
  });

  describe("prop: max", () => {
    it("should reach right edge value", async () => {
      await render(<TestSlider defaultValue={90} min={6} max={108} step={10} />);
      await layout(control(), 100, 10);
      expect(thumb()).toHaveAccessibilityValue({ now: 90 });
      await fireEvent(control(), "responderGrant", contact(20));
      for (const [x, now] of [
        [100, 106],
        [200, 106],
        [50, 56],
        [-100, 6],
      ]) {
        await fireEvent(control(), "responderMove", contact(x));
        expect(thumb()).toHaveAccessibilityValue({ now });
      }
    });
  });

  describe("prop: disabled", () => {
    it("should not respond to drag events after becoming disabled", async () => {
      const onValueCommitted = jest.fn();
      const result = await render(
        <TestSlider defaultValue={0} onValueCommitted={onValueCommitted} />,
      );
      await layout(control(), 100, 10);
      await fireEvent(control(), "responderGrant", contact(21));
      expect(thumb()).toHaveAccessibilityValue({ now: 21 });
      expect(thumb()).toHaveProp("focusable", true);
      await result.rerender(
        <TestSlider defaultValue={0} disabled onValueCommitted={onValueCommitted} />,
      );
      expect(thumb()).toHaveProp("focusable", false);
      await fireEvent(control(), "responderMove", contact(30));
      await fireEvent(control(), "responderRelease", contact(30));
      expect(thumb()).toHaveAccessibilityValue({ now: 21 });
      expect(onValueCommitted).not.toHaveBeenCalled();
    });

    it("should not respond to drag events if disabled", async () => {
      await render(<TestSlider defaultValue={21} disabled />);
      await layout(control(), 100, 10);
      const shouldGrant = control().props.onStartShouldSetResponder;
      expect(shouldGrant(contact(21))).toBe(false);
      await fireEvent(control(), "responderGrant", contact(21));
      await fireEvent(control(), "responderMove", contact(30));
      await fireEvent(control(), "responderRelease", contact(30));
      expect(thumb()).toHaveAccessibilityValue({ now: 21 });
    });

    async function disabledDrag(verifyEnabled: boolean) {
      const onValueChange = jest.fn();
      await render(
        <TestSlider range disabledThumb defaultValue={[20, 80]} onValueChange={onValueChange} />,
      );
      await layout(control(), 100, 10);
      await layout(thumb(), 10, 10);
      await layout(thumb(1), 10, 10);
      expect(thumb(1)).toBeDisabled();
      await fireEvent(thumb(1), "responderGrant", contact(80));
      await fireEvent(control(), "responderMove", contact(40));
      await fireEvent(control(), "responderRelease", contact(40));
      expect(onValueChange).not.toHaveBeenCalled();
      if (verifyEnabled) expect(thumb()).toHaveAccessibilityValue({ now: 20 });
      expect(thumb(1)).toHaveAccessibilityValue({ now: 80 });
    }

    it("does not drag a thumb disabled via the `disabled` prop", () => disabledDrag(false));
    it("does not drag a disabled thumb with touch events", () => disabledDrag(true));
  });

  describe("events", () => {
    it("should call handlers", async () => {
      const onValueChange = jest.fn();
      const onValueCommitted = jest.fn();
      await render(
        <TestSlider value={0} onValueChange={onValueChange} onValueCommitted={onValueCommitted} />,
      );
      await layout(control(), 100, 10);
      await trackTap(10);
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenLastCalledWith(
        10,
        expect.objectContaining({ activeThumbIndex: 0 }),
      );
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
      expect(onValueCommitted).toHaveBeenLastCalledWith(
        10,
        expect.objectContaining({ reason: "track-press" }),
      );
      await fireEvent(thumb(), "focus", { nativeEvent: {} });
      await adjust(thumb());
      expect(onValueChange).toHaveBeenCalledTimes(2);
      expect(onValueCommitted).toHaveBeenCalledTimes(2);
      expect(onValueCommitted).toHaveBeenLastCalledWith(
        1,
        expect.objectContaining({ reason: "input-change" }),
      );
    });

    it("should support touch events", async () => {
      const onValueChange = jest.fn();
      await render(<TestSlider range defaultValue={[20, 30]} onValueChange={onValueChange} />);
      await layout(control(), 100, 10);
      for (const [start, end] of [
        [20, 21],
        [21, 22],
        [22, 22.1],
      ]) {
        await fireEvent(control(), "responderGrant", contact(start));
        await fireEvent(control(), "responderMove", contact(end));
        await fireEvent(control(), "responderRelease", contact(end));
      }
      expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([
        [21, 30],
        [22, 30],
      ]);
    });

    it("should only listen to changes from the same touchpoint", async () => {
      const onValueChange = jest.fn();
      const onValueCommitted = jest.fn();
      await render(
        <TestSlider value={0} onValueChange={onValueChange} onValueCommitted={onValueCommitted} />,
      );
      await layout(control(), 100, 10);
      const owner = contact(0).nativeEvent;
      const second = contact(40, 0, 2).nativeEvent;
      await fireEvent(control(), "responderGrant", {
        nativeEvent: { ...owner, changedTouches: [owner], touches: [owner] },
      });
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onValueCommitted).not.toHaveBeenCalled();
      const shouldGrant = control().props.onStartShouldSetResponder;
      expect(
        shouldGrant({
          nativeEvent: { ...second, changedTouches: [second], touches: [owner, second] },
        }),
      ).toBe(false);
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onValueCommitted).not.toHaveBeenCalled();
      const movedOwner = contact(1).nativeEvent;
      await fireEvent(control(), "responderMove", {
        nativeEvent: { ...movedOwner, changedTouches: [movedOwner], touches: [movedOwner, second] },
      });
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueCommitted).not.toHaveBeenCalled();
      const movedSecond = contact(41, 0, 2).nativeEvent;
      await fireEvent(control(), "responderMove", {
        nativeEvent: {
          ...movedSecond,
          changedTouches: [movedSecond],
          touches: [movedOwner, movedSecond],
        },
      });
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueCommitted).not.toHaveBeenCalled();
      const endedOwner = contact(2).nativeEvent;
      await fireEvent(control(), "responderEnd", {
        nativeEvent: { ...endedOwner, changedTouches: [endedOwner], touches: [movedSecond] },
      });
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
      expect(onValueCommitted).toHaveBeenCalledWith(1, expect.objectContaining({ reason: "drag" }));
    });
  });

  describe("prop: onValueCommitted", () => {
    it.each(["touch", "pen"])("commits a %s track tap", async (pointerType) => {
      const onValueCommitted = jest.fn();
      function App() {
        const [value, setValue] = React.useState(0);
        return (
          <TestSlider
            value={value}
            onValueChange={(next) => setValue(next as number)}
            onValueCommitted={onValueCommitted}
          />
        );
      }
      await render(<App />);
      await layout(control(), 100, 10);
      const pointer = { nativeEvent: { pointerType, pointerId: 1, pageX: 50 } };
      await fireEvent(control(), "pointerDown", pointer);
      await fireEvent(control(), "responderGrant", contact(50));
      await fireEvent(control(), "pointerUp", pointer);
      await fireEvent(control(), "responderRelease", contact(50));
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
      expect(onValueCommitted).toHaveBeenCalledWith(
        50,
        expect.objectContaining({ reason: "track-press" }),
      );
    });

    it.each(["mouse", "pen", "touch"])(
      "handles a touch press normally after a cancelled %s gesture",
      async (pointerType) => {
        const onValueChange = jest.fn();
        const onValueCommitted = jest.fn();
        let preventPointerDown = false;
        const onPointerDown = jest.fn((event: { preventDefault: () => void }) => {
          if (preventPointerDown) event.preventDefault();
        });
        await render(
          <Slider.Root
            defaultValue={0}
            thumbAlignment="edge-client-only"
            onValueChange={onValueChange}
            onValueCommitted={onValueCommitted}
          >
            <Slider.Control testID="control" onPointerDown={onPointerDown}>
              <Slider.Thumb />
            </Slider.Control>
          </Slider.Root>,
        );
        await layout(control(), 100, 10);
        const pointer = { nativeEvent: { pointerType, pointerId: 1, pageX: 50 } };
        await fireEvent(control(), "pointerDown", pointer);
        await fireEvent(control(), "responderGrant", contact(50));
        expect(onValueChange.mock.lastCall?.[0]).toBe(50);
        await fireEvent(control(), "pointerCancel", pointer);
        await fireEvent(control(), "responderTerminate", contact(50));
        onValueCommitted.mockClear();

        preventPointerDown = true;
        const preventDefault = jest.fn();
        const touch = {
          nativeEvent: { pointerType: "touch", pointerId: 2, pageX: 30 },
          preventDefault,
        };
        await fireEvent(control(), "pointerDown", touch);
        expect(preventDefault).toHaveBeenCalledTimes(1);
        await fireEvent(control(), "responderGrant", contact(30, 0, 2));
        expect(onValueChange.mock.lastCall?.[0]).toBe(30);
        await fireEvent(control(), "pointerUp", touch);
        await fireEvent(control(), "responderRelease", contact(30, 0, 2));
        expect(onValueCommitted).toHaveBeenCalledTimes(1);
        expect(onValueCommitted).toHaveBeenCalledWith(
          30,
          expect.objectContaining({ reason: "track-press" }),
        );
      },
    );

    it.each(["touch", "pen"])(
      "does not change the value on a %s tap on the thumb",
      async (pointerType) => {
        const onValueChange = jest.fn();
        await render(<TestSlider defaultValue={100} step={3} onValueChange={onValueChange} />);
        await layout(control(), 100, 10);
        await layout(thumb(), 10, 10);
        const pointer = { nativeEvent: { pointerType, pointerId: 1, pageX: 100 } };
        await fireEvent(thumb(), "pointerDown", pointer);
        await fireEvent(thumb(), "responderGrant", contact(100));
        await fireEvent(thumb(), "pointerUp", pointer);
        await fireEvent(control(), "responderRelease", contact(100));
        expect(onValueChange).not.toHaveBeenCalled();
      },
    );

    it("single value", async () => {
      const onValueCommitted = jest.fn();
      await render(<TestSlider defaultValue={0} onValueCommitted={onValueCommitted} />);
      await layout(control(), 100, 10);
      await trackTap(10);
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
      expect(onValueCommitted).toHaveBeenLastCalledWith(
        10,
        expect.objectContaining({ reason: "track-press" }),
      );
      await fireEvent(thumb(), "focus", { nativeEvent: {} });
      await adjust(thumb());
      expect(onValueCommitted).toHaveBeenCalledTimes(2);
      expect(onValueCommitted).toHaveBeenLastCalledWith(
        11,
        expect.objectContaining({ reason: "input-change" }),
      );
    });
  });

  describe("prop: onValueChange", () => {
    it("keeps the original pressed thumb after a canceled swap and commits the next accepted move", async () => {
      const onValueChange = jest.fn((value, details: Slider.Root.ChangeEventDetails) => {
        if (Array.isArray(value) && value[1] === 70) details.cancel();
      });
      const onValueCommitted = jest.fn();
      await render(
        <Field.Root testID="field">
          <TestSlider
            range
            defaultValue={[20, 40]}
            thumbCollisionBehavior="swap"
            onValueChange={onValueChange}
            onValueCommitted={onValueCommitted}
          />
        </Field.Root>,
      );
      await layout(control(), 100, 10);
      await fireEvent(thumb(), "focus", { nativeEvent: {} });
      expect(screen.getByTestId("field")).toHaveProp("data-focused", "");
      await fireEvent(thumb(), "responderGrant", contact(20));
      await fireEvent(control(), "responderMove", contact(70));
      expect(screen.getByTestId("field")).toHaveProp("data-focused", "");
      expect(onValueChange.mock.lastCall?.[1].activeThumbIndex).toBe(1);
      expect(thumb()).toHaveAccessibilityValue({ now: 20 });
      expect(thumb(1)).toHaveAccessibilityValue({ now: 40 });
      await fireEvent(control(), "responderMove", contact(30));
      await fireEvent(control(), "responderRelease", contact(30));
      expect(onValueChange).toHaveBeenLastCalledWith(
        [30, 40],
        expect.objectContaining({ activeThumbIndex: 0 }),
      );
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
      expect(onValueCommitted).toHaveBeenCalledWith(
        [30, 40],
        expect.objectContaining({ reason: "drag" }),
      );
    });

    it("is not called when clicking on the thumb", async () => {
      const onValueChange = jest.fn();
      await render(<TestSlider defaultValue={50} onValueChange={onValueChange} />);
      await layout(control(), 100, 10);
      await layout(thumb(), 10, 10);
      await fireEvent(thumb(), "responderGrant", contact(51));
      expect(onValueChange).not.toHaveBeenCalled();
    });
  });

  describe("Form", () => {
    it("clears external errors on change", async () => {
      await render(
        <Form errors={{ test: "test" }}>
          <Field.Root name="test">
            <TestSlider defaultValue={50} />
            <Field.Error testID="error" />
          </Field.Root>
        </Form>,
      );
      expect(thumb()).toHaveProp("data-invalid", "");
      expect(screen.getByTestId("error")).toHaveTextContent("test");
      await settleFieldError();
      await fireEvent(thumb(), "focus", { nativeEvent: {} });
      await keyDown(thumb(), "ArrowRight", true);
      expect(thumb()).not.toHaveProp("data-invalid");
      expect(screen.queryByTestId("error")).toBeNull();
      await settleFieldError();
    });

    describe("form submission", () => {
      async function submitValue(value: number | number[]) {
        const onFormSubmit = jest.fn();
        await render(
          <Form onFormSubmit={onFormSubmit}>
            <Field.Root name="slider">
              <TestSlider
                range={Array.isArray(value)}
                defaultValue={value}
                format={{ style: "currency", currency: "USD" }}
              />
            </Field.Root>
            <Button type="submit">Submit</Button>
          </Form>,
        );
        await fireEvent.press(screen.getByRole("button", { name: "Submit" }));
        expect(onFormSubmit).toHaveBeenCalledTimes(1);
        expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ slider: value });
      }

      it("should include the slider value", () => submitValue(25));
      it("should include range slider value", () => submitValue([25, 50]));

      it("submits to an external form when `form` is provided", async () => {
        const onFormSubmit = jest.fn();
        await render(
          <>
            <Form id="external-form" onFormSubmit={onFormSubmit}>
              <Button type="submit">Submit</Button>
            </Form>
            <TestSlider name="slider" form="external-form" defaultValue={25} />
          </>,
        );
        await fireEvent.press(screen.getByRole("button", { name: "Submit" }));
        expect(onFormSubmit).toHaveBeenCalledTimes(1);
        expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ slider: 25 });
      });
    });
  });

  describe("Field", () => {
    it("Slider.Label focuses slider on click", async () => {
      const thumb = focusCommand();
      await render(
        <Slider.Root>
          <Slider.Label testID="label">Volume</Slider.Label>
          <Slider.Control>
            <Slider.Thumb inputRef={thumb.ref} />
          </Slider.Control>
        </Slider.Root>,
      );
      await fireEvent.press(screen.getByTestId("label"));
      expect(thumb.focus).toHaveBeenCalledTimes(1);
    });

    it("Slider.Label does not focus a thumb on click for range sliders", async () => {
      const low = focusCommand();
      const high = focusCommand();
      await render(
        <Slider.Root defaultValue={[20, 80]}>
          <Slider.Label testID="label">Price range</Slider.Label>
          <Slider.Control>
            <Slider.Track>
              <Slider.Thumb inputRef={low.ref} aria-label="Minimum price" />
              <Slider.Thumb inputRef={high.ref} aria-label="Maximum price" />
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      );
      await fireEvent.press(screen.getByTestId("label"));
      expect(low.focus).not.toHaveBeenCalled();
      expect(high.focus).not.toHaveBeenCalled();
    });

    it("Field.Description", async () => {
      await render(
        <Field.Root>
          <Slider.Root testID="slider" aria-describedby="external-description">
            <Slider.Control />
          </Slider.Root>
          <Field.Description testID="description">Volume description</Field.Description>
        </Field.Root>,
      );
      const descriptionId = screen.getByTestId("description").props.nativeID;
      expect(descriptionId).toEqual(expect.any(String));
      expect(screen.getByTestId("slider")).toHaveProp(
        "aria-describedby",
        `external-description ${descriptionId}`,
      );
    });

    it("should receive name prop from Field.Root", async () => {
      const onValueChange = jest.fn();
      await render(
        <Field.Root name="field-slider">
          <TestSlider onValueChange={onValueChange} />
        </Field.Root>,
      );
      await adjust(thumb());
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          event: expect.objectContaining({ target: { name: "field-slider", value: 1 } }),
        }),
      );
    });

    it("[data-dirty]", async () => {
      await render(
        <Field.Root>
          <TestSlider />
        </Field.Root>,
      );
      const root = screen.getByTestId("root");
      expect(root).not.toHaveProp("data-dirty");
      await adjust(thumb());
      expect(root).toHaveProp("data-dirty", "");
    });

    it("[data-dirty] with a range value", async () => {
      await render(
        <Field.Root>
          <TestSlider range defaultValue={[20, 40]} step={10} />
        </Field.Root>,
      );
      const root = screen.getByTestId("root");
      expect(root).not.toHaveProp("data-dirty");
      await adjust(thumb(1));
      expect(thumb(1)).toHaveAccessibilityValue({ now: 50 });
      expect(root).toHaveProp("data-dirty", "");
      await adjust(thumb(1), "decrement");
      expect(thumb(1)).toHaveAccessibilityValue({ now: 40 });
      expect(root).not.toHaveProp("data-dirty");
    });

    describe("prop: validate", () => {
      it("validationMode=onSubmit", async () => {
        await render(
          <Form>
            <Field.Root validate={(value) => (Number(value) > 90 ? "error" : null)}>
              <TestSlider defaultValue={99} />
              <Field.Error testID="error" />
            </Field.Root>
            <Button type="submit">submit</Button>
          </Form>,
        );
        const root = screen.getByTestId("root");
        const expectValid = () => {
          expect(thumb()).not.toHaveProp("data-invalid");
          expect(screen.queryByTestId("error")).toBeNull();
        };
        const expectInvalid = () => {
          expect(thumb()).toHaveProp("data-invalid", "");
          expect(screen.getByTestId("error")).toHaveTextContent("error");
        };
        await layout(control(), 100, 10);
        expectValid();
        await adjust(thumb(), "decrement");
        expect(thumb()).toHaveAccessibilityValue({ now: 98 });
        expectValid();
        await fireEvent.press(screen.getByText("submit"));
        expectInvalid();
        expect(root).toHaveProp("data-invalid", "");
        await settleFieldError();
        await trackTap(10);
        expectValid();
        expect(root).not.toHaveProp("data-invalid");
        expect(root).toHaveProp("data-valid", "");
        expect(thumb()).toHaveProp("data-valid", "");
        await settleFieldError();
        await trackTap(94);
        expectInvalid();
        await settleFieldError();
        await trackTap(12);
        expectValid();
        await settleFieldError();
      });

      it("validationMode=onBlur", async () => {
        await render(
          <Field.Root
            validationMode="onBlur"
            validate={(value) => (Number(value) > 1 ? "error" : null)}
          >
            <TestSlider step={2} />
            <Field.Error testID="error" />
          </Field.Root>,
        );
        expect(thumb()).not.toHaveProp("data-invalid");
        await adjust(thumb());
        expect(thumb()).toHaveAccessibilityValue({ now: 2 });
        expect(thumb()).not.toHaveProp("data-invalid");
        await fireEvent(thumb(), "blur", { nativeEvent: {} });
        expect(thumb()).toHaveProp("data-invalid", "");
        expect(screen.getByTestId("error")).toHaveTextContent("error");
        await settleFieldError();
      });

      it("validationMode=onChange", async () => {
        await render(
          <Field.Root
            validationMode="onChange"
            validate={(value) => (Number(value) === 1 ? "error" : null)}
          >
            <TestSlider defaultValue={0} />
          </Field.Root>,
        );
        expect(thumb()).not.toHaveProp("data-invalid");
        await adjust(thumb());
        expect(thumb()).toHaveProp("data-invalid", "");
      });

      async function validateKeyChange(range: boolean) {
        const validate = jest.fn();
        await render(
          <Field.Root validationMode="onChange" validate={validate}>
            <TestSlider range={range} defaultValue={range ? [0, 5] : 0} />
          </Field.Root>,
        );
        await fireEvent(thumb(), "focus", { nativeEvent: {} });
        await keyDown(thumb(), "ArrowRight");
        expect(validate).toHaveBeenCalledTimes(1);
        expect(validate.mock.lastCall?.[0]).toEqual(range ? [1, 5] : 1);
      }

      it("validates once when changed by the user", () => validateKeyChange(false));
      it("validates once with an array value for range sliders when changed by the user", () =>
        validateKeyChange(true));

      it("revalidates when the controlled value changes externally", async () => {
        const validate = jest.fn((value: unknown) => (Number(value) === 5 ? "error" : null));
        function App() {
          const [value, setValue] = React.useState(0);
          return (
            <>
              <Field.Root validationMode="onChange" validate={validate} name="volume">
                <TestSlider value={value} onValueChange={(next) => setValue(next as number)} />
              </Field.Root>
              <Button onClick={() => setValue(5)}>Set externally</Button>
            </>
          );
        }
        await render(<App />);
        expect(thumb()).not.toHaveProp("data-invalid");
        const initial = validate.mock.calls.length;
        await fireEvent.press(screen.getByText("Set externally"));
        expect(validate).toHaveBeenCalledTimes(initial + 1);
        expect(validate.mock.lastCall?.[0]).toBe(5);
        expect(thumb()).toHaveProp("data-invalid", "");
      });

      it("does not call validate on change when validationMode is omitted", async () => {
        const validate = jest.fn();
        await render(
          <Form>
            <Field.Root validate={validate}>
              <TestSlider defaultValue={50} />
            </Field.Root>
            <Button type="submit">submit</Button>
          </Form>,
        );
        expect(validate).not.toHaveBeenCalled();
        await layout(control(), 100, 10);
        await fireEvent(control(), "responderGrant", contact(10));
        await fireEvent(control(), "responderRelease", contact(30));
        expect(thumb()).toHaveAccessibilityValue({ now: 10 });
        expect(validate).not.toHaveBeenCalled();
      });
    });
  });
});

describe("<Slider.Thumb />", () => {
  describe("events", () => {
    describe("change", () => {
      it("does not change the value beyond min and max", async () => {
        const onValueChange = jest.fn();
        await render(
          <TestSlider
            defaultValue={50}
            min={40}
            max={60}
            step={30}
            onValueChange={onValueChange}
          />,
        );
        const slider = thumb();
        expect(slider).toHaveAccessibilityValue({ now: 50 });
        await adjust(slider, "decrement");
        expect(slider).toHaveAccessibilityValue({ now: 40 });
        expect(onValueChange).toHaveBeenCalledTimes(1);
        await adjust(slider, "decrement");
        expect(onValueChange).toHaveBeenCalledTimes(1);
        await adjust(slider);
        expect(slider).toHaveAccessibilityValue({ now: 60 });
        expect(onValueChange).toHaveBeenCalledTimes(2);
        await adjust(slider);
        expect(onValueChange).toHaveBeenCalledTimes(2);
      });

      it("handles non-integer values", async () => {
        const onValueChange = jest.fn();
        const options = { min: -100, max: 100, step: 1e-8, onValueChange };
        const { rerender } = await render(<TestSlider {...options} value={50} />);
        expect(thumb()).toHaveAccessibilityValue({ now: 50 });
        for (const [current, next] of [
          [51.09999999, 51.1],
          [4e-8, 5e-8],
          [9e-8, 1e-7],
        ]) {
          await rerender(<TestSlider {...options} value={current} />);
          await adjust(thumb());
          expect(onValueChange).toHaveBeenLastCalledWith(
            next,
            expect.objectContaining({ reason: "input-change" }),
          );
          await rerender(<TestSlider {...options} value={next} />);
          expect(thumb()).toHaveAccessibilityValue({ now: next });
        }
      });
    });
  });

  describe("prop: thumbAlignment", () => {
    function startGap() {
      const style = StyleSheet.flatten(thumb().props.style);
      return Number(style.start) + style.transform[0].translateX;
    }

    it("recomputes inset positions when the control resizes", async () => {
      await render(<TestSlider defaultValue={0} thumbAlignment="edge" />);
      await layout(thumb(), 40, 10);
      await layout(control(), 200, 10);
      expect(startGap()).toBeCloseTo(0);
      await layout(control(), 600, 10);
      expect(startGap()).toBeCloseTo(0);
    });

    it("recomputes inset positions when the value changes", async () => {
      await render(<TestSlider defaultValue={0} thumbAlignment="edge" />);
      await layout(thumb(), 40, 10);
      await layout(control(), 200, 10);
      expect(startGap()).toBeCloseTo(0);
      await fireEvent(thumb(), "focus", { nativeEvent: {} });
      await keyDown(thumb(), "End");
      expect(thumb()).toHaveAccessibilityValue({ now: 100 });
      expect(200 - (startGap() + 40)).toBeCloseTo(0);
    });

    async function verifyInsetBecomesVisible(strict: boolean, range: boolean) {
      function App() {
        const [visible, setVisible] = React.useState(false);
        return (
          <>
            <Button onClick={() => setVisible(true)}>show</Button>
            <View style={{ display: visible ? "flex" : "none" }}>
              <TestSlider
                range={range}
                defaultValue={range ? [30, 70] : 30}
                thumbAlignment="edge"
              />
            </View>
          </>
        );
      }
      await render(
        strict ? (
          <React.StrictMode>
            <App />
          </React.StrictMode>
        ) : (
          <App />
        ),
      );
      const indicator = screen.getByTestId("indicator", { includeHiddenElements: true });
      const start = screen.getByTestId("thumb-0", { includeHiddenElements: true });
      const end = range ? screen.getByTestId("thumb-1", { includeHiddenElements: true }) : null;
      expect(start).not.toBeVisible();
      expect(indicator).not.toBeVisible();
      if (end) expect(end).not.toBeVisible();
      await fireEvent.press(screen.getByRole("button", { name: "show" }));
      await layout(control(), 100, 10);
      await layout(start, 10, 10);
      if (end) await layout(end, 10, 10);
      expect(start).toBeVisible();
      expect(start).toHaveStyle({ start: 32 });
      expect(indicator).toBeVisible();
      if (end) {
        expect(end).toBeVisible();
        expect(end).toHaveStyle({ start: 68 });
        expect(indicator).toHaveStyle({ start: 32, width: 36 });
      } else {
        expect(indicator).toHaveStyle({ start: 0, width: 32 });
      }
    }

    it.each([{ strict: true }, { strict: false }])(
      "recomputes inset positions when the slider becomes visible (strict: $strict)",
      ({ strict }) => verifyInsetBecomesVisible(strict, false),
    );
    it.each([{ strict: true }, { strict: false }])(
      "recomputes range inset positions when the slider becomes visible (strict: $strict)",
      ({ strict }) => verifyInsetBecomesVisible(strict, true),
    );
  });

  describe("positioning styles", () => {
    describe("positions the thumb when dragged", () => {
      async function drag(start: number, moves: number[], end: number) {
        await fireEvent(control(), "responderGrant", contact(start));
        for (const x of moves) await fireEvent(control(), "responderMove", contact(x));
        await fireEvent(control(), "responderRelease", contact(end));
      }

      it("single thumb", async () => {
        await render(<TestSlider thumbAlignment="center" />);
        await layout(control(), 1000, 10);
        await fireEvent(control(), "responderGrant", contact(20));
        for (let repeat = 0; repeat < 3; repeat++)
          await fireEvent(control(), "responderMove", contact(199));
        expect(thumb()).toHaveStyle({ start: "20%" });
        await fireEvent(control(), "responderRelease", contact(0));
        expect(thumb()).toHaveStyle({ start: "20%" });
      });

      it("multiple thumbs", async () => {
        await render(<TestSlider range defaultValue={[20, 40]} thumbAlignment="center" />);
        await layout(control(), 1000, 10);
        await fireEvent(control(), "responderGrant", contact(400));
        for (let repeat = 0; repeat < 3; repeat++)
          await fireEvent(control(), "responderMove", contact(699));
        expect(thumb(1)).toHaveStyle({ start: "70%" });
        await fireEvent(control(), "responderRelease", contact(0));
        expect(thumb()).toHaveStyle({ start: "20%" });
        expect(thumb(1)).toHaveStyle({ start: "70%" });
      });

      describe("prop: thumbCollisionBehavior", () => {
        async function verifyCollision(
          behavior: Slider.Root.Props["thumbCollisionBehavior"],
          next: number,
          values: number[],
        ) {
          await render(
            <TestSlider
              range
              defaultValue={[20, 40]}
              thumbCollisionBehavior={behavior}
              thumbAlignment="center"
            />,
          );
          await layout(control(), 1000, 10);
          await drag(200, [next], next);
          expect(
            screen.getAllByRole("adjustable").map((part) => part.props.accessibilityValue.now),
          ).toEqual(values);
        }

        it('prevents thumbs from passing each other when set to "none"', () =>
          verifyCollision("none", 600, [40, 40]));
        it('pushes adjacent thumbs forward when set to "push"', () =>
          verifyCollision("push", 650, [65, 65]));
        it('allows thumbs to swap when set to "swap"', () =>
          verifyCollision("swap", 700, [40, 70]));

        it("maintains minimum steps between values when swapping", async () => {
          await render(
            <Slider.Root
              defaultValue={[20, 40, 60]}
              minStepsBetweenValues={10}
              thumbCollisionBehavior="swap"
              thumbAlignment="center"
            >
              <Slider.Control testID="control">
                <Slider.Thumb index={0} />
                <Slider.Thumb index={1} />
                <Slider.Thumb index={2} />
              </Slider.Control>
            </Slider.Root>,
          );
          await layout(control(), 1000, 10);
          await drag(200, [500, 550, 800], 800);
          expect(
            screen.getAllByRole("adjustable").map((part) => part.props.accessibilityValue.now),
          ).toEqual([30, 50, 80]);
        });
      });
    });

    function expectPosition(host: Host, percentage: number) {
      const { start } = StyleSheet.flatten(host.props.style);
      expect(start).toEqual(expect.stringMatching(/%$/));
      expect(Number.parseFloat(start)).toBeCloseTo(percentage);
    }

    describe("positions the thumb when the controlled value changes externally", () => {
      async function verifyExternalChange(initial: number | number[], changed: number | number[]) {
        function App() {
          const [value, setValue] = React.useState(initial);
          return (
            <>
              <Button onClick={() => setValue(changed)}>Update</Button>
              <TestSlider range={Array.isArray(initial)} value={value} thumbAlignment="center" />
            </>
          );
        }
        await render(<App />);
        await layout(control(), 100, 10);
        const thumbs = screen.getAllByRole("adjustable");
        [initial].flat().forEach((value, index) => expectPosition(thumbs[index], value));
        await fireEvent.press(screen.getByRole("button", { name: "Update" }));
        [changed].flat().forEach((value, index) => expectPosition(thumbs[index], value));
      }

      it("single thumb", () => verifyExternalChange(20, 55));
      it("multiple thumbs", () => verifyExternalChange([20, 50], [33, 72]));
    });

    it("thumb should not go out of bounds when the controlled value goes out of bounds", async () => {
      function App() {
        const [value, setValue] = React.useState(50);
        return (
          <>
            <Button onClick={() => setValue(119.9)}>max</Button>
            <Button onClick={() => setValue(-7.31)}>min</Button>
            <TestSlider value={value} thumbAlignment="center" />
          </>
        );
      }
      await render(<App />);
      await layout(control(), 100, 10);
      expectPosition(thumb(), 50);
      await fireEvent.press(screen.getByRole("button", { name: "max" }));
      expectPosition(thumb(), 100);
      await fireEvent.press(screen.getByRole("button", { name: "min" }));
      expectPosition(thumb(), 0);
    });
  });
});

describe("<Slider.Control />", () => {
  it("degrades safely when a custom render function drops the control ref", async () => {
    const onValueChange = jest.fn();
    const { unmount } = await render(
      <Slider.Root defaultValue={20} onValueChange={onValueChange}>
        <Slider.Control testID="control" render={(props) => <View {...props} ref={null} />}>
          <Slider.Thumb />
        </Slider.Control>
      </Slider.Root>,
    );
    await fireEvent(control(), "responderGrant", contact(80));
    expect(onValueChange).not.toHaveBeenCalled();
    await unmount();
  });
});

describe("<Slider.Label />", () => {
  it("focuses the registered thumb when composed within a Field", async () => {
    const thumb = focusCommand();
    const unrelated = focusCommand();
    await render(
      <Field.Root>
        <Slider.Root defaultValue={50}>
          <Slider.Label testID="label">Volume</Slider.Label>
          <Slider.Control>
            <View
              accessibilityRole="adjustable"
              accessibilityLabel="Unrelated range"
              focusable
              ref={unrelated.ref}
            />
            <Slider.Thumb inputRef={thumb.ref} testID="registered-thumb" />
          </Slider.Control>
        </Slider.Root>
      </Field.Root>,
    );
    expect(screen.getByTestId("registered-thumb")).toHaveProp("accessibilityLabelledBy", [
      screen.getByTestId("label").props.nativeID,
    ]);
    await fireEvent.press(screen.getByTestId("label"));
    expect(thumb.focus).toHaveBeenCalledTimes(1);
    expect(unrelated.focus).not.toHaveBeenCalled();
  });

  it("does nothing when a Field slider has no thumb to focus", async () => {
    const control = focusCommand();
    const unrelated = focusCommand();
    await render(
      <>
        <Field.Root testID="field">
          <Slider.Root defaultValue={50}>
            <Slider.Label testID="label">Volume</Slider.Label>
            <Slider.Control ref={control.ref} />
          </Slider.Root>
        </Field.Root>
        <View focusable ref={unrelated.ref} />
      </>,
    );
    await fireEvent.press(screen.getByTestId("label"));
    expect(control.focus).not.toHaveBeenCalled();
    expect(unrelated.focus).not.toHaveBeenCalled();
    expect(screen.getByTestId("field")).not.toHaveProp("data-focused");
  });
});
