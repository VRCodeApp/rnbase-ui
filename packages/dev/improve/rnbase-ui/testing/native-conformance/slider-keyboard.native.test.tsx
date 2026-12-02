import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import { Slider } from "@rnbase-ui/react/slider";

type Thumb = ReturnType<typeof screen.getByRole>;
type Direction = React.ComponentProps<typeof DirectionProvider>["direction"];
type KeyboardCase = {
  direction: Direction;
  orientation: NonNullable<Slider.Root.Props["orientation"]>;
  decrementKeys: string[];
  incrementKeys: string[];
};

const { keyboardCases, parityCases } = jest.requireActual<{
  keyboardCases: KeyboardCase[];
  parityCases: { axis: string; alignment: string; valueShape: string }[];
}>("#slider-tables");

async function focusThumb(thumb: Thumb) {
  expect(thumb).toHaveProp("focusable", true);
  await fireEvent(thumb, "focus", { nativeEvent: {} });
}

async function keyDown(thumb: Thumb, key: string, shiftKey = false) {
  const event = {
    nativeEvent: { key, shiftKey },
    defaultPrevented: false,
    preventDefault: jest.fn(() => {
      event.defaultPrevented = true;
    }),
    stopPropagation: jest.fn(),
  };
  await fireEvent(thumb, "keyDown", event);
  return event;
}

async function layout(host: Thumb, width: number, height: number) {
  await fireEvent(host, "layout", { nativeEvent: { layout: { x: 0, y: 0, width, height } } });
}

async function renderSlider(
  props: Slider.Root.Props,
  direction: Direction = "ltr",
  thumbProps: Slider.Thumb.Props = {},
) {
  const result = await render(
    <DirectionProvider direction={direction}>
      <Slider.Root {...props}>
        <Slider.Control testID="control">
          <Slider.Track>
            <Slider.Indicator testID="indicator" />
            <Slider.Thumb index={0} {...thumbProps} />
            {Array.isArray(props.defaultValue) && <Slider.Thumb index={1} />}
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>
    </DirectionProvider>,
  );
  return { ...result, thumbs: screen.getAllByRole("adjustable") };
}

describe("<Slider.Root />", () => {
  async function expectRepeatedBound(props: Slider.Root.Props, key: string, end: number) {
    const {
      thumbs: [thumb],
    } = await renderSlider(props);
    await focusThumb(thumb);
    await keyDown(thumb, key);
    expect(thumb).toHaveAccessibilityValue({ now: end });
    await keyDown(thumb, key);
    expect(thumb).toHaveAccessibilityValue({ now: end });
  }

  describe("prop: max", () => {
    it("should not go more than the max", () =>
      expectRepeatedBound({ defaultValue: 100, step: 100, max: 200 }, "ArrowRight", 200));
  });

  describe("prop: min", () => {
    it("should not go less than the min", () =>
      expectRepeatedBound({ defaultValue: 1, step: 1, min: 0 }, "ArrowLeft", 0));
  });

  describe("prop: minStepsBetweenValues", () => {
    it("should enforce a minimum difference between range slider values", async () => {
      const onValueChange = jest.fn();
      const {
        thumbs: [first, second],
      } = await renderSlider({
        defaultValue: [44, 50],
        step: 2,
        minStepsBetweenValues: 2,
        onValueChange,
      });
      await focusThumb(first);
      await keyDown(first, "ArrowUp");
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange.mock.lastCall?.[0]).toEqual([46, 50]);
      await keyDown(first, "ArrowUp");
      expect(onValueChange).toHaveBeenCalledTimes(1);
      await fireEvent(first, "blur", { nativeEvent: {} });
      await focusThumb(second);
      await keyDown(second, "ArrowUp");
      expect(onValueChange).toHaveBeenCalledTimes(2);
      expect(onValueChange.mock.lastCall?.[0]).toEqual([46, 52]);
      await keyDown(second, "ArrowDown");
      await keyDown(second, "ArrowDown");
      expect(onValueChange).toHaveBeenCalledTimes(3);
      expect(onValueChange.mock.lastCall?.[0]).toEqual([46, 50]);
    });
  });

  describe("keyboard interactions", () => {
    describe.each(keyboardCases)(
      "$direction, orientation: $orientation",
      ({ direction, orientation, decrementKeys, incrementKeys }) => {
        async function expectChange(key: string, expected: number, props = {}, shift = false) {
          const onValueChange = jest.fn();
          const onValueCommitted = jest.fn();
          const {
            thumbs: [thumb],
          } = await renderSlider(
            { defaultValue: 20, orientation, onValueChange, onValueCommitted, ...props },
            direction,
          );
          await focusThumb(thumb);
          const event = await keyDown(thumb, key, shift);
          expect(onValueChange).toHaveBeenCalledTimes(1);
          expect(onValueChange).toHaveBeenCalledWith(
            expected,
            expect.objectContaining({ reason: "keyboard", activeThumbIndex: 0 }),
          );
          expect(thumb).toHaveAccessibilityValue({ now: expected });
          expect(onValueCommitted).toHaveBeenCalledTimes(1);
          expect(onValueCommitted).toHaveBeenCalledWith(
            expected,
            expect.objectContaining({ reason: "keyboard", event: event.nativeEvent }),
          );
        }

        describe.each(decrementKeys.map((key) => ({ key })))("key: $key", ({ key }) => {
          it("decrements the value", () => expectChange(key, 19));
          it("decrements the value by largeStep when Shift is pressed", () =>
            expectChange(key, 10, { largeStep: 10 }, true));
          it("stops at min when decrementing while Shift is pressed", () =>
            expectChange(key, 15, { largeStep: 10, min: 15 }, true));
        });

        describe.each(incrementKeys.map((key) => ({ key })))("key: $key", ({ key }) => {
          it("increments the value", () => expectChange(key, 21));
          it("rounds fractional values to the configured step", () =>
            expectChange(key, 0.3, { defaultValue: 0.2, min: 0, max: 1, step: 0.1 }));
          it("increments the value by largeStep when Shift is pressed", () =>
            expectChange(key, 30, { largeStep: 10 }, true));
          it("stops at max when incrementing while Shift is pressed", () =>
            expectChange(key, 21, { largeStep: 10, max: 21 }, true));
        });

        async function expectRangeBound(
          key: string,
          firstIndex: number,
          bounds: { min?: number; max?: number },
          next: number[],
          final: number[],
        ) {
          const onValueChange = jest.fn();
          const onValueCommitted = jest.fn();
          const { thumbs } = await renderSlider(
            { defaultValue: [20, 50], onValueChange, onValueCommitted, ...bounds },
            direction,
          );
          const first = thumbs[firstIndex];
          const second = thumbs[1 - firstIndex];
          await focusThumb(first);
          await keyDown(first, key);
          expect(onValueChange).toHaveBeenCalledTimes(1);
          expect(onValueChange).toHaveBeenNthCalledWith(
            1,
            next,
            expect.objectContaining({ reason: "keyboard", activeThumbIndex: firstIndex }),
          );
          await keyDown(first, key);
          expect(onValueChange).toHaveBeenCalledTimes(1);
          await fireEvent(first, "blur", { nativeEvent: {} });
          await focusThumb(second);
          await keyDown(second, key);
          expect(onValueChange).toHaveBeenCalledTimes(2);
          expect(onValueChange).toHaveBeenNthCalledWith(
            2,
            final,
            expect.objectContaining({ reason: "keyboard", activeThumbIndex: 1 - firstIndex }),
          );
          expect(onValueCommitted.mock.calls.map(([value]) => value)).toEqual([next, final]);
        }

        describe("key: End", () => {
          it("sets value to max in a single value slider", () =>
            expectChange("End", 77, { max: 77 }));
          it("sets value to the maximum possible value in a range slider", () =>
            expectRangeBound("End", 0, { max: 77 }, [50, 50], [50, 77]));
        });

        describe("key: Home", () => {
          it("sets value to min in a single value slider", () =>
            expectChange("Home", 17, { min: 17 }));
          it("sets value to the minimum possible value in a range slider", () =>
            expectRangeBound("Home", 1, { min: 7 }, [20, 20], [7, 20]));
        });

        describe("key: PageUp", () => {
          it("increments the value by largeStep", () =>
            expectChange("PageUp", 25, { largeStep: 5 }));
          it("preserves largeStep increments when step uses a different grid", () =>
            expectChange("PageUp", 25, { largeStep: 5, step: 2 }));
          it("does not exceed max", () => expectChange("PageUp", 21, { largeStep: 5, max: 21 }));
        });

        describe("key: PageDown", () => {
          it("decrements the value by largeStep", () =>
            expectChange("PageDown", 15, { largeStep: 5 }));
          it("does not go below min", () =>
            expectChange("PageDown", 17, { largeStep: 5, min: 17 }));
        });
      },
    );

    it("keypresses should correct invalid values", async () => {
      function App() {
        const [value, setValue] = React.useState(5.4698);
        return (
          <Slider.Root value={value} max={10} step={1} onValueChange={setValue}>
            <Slider.Control>
              <Slider.Thumb />
            </Slider.Control>
          </Slider.Root>
        );
      }
      await render(<App />);
      const thumb = screen.getByRole("adjustable");
      expect(thumb).toHaveAccessibilityValue({ now: 5.4698 });
      await focusThumb(thumb);
      await keyDown(thumb, "ArrowRight");
      expect(thumb).toHaveAccessibilityValue({ now: 6 });
    });
  });
});

describe("<Slider.Thumb />", () => {
  describe("prop: onKeyDown", () => {
    it("forwards key events that the slider does not handle", async () => {
      const onKeyDown = jest.fn();
      const {
        thumbs: [thumb],
      } = await renderSlider({ defaultValue: 50 }, "ltr", { onKeyDown });
      await focusThumb(thumb);
      await keyDown(thumb, "Enter");
      expect(onKeyDown).toHaveBeenCalledTimes(1);
    });

    it.each([{ key: "ArrowRight" }, { key: "PageUp" }])(
      "forwards handled $key key events",
      async ({ key }) => {
        const onKeyDown = jest.fn();
        const {
          thumbs: [thumb],
        } = await renderSlider({ defaultValue: 50 }, "ltr", { onKeyDown });
        await focusThumb(thumb);
        await keyDown(thumb, key);
        expect(onKeyDown).toHaveBeenCalledTimes(1);
      },
    );

    it("allows preventing the internal key handling", async () => {
      type KeyEvent = Parameters<NonNullable<Slider.Thumb.Props["onKeyDown"]>>[0];
      const onKeyDown = jest.fn((event: KeyEvent) => event.preventDefault());
      const {
        thumbs: [thumb],
      } = await renderSlider({ defaultValue: 50 }, "ltr", { onKeyDown });
      await focusThumb(thumb);
      await keyDown(thumb, "ArrowRight");
      expect(onKeyDown).toHaveBeenCalledTimes(1);
      expect(thumb).toHaveAccessibilityValue({ now: 50 });
    });

    it("does not commit NaN when more thumbs are rendered than values", async () => {
      const onValueChange = jest.fn();
      const onValueCommitted = jest.fn();
      await render(
        <Slider.Root
          defaultValue={[10, 20]}
          onValueChange={onValueChange}
          onValueCommitted={onValueCommitted}
        >
          <Slider.Control>
            <Slider.Thumb />
            <Slider.Thumb />
            <Slider.Thumb />
          </Slider.Control>
        </Slider.Root>,
      );
      const extraThumb = screen.getAllByRole("adjustable")[2];
      await focusThumb(extraThumb);
      await keyDown(extraThumb, "ArrowRight");
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onValueCommitted).not.toHaveBeenCalled();
    });
  });
});

describe("<Slider.Indicator />", () => {
  it.each(parityCases)(
    "preserves keyboard and indicator parity for $axis $alignment $valueShape sliders",
    async ({ axis, alignment, valueShape }) => {
      const vertical = axis === "vertical-ltr";
      const direction = axis === "horizontal-rtl" ? "rtl" : "ltr";
      const range = valueShape === "range";
      const edge = alignment === "edge";
      const { thumbs } = await renderSlider(
        {
          defaultValue: range ? [30, 70] : 30,
          orientation: vertical ? "vertical" : "horizontal",
          thumbAlignment: edge ? "edge" : "center",
        },
        direction,
      );
      await layout(screen.getByTestId("control"), vertical ? 20 : 100, vertical ? 100 : 20);
      for (const thumb of thumbs) await layout(thumb, 10, 10);
      const indicator = screen.getByTestId("indicator");
      expect(indicator).toBeVisible();
      const style = StyleSheet.flatten(indicator.props.style);
      expect(Number.parseFloat(style[vertical ? "bottom" : "start"])).toBe(
        range ? (edge ? 32 : 30) : 0,
      );
      expect(Number.parseFloat(style[vertical ? "height" : "width"])).toBe(
        range ? (edge ? 36 : 40) : edge ? 32 : 30,
      );

      const [thumb] = thumbs;
      await focusThumb(thumb);
      await keyDown(thumb, vertical ? "ArrowUp" : direction === "rtl" ? "ArrowLeft" : "ArrowRight");
      await keyDown(thumb, "PageUp");
      await keyDown(thumb, "PageDown");
      await keyDown(thumb, "End");
      expect(thumb).toHaveAccessibilityValue({ now: range ? 70 : 100 });
      await keyDown(thumb, "Home");
      expect(thumb).toHaveAccessibilityValue({ now: 0 });
    },
  );
});
