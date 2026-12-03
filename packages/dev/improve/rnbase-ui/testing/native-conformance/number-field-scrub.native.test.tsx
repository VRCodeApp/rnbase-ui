import * as React from "react";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Pressable, Text } from "react-native";
import { NumberField } from "@rnbase-ui/react/number-field";
import { createResponderDispatcher, Target, touch } from "#responder-fixture";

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
  onClick,
  ...rootProps
}: NumberField.Root.Props & {
  sensitivity?: number;
  onClick?: NumberField.ScrubArea.Props["onClick"];
} = {}) {
  function Fixture({ show = true }: { show?: boolean }) {
    return (
      <NumberField.Root defaultValue={0} {...rootProps} testID="root">
        <NumberField.Input testID="number" />
        {show && (
          <NumberField.ScrubArea testID="scrub" pixelSensitivity={sensitivity} onClick={onClick} />
        )}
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
    it("ignores non-primary pointer buttons", async () => {
      const { scrub, root, input, start, move, release } = await renderScrubber();
      await start();
      // Match the stock pointer and its compatibility touch by their surface coordinates.
      const secondary = {
        nativeEvent: {
          pointerType: "mouse",
          pointerId: 1,
          button: 1,
          buttons: 4,
          pageX: 0,
          pageY: 0,
        },
      };
      await fireEvent(scrub, "pointerDown", secondary);
      expect(root).not.toHaveProp("data-scrubbing");
      expect(scrub.props.onStartShouldSetResponder(contact())).toBe(false);
      await move(10);
      // RN delivers pointer release independently. RNTL also checks responder eligibility here.
      await act(() =>
        scrub.props.onPointerUp({ nativeEvent: { ...secondary.nativeEvent, buttons: 0 } }),
      );
      await release(10);
      expect(input).toHaveDisplayValue("0");
      expect(scrub.props.onStartShouldSetResponder(contact())).toBe(true);
      await fireEvent(scrub, "pointerDown", secondary);
      await act(() => scrub.props.onPointerLeave(secondary));
      expect(scrub.props.onStartShouldSetResponder(contact())).toBe(true);
    });

    it("keeps a selection the consumer sets in onFocus when a mouse press focuses the input", async () => {
      let selection: { start: number; end: number } | undefined;
      let requestedFocus = false;
      let selectAll: (() => void) | undefined;
      await render(
        <NumberField.Root defaultValue={100}>
          <NumberField.Input
            testID="number"
            onFocus={() => selectAll?.()}
            ref={(host) => {
              if (!host) return;
              const setSelection = (start: number, end: number) => {
                selection = { start, end };
              };
              selectAll = () => setSelection(0, 3);
              Object.defineProperties(host, {
                setSelection: { configurable: true, value: setSelection },
                focus: {
                  configurable: true,
                  value: () => {
                    requestedFocus = true;
                  },
                },
              });
            }}
          />
          <NumberField.ScrubArea testID="scrub" />
        </NumberField.Root>,
      );
      const input = screen.getByTestId("number");
      await fireEvent(screen.getByTestId("scrub"), "pointerDown", {
        nativeEvent: {
          pointerType: "mouse",
          pointerId: 1,
          button: 0,
          buttons: 1,
          clientX: 0,
          clientY: 0,
          offsetX: 0,
          offsetY: 0,
          pageX: 0,
          pageY: 0,
        },
      });
      expect(requestedFocus).toBe(true);
      expect(selection).toEqual({ start: 3, end: 3 });
      await fireEvent(input, "focus", { nativeEvent: {} });
      expect(selection).toEqual({ start: 0, end: input.props.value.length });
    });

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

  describe("React.Activity", () => {
    it("does not resume scrubbing when a hidden scrub area is revealed again", async () => {
      const onValueChange = jest.fn();
      const onValueCommitted = jest.fn();
      function Example({ visible }: { visible: boolean }) {
        return (
          <React.Activity mode={visible ? "visible" : "hidden"}>
            <NumberField.Root
              defaultValue={0}
              testID="root"
              onValueChange={onValueChange}
              onValueCommitted={onValueCommitted}
            >
              <NumberField.Input testID="number" />
              <NumberField.ScrubArea testID="scrub" />
            </NumberField.Root>
          </React.Activity>
        );
      }
      const { rerender } = await render(<Example visible />);
      const scrub = screen.getByTestId("scrub");
      await fireEvent(scrub, "responderGrant", contact());
      await fireEvent(scrub, "responderMove", contact(10));
      expect(screen.getByTestId("number")).toHaveDisplayValue("10");
      expect(screen.getByTestId("root")).toHaveProp("data-scrubbing", "");

      await rerender(<Example visible={false} />);
      expect(screen.queryByTestId("scrub")).toBeNull();
      await rerender(<Example visible />);
      expect(screen.getByTestId("root")).not.toHaveProp("data-scrubbing");
      await fireEvent(screen.getByTestId("scrub"), "responderMove", contact(20));
      await fireEvent(screen.getByTestId("scrub"), "responderRelease", contact(20, 0));
      expect(screen.getByTestId("number")).toHaveDisplayValue("10");
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueCommitted).not.toHaveBeenCalled();
    });
  });

  it("should fire onClick once when clicked without scrubbing", async () => {
    const onClick = jest.fn();
    const onValueChange = jest.fn();
    const { scrub, start, release } = await renderScrubber({ onClick, onValueChange });
    await start();
    expect(onClick).not.toHaveBeenCalled();
    await release(0);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(scrub).not.toHaveProp("onClick");
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("should fire onClick on child elements", async () => {
    const onClick = jest.fn();
    const onPress = jest.fn(() => {
      expect(screen.getByTestId("root")).not.toHaveProp("data-scrubbing");
    });
    const onValueChange = jest.fn();
    await render(
      <NumberField.Root defaultValue={0} onValueChange={onValueChange} testID="root">
        <NumberField.Input testID="number" />
        <NumberField.ScrubArea testID="scrub" onClick={onClick}>
          <Pressable testID="amount" onPress={onPress}>
            <Text>Amount</Text>
          </Pressable>
        </NumberField.ScrubArea>
      </NumberField.Root>,
    );
    const dispatch = createResponderDispatcher();
    const parent = new Target(1, screen.getByTestId("scrub"));
    const child = new Target(2, screen.getByTestId("amount"), parent);
    const childTouch = touch(child, 1, 5);
    await dispatch("topTouchStart", child, [childTouch]);
    expect(screen.getByTestId("root")).not.toHaveProp("data-scrubbing");
    await dispatch("topTouchEnd", child, [childTouch], []);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onClick).not.toHaveBeenCalled();

    // An independent tap owned by the scrubber still calls its public handler.
    const parentTouch = touch(parent, 2, 5);
    await dispatch("topTouchStart", parent, [parentTouch]);
    expect(screen.getByTestId("root")).toHaveProp("data-scrubbing", "");
    await dispatch("topTouchEnd", parent, [parentTouch], []);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.getByTestId("number")).toHaveDisplayValue("0");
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

describe("NumberField native scrub cancellation", () => {
  it("commits the last accepted value when a later move is canceled", async () => {
    const onValueChange = jest.fn((value, details: NumberField.Root.ChangeEventDetails) => {
      if (value === 20) details.cancel();
    });
    const onValueCommitted = jest.fn();
    const { input, start, move, release } = await renderScrubber({
      onValueChange,
      onValueCommitted,
    });
    await start();
    await move(10);
    expect(input).toHaveDisplayValue("10");
    await move(20);
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([10, 20]);
    expect(input).toHaveDisplayValue("10");
    expect(onValueCommitted).not.toHaveBeenCalled();
    await release(20);
    expect(onValueCommitted).toHaveBeenCalledTimes(1);
    expect(onValueCommitted).toHaveBeenCalledWith(10, expect.objectContaining({ reason: "scrub" }));
  });

  it("clears scrubbing on responder termination without a stale commit", async () => {
    const onValueCommitted = jest.fn();
    const { scrub, root, input, start, move, release } = await renderScrubber({ onValueCommitted });
    await start();
    await move(10);
    expect(root).toHaveProp("data-scrubbing", "");
    await fireEvent(scrub, "responderTerminate", contact(10, 0));
    expect(root).not.toHaveProp("data-scrubbing");
    await move(20);
    await release(20);
    expect(input).toHaveDisplayValue("10");
    expect(onValueCommitted).not.toHaveBeenCalled();
  });
});
