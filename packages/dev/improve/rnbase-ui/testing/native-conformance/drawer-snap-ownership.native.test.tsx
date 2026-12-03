import { Drawer } from "@rnbase-ui/react/drawer";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ScrollView, View, type GestureResponderEvent } from "react-native";
import { layoutDrawer, nativeDrawerPointer } from "#overlay-fixture";

describe("<Drawer.Viewport />", () => {
  it.each(["HTML scroller", "SVG scroller", "axis ignore marker"] as const)(
    "expands a collapsed sheet when the first move from a %s leaves the popup",
    async (kind) => {
      const onSnapPointChange = jest.fn();
      const crossAxisWantsMove = ({ nativeEvent }: GestureResponderEvent) =>
        Math.abs(nativeEvent.pageX - 100) > Math.abs(nativeEvent.pageY - 305);
      const surface =
        kind === "axis ignore marker" ? (
          <View testID="target" onMoveShouldSetResponder={crossAxisWantsMove} />
        ) : (
          <Drawer.Content render={<ScrollView horizontal testID="cross-scroll" />}>
            <View style={{ width: 120, height: 40 }}>
              {kind === "SVG scroller" ? (
                <View collapsable={false}>
                  <View testID="target" collapsable={false} style={{ width: 120, height: 40 }} />
                </View>
              ) : (
                <View testID="target" />
              )}
            </View>
          </Drawer.Content>
        );

      function Sheet({ snap }: { snap: Drawer.Root.SnapPoint }) {
        return (
          <Drawer.Root
            open
            swipeDirection="down"
            snapPoints={["100px", "200px"]}
            snapPoint={snap}
            onSnapPointChange={onSnapPointChange}
          >
            <Drawer.Portal>
              <Drawer.Backdrop testID="backdrop" />
              <Drawer.Viewport testID="viewport" style={{ height: 400 }}>
                <Drawer.Popup testID="popup" style={{ height: 200 }}>
                  {surface}
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.Root>
        );
      }

      const view = await render(<Sheet snap="100px" />);
      const viewport = screen.getByTestId("viewport");
      const popup = screen.getByTestId("popup");
      const target = screen.getByTestId("target");
      const backdrop = screen.getByTestId("backdrop", { includeHiddenElements: true });
      await layoutDrawer(target, viewport);
      await fireEvent.layout(popup, { x: 0, y: 200, width: 320, height: 200 });
      if (kind === "axis ignore marker") {
        expect(
          await fireEvent(target, "moveShouldSetResponder", {
            nativeEvent: { pageX: 130, pageY: 299 },
          }),
        ).toBe(true);
      } else {
        const scroll = screen.getByTestId("cross-scroll");
        await fireEvent.scroll(scroll, {
          nativeEvent: {
            contentOffset: { x: 0, y: 0 },
            contentSize: { width: 120, height: 40 },
            layoutMeasurement: { width: 40, height: 40 },
          },
        });
      }

      expect(popup).toHaveStyle({ transform: [{ translateY: 100 }] });
      const swipe = (phase: "down" | "move" | "up", y: number, timeStamp: number) =>
        nativeDrawerPointer(viewport, phase, { clientX: 100, clientY: y, timeStamp });
      await swipe("down", 305, 1000);
      expect(backdrop).not.toHaveProp("data-swiping");
      if (kind === "axis ignore marker") {
        expect(
          await fireEvent(target, "moveShouldSetResponder", {
            nativeEvent: { pageX: 100, pageY: 275 },
          }),
        ).toBe(false);
      }
      await swipe("move", 275, 1016);
      expect(backdrop).toHaveProp("data-swiping", "");
      expect(popup).toHaveStyle({ transform: [{ translateY: 70 }] });
      await swipe("move", 125, 1032);
      expect(popup).toHaveStyle({ transform: [{ translateY: -Math.sqrt(80) }] });
      await swipe("up", 125, 1048);
      expect(onSnapPointChange).toHaveBeenCalledTimes(1);
      expect(onSnapPointChange).toHaveBeenCalledWith(
        "200px",
        expect.objectContaining({ reason: "swipe" }),
      );
      expect(popup).toHaveStyle({ transform: [{ translateY: 100 }] });

      await view.rerender(<Sheet snap="200px" />);
      expect(popup).toHaveStyle({ transform: [{ translateY: 0 }] });
      onSnapPointChange.mockClear();
      await layoutDrawer(viewport, viewport);
      await swipe("down", 275, 2000);
      await swipe("move", 125, 2016);
      expect(backdrop).not.toHaveProp("data-swiping");
      await swipe("up", 125, 2032);
      expect(onSnapPointChange).not.toHaveBeenCalled();
    },
  );
});
