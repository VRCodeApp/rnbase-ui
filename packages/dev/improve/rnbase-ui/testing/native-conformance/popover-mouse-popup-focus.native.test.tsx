import * as React from "react";
import { Popover } from "@rnbase-ui/react/popover";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { findNodeHandle, Text } from "react-native";
import {
  measureNestedFixtureAnchor,
  nativeLayout,
  nativeBubble,
  nativePublicHost,
  placeNestedFixturePopover,
  renderUnderPortalHost,
} from "#overlay-fixture";

const mockFocusPopupView = jest.fn<void, [unknown, number, boolean?, boolean?]>();
const mockFocusPopoverTarget = jest.fn<void, [unknown, number, number]>();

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
            component === name
              ? { NativeProps: { popupViewFocus: "boolean", popoverFocusTag: "number" } }
              : null,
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
        return (options: { supportedCommands: string[] }) => {
          if (options.supportedCommands.includes("focusPopupView")) {
            return {
              // Commands are created on import, before the mock function exists.
              focusPopupView: (...args: Parameters<typeof mockFocusPopupView>) =>
                mockFocusPopupView(...args),
            };
          }
          if (options.supportedCommands.includes("focusPopoverTarget")) {
            return {
              focusPopoverTarget: (...args: Parameters<typeof mockFocusPopoverTarget>) =>
                mockFocusPopoverTarget(...args),
            };
          }
          return native.codegenNativeCommands(options);
        };
      }
      return Reflect.get(target, key, receiver);
    },
  });
});

afterEach(() => {
  mockFocusPopupView.mockClear();
  mockFocusPopoverTarget.mockClear();
});

async function openWithMouse(popupProps: object = {}, rootProps: object = {}) {
  const popupRef = React.createRef<React.ComponentRef<typeof Popover.Popup>>();
  await renderUnderPortalHost(
    <Popover.Root {...rootProps}>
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

it("asks a mouse-opened modal popup without Close to take focus without becoming a Tab stop", async () => {
  expect(await openWithMouse({}, { modal: true })).toContainEqual({
    popup: true,
    flags: [false, true],
  });
});

it("focuses a keyboard-opened modal popup without Close via the popover focus scope", async () => {
  const popupRef = React.createRef<React.ComponentRef<typeof Popover.Popup>>();
  await renderUnderPortalHost(
    <Popover.Root modal>
      <Popover.Trigger testID="trigger">Toggle</Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner testID="popup-positioner">
          <Popover.Popup testID="popup" ref={popupRef}>
            <Text>Content</Text>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>,
  );
  const trigger = screen.getByTestId("trigger");
  await fireEvent.press(trigger, { nativeEvent: { key: "Enter" } });
  await placeNestedFixturePopover("Toggle", "popup");
  const popupTag = findNodeHandle(popupRef.current);
  await waitFor(() =>
    expect(mockFocusPopoverTarget).toHaveBeenCalledWith(expect.anything(), popupTag, popupTag),
  );
});

it("focuses a keyboard-opened modal popup's Close button and returns to the trigger in the Escape commit", async () => {
  await renderUnderPortalHost(
    <Popover.Root modal>
      <Popover.Trigger testID="trigger">Toggle</Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner testID="popup-positioner">
          <Popover.Popup testID="popup">
            <Popover.Close testID="close">Close</Popover.Close>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>,
  );
  for (const scope of screen.getAllByTestId("native-keyboard-scope", {
    includeHiddenElements: true,
  })) {
    Object.defineProperty(nativePublicHost(scope), "contains", {
      configurable: true,
      value: () => true,
    });
  }
  const trigger = screen.getByTestId("trigger");
  await fireEvent.press(trigger, { nativeEvent: { key: "Enter" } });
  measureNestedFixtureAnchor(screen.getByTestId("trigger", { includeHiddenElements: true }));
  await nativeLayout(screen.getByTestId("popup-positioner"), 160, 64);
  await waitFor(() => expect(screen.getByTestId("popup")).toBeVisible());
  const close = screen.getByTestId("close");
  const closeTag = findNodeHandle(nativePublicHost(close) as never);
  await waitFor(() =>
    expect(mockFocusPopupView.mock.calls.map(([, tag]) => tag)).toContain(closeTag),
  );

  const triggerHost = nativePublicHost(
    screen.getByTestId("trigger", { includeHiddenElements: true }),
  );
  mockFocusPopupView.mockClear();
  await nativeBubble(close, "onKeyDown", {
    key: "Escape",
    nativeEvent: { key: "Escape" },
  });
  // Flush microtasks only (before requestAnimationFrame) to prove return focus runs in the closing commit.
  await act(async () => {});
  expect(mockFocusPopupView.mock.calls.map(([, tag]) => tag)).toContain(
    findNodeHandle(triggerHost as never),
  );
});

it("leaves a popup with an explicit initial focus on the ordinary command", async () => {
  const calls = await openWithMouse({ initialFocus: () => true });
  expect(calls).toContainEqual({ popup: true, flags: [] });
});

// A hardware key arrives through the key scope of the popup that holds focus, so it names that popup.
it("gives a parent's hardware Escape to the open popover nested in it, then to the parent", async () => {
  const parent = jest.fn<void, [boolean, { reason: string }]>();
  const child = jest.fn<void, [boolean, { reason: string }]>();
  await renderUnderPortalHost(
    <Popover.Root defaultOpen onOpenChange={parent}>
      <Popover.Trigger>Parent</Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner>
          <Popover.Popup testID="parent">
            <Popover.Root defaultOpen onOpenChange={child}>
              <Popover.Trigger>Child</Popover.Trigger>
              <Popover.Portal keepMounted>
                <Popover.Positioner>
                  <Popover.Popup testID="child">
                    <Text>Content</Text>
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>,
  );
  const scopeOf = (testID: string) => {
    let host = screen.getByTestId(testID, { includeHiddenElements: true }).parent;
    while (host && host.props.testID !== "native-keyboard-scope") host = host.parent;
    return host!;
  };
  // A composite scope instance and its host both carry the handler.
  const parentScope = scopeOf("parent");
  const escape = () =>
    act(() => parentScope.props.onHardwareKey({ nativeEvent: { key: "Escape", focusedTag: 1 } }));
  const changes = (mock: typeof parent) =>
    mock.mock.calls.map(([open, details]) => [open, details.reason]);

  await escape();
  expect(changes(child)).toEqual([[false, "escape-key"]]);
  expect(changes(parent)).toEqual([]);
  await escape();
  expect(changes(parent)).toEqual([[false, "escape-key"]]);
});

// Stock Android ignores View.focus(), so the trigger gets focus back only through the scope.
it("returns focus to the trigger through the scope when Escape closes the popup", async () => {
  await openWithMouse();
  const trigger = nativePublicHost(screen.getByTestId("trigger", { includeHiddenElements: true }));
  mockFocusPopupView.mockClear();
  await nativeBubble(screen.getByTestId("popup"), "onKeyDown", {
    key: "Escape",
    nativeEvent: { key: "Escape" },
  });
  await waitFor(() =>
    expect(mockFocusPopupView.mock.calls.map(([, tag]) => tag)).toContain(
      findNodeHandle(trigger as never),
    ),
  );
});
