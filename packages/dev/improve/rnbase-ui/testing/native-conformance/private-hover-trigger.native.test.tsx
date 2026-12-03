import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { nativePointer, nativePublicHost } from "#overlay-fixture";
import { PointerPopupFixture, type PopupCommands } from "#private-pointer-popup-fixture";

const trigger = () => screen.getByTestId("reference");
const popup = () => screen.queryByTestId("floating");
const enter = () => nativePointer(trigger(), "pointerEnter");
const leave = () => nativePointer(trigger(), "pointerLeave");
const tick = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

function move(target: ReturnType<typeof trigger>, pageX: number, pageY: number) {
  return fireEvent(target, "pointerMove", {
    target: nativePublicHost(target),
    nativeEvent: { type: "pointermove", pointerType: "mouse", pageX, pageY },
  });
}

describe("useHoverTriggerInteraction", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("does not treat child target as inactive when handlers are on a wrapper", async () => {
    const onOpenChange = jest.fn();
    await render(
      <PointerPopupFixture
        initialOpen
        wrapper
        onOpenChange={onOpenChange}
        hover={{ mouseOnly: true, restMs: 100, delay: { close: 0 }, move: false }}
      />,
    );
    await nativePointer(screen.getByTestId("wrapper"), "pointerEnter");
    await move(trigger(), 10, 0);
    await tick(100);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(popup()).toBeOnTheScreen();
  });

  it("does not treat a synthetic child target as inactive when the native path differs", async () => {
    const onOpenChange = jest.fn();
    await render(
      <>
        <PointerPopupFixture
          initialOpen
          wrapper
          onOpenChange={onOpenChange}
          hover={{ mouseOnly: true, restMs: 100, delay: { close: 0 }, move: false }}
        />
        <PointerPopupFixture prefix="other-" />
      </>,
    );
    await nativePointer(screen.getByTestId("wrapper"), "pointerEnter");
    await nativePointer(trigger(), "pointerEnter");
    const child = screen.getByTestId("trigger-child");
    await fireEvent(child, "pointerMove", {
      target: child,
      nativeEvent: {
        target: nativePublicHost(screen.getByTestId("other-reference"))._nativeTag,
        type: "pointermove",
        pointerType: "mouse",
        pageX: 10,
        pageY: 0,
      },
    });
    await tick(100);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(popup()).toBeOnTheScreen();
  });

  it("reopens immediately for same trigger in delegated wrapper mode during close transition", async () => {
    const onOpenChange = jest.fn();
    const commands = React.createRef<PopupCommands>();
    await render(
      <PointerPopupFixture
        initialOpen
        wrapper
        onOpenChange={onOpenChange}
        commands={commands}
        hover={{
          mouseOnly: true,
          move: false,
          delay: { open: 500, close: 0 },
          reopenWhileEnding: true,
        }}
      />,
    );
    await act(() => commands.current!.closeFromHover());
    expect(popup()).toBeNull();
    await nativePointer(screen.getByTestId("wrapper"), "pointerEnter");
    expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([false, true]);
    expect(popup()).toBeOnTheScreen();
  });

  describe("hover semantics", () => {
    it("opens on mouseenter", async () => {
      await render(<PointerPopupFixture hover={{}} popupHover={{}} />);
      await enter();
      expect(popup()).toBeOnTheScreen();
    });

    it("closes on mouseleave", async () => {
      await render(<PointerPopupFixture hover={{ tooltip: {} }} popupHover={{}} />);
      await enter();
      await leave();
      expect(popup()).toBeNull();
    });

    it("closes when the pointer moves onto the floating element without safePolygon", async () => {
      await render(<PointerPopupFixture hover={{ tooltip: {} }} popupHover={{}} />);
      await enter();
      await nativePointer(trigger(), "pointerLeave", {
        relatedTarget: screen.getByTestId("floating"),
      });
      expect(popup()).toBeNull();
    });

    describe("prop: delay", () => {
      it("symmetric number", async () => {
        await render(<PointerPopupFixture hover={{ delay: 1000 }} popupHover={{}} />);
        await enter();
        await tick(999);
        expect(popup()).toBeNull();
        await tick(1);
        expect(popup()).toBeOnTheScreen();
      });

      it("open", async () => {
        await render(<PointerPopupFixture hover={{ delay: { open: 500 } }} popupHover={{}} />);
        await enter();
        await tick(499);
        expect(popup()).toBeNull();
        await tick(1);
        expect(popup()).toBeOnTheScreen();
      });

      it("close", async () => {
        await render(<PointerPopupFixture hover={{ delay: { close: 500 } }} popupHover={{}} />);
        await enter();
        await leave();
        await tick(499);
        expect(popup()).toBeOnTheScreen();
        await tick(1);
        expect(popup()).toBeNull();
      });

      it("open with close 0", async () => {
        await render(<PointerPopupFixture hover={{ delay: { open: 500 } }} popupHover={{}} />);
        await enter();
        await tick(499);
        await leave();
        await tick(1);
        expect(popup()).toBeNull();
      });

      it("restMs + nullish open delay should respect restMs", async () => {
        await render(
          <PointerPopupFixture hover={{ restMs: 100, delay: { close: 100 } }} popupHover={{}} />,
        );
        await enter();
        await tick(99);
        expect(popup()).toBeNull();
      });
    });

    it("restMs", async () => {
      await render(
        <PointerPopupFixture
          hover={{ restMs: 100 }}
          popupHover={{}}
          click={{ stickIfOpen: true }}
        />,
      );
      await move(trigger(), 10, 10);
      await tick(99);
      await move(trigger(), 20, 20);
      await tick(1);
      expect(popup()).toBeNull();
      await move(trigger(), 30, 30);
      await tick(100);
      expect(popup()).toBeOnTheScreen();
      await fireEvent.press(trigger(), { nativeEvent: { type: "click", pointerType: "mouse" } });
      expect(popup()).toBeOnTheScreen();
    });

    it("restMs does not reset timer for minor mouse movement", async () => {
      await render(<PointerPopupFixture hover={{ restMs: 100 }} popupHover={{}} />);
      await move(trigger(), 1, 0);
      await tick(99);
      await move(trigger(), 2, 0);
      await tick(1);
      expect(popup()).toBeOnTheScreen();
    });

    it("reports the hover reason", async () => {
      const onOpenChange = jest.fn();
      await render(<PointerPopupFixture hover={{ tooltip: {} }} onOpenChange={onOpenChange} />);
      await enter();
      await leave();
      expect(onOpenChange.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
        [true, "trigger-hover"],
        [false, "trigger-hover"],
      ]);
    });
  });
});
