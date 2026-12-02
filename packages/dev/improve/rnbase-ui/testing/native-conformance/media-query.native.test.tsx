import * as React from "react";
import { AccessibilityInfo, Appearance, DeviceEventEmitter, Dimensions, Text } from "react-native";
import { act, render, screen } from "@testing-library/react-native";
import { useMediaQuery } from "@rnbase-ui/react/unstable-use-media-query";

jest.unmock("react-native/Libraries/Utilities/useColorScheme");

function Probe({ query, options = {} }: { query: string; options?: useMediaQuery.Options }) {
  const matches = useMediaQuery(query, options);
  return <Text testID="result">{String(matches)}</Text>;
}

describe("useMediaQuery", () => {
  it("returns defaultMatches when matchMedia is unavailable", async () => {
    const query = "(min-width: 600px)";
    const initial = await render(<Probe query={query} options={{ matchMedia: null! }} />);
    expect(initial.getByTestId("result")).toHaveTextContent("false");

    const overridden = await render(
      <Probe query={query} options={{ matchMedia: null!, defaultMatches: true }} />,
    );
    expect(overridden.getByTestId("result")).toHaveTextContent("true");
  });
});

describe("React Native media queries", () => {
  it.each([
    "@media (min-width: 600px) and (max-height: 600px)",
    "(orientation: landscape)",
    "(min-resolution: 192dpi)",
  ])("updates %s when window dimensions change", async (query) => {
    const original = Dimensions.get("window");
    function setWindow(width: number, height: number, scale: number) {
      DeviceEventEmitter.emit("didUpdateDimensions", {
        window: { ...original, width, height, scale },
      });
    }

    try {
      setWindow(500, 800, 1);
      await render(<Probe query={query} />);
      expect(screen.getByTestId("result")).toHaveTextContent("false");

      await act(() => setWindow(800, 500, 2));
      expect(screen.getByTestId("result")).toHaveTextContent("true");

      await act(() => setWindow(500, 800, 1));
      expect(screen.getByTestId("result")).toHaveTextContent("false");
    } finally {
      await act(() => DeviceEventEmitter.emit("didUpdateDimensions", { window: original }));
    }
  });

  it("updates for changes in the native color scheme and unsubscribes", async () => {
    const read = jest.spyOn(Appearance, "getColorScheme").mockReturnValue("light");
    const remove = jest.fn();
    const subscribe = jest.spyOn(Appearance, "addChangeListener").mockReturnValue({ remove });
    const { unmount } = await render(<Probe query="(prefers-color-scheme: dark)" />);
    expect(screen.getByTestId("result")).toHaveTextContent("false");

    await act(() => {
      read.mockReturnValue("dark");
      subscribe.mock.lastCall![0]({ colorScheme: "dark" });
    });
    expect(screen.getByTestId("result")).toHaveTextContent("true");

    await act(() => {
      read.mockReturnValue("light");
      subscribe.mock.lastCall![0]({ colorScheme: "light" });
    });
    expect(screen.getByTestId("result")).toHaveTextContent("false");

    await unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it("keeps the newest reduced-motion setting when the initial read finishes late", async () => {
    let resolveInitial!: (enabled: boolean) => void;
    const initial = new Promise<boolean>((resolve) => {
      resolveInitial = resolve;
    });
    const read = jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockReturnValue(initial);
    const remove = jest.fn();
    let onMotionChange!: (enabled: boolean) => void;
    const subscribe = jest
      .spyOn(AccessibilityInfo, "addEventListener")
      .mockImplementation((_event, listener) => {
        onMotionChange = listener;
        return { remove };
      });

    const { unmount } = await render(<Probe query="(prefers-reduced-motion: reduce)" />);
    expect(read).toHaveBeenCalledTimes(1);
    expect(subscribe).toHaveBeenCalledWith("reduceMotionChanged", expect.any(Function));
    expect(screen.getByTestId("result")).toHaveTextContent("false");

    await act(() => onMotionChange(true));
    expect(screen.getByTestId("result")).toHaveTextContent("true");

    await act(() => resolveInitial(false));
    expect(screen.getByTestId("result")).toHaveTextContent("true");

    await act(() => onMotionChange(false));
    expect(screen.getByTestId("result")).toHaveTextContent("false");
    await unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
