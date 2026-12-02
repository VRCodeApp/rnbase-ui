import { Drawer } from "@rnbase-ui/react/drawer";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { TextInput, View } from "react-native";
import {
  flushOverlayCloseFocus,
  layoutDrawer,
  nativeBubble,
  nativeDrawerPointer,
  nativeDrawerSteps,
  nativeOutsidePress,
  renderUnderPortalHost,
} from "#overlay-fixture";

afterAll(flushOverlayCloseFocus);

function swipeAreaChangeHandler() {
  return jest.fn<void, [boolean, Drawer.Root.ChangeEventDetails]>();
}

function SwipeArea({
  disabled = false,
  open,
  onOpenChange,
}: {
  disabled?: boolean;
  open?: boolean;
  onOpenChange: Drawer.Root.Props["onOpenChange"];
}) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} modal={false}>
      <Drawer.SwipeArea testID="swipe-area" disabled={disabled} />
      <Drawer.Portal keepMounted>
        <Drawer.Viewport testID="viewport">
          <Drawer.Popup testID="popup">Drawer</Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

describe("<Drawer.Root />", () => {
  it("uses a size-based swipe threshold", async () => {
    const onOpenChange = swipeAreaChangeHandler();
    await render(
      <Drawer.Root defaultOpen modal={false} onOpenChange={onOpenChange} swipeDirection="right">
        <Drawer.Portal>
          <Drawer.Viewport testID="viewport">
            <Drawer.Popup testID="popup" style={{ width: 200, height: 100 }}>
              Drawer
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );
    const popup = screen.getByTestId("popup");
    const viewport = screen.getByTestId("viewport");
    await layoutDrawer(popup, viewport);

    async function slowlySwipe(endX: number, time: number) {
      await nativeDrawerSteps(viewport, [
        { type: "down", x: 100, y: 100, time },
        { type: "move", x: 101, y: 100, time: time + 100 },
        { type: "move", x: endX, y: 100, time: time + 599 },
        { type: "up", x: endX, y: 100, time: time + 600 },
      ]);
    }

    await slowlySwipe(190, 1_000);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(popup).toHaveProp("data-open", "");

    await slowlySwipe(220, 2_000);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "swipe" }));
    await waitFor(() => expect(screen.queryByTestId("popup")).toBeNull());
  });
});

describe("<Drawer.Popup />", () => {
  it("stops composite navigation keys from escaping the popup", async () => {
    const parentKey = jest.fn();
    const fieldKey = jest.fn();
    await render(
      <View {...{ onKeyDown: parentKey }}>
        <Drawer.Root open modal={false}>
          <Drawer.Portal>
            <Drawer.Viewport>
              <Drawer.Popup>
                <TextInput accessibilityLabel="Field" {...{ onKeyDown: fieldKey }} />
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      </View>,
    );
    const field = screen.getByLabelText("Field");
    await fireEvent(field, "focus", { nativeEvent: {} });
    const down = await nativeBubble(field, "onKeyDown", {
      key: "ArrowDown",
      nativeEvent: { key: "ArrowDown" },
    });
    expect(fieldKey).toHaveBeenCalledTimes(1);
    expect(down.defaultPrevented).toBe(false);
    expect(parentKey).not.toHaveBeenCalled();

    await nativeBubble(field, "onKeyDown", { key: "a", nativeEvent: { key: "a" } });
    expect(fieldKey).toHaveBeenCalledTimes(2);
    expect(parentKey).toHaveBeenCalledTimes(1);
  });
});

describe("<Drawer.SwipeArea />", () => {
  const touch = { clientX: 10, clientY: 120, timeStamp: 1 };
  const move = { ...touch, clientY: 40, timeStamp: 17 };
  const release = { ...move, timeStamp: 33 };

  it("opens on a quick flick that lands its whole travel in a single touch move", async () => {
    const onOpenChange = swipeAreaChangeHandler();
    await render(
      <Drawer.Root onOpenChange={onOpenChange}>
        <Drawer.SwipeArea testID="swipe-area" />
      </Drawer.Root>,
    );
    const swipeArea = screen.getByTestId("swipe-area", { includeHiddenElements: true });
    await nativeDrawerPointer(swipeArea, "down", touch);
    await nativeDrawerPointer(swipeArea, "move", move);
    await nativeDrawerPointer(swipeArea, "up", release);
    expect(swipeArea).toHaveProp("data-open", "");
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(true, expect.objectContaining({ reason: "swipe" }));
    await flushOverlayCloseFocus();
  });

  it("does not apply or close swipe state when a controlled parent rejects opening", async () => {
    const onOpenChange = swipeAreaChangeHandler();
    await render(<SwipeArea open={false} onOpenChange={onOpenChange} />);
    const swipeArea = screen.getByTestId("swipe-area", { includeHiddenElements: true });
    await nativeDrawerPointer(swipeArea, "down", { ...touch, timeStamp: 1_000 });
    await nativeDrawerPointer(swipeArea, "move", { ...move, timeStamp: 2_000 });
    await nativeDrawerPointer(swipeArea, "up", { ...release, timeStamp: 3_000 });

    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(true, expect.objectContaining({ reason: "swipe" }));
    expect(swipeArea).toHaveProp("data-closed", "");
    expect(swipeArea).not.toHaveProp("data-swiping");
    const popup = screen.getByTestId("popup", { includeHiddenElements: true });
    expect(popup).not.toHaveProp("data-swiping");
    expect(popup).toHaveStyle({ transform: [{ translateY: 0 }] });
  });

  it("cancels an active opening gesture when the swipe area becomes disabled", async () => {
    const onOpenChange = swipeAreaChangeHandler();
    const { rerender } = await render(<SwipeArea onOpenChange={onOpenChange} />);
    const swipeArea = screen.getByTestId("swipe-area", { includeHiddenElements: true });
    await nativeDrawerPointer(swipeArea, "down", touch);
    await nativeDrawerPointer(swipeArea, "move", move);
    expect(swipeArea).toHaveProp("data-swiping", "");

    await rerender(<SwipeArea onOpenChange={onOpenChange} disabled />);
    expect(swipeArea).not.toHaveProp("data-swiping");
    await nativeDrawerPointer(swipeArea, "up", release);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(swipeArea).toHaveProp("data-closed", "");

    await rerender(<SwipeArea onOpenChange={onOpenChange} />);
    await nativeDrawerPointer(swipeArea, "down", touch);
    await nativeDrawerPointer(swipeArea, "move", move);
    await nativeDrawerPointer(swipeArea, "up", release);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(swipeArea).toHaveProp("data-open", "");
    await flushOverlayCloseFocus();
  });

  it("re-enables outside press dismissal for a touch outside press after opening by swipe", async () => {
    const onOpenChange = swipeAreaChangeHandler();
    await renderUnderPortalHost(
      <>
        <View testID="outside" />
        <SwipeArea onOpenChange={onOpenChange} />
      </>,
    );
    const swipeArea = screen.getByTestId("swipe-area", { includeHiddenElements: true });
    await nativeDrawerPointer(swipeArea, "down", touch);
    await nativeDrawerPointer(swipeArea, "move", move);
    await nativeDrawerPointer(swipeArea, "up", release);
    expect(screen.getByTestId("popup")).toHaveProp("data-open", "");
    await flushOverlayCloseFocus();

    await nativeOutsidePress(screen.getByTestId("outside"));
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    expect(onOpenChange).toHaveBeenNthCalledWith(
      2,
      false,
      expect.objectContaining({ reason: "outside-press" }),
    );
    await waitFor(() => expect(swipeArea).toHaveProp("data-closed", ""));
  });
});
