import * as React from "react";
import { StyleSheet, View } from "react-native";
import { render, screen } from "@testing-library/react-native";
import { Progress } from "@rnbase-ui/react/progress";

describe("<Progress.Indicator />", () => {
  describe("internal styles", () => {
    it("determinate", async () => {
      await render(
        <Progress.Root value={33}>
          <Progress.Track>
            <Progress.Indicator testID="indicator" render={<View />} />
          </Progress.Track>
        </Progress.Root>,
      );
      expect(screen.getByTestId("indicator")).toHaveStyle({ start: 0, width: "33%" });
    });

    it("sets zero width when value is 0", async () => {
      await render(
        <Progress.Root value={0}>
          <Progress.Track>
            <Progress.Indicator testID="indicator" />
          </Progress.Track>
        </Progress.Root>,
      );
      expect(screen.getByTestId("indicator")).toHaveStyle({ start: 0, width: "0%" });
    });

    it("indeterminate", async () => {
      await render(
        <Progress.Root value={null}>
          <Progress.Track>
            <Progress.Indicator testID="indicator" />
          </Progress.Track>
        </Progress.Root>,
      );
      const style = StyleSheet.flatten(screen.getByTestId("indicator").props.style);
      expect(style?.start).toBeUndefined();
      expect(style?.width).toBeUndefined();
    });
  });
});
