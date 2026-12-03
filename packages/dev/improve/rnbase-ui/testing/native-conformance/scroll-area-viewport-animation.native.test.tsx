import * as React from "react";
import { Animated, ScrollView } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ScrollArea } from "@rnbase-ui/react/scroll-area";
import { nativeClock } from "#overlay-fixture";

nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });

describe("<ScrollArea.Viewport />", () => {
  describe("without the Web Animations API", () => {
    it("does not throw after mount", async () => {
      const viewport = React.createRef<React.ComponentRef<typeof ScrollView>>();
      await render(
        <ScrollArea.Root>
          <ScrollArea.Viewport ref={viewport} testID="viewport" />
        </ScrollArea.Root>,
      );
      expect(viewport.current).toBeTruthy();
      expect(viewport.current).not.toHaveProperty("getAnimations");
      await act(async () => {
        await jest.runAllTimersAsync();
      });
      expect(screen.getByTestId("viewport")).toBeOnTheScreen();
    });
  });

  describe("subtree animations", () => {
    it.each(["no infinite animation", "infinite iterations", "infinite duration"])(
      "recomputes overflow after a subtree animation finishes with %s",
      async (sibling) => {
        const width = new Animated.Value(100);
        const opacity = new Animated.Value(0);
        await render(
          <ScrollArea.Root testID="root">
            <ScrollArea.Viewport horizontal testID="viewport">
              <Animated.View testID="content" style={{ width, height: 100, opacity }} />
            </ScrollArea.Viewport>
            <ScrollArea.Scrollbar orientation="horizontal" keepMounted>
              <ScrollArea.Thumb />
            </ScrollArea.Scrollbar>
          </ScrollArea.Root>,
        );
        const viewport = screen.getByTestId("viewport");
        const root = screen.getByTestId("root");
        await fireEvent(viewport, "layout", {
          nativeEvent: { layout: { width: 100, height: 100 } },
        });
        await fireEvent(viewport, "contentSizeChange", 100, 100);
        expect(root).not.toHaveProp("data-has-overflow-x");

        const finite = Animated.timing(width, {
          toValue: 1000,
          duration: 100,
          useNativeDriver: false,
        });
        const fade = Animated.timing(opacity, {
          toValue: 1,
          duration: sibling === "infinite duration" ? Infinity : 60,
          useNativeDriver: false,
        });
        const ongoing = sibling === "infinite iterations" ? Animated.loop(fade) : fade;
        const siblingFinished = jest.fn();
        const finished = jest.fn();
        try {
          await act(() => {
            if (sibling !== "no infinite animation") ongoing.start(siblingFinished);
            finite.start(finished);
          });
          await nativeClock.tickAsync(160);
          expect(finished).toHaveBeenCalledWith({ finished: true });
          expect(siblingFinished).not.toHaveBeenCalled();
          expect(screen.getByTestId("content")).toHaveStyle({ width: 1000 });
          // Fabric sends this layout-derived size independently of any sibling animation.
          await fireEvent(viewport, "contentSizeChange", 1000, 100);
          expect(root).toHaveProp("data-has-overflow-x", "");
          expect(root).not.toHaveProp("data-has-overflow-y");
        } finally {
          await act(() => ongoing.stop());
        }
      },
    );

    it("keeps replacement measurements after changing axes and returning to horizontal", async () => {
      function Fixture({ horizontal }: { horizontal: boolean }) {
        return (
          <ScrollArea.Root testID="root">
            <ScrollArea.Viewport horizontal={horizontal} testID="viewport" />
          </ScrollArea.Root>
        );
      }
      const tree = await render(<Fixture horizontal />);
      const previous = screen.getByTestId("viewport").props;
      await tree.rerender(<Fixture horizontal={false} />);
      await tree.rerender(<Fixture horizontal />);
      const viewport = screen.getByTestId("viewport");
      await fireEvent(viewport, "layout", { nativeEvent: { layout: { width: 200, height: 100 } } });
      await fireEvent(viewport, "contentSizeChange", 150, 100);
      const root = screen.getByTestId("root");
      expect(root).not.toHaveProp("data-has-overflow-x");
      await act(() => previous.onLayout({ nativeEvent: { layout: { width: 100, height: 100 } } }));
      expect(root).not.toHaveProp("data-has-overflow-x");
      await act(() => previous.onContentSizeChange(500, 100));
      expect(root).not.toHaveProp("data-has-overflow-x");
      await fireEvent(viewport, "contentSizeChange", 500, 100);
      expect(root).toHaveProp("data-has-overflow-x", "");
    });

    it("ignores an animation finishing after its viewport unmounts", async () => {
      const width = new Animated.Value(100);
      const transition = Animated.timing(width, {
        toValue: 1000,
        duration: 100,
        useNativeDriver: false,
      });
      const finished = jest.fn();
      function Fixture({ old }: { old: boolean }) {
        return (
          <ScrollArea.Root testID="root">
            {old ? (
              <ScrollArea.Viewport
                key="old"
                horizontal
                render={(props) => (
                  <ScrollView
                    {...props}
                    testID="old"
                    onContentSizeChange={(w, h) => {
                      if (w === 100) {
                        props.onContentSizeChange?.(w, h);
                        return;
                      }
                      // A custom renderer delivers its measured size when the shared transition ends.
                      transition.start((result) => {
                        finished(result);
                        if (result.finished) props.onContentSizeChange?.(w, h);
                      });
                    }}
                  />
                )}
              >
                <Animated.View style={{ width, height: 100 }} />
              </ScrollArea.Viewport>
            ) : (
              <ScrollArea.Viewport key="current" horizontal testID="current" />
            )}
            <Animated.View testID="shared-transition" style={{ width }} />
          </ScrollArea.Root>
        );
      }
      const tree = await render(<Fixture old />);
      await fireEvent(screen.getByTestId("old"), "contentSizeChange", 100, 100);
      await fireEvent(screen.getByTestId("old"), "contentSizeChange", 1000, 100);
      await tree.rerender(<Fixture old={false} />);
      expect(screen.queryByTestId("old")).toBeNull();
      const viewport = screen.getByTestId("current");
      await fireEvent(viewport, "layout", { nativeEvent: { layout: { width: 100, height: 100 } } });
      await fireEvent(viewport, "contentSizeChange", 100, 100);
      expect(screen.getByTestId("root")).not.toHaveProp("data-has-overflow-x");
      await nativeClock.tickAsync(160);
      expect(finished).toHaveBeenCalledWith({ finished: true });
      expect(screen.getByTestId("root")).not.toHaveProp("data-has-overflow-x");
      await fireEvent(viewport, "contentSizeChange", 200, 100);
      expect(screen.getByTestId("root")).toHaveProp("data-has-overflow-x", "");
    });
  });
});
