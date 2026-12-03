import { Drawer } from "@rnbase-ui/react/drawer";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ScrollView, View, type GestureResponderEvent } from "react-native";
import { layoutDrawer, nativeDrawerPointer } from "#overlay-fixture";

describe("<Drawer.Viewport />", () => {
  it("discards a rejected swipe close when a controlled drawer reopens before recovery", async () => {
    const onOpenChange = jest.fn();
    const onSnapPointChange = jest.fn();
    function Sheet({ open, snap }: { open: boolean; snap: Drawer.Root.SnapPoint }) {
      return (
        <Drawer.Root
          open={open}
          snapPoints={["100px", "200px"]}
          snapPoint={snap}
          onOpenChange={onOpenChange}
          onSnapPointChange={onSnapPointChange}
        >
          <Drawer.Portal keepMounted>
            <Drawer.Viewport testID="viewport">
              <Drawer.Popup testID="popup">
                <View testID="surface" />
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      );
    }
    jest.useFakeTimers();
    try {
      const sheet = await render(<Sheet open snap="100px" />);
      const viewport = screen.getByTestId("viewport");
      const popup = screen.getByTestId("popup");
      await layoutDrawer(screen.getByTestId("surface"), viewport);
      await fireEvent.layout(popup, { x: 0, y: 200, width: 320, height: 200 });
      expect(popup).toHaveStyle({ transform: [{ translateY: 100 }] });
      await nativeDrawerPointer(viewport, "down", { clientX: 0, clientY: 10, timeStamp: 1000 });
      await nativeDrawerPointer(viewport, "move", { clientX: 0, clientY: 80, timeStamp: 1100 });
      await nativeDrawerPointer(viewport, "up", { clientX: 0, clientY: 130, timeStamp: 1200 });
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledWith(
        false,
        expect.objectContaining({ reason: "swipe" }),
      );
      expect(onSnapPointChange).toHaveBeenNthCalledWith(1, null, expect.anything());
      expect(popup).toHaveProp("data-swipe-dismiss", "");

      // The parent commits an independent close and a fresh snap before the rejected swipe's frame.
      await sheet.rerender(<Sheet open={false} snap="100px" />);
      expect(viewport).toHaveProp("pointerEvents", "none");
      await sheet.rerender(<Sheet open snap="200px" />);
      expect(popup).not.toHaveProp("data-swipe-dismiss");
      expect(popup).toHaveStyle({ transform: [{ translateY: 0 }] });
      onSnapPointChange.mockClear();

      await nativeDrawerPointer(viewport, "down", { clientX: 0, clientY: 10, timeStamp: 2000 });
      await nativeDrawerPointer(viewport, "move", { clientX: 0, clientY: 50, timeStamp: 2100 });
      await act(() => jest.advanceTimersByTime(40));
      expect(onSnapPointChange).not.toHaveBeenCalled();
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(popup).toHaveProp("data-swiping", "");
      expect(popup).toHaveStyle({ transform: [{ translateY: 40 }] });
      await nativeDrawerPointer(viewport, "cancel", { clientX: 0, clientY: 50, timeStamp: 2116 });
    } finally {
      jest.useRealTimers();
    }
  });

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
