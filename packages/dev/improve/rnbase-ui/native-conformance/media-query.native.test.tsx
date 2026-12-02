import * as React from "react";
import { Text } from "react-native";
import { render } from "@testing-library/react-native";
import { useMediaQuery } from "@rnbase-ui/react/unstable-use-media-query";

describe("useMediaQuery", () => {
  it("returns defaultMatches when matchMedia is unavailable", async () => {
    function Probe({ defaultMatches }: { defaultMatches?: boolean }) {
      const matches = useMediaQuery("(min-width: 600px)", {
        matchMedia: null!,
        defaultMatches,
      });
      return <Text testID="result">{String(matches)}</Text>;
    }

    const initial = await render(<Probe />);
    expect(initial.getByTestId("result")).toHaveTextContent("false");

    const overridden = await render(<Probe defaultMatches />);
    expect(overridden.getByTestId("result")).toHaveTextContent("true");
  });
});
