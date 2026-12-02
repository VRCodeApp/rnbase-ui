import * as React from "react";
import { Text } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ScrollArea } from "@rnbase-ui/react/scroll-area";

function scroll(offset: number, axis: "x" | "y" = "y") {
  return {
    nativeEvent: {
      contentOffset: { x: axis === "x" ? offset : 0, y: axis === "y" ? offset : 0 },
      contentSize: { width: 300, height: 400 },
      layoutMeasurement: { width: 100, height: 100 },
    },
  };
}

function layout(width: number, height: number) {
  return { nativeEvent: { layout: { x: 0, y: 0, width, height } } };
}

function touch(y: number) {
  return { nativeEvent: { locationX: 0, locationY: y, pageX: 0, pageY: y, identifier: 0 } };
}

describe("ScrollArea measured layout and responder behavior", () => {
  // ScrollAreaViewport.test.tsx — thresholds, user vs programmatic lifecycle and callback.
  it("updates overflow edges, indicator geometry and consumer callbacks", async () => {
    jest.useFakeTimers();
    try {
      const onScroll = jest.fn();
      await render(
        <ScrollArea.Root testID="root" overflowEdgeThreshold={{ yStart: 5, yEnd: 10 }}>
          <ScrollArea.Viewport testID="viewport" horizontal={false} onScroll={onScroll}>
            <ScrollArea.Content testID="content">
              <Text>Scrollable</Text>
            </ScrollArea.Content>
          </ScrollArea.Viewport>
          <ScrollArea.Scrollbar testID="bar">
            <ScrollArea.Thumb testID="thumb" />
          </ScrollArea.Scrollbar>
        </ScrollArea.Root>,
      );
      const root = screen.getByTestId("root");
      const viewport = screen.getByTestId("viewport");
      expect(screen.queryByTestId("bar", { includeHiddenElements: true })).toBeNull();
      await fireEvent(viewport, "layout", layout(100, 100));
      await fireEvent(viewport, "contentSizeChange", 100, 400);
      expect(root.props["data-has-overflow-y"]).toBe("");
      expect(root.props["data-overflow-y-start"]).toBeUndefined();
      expect(root.props["data-overflow-y-end"]).toBe("");
      const thumb = screen.getByTestId("thumb", { includeHiddenElements: true });
      expect(thumb).toHaveStyle({ height: 25, top: 0 });

      await fireEvent.scroll(viewport, scroll(6));
      expect(root.props["data-overflow-y-start"]).toBe("");
      expect(root.props["data-scrolling"]).toBeUndefined();

      await fireEvent(viewport, "scrollBeginDrag", scroll(6));
      await fireEvent.scroll(viewport, scroll(150));
      expect(onScroll).toHaveBeenLastCalledWith(
        expect.objectContaining({
          nativeEvent: expect.objectContaining(scroll(150).nativeEvent),
        }),
      );
      expect(root.props["data-scrolling"]).toBe("");
      expect(thumb).toHaveStyle({ top: 37.5 });
      expect(screen.getByTestId("content").props["data-overflow-y-start"]).toBe("");
      await fireEvent.scroll(viewport, scroll(295));
      expect(root.props["data-overflow-y-end"]).toBeUndefined();
      await act(async () => {
        jest.advanceTimersByTime(500);
      });
      expect(root.props["data-scrolling"]).toBeUndefined();
      await fireEvent(viewport, "contentSizeChange", 100, 75);
      expect(root.props["data-has-overflow-y"]).toBeUndefined();
      expect(screen.queryByTestId("bar", { includeHiddenElements: true })).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it("shrinks and pins the thumb during native overscroll", async () => {
    await render(
      <ScrollArea.Root>
        <ScrollArea.Viewport testID="viewport" horizontal>
          <ScrollArea.Content>
            <Text>Scrollable</Text>
          </ScrollArea.Content>
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar orientation="horizontal">
          <ScrollArea.Thumb testID="thumb" />
        </ScrollArea.Scrollbar>
      </ScrollArea.Root>,
    );
    const viewport = screen.getByTestId("viewport");
    await fireEvent.scroll(viewport, scroll(-100, "x"));
    const thumb = screen.getByTestId("thumb", { includeHiddenElements: true });
    expect(thumb).toHaveStyle({ width: 25, start: 0 });
    await fireEvent.scroll(viewport, scroll(300, "x"));
    expect(thumb).toHaveStyle({ width: 25, start: 75 });
    await fireEvent.scroll(viewport, scroll(100, "x"));
    expect(thumb).toHaveStyle({ width: 100 / 3, start: (100 - 100 / 3) / 2 });
  });

  // ScrollAreaScrollbar.test.tsx / ScrollAreaThumb.test.tsx — track jump and proportional drag.
  it("turns track taps and thumb drags into proportional scrolling", async () => {
    await render(
      <ScrollArea.Root testID="root">
        <ScrollArea.Viewport testID="viewport" horizontal={false}>
          <Text>Scrollable</Text>
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar testID="bar">
          <ScrollArea.Thumb testID="thumb" />
        </ScrollArea.Scrollbar>
      </ScrollArea.Root>,
    );
    await fireEvent.scroll(screen.getByTestId("viewport"), scroll(0));
    const options = { includeHiddenElements: true };
    const bar = screen.getByTestId("bar", options);
    const thumb = screen.getByTestId("thumb", options);
    await fireEvent(bar, "layout", layout(8, 100));
    await fireEvent(bar, "responderGrant", touch(50));
    expect(thumb).toHaveStyle({ top: 37.5, height: 25 });
    await fireEvent(bar, "responderMove", touch(75));
    expect(thumb).toHaveStyle({ top: 62.5 });
    await fireEvent(bar, "responderRelease", touch(75));
    expect(screen.getByTestId("root").props["data-scrolling"]).toBeUndefined();
  });

  it("tracks both axes in the default viewport and renders the measured corner", async () => {
    await render(
      <ScrollArea.Root testID="root">
        <ScrollArea.Viewport testID="viewport">
          <ScrollArea.Content>
            <Text>Scrollable</Text>
          </ScrollArea.Content>
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar testID="vertical" />
        <ScrollArea.Scrollbar testID="horizontal" orientation="horizontal" />
        <ScrollArea.Corner testID="corner" />
      </ScrollArea.Root>,
    );
    const viewport = screen.getByTestId("viewport");
    const [horizontal] = viewport.queryAll(
      (view) => view.props.horizontal && typeof view.props.onScroll === "function",
    );
    expect(horizontal).toBeDefined();
    await fireEvent.scroll(viewport, scroll(100));
    await fireEvent.scroll(horizontal!, scroll(25, "x"));
    const root = screen.getByTestId("root");
    expect(root.props["data-has-overflow-x"]).toBe("");
    expect(root.props["data-has-overflow-y"]).toBe("");
    const options = { includeHiddenElements: true };
    await fireEvent(screen.getByTestId("vertical", options), "layout", layout(10, 92));
    await fireEvent(screen.getByTestId("horizontal", options), "layout", layout(90, 12));
    expect(screen.getByTestId("corner", options)).toHaveStyle({ width: 10, height: 12 });

    await fireEvent.scroll(viewport, scroll(0.5));
    await fireEvent.scroll(horizontal!, scroll(0.5, "x"));
    expect(root).not.toHaveProp("data-overflow-x-start");
    expect(root).not.toHaveProp("data-overflow-y-start");

    await fireEvent.scroll(viewport, scroll(299.5));
    await fireEvent.scroll(horizontal!, scroll(199.5, "x"));
    expect(root).toHaveProp("data-overflow-x-start", "");
    expect(root).toHaveProp("data-overflow-y-start", "");
    expect(root).not.toHaveProp("data-overflow-x-end");
    expect(root).not.toHaveProp("data-overflow-y-end");
  });
});
