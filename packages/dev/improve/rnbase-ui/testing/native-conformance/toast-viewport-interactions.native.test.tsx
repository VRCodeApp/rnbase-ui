import { Toast } from "@rnbase-ui/react/toast";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { AppState, Platform, View } from "react-native";
import {
  nativeBubble,
  observeToastAppState,
  pointerHover,
  renderUnderPortalHost,
  toastClock,
  toastPointer,
} from "#overlay-fixture";

async function renderViewport({
  viewportProps,
  onExit,
  initial = true,
  timeout = 5000,
  hosted = false,
  portaled = false,
}: {
  viewportProps?: Toast.Viewport.Props;
  onExit?: Toast.Root.Props["onExit"];
  initial?: boolean;
  timeout?: number;
  hosted?: boolean;
  portaled?: boolean;
} = {}) {
  const manager = Toast.createToastManager();
  const onClose = jest.fn();

  function ToastList() {
    const { toasts } = Toast.useToastManager();
    return toasts.map((toast) => (
      <Toast.Root key={toast.id} toast={toast} testID="root" swipeDirection="down" onExit={onExit}>
        <Toast.Title />
        <Toast.Action>action</Toast.Action>
        <Toast.Close accessibilityLabel="close" />
      </Toast.Root>
    ));
  }

  const viewport = (
    <Toast.Viewport testID="viewport" {...viewportProps}>
      <ToastList />
    </Toast.Viewport>
  );
  const element = (
    <Toast.Provider toastManager={manager} timeout={timeout}>
      <View testID="outside" />
      {portaled ? <Toast.Portal>{viewport}</Toast.Portal> : viewport}
    </Toast.Provider>
  );
  await (hosted ? renderUnderPortalHost(element) : render(element));
  if (initial) {
    await act(() => {
      manager.add({ title: "Notification", onClose });
    });
  }
  return {
    manager,
    onClose,
    viewport: screen.getByTestId("viewport"),
    get root() {
      return screen.getByTestId("root");
    },
  };
}

describe("<Toast.Viewport />", () => {
  it("rebinds owner-document listeners once across empty store cycles", async () => {
    const addListener = jest.spyOn(AppState, "addEventListener");
    const { manager, viewport } = await renderViewport({
      hosted: true,
      portaled: true,
      initial: false,
      timeout: 0,
    });
    const outside = screen.getByTestId("outside");
    const dispatch = (target: typeof outside) =>
      nativeBubble(target, "onTouchStart", { nativeEvent: { touches: [{ identifier: 1 }] } });
    const subscriptions = () => addListener.mock.calls.filter(([event]) => event === "change");
    expect(subscriptions()).toHaveLength(1);

    for (const id of ["first", "second"]) {
      await act(() => {
        manager.add({ id, title: id });
      });
      expect(screen.getByText(id)).toBeOnTheScreen();
      await pointerHover(viewport, true);
      await dispatch(screen.getByTestId("root"));
      expect(viewport).toHaveProp("data-expanded", "");
      await dispatch(outside);
      expect(viewport).not.toHaveProp("data-expanded");
      await act(() => {
        manager.close(id);
      });
      expect(screen.queryByTestId("root")).toBeNull();
      expect(subscriptions()).toHaveLength(1);
    }
  });

  it("collapses when the pointer moves away after the hovered toast was closed", async () => {
    const { manager, viewport } = await renderViewport({ hosted: true, timeout: 0 });
    await act(() => {
      manager.add({ id: "newest", title: "newest" });
    });
    const newest = screen.getAllByTestId("root")[0];
    await pointerHover(viewport, true);
    expect(viewport).toHaveProp("data-expanded", "");
    await fireEvent.press(within(newest).getByLabelText("close"));
    await waitFor(() => expect(screen.getAllByTestId("root")).toHaveLength(1));
    expect(viewport).toHaveProp("data-expanded", "");
    await nativeBubble(screen.getByTestId("outside"), "onPointerOver", {
      nativeEvent: { pointerType: "mouse" },
    });
    expect(viewport).not.toHaveProp("data-expanded");
  });

  it("sets the measured frontmost toast height CSS variable", async () => {
    const { manager, viewport, root } = await renderViewport({
      viewportProps: { style: ({ frontmostHeight }) => ({ minHeight: frontmostHeight }) },
    });
    await fireEvent.layout(root, { x: 0, y: 0, width: 200, height: 56 });
    expect(viewport).toHaveStyle({ minHeight: 56 });
    await act(() => {
      manager.add({ id: "newest", title: "newest" });
    });
    const newest = screen.getAllByTestId("root")[0];
    await fireEvent.layout(newest, { x: 0, y: 0, width: 200, height: 94 });
    expect(viewport).toHaveStyle({ minHeight: 94 });
    await act(() => {
      manager.close("newest");
    });
    await waitFor(() => expect(viewport).toHaveStyle({ minHeight: 56 }));
  });

  it("keeps expanded on mouseleave when focus-visible is inside", async () => {
    const { viewport } = await renderViewport();
    const action = screen.getByRole("button", { name: "action" });
    await nativeBubble(action, "onFocus", { nativeEvent: {} });
    await pointerHover(viewport, true);
    expect(viewport).toHaveProp("data-expanded", "");
    await pointerHover(viewport, false);
    expect(viewport).toHaveProp("data-expanded", "");
    await nativeBubble(action, "onBlur", { nativeEvent: {} });
    await waitFor(() => expect(viewport).not.toHaveProp("data-expanded"));
  });

  it("keeps expanded during an active touch swipe even if mouseleave fires", async () => {
    const { viewport, root, onClose } = await renderViewport();
    await toastPointer(root, "start", { clientX: 100, clientY: 100 });
    await toastPointer(root, "move", { clientX: 100, clientY: 120 });
    expect(root).toHaveProp("data-swiping", "");
    expect(viewport).toHaveProp("data-expanded", "");
    await pointerHover(viewport, false);
    expect(viewport).toHaveProp("data-expanded", "");
    await toastPointer(root, "end", { clientX: 100, clientY: 120 });
    expect(root).not.toHaveProp("data-swiping");
    expect(viewport).not.toHaveProp("data-expanded");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("collapses after a touch swipe is canceled if mouseleave already fired", async () => {
    const { viewport, root, onClose } = await renderViewport();
    await pointerHover(viewport, true);
    await toastPointer(root, "start", { clientX: 100, clientY: 100 });
    await toastPointer(root, "move", { clientX: 100, clientY: 120 });
    expect(root).toHaveProp("data-swiping", "");
    await pointerHover(viewport, false);
    expect(viewport).toHaveProp("data-expanded", "");
    await toastPointer(root, "cancel", { clientX: 100, clientY: 120 });
    expect(root).not.toHaveProp("data-swiping");
    expect(viewport).not.toHaveProp("data-expanded");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("keeps expanded when a touch swipe is canceled without leaving the viewport", async () => {
    const { viewport, root, onClose } = await renderViewport();
    await pointerHover(viewport, true);
    await toastPointer(root, "start", { clientX: 100, clientY: 100 });
    await toastPointer(root, "move", { clientX: 100, clientY: 120 });
    expect(root).toHaveProp("data-swiping", "");
    expect(viewport).toHaveProp("data-expanded", "");
    await toastPointer(root, "cancel", { clientX: 100, clientY: 120 });
    expect(root).not.toHaveProp("data-swiping");
    expect(viewport).toHaveProp("data-expanded", "");
    expect(onClose).not.toHaveBeenCalled();
    await pointerHover(viewport, false);
    expect(viewport).not.toHaveProp("data-expanded");
  });

  describe("timers", () => {
    toastClock.withFakeTimers();

    it("collapses and resumes timers on a touch outside the viewport", async () => {
      const { viewport, root, onClose } = await renderViewport({ hosted: true });
      await pointerHover(viewport, true);
      expect(viewport).toHaveProp("data-expanded", "");
      await toastClock.tickAsync(5001);
      expect(root).toBeOnTheScreen();
      await nativeBubble(screen.getByTestId("outside"), "onTouchStart", {
        nativeEvent: { touches: [{ identifier: 1 }] },
      });
      expect(viewport).not.toHaveProp("data-expanded");
      await toastClock.tickAsync(5001);
      expect(screen.queryByTestId("root")).toBeNull();
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("ignores a mouse pointerdown outside the viewport", async () => {
      const { viewport, root, onClose } = await renderViewport({ hosted: true });
      await pointerHover(viewport, true);
      await nativeBubble(screen.getByTestId("outside"), "onPointerDown", {
        nativeEvent: { pointerType: "mouse" },
      });
      expect(viewport).toHaveProp("data-expanded", "");
      await toastClock.tickAsync(5001);
      expect(root).toBeOnTheScreen();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("pauses timers when the viewport is focused", async () => {
      const { viewport, root, onClose } = await renderViewport();
      await nativeBubble(viewport, "onFocus", { nativeEvent: {} });
      expect(viewport).toHaveProp("data-expanded", "");
      await toastClock.tickAsync(5001);
      expect(root).toBeOnTheScreen();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("resumes timers when the viewport is blurred", async () => {
      const { viewport, root, onClose } = await renderViewport();
      await toastClock.tickAsync(1000);
      await nativeBubble(viewport, "onFocus", { nativeEvent: {} });
      await toastClock.tickAsync(5001);
      expect(root).toBeOnTheScreen();
      await nativeBubble(viewport, "onBlur", { nativeEvent: {} });
      await toastClock.tickAsync(0);
      expect(viewport).not.toHaveProp("data-expanded");
      await toastClock.tickAsync(3999);
      expect(root).toBeOnTheScreen();
      await toastClock.tickAsync(2);
      expect(screen.queryByTestId("root")).toBeNull();
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("runs new toast timers after onFocus closes the last toast", async () => {
      const onFocus = jest.fn((): void => {
        manager.close();
      });
      const { manager, viewport } = await renderViewport({ viewportProps: { onFocus } });
      await nativeBubble(viewport, "onFocus", { nativeEvent: {} });
      expect(onFocus).toHaveBeenCalledTimes(1);
      await toastClock.tickAsync(100);
      expect(screen.queryByTestId("root")).toBeNull();

      await act(() => {
        manager.add({ title: "second" });
      });
      expect(viewport).not.toHaveProp("data-expanded");
      await pointerHover(viewport, true);
      expect(viewport).toHaveProp("data-expanded", "");
      await toastClock.tickAsync(5001);
      expect(screen.getByText("second")).toBeOnTheScreen();
      await pointerHover(viewport, false);
      await toastClock.tickAsync(5001);
      expect(screen.queryByTestId("root")).toBeNull();
    });

    it("runs the timer of a toast added by a window focus listener after the window blurred while empty", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      const appState = jest.spyOn(AppState, "addEventListener");
      const { manager } = await renderViewport({ initial: false });
      const blur = appState.mock.calls.filter(([type]) => type === "blur").at(-1)?.[1];
      expect(blur).toBeDefined();
      await act(() => {
        blur?.("active");
      });
      const onClose = jest.fn();
      const addToast = () => {
        manager.add({ title: "added on focus", onClose });
      };
      const subscription = AppState.addEventListener("focus", addToast);
      try {
        await act(() => {
          for (const [type, handler] of appState.mock.calls) {
            if (type === "focus") handler("active");
          }
        });
        expect(screen.getByText("added on focus")).toBeOnTheScreen();
        await toastClock.tickAsync(4999);
        expect(onClose).not.toHaveBeenCalled();
        await toastClock.tickAsync(2);
        expect(screen.queryByTestId("root")).toBeNull();
        expect(onClose).toHaveBeenCalledTimes(1);
      } finally {
        subscription.remove();
      }
    });

    it("keeps timers paused on viewport blur while the window is blurred", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      const appState = jest.spyOn(AppState, "addEventListener");
      const { viewport, onClose } = await renderViewport();
      const blur = appState.mock.calls.filter(([type]) => type === "blur").at(-1)?.[1];
      const focus = appState.mock.calls.filter(([type]) => type === "focus").at(-1)?.[1];
      expect(blur).toBeDefined();
      expect(focus).toBeDefined();
      await nativeBubble(viewport, "onFocus", { nativeEvent: {} });
      expect(viewport).toHaveProp("data-expanded", "");
      await toastClock.tickAsync(1000);
      await act(() => {
        blur?.("active");
      });
      await nativeBubble(viewport, "onBlur", { nativeEvent: {} });
      await toastClock.tickAsync(10000);
      expect(viewport).not.toHaveProp("data-expanded");
      expect(onClose).not.toHaveBeenCalled();
      expect(screen.getByText("Notification")).toBeOnTheScreen();
      await act(() => {
        focus?.("active");
      });
      await toastClock.tickAsync(5001);
      expect(screen.queryByTestId("root")).toBeNull();
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("collapses a deferred mouseleave after a closing toast is removed while blurred", async () => {
      const changeAppState = observeToastAppState();
      let finishExit: (() => void) | undefined;
      const { viewport, manager, onClose } = await renderViewport({
        onExit: (complete) => {
          finishExit = complete;
        },
      });
      await act(() => {
        manager.add({ id: "newest", title: "newest" });
      });
      const newestRoot = screen.getAllByTestId("root")[0];
      await pointerHover(viewport, true);
      await act(() => {
        manager.close("newest");
      });
      expect(newestRoot).toHaveProp("data-ending-style", "");
      await pointerHover(viewport, false);
      expect(viewport).toHaveProp("data-expanded", "");
      await changeAppState("background");
      await toastClock.tickAsync(20);
      expect(finishExit).toBeDefined();
      await act(() => {
        finishExit?.();
      });
      expect(screen.getAllByTestId("root")).toHaveLength(1);
      expect(viewport).not.toHaveProp("data-expanded");
      await toastClock.tickAsync(5001);
      expect(screen.getByText("Notification")).toBeOnTheScreen();
      expect(onClose).not.toHaveBeenCalled();
    });

    it.each(["hovering", "focused"] as const)(
      "keeps timers paused while still %s after the other interaction ends",
      async (remainingInteraction) => {
        const { viewport, root, onClose } = await renderViewport();
        const action = screen.getByRole("button", { name: "action" });
        const focus = () => nativeBubble(action, "onFocus", { nativeEvent: {} });
        const blur = () => nativeBubble(action, "onBlur", { nativeEvent: {} });
        await toastClock.tickAsync(1000);
        await focus();
        await pointerHover(viewport, true);
        const [first, last] =
          remainingInteraction === "hovering"
            ? [blur, () => pointerHover(viewport, false)]
            : [() => pointerHover(viewport, false), blur];
        await first();
        expect(viewport).toHaveProp("data-expanded", "");
        await toastClock.tickAsync(5001);
        expect(root).toBeOnTheScreen();
        expect(onClose).not.toHaveBeenCalled();
        await last();
        await toastClock.tickAsync(0);
        expect(viewport).not.toHaveProp("data-expanded");
        await toastClock.tickAsync(3999);
        expect(root).toBeOnTheScreen();
        expect(onClose).not.toHaveBeenCalled();
        await toastClock.tickAsync(2);
        expect(screen.queryByTestId("root")).toBeNull();
        expect(onClose).toHaveBeenCalledTimes(1);
      },
    );

    it("resumes timers when the window regains focus", async () => {
      const changeAppState = observeToastAppState();
      const { root, onClose } = await renderViewport();
      await toastClock.tickAsync(1000);
      await changeAppState("background");
      await toastClock.tickAsync(5000);
      expect(root).toBeOnTheScreen();
      expect(onClose).not.toHaveBeenCalled();
      await changeAppState("active");
      await toastClock.tickAsync(3999);
      expect(root).toBeOnTheScreen();
      await toastClock.tickAsync(2);
      await waitFor(() => expect(screen.queryByTestId("root")).toBeNull());
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("keeps timers paused on mouseleave while the window is blurred", async () => {
      const changeAppState = observeToastAppState();
      const { viewport, root, onClose } = await renderViewport();
      await pointerHover(viewport, true);
      await toastClock.tickAsync(1000);
      await changeAppState("background");
      await pointerHover(viewport, false);
      expect(viewport).not.toHaveProp("data-expanded");
      await toastClock.tickAsync(10000);
      expect(root).toBeOnTheScreen();
      expect(onClose).not.toHaveBeenCalled();
      await changeAppState("active");
      await toastClock.tickAsync(5001);
      expect(screen.queryByTestId("root")).toBeNull();
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe("real browser input", () => {
    toastClock.withFakeTimers();

    it("keeps timers paused when the window regains focus while a toast is hovered", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      const appState = jest.spyOn(AppState, "addEventListener");
      const { viewport, root, onClose } = await renderViewport({ timeout: 300 });
      const blur = appState.mock.calls.find(([type]) => type === "blur")?.[1];
      const focus = appState.mock.calls.find(([type]) => type === "focus")?.[1];
      expect(blur).toBeDefined();
      expect(focus).toBeDefined();
      await pointerHover(viewport, true);
      expect(viewport).toHaveProp("data-expanded", "");
      await act(() => {
        blur?.("active");
      });
      await toastClock.tickAsync(50);
      await act(() => {
        focus?.("active");
      });
      await toastClock.tickAsync(650);
      expect(root).toBeOnTheScreen();
      expect(onClose).not.toHaveBeenCalled();
      await pointerHover(viewport, false);
      await toastClock.tickAsync(301);
      expect(screen.queryByTestId("root")).toBeNull();
    });
  });
});

describe("ToastStore › timer pausing", () => {
  toastClock.withFakeTimers();

  it("re-pauses timers after the last toast is closed and a new one is added", async () => {
    const { manager, viewport, root } = await renderViewport({ timeout: 100 });
    await pointerHover(viewport, true);
    await fireEvent.press(within(root).getByLabelText("close"));
    expect(screen.queryByTestId("root")).toBeNull();
    await act(() => {
      manager.add({ title: "new toast" });
    });
    await pointerHover(viewport, true);
    await toastClock.tickAsync(200);
    expect(screen.getByText("new toast")).toBeOnTheScreen();
    await pointerHover(viewport, false);
    await toastClock.tickAsync(100);
    expect(screen.queryByTestId("root")).toBeNull();
  });
});
