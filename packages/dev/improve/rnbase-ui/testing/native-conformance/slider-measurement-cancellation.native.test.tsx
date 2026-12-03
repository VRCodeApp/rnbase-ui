import * as React from "react";
import { StyleSheet, View, type ViewProps } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Slider } from "@rnbase-ui/react/slider";

function UnmountOnMeasurement({
  onShown,
  ...props
}: ViewProps & { onShown: (width: number) => void }) {
  const width = StyleSheet.flatten(props.style)?.width;
  React.useLayoutEffect(() => {
    if (typeof width === "number") onShown(width);
  }, [onShown, width]);
  return <View {...props} />;
}

describe("<Slider.Thumb /> › prop: thumbAlignment", () => {
  it("disconnects its ResizeObserver when the slider unmounts during the mount measurement", async () => {
    const shown = jest.fn();

    function App() {
      const [mounted, setMounted] = React.useState(true);
      const onShown = React.useCallback((width: number) => {
        shown(width);
        setMounted(false);
      }, []);

      if (!mounted) return null;
      return (
        <Slider.Root defaultValue={30} thumbAlignment="edge" style={{ width: 200 }}>
          <Slider.Control
            testID="control"
            style={{ position: "relative", width: "100%", height: 10 }}
          >
            <Slider.Track style={{ position: "relative", width: "100%", height: 10 }}>
              <Slider.Indicator
                testID="indicator"
                render={(props) => <UnmountOnMeasurement {...props} onShown={onShown} />}
              />
              <Slider.Thumb testID="thumb" style={{ width: 40, height: 10 }} />
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>
      );
    }

    await render(<App />);
    const control = screen.getByTestId("control");
    const thumb = screen.getByTestId("thumb");
    const measureControl = control.props.onLayout;
    const measureThumb = thumb.props.onLayout;
    expect(screen.getByTestId("indicator")).toHaveStyle({ width: "30%" });
    await fireEvent.layout(thumb, { x: 0, y: 0, width: 40, height: 10 });
    expect(shown).not.toHaveBeenCalled();

    await fireEvent.layout(control, { x: 0, y: 0, width: 200, height: 10 });
    expect(shown.mock.calls).toEqual([[68]]);
    expect(screen.queryByTestId("control")).toBeNull();

    // Deliver the callbacks that were already queued for the old native hosts.
    await act(() => {
      measureControl({ nativeEvent: { layout: { x: 0, y: 0, width: 240, height: 10 } } });
      measureThumb({ nativeEvent: { layout: { x: 0, y: 0, width: 50, height: 10 } } });
    });
    expect(shown.mock.calls).toEqual([[68]]);
    expect(screen.queryByTestId("indicator")).toBeNull();
  });
});
