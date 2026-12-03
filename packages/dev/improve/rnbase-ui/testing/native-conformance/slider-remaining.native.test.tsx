import * as React from "react";
import { StyleSheet, Text, View } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Slider } from "@rnbase-ui/react/slider";

type Host = ReturnType<typeof screen.getByTestId>;
type ViewRef = React.ComponentRef<typeof View>;

const control = () => screen.getByTestId("control");
const thumb = (index = 0) => screen.getByTestId(`thumb-${index}`);
const indicator = () => screen.getByTestId("indicator");

function contact(x: number, y = 0) {
  const touch = { target: 1, locationX: x, locationY: y, pageX: x, pageY: y, identifier: 1 };
  return { nativeEvent: touch };
}

async function layout(host: Host, width: number, height = 10) {
  await fireEvent(host, "layout", { nativeEvent: { layout: { x: 0, y: 0, width, height } } });
}

function MeasuredSlider({
  label,
  thumbRef,
  ...props
}: Slider.Root.Props & { label?: string; thumbRef?: React.Ref<ViewRef> }) {
  const value = props.value ?? props.defaultValue ?? 0;
  const values = Array.isArray(value) ? value : [value];
  return (
    <Slider.Root testID="root" aria-labelledby={label} {...props}>
      <Slider.Value testID="output" />
      <Slider.Control testID="control">
        <Slider.Track>
          <Slider.Indicator testID="indicator" />
          {values.map((_, index) => (
            <Slider.Thumb
              key={index}
              index={index}
              testID={`thumb-${index}`}
              inputRef={index === 0 ? thumbRef : undefined}
            />
          ))}
        </Slider.Track>
      </Slider.Control>
    </Slider.Root>
  );
}

function expectEdge(edge: "start" | "end", thumbNode: Host) {
  const thumbPosition = StyleSheet.flatten(thumbNode.props.style).start;
  const indicatorStyle = StyleSheet.flatten(indicator().props.style);
  expect(typeof thumbPosition).toBe("number");
  expect(indicatorStyle.start + (edge === "end" ? indicatorStyle.width : 0)).toBeCloseTo(
    thumbPosition,
  );
}

describe("<Slider.Root />", () => {
  describe("ARIA attributes", () => {
    it("has the correct aria attributes", async () => {
      await render(<MeasuredSlider defaultValue={30} label="labelId" />);
      const slider = screen.getByRole("adjustable");
      expect(slider).toHaveProp("accessibilityLabelledBy", ["labelId"]);
      expect(screen.getByTestId("root")).toHaveProp("accessibilityLabelledBy", ["labelId"]);
      expect(slider).toHaveAccessibilityValue({ now: 30, min: 0, max: 100 });
      expect(slider).toHaveProp("data-orientation", "horizontal");
      await fireEvent(slider, "accessibilityAction", { nativeEvent: { actionName: "increment" } });
      expect(slider).toHaveAccessibilityValue({ now: 31 });
    });
  });

  describe("prop: orientation", () => {
    it("sets the `aria-orientation` attribute", async () => {
      await render(<MeasuredSlider orientation="vertical" />);
      await layout(control(), 10, 100);
      expect(thumb()).toHaveProp("data-orientation", "vertical");
      await fireEvent(control(), "responderGrant", contact(5, 25));
      expect(thumb()).toHaveAccessibilityValue({ now: 75 });
      await fireEvent(control(), "responderRelease", contact(5, 25));
    });
  });

  describe("events", () => {
    async function observeFocus(pressOnThumb: boolean) {
      const focus = jest.fn();
      await render(
        <MeasuredSlider
          defaultValue={30}
          step={pressOnThumb ? 10 : undefined}
          thumbRef={(host) => {
            if (host) Object.defineProperty(host, "focus", { configurable: true, value: focus });
          }}
        />,
      );
      await layout(control(), 100);
      await layout(thumb(), 10);
      expect(focus).not.toHaveBeenCalled();
      await fireEvent(
        pressOnThumb ? thumb() : control(),
        "responderGrant",
        contact(pressOnThumb ? 30 : 0),
      );
      expect(focus).toHaveBeenCalledTimes(1);
      if (pressOnThumb) {
        await fireEvent(control(), "responderMove", contact(50));
        expect(thumb()).toHaveAccessibilityValue({ now: 50 });
        expect(focus).toHaveBeenCalledTimes(1);
      }
    }
    it("should focus the slider when touching", () => observeFocus(false));
    it("should focus the slider when dragging", () => observeFocus(true));
  });

  describe("dragging state", () => {
    it("should not apply data-dragging for click modality", async () => {
      await render(<MeasuredSlider defaultValue={90} />);
      await layout(control(), 100);
      await fireEvent(control(), "responderGrant", contact(20));
      expect(control()).not.toHaveProp("data-dragging");
      await fireEvent(control(), "responderMove", contact(21));
      expect(control()).not.toHaveProp("data-dragging");
      await fireEvent(control(), "responderRelease", contact(0));
      expect(control()).not.toHaveProp("data-dragging");
    });

    it("should apply data-dragging for dragging modality", async () => {
      await render(<MeasuredSlider defaultValue={90} />);
      await layout(control(), 100);
      await fireEvent(control(), "responderGrant", contact(20));
      expect(control()).not.toHaveProp("data-dragging");
      await fireEvent(control(), "responderMove", contact(200));
      expect(control()).toHaveProp("data-dragging", "");
      expect(thumb()).toHaveAccessibilityValue({ now: 100 });
      await fireEvent(control(), "responderRelease", contact(0));
      expect(control()).not.toHaveProp("data-dragging");
    });
  });

  describe("prop: onValueChange", () => {
    it.each([
      { name: "readonly range", value: Object.freeze([2, 1]) },
      { name: "range", value: [2, 1] },
    ])("is called even if the $name did not change", async ({ value }) => {
      const onValueChange = jest.fn();
      await render(<MeasuredSlider min={0} max={5} value={value} onValueChange={onValueChange} />);
      await layout(control(), 100);
      await fireEvent(control(), "responderGrant", contact(41));
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange.mock.lastCall?.[0]).toEqual([1, 2]);
      expect(onValueChange.mock.lastCall?.[0]).not.toBe(value);
      expect(value).toEqual([2, 1]);
    });
  });
});

describe("<Slider.Thumb />", () => {
  describe("ARIA attributes", () => {
    it("formats aria-valuetext with en-US until hydrated, then with the runtime locale", async () => {
      const format = { maximumFractionDigits: 1 };
      const { rerender } = await render(
        <MeasuredSlider defaultValue={1000} max={2000} format={format} locale="en-US" />,
      );
      expect(thumb()).toHaveAccessibilityValue({
        now: 1000,
        text: (1000).toLocaleString("en-US", format),
      });
      await rerender(
        <MeasuredSlider defaultValue={1000} max={2000} format={format} locale="de-DE" />,
      );
      expect(thumb()).toHaveAccessibilityValue({
        now: 1000,
        text: (1000).toLocaleString("de-DE", format),
      });
    });
  });

  describe("events", () => {
    describe("focus and blur", () => {
      it("does not emit extra blur and focus events when restoring focus-visible", async () => {
        const focus = jest.fn();
        const blur = jest.fn();
        const ref = React.createRef<ViewRef>();
        await render(
          <Slider.Root defaultValue={40}>
            <Slider.Control testID="control">
              <Slider.Thumb testID="thumb-0" inputRef={ref} onFocus={focus} onBlur={blur} />
            </Slider.Control>
          </Slider.Root>,
        );
        const host = ref.current!;
        const requestFocus = jest.spyOn(host, "focus");
        requestFocus.mockClear();
        await layout(control(), 100);
        await fireEvent(control(), "responderGrant", contact(40));
        expect(requestFocus).toHaveBeenCalledTimes(1);
        await fireEvent(thumb(), "focus", { nativeEvent: {}, target: host, currentTarget: host });
        expect(focus).toHaveBeenCalledTimes(1);
        expect(focus.mock.lastCall?.[0].currentTarget === host).toBe(true);
        expect(blur).not.toHaveBeenCalled();
        await fireEvent(thumb(), "keyDown", {
          nativeEvent: { key: "ArrowRight" },
          preventDefault() {},
          stopPropagation() {},
        });
        expect(thumb()).toHaveAccessibilityValue({ now: 41 });
        expect(focus).toHaveBeenCalledTimes(1);
        expect(blur).not.toHaveBeenCalled();
        expect(requestFocus).toHaveBeenCalledTimes(1);
      });

      it("forwards focus and blur to the input so `currentTarget` is the input", async () => {
        const ref = React.createRef<ViewRef>();
        const focus = jest.fn((event: { currentTarget: unknown }) => event.currentTarget);
        const blur = jest.fn((event: { currentTarget: unknown }) => event.currentTarget);
        await render(
          <Slider.Root defaultValue={50}>
            <Slider.Control>
              <Slider.Thumb testID="thumb-0" inputRef={ref} onFocus={focus} onBlur={blur} />
            </Slider.Control>
          </Slider.Root>,
        );
        const host = ref.current!;
        expect(host).not.toBeNull();
        for (const [name, observer] of [
          ["focus", focus],
          ["blur", blur],
        ] as const) {
          await fireEvent(thumb(), name, { target: host, currentTarget: host, nativeEvent: {} });
          expect(observer).toHaveBeenCalledTimes(1);
          expect(observer.mock.results[0]?.value === host).toBe(true);
        }
      });
    });
  });

  describe("prop: tabIndex", () => {
    it("does not apply tabIndex to the thumb element by default", async () => {
      await render(<MeasuredSlider defaultValue={50} />);
      const adjustable = screen.getByRole("adjustable");
      expect(adjustable).not.toHaveProp("tabIndex");
      expect(adjustable).toHaveProp("focusable", true);
      expect(adjustable).toHaveProp("testID", "thumb-0");
    });

    it("can be removed from the tab sequence", async () => {
      await render(
        <Slider.Root defaultValue={50}>
          <Slider.Control>
            <Slider.Thumb tabIndex={-1} />
          </Slider.Control>
        </Slider.Root>,
      );
      expect(screen.getByRole("adjustable")).toHaveProp("focusable", false);
    });
  });

  describe("prop: inputRef", () => {
    it("can focus the input element", async () => {
      const thumbRef = React.createRef<ViewRef>();
      const inputRef = React.createRef<ViewRef>();
      await render(
        <>
          <Slider.Root defaultValue={50}>
            <Slider.Control>
              <Slider.Thumb ref={thumbRef} inputRef={inputRef} />
            </Slider.Control>
          </Slider.Root>
          <Button onClick={() => inputRef.current?.focus()}>Focus slider</Button>
        </>,
      );
      expect(inputRef.current).not.toBeNull();
      expect(inputRef.current === thumbRef.current).toBe(true);
      const focus = jest.spyOn(inputRef.current!, "focus");
      focus.mockClear();
      await fireEvent.press(screen.getByRole("button", { name: "Focus slider" }));
      expect(focus).toHaveBeenCalledTimes(1);
    });
  });

  describe("prop: children", () => {
    async function checkChild(title: string, renderThumb: Slider.Thumb.Props["render"]) {
      const onValueChange = jest.fn();
      await render(
        <Slider.Root defaultValue={50} onValueChange={onValueChange}>
          <Slider.Control>
            <Slider.Thumb render={renderThumb}>
              <Text>{title}</Text>
            </Slider.Thumb>
          </Slider.Control>
        </Slider.Root>,
      );
      expect(screen.getAllByText(title)).toHaveLength(1);
      const adjustable = screen.getByRole("adjustable");
      expect(adjustable).toHaveAccessibilityValue({ now: 50 });
      await fireEvent(adjustable, "accessibilityAction", {
        nativeEvent: { actionName: "increment" },
      });
      expect(onValueChange).toHaveBeenCalledWith(
        51,
        expect.objectContaining({ reason: "input-change" }),
      );
    }

    it("renders the nested input as a sibling to children", () =>
      checkChild("Default child", undefined));
    it("renders the nested input when using the short form render prop", () =>
      checkChild("Short child", <View />));
    it("renders the nested input when using the long form render prop", () =>
      checkChild("Long child", (props) => <View {...props} />));
  });

  describe("prop: thumbAlignment", () => {
    it("hides the thumb when min and max become equal", async () => {
      const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
      try {
        const { rerender } = await render(
          <MeasuredSlider value={0} min={0} max={100} thumbAlignment="edge" />,
        );
        await layout(control(), 200);
        await layout(thumb(), 40);
        expect(thumb()).not.toHaveStyle({ display: "none" });
        await rerender(<MeasuredSlider value={0} min={0} max={0} thumbAlignment="edge" />);
        expect(warn).toHaveBeenCalledWith(
          expect.stringContaining("Slider `max` must be greater than `min`."),
        );
        const hidden = screen.getByTestId("thumb-0", { includeHiddenElements: true });
        expect(hidden).toHaveStyle({ display: "none" });
        expect(screen.queryByRole("adjustable")).toBeNull();
      } finally {
        warn.mockRestore();
      }
    });

    it.each([
      { name: "with a resize", nextWidth: 600 },
      { name: "without a resize", nextWidth: 200 },
    ])(
      "moves the indicator end to a thumb that becomes the last thumb ($name)",
      async ({ nextWidth }) => {
        const { rerender } = await render(
          <MeasuredSlider value={[20, 50, 80]} thumbAlignment="edge" />,
        );
        await layout(control(), 200);
        for (let index = 0; index < 3; index += 1) await layout(thumb(index), 40);
        expectEdge("end", thumb(2));
        await rerender(<MeasuredSlider value={[20, 50]} thumbAlignment="edge" />);
        expect(screen.queryByTestId("thumb-2")).toBeNull();
        if (nextWidth !== 200) await layout(control(), nextWidth);
        expectEdge("end", thumb(1));
        expect(thumb(1)).toHaveStyle({ start: nextWidth / 2 });
      },
    );

    it("moves the indicator start to a thumb that becomes the first thumb", async () => {
      const example = (values: number[]) => (
        <Slider.Root value={values} thumbAlignment="edge">
          <Slider.Control testID="control">
            <Slider.Track>
              <Slider.Indicator testID="indicator" />
              {values.map((value, index) => (
                <Slider.Thumb key={value} index={index} testID={`value-${value}`} />
              ))}
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>
      );
      const { rerender } = await render(example([20, 50, 80]));
      await layout(control(), 200);
      for (const value of [20, 50, 80]) await layout(screen.getByTestId(`value-${value}`), 40);
      expectEdge("start", screen.getByTestId("value-20"));
      await rerender(example([50, 80]));
      expect(screen.queryByTestId("value-20")).toBeNull();
      expectEdge("start", screen.getByTestId("value-50"));
    });

    describe("updates inset positions before the next paint", () => {
      async function renderEdgeSlider() {
        await render(<MeasuredSlider defaultValue={0} thumbAlignment="edge" />);
        await layout(control(), 200);
        await layout(thumb(), 40);
        expect(thumb()).toHaveStyle({
          start: 20,
          transform: [{ translateX: -20 }, { translateY: -5 }],
        });
      }

      it("after the control resizes", async () => {
        await renderEdgeSlider();
        await layout(control(), 600);
        expect(thumb()).toHaveStyle({
          start: 20,
          transform: [{ translateX: -20 }, { translateY: -5 }],
        });
        expect(thumb()).not.toHaveStyle({ display: "none" });
      });

      it("after the slider is shown again", async () => {
        await renderEdgeSlider();
        await layout(control(), 0, 0);
        expect(thumb()).toHaveStyle({ start: "0%" });
        await layout(control(), 200);
        expect(thumb()).toHaveStyle({
          start: 20,
          transform: [{ translateX: -20 }, { translateY: -5 }],
        });
        expect(thumb()).not.toHaveStyle({ display: "none" });
      });
    });
  });
});

describe("<Slider.Value />", () => {
  it("associates the output with every thumb input", async () => {
    await render(<MeasuredSlider defaultValue={[40, 65]} />);
    const ids = screen.getAllByRole("adjustable").map((node) => node.props.nativeID);
    expect(ids).toHaveLength(2);
    expect(ids).toEqual([expect.stringMatching(/\S/), expect.stringMatching(/\S/)]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(screen.getByTestId("output")).toHaveTextContent("40 – 65");
  });
});

it("preserves an exact fractional step gap while pushing a range with measured input", async () => {
  const onValueChange = jest.fn();
  const onValueCommitted = jest.fn();
  await render(
    <MeasuredSlider
      defaultValue={[0, 1]}
      min={0}
      max={10}
      step={0.2}
      minStepsBetweenValues={2}
      onValueChange={onValueChange}
      onValueCommitted={onValueCommitted}
    />,
  );
  await layout(control(), 100);
  await fireEvent(control(), "responderGrant", contact(0));
  await fireEvent(control(), "responderMove", contact(8));
  expect(thumb()).toHaveAccessibilityValue({ now: 0.8 });
  expect(thumb(1)).toHaveAccessibilityValue({ now: 1.2 });
  expect(onValueChange).toHaveBeenLastCalledWith(
    [0.8, 1.2],
    expect.objectContaining({ reason: "drag", activeThumbIndex: 0 }),
  );
  await fireEvent(control(), "responderRelease", contact(8));
  expect(onValueCommitted).toHaveBeenCalledTimes(1);
  expect(onValueCommitted).toHaveBeenCalledWith(
    [0.8, 1.2],
    expect.objectContaining({ reason: "drag" }),
  );
});

describe("resolveThumbCollision", () => {
  async function start(
    values: number[],
    index: number,
    minStepsBetweenValues = 5,
    behavior: "push" | "swap" = "swap",
    controlled = false,
  ) {
    const onValueChange = jest.fn();
    const onValueCommitted = jest.fn();
    await render(
      <MeasuredSlider
        {...(controlled ? { value: values } : { defaultValue: values })}
        minStepsBetweenValues={minStepsBetweenValues}
        thumbCollisionBehavior={behavior}
        onValueChange={onValueChange}
        onValueCommitted={onValueCommitted}
      />,
    );
    await layout(control(), 100);
    await fireEvent(control(), "responderGrant", contact(values[index]!));
    return {
      onValueChange,
      onValueCommitted,
      move: (value: number) => fireEvent(control(), "responderMove", contact(value)),
      release: (value: number) => fireEvent(control(), "responderRelease", contact(value)),
    };
  }
  const values = () =>
    screen.getAllByRole("adjustable").map((node) => node.props.accessibilityValue.now);
  function expectActive(index: number) {
    expect(thumb(index)).toHaveProp("data-dragging", "");
    expect(thumb(1 - index)).not.toHaveProp("data-dragging");
  }

  it("keeps pushed thumbs in place when moving backward in push mode", async () => {
    const gesture = await start([20, 40], 0, 0, "push");
    await gesture.move(70);
    expect(values()).toEqual([70, 70]);
    await gesture.move(30);
    expect(values()).toEqual([30, 70]);
    expectActive(0);
    expect(gesture.onValueChange.mock.calls).toEqual([
      [[70, 70], expect.objectContaining({ activeThumbIndex: 0, reason: "drag" })],
      [[30, 70], expect.objectContaining({ activeThumbIndex: 0, reason: "drag" })],
    ]);
  });

  it("maintains swap continuity with minimum steps when provided current and initial values", async () => {
    const gesture = await start([20, 80], 0, 10, "swap", true);
    await gesture.move(85);
    expectActive(1);
    await gesture.move(95);
    expectActive(1);
    expect(gesture.onValueChange.mock.calls).toEqual([
      [[70, 85], expect.objectContaining({ activeThumbIndex: 1, reason: "drag" })],
      [[70, 95], expect.objectContaining({ activeThumbIndex: 1, reason: "drag" })],
    ]);
    await gesture.release(95);
    expect(gesture.onValueCommitted).toHaveBeenCalledWith(
      [70, 95],
      expect.objectContaining({ reason: "drag" }),
    );
  });

  it("does not swap before reaching neighbour value with minimum steps", async () => {
    const gesture = await start([25, 45], 0);
    await gesture.move(40);
    await gesture.move(44);
    expect(values()).toEqual([40, 45]);
    expectActive(0);
    expect(gesture.onValueChange).toHaveBeenCalledTimes(1);
  });

  it("swaps once reaching the neighbour value with minimum steps", async () => {
    const gesture = await start([25, 45], 0);
    await gesture.move(40);
    await gesture.move(45);
    expect(values()).toEqual([40, 45]);
    expectActive(1);
    expect(gesture.onValueChange).toHaveBeenCalledTimes(1);
  });

  it("does not swap backward before reaching neighbour value with minimum steps", async () => {
    const gesture = await start([25, 45], 1);
    await gesture.move(40);
    await gesture.move(29);
    expect(values()).toEqual([25, 30]);
    expectActive(1);
  });

  it("swaps backward once reaching the neighbour value with minimum steps", async () => {
    const gesture = await start([25, 45], 1);
    await gesture.move(40);
    await gesture.move(25);
    expect(values()).toEqual([25, 30]);
    expectActive(0);
  });

  it("does not move the clamped neighbour when swapping across with minimum steps", async () => {
    const gesture = await start([25, 45], 0);
    await gesture.move(40);
    await gesture.move(46);
    expect(values()).toEqual([40, 46]);
    expectActive(1);
    expect(gesture.onValueChange).toHaveBeenLastCalledWith(
      [40, 46],
      expect.objectContaining({ activeThumbIndex: 1 }),
    );
  });
});
