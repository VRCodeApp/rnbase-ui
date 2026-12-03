import * as React from "react";
import { Drawer } from "@rnbase-ui/react/drawer";
import { PortalHost } from "@rnbase-ui/react/host";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { flushOverlayCloseFocus, nativeDrawerSteps } from "#overlay-fixture";

const retained = { includeHiddenElements: true };
const visuals = ({
  frontmostHeight,
  swipeProgress,
}: Pick<Drawer.Indent.State, "frontmostHeight" | "swipeProgress">) => ({
  height: frontmostHeight,
  opacity: swipeProgress,
});

async function openFromArea({
  direction = "left",
  initialOffset,
  cancel = false,
}: {
  direction?: "left" | "right";
  initialOffset?: number;
  cancel?: boolean;
} = {}) {
  const onOpenChange = jest.fn((open: boolean, details: Drawer.Root.ChangeEventDetails) => {
    if (open && cancel) details.cancel();
  });
  await render(
    <PortalHost>
      <Drawer.Provider>
        <Drawer.Indent testID="indent" style={visuals} />
        <Drawer.Root
          swipeDirection={direction === "left" ? "right" : "left"}
          onOpenChange={onOpenChange}
        >
          <Drawer.SwipeArea testID="area" swipeDirection={direction} />
          <Drawer.Portal>
            <Drawer.Backdrop testID="backdrop" style={visuals} />
            <Drawer.Viewport testID="viewport">
              <Drawer.Popup
                testID="popup"
                style={[
                  { width: 100, height: 100 },
                  initialOffset === undefined
                    ? undefined
                    : { transform: [{ translateX: initialOffset }] },
                ]}
              >
                Drawer
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      </Drawer.Provider>
    </PortalHost>,
  );
  const area = screen.getByTestId("area", retained);
  async function touch(type: "down" | "move" | "up", distance: number, time: number) {
    await nativeDrawerSteps(area, [
      { type, x: 200 + distance * (direction === "left" ? -1 : 1), y: 10, time },
    ]);
  }
  async function start(time: number) {
    expect(screen.queryByTestId("popup", retained)).toBeNull();
    await touch("down", 0, time);
    await touch("move", 10, time + 12);
    expect(screen.getByTestId("viewport", retained)).not.toHaveStyle({ display: "none" });
    const popup = screen.getByTestId("popup", retained);
    await fireEvent.layout(popup, { x: 140, y: 375, width: 100, height: 100 });
    return popup;
  }
  return { area, indent: screen.getByTestId("indent"), onOpenChange, start, touch };
}

describe("<Drawer.SwipeArea />", () => {
  it("synchronizes overshoot styles across the popup, backdrop, and provider indent", async () => {
    const { area, indent, onOpenChange, start, touch } = await openFromArea();
    const popup = await start(1000);
    const backdrop = screen.getByTestId("backdrop", retained);
    await touch("move", 250, 1200);
    expect(popup).toHaveStyle({ transform: [{ translateX: -Math.sqrt(150) }] });
    expect(popup).toHaveProp("data-swiping", "");
    expect(backdrop).toHaveProp("data-swiping", "");
    expect(backdrop).toHaveStyle({ height: 100, opacity: 0 });
    expect(indent).toHaveStyle({ height: 100, opacity: 1 });
    expect(onOpenChange).not.toHaveBeenCalled();

    await touch("move", 0, 1320);
    expect(popup).toHaveStyle({ transform: [{ translateX: 100 }] });
    expect(indent).toHaveStyle({ height: 0, opacity: 0 });

    await touch("move", 250, 1440);
    await touch("up", 250, 1560);
    expect(area).toHaveProp("data-open", "");
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(true, expect.objectContaining({ reason: "swipe" }));
    const settledBackdrop = screen.getByTestId("backdrop", retained);
    expect(settledBackdrop).not.toHaveProp("data-swiping");
    expect(settledBackdrop).toHaveStyle({ height: 0, opacity: 0 });
    expect(indent).toHaveStyle({ height: 0, opacity: 0 });
    await flushOverlayCloseFocus();
  });

  it("opens from the rendered transform distance in either horizontal direction", async () => {
    for (const direction of ["left", "right"] as const) {
      const sign = direction === "right" ? 1 : -1;
      const { area, onOpenChange, start, touch } = await openFromArea({
        direction,
        initialOffset: sign * 60,
      });
      const popup = await start(1000);
      await touch("move", 40, 1460);
      expect(popup).toHaveStyle({ transform: [{ translateX: sign * -20 }] });
      expect(popup).toHaveProp("data-swiping", "");
      await touch("up", 40, 1600);
      expect(area).toHaveProp("data-open", "");
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledWith(true, expect.objectContaining({ reason: "swipe" }));
      await flushOverlayCloseFocus();
      await screen.unmount();
    }
  });

  it("clears the opening preview after a short release and after a canceled open request", async () => {
    const { area, indent, onOpenChange, start, touch } = await openFromArea({ cancel: true });
    const popup = await start(1000);
    await touch("move", 35, 1400);
    expect(popup).toHaveStyle({ transform: [{ translateX: 65 }] });
    expect(indent).toHaveStyle({ height: 100, opacity: 0.35 });
    await touch("up", 35, 1800);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(area).toHaveProp("data-closed", "");
    expect(screen.queryByTestId("popup", retained)).toBeNull();
    expect(screen.queryByTestId("backdrop", retained)).toBeNull();
    expect(indent).toHaveStyle({ height: 0, opacity: 0 });

    const nextPopup = await start(2500);
    await touch("move", 75, 3000);
    expect(nextPopup).toHaveStyle({ transform: [{ translateX: 25 }] });
    await touch("up", 75, 3200);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ reason: "swipe", isCanceled: true }),
    );
    expect(area).toHaveProp("data-closed", "");
    expect(area).not.toHaveProp("data-swiping");
    expect(screen.queryByTestId("popup", retained)).toBeNull();
    expect(screen.queryByTestId("backdrop", retained)).toBeNull();
    expect(indent).toHaveStyle({ height: 0, opacity: 0 });
  });
});
