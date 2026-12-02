import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AppState } from "react-native";
import { Toast } from "@rnbase-ui/react/toast";

it("resumes the remaining toast timeout when its hovered viewport is removed", async () => {
  const previousAppState = AppState.currentState;
  AppState.currentState = "active";
  jest.useFakeTimers();
  try {
    const onClose = jest.fn();
    const manager = Toast.createToastManager();

    function App({ showViewport }: { showViewport: boolean }) {
      return (
        <Toast.Provider toastManager={manager}>
          {showViewport && <Toast.Viewport testID="viewport" />}
        </Toast.Provider>
      );
    }

    const { rerender } = await render(<App showViewport />);
    await act(() => {
      manager.add({ title: "Notification", timeout: 1000, onClose });
      jest.advanceTimersByTime(400);
    });
    const viewport = screen.getByTestId("viewport");
    await fireEvent(viewport, "pointerEnter", { nativeEvent: { pointerType: "mouse" } });
    expect(viewport.props["data-expanded"]).toBe("");
    await act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(onClose).not.toHaveBeenCalled();

    await rerender(<App showViewport={false} />);
    await act(() => {
      jest.advanceTimersByTime(599);
    });
    expect(onClose).not.toHaveBeenCalled();
    await act(() => {
      jest.advanceTimersByTime(2);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  } finally {
    AppState.currentState = previousAppState;
    jest.useRealTimers();
  }
});
