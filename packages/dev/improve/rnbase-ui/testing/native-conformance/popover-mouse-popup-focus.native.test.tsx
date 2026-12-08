import * as React from "react";
import { Popover } from "@rnbase-ui/react/popover";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { findNodeHandle, Text } from "react-native";
import {
  nativeBubble,
  nativePublicHost,
  placeNestedFixturePopover,
  renderUnderPortalHost,
} from "#overlay-fixture";

const mockFocusPopupView = jest.fn<void, [unknown, number, boolean?, boolean?]>();

jest.mock("react-native", () => {
  const native = jest.requireActual("react-native");
  const React = jest.requireActual("react");
  const tags = new WeakMap<object, number>();
  let nextTag = 0;
  const name = "RnbaseHardwareKeyScope";
  function Scope(props: Record<string, unknown>) {
    return React.createElement(native.View, { ...props, testID: "native-keyboard-scope" });
  }
  return new Proxy(native, {
    get(target, key, receiver) {
      if (key === "Platform") return { ...native.Platform, OS: "android" };
      if (key === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (component: string) => component === name,
          getViewManagerConfig: (component: string) =>
            component === name ? { NativeProps: { popupViewFocus: "boolean" } } : null,
        };
      }
      if (key === "requireNativeComponent") {
        return (component: string) =>
          component === name ? Scope : native.requireNativeComponent(component);
      }
      if (key === "findNodeHandle") {
        return (host: object | null) => {
          if (!host) return null;
          if (!tags.has(host)) tags.set(host, ++nextTag);
          return tags.get(host);
        };
      }
      if (key === "codegenNativeCommands") {
        return (options: { supportedCommands: string[] }) =>
          options.supportedCommands.includes("focusPopupView")
            ? {
                // Commands are created on import, before the mock function exists.
                focusPopupView: (...args: Parameters<typeof mockFocusPopupView>) =>
                  mockFocusPopupView(...args),
              }
            : native.codegenNativeCommands(options);
      }
      return Reflect.get(target, key, receiver);
    },
  });
});

afterEach(() => mockFocusPopupView.mockClear());

async function openWithMouse(popupProps: object = {}) {
  const popupRef = React.createRef<React.ComponentRef<typeof Popover.Popup>>();
  await renderUnderPortalHost(
    <Popover.Root>
      <Popover.Trigger testID="trigger">Toggle</Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner testID="popup-positioner">
          <Popover.Popup testID="popup" ref={popupRef} {...popupProps}>
            <Text>Content</Text>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>,
  );
  // The test renderer's hosts don't implement containment.
  for (const scope of screen.getAllByTestId("native-keyboard-scope", {
    includeHiddenElements: true,
  })) {
    Object.defineProperty(nativePublicHost(scope), "contains", {
      configurable: true,
      value: () => true,
    });
  }
  const trigger = screen.getByTestId("trigger");
  await nativeBubble(trigger, "onPointerDown", { nativeEvent: { pointerType: "mouse" } });
  await fireEvent.press(trigger);
  await placeNestedFixturePopover("Toggle", "popup");
  await waitFor(() => expect(mockFocusPopupView).toHaveBeenCalled());
  return mockFocusPopupView.mock.calls.map(([, tag, ...flags]) => ({
    popup: tag === findNodeHandle(popupRef.current),
    flags,
  }));
}

// The Popover popup stays out of Tab traversal, so it has to ask for focus explicitly.
it("asks a mouse-opened nonmodal popup to take focus without becoming a Tab stop", async () => {
  expect(await openWithMouse()).toContainEqual({ popup: true, flags: [false, true] });
});

it("leaves a popup with an explicit initial focus on the ordinary command", async () => {
  const calls = await openWithMouse({ initialFocus: () => true });
  expect(calls).toContainEqual({ popup: true, flags: [] });
});
