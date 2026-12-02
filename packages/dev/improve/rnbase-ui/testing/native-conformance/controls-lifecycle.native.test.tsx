import * as React from "react";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { NumberField } from "@rnbase-ui/react/number-field";
import { Radio } from "@rnbase-ui/react/radio";
import { RadioGroup } from "@rnbase-ui/react/radio-group";

function touch(pageX: number, pageY = 0) {
  return { nativeEvent: { identifier: 1, pageX, pageY } };
}

describe("<NumberField.ScrubArea />", () => {
  describe("prop: direction", () => {
    async function startScrubbing(direction: "horizontal" | "vertical") {
      await render(
        <NumberField.Root defaultValue={0}>
          <NumberField.Input testID="input" />
          <NumberField.ScrubArea testID="scrub" direction={direction}>
            <NumberField.ScrubAreaCursor />
          </NumberField.ScrubArea>
        </NumberField.Root>,
      );
      const scrub = screen.getByTestId("scrub", { includeHiddenElements: true });
      await fireEvent(scrub, "responderGrant", touch(0));
      return { scrub, input: screen.getByTestId("input") };
    }

    it("scrubs on vertical movement when direction is vertical", async () => {
      const { scrub, input } = await startScrubbing("vertical");
      await fireEvent(scrub, "responderMove", touch(10));
      expect(input).toHaveDisplayValue("0");

      await fireEvent(scrub, "responderMove", touch(10, -10));
      expect(input).toHaveDisplayValue("10");

      await fireEvent(scrub, "responderMove", touch(10, -6));
      expect(input).toHaveDisplayValue("6");
    });

    it("should only scrub if the pointer moved in the given direction", async () => {
      const { scrub, input } = await startScrubbing("horizontal");
      await fireEvent(scrub, "responderMove", touch(10));
      expect(input).toHaveDisplayValue("10");

      await fireEvent(scrub, "responderMove", touch(10, 10));
      expect(input).toHaveDisplayValue("10");
    });
  });
});

describe("<Radio.Indicator />", () => {
  it("should remove the indicator when there is no exit animation defined", async () => {
    function Example() {
      const [value, setValue] = React.useState("a");
      return (
        <>
          <Button onClick={() => setValue("b")}>Close</Button>
          <RadioGroup value={value}>
            <Radio.Root value="a">
              <Radio.Indicator testID="indicator-a" />
            </Radio.Root>
            <Radio.Root value="a">
              <Radio.Indicator />
            </Radio.Root>
          </RadioGroup>
        </>
      );
    }

    await render(<Example />);
    expect(screen.getByTestId("indicator-a")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByTestId("indicator-a", { includeHiddenElements: true })).toBeNull();
  });
});

describe("<NumberField.ScrubAreaCursor />", () => {
  it("has presentation role", async () => {
    await render(
      <NumberField.Root>
        <NumberField.ScrubArea testID="scrub" />
      </NumberField.Root>,
    );
    expect(screen.getByTestId("scrub", { includeHiddenElements: true })).toHaveProp(
      "role",
      "presentation",
    );
  });

  it("throws a descriptive error when rendered outside <NumberField.ScrubArea>", async () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => {});
    try {
      await expect(
        render(
          <NumberField.Root>
            <NumberField.ScrubAreaCursor />
          </NumberField.Root>,
        ),
      ).rejects.toThrow(
        "Base UI: NumberFieldScrubAreaContext is missing. NumberFieldScrubArea parts must be placed within <NumberField.ScrubArea>.",
      );
    } finally {
      error.mockRestore();
    }
  });

  it("does not render when using touch input", async () => {
    const onValueChange = jest.fn();
    await render(
      <NumberField.Root defaultValue={0} onValueChange={onValueChange}>
        <NumberField.ScrubArea testID="scrub" pixelSensitivity={1}>
          <NumberField.ScrubAreaCursor testID="cursor" />
        </NumberField.ScrubArea>
      </NumberField.Root>,
    );
    const scrub = screen.getByTestId("scrub", { includeHiddenElements: true });
    await fireEvent(scrub, "responderGrant", {
      nativeEvent: { identifier: 1, pageX: 0, pageY: 0 },
    });
    await fireEvent(scrub, "responderMove", { nativeEvent: { identifier: 1, pageX: 5, pageY: 0 } });
    expect(onValueChange).toHaveBeenCalled();
    expect(screen.queryByTestId("cursor", { includeHiddenElements: true })).toBeNull();
  });
});
