import * as React from "react";
import { Text, View } from "react-native";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Slider } from "@rnbase-ui/react/slider";
import { NumberField } from "@rnbase-ui/react/number-field";
import { Form } from "@rnbase-ui/react/form";

function layout(width: number, height: number) {
  return { nativeEvent: { layout: { x: 0, y: 0, width, height } } };
}

function touch(x: number, y = 0, identifier = 0) {
  return { nativeEvent: { identifier, pageX: x, pageY: y, locationX: x, locationY: y } };
}

function action(actionName: "increment" | "decrement") {
  return { nativeEvent: { actionName } };
}

function text(value: string) {
  return { nativeEvent: { text: value, eventCount: 1, target: 1 } };
}

function key(key: string, modifiers = {}) {
  return {
    nativeEvent: { key, ...modifiers },
    preventDefault: jest.fn(),
    stopPropagation: jest.fn(),
  };
}

describe("Slider native range interaction", () => {
  // SliderRoot.test.tsx — value, precision, keyboard and format.
  it("steps from min, formats the adjustable value and commits each actual action", async () => {
    const change = jest.fn();
    const commit = jest.fn();
    await render(
      <Slider.Root
        name="size"
        defaultValue={0.25}
        min={0.05}
        max={1.05}
        step={0.1}
        locale="de-DE"
        format={{ minimumFractionDigits: 2 }}
        onValueChange={change}
        onValueCommitted={commit}
      >
        <Slider.Control>
          <Slider.Thumb aria-label="Size" />
        </Slider.Control>
        <Slider.Value />
      </Slider.Root>,
    );
    const thumb = screen.getByRole("adjustable", { name: "Size" });
    expect(thumb).toHaveAccessibilityValue({ min: 0.05, max: 1.05, now: 0.25, text: "0,25" });
    await fireEvent(thumb, "accessibilityAction", action("increment"));
    expect(thumb).toHaveAccessibilityValue({ now: 0.35, text: "0,35" });
    expect(change).toHaveBeenLastCalledWith(
      0.35,
      expect.objectContaining({
        activeThumbIndex: 0,
        reason: "input-change",
        event: expect.objectContaining({
          target: { name: "size", value: 0.35 },
        }),
      }),
    );
    await fireEvent(thumb, "keyDown", key("Home"));
    await fireEvent(thumb, "accessibilityAction", action("decrement"));
    expect(screen.getByText("0,05")).toBeOnTheScreen();
    expect(commit.mock.calls.map(([value, details]) => [value, details.reason])).toEqual([
      [0.35, "input-change"],
      [0.05, "keyboard"],
    ]);
  });

  it("honors controlled changes, cancellation, and each range thumb's bounds", async () => {
    const change = jest.fn((_value, details: Slider.Root.ChangeEventDetails) => {
      if (details.activeThumbIndex === 1) details.cancel();
    });
    const commit = jest.fn();
    const widget = (value: readonly number[]) => (
      <Slider.Root
        value={value}
        minStepsBetweenValues={2}
        onValueChange={change}
        onValueCommitted={commit}
      >
        <Slider.Control>
          <Slider.Thumb getAriaLabel={(index) => `Thumb ${index}`} />
          <Slider.Thumb getAriaLabel={(index) => `Thumb ${index}`} />
        </Slider.Control>
      </Slider.Root>
    );
    const { rerender } = await render(widget([15, 30]));
    const first = screen.getByRole("adjustable", { name: "Thumb 0" });
    const second = screen.getByRole("adjustable", { name: "Thumb 1" });
    expect(first).toHaveAccessibilityValue({ min: 0, max: 28, now: 15 });
    expect(second).toHaveAccessibilityValue({ min: 17, max: 100, now: 30 });
    await fireEvent(first, "keyDown", key("End"));
    await fireEvent(second, "accessibilityAction", action("increment"));
    expect(first).toHaveAccessibilityValue({ now: 15 });
    expect(commit).toHaveBeenCalledTimes(1);
    expect(commit).toHaveBeenCalledWith([28, 30], expect.objectContaining({ reason: "keyboard" }));
    await rerender(widget([28, 30]));
    expect(first).toHaveAccessibilityValue({ now: 28 });
    await fireEvent(first, "accessibilityAction", action("increment"));
    expect(change).toHaveBeenCalledTimes(2);
  });

  // SliderControl.test.tsx / SliderRoot.test.tsx — tap, three-thumb drag and minimum spacing.
  it("drags the middle thumb and pushes its neighbor on a measured track", async () => {
    const change = jest.fn();
    const commit = jest.fn();
    await render(
      <Slider.Root
        defaultValue={[20, 40, 60]}
        minStepsBetweenValues={5}
        onValueChange={change}
        onValueCommitted={commit}
      >
        <Slider.Control testID="control">
          <Slider.Track>
            <Slider.Indicator testID="indicator" />
          </Slider.Track>
          {[0, 1, 2].map((index) => (
            <Slider.Thumb key={index} index={index} testID={`thumb-${index}`} />
          ))}
        </Slider.Control>
      </Slider.Root>,
    );
    const control = screen.getByTestId("control");
    await fireEvent(control, "layout", layout(100, 20));
    for (const index of [0, 1, 2]) {
      await fireEvent(screen.getByTestId(`thumb-${index}`), "layout", layout(12, 12));
    }
    await fireEvent(control, "responderGrant", touch(40));
    expect(change).not.toHaveBeenCalled();
    await fireEvent(control, "responderMove", touch(65));
    expect(control.props["data-dragging"]).toBe("");
    expect(commit).not.toHaveBeenCalled();
    await fireEvent(control, "responderRelease", touch(65));
    expect(change).toHaveBeenLastCalledWith(
      [20, 65, 70],
      expect.objectContaining({
        activeThumbIndex: 1,
        reason: "drag",
      }),
    );
    expect(commit).toHaveBeenCalledWith([20, 65, 70], expect.objectContaining({ reason: "drag" }));
    expect(screen.getByTestId("indicator")).toHaveStyle({ start: "20%", width: "50%" });
    expect(control.props["data-dragging"]).toBeUndefined();
  });

  it("measures edge-aligned vertical thumbs and commits a track tap as an array", async () => {
    const commit = jest.fn();
    await render(
      <Slider.Root
        orientation="vertical"
        thumbAlignment="edge"
        defaultValue={[0]}
        onValueCommitted={commit}
      >
        <Slider.Control testID="control">
          <Slider.Track>
            <Slider.Indicator testID="indicator" />
          </Slider.Track>
          <Slider.Thumb testID="thumb" />
        </Slider.Control>
      </Slider.Root>,
    );
    const control = screen.getByTestId("control");
    const thumb = screen.getByTestId("thumb");
    await fireEvent(control, "layout", layout(20, 100));
    await fireEvent(thumb, "layout", layout(20, 20));
    expect(thumb).toHaveStyle({ bottom: 10 });
    await fireEvent(control, "responderGrant", touch(10, 50));
    await fireEvent(control, "responderRelease", touch(10, 50));
    expect(thumb).toHaveStyle({ bottom: 50 });
    expect(screen.getByTestId("indicator")).toHaveStyle({ bottom: 0, height: 50 });
    expect(commit).toHaveBeenCalledWith([50], expect.objectContaining({ reason: "track-press" }));
  });

  it("retains the last applied drag value when a later move is canceled", async () => {
    const commit = jest.fn();
    const change = jest.fn((next: number, details: Slider.Root.ChangeEventDetails) => {
      if (next > 40) details.cancel();
    });
    await render(
      <Slider.Root defaultValue={10} onValueChange={change} onValueCommitted={commit}>
        <Slider.Control testID="control">
          <Slider.Thumb testID="thumb" />
        </Slider.Control>
      </Slider.Root>,
    );
    const control = screen.getByTestId("control");
    const thumb = screen.getByTestId("thumb");
    await fireEvent(control, "layout", layout(100, 20));
    await fireEvent(thumb, "layout", layout(10, 10));
    await fireEvent(control, "responderGrant", touch(10));
    await fireEvent(control, "responderMove", touch(35));
    await fireEvent(control, "responderMove", touch(60));
    await fireEvent(control, "responderRelease", touch(60));
    expect(thumb).toHaveAccessibilityValue({ now: 35 });
    expect(commit).toHaveBeenCalledTimes(1);
    expect(commit).toHaveBeenCalledWith(35, expect.objectContaining({ reason: "drag" }));
  });
});

describe("NumberField native edits and scrubbing", () => {
  // NumberFieldInput.test.tsx — localized input, paste and canonical blur formatting.
  it("accepts bulk localized text, preserves edits and commits on blur", async () => {
    const change = jest.fn();
    const commit = jest.fn();
    await render(
      <NumberField.Root
        defaultValue={1}
        locale="de-DE"
        format={{ maximumFractionDigits: 2 }}
        onValueChange={change}
        onValueCommitted={commit}
      >
        <NumberField.Input testID="number" />
      </NumberField.Root>,
    );
    const input = screen.getByTestId("number");
    await fireEvent(input, "change", text("noise"));
    expect(input).toHaveDisplayValue("1");
    await fireEvent(input, "change", text("1234,507"));
    expect(input).toHaveDisplayValue("1234,507");
    expect(change).toHaveBeenLastCalledWith(
      1234.51,
      expect.objectContaining({ reason: "input-change" }),
    );
    expect(commit).not.toHaveBeenCalled();
    await fireEvent(input, "blur", { nativeEvent: { target: 1 } });
    expect(input).toHaveDisplayValue("1.234,51");
    expect(commit).toHaveBeenLastCalledWith(
      1234.51,
      expect.objectContaining({ reason: "input-blur" }),
    );
  });

  it("steps from full precision and honors cancellation and steppers", async () => {
    const change = jest.fn((_value, details: NumberField.Root.ChangeEventDetails) => {
      if (details.reason === "decrement-press") details.cancel();
    });
    const commit = jest.fn();
    await render(
      <NumberField.Root
        defaultValue={0.12345}
        step={0.00001}
        onValueChange={change}
        onValueCommitted={commit}
      >
        <NumberField.Input testID="number" />
        <NumberField.Decrement>
          <Text>−</Text>
        </NumberField.Decrement>
        <NumberField.Increment>
          <Text>+</Text>
        </NumberField.Increment>
      </NumberField.Root>,
    );
    const input = screen.getByTestId("number");
    expect(input).toHaveDisplayValue("0.123");
    await fireEvent(input, "accessibilityAction", action("increment"));
    expect(commit).toHaveBeenLastCalledWith(
      0.12346,
      expect.objectContaining({ reason: "keyboard" }),
    );
    await userEvent.setup().press(screen.getByRole("button", { name: "Decrease" }));
    expect(change).toHaveBeenLastCalledWith(
      0.12345,
      expect.objectContaining({ reason: "decrement-press" }),
    );
    expect(commit).toHaveBeenCalledTimes(1);
    await userEvent.setup().press(screen.getByRole("button", { name: "Increase" }));
    expect(commit).toHaveBeenLastCalledWith(
      0.12347,
      expect.objectContaining({ reason: "increment-press" }),
    );
  });

  it("steps from dirty text when the controlled value lags behind", async () => {
    const change = jest.fn();
    const commit = jest.fn();
    await render(
      <NumberField.Root value={4} step={2} onValueChange={change} onValueCommitted={commit}>
        <NumberField.Input testID="number" />
      </NumberField.Root>,
    );
    const input = screen.getByTestId("number");
    await fireEvent(input, "change", text("10"));
    expect(input).toHaveDisplayValue("10");
    await fireEvent(input, "accessibilityAction", action("increment"));
    expect(change).toHaveBeenLastCalledWith(12, expect.objectContaining({ reason: "keyboard" }));
    expect(commit).toHaveBeenLastCalledWith(12, expect.objectContaining({ reason: "keyboard" }));
    expect(input).toHaveDisplayValue("4");
  });

  // NumberFieldScrubArea.test.tsx — direction, sensitivity, state and commit on release.
  it("scrubs on its configured axis and commits only after release", async () => {
    const change = jest.fn();
    const commit = jest.fn();
    await render(
      <NumberField.Root defaultValue={10} step={2} onValueChange={change} onValueCommitted={commit}>
        <NumberField.ScrubArea testID="scrub" direction="vertical" pixelSensitivity={3}>
          <NumberField.ScrubAreaCursor>
            <View />
          </NumberField.ScrubAreaCursor>
        </NumberField.ScrubArea>
        <NumberField.Input testID="number" />
      </NumberField.Root>,
    );
    const scrub = screen.getByTestId("scrub");
    await fireEvent(scrub, "responderGrant", touch(5, 10));
    expect(scrub.props["data-scrubbing"]).toBe("");
    await fireEvent(scrub, "responderMove", touch(20, 10));
    expect(change).not.toHaveBeenCalled();
    await fireEvent(scrub, "responderMove", touch(20, 6));
    expect(screen.getByTestId("number")).toHaveDisplayValue("18");
    expect(change).toHaveBeenCalledWith(18, expect.objectContaining({ reason: "scrub" }));
    expect(commit).not.toHaveBeenCalled();
    await fireEvent(scrub, "responderRelease", touch(20, 6));
    expect(commit).toHaveBeenCalledWith(18, expect.objectContaining({ reason: "scrub" }));
    expect(scrub.props["data-scrubbing"]).toBeUndefined();
  });

  it("repeats a held step and commits the last accepted tick once", async () => {
    jest.useFakeTimers();
    try {
      const commit = jest.fn();
      await render(
        <NumberField.Root defaultValue={1} onValueCommitted={commit}>
          <NumberField.Input testID="number" />
          <NumberField.Increment />
        </NumberField.Root>,
      );
      const button = screen.getByRole("button", { name: "Increase" });
      await fireEvent(button, "pressIn", touch(0));
      await act(async () => {
        jest.advanceTimersByTime(510);
      });
      await fireEvent(button, "pressOut", touch(0));
      await fireEvent.press(button, touch(0));
      expect(screen.getByTestId("number")).toHaveDisplayValue("3");
      expect(commit).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("checks step mismatch when submitting a native number field", async () => {
    const submit = jest.fn();
    const widget = (step: number | "any") => (
      <Form onFormSubmit={submit}>
        <NumberField.Root name="quantity" min={0} step={step}>
          <NumberField.Input testID="number" />
        </NumberField.Root>
      </Form>
    );
    const { rerender } = await render(widget(0.1));
    const input = screen.getByTestId("number");
    await fireEvent(input, "change", text("0.11"));
    const submitEvent = { ...text("0.11"), preventDefault: jest.fn() };
    await fireEvent(input, "submitEditing", submitEvent);
    expect(submit).not.toHaveBeenCalled();
    await rerender(widget("any"));
    await fireEvent(input, "submitEditing", submitEvent);
    expect(submit).toHaveBeenCalledWith({ quantity: 0.11 }, expect.anything());
  });
});
