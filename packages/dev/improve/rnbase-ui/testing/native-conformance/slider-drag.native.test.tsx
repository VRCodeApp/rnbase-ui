import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Field } from "@rnbase-ui/react/field";
import { Slider } from "@rnbase-ui/react/slider";

function touch(x: number) {
  return { nativeEvent: { locationX: x, locationY: 0, pageX: x, pageY: 0, identifier: 1 } };
}

async function renderSlider(props: Slider.Root.Props) {
  const currentValue = props.value ?? props.defaultValue;
  await render(
    <Field.Root>
      <Slider.Root {...props}>
        <Slider.Control testID="control">
          <Slider.Thumb index={0} testID="first-thumb" />
          {Array.isArray(currentValue) && <Slider.Thumb index={1} testID="second-thumb" />}
        </Slider.Control>
      </Slider.Root>
    </Field.Root>,
  );
  const control = screen.getByTestId("control");
  await fireEvent(control, "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 100, height: 20 } },
  });
  return control;
}

describe("<Slider.Root />", () => {
  it("keeps the focused thumb styled when a track contact ends", async () => {
    const control = await renderSlider({ defaultValue: 40 });
    const thumb = screen.getByTestId("first-thumb");

    await fireEvent(control, "responderGrant", touch(40));
    // The host can receive native input focus while the contact is still held.
    await fireEvent(thumb, "focus", { nativeEvent: {} });
    expect(thumb).toHaveProp("data-focused", "");

    await fireEvent(control, "responderRelease", touch(40));
    expect(thumb).toHaveProp("data-focused", "");

    await fireEvent(thumb, "blur", { nativeEvent: {} });
    expect(thumb).not.toHaveProp("data-focused");
  });

  it("gives the last used thumb priority when measured thumb bounds overlap", async () => {
    const control = await renderSlider({ defaultValue: [25, 30] });
    const first = screen.getByTestId("first-thumb");
    const second = screen.getByTestId("second-thumb");
    await fireEvent.layout(first, { x: 15, y: 0, width: 20, height: 20 });
    await fireEvent.layout(second, { x: 20, y: 0, width: 20, height: 20 });

    await fireEvent(control, "responderGrant", touch(16));
    await fireEvent(control, "responderRelease", touch(16));
    expect(first).toHaveAccessibilityValue({ now: 25 });
    expect(second).toHaveAccessibilityValue({ now: 30 });

    await fireEvent(control, "responderGrant", touch(25));
    await fireEvent(control, "responderMove", touch(15));
    await fireEvent(control, "responderRelease", touch(15));
    expect(first).toHaveAccessibilityValue({ now: 15 });
    expect(second).toHaveAccessibilityValue({ now: 30 });
  });

  describe("prop: onValueChange", () => {
    it.each(["thumb drag", "track press"] as const)(
      "keeps focus and the active index on the logical thumb after a swap from a %s",
      async (interaction) => {
        const onValueChange = jest.fn();
        const onValueCommitted = jest.fn();
        const control = await renderSlider({
          defaultValue: [20, 40],
          thumbCollisionBehavior: "swap",
          onValueChange,
          onValueCommitted,
        });
        const first = screen.getByTestId("first-thumb");
        const second = screen.getByTestId("second-thumb");
        if (interaction === "thumb drag") {
          await fireEvent(first, "layout", {
            nativeEvent: { layout: { x: 15, y: 0, width: 10, height: 10 } },
          });
        }
        await fireEvent(first, "focus", { nativeEvent: {} });
        expect(first).toHaveProp("data-focused", "");
        await fireEvent(control, "responderGrant", touch(20));
        await fireEvent(control, "responderMove", touch(70));
        expect(onValueChange).toHaveBeenLastCalledWith(
          [40, 70],
          expect.objectContaining({ reason: "drag", activeThumbIndex: 1 }),
        );
        expect(first).not.toHaveProp("data-focused");
        expect(second).toHaveProp("data-focused", "");
        expect(first).toHaveAccessibilityValue({ now: 40 });
        expect(second).toHaveAccessibilityValue({ now: 70 });
        await fireEvent(control, "responderRelease", touch(70));
        expect(onValueCommitted).toHaveBeenCalledTimes(1);
        expect(onValueCommitted).toHaveBeenCalledWith(
          [40, 70],
          expect.objectContaining({ reason: "drag" }),
        );
      },
    );

    it('should pass "name" and "value" as part of the event.target for onValueChange', async () => {
      const change = jest.fn();
      await renderSlider({ name: "change-testing", value: 3, onValueChange: change });
      await fireEvent(screen.getByRole("adjustable"), "accessibilityAction", {
        nativeEvent: { actionName: "increment", target: 42 },
      });
      expect(change).toHaveBeenCalledTimes(1);
      expect(change).toHaveBeenCalledWith(
        4,
        expect.objectContaining({
          event: expect.objectContaining({ target: { name: "change-testing", value: 4 } }),
        }),
      );
    });

    it("should not rely on the global event when cloning change events", async () => {
      const descriptor = Object.getOwnPropertyDescriptor(globalThis, "event");
      const fakeEvent = {
        type: "click",
        constructor: class {
          constructor() {
            throw new Error("Should not construct global event");
          }
        },
      };
      const change = jest.fn();
      await renderSlider({ name: "change-testing", value: 3, onValueChange: change });
      Object.defineProperty(globalThis, "event", {
        configurable: true,
        get: () => fakeEvent,
        set() {},
      });
      try {
        await fireEvent(screen.getByRole("adjustable"), "accessibilityAction", {
          nativeEvent: { actionName: "increment", target: 42 },
        });
        expect(change).toHaveBeenCalledTimes(1);
        expect(change.mock.lastCall?.[1].event).toMatchObject({
          actionName: "increment",
          target: { name: "change-testing", value: 4 },
        });
      } finally {
        if (descriptor) Object.defineProperty(globalThis, "event", descriptor);
        else Reflect.deleteProperty(globalThis, "event");
      }
    });
  });

  describe("prop: onValueCommitted", () => {
    async function canceledGesture(drag: boolean) {
      let cancel = false;
      const change = jest.fn((_value, details: Slider.Root.ChangeEventDetails) => {
        if (cancel) details.cancel();
      });
      const commit = jest.fn();
      const control = await renderSlider({
        defaultValue: 0,
        onValueChange: change,
        onValueCommitted: commit,
      });
      const thumb = screen.getByRole("adjustable");

      await fireEvent(control, "responderGrant", touch(10));
      await fireEvent(control, "responderRelease", touch(10));
      expect(commit).toHaveBeenCalledTimes(1);
      expect(commit).toHaveBeenCalledWith(10, expect.objectContaining({ reason: "track-press" }));
      expect(thumb).toHaveAccessibilityValue({ now: 10 });

      cancel = true;
      change.mockClear();
      commit.mockClear();
      await fireEvent(control, "responderGrant", touch(drag ? 10 : 20));
      if (drag) await fireEvent(control, "responderMove", touch(20));
      await fireEvent(control, "responderRelease", touch(20));
      expect(change).toHaveBeenCalledTimes(1);
      expect(change).toHaveBeenCalledWith(
        20,
        expect.objectContaining({ reason: drag ? "drag" : "track-press" }),
      );
      expect(commit).not.toHaveBeenCalled();
      expect(thumb).toHaveAccessibilityValue({ now: 10 });
    }

    it("does not commit a canceled track press", async () => canceledGesture(false));
    it("does not commit a canceled drag", async () => canceledGesture(true));

    async function expectLastAppliedValue(
      defaultValue: Slider.Root.Props["defaultValue"],
      committedValue: number | number[],
      thumbValues: number[],
    ) {
      let cancel = false;
      const change = jest.fn((_value, details: Slider.Root.ChangeEventDetails) => {
        if (cancel) details.cancel();
      });
      const commit = jest.fn();
      const control = await renderSlider({
        defaultValue,
        onValueChange: change,
        onValueCommitted: commit,
      });
      await fireEvent(control, "responderGrant", touch(20));
      await fireEvent(control, "responderMove", touch(40));
      cancel = true;
      await fireEvent(control, "responderMove", touch(60));
      await fireEvent(control, "responderRelease", touch(60));

      expect(change).toHaveBeenCalledTimes(2);
      expect(commit).toHaveBeenCalledTimes(1);
      expect(commit).toHaveBeenCalledWith(
        committedValue,
        expect.objectContaining({ reason: "drag" }),
      );
      const thumbs = screen.getAllByRole("adjustable");
      expect(thumbs).toHaveLength(thumbValues.length);
      thumbs.forEach((thumb, index) =>
        expect(thumb).toHaveAccessibilityValue({ now: thumbValues[index] }),
      );
    }

    it("commits the last applied value when a later move is canceled", async () => {
      await expectLastAppliedValue(20, 40, [40]);
    });

    it("commits the last applied range value when a later move is canceled", async () => {
      await expectLastAppliedValue([20, 80], [40, 80], [40, 80]);
    });
  });
});
