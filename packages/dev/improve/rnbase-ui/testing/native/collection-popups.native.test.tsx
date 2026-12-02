import * as React from "react";
import { AppState, Text } from "react-native";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { Menubar } from "@rnbase-ui/react/menubar";
import { NavigationMenu } from "@rnbase-ui/react/navigation-menu";
import { Toast } from "@rnbase-ui/react/toast";
import { cancellablePressEvent } from "#events";

describe("native navigation menu", () => {
  // NavigationMenuRoot tests: default value, trigger switching, disabled/canceled press, and link dismissal.
  function Example({
    onValueChange,
    value,
    actionsRef,
    onOpenChangeComplete,
  }: Pick<
    NavigationMenu.Root.Props<string>,
    "onValueChange" | "value" | "actionsRef" | "onOpenChangeComplete"
  >) {
    return (
      <NavigationMenu.Root
        defaultValue="one"
        value={value}
        onValueChange={onValueChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={actionsRef}
      >
        <NavigationMenu.List>
          <NavigationMenu.Item value="one">
            <NavigationMenu.Trigger>One</NavigationMenu.Trigger>
            <NavigationMenu.Content testID="one-content" keepMounted>
              <NavigationMenu.Link href="/one" closeOnClick>
                Open one
              </NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
          <NavigationMenu.Item value="two">
            <NavigationMenu.Trigger>Two</NavigationMenu.Trigger>
            <NavigationMenu.Content testID="two-content">
              <Text>Two content</Text>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
          <NavigationMenu.Item value="disabled">
            <NavigationMenu.Trigger disabled>Disabled</NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <Text>Disabled content</Text>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <NavigationMenu.Portal keepMounted>
          <NavigationMenu.Backdrop testID="backdrop" />
          <NavigationMenu.Positioner>
            <NavigationMenu.Popup id="navigation-popup">
              <NavigationMenu.Viewport testID="viewport" />
            </NavigationMenu.Popup>
          </NavigationMenu.Positioner>
        </NavigationMenu.Portal>
      </NavigationMenu.Root>
    );
  }

  it("opens switchable content in the viewport with native controls and dismisses from the backdrop", async () => {
    const change = jest.fn();
    await render(<Example onValueChange={change} />);
    const viewport = screen.getByTestId("viewport");
    const one = screen.getByRole("button", { name: "One" });
    const two = screen.getByRole("button", { name: "Two" });
    expect(one).toBeExpanded();
    expect(one.props["aria-controls"]).toBe("navigation-popup");
    expect(within(viewport).getByText("Open one")).toBeVisible();

    await userEvent.setup().press(two);
    expect(change).toHaveBeenLastCalledWith(
      "two",
      expect.objectContaining({ reason: "trigger-press" }),
    );
    expect(within(viewport).getByText("Two content")).toBeVisible();
    expect(within(viewport).queryByText("Open one")).toBeNull();
    expect(two).toBeExpanded();

    await fireEvent.press(
      screen.getByRole("button", { name: "Disabled" }),
      cancellablePressEvent(),
    );
    expect(change).toHaveBeenCalledTimes(1);

    // The shaped backdrop's wrapper handles bubbled activation from its hit regions.
    await fireEvent(
      screen.getByTestId("backdrop", { includeHiddenElements: true }),
      "click",
      cancellablePressEvent(),
    );
    expect(change).toHaveBeenLastCalledWith(
      null,
      expect.objectContaining({ reason: "outside-press" }),
    );
    expect(two).not.toBeExpanded();
    expect(screen.queryByText("Two content")).toBeNull();
  });

  it("closes a positioned menu when the active trigger is pressed again", async () => {
    const change = jest.fn();
    await render(<Example onValueChange={change} />);
    const trigger = screen.getByRole("button", { name: "One" });
    expect(trigger).toBeExpanded();

    await userEvent.setup().press(trigger);

    expect(trigger).not.toBeExpanded();
    expect(change).toHaveBeenCalledWith(null, expect.objectContaining({ reason: "trigger-press" }));
  });

  it("honors controlled requests and lets a link's application cancellation preserve the popup", async () => {
    const change = jest.fn(
      (_value: string | null, details: NavigationMenu.Root.ChangeEventDetails) => {
        if (details.reason === "link-press") {
          details.cancel();
        }
      },
    );
    const { rerender } = await render(<Example value="one" onValueChange={change} />);
    const user = userEvent.setup();
    await user.press(screen.getByRole("link", { name: "Open one" }));
    expect(change).toHaveBeenLastCalledWith(
      null,
      expect.objectContaining({ reason: "link-press", isCanceled: true }),
    );
    expect(screen.getByText("Open one")).toBeVisible();
    await user.press(screen.getByRole("button", { name: "Two" }));
    expect(change).toHaveBeenLastCalledWith(
      "two",
      expect.objectContaining({ reason: "trigger-press" }),
    );
    expect(screen.queryByText("Two content")).toBeNull();
    await rerender(<Example value="two" onValueChange={change} />);
    expect(screen.getByText("Two content")).toBeVisible();
  });

  it("keeps the closing content mounted when a caller owns the exit transition", async () => {
    const actionsRef = React.createRef<NavigationMenu.Root.Actions>();
    const complete = jest.fn();
    const change = (_value: string | null, details: NavigationMenu.Root.ChangeEventDetails) =>
      details.preventUnmountOnClose();

    await render(
      <Example actionsRef={actionsRef} onOpenChangeComplete={complete} onValueChange={change} />,
    );
    await act(() => actionsRef.current?.close());
    expect(screen.getByText("Open one")).toBeVisible();
    expect(complete).not.toHaveBeenCalled();
    await act(() => actionsRef.current?.unmount());
    expect(screen.queryByText("Open one")).toBeNull();
    expect(complete).toHaveBeenCalledWith(false);
  });
});

describe("native menubar", () => {
  it("exposes role, orientation and direction-independent menubar state through the public entry", async () => {
    const { rerender } = await render(
      <Menubar
        orientation="vertical"
        testID="menubar"
        style={(state) => ({ opacity: state.hasSubmenuOpen ? 0.5 : 1 })}
      />,
    );
    const bar = screen.getByTestId("menubar");
    expect(bar.props.role).toBe("menubar");
    expect(bar.props["aria-orientation"]).toBe("vertical");
    await rerender(<Menubar orientation="horizontal" testID="menubar" />);
    expect(bar.props["aria-orientation"]).toBe("horizontal");
  });
});

describe("native toast lifecycle", () => {
  function Viewport() {
    const { toasts } = Toast.useToastManager();
    return (
      <Toast.Portal>
        <Toast.Viewport testID="toast-viewport">
          {toasts.map((toast) => (
            <Toast.Root key={toast.id} toast={toast} testID={toast.id}>
              <Toast.Content>
                <Toast.Title id={`${toast.id}-title`} />
                <Toast.Description id={`${toast.id}-description`} />
                <Toast.Action />
                <Toast.Close aria-label="Dismiss toast" />
              </Toast.Content>
            </Toast.Root>
          ))}
        </Toast.Viewport>
      </Toast.Portal>
    );
  }

  // ToastAction, ToastClose, ToastRoot: action props, close lifecycle, status priority, and label registration.
  it("announces a high priority toast, invokes its action, and closes/removes it exactly once", async () => {
    const manager = Toast.createToastManager();
    const onAction = jest.fn();
    const onClose = jest.fn();
    const onRemove = jest.fn();
    await render(
      <Toast.Provider timeout={0} toastManager={manager}>
        <Viewport />
      </Toast.Provider>,
    );
    await act(() => {
      manager.add({
        id: "download",
        title: "Download complete",
        description: "Available offline",
        priority: "high",
        actionProps: { children: "Open file", onPress: onAction },
        onClose,
        onRemove,
      });
    });

    const toast = screen.getByTestId("download");
    expect(toast.props).toMatchObject({
      role: "alert",
      accessibilityLiveRegion: "assertive",
      accessibilityLabelledBy: ["download-title"],
    });
    expect(toast.props["aria-describedby"]).toBe("download-description");
    expect(screen.getByText("Download complete")).toBeVisible();
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Open file" }));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    await user.press(screen.getByRole("button", { name: "Dismiss toast" }));
    expect(screen.queryByText("Download complete")).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  // ToastProvider and ToastViewport: timed removal, elapsed time remaining across a touch hold, and limit changes.
  it("pauses the dismiss timer during a touch and resumes with the remaining time", async () => {
    jest.useFakeTimers();
    const originalAppState = AppState.currentState;
    AppState.currentState = "active";
    try {
      const manager = Toast.createToastManager();
      const onClose = jest.fn();
      await render(
        <Toast.Provider timeout={200} toastManager={manager}>
          <Viewport />
        </Toast.Provider>,
      );
      await act(() => {
        manager.add({ title: "Sync complete", onClose });
      });
      await act(() => {
        jest.advanceTimersByTime(50);
      });
      await fireEvent(screen.getByTestId("toast-viewport"), "touchStart", { nativeEvent: {} });
      await act(() => {
        jest.advanceTimersByTime(1000);
      });
      expect(screen.getByText("Sync complete")).toBeVisible();
      await fireEvent(screen.getByTestId("toast-viewport"), "touchEnd", { nativeEvent: {} });
      await act(() => {
        jest.advanceTimersByTime(149);
      });
      expect(onClose).not.toHaveBeenCalled();
      await act(() => {
        jest.advanceTimersByTime(1);
      });
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(screen.queryByText("Sync complete")).toBeNull();
    } finally {
      AppState.currentState = originalAppState;
      jest.useRealTimers();
    }
  });

  it("suspends dismissal while the app is backgrounded", async () => {
    jest.useFakeTimers();
    const originalAppState = AppState.currentState;
    AppState.currentState = "active";
    try {
      const manager = Toast.createToastManager();
      await render(
        <Toast.Provider timeout={100} toastManager={manager}>
          <Viewport />
        </Toast.Provider>,
      );
      const appStateChanged = jest.mocked(AppState.addEventListener).mock.calls.at(-1)?.[1];
      expect(appStateChanged).toBeDefined();
      await act(() => {
        manager.add({ title: "Background sync complete" });
        jest.advanceTimersByTime(30);
        appStateChanged?.("background");
        jest.advanceTimersByTime(500);
      });
      expect(screen.getByText("Background sync complete")).toBeVisible();
      await act(() => {
        appStateChanged?.("active");
        jest.advanceTimersByTime(70);
      });
      expect(screen.queryByText("Background sync complete")).toBeNull();
    } finally {
      AppState.currentState = originalAppState;
      jest.useRealTimers();
    }
  });

  it("keeps limited toasts out of the accessible stack and reveals them when the limit grows", async () => {
    const manager = Toast.createToastManager();
    const example = (limit: number) => (
      <Toast.Provider timeout={0} limit={limit} toastManager={manager}>
        <Viewport />
      </Toast.Provider>
    );
    const { rerender } = await render(example(1));
    await act(() => {
      manager.add({ id: "old", title: "Older toast" });
      manager.add({ id: "new", title: "Newer toast" });
    });
    expect(screen.queryByText("Older toast")).toBeNull();
    expect(screen.getByText("Newer toast")).toBeVisible();
    await rerender(example(2));
    expect(screen.getByText("Older toast")).toBeVisible();
    expect(screen.getByTestId("old").props).toMatchObject({
      role: "status",
      accessibilityLiveRegion: "polite",
    });
  });
});
