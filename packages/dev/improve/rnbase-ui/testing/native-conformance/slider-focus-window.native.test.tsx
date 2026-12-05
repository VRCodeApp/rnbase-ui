import * as React from "react";
import { fabric } from "#slider-keyboard-fabric";
import {
  expectValue,
  focusThumb,
  inspectThumb,
  keyDown,
  mount,
  tabTo,
  updateSlider,
} from "#slider-keyboard-replay";

const { Field } = require("@rnbase-ui/react/field") as typeof import("@rnbase-ui/react/field");
const { Slider } = require("@rnbase-ui/react/slider") as typeof import("@rnbase-ui/react/slider");
const { View } = require("react-native") as typeof import("react-native");

type ThumbProps = React.ComponentProps<typeof Slider.Thumb>;
const find = (name: string) => fabric.find(1, name)!;
const nativeFocusEvents = { nativeFocusEvents: true };

function scene() {
  const callbacks: [string, string, unknown][] = [];
  const firstRef = React.createRef<React.ComponentRef<typeof View>>();
  let fieldFocused: boolean;
  let sliderFocused: boolean;
  const change = jest.fn();
  const commit = jest.fn();
  function thumb(name: string, props: ThumbProps = {}) {
    return (
      <Slider.Thumb
        testID={name}
        inputRef={name === "first" ? firstRef : undefined}
        onFocus={(event) => {
          callbacks.push(["focus", name, event.currentTarget]);
          props.onFocus?.(event);
        }}
        onBlur={(event) => callbacks.push(["blur", name, event.currentTarget])}
        index={props.index}
        disabled={props.disabled}
        onKeyDown={props.onKeyDown}
        aria-valuetext={props["aria-valuetext"]}
      />
    );
  }

  function tree({
    rootDisabled = false,
    firstDisabled = false,
    firstMounted = true,
    value = 30,
    third = false,
    firstProps = {},
    thirdProps = {},
  }: {
    rootDisabled?: boolean;
    firstDisabled?: boolean;
    firstMounted?: boolean;
    value?: number | number[];
    third?: boolean;
    firstProps?: ThumbProps;
    thirdProps?: ThumbProps;
  } = {}) {
    return (
      <Field.Root
        render={(props, state) => {
          fieldFocused = state.focused;
          return <View {...props} />;
        }}
      >
        <Slider.Root
          render={(props, state) => {
            sliderFocused = state.focused;
            return <View {...props} />;
          }}
          value={value}
          disabled={rootDisabled}
          onValueChange={change}
          onValueCommitted={commit}
        >
          <Slider.Control testID="control">
            {firstMounted && thumb("first", { index: 0, disabled: firstDisabled, ...firstProps })}
            {Array.isArray(value) && thumb("second", { index: 1 })}
            {third && thumb("third", { index: 2, ...thirdProps })}
          </Slider.Control>
        </Slider.Root>
      </Field.Root>
    );
  }

  function expectFocused(expected: boolean) {
    expect(fieldFocused).toBe(expected);
    expect(sliderFocused).toBe(expected);
  }

  return { callbacks, firstRef, change, commit, tree, expectFocused };
}

const blur = (target: string) => ({ type: "topBlur" as const, target });
const focus = (target: string) => ({ type: "topFocus" as const, target });

describe("<Slider.Root />", () => {
  describe("prop: disabled", () => {
    it("explicitly blurs the focused thumb when disabled", async () => {
      const { callbacks, firstRef, change, commit, tree, expectFocused } = scene();
      await mount(tree(), nativeFocusEvents);
      const first = find("first");
      expectValue("first", 30);
      await tabTo("first");
      expectFocused(true);
      await updateSlider(tree({ rootDisabled: true }), {
        target: "before",
        blur: "first",
        events: [blur("first"), focus("before")],
        onCommit: () => expectFocused(false),
      });
      expect(find("first").tag).toBe(first.tag);
      expect(find("first").props).toMatchObject({ accessibilityState: { disabled: true } });
      expectFocused(false);
      expect(callbacks).toEqual([
        ["focus", "first", firstRef.current],
        ["blur", "first", firstRef.current],
      ]);
      await tabTo("after");
      await updateSlider(tree(), { target: "after", events: [] });
      expect(find("first").tag).toBe(first.tag);
      expectFocused(false);
      await tabTo("first", true);
      expectFocused(true);
      expect(callbacks.at(-1)).toEqual(["focus", "first", firstRef.current]);
      expect(change).not.toHaveBeenCalled();
      expect(commit).not.toHaveBeenCalled();
    });
  });

  describe("Field", () => {
    describe("[data-focused] without a blur event", () => {
      it("is removed when the focused thumb becomes disabled", async () => {
        const { tree, expectFocused } = scene();
        await mount(tree(), nativeFocusEvents);
        await tabTo("first");
        expectFocused(true);
        await updateSlider(tree({ firstDisabled: true }), {
          target: "before",
          blur: "first",
          events: [blur("first"), focus("before")],
          onCommit: () => expectFocused(false),
        });
        expectFocused(false);
        await tabTo("after");
      });

      it("is removed when the focused thumb unmounts", async () => {
        const { callbacks, tree, expectFocused } = scene();
        await mount(tree(), nativeFocusEvents);
        await tabTo("first");
        expectFocused(true);
        await updateSlider(tree({ firstMounted: false }), {
          target: "before",
          events: [blur("first"), focus("before")],
          onCommit: () => expectFocused(false),
        });
        expect(fabric.find(1, "first")).toBeUndefined();
        expectFocused(false);
        expect(callbacks.map(([type, name]) => [type, name])).toEqual([["focus", "first"]]);
        await tabTo("after");
      });

      it("is kept when focus moved to a sibling before the first thumb is disabled", async () => {
        const { callbacks, tree, expectFocused } = scene();
        const value = [20, 40];
        await mount(tree({ value }), nativeFocusEvents);
        await tabTo("first");
        await tabTo("second");
        expectFocused(true);
        await updateSlider(tree({ value, firstDisabled: true }), { target: "second", events: [] });
        expectFocused(true);
        expect(callbacks.map(([type, name]) => [type, name])).toEqual([
          ["focus", "first"],
          ["blur", "first"],
          ["focus", "second"],
        ]);
        await tabTo("after");
      });

      it("is kept when a sibling thumb is disabled or unmounted", async () => {
        const { tree, expectFocused } = scene();
        const value = [20, 40];
        await mount(tree({ value }), nativeFocusEvents);
        await focusThumb("second");
        expectFocused(true);
        const second = find("second");
        await updateSlider(tree({ value, firstDisabled: true }), { target: "second", events: [] });
        expectFocused(true);
        await updateSlider(tree({ value, firstMounted: false }), { target: "second", events: [] });
        expect(find("second").tag).toBe(second.tag);
        expectFocused(true);
        await tabTo("after");
      });
    });
  });
});

describe("Android Slider window focus", () => {
  it("restores fractional accessibility metadata on the thumb skipped while its range entry is missing", async () => {
    const { tree, expectFocused, change, commit } = scene();
    const thirdProps = { "aria-valuetext": "Upper limit" };
    const values = [0.2, 0.5, 0.8];
    const range = {
      className: "android.widget.SeekBar",
      description: "Upper limit",
      range: { type: 1, min: 0.5, max: 100, now: Math.fround(0.8) },
    };
    const projected = { min: 0.5, max: 100, now: 0.8, text: "Upper limit" };
    await mount(tree({ value: values, third: true, thirdProps }), nativeFocusEvents);
    const tag = find("third").tag;
    await focusThumb("third");
    inspectThumb("third", projected, range);
    await updateSlider(tree({ value: values.slice(0, 2), third: true, thirdProps }), {
      target: "before",
      afterProps: "third",
      blur: "third",
      events: [blur("third"), focus("before")],
    });
    expectFocused(false);
    inspectThumb("third", { ...projected, now: undefined }, { ...range, range: null });
    await tabTo("first");
    await tabTo("second");
    await tabTo("after");
    await updateSlider(tree({ value: values, third: true, thirdProps }), {
      target: "after",
      events: [],
    });
    expect(find("third").tag).toBe(tag);
    inspectThumb("third", projected, range);
    await tabTo("third", true);
    expectFocused(true);
    expect(change).not.toHaveBeenCalled();
    expect(commit).not.toHaveBeenCalled();
  });

  it("preserves a public adjustment veto after the same thumb is re-enabled", async () => {
    const { tree, change, commit } = scene();
    const onKeyDown = jest.fn((event: Parameters<NonNullable<ThumbProps["onKeyDown"]>>[0]) => {
      event.preventDefault();
    });
    const firstProps = { onKeyDown };
    await mount(tree({ firstProps }), nativeFocusEvents);
    await tabTo("first");
    await updateSlider(tree({ firstProps, firstDisabled: true }), {
      target: "before",
      blur: "first",
      events: [blur("first"), focus("before")],
    });
    await tabTo("after");
    await updateSlider(tree({ firstProps }), { target: "after", events: [] });
    await tabTo("first", true);
    await keyDown("first", "ArrowRight");
    expect(onKeyDown).toHaveBeenCalledTimes(1);
    expectValue("first", 30);
    expect(change).not.toHaveBeenCalled();
    expect(commit).not.toHaveBeenCalled();
  });

  it("skips a rendered thumb with a removed range entry and restores its stop when the entry returns", async () => {
    const { tree, expectFocused, change, commit } = scene();
    const value = [20, 40, 70];
    const onKeyDown = jest.fn();
    const thirdProps = { onKeyDown };
    await mount(tree({ value, third: true, thirdProps }), nativeFocusEvents);
    const third = find("third");
    await tabTo("first");
    await tabTo("second");
    await tabTo("third");
    expectFocused(true);
    await updateSlider(tree({ value: [20, 40], third: true, thirdProps }), {
      target: "before",
      afterProps: "third",
      blur: "third",
      events: [blur("third"), focus("before")],
      onCommit: () => expectFocused(false),
    });
    expect(find("third").tag).toBe(third.tag);
    expectFocused(false);
    await tabTo("first");
    await tabTo("second");
    await tabTo("after");
    await updateSlider(tree({ value, third: true, thirdProps }), { target: "after", events: [] });
    expect(find("third").tag).toBe(third.tag);
    expectFocused(false);
    await tabTo("third", true);
    expectFocused(true);
    expectValue("third", 70);
    expect(change).not.toHaveBeenCalled();
    expect(commit).not.toHaveBeenCalled();
    onKeyDown.mockClear();
    await keyDown("third", "PageDown");
    expectFocused(true);
    expect(onKeyDown).toHaveBeenCalledTimes(1);
    expect(onKeyDown.mock.lastCall?.[0].nativeEvent.key).toBe("PageDown");
    expect(change).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledWith(
      [20, 40, 60],
      expect.objectContaining({ activeThumbIndex: 2, reason: "keyboard" }),
    );
    expect(commit).toHaveBeenCalledTimes(1);
    expect(commit).toHaveBeenCalledWith(
      [20, 40, 60],
      expect.objectContaining({ reason: "keyboard" }),
    );
  });
});
