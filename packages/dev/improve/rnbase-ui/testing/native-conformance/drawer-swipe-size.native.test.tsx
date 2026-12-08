import * as React from "react";
import { Drawer } from "@rnbase-ui/react/drawer";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { flushOverlayCloseFocus, layoutDrawer, nativeDrawerSteps } from "#overlay-fixture";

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
        <Drawer.Viewport testID="viewport">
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
  it("omits frontmost height when an opening drawer has no measured height", async () => {
    const visuals = ({
      frontmostHeight,
      swipeProgress,
    }: Pick<Drawer.Indent.State, "frontmostHeight" | "swipeProgress">) => ({
      height: frontmostHeight,
      opacity: swipeProgress,
    });
    await render(
      <Drawer.Provider>
        <Drawer.Indent testID="indent" style={visuals} />
        <Drawer.Root swipeDirection="right" modal={false}>
          <Drawer.SwipeArea testID="area" />
          <Drawer.Portal keepMounted>
            <Drawer.Backdrop testID="backdrop" style={visuals} />
            <Drawer.Viewport testID="viewport">
              <Drawer.Popup testID="popup">Drawer</Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      </Drawer.Provider>,
    );
    const area = screen.getByTestId("area", retained);
    const backdrop = screen.getByTestId("backdrop", retained);
    const indent = screen.getByTestId("indent");
    const popup = screen.getByTestId("popup", retained);
    await fireEvent.layout(popup, { x: 220, y: 0, width: 100, height: 0 });
    await nativeDrawerSteps(area, [
      { type: "down", x: 100, y: 0, time: 1000 },
      { type: "move", x: 40, y: 0, time: 1200 },
    ]);
    expect(area).toHaveProp("data-swiping", "");
    expect(backdrop).toHaveStyle({ height: 0, opacity: 0 });
    expect(indent).toHaveStyle({ height: 0, opacity: 0 });
    await nativeDrawerSteps(area, [{ type: "up", x: 40, y: 0, time: 1400 }]);
    expect(area).toHaveProp("data-open", "");
    expect(backdrop).toHaveStyle({ height: 0, opacity: 0 });
    expect(indent).toHaveStyle({ height: 0, opacity: 0 });

    await flushOverlayCloseFocus();
    const openPopup = screen.getByTestId("popup");
    const openBackdrop = screen.getByTestId("backdrop", retained);
    const viewport = screen.getByTestId("viewport");
    await layoutDrawer(openPopup, viewport);
    await fireEvent.layout(openPopup, { x: 220, y: 0, width: 100, height: 100 });
    await nativeDrawerSteps(viewport, [
      { type: "down", x: 10, y: 0, time: 2000 },
      { type: "move", x: 50, y: 0, time: 2200 },
    ]);
    expect(openPopup).toHaveProp("data-swiping", "");
    expect(openPopup).toHaveStyle({ transform: [{ translateX: 40 }] });
    expect(openBackdrop).toHaveStyle({ height: 100, opacity: 0.4 });
    expect(indent).toHaveStyle({ height: 100, opacity: 0.4 });
    await nativeDrawerSteps(viewport, [{ type: "cancel", x: 50, y: 0, time: 2400 }]);
    expect(openBackdrop).toHaveStyle({ height: 0, opacity: 0 });
    expect(indent).toHaveStyle({ height: 0, opacity: 0 });
  });

  it("uses the resized popup width through a canceled close and retained reopen", async () => {
    let accept = false;
    const change = jest.fn((next: boolean, details: Drawer.Root.ChangeEventDetails) => {
      if (!next && !accept) details.cancel();
    });
    function Sheet() {
      const [open, setOpen] = React.useState(true);
      return (
        <Drawer.Root
          open={open}
          modal={false}
          swipeDirection="right"
          onOpenChange={(next, details) => {
            change(next, details);
            if (details.isCanceled) return;
            if (!next) details.preventUnmountOnClose();
            setOpen(next);
          }}
        >
          <Drawer.SwipeArea testID="area" />
          <Drawer.Portal keepMounted>
            <Drawer.Viewport testID="viewport">
              <Drawer.Popup testID="popup">Drawer</Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      );
    }

    await render(<Sheet />);
    const viewport = screen.getByTestId("viewport");
    const popup = screen.getByTestId("popup");
    const area = screen.getByTestId("area", retained);
    await layoutDrawer(popup, viewport);
    await fireEvent.layout(popup, { x: 220, y: 0, width: 100, height: 200 });
    async function swipe(opening: boolean, distance: number, time: number) {
      const end = 250 + (opening ? -distance : distance);
      await nativeDrawerSteps(opening ? area : viewport, [
        { type: "down", x: 250, y: 40, time },
        { type: "move", x: end, y: 40, time: time + 320 },
        { type: "up", x: end, y: 40, time: time + 560 },
      ]);
    }

    await swipe(false, 70, 1000);
    expect(change).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "swipe", isCanceled: true }),
    );
    expect(popup).toHaveProp("data-open", "");
    expect(popup).toHaveStyle({ transform: [{ translateX: 0 }] });

    accept = true;
    await swipe(false, 70, 2000);
    expect(popup).toHaveProp("data-closed", "");
    expect(popup).toHaveProp("data-swipe-dismiss", "");
    expect(popup).toHaveStyle({ transform: [{ translateX: 100 }] });
    await fireEvent.layout(popup, { x: 160, y: 0, width: 160, height: 200 });
    expect(popup).toHaveStyle({ transform: [{ translateX: 160 }] });

    await swipe(true, 70, 3000);
    expect(change).toHaveBeenCalledTimes(2);
    expect(popup).toHaveProp("data-closed", "");
    await swipe(true, 90, 4000);
    expect(change).toHaveBeenCalledTimes(3);
    expect(change).toHaveBeenLastCalledWith(true, expect.objectContaining({ reason: "swipe" }));
    expect(popup).toHaveProp("data-open", "");
    expect(popup).not.toHaveProp("data-swipe-dismiss");
    expect(popup).toHaveStyle({ transform: [{ translateX: 0 }] });
    await flushOverlayCloseFocus();
  });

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
    const viewport = screen.getByTestId("viewport");
    await layoutDrawer(popup, viewport);
    async function slowDismiss(distance: number, start: number) {
      await nativeDrawerSteps(viewport, [
        { type: "down", x: 355, y: 674, time: start },
        { type: "move", x: 355, y: 674 + distance, time: start + 790 },
        { type: "up", x: 355, y: 674 + distance, time: start + 950 },
      ]);
      await flushOverlayCloseFocus();
    }
    await slowDismiss(70, 3000);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(popup).toHaveProp("data-open", "");
    await slowDismiss(120, 4000);
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: "swipe" }),
    );
    expect(popup).toHaveProp("data-closed", "");
  });

  it("measures an unretained vertical popup during the drag before deciding to open", async () => {
    const onOpenChange = jest.fn();
    await render(
      <Drawer.Root modal={false} onOpenChange={onOpenChange}>
        <Drawer.SwipeArea testID="area" />
        <Drawer.Portal>
          <Drawer.Viewport testID="viewport">
            <Drawer.Popup testID="popup" style={{ height: 200 }}>
              Drawer
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );
    const area = screen.getByTestId("area", retained);
    async function slowSwipe(distance: number, start: number) {
      await nativeDrawerSteps(area, [
        { type: "down", x: 100, y: 200, time: start },
        { type: "move", x: 100, y: 200 - distance, time: start + 200 },
      ]);
      const preview = screen.getByTestId("popup", retained);
      expect(preview).toHaveStyle({ opacity: 0 });
      await fireEvent.layout(preview, { x: 0, y: 0, width: 320, height: 200 });
      await nativeDrawerSteps(area, [{ type: "up", x: 100, y: 200 - distance, time: start + 400 }]);
      await flushOverlayCloseFocus();
    }

    await slowSwipe(70, 1000);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(area).toHaveProp("data-closed", "");
    expect(screen.queryByTestId("popup", retained)).toBeNull();

    await slowSwipe(120, 2000);
    expect(area).toHaveProp("data-open", "");
    expect(screen.getByTestId("popup")).not.toHaveStyle({ opacity: 0 });
    expect(onOpenChange).toHaveBeenCalledTimes(1);
  });

  it("opens short of half the popup when the release is still moving", async () => {
    const { area, onOpenChange } = await measuredSwipeArea("down", 320, 200);
    // 80 points over 180 ms: short of the 100-point distance, above the 0.1 point/ms release speed.
    await nativeDrawerSteps(area, [
      { type: "down", x: 200, y: 200, time: 1000 },
      { type: "move", x: 200, y: 160, time: 1080 },
      { type: "move", x: 200, y: 120, time: 1160 },
      { type: "up", x: 200, y: 120, time: 1180 },
    ]);
    await flushOverlayCloseFocus();
    expect(area).toHaveProp("data-open", "");
    expect(onOpenChange).toHaveBeenCalledTimes(1);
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
