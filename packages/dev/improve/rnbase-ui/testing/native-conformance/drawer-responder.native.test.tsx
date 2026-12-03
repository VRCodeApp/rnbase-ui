import { Combobox } from "@rnbase-ui/react/combobox";
import { Drawer } from "@rnbase-ui/react/drawer";
import { Popover } from "@rnbase-ui/react/popover";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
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

describe("<Drawer.Viewport />", () => {
  it("starts touch swipes from interactive elements", async () => {
    const onPress = jest.fn();
    await render(
      <Drawer.Root open>
        <Drawer.Portal>
          <Drawer.Backdrop testID="backdrop" />
          <Drawer.Viewport testID="viewport">
            <Drawer.Popup>
              <Pressable testID="action" onPress={onPress}>
                <Text>Action</Text>
              </Pressable>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );
    const viewport = screen.getByTestId("viewport");
    const backdrop = screen.getByTestId("backdrop", { includeHiddenElements: true });
    await layoutDrawer(screen.getByTestId("action"), viewport);
    await nativeDrawerPointer(viewport, "down", { clientX: 10, clientY: 20 });
    await nativeDrawerPointer(viewport, "move", { clientX: 10, clientY: 40 });
    expect(backdrop).toHaveProp("data-swiping", "");
    expect(onPress).not.toHaveBeenCalled();
    await nativeDrawerPointer(viewport, "cancel", { clientX: 10, clientY: 40 });
    expect(backdrop).not.toHaveProp("data-swiping");
  });

  it("does not prevent native touch scrolling in portaled descendants", async () => {
    const move = jest.fn();
    await renderUnderPortalHost(
      <Drawer.Root open modal={false}>
        <Drawer.Portal>
          <Drawer.Backdrop testID="backdrop" />
          <Drawer.Viewport testID="viewport">
            <Drawer.Popup>
              <Popover.Root open>
                <Popover.Trigger>Portaled contents</Popover.Trigger>
                <Popover.Portal>
                  <Popover.Positioner>
                    <Popover.Popup>
                      <ScrollView
                        testID="portaled-scroll"
                        style={{ height: 40 }}
                        onTouchMove={move}
                      >
                        <View style={{ height: 120 }} />
                      </ScrollView>
                    </Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );
    const viewport = screen.getByTestId("viewport", { includeHiddenElements: true });
    const scroll = screen.getByTestId("portaled-scroll", { includeHiddenElements: true });
    const backdrop = screen.getByTestId("backdrop", { includeHiddenElements: true });
    await layoutDrawer(scroll, viewport);
    await nativeDrawerPointer(viewport, "down", { clientX: 0, clientY: 0 });
    await nativeDrawerPointer(viewport, "move", { clientX: 0, clientY: 40 });
    const event = await nativeBubble(scroll, "onTouchMove", {
      nativeEvent: { touches: [{ pageX: 0, pageY: 40 }] },
    });
    expect(event.defaultPrevented).toBe(false);
    expect(move).toHaveBeenCalledTimes(1);
    expect(backdrop).not.toHaveProp("data-swiping");
  });

  it("allows touch gestures on a portaled combobox popup without starting drawer swipe", async () => {
    const change = jest.fn();
    const onScroll = jest.fn();
    await renderUnderPortalHost(
      <Drawer.Root open modal={false} onOpenChange={change}>
        <Drawer.Portal>
          <Drawer.Backdrop testID="backdrop" />
          <Drawer.Viewport testID="viewport">
            <Drawer.Popup>
              <Drawer.Content>
                <Combobox.Root
                  defaultOpen
                  items={[
                    "Apple",
                    "Banana",
                    "Cherry",
                    "Date",
                    "Elderberry",
                    "Fig",
                    "Grape",
                    "Honeydew",
                    "Kiwi",
                    "Lime",
                  ]}
                >
                  <Combobox.Input
                    ref={(input) => {
                      if (input) {
                        Object.defineProperty(input, "measureInWindow", {
                          configurable: true,
                          value: (
                            receive: (x: number, y: number, width: number, height: number) => void,
                          ) => receive(10, 80, 200, 40),
                        });
                      }
                    }}
                  />
                  <Combobox.Portal>
                    <Combobox.Positioner testID="combobox-positioner">
                      <Combobox.Popup>
                        <Combobox.List
                          render={
                            <ScrollView
                              testID="portaled-list"
                              style={{ maxHeight: 40 }}
                              onScroll={onScroll}
                            />
                          }
                        >
                          {(item: string) => (
                            <Combobox.Item key={item} value={item} style={{ height: 24 }}>
                              {item}
                            </Combobox.Item>
                          )}
                        </Combobox.List>
                      </Combobox.Popup>
                    </Combobox.Positioner>
                  </Combobox.Portal>
                </Combobox.Root>
              </Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );
    const scroll = screen.getByTestId("portaled-list");
    expect(scroll).toHaveProp("role", "list");
    const viewport = screen.getByTestId("viewport");
    const backdrop = screen.getByTestId("backdrop", { includeHiddenElements: true });
    await layoutDrawer(scroll, viewport);
    await fireEvent.layout(screen.getByTestId("combobox-positioner"), {
      width: 320,
      height: 40,
      x: 0,
      y: 0,
    });
    await fireEvent.layout(scroll, { width: 320, height: 40, x: 0, y: 0 });
    await waitFor(() => expect(scroll).toBeVisible());
    expect(screen.getAllByRole("option")).toHaveLength(10);
    await nativeDrawerSteps(viewport, [
      { type: "down", x: 160, y: 32, time: 1000 },
      { type: "move", x: 160, y: 20, time: 1016 },
      { type: "move", x: 160, y: 8, time: 1032 },
      { type: "up", x: 160, y: 8, time: 1048 },
    ]);
    await fireEvent.scroll(scroll, {
      nativeEvent: {
        contentOffset: { x: 0, y: 24 },
        contentSize: { width: 320, height: 10 * 24 },
        layoutMeasurement: { width: 320, height: 40 },
      },
    });
    expect(onScroll).toHaveBeenCalledWith(
      expect.objectContaining({
        nativeEvent: expect.objectContaining({ contentOffset: { x: 0, y: 24 } }),
      }),
    );
    expect(backdrop).not.toHaveProp("data-swiping");
    expect(change).not.toHaveBeenCalled();
    expect(scroll).toBeVisible();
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

  it("opens on a quick flick whose only move is already released (buttons: 0)", async () => {
    const onOpenChange = swipeAreaChangeHandler();
    await renderUnderPortalHost(
      <>
        <View testID="outside" />
        <SwipeArea onOpenChange={onOpenChange} />
      </>,
    );
    const swipeArea = screen.getByTestId("swipe-area", { includeHiddenElements: true });
    await nativeDrawerPointer(swipeArea, "down", touch);
    // The native responder can receive its first displaced sample at release.
    await fireEvent(swipeArea, "responderRelease", {
      nativeEvent: { pageX: 10, pageY: 40, timestamp: 16, touches: [] },
    });
    expect(swipeArea).toHaveProp("data-open", "");
    expect(swipeArea).not.toHaveProp("data-swiping");
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(true, expect.objectContaining({ reason: "swipe" }));
    await flushOverlayCloseFocus();
    await nativeOutsidePress(screen.getByTestId("outside"));
    await waitFor(() => expect(swipeArea).toHaveProp("data-closed", ""));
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
