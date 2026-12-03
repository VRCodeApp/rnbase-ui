import * as React from "react";
import { PortalHost } from "@rnbase-ui/react/host";
import { Toast } from "@rnbase-ui/react/toast";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { findNodeHandle, TextInput } from "react-native";
import { nativeBubble, nativePublicHost, toastClock } from "#overlay-fixture";

const mockApplyShortcut = jest.fn();

jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const react = jest.requireActual<typeof React>("react");
  const tags = new WeakMap<object, number>();
  let nextTag = 0;
  return new Proxy(native, {
    get(target, name, receiver) {
      if (name === "Platform") return { ...native.Platform, OS: "android" };
      if (name === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (viewName: string) => viewName === "RnbaseHardwareKeyScope",
          getViewManagerConfig: () => ({ NativeProps: { toastViewports: "Array" } }),
        };
      }
      if (name === "requireNativeComponent") {
        return (viewName: string) =>
          viewName === "RnbaseHardwareKeyScope"
            ? ({ children, ...props }: Record<string, unknown> & { children?: React.ReactNode }) =>
                react.createElement(native.View, {
                  ...props,
                  testID: "portal-keyboard-scope",
                  children,
                })
            : native.requireNativeComponent(viewName);
      }
      if (name === "findNodeHandle") {
        return (host: object | null) => {
          if (!host) return null;
          const tag = tags.get(host) ?? ++nextTag;
          tags.set(host, tag);
          return tag;
        };
      }
      if (name === "codegenNativeCommands") {
        return (options: { supportedCommands: string[] }) =>
          options.supportedCommands.includes("applyToastShortcut")
            ? { applyToastShortcut: (...args: unknown[]) => mockApplyShortcut(...args) }
            : native.codegenNativeCommands(options);
      }
      return Reflect.get(target, name, receiver);
    },
  });
});

toastClock.withFakeTimers();

type Node = ReturnType<typeof screen.getByTestId>;
type ViewportProps = React.ComponentProps<typeof Toast.Viewport>;

function tag(node: Node) {
  return findNodeHandle(nativePublicHost(node));
}

async function scene({
  onKeyDown,
  onFocus,
  limit,
}: Pick<ViewportProps, "onKeyDown" | "onFocus"> & { limit?: number } = {}) {
  const primary = Toast.createToastManager();
  const secondary = Toast.createToastManager();
  const hostKeyDown = jest.fn();
  function Viewport({ name }: { name: "first" | "second" }) {
    const { toasts } = Toast.useToastManager();
    return (
      <Toast.Viewport
        testID={`viewport-${name}`}
        onKeyDown={name === "first" ? onKeyDown : undefined}
        onFocus={name === "first" ? onFocus : undefined}
      >
        {toasts.map((toast) => (
          <Toast.Root testID={toast.id} key={toast.id} toast={toast}>
            <Toast.Title />
            <Toast.Close testID={`${toast.id}-close`} />
            <Toast.Action testID={`${toast.id}-action`}>Action</Toast.Action>
          </Toast.Root>
        ))}
      </Toast.Viewport>
    );
  }
  function tree(originState: "ready" | "disabled" | "hidden" | "unfocusable" | "removed") {
    return (
      <PortalHost onKeyDown={hostKeyDown}>
        {originState !== "removed" && (
          <TextInput
            testID="external-input"
            editable={originState !== "disabled"}
            focusable={originState !== "unfocusable"}
            style={originState === "hidden" ? { display: "none" } : undefined}
          />
        )}
        <Toast.Provider toastManager={primary} limit={limit}>
          <Viewport name="first" />
        </Toast.Provider>
        <Toast.Provider toastManager={secondary}>
          <Viewport name="second" />
        </Toast.Provider>
        <TextInput testID="next-input" />
      </PortalHost>
    );
  }
  const rendered = await render(tree("ready"));
  const scope = screen.getByTestId("portal-keyboard-scope");
  const input = screen.getByTestId("external-input");
  const viewport = screen.getByTestId("viewport-first");
  const other = screen.getByTestId("viewport-second");
  return {
    primary,
    secondary,
    scope,
    input,
    nextInput: screen.getByTestId("next-input"),
    viewport,
    other,
    hostKeyDown,
    disableOrigin: () => rendered.rerender(tree("disabled")),
    changeOrigin: (state: Parameters<typeof tree>[0]) => rendered.rerender(tree(state)),
    add: (manager: typeof primary, id: string, onClose?: () => void) =>
      act(() => {
        manager.add({ id, title: id, timeout: 900, onClose });
      }),
  };
}

function deliverKey(target: Node, key: string, scoped: boolean, shiftKey = false) {
  return nativeBubble(target, "onKeyDown", {
    nativeEvent: { key, target: tag(target), rnbaseToastKey: scoped, shiftKey },
  });
}

function reportFocus(
  scope: Node,
  previous: Node | null,
  viewport: Node | null,
  target: Node | null,
) {
  return fireEvent(scope, "toastScopeFocus", {
    nativeEvent: {
      previousViewport: previous ? tag(previous) : 0,
      viewport: viewport ? tag(viewport) : 0,
      focusedTag: target ? tag(target) : 0,
    },
  });
}

beforeEach(() => mockApplyShortcut.mockClear());

describe("native Toast viewport keyboard scope", () => {
  it("keeps eligibility in activation order and publishes the first committed toast host", async () => {
    const { add, primary, secondary, scope, viewport, other, input } = await scene();
    expect(scope).toHaveProp("toastViewports", [
      { tag: tag(viewport), active: false, firstTag: 0 },
      { tag: tag(other), active: false, firstTag: 0 },
    ]);
    expect(viewport).toHaveProp("role", "region");
    expect(viewport).not.toHaveProp("focusable");
    await deliverKey(input, "F6", false);
    expect(mockApplyShortcut).not.toHaveBeenCalled();
    await add(secondary, "toast-secondary");
    await add(primary, "toast-primary");
    expect(scope).toHaveProp("toastViewports", [
      { tag: tag(other), active: true, firstTag: tag(screen.getByTestId("toast-secondary")) },
      { tag: tag(viewport), active: true, firstTag: tag(screen.getByTestId("toast-primary")) },
    ]);
    // This is the adapter after native delivery. The device replay observes the actual focus move.
    await deliverKey(input, "F6", true);
    expect(mockApplyShortcut).toHaveBeenCalledWith(expect.anything(), tag(input), "F6", false);
  });
});

describe("<Toast.Viewport />", () => {
  async function ordinaryEntry(
    priorVisit: boolean,
    target: "toast" | "viewport",
    key: "F6" | "Tab",
  ) {
    const { add, primary, scope, input, viewport, other } = await scene();
    await add(primary, "toast-primary");
    if (priorVisit) {
      await deliverKey(input, "F6", true);
      await reportFocus(scope, null, viewport, viewport);
      await deliverKey(viewport, "Tab", true, true);
      expect(mockApplyShortcut).toHaveBeenLastCalledWith(
        expect.anything(),
        tag(viewport),
        "Tab",
        true,
      );
      await reportFocus(scope, viewport, null, input);
      expect(viewport).not.toHaveProp("data-expanded");
    }
    const focused = target === "toast" ? screen.getByTestId("toast-primary") : viewport;
    await reportFocus(scope, null, viewport, focused);
    mockApplyShortcut.mockClear();
    expect((await deliverKey(focused, key, false, key === "Tab")).defaultPrevented).toBe(false);
    expect(mockApplyShortcut).not.toHaveBeenCalled();
    expect(viewport).toHaveProp("data-expanded", "");
    expect(other).not.toHaveProp("data-expanded");
  }

  it("leaves F6 to the browser when the viewport was entered without F6", async () => {
    await ordinaryEntry(false, "toast", "F6");
  });

  it("leaves F6 to the browser when the viewport was entered without F6 after an earlier F6 visit", async () => {
    await ordinaryEntry(true, "toast", "F6");
  });

  it("leaves shift+Tab to the browser on a viewport focused without F6 after an earlier F6 visit", async () => {
    await ordinaryEntry(true, "viewport", "Tab");
  });

  async function changeOriginDuringVisit(state: "removed" | "hidden" | "disabled" | "unfocusable") {
    const { add, changeOrigin, input, primary, scope, viewport } = await scene();
    await add(primary, "toast-primary");
    await deliverKey(input, "F6", true);
    expect(mockApplyShortcut).toHaveBeenCalledWith(expect.anything(), tag(input), "F6", false);
    await reportFocus(scope, null, viewport, viewport);
    await changeOrigin(state);
    if (state === "removed") expect(screen.queryByTestId("external-input")).toBeNull();
    if (state === "hidden") expect(input).toHaveStyle({ display: "none" });
    if (state === "disabled") expect(input).toHaveProp("editable", false);
    if (state === "unfocusable") expect(input).toHaveProp("focusable", false);
    mockApplyShortcut.mockClear();
    expect((await deliverKey(viewport, "F6", false)).defaultPrevented).toBe(false);
    expect(mockApplyShortcut).not.toHaveBeenCalled();
    expect(viewport).toHaveProp("data-expanded", "");
  }

  it("leaves F6 to the browser when the element focused before F6 was removed", async () => {
    await changeOriginDuringVisit("removed");
  });

  describe("real browser input", () => {
    it.each([
      { name: "hidden", state: "hidden" },
      { name: "disabled", state: "disabled" },
      { name: "inert", state: "unfocusable" },
    ] as const)("leaves F6 to the browser when its origin becomes $name", async ({ state }) => {
      await changeOriginDuringVisit(state);
    });
  });

  it("ignores F6 while the viewport is empty", async () => {
    const { scope, input, viewport, other } = await scene();
    expect(scope).toHaveProp("toastViewports", [
      { tag: tag(viewport), active: false, firstTag: 0 },
      { tag: tag(other), active: false, firstTag: 0 },
    ]);
    expect((await deliverKey(input, "F6", false)).defaultPrevented).toBe(false);
    expect(mockApplyShortcut).not.toHaveBeenCalled();
    expect(viewport).not.toHaveProp("data-expanded");
  });

  it("gets focused when F6 is pressed", async () => {
    const { add, primary, scope, input, viewport } = await scene();
    await add(primary, "toast-primary");
    await deliverKey(input, "F6", true);
    expect(mockApplyShortcut).toHaveBeenCalledWith(expect.anything(), tag(input), "F6", false);
    await reportFocus(scope, null, viewport, viewport);
    expect(viewport).toHaveProp("data-expanded", "");
  });

  it("focuses first toast upon tab after viewport is focused", async () => {
    const { add, primary, scope, input, viewport } = await scene();
    await add(primary, "toast-primary");
    const toast = screen.getByTestId("toast-primary");
    await deliverKey(input, "F6", true);
    await reportFocus(scope, null, viewport, viewport);
    expect(scope.props.toastViewports).toContainEqual({
      tag: tag(viewport),
      active: true,
      firstTag: tag(toast),
    });
    await deliverKey(viewport, "Tab", true);
    expect(mockApplyShortcut).toHaveBeenLastCalledWith(
      expect.anything(),
      tag(viewport),
      "Tab",
      false,
    );
    await reportFocus(scope, viewport, viewport, toast);
    expect(viewport).toHaveProp("data-expanded", "");
  });

  it("does not restore focus on an F6 press prevented by the consumer", async () => {
    const consumer = jest.fn((event: Parameters<NonNullable<ViewportProps["onKeyDown"]>>[0]) => {
      event.preventDefault();
    });
    const { add, primary, scope, input, viewport, hostKeyDown } = await scene({
      onKeyDown: consumer,
    });
    await add(primary, "toast-primary");
    await deliverKey(input, "F6", true);
    await reportFocus(scope, null, viewport, viewport);
    expect((await deliverKey(viewport, "F6", true)).defaultPrevented).toBe(true);
    expect(consumer).toHaveBeenCalledTimes(1);
    expect(hostKeyDown).toHaveBeenCalledTimes(2);
    expect(mockApplyShortcut).toHaveBeenCalledTimes(1);
    expect(viewport).toHaveProp("data-expanded", "");
  });

  it("keeps focus where the viewport moves it on F6 and returns it to the F6 origin", async () => {
    const consumer = jest.fn(() => nativePublicHost(screen.getByTestId("toast-primary")).focus());
    const { add, primary, secondary, scope, input, viewport, other } = await scene({
      onFocus: consumer,
    });
    await add(primary, "toast-primary");
    await add(secondary, "toast-secondary");
    const toast = screen.getByTestId("toast-primary");
    const focus = jest.spyOn(nativePublicHost(toast), "focus");
    await deliverKey(input, "F6", true);
    await reportFocus(scope, null, viewport, viewport);
    await nativeBubble(viewport, "onFocus", { nativeEvent: {} });
    expect(focus).toHaveBeenCalledTimes(1);
    await reportFocus(scope, viewport, viewport, toast);
    expect(viewport).toHaveProp("data-expanded", "");
    expect(other).not.toHaveProp("data-expanded");
    await deliverKey(toast, "Tab", true, true);
    expect(mockApplyShortcut).toHaveBeenLastCalledWith(expect.anything(), tag(toast), "Tab", true);
    await reportFocus(scope, viewport, null, input);
    expect(viewport).not.toHaveProp("data-expanded");
  });

  it("returns focus to the F6 origin when focusing the viewport closes the last toast", async () => {
    let close: () => void;
    const { add, primary, secondary, scope, input, viewport, other } = await scene({
      onFocus: () => close(),
    });
    close = () => primary.close();
    await add(primary, "toast-primary");
    await add(secondary, "toast-secondary");
    await deliverKey(input, "F6", true);
    await reportFocus(scope, null, viewport, viewport);
    await nativeBubble(viewport, "onFocus", { nativeEvent: {} });
    expect(screen.queryByTestId("toast-primary")).toBeNull();
    expect(scope.props.toastViewports).toContainEqual({
      tag: tag(viewport),
      active: false,
      firstTag: 0,
    });
    await reportFocus(scope, viewport, null, input);
    expect(viewport).not.toHaveProp("data-expanded");
    expect(other).not.toHaveProp("data-expanded");
    expect(screen.getByTestId("toast-secondary")).toBeOnTheScreen();
  });

  async function expectReturnFromFirstToast(key: "Tab" | "F6", shift: boolean) {
    const { add, primary, scope, input, viewport } = await scene();
    await add(primary, "toast-primary");
    const toast = screen.getByTestId("toast-primary");
    await deliverKey(input, "F6", true);
    await reportFocus(scope, null, viewport, viewport);
    await deliverKey(viewport, "Tab", true);
    await reportFocus(scope, viewport, viewport, toast);
    await deliverKey(toast, key, true, shift);
    expect(mockApplyShortcut).toHaveBeenLastCalledWith(expect.anything(), tag(toast), key, shift);
    await reportFocus(scope, viewport, null, input);
    expect(viewport).not.toHaveProp("data-expanded");
  }

  it("returns focus to previous element when pressing shift+Tab on first toast", async () => {
    await expectReturnFromFirstToast("Tab", true);
  });

  it("returns focus to previous element when pressing shift+Tab on last toast", async () => {
    const { add, primary, scope, input, viewport } = await scene();
    await add(primary, "toast-last");
    await add(primary, "toast-first");
    // The pinned test sends forward Tab through these six hosts and then returns to the origin.
    const traversal = [
      "toast-first",
      "toast-first-close",
      "toast-first-action",
      "toast-last",
      "toast-last-close",
      "toast-last-action",
    ].map((id) => screen.getByTestId(id));
    await deliverKey(input, "F6", true);
    await reportFocus(scope, null, viewport, viewport);
    await deliverKey(viewport, "Tab", true);
    expect(mockApplyShortcut).toHaveBeenLastCalledWith(
      expect.anything(),
      tag(viewport),
      "Tab",
      false,
    );
    for (const [index, target] of traversal.entries()) {
      expect(target).toHaveProp("focusable", true);
      await reportFocus(scope, viewport, viewport, target);
      const isLast = index === traversal.length - 1;
      mockApplyShortcut.mockClear();
      await deliverKey(target, "Tab", isLast);
      expect(mockApplyShortcut).toHaveBeenCalledTimes(isLast ? 1 : 0);
    }
    expect(mockApplyShortcut).toHaveBeenCalledWith(
      expect.anything(),
      tag(traversal[5]!),
      "Tab",
      false,
    );
    await reportFocus(scope, viewport, null, input);
    expect(viewport).not.toHaveProp("data-expanded");
  });

  it("returns focus to previous element when F6 is pressed from inside the viewport", async () => {
    await expectReturnFromFirstToast("F6", false);
  });

  it("returns focus to the body on F6 when nothing had focus before entering", async () => {
    const manager = Toast.createToastManager();
    const pageKey = jest.fn();
    function List() {
      const { toasts } = Toast.useToastManager();
      return toasts.map((toast) => (
        <Toast.Root key={toast.id} toast={toast} testID="root">
          <Toast.Title testID="title" />
          <Toast.Description testID="description" />
          <Toast.Close aria-label="close-press" />
          <Toast.Action testID="action" />
        </Toast.Root>
      ));
    }
    await render(
      <PortalHost onKeyDown={pageKey}>
        <Toast.Provider toastManager={manager}>
          <Toast.Viewport testID="viewport">
            <List />
          </Toast.Viewport>
        </Toast.Provider>
      </PortalHost>,
    );
    await act(() => {
      manager.add({ title: "title" });
    });
    const scope = screen.getByTestId("portal-keyboard-scope");
    const viewport = screen.getByTestId("viewport");
    const toast = screen.getByTestId("root");
    expect(scope).toHaveProp("toastViewports", [
      { tag: tag(viewport), active: true, firstTag: tag(toast) },
    ]);
    expect(viewport).not.toHaveProp("data-expanded");

    // Without a focused view Android sends the event on the PortalHost itself.
    await deliverKey(scope, "F6", true);
    expect(pageKey).toHaveBeenCalledTimes(1);
    await reportFocus(scope, null, viewport, viewport);
    expect(viewport).toHaveProp("data-expanded", "");

    await deliverKey(viewport, "Tab", true);
    await reportFocus(scope, viewport, viewport, toast);
    expect(viewport).toHaveProp("data-expanded", "");

    await deliverKey(toast, "F6", true);
    expect(
      mockApplyShortcut.mock.calls.map(([, target, key, shift]) => [target, key, shift]),
    ).toEqual([
      [tag(scope), "F6", false],
      [tag(viewport), "Tab", false],
      [tag(toast), "F6", false],
    ]);
    await reportFocus(scope, viewport, null, null);
    expect(viewport).not.toHaveProp("data-expanded");
  });

  it.each([
    { name: "F6", key: "F6", shift: false },
    { name: "shift+Tab", key: "Tab", shift: true },
  ])("returns focus to the page on $name after F6 with two providers", async ({ key, shift }) => {
    const { add, primary, secondary, scope, input, viewport, other } = await scene();
    await add(primary, "toast-primary");
    await add(secondary, "toast-secondary");
    await deliverKey(input, "F6", true);
    await reportFocus(scope, null, viewport, viewport);
    expect(viewport).toHaveProp("data-expanded", "");
    expect(other).not.toHaveProp("data-expanded");
    await deliverKey(viewport, key, true, shift);
    expect(mockApplyShortcut).toHaveBeenLastCalledWith(
      expect.anything(),
      tag(viewport),
      key,
      shift,
    );
    await reportFocus(scope, viewport, null, input);
    expect(viewport).not.toHaveProp("data-expanded");
    expect(other).not.toHaveProp("data-expanded");
  });

  it.each([
    { name: "with an F6 origin", enterWithF6: true },
    { name: "without an F6 origin", enterWithF6: false },
  ])("handles F6 in the focused viewport $name before other providers", async ({ enterWithF6 }) => {
    const onKeyDown = jest.fn();
    const { add, primary, secondary, scope, input, viewport, other } = await scene({ onKeyDown });
    // The other provider has priority outside a focused viewport because it became active first.
    if (enterWithF6) await add(primary, "toast-primary");
    await add(secondary, "toast-secondary");
    if (!enterWithF6) await add(primary, "toast-primary");
    if (enterWithF6) await deliverKey(input, "F6", true);
    await reportFocus(scope, null, viewport, viewport);
    mockApplyShortcut.mockClear();
    const event = await deliverKey(viewport, "F6", enterWithF6);
    expect(onKeyDown).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(false);
    if (enterWithF6) {
      expect(mockApplyShortcut).toHaveBeenCalledTimes(1);
      expect(mockApplyShortcut).toHaveBeenCalledWith(expect.anything(), tag(viewport), "F6", false);
      await reportFocus(scope, viewport, null, input);
    } else {
      expect(mockApplyShortcut).not.toHaveBeenCalled();
    }
    expect(viewport.props["data-expanded"]).toBe(enterWithF6 ? undefined : "");
    expect(other).not.toHaveProp("data-expanded");
  });

  describe("timers", () => {
    it("resumes timers after tabbing past the last toast when the F6 origin was disabled", async () => {
      const { add, disableOrigin, input, nextInput, primary, scope, viewport } = await scene();
      await add(primary, "toast-primary");
      const root = screen.getByTestId("toast-primary");
      await toastClock.tickAsync(200);
      await deliverKey(input, "F6", true);
      await reportFocus(scope, null, viewport, viewport);
      await deliverKey(viewport, "Tab", true);
      await reportFocus(scope, viewport, viewport, root);
      await disableOrigin();
      expect(input).toHaveProp("editable", false);
      await toastClock.tickAsync(1200);
      expect(root).toBeOnTheScreen();
      const last = screen.getByTestId("toast-primary-action");
      await reportFocus(scope, viewport, viewport, last);
      mockApplyShortcut.mockClear();
      await deliverKey(last, "Tab", false);
      expect(mockApplyShortcut).not.toHaveBeenCalled();
      await reportFocus(scope, viewport, null, nextInput);
      expect(viewport).not.toHaveProp("data-expanded");
      await toastClock.tickAsync(699);
      expect(root).toBeOnTheScreen();
      await toastClock.tickAsync(1);
      expect(root).not.toBeOnTheScreen();
    });

    it("restores focus and resumes timers on shift+Tab out of the focused viewport", async () => {
      const { add, primary, scope, input, viewport } = await scene();
      await add(primary, "toast-primary");
      const root = screen.getByTestId("toast-primary");
      await toastClock.tickAsync(200);
      await deliverKey(input, "F6", true);
      await reportFocus(scope, null, viewport, viewport);
      await toastClock.tickAsync(1200);
      expect(root).toBeOnTheScreen();
      await deliverKey(viewport, "Tab", true, true);
      expect(mockApplyShortcut).toHaveBeenLastCalledWith(
        expect.anything(),
        tag(viewport),
        "Tab",
        true,
      );
      await reportFocus(scope, viewport, null, input);
      await toastClock.tickAsync(699);
      expect(root).toBeOnTheScreen();
      await toastClock.tickAsync(1);
      expect(root).not.toBeOnTheScreen();
    });
  });

  describe("focus management", () => {
    it("returns focus to the trigger when every toast is closed", async () => {
      const { add, primary, scope, input, viewport } = await scene();
      const onClose = jest.fn(() => {
        expect(mockApplyShortcut).toHaveBeenCalledWith(
          expect.anything(),
          tag(root),
          "RestoreBeforeClose",
          false,
        );
      });
      await add(primary, "toast-primary", onClose);
      const root = screen.getByTestId("toast-primary");
      await deliverKey(input, "F6", true);
      await reportFocus(scope, null, viewport, viewport);
      await deliverKey(viewport, "Tab", true);
      await reportFocus(scope, viewport, viewport, root);
      mockApplyShortcut.mockClear();
      await act(() => primary.close());
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(root).not.toBeOnTheScreen();
      await reportFocus(scope, viewport, null, input);
      expect(viewport).not.toHaveProp("data-expanded");
    });

    it("keeps the current focus when a sibling survives or focus has already left", async () => {
      const { add, primary, scope, input, nextInput, viewport } = await scene();
      await add(primary, "toast-first");
      await add(primary, "toast-last");
      await deliverKey(input, "F6", true);
      await reportFocus(scope, null, viewport, viewport);
      const remaining = screen.getByTestId("toast-last");
      await reportFocus(scope, viewport, viewport, remaining);
      mockApplyShortcut.mockClear();
      await act(() => primary.close("toast-first"));
      expect(remaining).toBeOnTheScreen();
      expect(viewport).toHaveProp("data-expanded", "");
      await reportFocus(scope, viewport, null, nextInput);
      await act(() => primary.close());
      expect(remaining).not.toBeOnTheScreen();
      expect(mockApplyShortcut).not.toHaveBeenCalled();
    });

    it("returns focus when no toast can receive focus", async () => {
      const { add, primary, scope, input, viewport } = await scene({ limit: 0 });
      await add(primary, "toast-primary");
      expect(scope.props.toastViewports).toContainEqual({
        tag: tag(viewport),
        active: true,
        firstTag: 0,
      });
      await deliverKey(input, "F6", true);
      await reportFocus(scope, null, viewport, viewport);
      expect(viewport).toHaveProp("data-expanded", "");
      await deliverKey(viewport, "Tab", true);
      expect(mockApplyShortcut).toHaveBeenLastCalledWith(
        expect.anything(),
        tag(viewport),
        "Tab",
        false,
      );
      await reportFocus(scope, viewport, null, input);
      expect(viewport).not.toHaveProp("data-expanded");
    });
  });
});
