import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { Meter } from "@rnbase-ui/react/meter";
import { Progress } from "@rnbase-ui/react/progress";

describe("Native Meter and Progress range presentation", () => {
  // MeterRoot.test.tsx and MeterIndicator.test.tsx — localized value, updates and bounds.
  it("publishes the clamped meter value and updates indicator width", async () => {
    const widget = (value: number, min = 10, max = 30) => (
      <Meter.Root value={value} min={min} max={max} locale="de-DE" aria-label="Storage">
        <Meter.Track>
          <Meter.Indicator testID="meter-fill" />
        </Meter.Track>
        <Meter.Value />
      </Meter.Root>
    );
    const { rerender } = await render(widget(20));
    const meter = screen.getByRole("meter", { name: "Storage" });
    const localized = new Intl.NumberFormat("de-DE", { style: "percent" }).format(0.5);
    expect(meter).toHaveAccessibilityValue({ min: 10, max: 30, now: 20, text: localized });
    expect(
      screen.getByText(localized, { includeHiddenElements: true, normalizer: (text) => text }),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("meter-fill")).toHaveStyle({ start: 0, width: "50%" });
    await rerender(widget(40));
    expect(meter).toHaveAccessibilityValue({ now: 30 });
    expect(screen.getByTestId("meter-fill")).toHaveStyle({ width: "100%" });
    await rerender(widget(5, 5, 5));
    expect(screen.getByTestId("meter-fill")).toHaveStyle({ width: "0%" });
  });

  // ProgressRoot.test.tsx and ProgressIndicator.test.tsx — indeterminate, determinate, complete.
  it("switches from indeterminate to determinate and clamps completed progress", async () => {
    const widget = (value: number | null) => (
      <Progress.Root value={value} min={20} max={40} aria-label="Upload">
        <Progress.Track>
          <Progress.Indicator testID="progress-fill" />
        </Progress.Track>
        <Progress.Value />
      </Progress.Root>
    );
    const { rerender } = await render(widget(null));
    const progress = screen.getByRole("progressbar", { name: "Upload" });
    const fill = screen.getByTestId("progress-fill");
    expect(progress).toHaveAccessibilityValue({ min: 20, max: 40, text: "indeterminate progress" });
    expect(progress.props.accessibilityValue.now).toBeUndefined();
    expect(fill).not.toHaveStyle({ width: "0%" });
    await rerender(widget(25));
    expect(progress).toHaveAccessibilityValue({ now: 25 });
    expect(fill).toHaveStyle({ width: "25%" });
    await rerender(widget(50));
    expect(progress).toHaveAccessibilityValue({ now: 40 });
    expect(fill).toHaveStyle({ width: "100%" });
  });
});
