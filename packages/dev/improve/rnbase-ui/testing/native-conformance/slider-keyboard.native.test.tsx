import * as React from "react";
import type { Slider as SliderTypes } from "@rnbase-ui/react/slider";
import type { FabricHost } from "@-/dev.improve.rnbase-ui.testing.native";
import type { ViewProps } from "react-native";
import { fabric, sliderTabExclusion } from "#slider-keyboard-fabric";
import {
  adjustmentPhase,
  adjustThumb,
  enterPhase,
  expectValue,
  focusThumb,
  genericSliderKeys,
  inspectThumb,
  keyDown,
  legacySliderKeys,
  mount,
  receivesSliderEnter,
  tabTo,
  updateSlider,
} from "#slider-keyboard-replay";

const { View } = require("react-native") as typeof import("react-native");
const { Slider } = require("@rnbase-ui/react/slider") as typeof import("@rnbase-ui/react/slider");
const { DirectionProvider } =
  require("@rnbase-ui/react/direction-provider") as typeof import("@rnbase-ui/react/direction-provider");
const { Field } = require("@rnbase-ui/react/field") as typeof import("@rnbase-ui/react/field");

const seekBar = "android.widget.SeekBar";

function androidRange(min: number, max: number, now: number) {
  return {
    min: Math.fround(min),
    max: Math.fround(max),
    now: Math.fround(now),
    type: [min, max, now].every(Number.isInteger) ? 0 : 1,
  };
}

function inspectUnlabelledThumb(id: string, min: number, max: number, now: number) {
  inspectThumb(
    id,
    { min, max, now },
    {
      className: seekBar,
      text: null,
      description: "",
      range: androidRange(min, max, now),
    },
  );
}

type Direction = React.ComponentProps<typeof DirectionProvider>["direction"];
const { keyboardCases, parityCases } = jest.requireActual<{
  keyboardCases: {
    direction: Direction;
    orientation: NonNullable<SliderTypes.Root.Props["orientation"]>;
    decrementKeys: string[];
    incrementKeys: string[];
  }[];
  parityCases: { axis: string; alignment: string; valueShape: string }[];
}>("#slider-tables");

async function layout(target: string, width: number, height: number) {
  await fabric.dispatch(1, target, "topLayout", { layout: { x: 0, y: 0, width, height } });
}

async function renderSlider(
  props: SliderTypes.Root.Props,
  direction: Direction = "ltr",
  thumbProps: SliderTypes.Thumb.Props = {},
  neighbors = true,
) {
  await mount(
    <DirectionProvider direction={direction}>
      <Slider.Root {...props}>
        <Slider.Control testID="control">
          <Slider.Track>
            <Slider.Indicator testID="indicator" />
            <Slider.Thumb index={0} testID="first" {...thumbProps} />
            {Array.isArray(props.defaultValue) && <Slider.Thumb index={1} testID="second" />}
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>
    </DirectionProvider>,
    { neighbors },
  );
  return { thumbs: ["first", "second"] };
}

describe("<Slider.Root />", () => {
  describe("prop: onValueCommitted", () => {
    async function expectNoChange(defaultValue: number | number[], values: number[]) {
      const change = jest.fn();
      const commit = jest.fn();
      const { thumbs } = await renderSlider({
        defaultValue,
        onValueChange: change,
        onValueCommitted: commit,
      });
      await focusThumb(thumbs[0]!);
      await keyDown(thumbs[0]!, "ArrowRight");
      expect(change).not.toHaveBeenCalled();
      expect(commit).not.toHaveBeenCalled();
      values.forEach((value, index) => expectValue(thumbs[index]!, value));
    }

    it("does not commit when keyboard interaction leaves the value unchanged", () =>
      expectNoChange(100, [100]));
    it("does not commit when keyboard interaction leaves a range value unchanged", () =>
      expectNoChange([50, 50], [50, 50]));
  });

  describe("prop: onValueChange", () => {
    it("provides the change reason for keyboard interactions", async () => {
      const onValueChange = jest.fn();
      await renderSlider({ defaultValue: 40, onValueChange });
      await focusThumb("first");
      await keyDown("first", "ArrowRight");
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(
        41,
        expect.objectContaining({ reason: "keyboard" }),
      );
    });
  });

  describe("Field", () => {
    describe("prop: validate", () => {
      async function validateOnce(defaultValue: number | number[], expected: number | number[]) {
        const validate = jest.fn();
        await mount(
          <Field.Root validationMode="onChange" validate={validate}>
            <Slider.Root defaultValue={defaultValue}>
              <Slider.Control>
                <Slider.Thumb index={0} testID="first" />
                {Array.isArray(defaultValue) && <Slider.Thumb index={1} testID="second" />}
              </Slider.Control>
            </Slider.Root>
          </Field.Root>,
        );
        await tabTo("first");
        await keyDown("first", "ArrowRight");
        expect(validate).toHaveBeenCalledTimes(1);
        expect(validate.mock.lastCall?.[0]).toEqual(expected);
      }

      it("validates once when changed by the user", () => validateOnce(0, 1));
      it("validates once with an array value for range sliders when changed by the user", () =>
        validateOnce([0, 5], [1, 5]));
    });
  });

  async function expectRepeatedBound(props: SliderTypes.Root.Props, key: string, end: number) {
    const {
      thumbs: [thumb],
    } = await renderSlider(props);
    await tabTo(thumb);
    await keyDown(thumb, key);
    expectValue(thumb, end);
    await keyDown(thumb, key);
    expectValue(thumb, end);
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
      await tabTo(first);
      await keyDown(first, "ArrowUp");
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange.mock.lastCall?.[0]).toEqual([46, 50]);
      await keyDown(first, "ArrowUp");
      expect(onValueChange).toHaveBeenCalledTimes(1);
      await tabTo(second);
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
        async function expectChange(
          key: string,
          expected: number,
          props: SliderTypes.Root.Props = {},
          shift = false,
          inspectFraction = false,
        ) {
          const onValueChange = jest.fn();
          const onValueCommitted = jest.fn();
          const {
            thumbs: [thumb],
          } = await renderSlider(
            { defaultValue: 20, orientation, onValueChange, onValueCommitted, ...props },
            direction,
            undefined,
            // Match the upstream sole-thumb fixture for the stock generic DPAD path.
            !inspectFraction || !genericSliderKeys,
          );
          if (inspectFraction) inspectUnlabelledThumb(thumb, 0, 1, 0.2);
          await tabTo(thumb);
          const event = await keyDown(thumb, key, shift);
          expect(onValueChange).toHaveBeenCalledTimes(1);
          expect(onValueChange).toHaveBeenCalledWith(
            expected,
            expect.objectContaining({ reason: "keyboard", activeThumbIndex: 0 }),
          );
          expectValue(thumb, expected);
          if (inspectFraction) inspectUnlabelledThumb(thumb, 0, 1, expected);
          expect(onValueCommitted).toHaveBeenCalledTimes(1);
          expect(onValueCommitted).toHaveBeenCalledWith(
            expected,
            expect.objectContaining({ reason: "keyboard", event }),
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
            expectChange(key, 0.3, { defaultValue: 0.2, min: 0, max: 1, step: 0.1 }, false, true));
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
          await tabTo("first");
          if (firstIndex === 1) await tabTo(first);
          await keyDown(first, key);
          expect(onValueChange).toHaveBeenCalledTimes(1);
          expect(onValueChange).toHaveBeenNthCalledWith(
            1,
            next,
            expect.objectContaining({ reason: "keyboard", activeThumbIndex: firstIndex }),
          );
          await keyDown(first, key);
          expect(onValueChange).toHaveBeenCalledTimes(1);
          await tabTo(second, firstIndex === 1);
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
          <Slider.Root value={value} min={0} max={10} step={1} onValueChange={setValue}>
            <Slider.Control>
              <Slider.Track>
                <Slider.Indicator />
                <Slider.Thumb testID="first" />
              </Slider.Track>
            </Slider.Control>
          </Slider.Root>
        );
      }
      await mount(<App />);
      const thumb = "first";
      inspectUnlabelledThumb(thumb, 0, 10, 5.4698);
      await tabTo(thumb);
      await keyDown(thumb, "ArrowRight");
      inspectUnlabelledThumb(thumb, 0, 10, 6);
    });
  });
});

describe("Android Slider accessibility range", () => {
  it("preserves the stock behavior when the installed range bridge is unavailable", async () => {
    await renderSlider({ defaultValue: 0.2, min: 0, max: 1, step: 0.1 });
    await tabTo("first");
    await keyDown("first", "ArrowRight");
    inspectThumb(
      "first",
      { min: 0, max: 1, now: 0.3 },
      {
        className: seekBar,
        range: androidRange(0, 1, process.env.RNBASE_SLIDER_STOCK_RANGE === "1" ? 0 : 0.3),
      },
    );
  });

  it("preserves each adjustable thumb, its value text and its adjustable actions as bounds change", async () => {
    const onValueChange = jest.fn();
    const callerProps = {
      accessibilityActions: [
        { name: "increment", label: "Raise start" },
        { name: "decrement", label: "Lower start" },
      ],
      accessibilityState: { selected: true },
      accessibilityHint: "Adjusts the start",
    } satisfies Partial<ViewProps>;
    function Range({ max, min }: { max: number; min: number }) {
      const [value, setValue] = React.useState([0.3, 0.7]);
      return (
        <Slider.Root
          value={value}
          min={min}
          max={max}
          step={0.1}
          locale="en-US"
          onValueChange={(next, details) => {
            onValueChange(next, details);
            setValue(next);
          }}
        >
          <Slider.Control>
            <Slider.Thumb
              {...callerProps}
              index={0}
              testID="first"
              aria-label="Start"
              getAriaValueText={(formatted) => `${formatted} volts`}
            />
            <Slider.Thumb index={1} testID="second" aria-label="End" />
          </Slider.Control>
        </Slider.Root>
      );
    }
    function inspect(min: number, max: number, first: number) {
      inspectThumb(
        "first",
        { min, max: 0.7, now: first, text: `${first} volts` },
        {
          className: seekBar,
          range: androidRange(min, 0.7, first),
          text: null,
          description: `Start, ${first} volts`,
          hint: "Adjusts the start",
          enabled: true,
          selected: true,
          actions: expect.arrayContaining([
            { id: 4096, label: "Raise start" },
            { id: 8192, label: "Lower start" },
          ]),
        },
      );
      inspectThumb(
        "second",
        { min: first, max, now: 0.7, text: "0.7 end range" },
        {
          className: seekBar,
          range: androidRange(first, max, 0.7),
          text: null,
          description: "End, 0.7 end range",
        },
      );
    }
    await mount(<Range min={-0.2} max={0.9} />);
    inspect(-0.2, 0.9, 0.3);
    await tabTo("first");
    await adjustThumb("first", "increment", 0.3);
    inspect(-0.2, 0.9, 0.4);
    await updateSlider(<Range min={-0.1} max={1.1} />);
    inspect(-0.1, 1.1, 0.4);
    await adjustThumb("first", "decrement", 0.4);
    inspect(-0.1, 1.1, 0.3);
    await tabTo("second");
    await tabTo("first", true);
    await keyDown("first", "ArrowRight");
    inspect(-0.1, 1.1, 0.4);
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([
      [0.4, 0.7],
      [0.3, 0.7],
      [0.4, 0.7],
    ]);
  });

  it("preserves caller-provided ranges, an overridden role, and unrelated adjustable Views", async () => {
    const nativeValue = { min: 0, max: 1, now: 0.6, text: "Caller value" };
    await mount(
      <>
        <Slider.Root defaultValue={[0.3, 0.7]} min={0} max={1} locale="en-US">
          <Slider.Control>
            <Slider.Thumb index={0} testID="first" {...{ accessibilityValue: nativeValue }} />
            <Slider.Thumb index={1} testID="second" {...{ accessibilityRole: "button" }} />
          </Slider.Control>
        </Slider.Root>
        <View
          testID="outside"
          accessible
          accessibilityRole="adjustable"
          accessibilityValue={{ min: 0, max: 1, now: 0.6 }}
        />
      </>,
    );
    inspectThumb("first", nativeValue, {
      className: seekBar,
      description: "Caller value",
      range: androidRange(0, 1, 0.6),
    });
    inspectThumb(
      "second",
      { min: 0.3, max: 1, now: 0.7, text: "0.7 end range" },
      {
        className: "android.widget.Button",
        description: "0.7 end range",
        range: androidRange(0, 1, 0),
      },
    );
    inspectThumb(
      "outside",
      { min: 0, max: 1, now: 0.6 },
      {
        className: seekBar,
        range: androidRange(0, 1, 0),
      },
    );
  });

  it("keeps disabled thumbs and integer ranges on their original node", async () => {
    await mount(
      <>
        <Slider.Root defaultValue={0.3} min={0} max={1} disabled>
          <Slider.Control>
            <Slider.Thumb testID="disabled" aria-valuetext="Fixed" />
          </Slider.Control>
        </Slider.Root>
        <Slider.Root defaultValue={3} min={-2} max={10}>
          <Slider.Control>
            <Slider.Thumb testID="integer" />
          </Slider.Control>
        </Slider.Root>
      </>,
    );
    inspectThumb(
      "disabled",
      { min: 0, max: 1, now: 0.3, text: "Fixed" },
      {
        className: seekBar,
        description: "Fixed",
        enabled: false,
        range: androidRange(0, 1, 0.3),
      },
    );
    inspectUnlabelledThumb("integer", -2, 10, 3);
  });
});

describe("<Slider.Thumb />", () => {
  describe("prop: tabIndex", () => {
    it("can be removed from the tab sequence", async () => {
      const focus = jest.fn();
      await mount(
        <Slider.Root defaultValue={50}>
          <Slider.Control testID="control">
            <Slider.Thumb tabIndex={-1} testID="first" onFocus={focus} />
          </Slider.Control>
        </Slider.Root>,
        { neighbors: false },
      );
      const host = fabric.find(1, "first")!;
      expect(host.name).toBe("RCTView");
      expect(host.props).toMatchObject({
        accessible: true,
        focusable: false,
        accessibilityRole: "adjustable",
      });
      expect(fabric.find(1, "control")?.name).toBe(
        sliderTabExclusion ? "RnbaseSliderControl" : "RCTView",
      );
      expect(focus).not.toHaveBeenCalled();
      await tabTo(sliderTabExclusion ? null : "first");
      expect(focus).toHaveBeenCalledTimes(sliderTabExclusion ? 0 : 1);
    });
  });

  describe("Android sequential focus controls", () => {
    it("reaches the ordinary sole thumb when Tab starts with no input focus", async () => {
      await mount(
        <Slider.Root defaultValue={50}>
          <Slider.Control>
            <Slider.Thumb testID="first" />
          </Slider.Control>
        </Slider.Root>,
        { neighbors: false },
      );
      await tabTo("first");
    });

    it("skips only the opted-out thumb and preserves its explicit focus and adjustment", async () => {
      const thumb = React.createRef<FabricHost>();
      const focus = jest.fn();
      const tree = (
        <Slider.Root defaultValue={[40, 70]}>
          <Slider.Control>
            <Slider.Track>
              <Slider.Thumb tabIndex={-1} inputRef={thumb} testID="first" onFocus={focus} />
              <Slider.Thumb testID="second" />
            </Slider.Track>
            <View focusable testID="help" />
          </Slider.Control>
        </Slider.Root>
      );
      await mount(tree);
      const host = fabric.find(1, "first")!;
      expect(host.name).toBe("RCTView");
      const registration = fabric.find(1, `slider-keys-${host.tag}`);
      if (sliderTabExclusion) {
        expect(registration?.props).toMatchObject({
          inputTag: host.tag,
          sliderThumb: true,
          skipKeyboardTab: true,
        });
      } else {
        expect(registration?.props).not.toEqual(expect.objectContaining({ skipKeyboardTab: true }));
      }
      if (!sliderTabExclusion) await tabTo("first");
      await tabTo("second");
      await tabTo("help");
      await tabTo("after");
      await tabTo("help", true);
      await tabTo("second", true);
      if (!sliderTabExclusion) await tabTo("first", true);
      await tabTo("before", true);
      focus.mockClear();

      expect(thumb.current).not.toBeNull();
      thumb.current!.focus();
      expect(fabric.dispatchCommand).toHaveBeenLastCalledWith(
        expect.objectContaining({ name: "RCTView", tag: host.tag }),
        "focus",
        [],
      );
      await focusThumb("first");
      expect(focus).toHaveBeenCalledTimes(1);
      expect(focus.mock.calls[0]?.[0].target).toBe(thumb.current);
      await adjustThumb("first", "increment", 40);
      expectValue("first", 41);
      await updateSlider(tree);
      await adjustThumb("first", "decrement", 41);
      expectValue("first", 40);
      await tabTo("second");
      await focusThumb("first");
      await tabTo("before", true);
    });

    it("updates exclusion in place and removes it when the thumb unmounts", async () => {
      function slider(tabIndex?: number, show = true) {
        return (
          <Slider.Root defaultValue={[40, 70]}>
            <Slider.Control>
              {show && <Slider.Thumb index={0} tabIndex={tabIndex} testID="first" />}
              <Slider.Thumb index={1} testID="second" />
            </Slider.Control>
          </Slider.Root>
        );
      }

      await mount(slider(-1));
      const tag = fabric.find(1, "first")!.tag;
      const scope = `slider-keys-${tag}`;
      if (!sliderTabExclusion) await tabTo("first");
      await tabTo("second");
      if (!sliderTabExclusion) await tabTo("first", true);
      await tabTo("before", true);

      await updateSlider(slider(0));
      expect(fabric.find(1, "first")?.tag).toBe(tag);
      expect(fabric.find(1, scope)?.props).not.toEqual(
        expect.objectContaining({ skipKeyboardTab: true }),
      );
      await tabTo("first");
      await updateSlider(slider(-1));
      expect(fabric.find(1, "first")?.tag).toBe(tag);
      await tabTo("second");
      if (!sliderTabExclusion) await tabTo("first", true);
      await tabTo("before", true);

      await updateSlider(slider(-1, false));
      expect(fabric.find(1, "first")).toBeUndefined();
      expect(fabric.find(1, scope)).toBeUndefined();
      await tabTo("second");
      await tabTo("after");
      await tabTo("second", true);
      await tabTo("before", true);
    });
  });

  describe("events", () => {
    describe("focus and blur", () => {
      it("single thumb", async () => {
        const thumb = React.createRef<FabricHost>();
        const observe = jest.fn((event: { target: unknown }) => event.target);
        await renderSlider({ defaultValue: 50 }, "ltr", {
          inputRef: thumb,
          onFocus: observe,
          onBlur: observe,
        });
        expect(thumb.current).not.toBeNull();
        expect(observe).not.toHaveBeenCalled();
        await tabTo("first");
        expect(observe).toHaveBeenCalledTimes(1);
        expect(observe.mock.results[0]?.value).toBe(thumb.current);
        await tabTo("after");
        expect(observe).toHaveBeenCalledTimes(2);
        expect(observe.mock.results[1]?.value).toBe(thumb.current);
      });

      it("multiple thumbs", async () => {
        const first = React.createRef<FabricHost>();
        const second = React.createRef<FabricHost>();
        const focus = jest.fn((event: { target: unknown }) => event.target);
        const blur = jest.fn((event: { target: unknown }) => event.target);
        await mount(
          <Slider.Root defaultValue={[50, 70]}>
            <Slider.Control>
              <Slider.Thumb inputRef={first} testID="first" onFocus={focus} onBlur={blur} />
              <Slider.Thumb inputRef={second} testID="second" onFocus={focus} onBlur={blur} />
            </Slider.Control>
          </Slider.Root>,
        );
        expect(first.current).not.toBeNull();
        expect(second.current).not.toBeNull();
        expect(first.current === second.current).toBe(false);
        await tabTo("first");
        expect(focus).toHaveBeenCalledTimes(1);
        expect(focus.mock.results[0]?.value).toBe(first.current);
        await tabTo("second");
        expect(blur).toHaveBeenCalledTimes(1);
        expect(blur.mock.results[0]?.value).toBe(first.current);
        expect(focus).toHaveBeenCalledTimes(2);
        expect(focus.mock.results[1]?.value).toBe(second.current);
        await tabTo("after");
        expect(blur).toHaveBeenCalledTimes(2);
        expect(blur.mock.results[1]?.value).toBe(second.current);
      });

      it("forwards focus and blur to the input so `currentTarget` is the input", async () => {
        const thumb = React.createRef<FabricHost>();
        const focus = jest.fn();
        const blur = jest.fn();
        await renderSlider({ defaultValue: 50 }, "ltr", {
          inputRef: thumb,
          onFocus: (event) => focus(event.currentTarget),
          onBlur: (event) => blur(event.currentTarget),
        });
        await tabTo("first");
        expect(focus).toHaveBeenCalledTimes(1);
        expect(focus.mock.lastCall?.[0]).toBe(thumb.current);
        await tabTo("after");
        expect(blur).toHaveBeenCalledTimes(1);
        expect(blur.mock.lastCall?.[0]).toBe(thumb.current);
      });

      async function expectValidationAfterLeaving(controlChild: boolean) {
        const validate = jest.fn((_value: unknown) => null);
        const field = jest.fn();
        await mount(
          <Field.Root
            validationMode="onBlur"
            validate={validate}
            style={(state) => {
              field({ focused: state.focused, touched: state.touched });
              return {};
            }}
          >
            <Slider.Root defaultValue={[20, 50]}>
              <Slider.Control>
                <Slider.Thumb index={0} testID="first" />
                <Slider.Thumb index={1} testID="second" />
                {controlChild && <View testID="help" accessibilityRole="button" focusable />}
              </Slider.Control>
            </Slider.Root>
          </Field.Root>,
        );
        const advanceFrame = () => React.act(async () => jest.advanceTimersByTime(16));
        await tabTo("first");
        expect(field).toHaveBeenLastCalledWith({ focused: true, touched: false });
        validate.mockClear();
        await tabTo("second");
        await advanceFrame();
        expect(validate).not.toHaveBeenCalled();
        expect(field).toHaveBeenLastCalledWith({ focused: true, touched: false });
        await tabTo(controlChild ? "help" : "after");
        await advanceFrame();
        expect(validate).toHaveBeenCalledTimes(1);
        expect(validate.mock.lastCall?.[0]).toEqual([20, 50]);
        expect(field).toHaveBeenLastCalledWith({ focused: false, touched: true });
        if (controlChild) {
          await tabTo("after");
          await advanceFrame();
          expect(validate).toHaveBeenCalledTimes(1);
        }
      }

      it("does not commit field validation when moving focus between range thumbs", async () => {
        jest.useFakeTimers();
        try {
          await expectValidationAfterLeaving(false);
        } finally {
          jest.useRealTimers();
        }
      });

      it("commits field validation when focus moves from a thumb to an arbitrary Control child", async () => {
        jest.useFakeTimers();
        try {
          await expectValidationAfterLeaving(true);
        } finally {
          jest.useRealTimers();
        }
      });
    });
  });

  describe("prop: onKeyDown", () => {
    it("forwards key events that the slider does not handle", async () => {
      const onKeyDown = jest.fn();
      const change = jest.fn();
      const commit = jest.fn();
      const thumb = "first";
      await mount(
        <Slider.Root defaultValue={50} onValueChange={change} onValueCommitted={commit}>
          <Slider.Control>
            <Slider.Thumb testID={thumb} onKeyDown={onKeyDown} />
          </Slider.Control>
        </Slider.Root>,
      );
      await focusThumb(thumb);
      await enterPhase(thumb, "down");
      expect(onKeyDown).toHaveBeenCalledTimes(receivesSliderEnter ? 1 : 0);
      await enterPhase(thumb, "up");
      expect(onKeyDown).toHaveBeenCalledTimes(receivesSliderEnter ? 1 : 0);
      expectValue(thumb, 50);
      expect(change).not.toHaveBeenCalled();
      expect(commit).not.toHaveBeenCalled();
    });

    it.each([{ key: "ArrowRight" }, { key: "PageUp" }])(
      "forwards handled $key key events",
      async ({ key }) => {
        const onKeyDown = jest.fn();
        const {
          thumbs: [thumb],
        } = await renderSlider({ defaultValue: 50 }, "ltr", { onKeyDown });
        await focusThumb(thumb);
        await keyDown(thumb, key, false, legacySliderKeys ? "stock" : "adjustment");
        const stockUnidentified = legacySliderKeys && genericSliderKeys && key === "PageUp";
        const hasEvent = !legacySliderKeys || genericSliderKeys;
        expect(onKeyDown).toHaveBeenCalledTimes(hasEvent ? 1 : 0);
        if (hasEvent) {
          expect(onKeyDown.mock.lastCall?.[0].nativeEvent.key).toBe(
            stockUnidentified ? "Unidentified" : key,
          );
        }
        const adjusted = hasEvent && !stockUnidentified;
        expectValue(thumb, adjusted ? (key === "PageUp" ? 60 : 51) : 50);
      },
    );

    it("allows preventing the internal key handling", async () => {
      type KeyEvent = Parameters<NonNullable<SliderTypes.Thumb.Props["onKeyDown"]>>[0];
      const onKeyDown = jest.fn((event: KeyEvent) => event.preventDefault());
      const {
        thumbs: [thumb],
      } = await renderSlider({ defaultValue: 50 }, "ltr", { onKeyDown });
      await focusThumb(thumb);
      await keyDown(thumb, "ArrowRight");
      expect(onKeyDown).toHaveBeenCalledTimes(1);
      expectValue(thumb, 50);
    });

    it("does not commit NaN when more thumbs are rendered than values", async () => {
      const onValueChange = jest.fn();
      const onValueCommitted = jest.fn();
      const onKeyDown = jest.fn();
      await mount(
        <Slider.Root
          defaultValue={[10, 20]}
          onValueChange={onValueChange}
          onValueCommitted={onValueCommitted}
        >
          <Slider.Control>
            <Slider.Thumb testID="first" />
            <Slider.Thumb testID="second" />
            <Slider.Thumb testID="extra" onKeyDown={onKeyDown} />
          </Slider.Control>
        </Slider.Root>,
      );
      const extraThumb = "extra";
      await focusThumb(extraThumb);
      await keyDown(extraThumb, "ArrowRight", false, "unregistered");
      expect(onKeyDown).toHaveBeenCalledTimes(1);
      expect(onKeyDown).toHaveBeenCalledWith(
        expect.objectContaining({ nativeEvent: expect.objectContaining({ key: "ArrowRight" }) }),
      );
      expectValue("first", 10);
      expectValue("second", 20);
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onValueCommitted).not.toHaveBeenCalled();
    });
  });
});

describe("Android Slider keyboard ownership", () => {
  it("adjusts once per physical press, keeps focus during holds and drops a canceled release", async () => {
    const onKeyDown = jest.fn();
    const onKeyUp = jest.fn();
    const onValueChange = jest.fn();
    const onValueCommitted = jest.fn();
    await renderSlider({ defaultValue: 40, onValueChange, onValueCommitted }, "ltr", {
      onKeyDown,
      onKeyUp,
    });
    await tabTo("first");
    onKeyUp.mockClear();
    await adjustmentPhase("first", "PageUp", "repeat");
    await adjustmentPhase("first", "PageUp", "cancelDown");
    expectValue("first", 40);
    await adjustmentPhase("first", "PageUp", "down");
    expectValue("first", 50);
    await adjustmentPhase("first", "PageUp", "repeat");
    expectValue("first", 50);
    await adjustmentPhase("first", "PageUp", "up");
    await adjustmentPhase("first", "PageUp", "down");
    await adjustmentPhase("first", "PageUp", "cancel");
    expectValue("first", 60);
    expect(onKeyDown).toHaveBeenCalledTimes(2);
    expect(onKeyUp).toHaveBeenCalledTimes(1);
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([50, 60]);
    expect(onValueCommitted.mock.calls.map(([value]) => value)).toEqual([50, 60]);
  });

  it("leaves modified arrows to stock dispatch without changing the value", async () => {
    const onKeyDown = jest.fn();
    const onValueChange = jest.fn();
    await renderSlider({ defaultValue: 40, onValueChange }, "ltr", { onKeyDown });
    await tabTo("first");
    for (const modifiers of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }]) {
      await keyDown("first", "ArrowRight", false, "modified", modifiers);
      if (genericSliderKeys) {
        expect(onKeyDown.mock.lastCall?.[0].nativeEvent).toMatchObject(modifiers);
      }
    }
    expect(onKeyDown).toHaveBeenCalledTimes(genericSliderKeys ? 3 : 0);
    expectValue("first", 40);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("forwards Enter once after Tab focuses the thumb", async () => {
    const onKeyDown = jest.fn();
    const {
      thumbs: [thumb],
    } = await renderSlider({ defaultValue: 50 }, "ltr", { onKeyDown });
    await tabTo(thumb);
    await enterPhase(thumb, "down");
    expect(onKeyDown).toHaveBeenCalledTimes(receivesSliderEnter ? 1 : 0);
    await enterPhase(thumb, "up");
    expect(onKeyDown).toHaveBeenCalledTimes(receivesSliderEnter ? 1 : 0);
    expectValue(thumb, 50);
  });

  it("forwards repeated Enter on the thumb and keeps the stock release click", async () => {
    type KeyEvent = Parameters<NonNullable<SliderTypes.Thumb.Props["onKeyDown"]>>[0];
    const calls: unknown[] = [];
    const {
      thumbs: [thumb],
    } = await renderSlider({ defaultValue: 50 }, "ltr", {
      onKeyDown(event: KeyEvent) {
        calls.push(["down", event.nativeEvent.key, event.nativeEvent.repeat]);
      },
      onKeyUp(event) {
        calls.push(["up", event.nativeEvent.key]);
      },
      onClick() {
        calls.push(["click"]);
      },
    });
    await focusThumb(thumb);
    await enterPhase(thumb, "down");
    expect(calls).toEqual(
      receivesSliderEnter ? [["down", "Enter", genericSliderKeys ? undefined : false]] : [],
    );
    await enterPhase(thumb, "repeat");
    expect(calls).toEqual(
      receivesSliderEnter
        ? [
            ["down", "Enter", genericSliderKeys ? undefined : false],
            ["down", "Enter", genericSliderKeys ? undefined : true],
          ]
        : [],
    );
    await enterPhase(thumb, "up");
    expect(calls.slice(receivesSliderEnter ? 2 : 0)).toEqual(
      receivesSliderEnter ? [["up", "Enter"], ["click"]] : [["click"]],
    );
    expectValue(thumb, 50);
  });

  it("keeps a canceled Enter release from clicking the Slider thumb", async () => {
    const onKeyDown = jest.fn();
    const onKeyUp = jest.fn();
    const onClick = jest.fn();
    const {
      thumbs: [thumb],
    } = await renderSlider({ defaultValue: 50 }, "ltr", { onKeyDown, onKeyUp, onClick });
    await focusThumb(thumb);
    await enterPhase(thumb, "down");
    await enterPhase(thumb, "cancel");
    expect(onKeyDown).toHaveBeenCalledTimes(receivesSliderEnter ? 1 : 0);
    expect(onKeyUp).toHaveBeenCalledTimes(genericSliderKeys ? 1 : 0);
    expect(onClick).not.toHaveBeenCalled();
    expectValue(thumb, 50);
  });

  it("keeps Enter on a separately focused View outside the Slider", async () => {
    const onKeyDown = jest.fn();
    const outsideKeyDown = jest.fn();
    const outsideClick = jest.fn();
    await mount(
      <>
        <Slider.Root defaultValue={50}>
          <Slider.Control>
            <Slider.Thumb testID="thumb" onKeyDown={onKeyDown} />
          </Slider.Control>
        </Slider.Root>
        <View testID="outside" focusable onKeyDown={outsideKeyDown} onClick={outsideClick} />
      </>,
    );
    await focusThumb("outside");
    await enterPhase("outside", "down", false);
    await enterPhase("outside", "up", false);
    expect(onKeyDown).not.toHaveBeenCalled();
    expect(outsideKeyDown).toHaveBeenCalledTimes(genericSliderKeys ? 1 : 0);
    expect(outsideClick).toHaveBeenCalledTimes(1);
    await keyDown("outside", "PageUp", false, "outside");
    expect(outsideKeyDown).toHaveBeenCalledTimes(genericSliderKeys ? 2 : 0);
    if (genericSliderKeys) {
      expect(outsideKeyDown.mock.lastCall?.[0].nativeEvent).toMatchObject({
        key: "Unidentified",
        code: "Unidentified",
      });
    }
    expect(onKeyDown).not.toHaveBeenCalled();
    expectValue("thumb", 50);
  });

  it("skips a disabled range thumb and leaves the outside View's PageUp outside", async () => {
    const onValueChange = jest.fn();
    const onValueCommitted = jest.fn();
    await mount(
      <DirectionProvider direction="rtl">
        <Slider.Root
          defaultValue={[20, 50]}
          orientation="vertical"
          onValueChange={onValueChange}
          onValueCommitted={onValueCommitted}
        >
          <Slider.Control>
            <Slider.Thumb index={0} testID="first" disabled />
            <Slider.Thumb index={1} testID="second" />
          </Slider.Control>
        </Slider.Root>
      </DirectionProvider>,
    );
    const disabled = fabric.find(1, "first")!;
    expect(disabled.props).toMatchObject({
      focusable: false,
      accessibilityState: { disabled: true },
    });
    expect(fabric.find(1, `slider-keys-${disabled.tag}`)).toBeUndefined();
    await tabTo("second");
    await keyDown("second", "ArrowLeft");
    await keyDown("second", "ArrowDown", true);
    expectValue("first", 20);
    expectValue("second", 41);
    await tabTo("after");
    await keyDown("after", "PageUp", false, "outside");
    expect(
      onValueChange.mock.calls.map(([value, details]) => [value, details.activeThumbIndex]),
    ).toEqual([
      [[20, 51], 1],
      [[20, 41], 1],
    ]);
    expect(onValueCommitted.mock.calls.map(([value]) => value)).toEqual([
      [20, 51],
      [20, 41],
    ]);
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
      await layout("control", vertical ? 20 : 100, vertical ? 100 : 20);
      await layout("first", 10, 10);
      if (range) await layout("second", 10, 10);
      const indicator = fabric.find(1, "indicator");
      expect(indicator).toBeDefined();
      const style = indicator!.props as Record<string, string>;
      expect(style.display).not.toBe("none");
      expect(Number.parseFloat(style[vertical ? "bottom" : "start"])).toBe(
        range ? (edge ? 32 : 30) : 0,
      );
      expect(Number.parseFloat(style[vertical ? "height" : "width"])).toBe(
        range ? (edge ? 36 : 40) : edge ? 32 : 30,
      );

      const [thumb] = thumbs;
      await tabTo(thumb);
      await keyDown(thumb, vertical ? "ArrowUp" : direction === "rtl" ? "ArrowLeft" : "ArrowRight");
      await keyDown(thumb, "PageUp");
      await keyDown(thumb, "PageDown");
      await keyDown(thumb, "End");
      expectValue(thumb, range ? 70 : 100);
      await keyDown(thumb, "Home");
      expectValue(thumb, 0);
    },
  );
});
