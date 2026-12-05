import * as React from "react";
import { Toast } from "@rnbase-ui/react/toast";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { findNodeHandle } from "react-native";
import { nativeBubble, nativePublicHost } from "#overlay-fixture";

const mockRequestFocus = jest.fn();

jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const react = jest.requireActual<typeof React>("react");
  const scopeName = "RnbaseHardwareKeyScope";
  let nextTag = 40;
  const tags = new WeakMap<object, number>();
  return new Proxy(native, {
    get(target, name, receiver) {
      if (name === "Platform") return { ...native.Platform, OS: "android" };
      if (name === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (viewName: string) =>
            viewName === scopeName || native.UIManager.hasViewManagerConfig(viewName),
          getViewManagerConfig: (viewName: string) =>
            viewName === scopeName
              ? { NativeProps: { menuBindings: "Array" } }
              : native.UIManager.getViewManagerConfig(viewName),
        };
      }
      if (name === "requireNativeComponent") {
        return (viewName: string) =>
          viewName === scopeName
            ? (props: Record<string, unknown>) =>
                react.createElement(native.View, { ...props, testID: "toast-keyboard-scope" })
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
          options.supportedCommands.includes("focusMenuTarget")
            ? { focusMenuTarget: (...args: unknown[]) => mockRequestFocus(...args) }
            : native.codegenNativeCommands(options);
      }
      return Reflect.get(target, name, receiver);
    },
  });
});

type KeyDown = React.ComponentProps<typeof Toast.Root>["onKeyDown"];
const hidden = { includeHiddenElements: true };
const retainExit = () => {};

async function renderStack(onKeyDown?: KeyDown) {
  const manager = Toast.createToastManager();
  const closeFront = jest.fn();
  function Stack() {
    const { toasts } = Toast.useToastManager();
    return toasts.map((toast) => (
      <Toast.Root
        key={toast.id}
        toast={toast}
        testID={toast.id}
        onExit={retainExit}
        onKeyDown={toast.id === "front" ? onKeyDown : undefined}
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
    manager.add({ id: "next", title: "Next toast" });
    manager.add({ id: "front", title: "Front toast", onClose: closeFront });
  });
  const front = screen.getByTestId("front");
  const next = screen.getByTestId("next");
  const frontTag = findNodeHandle(nativePublicHost(front));
  const nextTag = findNodeHandle(nativePublicHost(next));
  const scopes = () => screen.getAllByTestId("toast-keyboard-scope", hidden);
  const scope = scopes().find((item) => item.props.inputTag === frontTag);
  expect(frontTag).not.toBeNull();
  expect(nextTag).not.toBe(frontTag);
  expect(scope).toHaveProp("keyBindings", ["Escape", "ToastDescendantEscape"]);
  async function sendEscape(focusedTag = frontTag) {
    const event = {
      nativeEvent: { key: "Escape", focusedTag },
      defaultPrevented: false,
      preventDefault: jest.fn(function (this: { defaultPrevented: boolean }) {
        this.defaultPrevented = true;
      }),
      stopPropagation: jest.fn(),
    };
    await fireEvent(scope!, "hardwareKey", event);
    return event;
  }
  return { closeFront, front, frontTag, nextTag, scopes, sendEscape };
}

beforeEach(() => mockRequestFocus.mockClear());

describe("native Toast keyboard scope", () => {
  it("routes Escape from the registered host and requests focus on the next toast", async () => {
    const onKeyDown = jest.fn();
    const { closeFront, front, frontTag, nextTag, scopes, sendEscape } =
      await renderStack(onKeyDown);
    expect(front).toHaveProp("focusable", true);
    expect(front).toHaveProp("collapsable", false);
    await sendEscape(nextTag);
    expect(onKeyDown).not.toHaveBeenCalled();
    expect(closeFront).not.toHaveBeenCalled();
    expect(mockRequestFocus).not.toHaveBeenCalled();

    const event = await sendEscape();
    expect(onKeyDown).toHaveBeenCalledWith(
      expect.objectContaining({ key: "Escape", target: nativePublicHost(front) }),
    );
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(event.stopPropagation).toHaveBeenCalledTimes(1);
    expect(closeFront).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("front", hidden)).toHaveProp("data-ending-style", "");
    expect(scopes().map((item) => item.props.inputTag)).toEqual([nextTag]);
    expect(scopes().some((item) => item.props.inputTag === frontTag)).toBe(false);
    expect(mockRequestFocus).toHaveBeenCalledWith(expect.anything(), nextTag);
  });

  it.each(["preventDefault", "preventBaseUIHandler"] as const)(
    "honors %s on the delivered host Escape event",
    async (veto) => {
      const { closeFront, front, sendEscape } = await renderStack((event) => {
        event[veto]();
      });
      await nativeBubble(front, "onFocus", { nativeEvent: {} });
      await sendEscape();
      expect(front).toBeOnTheScreen();
      expect(closeFront).not.toHaveBeenCalled();
      expect(mockRequestFocus).not.toHaveBeenCalled();
    },
  );
});
