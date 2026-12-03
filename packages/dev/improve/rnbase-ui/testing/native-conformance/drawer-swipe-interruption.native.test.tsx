import * as React from "react";
import { Drawer } from "@rnbase-ui/react/drawer";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { View, type ViewProps } from "react-native";
import {
  flushOverlayCloseFocus,
  nativeBubble,
  nativeDrawerSteps,
  nativePublicHost,
} from "#overlay-fixture";

const hidden = { includeHiddenElements: true };

afterEach(flushOverlayCloseFocus);

function Sheet({
  disabled,
  open,
  onOpenChange,
  onSourceClick,
}: Pick<Drawer.Root.Props, "open" | "onOpenChange"> & {
  disabled?: boolean;
  onSourceClick?: ViewProps["onClick"];
}) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <View {...{ onClick: onSourceClick }}>
        <Drawer.SwipeArea testID="area" disabled={disabled} />
      </View>
      <Drawer.Portal>
        <Drawer.Backdrop testID="outside" />
        <Drawer.Viewport>
          <Drawer.Popup testID="popup">Drawer</Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

function area() {
  return screen.getByTestId("area", hidden);
}

async function startSwipe(time = 1000) {
  const source = area();
  const host = nativePublicHost(source);
  function event(y: number, timestamp: number) {
    const point = { pageX: 10, pageY: y, timestamp, identifier: 1, target: host._nativeTag };
    return { target: host, nativeEvent: { ...point, touches: [point] } };
  }
  await nativeBubble(source, "onTouchStart", event(120, time));
  // RNTL probes responder eligibility with no event on a View with onClick.
  // Supply the actual sample for native responder negotiation.
  await act(() => {
    expect(source.props.onMoveShouldSetResponder(event(119, time + 20))).toBe(false);
    expect(source.props.onMoveShouldSetResponder(event(40, time + 220))).toBe(true);
  });
  await nativeBubble(source, "onResponderGrant", event(40, time + 220));
}

async function endSwipe(time = 1500, cancel = false) {
  await nativeBubble(area(), cancel ? "onResponderTerminate" : "onResponderRelease", {
    nativeEvent: { pageX: 10, pageY: 40, timestamp: time, identifier: 1, touches: [] },
  });
  await flushOverlayCloseFocus();
}

async function pressOutside() {
  const outside = screen.getByTestId("outside", hidden);
  const touch = { pageX: 20, pageY: 20, identifier: 2, timestamp: 3000 };
  await nativeBubble(outside, "onTouchStart", { nativeEvent: { ...touch, touches: [touch] } });
  await nativeBubble(outside, "onTouchEnd", {
    nativeEvent: { ...touch, timestamp: 3120, touches: [], changedTouches: [touch] },
  });
  await fireEvent.press(outside, {
    nativeEvent: { ...touch, button: 0, pointerType: "touch", timestamp: 3120 },
  });
  await flushOverlayCloseFocus();
}

function expectOpen() {
  expect(area()).toHaveProp("data-open", "");
  expect(screen.getByTestId("popup")).toHaveProp("data-open", "");
}

async function expectClosed() {
  await waitFor(() => {
    expect(area()).toHaveProp("data-closed", "");
    expect(screen.queryByTestId("popup")).toBeNull();
  });
}

describe("<Drawer.SwipeArea />", () => {
  it("re-enables outside press dismissal after opening by swipe", async () => {
    const onOpenChange = jest.fn();
    await render(<Sheet onOpenChange={onOpenChange} />);
    await startSwipe();
    await endSwipe();
    expectOpen();
    expect(onOpenChange).toHaveBeenNthCalledWith(
      1,
      true,
      expect.objectContaining({ reason: "swipe" }),
    );

    await pressOutside();
    await expectClosed();
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    expect(onOpenChange).toHaveBeenNthCalledWith(
      2,
      false,
      expect.objectContaining({ reason: "outside-press" }),
    );
  });

  it("keeps the drawer open when the release click follows a mid-gesture disable", async () => {
    const onSourceClick = jest.fn();
    const onOpenChange = jest.fn();
    function Controlled({
      open = false,
      disabled = false,
    }: {
      open?: boolean;
      disabled?: boolean;
    }) {
      const [visible, setVisible] = React.useState(open);
      React.useLayoutEffect(() => {
        setVisible(open);
      }, [open]);
      return (
        <Sheet
          disabled={disabled}
          open={visible}
          onSourceClick={onSourceClick}
          onOpenChange={(next, details) => {
            onOpenChange(next, details);
            setVisible(next);
          }}
        />
      );
    }

    const { rerender } = await render(<Controlled />);
    await startSwipe();
    expect(area()).toHaveProp("data-swiping", "");
    expect(screen.queryByTestId("popup")).toBeNull();

    await rerender(<Controlled open disabled />);
    expectOpen();
    expect(area()).toHaveProp("data-disabled", "");
    expect(area()).not.toHaveProp("data-swiping");
    await endSwipe();
    await nativeBubble(area(), "onClick", {
      nativeEvent: { pointerType: "touch", pointerId: 1, detail: 1, timestamp: 1500 },
    });
    await flushOverlayCloseFocus();
    expect(onSourceClick).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();
    expectOpen();

    await pressOutside();
    await expectClosed();
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "outside-press" }),
    );
  });

  it.each([
    { input: "pointer", pointerType: "mouse" },
    { input: "pointer", pointerType: "pen" },
    { input: "touch", pointerType: "touch" },
  ] as const)(
    "does not dismiss from the $pointerType/$input click synthesized by the swipe-open release",
    async ({ pointerType }) => {
      const onSourceClick = jest.fn();
      const onOpenChange = jest.fn();
      await render(<Sheet onOpenChange={onOpenChange} onSourceClick={onSourceClick} />);
      await startSwipe();
      await endSwipe();
      expectOpen();
      // Fabric dispatches a click to the initial pointer tree, not a new backdrop.
      await nativeBubble(area(), "onClick", {
        nativeEvent: { pointerType, pointerId: 1, detail: 1, timestamp: 1500 },
      });
      await flushOverlayCloseFocus();
      expect(onSourceClick).toHaveBeenCalledTimes(1);
      expect(onSourceClick.mock.calls[0][0].nativeEvent.pointerType).toBe(pointerType);
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expectOpen();

      await pressOutside();
      await expectClosed();
      expect(onOpenChange).toHaveBeenNthCalledWith(
        2,
        false,
        expect.objectContaining({ reason: "outside-press" }),
      );
    },
  );

  it("re-enables outside press dismissal after an interrupted swipe-open gesture", async () => {
    const onOpenChange = jest.fn();
    await render(<Sheet onOpenChange={onOpenChange} />);
    await startSwipe();
    expect(area()).toHaveProp("data-swiping", "");
    await endSwipe(1450, true);
    expect(area()).not.toHaveProp("data-swiping");
    await expectClosed();
    expect(onOpenChange).not.toHaveBeenCalled();

    await startSwipe(2000);
    await endSwipe(2500);
    expectOpen();
    await pressOutside();
    await expectClosed();
    expect(onOpenChange.mock.calls.map(([value, details]) => [value, details.reason])).toEqual([
      [true, "swipe"],
      [false, "outside-press"],
    ]);
  });

  it("keeps the swipe-area movement on the popup when re-grabbed during close", async () => {
    const onOpenChange = jest.fn((next: boolean, details: Drawer.Root.ChangeEventDetails) => {
      if (!next) details.preventUnmountOnClose();
    });
    await render(
      <Drawer.Root modal={false} onOpenChange={onOpenChange}>
        <Drawer.SwipeArea testID="area" />
        <Drawer.Portal keepMounted>
          <Drawer.Viewport>
            <Drawer.Popup testID="popup" style={{ height: 200 }}>
              <Drawer.Close>Close</Drawer.Close>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );
    const popup = screen.getByTestId("popup", hidden);
    await fireEvent.layout(popup, { x: 0, y: 0, width: 320, height: 200 });
    await nativeDrawerSteps(area(), [
      { type: "down", x: 10, y: 220, time: 1000 },
      { type: "move", x: 10, y: 20, time: 1220 },
      { type: "up", x: 10, y: 20, time: 1500 },
    ]);
    await flushOverlayCloseFocus();
    expectOpen();

    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    expect(popup).toHaveProp("data-ending-style", "");
    expect(popup).toHaveProp("data-closed", "");
    expect(popup).toHaveStyle({ transform: [{ translateY: 0 }] });

    await startSwipe(2000);
    expect(area()).toHaveProp("data-swiping", "");
    expect(popup).toHaveProp("data-ending-style", "");
    expect(popup).toHaveStyle({ transform: [{ translateY: 0 }] });
    // The release crosses the measured 100-point threshold.
    await nativeBubble(area(), "onResponderRelease", {
      nativeEvent: { pageX: 10, pageY: 0, timestamp: 2500, identifier: 1, touches: [] },
    });
    expectOpen();
    expect(popup).not.toHaveProp("data-ending-style");
    expect(popup).toHaveStyle({ transform: [{ translateY: 0 }] });
    expect(onOpenChange.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
      [true, "swipe"],
      [false, "close-press"],
      [true, "swipe"],
    ]);
    await flushOverlayCloseFocus();
  });
});
