import { Toast } from "@rnbase-ui/react/toast";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet, Text, View } from "react-native";
import { nativeBubble, toastClock } from "#overlay-fixture";
import { createResponderDispatcher, Target, touch } from "#responder-fixture";

toastClock.withFakeTimers();

const pointerHandler = {
  down: "onPointerDown",
  move: "onPointerMove",
  up: "onPointerUp",
  cancel: "onPointerCancel",
} as const;

async function renderToast() {
  const manager = Toast.createToastManager();
  const onClose = jest.fn();
  const onPointerDown = jest.fn();
  const onPointerMove = jest.fn();
  const onPointerUp = jest.fn();
  const onPointerCancel = jest.fn();
  const onTouchStart = jest.fn();
  const onResponderGrant = jest.fn();
  const onAction = jest.fn();
  const onActionPointerDown = jest.fn();

  function Stack() {
    const { toasts } = Toast.useToastManager();
    return (
      <Toast.Viewport>
        {toasts.map((toast) => (
          <Toast.Root
            key={toast.id}
            testID="toast-root"
            toast={toast}
            swipeDirection="right"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            onTouchStart={onTouchStart}
            onResponderGrant={onResponderGrant}
          >
            <Toast.Title />
            <Toast.Action
              testID="toast-action"
              onClick={onAction}
              onPointerDown={onActionPointerDown}
            >
              Undo
            </Toast.Action>
            <View {...{ "data-base-ui-swipe-ignore": true }}>
              <Text testID="ignored">Ignore swipe</Text>
            </View>
          </Toast.Root>
        ))}
      </Toast.Viewport>
    );
  }

  await render(
    <Toast.Provider toastManager={manager} timeout={0}>
      <Stack />
    </Toast.Provider>,
  );
  await act(() => manager.add({ title: "Saved", onClose }));
  await toastClock.tickAsync(20);

  const root = screen.getByTestId("toast-root");
  const dispatch = createResponderDispatcher();
  const target = new Target(1, root);
  let timestamp = 0;

  async function touchEvent(phase: "Start" | "Move" | "End" | "Cancel", x: number) {
    const changed = { ...touch(target, 1, x), pageY: 100, timestamp: ++timestamp };
    const touches = phase === "Start" || phase === "Move" ? [changed] : [];
    // Stock Fabric negotiates the responder and separately bubbles the touch event.
    await act(async () => {
      await dispatch(`topTouch${phase}`, target, [changed], touches);
      await nativeBubble(root, `onTouch${phase}`, {
        nativeEvent: { ...changed, changedTouches: [changed], touches },
      });
    });
  }

  async function pointer(
    phase: keyof typeof pointerHandler,
    clientX: number,
    { button = 0, pointerId = 1, pointerType = "mouse", origin = root } = {},
  ) {
    return nativeBubble(origin, pointerHandler[phase], {
      nativeEvent: {
        button: phase === "move" || phase === "cancel" ? -1 : button,
        buttons: phase === "down" || phase === "move" ? (button === 2 ? 2 : 1) : 0,
        pointerId,
        pointerType,
        isPrimary: true,
        clientX,
        clientY: 100,
      },
    });
  }

  function expectRest() {
    expect(root).toBeVisible();
    expect(root).not.toHaveProp("data-swiping");
    expect(root).not.toHaveProp("data-swipe-direction");
    expect(StyleSheet.flatten(root.props.style)?.transform).toBeUndefined();
    expect(onClose).not.toHaveBeenCalled();
  }

  function expectDragging(x: number) {
    expect(root).toHaveProp("data-swiping", "");
    expect(root).toHaveProp("data-swipe-direction", "right");
    expect(root).toHaveStyle({ transform: [{ translateX: x }, { translateY: 0 }] });
    expect(onClose).not.toHaveBeenCalled();
  }

  return {
    pointer,
    touchEvent,
    expectRest,
    expectDragging,
    onClose,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onTouchStart,
    onResponderGrant,
    onAction,
    onActionPointerDown,
  };
}

describe("<Toast.Root />", () => {
  describe("swipe behavior", () => {
    it("does not start a swipe from a non-primary pointer button", async () => {
      const { pointer, expectRest, onPointerDown, onPointerMove, onPointerUp } =
        await renderToast();
      const secondary = { button: 2 };
      const down = await pointer("down", 100, secondary);
      expectRest();
      const move = await pointer("move", 200, secondary);
      expectRest();
      const up = await pointer("up", 200, secondary);
      expectRest();
      expect(onPointerDown.mock.calls).toEqual([[down]]);
      expect(onPointerMove.mock.calls).toEqual([[move]]);
      expect(onPointerUp.mock.calls).toEqual([[up]]);
    });

    it("dismisses on the owning primary mouse release", async () => {
      const { pointer, expectRest, expectDragging, onClose, onResponderGrant } =
        await renderToast();
      await pointer("down", 100);
      await pointer("move", 104);
      expectRest();
      await pointer("move", 160);
      expectDragging(60);

      const unrelated = { pointerId: 2 };
      const compatibilityPointer = { pointerType: "touch" };
      for (const contact of [unrelated, compatibilityPointer]) {
        await pointer("down", 120, contact);
        await pointer("move", 250, contact);
        await pointer("cancel", 250, contact);
        await pointer("up", 250, contact);
        expectDragging(60);
      }
      expect(onResponderGrant).not.toHaveBeenCalled();

      await pointer("up", 160);
      expect(screen.queryByTestId("toast-root")).toBeNull();
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("resets on the owning pointer cancel and accepts a fresh drag", async () => {
      const {
        pointer,
        touchEvent,
        expectRest,
        expectDragging,
        onClose,
        onPointerCancel,
        onResponderGrant,
      } = await renderToast();
      await pointer("down", 100);
      await touchEvent("Start", 100);
      await pointer("move", 200);
      expectDragging(100);
      const cancel = await pointer("cancel", 200);
      expect(onPointerCancel.mock.calls).toEqual([[cancel]]);
      expectRest();
      await touchEvent("Move", 220);
      await touchEvent("End", 220);
      await pointer("move", 220);
      await pointer("up", 220);
      expectRest();
      expect(onResponderGrant).not.toHaveBeenCalled();

      await pointer("down", 100);
      await pointer("move", 160);
      expectDragging(60);
      await pointer("up", 160);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it.each([0, 2])(
      "keeps compatibility touches from swiping for mouse button %s",
      async (button) => {
        const {
          pointer,
          touchEvent,
          expectRest,
          expectDragging,
          onClose,
          onTouchStart,
          onResponderGrant,
        } = await renderToast();
        // Android's stock root dispatches the touch sample before the matching pointer sample.
        await touchEvent("Start", 100);
        await pointer("down", 100, { button });
        await touchEvent("Move", 200);
        expectRest();
        await pointer("move", 160, { button });
        if (button === 0) expectDragging(60);
        else expectRest();
        await touchEvent("End", 200);
        if (button === 0) expectDragging(60);
        else expectRest();
        expect(onTouchStart).toHaveBeenCalledTimes(1);
        expect(onResponderGrant).not.toHaveBeenCalled();
        await pointer("up", 160, { button });
        if (button === 0) {
          expect(onClose).toHaveBeenCalledTimes(1);
        } else {
          expectRest();
          // The next independent finger swipe still claims the stock responder.
          await touchEvent("Start", 100);
          await pointer("down", 100, { pointerType: "touch" });
          await touchEvent("Move", 160);
          expectDragging(60);
          expect(onResponderGrant).toHaveBeenCalledTimes(1);
          await pointer("cancel", 160, { pointerType: "touch" });
          await pointer("down", 160, { pointerId: 2 });
          await pointer("move", 250, { pointerId: 2 });
          await pointer("up", 250, { pointerId: 2 });
          expectDragging(60);
          await touchEvent("End", 160);
          expect(onClose).toHaveBeenCalledTimes(1);
        }
      },
    );

    it("ignores a pointer swipe starting inside a marked descendant", async () => {
      const { pointer, expectRest } = await renderToast();
      await pointer("down", 100, { origin: screen.getByTestId("ignored") });
      await pointer("move", 200);
      await pointer("up", 200);
      expectRest();
    });

    it("leaves pointer events and activation on the toast action", async () => {
      const { pointer, expectRest, onAction, onActionPointerDown } = await renderToast();
      const action = screen.getByTestId("toast-action");
      const down = await pointer("down", 100, { origin: action });
      await pointer("move", 200, { origin: action });
      await pointer("up", 200, { origin: action });
      expectRest();
      expect(onActionPointerDown.mock.calls).toEqual([[down]]);
      await fireEvent.press(action);
      expect(onAction).toHaveBeenCalledTimes(1);
    });
  });
});
