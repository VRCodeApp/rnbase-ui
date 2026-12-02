import { Toast } from "@rnbase-ui/react/toast";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import {
  nativeBubble,
  observeToastAppState,
  pointerHover,
  toastClock,
  toastPointer,
} from "#overlay-fixture";

async function renderViewport() {
  const manager = Toast.createToastManager();
  const onClose = jest.fn();

  function ToastList() {
    const { toasts } = Toast.useToastManager();
    return toasts.map((toast) => (
      <Toast.Root key={toast.id} toast={toast} testID="root" swipeDirection="down">
        <Toast.Title />
        <Toast.Action>action</Toast.Action>
      </Toast.Root>
    ));
  }

  await render(
    <Toast.Provider toastManager={manager} timeout={5_000}>
      <Toast.Viewport testID="viewport">
        <ToastList />
      </Toast.Viewport>
    </Toast.Provider>,
  );
  await act(() => {
    manager.add({ title: "Notification", onClose });
  });
  return {
    manager,
    onClose,
    viewport: screen.getByTestId("viewport"),
    root: screen.getByTestId("root"),
  };
}

describe("<Toast.Viewport />", () => {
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

  describe("timers", () => {
    toastClock.withFakeTimers();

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
});
