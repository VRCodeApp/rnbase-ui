import { Drawer } from "@rnbase-ui/react/drawer";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { flushOverlayCloseFocus, nativeDrawerSteps } from "#overlay-fixture";

const retained = { includeHiddenElements: true };

async function measuredSwipeArea(
  direction: "down" | "left" | "right",
  width: number,
  height: number,
) {
  const onOpenChange = jest.fn();
  await render(
    <Drawer.Root modal={false} swipeDirection={direction} onOpenChange={onOpenChange}>
      <Drawer.SwipeArea testID="swipe-area" />
      <Drawer.Portal keepMounted>
        <Drawer.Viewport>
          <Drawer.Popup testID="popup" style={{ width, height }}>
            Drawer
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>,
  );
  const area = screen.getByTestId("swipe-area", retained);
  const popup = screen.getByTestId("popup", retained);
  await fireEvent.layout(popup, { x: 0, y: 0, width, height });

  function coordinates(distance: number) {
    return {
      x: 200 + (direction === "left" ? distance : direction === "right" ? -distance : 0),
      y: direction === "down" ? 200 - distance : 200,
    };
  }
  async function slowSwipe(distance: number, start: number) {
    await nativeDrawerSteps(area, [
      { type: "down", ...coordinates(0), time: start },
      { type: "move", ...coordinates(1), time: start + 100 },
      { type: "move", ...coordinates(distance), time: start + 300 },
      { type: "up", ...coordinates(distance), time: start + 480 },
    ]);
    await flushOverlayCloseFocus();
  }
  return { area, popup, onOpenChange, slowSwipe };
}

describe("<Drawer.SwipeArea />", () => {
  it("uses a size-based swipe threshold by default", async () => {
    const { area, popup, onOpenChange, slowSwipe } = await measuredSwipeArea("down", 320, 200);
    await slowSwipe(70, 1000);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(area).toHaveProp("data-closed", "");
    await slowSwipe(120, 2000);
    expect(area).toHaveProp("data-open", "");
    expect(popup).toHaveProp("data-open", "");
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(true, expect.objectContaining({ reason: "swipe" }));
  });

  it.each(["left", "right"] as const)(
    "uses measured width for a slow %s drawer opening",
    async (direction) => {
      const { area, onOpenChange, slowSwipe } = await measuredSwipeArea(direction, 200, 48);
      await slowSwipe(70, 1000);
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(area).toHaveProp("data-closed", "");
      await slowSwipe(120, 2000);
      expect(area).toHaveProp("data-open", "");
      expect(onOpenChange).toHaveBeenCalledTimes(1);
    },
  );
});
