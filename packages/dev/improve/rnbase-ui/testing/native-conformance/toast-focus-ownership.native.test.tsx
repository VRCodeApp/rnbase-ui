import { Toast } from "@rnbase-ui/react/toast";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { AccessibilityInfo, Text, TextInput, View } from "react-native";
import { useRef } from "react";
import { nativeBubble, pointerHover, toastClock, toastPointer } from "#overlay-fixture";

type ToastOptions = Parameters<ReturnType<typeof Toast.createToastManager>["add"]>[0];
type RootHost = React.ComponentRef<typeof View>;
const hidden = { includeHiddenElements: true };
const holdExit = () => {};

toastClock.withFakeTimers();

async function renderStack({
  indexKeys = false,
  limit,
  timeout = 0,
  onViewportFocus,
  toastChildren,
}: {
  indexKeys?: boolean;
  limit?: number;
  timeout?: number;
  onViewportFocus?: (origin: React.ComponentRef<typeof TextInput>) => void;
  toastChildren?: React.ReactNode;
} = {}) {
  const manager = Toast.createToastManager();
  const hosts = new Map<string, RootHost>();
  const accessibilityFocus = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockClear();

  function TestStack() {
    const origin = useRef<React.ComponentRef<typeof TextInput>>(null);
    const { toasts } = Toast.useToastManager();
    return (
      <>
        <TextInput ref={origin} testID="origin" />
        <Toast.Viewport
          testID="viewport"
          onFocus={() => {
            if (origin.current) onViewportFocus?.(origin.current);
          }}
        >
          {toasts.map((toast, index) => (
            <Toast.Root
              ref={(node) => {
                if (node) hosts.set(toast.id, node as unknown as RootHost);
                else hosts.delete(toast.id);
              }}
              key={indexKeys ? index : toast.id}
              testID={toast.id}
              toast={toast}
              swipeDirection="up"
              onExit={holdExit}
            >
              <Toast.Title />
              <Toast.Close accessibilityLabel="Dismiss" />
              {toastChildren}
            </Toast.Root>
          ))}
        </Toast.Viewport>
      </>
    );
  }

  await render(
    <Toast.Provider toastManager={manager} limit={limit} timeout={timeout}>
      <TestStack />
    </Toast.Provider>,
  );
  const root = (id: string) => screen.getByTestId(id, hidden);
  const add = (...toasts: (string | ToastOptions)[]) =>
    act(() => {
      for (const toast of toasts) {
        manager.add(typeof toast === "string" ? { id: toast, title: toast } : toast);
      }
    });
  const focusEvents = () =>
    accessibilityFocus.mock.calls
      .filter(([, event]) => event === "focus")
      .map(([node]) => [...hosts].find(([, host]) => host === node)?.[0] ?? "unregistered");
  return {
    manager,
    hosts,
    root,
    add,
    focusEvents,
    focus: (id: string) => nativeBubble(root(id), "onFocus", { nativeEvent: {} }),
    blur: (id: string) => nativeBubble(root(id), "onBlur", { nativeEvent: {} }),
    dismiss: (id: string) => fireEvent.press(within(root(id)).getByLabelText("Dismiss")),
    viewport: screen.getByTestId("viewport"),
  };
}

afterEach(() => jest.restoreAllMocks());

describe("<Toast.Root />", () => {
  it("moves focus to the next toast when closing in an index-keyed list", async () => {
    const { add, dismiss, focus, focusEvents, hosts, root } = await renderStack({
      indexKeys: true,
    });
    await add("oldest", "middle");
    const front = hosts.get("middle");
    await add("newest");
    expect(hosts.get("newest")).toBe(front);
    expect(hosts.get("middle")).not.toBe(front);
    const next = hosts.get("middle")!;
    const request = jest.spyOn(next, "focus");
    await focus("newest");
    await dismiss("newest");
    expect(root("newest")).toHaveProp("data-ending-style", "");
    expect(request).toHaveBeenCalledTimes(1);
    expect(focusEvents()).toEqual(["middle"]);
  });

  describe("swipe behavior", () => {
    async function expectIgnoredSwipe(marker: "data-base-ui-swipe-ignore" | "data-swipe-ignore") {
      const onTouchStart = jest.fn();
      const { add, root } = await renderStack({
        toastChildren: (
          <>
            <View {...{ [marker]: true }} onTouchStart={onTouchStart}>
              <Text testID="ignored-descendant">Ignore swipe</Text>
            </View>
            <Text testID="unmarked-descendant">Allow swipe</Text>
          </>
        ),
      });
      await add("toast");
      await toastClock.tickAsync(20);
      const toast = root("toast");
      const ignored = screen.getByTestId("ignored-descendant");
      const unmarked = screen.getByTestId("unmarked-descendant");
      const start = { clientX: 100, clientY: 100 };
      const move = { clientX: 100, clientY: 45 };
      await toastPointer(toast, "start", start, ignored);
      expect(onTouchStart).toHaveBeenCalledTimes(1);
      expect(toast).not.toHaveProp("data-swiping");
      await toastPointer(toast, "move", move, ignored);
      expect(toast).not.toHaveProp("data-swiping");
      await toastPointer(toast, "end", move, ignored);
      expect(toast).toBeVisible();

      await toastPointer(toast, "start", start, unmarked);
      await toastPointer(toast, "move", move, unmarked);
      expect(toast).toHaveProp("data-swiping", "");
      await toastPointer(toast, "cancel", move, unmarked);
      expect(onTouchStart).toHaveBeenCalledTimes(1);
    }

    it("does not start swiping from elements with the data-base-ui-swipe-ignore attribute", async () => {
      await expectIgnoredSwipe("data-base-ui-swipe-ignore");
    });

    it("does not start swiping from elements with the legacy data-swipe-ignore attribute", async () => {
      await expectIgnoredSwipe("data-swipe-ignore");
    });

    it("prevents native touchmove only during an active touch swipe", async () => {
      const { add, root } = await renderStack();
      await add("toast");
      await toastClock.tickAsync(20);
      const toast = root("toast");
      const start = { clientX: 100, clientY: 100 };
      expect(toast).not.toHaveProp("data-swiping");
      await toastPointer(toast, "start", start);
      await toastPointer(toast, "move", { clientX: 132, clientY: 87 });
      expect(toast).not.toHaveProp("data-swiping");
      await toastPointer(toast, "end", { clientX: 132, clientY: 87 });

      await toastPointer(toast, "start", start);
      await toastPointer(toast, "move", { clientX: 100, clientY: 98 });
      expect(toast).not.toHaveProp("data-swiping");
      await toastPointer(toast, "move", { clientX: 100, clientY: 81 });
      expect(toast).toHaveProp("data-swiping", "");
      await toastPointer(toast, "cancel", { clientX: 100, clientY: 81 });
      expect(toast).not.toHaveProp("data-swiping");
      expect(toast).toBeVisible();
    });
  });
});

describe("<Toast.Viewport />", () => {
  describe("focus management", () => {
    it("skips toasts animating out when tabbing into the viewport", async () => {
      const { add, manager, root } = await renderStack();
      await add("oldest", "newest");
      await act(() => manager.close("newest"));
      const exiting = root("newest");
      expect(exiting).toHaveProp("data-ending-style", "");
      expect(exiting).toHaveProp("focusable", false);
      expect(within(exiting).getByLabelText("Dismiss", hidden)).toBeDisabled();
      expect(within(exiting).getByLabelText("Dismiss", hidden)).toHaveProp("focusable", false);
      expect(root("oldest")).toHaveProp("focusable", true);
      expect(within(root("oldest")).getByLabelText("Dismiss")).toBeEnabled();
    });

    it("moves focus past toasts animating out when one is closed", async () => {
      const { add, focus, focusEvents, manager, root } = await renderStack();
      await add("oldest", "middle", "newest");
      await focus("newest");
      await act(() => {
        manager.close("middle");
        manager.close("newest");
      });
      expect(root("middle")).toHaveProp("data-ending-style", "");
      expect(root("middle")).toHaveProp("focusable", false);
      expect(root("middle")).toHaveProp("pointerEvents", "none");
      expect(root("oldest")).toHaveProp("focusable", true);
      expect(focusEvents()).toEqual(["oldest"]);
    });

    it("leaves focus alone when it is outside the viewport", async () => {
      const { add, blur, dismiss, focus, focusEvents, viewport } = await renderStack();
      await add("oldest", "newest");
      await focus("newest");
      await blur("newest");
      await nativeBubble(screen.getByTestId("origin"), "onFocus", { nativeEvent: {} });
      await toastClock.tickAsync(0);
      expect(viewport).not.toHaveProp("data-expanded");
      await dismiss("newest");
      expect(focusEvents()).toEqual([]);
    });
  });

  describe("real browser input", () => {
    it("returns focus to the origin when onClose adds an unmounted replacement toast", async () => {
      const { add, dismiss, focus, focusEvents, manager, root, viewport } = await renderStack();
      await add({ id: "only", onClose: () => manager.add({ id: "replacement" }) });
      await focus("only");
      await dismiss("only");
      expect(root("replacement")).toBeOnTheScreen();
      expect(viewport).not.toHaveProp("data-expanded");
      expect(focusEvents()).toEqual([]);
    });

    it("keeps timers paused when a hovered toast is clicked while nothing had focus", async () => {
      const onClose = jest.fn();
      const { add, root, viewport } = await renderStack({ timeout: 300 });
      await add({ id: "toast", description: "Saved", onClose });
      const notification = root("toast");
      await pointerHover(viewport, true);
      await nativeBubble(notification, "onTouchStart", {
        nativeEvent: { touches: [{ identifier: 1 }] },
      });
      await nativeBubble(notification, "onTouchEnd", { nativeEvent: { touches: [] } });
      await toastClock.tickAsync(600);
      expect(notification).toBeVisible();
      expect(onClose).not.toHaveBeenCalled();
      await fireEvent.press(within(notification).getByLabelText("Dismiss"));
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("moves focus to a visible toast when the next one was limited", async () => {
      const { add, dismiss, focus, focusEvents, root } = await renderStack({ limit: 2 });
      await add("oldest", "middle", "newest");
      expect(root("oldest")).toHaveProp("focusable", false);
      await focus("middle");
      await dismiss("middle");
      expect(root("oldest")).toHaveProp("focusable", true);
      expect(focusEvents()).toEqual(["newest"]);
    });

    it("moves focus to a toast that stays open when onClose closes another", async () => {
      const { add, dismiss, focus, focusEvents, manager, root } = await renderStack();
      await add("oldest", { id: "middle", onClose: () => manager.close("oldest") }, "newest");
      await focus("middle");
      await dismiss("middle");
      expect(root("oldest")).toHaveProp("data-ending-style", "");
      expect(focusEvents()).toEqual(["newest"]);
    });

    it("moves focus to the next toast when the closed toast adds one in onClose", async () => {
      const { add, dismiss, focus, focusEvents, manager, root } = await renderStack();
      await add("oldest", { id: "middle", onClose: () => manager.add({ id: "added" }) }, "newest");
      await focus("middle");
      await dismiss("middle");
      expect(root("added")).toBeOnTheScreen();
      expect(focusEvents()).toEqual(["oldest"]);
    });
  });

  describe("timers", () => {
    it("runs timers when onFocus redirects focus outside the viewport", async () => {
      const suggestedFocus = jest.fn();
      const onClose = jest.fn();
      const { add, viewport } = await renderStack({
        timeout: 300,
        onViewportFocus(origin) {
          suggestedFocus();
          origin.focus();
        },
      });
      await add({ id: "toast", onClose });
      await toastClock.tickAsync(100);
      await nativeBubble(viewport, "onFocus", { nativeEvent: {} });
      expect(suggestedFocus).toHaveBeenCalledTimes(1);
      await nativeBubble(viewport, "onBlur", { nativeEvent: {} });
      await toastClock.tickAsync(0);
      expect(viewport).not.toHaveProp("data-expanded");
      await toastClock.tickAsync(199);
      expect(onClose).not.toHaveBeenCalled();
      await toastClock.tickAsync(1);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("keeps the viewport focused when Tab is pressed without shift", async () => {
      const onClose = jest.fn();
      const { add, blur, root, viewport } = await renderStack({ timeout: 300 });
      await add({ id: "toast", onClose });
      await toastClock.tickAsync(100);
      await nativeBubble(viewport, "onFocus", { nativeEvent: {} });
      await act(() => {
        viewport.props.onBlur({ nativeEvent: {} });
        root("toast").props.onFocus?.({ nativeEvent: {} });
        viewport.props.onFocus({ nativeEvent: {} });
      });
      await toastClock.tickAsync(800);
      expect(onClose).not.toHaveBeenCalled();
      expect(viewport).toHaveProp("data-expanded", "");
      await blur("toast");
      await toastClock.tickAsync(0);
      expect(viewport).not.toHaveProp("data-expanded");
      await toastClock.tickAsync(199);
      expect(onClose).not.toHaveBeenCalled();
      await toastClock.tickAsync(1);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("keeps timers paused on F6 after the outer focus guard returned focus to the page", async () => {
      const onClose = jest.fn();
      const { add, focus, blur, viewport } = await renderStack({ timeout: 300 });
      await add({ id: "toast", onClose });
      await toastClock.tickAsync(75);
      await focus("toast");
      await toastClock.tickAsync(500);
      await blur("toast");
      await toastClock.tickAsync(25);
      expect(viewport).not.toHaveProp("data-expanded");
      await focus("toast");
      expect(viewport).toHaveProp("data-expanded", "");
      await toastClock.tickAsync(500);
      expect(onClose).not.toHaveBeenCalled();
      await blur("toast");
      await toastClock.tickAsync(199);
      expect(onClose).not.toHaveBeenCalled();
      await toastClock.tickAsync(1);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
