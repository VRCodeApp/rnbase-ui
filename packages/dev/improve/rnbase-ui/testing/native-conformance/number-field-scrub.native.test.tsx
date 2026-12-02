import * as React from "react";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { NumberField } from "@rnbase-ui/react/number-field";

function contact(x = 0, count = 1) {
  const primary = { identifier: 1, pageX: x, pageY: 0, locationX: x, locationY: 0, target: 1 };
  return {
    nativeEvent: {
      ...primary,
      touches: Array.from({ length: count }, (_, index) => ({ ...primary, identifier: index + 1 })),
      changedTouches: [primary],
    },
  };
}

async function renderScrubber({
  sensitivity,
  ...rootProps
}: NumberField.Root.Props & { sensitivity?: number } = {}) {
  function Fixture({ show = true }: { show?: boolean }) {
    return (
      <NumberField.Root defaultValue={0} {...rootProps} testID="root">
        <NumberField.Input testID="number" />
        {show && <NumberField.ScrubArea testID="scrub" pixelSensitivity={sensitivity} />}
      </NumberField.Root>
    );
  }

  const { rerender } = await render(<Fixture />);
  const scrub = screen.getByTestId("scrub");
  return {
    scrub,
    root: screen.getByTestId("root"),
    input: screen.getByTestId("number"),
    start: () => fireEvent(scrub, "responderGrant", contact()),
    move: (x: number) => fireEvent(scrub, "responderMove", contact(x)),
    release: (x: number) => fireEvent(scrub, "responderRelease", contact(x, 0)),
    removeScrubber: () => rerender(<Fixture show={false} />),
  };
}

describe("<NumberField.ScrubArea />", () => {
  it("has presentation role", async () => {
    const { scrub } = await renderScrubber();
    expect(scrub).toHaveProp("role", "presentation");
  });

  describe("touch input", () => {
    it("blocks scrolling for a single-touch scrub", async () => {
      const { scrub, start } = await renderScrubber();
      expect(scrub.props.onStartShouldSetResponder(contact())).toBe(true);
      await start();
      expect(scrub.props.onResponderTerminationRequest(contact())).toBe(false);
    });

    it("leaves multi-touch gestures such as pinch-zoom to the browser", async () => {
      const { scrub, start, root } = await renderScrubber();
      expect(scrub.props.onStartShouldSetResponder(contact(0, 2))).toBe(false);
      await start();
      expect(scrub.props.onResponderTerminationRequest(contact(0, 2))).toBe(true);
      await fireEvent(scrub, "responderMove", contact(2, 2));
      expect(root).not.toHaveProp("data-scrubbing");
    });
  });

  describe("pointerdown guards", () => {
    it("does not start scrubbing when the field is read-only", async () => {
      const { scrub, root, input, move } = await renderScrubber({ readOnly: true });
      expect(scrub.props.onStartShouldSetResponder(contact())).toBe(false);
      await move(10);
      expect(root).not.toHaveProp("data-scrubbing");
      expect(input).toHaveDisplayValue("0");
    });
  });

  it("should increment or decrement the value when scrubbing with the pointer", async () => {
    const { input, start, move } = await renderScrubber();
    await start();
    await move(-10);
    expect(input).toHaveDisplayValue("-10");
    await move(-5);
    expect(input).toHaveDisplayValue("-5");
    await move(-7);
    expect(input).toHaveDisplayValue("-7");
  });

  it("clears the root scrubbing state when the scrub area unmounts mid-scrub", async () => {
    const onValueCommitted = jest.fn();
    const { root, start, move, removeScrubber } = await renderScrubber({ onValueCommitted });
    await start();
    await move(-10);
    expect(root).toHaveProp("data-scrubbing", "");
    await removeScrubber();
    expect(root).not.toHaveProp("data-scrubbing");
    expect(onValueCommitted).not.toHaveBeenCalled();
  });

  it("syncs the visible input value when scrubbing after pasting", async () => {
    const onValueChange = jest.fn();
    const { input, start, move } = await renderScrubber({ defaultValue: 10, onValueChange });
    await fireEvent(input, "focus", { nativeEvent: {} });
    await userEvent.setup().paste(input, "20");
    expect(input).toHaveDisplayValue("20");
    expect(onValueChange.mock.lastCall?.[0]).toBe(20);
    await start();
    await move(2);
    expect(input).toHaveDisplayValue("22");
    expect(onValueChange.mock.lastCall?.[0]).toBe(22);
  });

  it("calls onValueChange while scrubbing and onValueCommitted on pointerup", async () => {
    const onValueChange = jest.fn();
    const onValueCommitted = jest.fn();
    const { start, move, release } = await renderScrubber({ onValueChange, onValueCommitted });
    await start();
    await move(3);
    expect(onValueChange).toHaveBeenCalledWith(3, expect.objectContaining({ reason: "scrub" }));
    expect(onValueCommitted).not.toHaveBeenCalled();
    await release(3);
    expect(onValueCommitted).toHaveBeenCalledTimes(1);
    expect(onValueCommitted).toHaveBeenCalledWith(
      onValueChange.mock.lastCall?.[0],
      expect.objectContaining({ reason: "scrub" }),
    );
  });

  it("ignores pointer movement once the scrub has ended", async () => {
    const { input, start, move, release } = await renderScrubber();
    await start();
    await move(10);
    expect(input).toHaveDisplayValue("10");
    await release(10);
    await move(20);
    expect(input).toHaveDisplayValue("10");
  });

  describe("prop: pixelSensitivity", () => {
    it("does not change the value for a zero-distance move when sensitivity is 0", async () => {
      const onValueChange = jest.fn();
      const { input, start, move } = await renderScrubber({
        defaultValue: 3.5,
        step: 1,
        snapOnStep: true,
        sensitivity: 0,
        onValueChange,
      });
      await start();
      await move(0);
      expect(input).toHaveDisplayValue("3.5");
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it("should only increment if the pointer movement was greater than or equal to the value", async () => {
      const { input, start, move } = await renderScrubber({ sensitivity: 5 });
      await start();
      for (const x of [-2, 0, 1, 2, 3, 4]) {
        await move(x);
        expect(input).toHaveDisplayValue("0");
      }
      for (const [x, expected] of [
        [5, "1"],
        [10, "6"],
        [6, "6"],
        [5, "5"],
      ] as const) {
        await move(x);
        expect(input).toHaveDisplayValue(expected);
      }
    });
  });
});
