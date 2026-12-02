import * as React from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Drawer } from "@rnbase-ui/react/drawer";
import { PortalHost } from "@rnbase-ui/react/host";

it.each([false, true])(
  "keeps the modal child and settles its swipe with a PortalHost: %s",
  async (useHost) => {
    const opened = jest.fn();
    const mounted = jest.fn();
    const popupRef = React.createRef<React.ComponentRef<typeof Drawer.Popup>>();

    function Counter() {
      const [count, setCount] = React.useState(0);
      React.useEffect(() => {
        mounted();
      }, []);
      return (
        <Pressable testID="counter" onPress={() => setCount(count + 1)}>
          <Text>{`Count ${count}`}</Text>
        </Pressable>
      );
    }

    function Fixture() {
      const [open, setOpen] = React.useState(true);
      const drawer = (
        <Drawer.Root
          open={open}
          onOpenChange={(nextOpen, details) => {
            opened(nextOpen, details);
            setOpen(nextOpen);
          }}
          snapPoints={["100px", "300px", 1]}
          defaultSnapPoint="300px"
        >
          <Drawer.Trigger testID="trigger">Open</Drawer.Trigger>
          <Drawer.Portal keepMounted>
            <Drawer.Viewport testID="viewport">
              <Drawer.Popup ref={popupRef} testID="popup">
                <Counter />
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      );
      return useHost ? <PortalHost>{drawer}</PortalHost> : drawer;
    }

    await render(<Fixture />);
    const viewport = screen.getByTestId("viewport");
    const popup = screen.getByTestId("popup");
    const layout = { x: 0, y: 0, width: 320, height: 600 };
    await fireEvent.layout(viewport, layout);
    await fireEvent.layout(popup, layout);
    await fireEvent.press(screen.getByTestId("counter"));
    expect(screen.getByText("Count 1")).toBeVisible();
    expect(StyleSheet.flatten(popup.props.style).transform).toEqual([{ translateY: 300 }]);

    function sample(pageY: number, timestamp: number) {
      return { target: popupRef.current, nativeEvent: { pageX: 20, pageY, timestamp } };
    }
    const start = sample(100, 0);
    await fireEvent(popup, "touchStart", start);
    await fireEvent(viewport, "touchStart", start);
    const move = sample(160, 16);
    expect(await fireEvent(viewport, "moveShouldSetResponder", move)).toBe(true);
    await fireEvent(viewport, "responderGrant", move);
    expect(StyleSheet.flatten(popup.props.style).transform).toEqual([{ translateY: 360 }]);
    await fireEvent(viewport, "responderRelease", sample(160, 17));

    expect(opened).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "swipe" }));
    const hidden = screen.getByTestId("popup", { includeHiddenElements: true });
    expect(hidden).not.toBeVisible();
    expect(StyleSheet.flatten(hidden.props.style).transform).toEqual([{ translateY: 600 }]);
    expect(screen.getByText("Count 1", { includeHiddenElements: true })).not.toBeVisible();

    await fireEvent.press(screen.getByTestId("trigger"));
    expect(screen.getByText("Count 1")).toBeVisible();
    expect(mounted).toHaveBeenCalledTimes(1);
    expect(StyleSheet.flatten(screen.getByTestId("popup").props.style).transform).toEqual([
      { translateY: 300 },
    ]);
  },
);

it.each([
  [7.99, false],
  [8, true],
  [8.01, true],
])("claims a %s dp movement at the inclusive swipe threshold", async (delta, claims) => {
  const popupRef = React.createRef<React.ComponentRef<typeof Drawer.Popup>>();
  await render(
    <Drawer.Root defaultOpen modal={false}>
      <Drawer.Portal>
        <Drawer.Backdrop testID="backdrop" />
        <Drawer.Viewport testID="viewport">
          <Drawer.Popup ref={popupRef} testID="popup">
            Drawer
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>,
  );
  const viewport = screen.getByTestId("viewport");
  const popup = screen.getByTestId("popup");
  const backdrop = screen.getByTestId("backdrop", { includeHiddenElements: true });
  await fireEvent.layout(popup, { x: 0, y: 0, width: 320, height: 300 });

  const start = { target: popupRef.current, nativeEvent: { pageX: 20, pageY: 0, timestamp: 0 } };
  const move = { ...start, nativeEvent: { pageX: 20, pageY: delta, timestamp: 30 } };
  await fireEvent(popup, "touchStart", start);
  await fireEvent(viewport, "touchStart", start);
  expect(await fireEvent(viewport, "moveShouldSetResponder", move)).toBe(claims);
  if (claims) {
    await fireEvent(viewport, "responderGrant", move);
    expect(backdrop).toHaveProp("data-swiping", "");
    await fireEvent(viewport, "responderRelease", move);
  }
  expect(backdrop.props["data-swiping"]).toBeUndefined();
});

it.each([
  ["down", 0, 1],
  ["up", 300, -1],
] as const)(
  "reserves an Android scroll edge for a %s Drawer and yields in-range scrolling",
  async (direction, edge, sign) => {
    jest.replaceProperty(Platform, "OS", "android");
    const popupRef = React.createRef<React.ComponentRef<typeof Drawer.Popup>>();
    const changed = jest.fn();
    await render(
      <Drawer.Root defaultOpen modal={false} swipeDirection={direction} onOpenChange={changed}>
        <Drawer.Portal>
          <Drawer.Viewport testID="viewport">
            <Drawer.Popup ref={popupRef} testID="popup">
              <Drawer.Content
                render={<ScrollView testID="scroll" nestedScrollEnabled scrollEnabled />}
              >
                <Text>Drawer content</Text>
              </Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );
    const viewport = screen.getByTestId("viewport");
    const popup = screen.getByTestId("popup");
    const scroll = screen.getByTestId("scroll");
    await fireEvent.layout(popup, { x: 0, y: 0, width: 320, height: 300 });

    function sample(delta: number, timestamp: number) {
      return {
        target: popupRef.current,
        nativeEvent: { pageX: 20, pageY: 200 + delta * sign, timestamp },
      };
    }

    async function start(offset: number) {
      await fireEvent.scroll(scroll, {
        nativeEvent: {
          contentOffset: { x: 0, y: offset },
          contentSize: { width: 320, height: 500 },
          layoutMeasurement: { width: 320, height: 200 },
        },
      });
      const contact = sample(0, 0);
      await fireEvent(scroll, "touchStart", contact);
      await fireEvent(popup, "touchStart", contact);
      await fireEvent(viewport, "touchStart", contact);
    }

    await start(150);
    expect(scroll).toHaveProp("scrollEnabled", true);
    expect(await fireEvent(viewport, "moveShouldSetResponder", sample(20, 30))).toBe(false);

    await start(edge);
    expect(scroll).toHaveProp("scrollEnabled", false);
    await fireEvent(scroll, "touchMove", sample(-3, 20));
    expect(scroll).toHaveProp("scrollEnabled", true);
    expect(await fireEvent(viewport, "moveShouldSetResponder", sample(-20, 30))).toBe(false);

    await start(edge);
    expect(scroll).toHaveProp("scrollEnabled", false);
    const move = sample(30, 30);
    expect(await fireEvent(viewport, "moveShouldSetResponder", move)).toBe(true);
    await fireEvent(viewport, "responderGrant", move);
    await fireEvent(scroll, "touchMove", sample(-3, 40));
    expect(scroll).toHaveProp("scrollEnabled", false);
    expect(StyleSheet.flatten(popup.props.style).transform).toEqual([{ translateY: 30 * sign }]);
    await fireEvent(viewport, "responderTerminate", move);
    expect(scroll).toHaveProp("scrollEnabled", true);
    expect(changed).not.toHaveBeenCalled();
  },
);

it("publishes and clears native backdrop and indent progress as a gesture owns the drawer", async () => {
  const popupRef = React.createRef<React.ComponentRef<typeof Drawer.Popup>>();
  const viewportRef = React.createRef<React.ComponentRef<typeof Drawer.Viewport>>();
  function Fixture({ showViewport }: { showViewport: boolean }) {
    return (
      <Drawer.Provider>
        <Drawer.Indent
          testID="indent"
          style={({ swipeProgress, frontmostHeight }) => ({
            opacity: swipeProgress,
            minHeight: frontmostHeight,
          })}
        />
        <Drawer.Root open modal={false}>
          <Drawer.Portal>
            <Drawer.Backdrop
              testID="backdrop"
              style={({ swipeProgress }) => ({ opacity: swipeProgress })}
            />
            {showViewport && (
              <Drawer.Viewport ref={viewportRef} testID="viewport">
                <Drawer.Popup ref={popupRef} testID="popup">
                  Drawer
                </Drawer.Popup>
              </Drawer.Viewport>
            )}
          </Drawer.Portal>
        </Drawer.Root>
      </Drawer.Provider>
    );
  }

  const result = await render(<Fixture showViewport />);
  const viewport = screen.getByTestId("viewport");
  const popup = screen.getByTestId("popup");
  const backdrop = screen.getByTestId("backdrop", { includeHiddenElements: true });
  const indent = screen.getByTestId("indent");
  await fireEvent.layout(popup, { x: 0, y: 0, width: 320, height: 200 });

  function sample(pageY: number, timestamp: number) {
    return { target: popupRef.current, nativeEvent: { pageX: 20, pageY, timestamp } };
  }
  const start = sample(100, 0);
  const move = sample(140, 16);
  await fireEvent(viewport, "touchStart", { ...start, target: viewportRef.current });
  expect(await fireEvent(viewport, "moveShouldSetResponder", move)).toBe(false);
  await fireEvent(popup, "touchStart", start);
  await fireEvent(viewport, "touchStart", start);
  expect(await fireEvent(viewport, "moveShouldSetResponder", move)).toBe(true);
  await fireEvent(viewport, "responderGrant", move);
  expect(StyleSheet.flatten(backdrop.props.style).opacity).toBeCloseTo(0.2);
  expect(StyleSheet.flatten(indent.props.style)).toMatchObject({ opacity: 0.2, minHeight: 200 });
  expect(backdrop).toHaveProp("data-swiping", "");

  await result.rerender(<Fixture showViewport={false} />);
  expect(StyleSheet.flatten(backdrop.props.style).opacity).toBe(0);
  expect(StyleSheet.flatten(indent.props.style)).toMatchObject({ opacity: 0, minHeight: 0 });
  expect(backdrop.props["data-swiping"]).toBeUndefined();
});
