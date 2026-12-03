import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Slider } from "@rnbase-ui/react/slider";

async function slider(value: number | number[], width: number, inset = false) {
  const committed = jest.fn();
  const values = Array.isArray(value) ? value : [value];
  await render(
    <Slider.Root
      defaultValue={value}
      thumbAlignment={inset ? "edge" : undefined}
      onValueCommitted={committed}
    >
      <Slider.Control testID="control" style={{ width, height: 20 }}>
        {values.map((_, index) => (
          <Slider.Thumb
            key={index}
            index={index}
            testID={`thumb-${index}`}
            style={{ width: 20, height: 20 }}
          />
        ))}
      </Slider.Control>
      <Slider.Value testID="output" />
    </Slider.Root>,
  );
  const control = screen.getByTestId("control");
  await fireEvent(control, "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width, height: 20 } },
  });
  for (const [index, initial] of values.entries()) {
    const x = inset ? ((width - 20) * initial) / 100 : (width * initial) / 100 - 10;
    await fireEvent(screen.getByTestId(`thumb-${index}`), "layout", {
      nativeEvent: { layout: { x, y: 0, width: 20, height: 20 } },
    });
  }
  return {
    output: screen.getByRole("status"),
    committed,
    contact: async (from: number, to = from) => {
      const sample = (x: number) => ({
        nativeEvent: { pageX: x, pageY: 10, locationX: x, locationY: 10, identifier: 1 },
      });
      await fireEvent(control, "responderGrant", sample(from));
      if (from !== to) await fireEvent(control, "responderMove", sample(to));
      await fireEvent(control, "responderRelease", sample(to));
    },
  };
}

describe("e2e", () => {
  describe("<Slider />", () => {
    it("overlapping thumbs", async () => {
      const { output, contact, committed } = await slider([25, 30], 100);
      expect(output).toHaveTextContent(/^25 – 30$/);
      await contact(25, 100);
      expect(output).toHaveTextContent(/^25 – 100$/);
      expect(committed).toHaveBeenCalledTimes(1);
      expect(committed).toHaveBeenCalledWith(
        [25, 100],
        expect.objectContaining({ reason: "drag" }),
      );
    });

    it("overlapping thumbs at max", async () => {
      const { output, contact, committed } = await slider([100, 100], 100);
      expect(output).toHaveTextContent(/^100 – 100$/);
      await contact(100, 50);
      expect(output).toHaveTextContent(/^50 – 100$/);
      expect(committed).toHaveBeenCalledTimes(1);
      expect(committed).toHaveBeenCalledWith(
        [50, 100],
        expect.objectContaining({ reason: "drag" }),
      );
    });

    it("inset thumbs", async () => {
      const { output, contact } = await slider(30, 120, true);
      expect(output).toHaveTextContent(/^30$/);
      await contact(10);
      expect(output).toHaveTextContent(/^0$/);
      await contact(110);
      expect(output).toHaveTextContent(/^100$/);
      await contact(110, 90);
      expect(output).toHaveTextContent(/^80$/);
    });
  });
});
