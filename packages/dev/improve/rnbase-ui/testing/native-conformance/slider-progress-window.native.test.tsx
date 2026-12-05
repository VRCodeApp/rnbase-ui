import * as React from "react";
import type { Slider as SliderTypes } from "@rnbase-ui/react/slider";
import type { ViewProps } from "react-native";
import {
  adjustThumb,
  expectValue,
  inspectThumb,
  mount,
  setThumbProgress,
  updateSlider,
} from "#slider-keyboard-replay";

const { Slider } = require("@rnbase-ui/react/slider") as typeof import("@rnbase-ui/react/slider");
const { View } = require("react-native") as typeof import("react-native");
const stockRange = process.env.RNBASE_SLIDER_STOCK_RANGE === "1";

function slider(
  props: SliderTypes.Root.Props,
  { second = false, disabled = false }: { second?: boolean; disabled?: boolean } = {},
) {
  return (
    <Slider.Root {...props}>
      <Slider.Control>
        <Slider.Thumb index={0} testID="first" disabled={disabled} />
        {second && <Slider.Thumb index={1} testID="second" />}
      </Slider.Control>
    </Slider.Root>
  );
}

function expectRequests(handler: jest.Mock, values: (number | number[])[]) {
  expect(handler.mock.calls).toHaveLength(values.length);
  values.forEach((value, index) => {
    expect(handler.mock.calls[index]).toEqual([
      value,
      expect.objectContaining({ reason: "input-change" }),
    ]);
  });
}

describe("Android Slider set progress", () => {
  if (!stockRange) {
    it("commits the requested single value once on the same adjustable node", async () => {
      const onValueChange = jest.fn();
      const onValueCommitted = jest.fn();
      await mount(slider({ defaultValue: 0, onValueChange, onValueCommitted }));

      const node = await setThumbProgress("first", 10, { current: 0 });
      expectValue("first", 10);
      expect(await setThumbProgress("first", 23, { current: 10 })).toBe(node);
      expectValue("first", 23);
      expectRequests(onValueChange, [10, 23]);
      expectRequests(onValueCommitted, [10, 23]);
    });

    it("targets the addressed thumb and commits the full range", async () => {
      const onValueChange = jest.fn();
      const onValueCommitted = jest.fn();
      await mount(
        slider({ defaultValue: [10, 30], onValueChange, onValueCommitted }, { second: true }),
      );

      const first = await setThumbProgress("first", 23, { current: 10 });
      expectValue("first", 23);
      expectValue("second", 30);
      const second = await setThumbProgress("second", 35, { current: 30 });
      if (first != null) expect(second).not.toBe(first);
      expectValue("first", 23);
      expectValue("second", 35);
      expectRequests(onValueChange, [
        [23, 30],
        [23, 35],
      ]);
      expectRequests(onValueCommitted, [
        [23, 30],
        [23, 35],
      ]);
      expect(onValueChange.mock.calls.map(([, details]) => details.activeThumbIndex)).toEqual([
        0, 1,
      ]);
    });

    it("reports both controlled callbacks without changing the committed node until the owner updates", async () => {
      const onValueChange = jest.fn();
      const onValueCommitted = jest.fn();
      const render = (value: number) => slider({ value, onValueChange, onValueCommitted });
      await mount(render(0));

      const node = await setThumbProgress("first", 10, { current: 0 });
      expectValue("first", 0);
      expect(await setThumbProgress("first", 23, { current: 0 })).toBe(node);
      expectValue("first", 0);
      expectRequests(onValueChange, [10, 23]);
      expectRequests(onValueCommitted, [10, 23]);
      expect(onValueChange.mock.calls.map(([, details]) => details.activeThumbIndex)).toEqual([
        0, 0,
      ]);

      await updateSlider(render(23));
      expect(await setThumbProgress("first", "missing", { current: 23, handled: false })).toBe(
        node,
      );
      expectRequests(onValueChange, [10, 23]);
      expectRequests(onValueCommitted, [10, 23]);
    });

    it("reports input-change and the active thumb for an absolute request", async () => {
      const onValueChange = jest.fn();
      await mount(slider({ defaultValue: 30, onValueChange }));
      await setThumbProgress("first", 35, { current: 30 });
      expectValue("first", 35);
      expectRequests(onValueChange, [35]);
      expect(onValueChange.mock.calls[0]![1]).toMatchObject({
        activeThumbIndex: 0,
        event: { actionName: "setProgress", progress: 35 },
      });
    });

    it("clamps in both directions and suppresses repeated changes at either limit", async () => {
      const onValueChange = jest.fn();
      const onValueCommitted = jest.fn();
      await mount(slider({ defaultValue: 50, min: 40, max: 60, onValueChange, onValueCommitted }));
      await setThumbProgress("first", 30, { current: 50 });
      await setThumbProgress("first", 30, { current: 40 });
      expectRequests(onValueChange, [40]);
      expectRequests(onValueCommitted, [40]);
      await setThumbProgress("first", 70, { current: 40 });
      await setThumbProgress("first", 70, { current: 60 });
      expectValue("first", 60);
      expectRequests(onValueChange, [40, 60]);
      expectRequests(onValueCommitted, [40, 60]);
    });

    it("carries fractional and very small values at Android Bundle precision", async () => {
      const onValueChange = jest.fn();
      await mount(slider({ defaultValue: 50, min: -100, max: 100, step: 1e-8, onValueChange }));
      const firstFraction = 51.09999847;
      await setThumbProgress("first", 51.1, { current: 50 });
      expectValue("first", firstFraction);
      await setThumbProgress("first", 5e-8, { current: firstFraction });
      expectValue("first", 5e-8);
      await setThumbProgress("first", 1e-7, { current: 5e-8 });
      expectValue("first", 1e-7);
      inspectThumb(
        "first",
        { min: -100, max: 100, now: 1e-7, text: undefined },
        {
          range: { min: -100, max: 100, now: Math.fround(1e-7), type: 1 },
        },
      );
      expectRequests(onValueChange, [firstFraction, 5e-8, 1e-7]);
    });

    it("rounds a fractional request and respects each thumb's advertised separation", async () => {
      const onValueChange = jest.fn();
      const onValueCommitted = jest.fn();
      await mount(
        slider(
          {
            defaultValue: [1.5, 2.5],
            min: 0.5,
            max: 3.5,
            step: 0.25,
            minStepsBetweenValues: 2,
            onValueChange,
            onValueCommitted,
          },
          { second: true },
        ),
      );
      inspectThumb("first", { min: 0.5, max: 2, now: 1.5, text: "1.5 start range" });
      await setThumbProgress("first", 1.79, { current: 1.5 });
      expectValue("first", 1.75);
      await setThumbProgress("first", 3.125, { current: 1.75 });
      expectValue("first", 2);
      inspectThumb("second", { min: 2.5, max: 3.5, now: 2.5, text: "2.5 end range" });
      await setThumbProgress("second", 0, { current: 2.5 });
      await setThumbProgress("second", 3.1, { current: 2.5 });
      expectValue("first", 2);
      expectValue("second", 3);
      expectRequests(onValueChange, [
        [1.75, 2.5],
        [2, 2.5],
        [2, 3],
      ]);
      expectRequests(onValueCommitted, [
        [1.75, 2.5],
        [2, 2.5],
        [2, 3],
      ]);
    });

    it("rejects missing and malformed progress payloads and preserves a canceled change", async () => {
      const onValueChange = jest.fn((_value, details) => details.cancel());
      const onValueCommitted = jest.fn();
      await mount(slider({ defaultValue: 30, onValueChange, onValueCommitted }));
      for (const progress of ["missing", "nan", "infinity", "wrong-type"] as const) {
        await setThumbProgress("first", progress, { current: 30, handled: false });
      }
      expect(onValueChange).not.toHaveBeenCalled();
      await setThumbProgress("first", 35, { current: 30 });
      expectValue("first", 30);
      expectRequests(onValueChange, [35]);
      expect(onValueCommitted).not.toHaveBeenCalled();
    });
  }

  it("leaves disabled and unrelated stock nodes without an absolute action", async () => {
    const stockActions = { accessibilityActions: [{ name: "increment" }] } satisfies ViewProps;
    const onValueChange = jest.fn();
    await mount(
      <>
        {slider({ defaultValue: 30, onValueChange }, { disabled: true })}
        <View
          testID="stock"
          accessible
          accessibilityRole="adjustable"
          accessibilityValue={{ min: 0, max: 100, now: 30 }}
          {...stockActions}
        />
      </>,
    );
    for (const id of ["first", "stock"]) {
      await setThumbProgress(id, 35, { current: 30, advertised: false, handled: false });
    }
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("preserves the relative adjustment action on the registered or older stock bridge", async () => {
    const onValueChange = jest.fn();
    await mount(slider({ defaultValue: 30, onValueChange }));
    if (stockRange) {
      await setThumbProgress("first", 35, { current: 30, advertised: false, handled: false });
    }
    await adjustThumb("first", "increment", 30);
    expectValue("first", 31);
    expectRequests(onValueChange, [31]);
  });
});
