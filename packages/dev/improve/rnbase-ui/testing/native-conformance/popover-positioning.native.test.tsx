import * as React from "react";
import { Popover } from "@rnbase-ui/react/popover";
import { Tooltip } from "@rnbase-ui/react/tooltip";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { flushOverlayCloseFocus, nativePublicHost } from "#overlay-fixture";

type Host = ReturnType<typeof nativePublicHost>;
type TestNode = ReturnType<typeof screen.getByTestId>;
type Rect = { x: number; y: number; width: number; height: number };

function observeRect(host: Host, read: () => Rect) {
  const measure = jest.fn((receive: Parameters<Host["measureInWindow"]>[0]) => {
    const { x, y, width, height } = read();
    receive(x, y, width, height);
  });
  Object.defineProperty(host, "measureInWindow", { configurable: true, value: measure });
  return measure;
}

function position(node: TestNode) {
  const { left: x, top: y } = StyleSheet.flatten(node.props.style);
  return { x, y };
}

const hidden = { includeHiddenElements: true };

afterAll(flushOverlayCloseFocus);

describe("<Popover.Positioner />", () => {
  it("does not follow the anchor when its ancestor scrolls", async () => {
    let anchorY = 30;
    await render(
      <ScrollView
        testID="scroller"
        style={{ height: 72 }}
        onScroll={(event) => {
          anchorY = 30 - event.nativeEvent.contentOffset.y;
        }}
      >
        <View style={{ height: 200 }}>
          <Popover.Root open>
            <Popover.Trigger testID="trigger">Trigger</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner testID="positioner" disableAnchorTracking>
                <Popover.Popup>Popup</Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </View>
      </ScrollView>,
    );
    const trigger = nativePublicHost(screen.getByTestId("trigger"));
    const measure = observeRect(trigger, () => ({ x: 50, y: anchorY, width: 64, height: 32 }));
    const positioner = screen.getByTestId("positioner", hidden);
    await fireEvent.layout(positioner, { x: 0, y: 0, width: 80, height: 48 });
    await waitFor(() => expect(position(positioner)).toEqual({ x: 42, y: 62 }));
    const initial = position(positioner);
    const initialAnchorY = anchorY;
    await flushOverlayCloseFocus();
    measure.mockClear();

    await fireEvent.scroll(screen.getByTestId("scroller"), {
      nativeEvent: { contentOffset: { x: 0, y: 20 } },
    });
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 100)));

    expect(measure).not.toHaveBeenCalled();
    trigger.measureInWindow((_x, y) => expect(y).toBe(initialAnchorY - 20));
    expect(position(positioner)).toEqual(initial);
  });

  it("observes a custom anchor for keepMounted auto-updates", async () => {
    function CustomAnchor() {
      const [anchor, setAnchor] = React.useState<React.ComponentRef<typeof View> | null>(null);
      return (
        <Popover.Root open>
          <Popover.Trigger>Trigger</Popover.Trigger>
          <View ref={setAnchor} testID="custom-anchor">
            <Text>Anchor</Text>
          </View>
          <Popover.Portal keepMounted>
            <Popover.Positioner testID="positioner" anchor={anchor}>
              <Popover.Popup>Popup</Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      );
    }
    await render(<CustomAnchor />);
    let y = 50;
    const host = nativePublicHost(screen.getByTestId("custom-anchor"));
    const measure = observeRect(host, () => ({ x: 100, y, width: 50, height: 50 }));
    const positioner = screen.getByTestId("positioner", hidden);
    await fireEvent.layout(positioner, { x: 0, y: 0, width: 100, height: 100 });
    await waitFor(() => expect(position(positioner)).toEqual({ x: 75, y: 100 }));
    expect(measure).toHaveBeenCalled();

    measure.mockClear();
    y = 68;
    await waitFor(() => expect(position(positioner)).toEqual({ x: 75, y: 118 }));
    expect(measure).toHaveBeenCalled();
  });

  it("remains anchored to the trigger when closing from a tooltip trigger close", async () => {
    const handle = Popover.createHandle();
    const onOpenChange = jest.fn();
    function App() {
      const [open, setOpen] = React.useState(true);
      return (
        <>
          <Popover.Trigger handle={handle} id="trigger-1">
            Trigger
          </Popover.Trigger>
          <Popover.Root
            handle={handle}
            open={open}
            triggerId="trigger-1"
            onOpenChange={(next, details) => {
              if (!next) details.preventUnmountOnClose();
              onOpenChange(next, details);
              setOpen(next);
            }}
          >
            <Popover.Portal>
              <Popover.Positioner testID="positioner">
                <Popover.Popup testID="popup">
                  <Popover.Close
                    render={(closeProps) => (
                      <Tooltip.Root>
                        <Tooltip.Trigger {...closeProps}>Close</Tooltip.Trigger>
                        <Tooltip.Portal>
                          <Tooltip.Positioner>
                            <Tooltip.Popup>Tooltip</Tooltip.Popup>
                          </Tooltip.Positioner>
                        </Tooltip.Portal>
                      </Tooltip.Root>
                    )}
                  />
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </>
      );
    }
    await render(<App />);
    const trigger = nativePublicHost(screen.getByRole("button", { name: "Trigger" }));
    observeRect(trigger, () => ({ x: 130, y: 75, width: 100, height: 100 }));
    const positioner = screen.getByTestId("positioner", hidden);
    await fireEvent.layout(positioner, { x: 0, y: 0, width: 160, height: 120 });
    await waitFor(() => expect(position(positioner)).toEqual({ x: 100, y: 175 }));
    const initial = position(positioner);

    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    await flushOverlayCloseFocus();
    expect(screen.getByTestId("popup", hidden)).toHaveProp("data-ending-style", "");
    const closing = position(positioner);
    expect(Math.abs(closing.x - initial.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(closing.y - initial.y)).toBeLessThanOrEqual(1);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "close-press", trigger }),
    );
  });
});
