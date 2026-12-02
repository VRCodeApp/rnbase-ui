import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Slider } from "@rnbase-ui/react/slider";

function touch(x: number) {
  return { nativeEvent: { locationX: x, locationY: 0, pageX: x, pageY: 0, identifier: 1 } };
}

async function renderSlider(props: Slider.Root.Props) {
  await render(
    <Slider.Root {...props}>
      <Slider.Control testID="control">
        <Slider.Thumb index={0} />
        {Array.isArray(props.defaultValue) && <Slider.Thumb index={1} />}
      </Slider.Control>
    </Slider.Root>,
  );
  const control = screen.getByTestId("control");
  await fireEvent(control, "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 100, height: 20 } },
  });
  return control;
}

describe("<Slider.Root />", () => {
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
