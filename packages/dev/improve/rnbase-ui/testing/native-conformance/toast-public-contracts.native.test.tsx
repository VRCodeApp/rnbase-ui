import * as React from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Toast } from "@rnbase-ui/react/toast";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, Platform, Pressable, Text, View } from "react-native";
import type { LayoutRectangle } from "react-native";
import { nativeBubble, pointerHover, renderUnderPortalHost, toastClock } from "#overlay-fixture";

function Toasts({ portaled = false }: { portaled?: boolean }) {
  const { toasts } = Toast.useToastManager();
  return toasts.map((toast) => (
    <Toast.Root key={toast.id} toast={toast} testID="root">
      <Toast.Title testID="title" />
      <Toast.Description testID="description" />
      <Toast.Close accessibilityLabel="close-press" />
      {portaled && (
        <Toast.Portal>
          <Pressable testID="portaled" accessibilityRole="button">
            <Text>portaled</Text>
          </Pressable>
        </Toast.Portal>
      )}
    </Toast.Root>
  ));
}

function requestEscape(target: ReturnType<typeof screen.getByTestId>) {
  return nativeBubble(target, "onKeyDown", { key: "Escape", nativeEvent: { key: "Escape" } });
}

describe("<Toast.Root />", () => {
  it("sets the vertical offset CSS variable", async () => {
    function Stack() {
      const { add, toasts } = Toast.useToastManager();
      return (
        <>
          <Toast.Viewport>
            {toasts.map((toast) => (
              <Toast.Root
                key={toast.id}
                toast={toast}
                testID={toast.id}
                style={({ offsetY }) => ({ top: offsetY })}
              >
                <Toast.Title />
                <Toast.Close accessibilityLabel={`Close ${toast.id}`} />
              </Toast.Root>
            ))}
          </Toast.Viewport>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              const id = toasts.length ? "second" : "first";
              add({ id, title: id, timeout: 0 });
            }}
          >
            <Text>add</Text>
          </Pressable>
        </>
      );
    }

    await render(
      <Toast.Provider>
        <Stack />
      </Toast.Provider>,
    );
    const add = screen.getByRole("button", { name: "add" });
    await fireEvent.press(add);
    const first = screen.getByTestId("first");
    expect(first).toHaveStyle({ top: 0 });
    await fireEvent.press(add);
    const second = screen.getByTestId("second");
    await fireEvent.layout(second, { x: 0, y: 0, width: 100, height: 32 });
    expect(second).toHaveStyle({ top: 0 });
    expect(first).toHaveStyle({ top: 32 });
    await fireEvent.layout(second, { x: 0, y: 0, width: 100, height: 48 });
    expect(first).toHaveStyle({ top: 48 });
    await fireEvent.press(screen.getByLabelText("Close second"));
    expect(first).toHaveStyle({ top: 0 });
  });

  it("restores a height measured during a retained exit without another layout event", async () => {
    type LayoutSample = {
      run: string;
      checkpoint: string;
      rows: { id: string; layout: LayoutRectangle }[];
    };
    const samples = readFileSync(join(__dirname, "../device/toast-layout/layout.ndjson"), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as LayoutSample);
    function measuredLayout(checkpoint: string) {
      const layout = samples
        .find((sample) => sample.run === "candidate" && sample.checkpoint === checkpoint)
        ?.rows.find(({ id }) => id === "save")?.layout;
      if (!layout) throw new Error(`Missing native layout at ${checkpoint}`);
      return layout;
    }

    const manager = Toast.createToastManager();
    const options = { id: "save", title: "Saved" };
    function Stack() {
      const { toasts } = Toast.useToastManager();
      return toasts.map((toast) => (
        <Toast.Root
          key={toast.id}
          toast={toast}
          testID={toast.id}
          onExit={() => {}}
          style={({ height, offsetY }) => ({ minHeight: height, top: offsetY })}
        >
          <Toast.Title />
        </Toast.Root>
      ));
    }

    await render(
      <Toast.Provider toastManager={manager} timeout={0}>
        <Toast.Viewport>
          <Stack />
        </Toast.Viewport>
      </Toast.Provider>,
    );
    await act(() => {
      manager.add({ id: "older", title: "Earlier" });
      manager.add(options);
    });
    const host = screen.getByTestId("save");
    const older = screen.getByTestId("older");
    const initial = measuredLayout("add");
    const resized = measuredLayout("resize-during-exit");
    await fireEvent.layout(host, initial);
    expect(older).toHaveStyle({ top: initial.height });

    await act(() => manager.close("save"));
    await fireEvent.layout(host, resized);
    expect(host).toHaveStyle({ minHeight: undefined });
    expect(older).toHaveStyle({ top: 0 });

    await act(() => {
      manager.add(options);
    });
    await waitFor(() => {
      expect(screen.getByTestId("save")).toBe(host);
      expect(host).toHaveStyle({ minHeight: resized.height });
      expect(older).toHaveStyle({ top: resized.height });
    });
  });

  it("closes when pressing escape", async () => {
    const manager = Toast.createToastManager();
    const onClose = jest.fn();
    await render(
      <Toast.Provider toastManager={manager}>
        <Toast.Viewport>
          <Toasts />
        </Toast.Viewport>
      </Toast.Provider>,
    );
    await act(() => {
      manager.add({ title: "A toast", onClose });
    });
    const root = screen.getByTestId("root");
    await fireEvent(root, "focus", { nativeEvent: {} });
    expect((await requestEscape(root)).defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId("root")).toBeNull());
  });

  it("ignores Escape when focus is in portaled content", async () => {
    const manager = Toast.createToastManager();
    const onClose = jest.fn();
    await renderUnderPortalHost(
      <Toast.Provider toastManager={manager}>
        <Toast.Viewport>
          <Toasts portaled />
        </Toast.Viewport>
      </Toast.Provider>,
    );
    await act(() => {
      manager.add({ title: "A toast", onClose });
    });
    const portaled = screen.getByTestId("portaled");
    await fireEvent(portaled, "focus", { nativeEvent: {} });
    expect((await requestEscape(portaled)).defaultPrevented).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId("root")).toBeOnTheScreen();
    await requestEscape(screen.getByTestId("root"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("useToast", () => {
  describe("add › option: priority", () => {
    it("applies correct ARIA attributes for high priority toasts", async () => {
      const manager = Toast.createToastManager();
      await render(
        <Toast.Provider toastManager={manager}>
          <Toast.Viewport>
            <Toasts />
          </Toast.Viewport>
        </Toast.Provider>,
      );
      await act(() => {
        manager.add({ title: "high priority", priority: "high" });
      });
      const root = screen.getByTestId("root");
      const title = screen.getByTestId("title");
      expect(root).toHaveProp("role", "alert");
      expect(root).toHaveProp("accessibilityLiveRegion", "assertive");
      expect(root.props.accessibilityViewIsModal).not.toBe(true);
      expect(typeof title.props.nativeID).toBe("string");
      expect(root).toHaveProp("accessibilityLabelledBy", [title.props.nativeID]);
      await fireEvent.press(screen.getByLabelText("close-press"));
      expect(screen.queryByTestId("root")).toBeNull();
    });
  });

  describe("promise › timeout handling", () => {
    toastClock.withFakeTimers();

    it("pauses timers when hovering over toast", async () => {
      const manager = Toast.createToastManager();
      await render(
        <Toast.Provider toastManager={manager}>
          <Toast.Viewport testID="viewport">
            <Toasts />
          </Toast.Viewport>
        </Toast.Provider>,
      );
      const onClose = jest.fn();
      await act(() => {
        void manager.promise(
          new Promise<string>((resolve) => setTimeout(() => resolve("success"), 1000)),
          {
            loading: "loading",
            success: { description: "success", timeout: 3000, onClose },
            error: "error",
          },
        );
      });
      await toastClock.tickAsync(1000);
      expect(screen.getByTestId("description")).toHaveTextContent("success");
      await toastClock.tickAsync(1000);
      const viewport = screen.getByTestId("viewport");
      await pointerHover(viewport, true);
      await toastClock.tickAsync(5000);
      expect(screen.getByTestId("root")).toBeOnTheScreen();
      expect(onClose).not.toHaveBeenCalled();
      await pointerHover(viewport, false);
      await toastClock.tickAsync(1999);
      expect(screen.getByTestId("root")).toBeOnTheScreen();
      await toastClock.tickAsync(1);
      expect(screen.queryByTestId("root")).toBeNull();
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe("in dialog", () => {
    it("high priority toasts in dialogs have correct accessibility structure", async () => {
      jest.replaceProperty(Platform, "OS", "ios");
      const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
      announce.mockClear();
      const manager = Toast.createToastManager();
      await render(
        <Toast.Provider toastManager={manager}>
          <Toast.Viewport>
            <Toasts />
          </Toast.Viewport>
          <Dialog.Root defaultOpen>
            <Dialog.Portal>
              <Dialog.Popup testID="dialog">
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    manager.add({
                      title: "High priority toast",
                      description: "This is urgent",
                      priority: "high",
                    })
                  }
                >
                  <Text>add</Text>
                </Pressable>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </Toast.Provider>,
      );
      await fireEvent.press(screen.getByRole("button", { name: "add" }));
      const root = screen.getByTestId("root", { includeHiddenElements: true });
      expect(root).toHaveProp("role", "alert");
      expect(root).toHaveProp("accessibilityLiveRegion", "assertive");
      expect(root.props.accessibilityViewIsModal).not.toBe(true);
      expect(screen.getByTestId("dialog")).toBeOnTheScreen();
      await waitFor(() =>
        expect(announce).toHaveBeenCalledWith("High priority toast. This is urgent", {
          queue: false,
        }),
      );
      expect(announce).toHaveBeenCalledTimes(1);
    });
  });
});

describe("native Toast announcement requests", () => {
  it("queues a normal toast and requests an immediate announcement when its priority changes", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
      .mockClear();
    const manager = Toast.createToastManager();
    await render(
      <Toast.Provider toastManager={manager}>
        <Toast.Viewport>
          <Toasts />
        </Toast.Viewport>
      </Toast.Provider>,
    );
    await act(() => {
      manager.add({ id: "announcement", title: "Build", description: "In progress" });
    });
    const root = screen.getByTestId("root");
    expect(root).toHaveProp("role", "status");
    expect(root).toHaveProp("accessibilityLiveRegion", "polite");
    await waitFor(() =>
      expect(announce.mock.calls).toEqual([["Build. In progress", { queue: true }]]),
    );
    await act(() => {
      manager.update("announcement", { description: "Failed", priority: "high" });
    });
    expect(root).toHaveProp("role", "alert");
    expect(root).toHaveProp("accessibilityLiveRegion", "assertive");
    await waitFor(() =>
      expect(announce.mock.calls).toEqual([
        ["Build. In progress", { queue: true }],
        ["Build. Failed", { queue: false }],
      ]),
    );
  });
});

describe("<Toast.Arrow />", () => {
  it("mirrors the resolved side of its positioner", async () => {
    const anchor = React.createRef<React.ComponentRef<typeof View>>();
    const manager = Toast.createToastManager();
    function AnchoredToasts() {
      const { toasts } = Toast.useToastManager();
      return toasts.map((toast) => (
        <Toast.Positioner key={toast.id} toast={toast} testID="positioner">
          <Toast.Root toast={toast}>
            <Toast.Arrow testID="arrow" />
            <Toast.Title />
          </Toast.Root>
        </Toast.Positioner>
      ));
    }
    await render(
      <Toast.Provider toastManager={manager}>
        <View
          ref={(host) => {
            anchor.current = host;
            if (host)
              jest
                .spyOn(host, "measureInWindow")
                .mockImplementation((read) => read(100, 200, 80, 20));
          }}
        />
        <Toast.Viewport>
          <AnchoredToasts />
        </Toast.Viewport>
      </Toast.Provider>,
    );
    await act(() => {
      manager.add({ title: "title", positionerProps: { anchor: anchor.current, side: "bottom" } });
    });
    const positioner = screen.getByTestId("positioner", { includeHiddenElements: true });
    await fireEvent.layout(positioner, { x: 0, y: 0, width: 80, height: 24 });
    const arrow = screen.getByTestId("arrow", { includeHiddenElements: true });
    await waitFor(() => expect(positioner).toHaveStyle({ top: 220 }));
    expect(positioner).toHaveProp("data-side", "bottom");
    expect(arrow).toHaveProp("data-side", "bottom");
    expect(arrow).toHaveProp("accessibilityElementsHidden", true);
  });
});
